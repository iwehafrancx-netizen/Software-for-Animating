// The "scanner": looks at an uploaded 3D model and works out
//   1. what it is (Roblox-style character, Minecraft-style character, other character, or just an object)
//   2. where its joints are (head, body, arms, elbows, legs, knees)
// It tries three ways, in order:
//   a) the model has a skeleton (bones)      → match bone names (Mixamo, Roblox R15, Unreal, Blender…)
//   b) the model has named pieces            → match piece names (Roblox R6/R15 parts, Blockbench groups…) and add joints
//   c) the model is loose boxes in one mesh  → split it into pieces and sort them by where they are (head on top, legs at the bottom…)
import * as THREE from 'three';

const norm = (s) => (s || '').toLowerCase().replace(/mixamorig\d*:?/g, '').replace(/[^a-z0-9]/g, '');
const SIDES = { L: ['left', 'l'], R: ['right', 'r'] };
const both = (side, bases) => { const out = []; for (const b of bases) for (const s of SIDES[side]) out.push(s + b, b + s); return out; };

// Roblox R15 part names, or R6 ("Torso" + "Left Arm"). Mixamo also has "LeftArm" but no "Torso".
const isRobloxNames = (names) => ['uppertorso', 'lowertorso', 'humanoidrootpart', 'leftupperarm', 'leftlowerleg'].some((w) => names.includes(w))
  || (names.includes('torso') && names.includes('leftarm'));

function matchNames(list) {
  const byName = new Map();
  for (const o of list) { const n = norm(o.name); if (n && !byName.has(n)) byName.set(n, o); }
  // also try without numbers at the end ("LeftArm_09" → "leftarm")
  for (const o of list) { const n = norm(o.name).replace(/\d+$/, ''); if (n && !byName.has(n)) byName.set(n, o); }
  const used = new Set();
  const get = (names) => { for (const n of names) { const o = byName.get(n); if (o && !used.has(o)) { used.add(o); return o; } } return null; };
  const J = {};
  J.head = get(['head']);
  if (!J.head) for (const [n, o] of byName) if (n.includes('head') && !/end|top|nub|tip|wear|hat/.test(n)) { J.head = o; used.add(o); break; }
  J.body = get(['spine', 'spine1', 'spine01', 'uppertorso', 'chest', 'torso', 'body', 'upperbody', 'spine2', 'waist']);
  for (const S of ['L', 'R']) {
    let leg = get(both(S, ['upleg', 'upperleg', 'thigh', 'legupper']));
    let shin = leg ? get(both(S, ['leg'])) : null;
    if (!leg) leg = get(both(S, ['leg']));
    shin = shin || get(both(S, ['lowerleg', 'calf', 'shin', 'knee', 'leglower']));
    J['leg' + S] = leg; J['shin' + S] = shin;
    J['arm' + S] = get(both(S, ['upperarm', 'arm', 'armupper']));
    J['forearm' + S] = get(both(S, ['forearm', 'lowerarm', 'elbow', 'armlower']));
    J['hand' + S] = get(both(S, ['hand', 'wrist']));
    J['foot' + S] = get(both(S, ['foot', 'ankle']));
  }
  for (const k in J) if (!J[k]) delete J[k];
  const names = [...byName.keys()];
  return { J, roblox: isRobloxNames(names) };
}

const isCharacter = (J) => J.head && ((J.legL && J.legR) || (J.armL && J.armR));
const MAIN = ['body', 'head', 'armL', 'forearmL', 'armR', 'forearmR', 'legL', 'shinL', 'legR', 'shinR'];

// Bounding box of a piece, not counting other joints inside it
function ownBox(node, others) {
  const box = new THREE.Box3();
  node.updateWorldMatrix(true, true);
  const walk = (o) => {
    if (o !== node && others.has(o)) return;
    if (o.isMesh) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); }
    o.children.forEach(walk);
  };
  walk(node);
  return box;
}

// Put a joint (pivot) at the right place for each piece and link the pieces together
function rigPieces(model, J) {
  const others = new Set(Object.values(J));
  const height = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()).y || 1;
  const out = {};
  for (const [name, node] of Object.entries(J)) {
    const b = ownBox(node, others);
    if (b.isEmpty()) { out[name] = node; continue; }
    const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
    let p;
    if (name === 'head' || name === 'body') p = new THREE.Vector3(c.x, b.min.y, c.z);
    else if (name.startsWith('arm')) p = new THREE.Vector3(c.x, b.max.y - Math.min(s.x, s.z) / 2, c.z);
    else if (name.startsWith('hand') || name.startsWith('foot')) p = new THREE.Vector3(c.x, b.max.y, c.z);
    else p = new THREE.Vector3(c.x, b.max.y, c.z);
    const origin = node.getWorldPosition(new THREE.Vector3());
    if (origin.distanceTo(p) < height * 0.06) { out[name] = node; continue; } // already has a good joint
    const piv = new THREE.Group(); piv.name = name + ' joint';
    model.add(piv);
    piv.position.copy(model.worldToLocal(p.clone()));
    piv.updateMatrixWorld(true);
    piv.attach(node);
    out[name] = piv;
  }
  // link: body → head & arms, arm → elbow → hand, leg → knee → foot
  const link = (parent, child) => { if (out[parent] && out[child]) out[parent].attach(out[child]); };
  for (const k of ['body', 'legL', 'legR']) if (out[k]) model.attach(out[k]);
  link('body', 'head');
  for (const S of ['L', 'R']) {
    link('body', 'arm' + S); link('arm' + S, 'forearm' + S); link(out['forearm' + S] ? 'forearm' + S : 'arm' + S, 'hand' + S);
    link('leg' + S, 'shin' + S); link(out['shin' + S] ? 'shin' + S : 'leg' + S, 'foot' + S);
  }
  return out;
}

// ---- way (c): split loose boxes into separate pieces --------------------------------
function islandsOf(mesh) {
  const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const pos = geo.attributes.position; const n = pos.count;
  if (n > 300000) return null;
  geo.computeBoundingBox();
  const q = (geo.boundingBox.getSize(new THREE.Vector3()).length() || 1) * 1e-5;
  // pieces = triangles joined by edges that belong to exactly 2 triangles
  // (where two boxes touch, their shared edges have 4 triangles, so the boxes stay separate)
  const nt = n / 3;
  const parent = new Int32Array(nt).map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const union = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[a] = b; };
  const pkey = (i) => Math.round(pos.getX(i) / q) + ',' + Math.round(pos.getY(i) / q) + ',' + Math.round(pos.getZ(i) / q);
  const edges = new Map();
  for (let t = 0; t < nt; t++) {
    const k = [pkey(t * 3), pkey(t * 3 + 1), pkey(t * 3 + 2)];
    for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
      const e = k[a] < k[b] ? k[a] + '|' + k[b] : k[b] + '|' + k[a];
      if (!edges.has(e)) edges.set(e, []); edges.get(e).push(t);
    }
  }
  for (const list of edges.values()) if (list.length === 2) union(list[0], list[1]);
  const groups = new Map();
  for (let t = 0; t < nt; t++) { const r = find(t); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(t); }
  mesh.updateWorldMatrix(true, false);
  const v = new THREE.Vector3();
  return [...groups.values()].map((tris) => {
    const box = new THREE.Box3();
    for (const tr of tris) for (let k = 0; k < 3; k++) box.expandByPoint(v.fromBufferAttribute(pos, tr * 3 + k).applyMatrix4(mesh.matrixWorld));
    return { mesh, geo, tris, box, c: box.getCenter(new THREE.Vector3()), size: box.getSize(new THREE.Vector3()) };
  });
}

function classifyIslands(islands, all) {
  const H = all.max.y - all.min.y, y0 = all.min.y, cx = (all.min.x + all.max.x) / 2;
  const part = new Map();
  const mids = [];
  for (const is of islands) {
    const h = (is.c.y - y0) / H;
    if (h > 0.74) part.set(is, 'head');
    else if (h < 0.36) part.set(is, is.c.x >= cx ? 'legL' : 'legR');
    else mids.push(is);
  }
  if (!mids.length) return null;
  const torso = mids.reduce((a, b) => (Math.abs(a.c.x - cx) <= Math.abs(b.c.x - cx) ? a : b));
  const half = torso.size.x / 2;
  for (const is of mids) part.set(is, Math.abs(is.c.x - cx) > half * 0.95 ? (is.c.x > cx ? 'armL' : 'armR') : 'body');
  // stacked pieces in an arm/leg → the lower ones are the forearm / shin
  for (const [limb, lower] of [['armL', 'forearmL'], ['armR', 'forearmR'], ['legL', 'shinL'], ['legR', 'shinR']]) {
    const list = islands.filter((is) => part.get(is) === limb);
    if (list.length < 2) continue;
    const top = Math.max(...list.map((is) => is.box.max.y)), bot = Math.min(...list.map((is) => is.box.min.y));
    for (const is of list) if (is.box.max.y < top - (top - bot) * 0.4) part.set(is, lower);
  }
  const has = (k) => [...part.values()].includes(k);
  if (!(has('head') && has('body') && has('legL') && has('legR'))) return null;
  const headW = Math.max(...islands.filter((is) => part.get(is) === 'head').map((is) => is.size.x));
  return { part, ratio: headW / torso.size.x };
}

function buildPieceMeshes(model, islands, part) {
  const nodes = {};
  const groups = new Map(); // "joint|mesh uuid" → triangles
  for (const is of islands) {
    const key = part.get(is) + '|' + is.mesh.uuid;
    if (!groups.has(key)) groups.set(key, { joint: part.get(is), mesh: is.mesh, geo: is.geo, tris: [] });
    groups.get(key).tris.push(...is.tris);
  }
  model.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
  for (const g of groups.values()) {
    const src = g.geo, out = new THREE.BufferGeometry();
    const matIndex = (tri) => { for (const gr of src.groups) if (tri * 3 >= gr.start && tri * 3 < gr.start + gr.count) return gr.materialIndex; return 0; };
    const tris = g.tris.slice().sort((a, b) => matIndex(a) - matIndex(b));
    for (const [name, attr] of Object.entries(src.attributes)) {
      const arr = new attr.array.constructor(tris.length * 3 * attr.itemSize);
      tris.forEach((tr, i) => { for (let k = 0; k < 3 * attr.itemSize; k++) arr[i * 3 * attr.itemSize + k] = attr.array[tr * 3 * attr.itemSize + k]; });
      out.setAttribute(name, new THREE.BufferAttribute(arr, attr.itemSize, attr.normalized));
    }
    if (Array.isArray(g.mesh.material)) {
      let start = 0;
      while (start < tris.length) { const m = matIndex(tris[start]); let end = start; while (end < tris.length && matIndex(tris[end]) === m) end++; out.addGroup(start * 3, (end - start) * 3, m); start = end; }
    }
    const m = new THREE.Mesh(out, g.mesh.material);
    m.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, g.mesh.matrixWorld));
    m.castShadow = m.receiveShadow = true;
    if (!nodes[g.joint]) { nodes[g.joint] = new THREE.Group(); nodes[g.joint].name = g.joint; model.add(nodes[g.joint]); }
    nodes[g.joint].add(m);
  }
  for (const is of islands) if (is.mesh.parent) is.mesh.parent.remove(is.mesh);
  return nodes;
}

// ---- turning T-pose arms down, so ready-made moves start from "standing normally" ----
function alignLimbs(J, F) {
  const down = new THREE.Vector3(0, -1, 0);
  const chain = [['armL', 'forearmL', 1], ['forearmL', 'handL', 1], ['armR', 'forearmR', -1], ['forearmR', 'handR', -1]];
  for (const [a, b, side] of chain) {
    const A = J[a], B = J[b] || (A && A.children.find((c) => c.isBone));
    if (!A || !B) continue;
    A.updateWorldMatrix(true, true);
    const pa = A.getWorldPosition(new THREE.Vector3()), pb = B.getWorldPosition(new THREE.Vector3());
    const dir = pb.sub(pa).normalize();
    const target = new THREE.Vector3(side * 0.12, -1, 0).normalize().applyQuaternion(F);
    if (dir.angleTo(target) < THREE.MathUtils.degToRad(15)) continue;
    const R = new THREE.Quaternion().setFromUnitVectors(dir, target);
    const world = A.getWorldQuaternion(new THREE.Quaternion());
    const parentWorld = A.parent.getWorldQuaternion(new THREE.Quaternion());
    A.quaternion.copy(parentWorld.invert().multiply(R.multiply(world)));
    A.updateMatrixWorld(true);
  }
  void down;
}

// ===========================================================================
// Main entry: scan(model, texSizeHint) → { kind, label, joints:{name:Object3D}, F, mode }
// ===========================================================================
export function scanModel(model, info = {}) {
  model.updateMatrixWorld(true);
  const bones = []; const named = [];
  model.traverse((o) => { if (o.isBone) bones.push(o); else if (o !== model && o.name) named.push(o); });

  let res = null;
  // a) skeleton
  if (bones.length >= 4) {
    const { J, roblox } = matchNames(bones);
    if (isCharacter(J)) res = { mode: 'bones', J, roblox };
  }
  // b) named pieces
  if (!res && named.length >= 4) {
    const { J, roblox } = matchNames(named.filter((o) => !o.isBone));
    if (isCharacter(J)) res = { mode: 'pieces', J: rigPieces(model, J), roblox };
  }
  // c) loose boxes
  let ratio = 0;
  if (!res) {
    const meshes = []; model.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh) meshes.push(o); });
    let islands = [];
    for (const m of meshes) { const list = islandsOf(m); if (!list) { islands = null; break; } islands.push(...list); }
    if (islands && islands.length >= 4 && islands.length <= 600) {
      const all = new THREE.Box3().setFromObject(model);
      const cls = classifyIslands(islands, all);
      if (cls) {
        ratio = cls.ratio;
        const pieces = buildPieceMeshes(model, islands, cls.part);
        res = { mode: 'boxes', J: rigPieces(model, pieces), roblox: false };
      }
    }
  }
  if (!res) return { kind: 'object', label: '📦 Object', joints: {}, F: new THREE.Quaternion(), mode: 'none' };

  // which way is it facing? (its left arm/leg should be on +x when it faces us)
  const J = res.J;
  const F = new THREE.Quaternion();
  const l = J.armL || J.legL, r = J.armR || J.legR;
  if (l && r && l.getWorldPosition(new THREE.Vector3()).x < r.getWorldPosition(new THREE.Vector3()).x) F.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  if (res.mode === 'bones') alignLimbs(J, F);

  // Roblox or Minecraft?
  let kind = 'character';
  if (res.roblox) kind = 'roblox';
  else if (info.texSize === 64) kind = 'minecraft';
  else if (res.mode === 'boxes') kind = ratio >= 0.85 ? 'minecraft' : 'roblox';
  else if (res.mode === 'pieces' && J.head && J.body) {
    const hb = new THREE.Box3().setFromObject(J.head).getSize(new THREE.Vector3()).x;
    const bb = ownBox(J.body, new Set(Object.values(J))).getSize(new THREE.Vector3()).x;
    if (bb > 0) kind = hb / bb >= 0.85 ? 'minecraft' : 'roblox';
  }
  const label = { roblox: '🟨 Roblox-style character', minecraft: '🟩 Minecraft-style character', character: '🧑 Character' }[kind];
  const joints = {};
  for (const k of MAIN) if (J[k]) joints[k] = J[k];
  return { kind, label, joints, F, mode: res.mode };
}
