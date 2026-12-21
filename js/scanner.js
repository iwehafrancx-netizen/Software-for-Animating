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

const isCharacter = (J) => J.head && ((J.armL && J.armR) || (J.legL && J.legR && J.body));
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

// how many separate feet touch the ground (a person has 2, most animals 4 or more)
function feetOnGround(islands, all) {
  const H = all.max.y - all.min.y, low = islands.filter((is) => is.box.min.y < all.min.y + H * 0.04);
  const spots = [];
  for (const is of low) { const r = Math.max(is.size.x, is.size.z); if (!spots.some((s) => Math.hypot(s.x - is.c.x, s.z - is.c.z) < Math.max(r, s.r))) spots.push({ x: is.c.x, z: is.c.z, r }); }
  return spots.length;
}

// ---- way (c): split loose boxes into separate pieces --------------------------------
export function islandsOf(mesh) {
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
  // each piece gets a name that stays the same every time the file is opened: "mesh number:piece number"
  const tag = mesh.userData.rawIndex ?? -1;
  return [...groups.values()].map((tris, k) => {
    const box = new THREE.Box3();
    for (const tr of tris) for (let k = 0; k < 3; k++) box.expandByPoint(v.fromBufferAttribute(pos, tr * 3 + k).applyMatrix4(mesh.matrixWorld));
    return { mesh, geo, tris, box, c: box.getCenter(new THREE.Vector3()), size: box.getSize(new THREE.Vector3()), key: tag + ':' + k };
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

export function buildPieceMeshes(model, islands, part) {
  const nodes = {};
  const groups = new Map(); // "joint|mesh uuid" → triangles
  const owner = new Map(); // triangle → the piece name it came from (so the joint tool knows what was clicked)
  for (const is of islands) {
    const key = part.get(is) + '|' + is.mesh.uuid;
    if (!groups.has(key)) groups.set(key, { joint: part.get(is), mesh: is.mesh, geo: is.geo, tris: [], keys: new Map() });
    groups.get(key).tris.push(...is.tris);
    for (const t of is.tris) groups.get(key).keys.set(t, is.key);
  }
  void owner;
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
    m.userData.srcTri = tris.map((t) => g.keys.get(t)); // undefined = a slice of a piece, not a whole piece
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
  model.updateWorldMatrix(true, true); // (with its parents, so every size below is measured the same way)
  const bones = []; const named = [];
  model.traverse((o) => { if (o.isBone) { if (!/(^|[^a-z])(ik|pole|target)([^a-z]|$)/i.test(o.name)) bones.push(o); } else if (o !== model && o.name) named.push(o); });

  let res = null;
  const animalish = looksLikeAnimal(model);
  const allNames = [...bones, ...named].map((o) => nameTokens(o.name).join(' ')).join(' ');
  const animalWords = /\b(tail|wing|wings|fin|paw|hoof|hind|flipper|beak|antenna)\b/.test(allNames) || /tail|wing|paw|hoof/.test(allNames);
  // long, low models with animal words: try the animal scan first
  // (a person with arms stretched out is wide too: when the bone or piece names say "person", trust them)
  const shapeJ = bones.length >= 8 && !isCharacter(matchNames(bones).J) ? humanByShape(bones, new THREE.Box3().setFromObject(model)) : null;
  const personNames = !!shapeJ || (bones.length >= 4 && isCharacter(matchNames(bones).J)) || (named.length >= 4 && isCharacter(matchNames(named.filter((o) => !o.isBone)).J));
  if (!info.peopleOnly && (animalWords || (animalish && !personNames))) {
    const a = scanAnimal(model, bones, named);
    if (a) return a;
  }
  // a) skeleton
  if (bones.length >= 4) {
    const { J, roblox } = matchNames(bones);
    if (isCharacter(J)) res = { mode: 'bones', J, roblox };
    else if (shapeJ) res = { mode: 'bones', J: shapeJ, roblox: false };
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
      const cls = feetOnGround(islands, all) > 2 ? null : classifyIslands(islands, all);
      if (cls) {
        ratio = cls.ratio;
        const pieces = buildPieceMeshes(model, islands, cls.part);
        res = { mode: 'boxes', J: rigPieces(model, pieces), roblox: false };
      }
    }
  }
  if (!res) {
    if (info.peopleOnly) return { kind: 'object', label: '📦 Object', joints: {}, F: new THREE.Quaternion(), mode: 'none' };
    // not a person: maybe an animal (or a snake: one long piece)
    const a = scanAnimal(model, bones, named);
    if (a) return a;
    return { kind: 'object', label: '📦 Object', joints: {}, F: new THREE.Quaternion(), mode: 'none' };
  }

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

// ===========================================================================
// Animals: four legs, birds, fish, snakes, spiders, insects
// The joint names match the built-in animals (js/mobs.js), so the same ready-made moves work:
//   body head neck tail tail2 · legFL legFR legBL legBR (+ shinFL…) · wingL wingR · finL finR
//   leg1L…leg4R + knee1L… (spiders, insects) · seg2…seg12 (snakes)
// ===========================================================================
const NOISE = new Set(['mixamorig', 'def', 'deform', 'bone', 'bn', 'jnt', 'joint', 'ctrl', 'rig', 'armature', 'grp', 'group', 'mesh', 'geo', 'end', 'nub', 'tip', 'jt', 'b', 'c', 'mch', 'org']);
function nameTokens(name) {
  return (name || '').replace(/mixamorig\d*:?/gi, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Za-z])(\d)/g, '$1 $2').replace(/(\d)([A-Za-z])/g, '$1 $2')
    .toLowerCase().split(/[^a-z0-9]+/).filter((t) => t && !NOISE.has(t));
}
const TYPE_WORDS = [
  ['tail', ['tail']], ['wing', ['wing', 'wings']], ['fin', ['fin', 'fins', 'flipper', 'pectoral']],
  ['head', ['head', 'skull']], ['neck', ['neck']], ['jaw', ['jaw', 'mouth', 'beak']],
  ['abdomen', ['abdomen', 'gaster', 'stinger']],
  ['upper', ['thigh', 'upperleg', 'upleg', 'femur', 'upperarm', 'humerus', 'shoulder']],
  ['lower', ['shin', 'calf', 'knee', 'lowerleg', 'tibia', 'forearm', 'lowerarm', 'elbow', 'shank', 'hock']],
  ['foot', ['foot', 'feet', 'paw', 'hoof', 'toe', 'toes', 'ankle', 'hand', 'wrist', 'claw']],
  ['arm', ['arm']], ['leg', ['leg', 'legs', 'limb']],
  ['body', ['spine', 'chest', 'torso', 'body', 'pelvis', 'hips', 'hip', 'back', 'belly', 'thorax', 'root', 'cog', 'trunk']],
  ['ear', ['ear', 'ears', 'eye', 'eyes', 'eyelid', 'tongue', 'horn', 'antenna', 'whisker', 'mane', 'tooth', 'teeth', 'nose', 'lid']],
];
function nameRole(name) {
  let t = nameTokens(name); const joined = t.join('');
  // codes like "FL", "BR", "HL" (front/back + side) and lone "l"/"r"
  let side = null, end = null, num = null;
  const out = [];
  for (const w of t) {
    if (/^(f|b|h|r)(l|r)$/.test(w)) { end = w[0] === 'f' ? 'F' : 'B'; side = w[1] === 'l' ? 'L' : 'R'; continue; }
    if (w === 'l' || w === 'left' || w === 'lt') { side = 'L'; continue; }
    if (w === 'r' || w === 'right' || w === 'rt') { side = 'R'; continue; }
    if (w === 'front' || w === 'fore' || w === 'f' || w === 'frontal') { end = 'F'; continue; }
    if (w === 'hind' || w === 'rear' || w === 'back' && t.length > 1 && t.some((x) => /leg|arm|thigh|foot|paw|shin|calf/.test(x))) { end = 'B'; continue; }
    if (/^\d+$/.test(w)) { if (num === null) num = +w; continue; }
    out.push(w);
  }
  t = out;
  // "frontleg", "hindleg", "leftleg" written as one word
  const one = t.join('');
  if (!end && /^(front|fore)/.test(one)) end = 'F';
  if (!end && /^(hind|rear|back)(leg|thigh|foot|paw|shin|calf)/.test(one)) end = 'B';
  if (!side && /^left|left$/.test(one)) side = 'L';
  if (!side && /^right|right$/.test(one)) side = 'R';
  let type = null;
  for (const [ty, words] of TYPE_WORDS) {
    if (t.some((w) => words.includes(w)) || words.some((w) => w.length > 3 && one.includes(w))) { type = ty; break; }
  }
  void joined;
  return { type, side, end, num };
}

// order nodes so parents come before their children
const depthOf = (o) => { let d = 0; while (o.parent) { o = o.parent; d++; } return d; };
const byDepth = (a, b) => depthOf(a) - depthOf(b);
const wpos = (o) => o.getWorldPosition(new THREE.Vector3());

// pick an animal's joints from bone or piece names
function matchAnimalNames(list) {
  const R = list.map((o) => ({ o, ...nameRole(o.name) })).filter((r) => r.type);
  const of = (ty) => R.filter((r) => r.type === ty).map((r) => r.o).sort(byDepth);
  const J = {};
  // the body: hips first, then the spine, then a "root" bone
  const rank = (o) => { const w = nameTokens(o.name).join(''); return /pelvis|hip/.test(w) ? 0 : /spine|chest|torso|body|thorax|back/.test(w) ? 1 : 2; };
  const bodies = of('body').sort((a, b) => rank(a) - rank(b) || byDepth(a, b));
  if (bodies.length) J.body = bodies[0];
  const heads = of('head'); if (heads.length) J.head = heads[0];
  const necks = of('neck'); if (necks.length) J.neck = necks[0];
  const tails = of('tail'); tails.slice(0, 3).forEach((o, i) => { J[i ? 'tail' + (i + 1) : 'tail'] = o; });
  for (const S of ['L', 'R']) {
    const w = R.filter((r) => r.type === 'wing' && r.side === S).map((r) => r.o).sort(byDepth); if (w.length) J['wing' + S] = w[0];
    const f = R.filter((r) => r.type === 'fin' && r.side === S).map((r) => r.o).sort(byDepth); if (f.length) J['fin' + S] = f[0];
  }
  const abd = of('abdomen'); if (abd.length) J.abdomen = abd[0];
  // legs: group the leg pieces into chains (same side, same front/back or number), top piece first
  const legBits = R.filter((r) => ['upper', 'lower', 'foot', 'leg', 'arm'].includes(r.type) && r.side);
  const chains = new Map();
  for (const r of legBits) {
    // in a four-legged rig "arm" = front leg
    const end = r.end || (/arm|hand|wrist|elbow|shoulder|humerus/.test(nameTokens(r.o.name).join('')) ? 'F' : null);
    const key = (end || '?') + r.side;
    if (!chains.has(key)) chains.set(key, []);
    chains.get(key).push(r);
  }
  // join a chain's bits that hang off each other ("?" keys: pieces with no front/back mark)
  const legs = [];
  for (const [key, bits] of chains) {
    const nodesIn = bits.map((b) => b.o).sort(byDepth);
    // split into separate chains when the bits are not parent/child of each other (two legs on one side, unmarked)
    const groups = [];
    for (const n of nodesIn) {
      // bones: one hangs off the other · pieces: they touch
      const touch = (a, b) => { const A = new THREE.Box3().setFromObject(a), B = new THREE.Box3().setFromObject(b); const pad = A.getSize(new THREE.Vector3()).length() * 0.05; return A.expandByScalar(pad).intersectsBox(B); };
      const g = groups.find((g) => { let p = n.parent; while (p) { if (g.includes(p)) return true; p = p.parent; } return !n.isBone && g.some((m) => touch(m, n)); });
      if (g) g.push(n); else groups.push([n]);
    }
    for (const g of groups) {
      const top = g[0], rest = g.slice(1).filter((n) => { const r = bits.find((b) => b.o === n); return r.type !== 'foot'; });
      legs.push({ key, side: key.slice(-1), end: key[0] === 'F' || key[0] === 'B' ? key[0] : null, num: null, top, lower: rest[0] || null });
    }
  }
  return { J, legs };
}

// name the legs: 4 → legFL…, 6/8 → leg1L…, 2 → legL/legR; decides front/back by position if the names don't say
function nameLegs(legs, J, fwd) {
  const out = {};
  const along = (o) => wpos(o).dot(fwd);
  const L = legs.filter((l) => l.side === 'L').sort((a, b) => along(b.top) - along(a.top));
  const Rr = legs.filter((l) => l.side === 'R').sort((a, b) => along(b.top) - along(a.top));
  const n = Math.max(L.length, Rr.length);
  for (const [S, list] of [['L', L], ['R', Rr]]) list.forEach((l, i) => {
    let base, low;
    if (n === 1) { base = 'leg' + S; low = 'shin' + S; }
    else if (n === 2) {
      const marked = list.filter((x) => x.end);
      const e = l.end || (marked.some((x) => x.end === 'F') ? 'B' : marked.some((x) => x.end === 'B') ? 'F' : (i === 0 ? 'F' : 'B'));
      base = 'leg' + e + S; low = 'shin' + e + S;
    }
    else { const k = (l.num && l.num <= n ? l.num : i + 1); base = 'leg' + k + S; low = 'knee' + k + S; }
    if (out[base]) return;
    out[base] = l.top; if (l.lower) out[low] = l.lower;
  });
  return { legJ: out, perSide: n };
}

function familyFrom(J, perSide) {
  const wings = !!(J.wingL || J.wingR), fins = !!(J.finL || J.finR);
  if (perSide >= 4) return 'spider';
  if (perSide === 3) return 'insect';
  if (wings && perSide <= 1) return 'bird';
  if (perSide === 2) return 'quad';
  if (fins) return 'fish';
  if (perSide === 1) return 'bird';
  return null;
}

// the way the animal faces: from the body towards the head (or away from the tail)
function facing(J, all) {
  const c = J.body ? wpos(J.body) : all.getCenter(new THREE.Vector3());
  let d = null;
  if (J.head) d = wpos(J.head).sub(c);
  else if (J.neck) d = wpos(J.neck).sub(c);
  else if (J.tail) d = c.clone().sub(wpos(J.tail));
  if (d) d.y = 0;
  if (!d || d.lengthSq() < 1e-8) return new THREE.Vector3(0, 0, 1);
  // snap to the nearest of the 4 directions (models are almost always built straight)
  return Math.abs(d.x) > Math.abs(d.z) ? new THREE.Vector3(Math.sign(d.x), 0, 0) : new THREE.Vector3(0, 0, Math.sign(d.z));
}

// pivots for animal pieces: each piece turns around the point nearest the piece it hangs on
function rigAnimalPieces(model, J, parentOf) {
  const others = new Set(Object.values(J));
  const boxes = {}; for (const [k, n] of Object.entries(J)) boxes[k] = ownBox(n, others);
  const out = {};
  const order = Object.keys(J).sort((a, b) => (a === 'body' ? -1 : b === 'body' ? 1 : 0));
  for (const name of order) {
    const node = J[name], b = boxes[name];
    if (b.isEmpty()) { out[name] = node; continue; }
    let p;
    if (name === 'body') p = b.getCenter(new THREE.Vector3());
    else {
      const par = parentOf(name), pb = par && boxes[par];
      const ref = pb && !pb.isEmpty() ? pb.getCenter(new THREE.Vector3()) : b.getCenter(new THREE.Vector3());
      p = b.clampPoint(ref, new THREE.Vector3());
      if (/^(leg|shin|knee)/.test(name) && !/^leg\d/.test(name)) { const c = b.getCenter(new THREE.Vector3()); p.set(c.x, b.max.y, c.z); }
    }
    const piv = new THREE.Group(); piv.name = name + ' joint';
    model.add(piv); piv.position.copy(model.worldToLocal(p.clone())); piv.updateMatrixWorld(true);
    piv.attach(node); out[name] = piv;
  }
  for (const name of Object.keys(out)) { const par = parentOf(name); if (par && out[par] && name !== 'body') out[par].attach(out[name]); }
  return out;
}
export function animalParent(name, J) {
  if (name === 'body') return null;
  if (name === 'head') return J.neck ? 'neck' : 'body';
  if (name === 'tail2') return 'tail'; if (name === 'tail3') return 'tail2';
  let m = name.match(/^shin(.*)$/); if (m) return 'leg' + m[1];
  m = name.match(/^knee(\d)(L|R)$/); if (m) return 'leg' + m[1] + m[2];
  m = name.match(/^seg(\d+)$/); if (m) return +m[1] === 2 ? 'body' : 'seg' + (m[1] - 1);
  return 'body';
}

// ---- animals made of loose boxes: sort the pieces by where they are ----
export function classifyAnimal(islands, all) {
  if (islands.length < 3) return null;
  const vol = (is) => Math.max(is.size.x * is.size.y * is.size.z, 1e-9);
  const body = islands.reduce((a, b) => (vol(a) >= vol(b) ? a : b));
  const H = all.max.y - all.min.y, ground = all.min.y;
  const part = new Map([[body, 'body']]);
  const bb = body.box.clone();
  // legs: pieces that reach down to the ground, under or beside the body
  // (they must reach below the body: a fish's fins hang beside it, they are not legs)
  const legIs = islands.filter((is) => is !== body && is.box.min.y < ground + H * 0.18 && is.c.y < bb.min.y + body.size.y * 0.35 && is.box.min.y < bb.min.y - body.size.y * 0.1);
  // the long way of the animal: from the body towards the next biggest chunky piece (a head, a neck, the back end)
  const flat0 = (is) => Math.min(is.size.x, is.size.y, is.size.z) < Math.max(is.size.x, is.size.y, is.size.z) * 0.35;
  const hsz = Math.max(body.size.x, body.size.z);
  const next = islands.filter((is) => is !== body && !legIs.includes(is) && !flat0(is) && Math.hypot(is.c.x - body.c.x, is.c.z - body.c.z) > hsz * 0.1).sort((a, b) => vol(b) - vol(a))[0];
  let axis;
  if (next) axis = Math.abs(next.c.z - body.c.z) >= Math.abs(next.c.x - body.c.x) ? 'z' : 'x';
  else { const core = new THREE.Box3(); for (const is of islands) if (!legIs.includes(is)) core.union(is.box); const cs = core.getSize(new THREE.Vector3()); axis = cs.z >= cs.x ? 'z' : 'x'; }
  const side = axis === 'z' ? 'x' : 'z';
  // other big pieces stuck to the body at the same height are body too (a dog's furry chest)
  for (const is of islands) if (is !== body && !legIs.includes(is) && vol(is) > vol(body) * 0.5 && is.box.clone().expandByScalar(H * 0.02).intersectsBox(body.box)
    && Math.abs(is.c.y - body.c.y) < body.size.y * 0.3) { part.set(is, 'body'); bb.union(is.box); }
  // stack leg pieces that stand on top of each other into one leg
  const clusters = [];
  for (const is of legIs.sort((a, b) => b.box.max.y - a.box.max.y)) {
    const r = Math.max(is.size.x, is.size.z) * 0.9;
    const c = clusters.find((cl) => Math.hypot(cl.c.x - is.c.x, cl.c.z - is.c.z) < Math.max(r, cl.r));
    if (c) c.list.push(is); else clusters.push({ c: is.c.clone(), r, list: [is] });
  }
  // the front is the end with the bigger pieces sticking out (a head is bigger than a tail)
  const lo = bb.min[axis], hi = bb.max[axis], bsz = bb.getSize(new THREE.Vector3()), bmid = bb.getCenter(new THREE.Vector3());
  const outside = islands.filter((is) => !part.has(is) && !legIs.includes(is) && (is.c[axis] > hi - bsz[axis] * 0.05 || is.c[axis] < lo + bsz[axis] * 0.05)
    && is.c.y > bb.min.y && Math.abs(is.c[side] - bmid[side]) < bsz[side] / 2);
  // a head is thicker than a tail where it starts: compare the thickest piece at each end
  // (when that is a tie, the end with more little pieces wins: eyes, ears, a beak…)
  const thick = (is) => is.size.y * is.size[side];
  const score = (list) => Math.max(0, ...list.map(thick)) * (1 + 0.05 * list.length);
  const vHi = score(outside.filter((is) => is.c[axis] > (lo + hi) / 2));
  const vLo = score(outside.filter((is) => is.c[axis] < (lo + hi) / 2));
  if (!vHi && !vLo && clusters.length < 2) return null;
  const dir = vHi >= vLo ? 1 : -1;
  const fwd = new THREE.Vector3(); fwd[axis] = dir;
  const leftV = new THREE.Vector3(0, 1, 0).cross(fwd); // the animal's left
  // head end / tail end
  const headEnd = outside.filter((is) => (is.c[axis] - (lo + hi) / 2) * dir > 0);
  const tailEnd = outside.filter((is) => (is.c[axis] - (lo + hi) / 2) * dir < 0).sort((a, b) => Math.abs(a.c[axis] - bb.getCenter(new THREE.Vector3())[axis]) - Math.abs(b.c[axis] - bb.getCenter(new THREE.Vector3())[axis]));
  if (headEnd.length) { const big = headEnd.reduce((a, b) => (vol(a) >= vol(b) ? a : b)); for (const is of headEnd) part.set(is, 'head'); void big; }
  // the tail: pieces in a row going away from the body → tail, tail2
  if (tailEnd.length) {
    const near = tailEnd[0], d0 = Math.abs(near.c[axis] - (dir > 0 ? lo : hi));
    for (const is of tailEnd) part.set(is, Math.abs(is.c[axis] - (dir > 0 ? lo : hi)) > d0 + near.size[axis] * 0.8 ? 'tail2' : 'tail');
  }
  // wings / fins: flat pieces beside the body, not touching the ground
  const half = bsz[side] / 2, mid = bmid;
  const sideBits = islands.filter((is) => !part.has(is) && !legIs.includes(is) && Math.abs(is.c[side] - mid[side]) > half * 0.85 && is.box.min.y > ground + H * 0.04);
  const flat = (is) => Math.min(is.size.x, is.size.y, is.size.z) < Math.max(is.size.x, is.size.y, is.size.z) * 0.6;
  // legs: by side, front to back
  const legs = clusters.filter((cl) => cl.list.length).map((cl) => {
    const top = cl.list.reduce((a, b) => (a.box.max.y >= b.box.max.y ? a : b));
    const topY = top.box.max.y, botY = Math.min(...cl.list.map((is) => is.box.min.y));
    const upper = cl.list.filter((is) => is.box.max.y >= topY - (topY - botY) * 0.4), lower = cl.list.filter((is) => !upper.includes(is));
    return { side: cl.c.clone().sub(mid).dot(leftV) >= 0 ? 'L' : 'R', along: cl.c.dot(fwd), upper, lower };
  });
  const nL = legs.filter((l) => l.side === 'L').length, nR = legs.filter((l) => l.side === 'R').length;
  const perSide = Math.max(nL, nR);
  const sideKind = perSide === 1 || perSide === 3 ? 'wing' : null;
  const finKind = perSide === 0 ? 'fin' : null;
  for (const is of sideBits) if ((finKind || flat(is)) && (sideKind || finKind)) part.set(is, (sideKind || finKind) + (is.c.clone().sub(mid).dot(leftV) >= 0 ? 'L' : 'R'));
  for (const S of ['L', 'R']) {
    const list = legs.filter((l) => l.side === S).sort((a, b) => b.along - a.along);
    const n = perSide;
    list.forEach((l, i) => {
      const base = n === 1 ? 'leg' + S : n === 2 ? 'leg' + (i === 0 ? 'F' : 'B') + S : 'leg' + (i + 1) + S;
      const low = n === 1 ? 'shin' + S : n === 2 ? 'shin' + (i === 0 ? 'F' : 'B') + S : 'knee' + (i + 1) + S;
      for (const is of l.upper) part.set(is, base);
      for (const is of l.lower) part.set(is, low);
    });
  }
  // everything else (eyes, spots, ears…) goes with the nearest piece already sorted
  const dist = (a, b) => { const d = new THREE.Vector3(); for (const k of ['x', 'y', 'z']) d[k] = Math.max(0, a.box.min[k] - b.box.max[k], b.box.min[k] - a.box.max[k]); return d.length(); };
  const sorted = islands.filter((is) => part.has(is));
  for (const is of islands) if (!part.has(is)) {
    let best = body, bd = Infinity;
    for (const s of sorted) { const d = dist(is, s) + (s === body ? 1e-6 : 0); if (d < bd) { bd = d; best = s; } }
    part.set(is, part.get(best));
  }
  const names = new Set(part.values());
  const fam = familyFrom(Object.fromEntries([...names].map((n) => [n, 1])), perSide) || (names.has('head') && names.has('tail') ? 'fish' : null);
  if (!fam) return null;
  return { part, family: fam, fwd };
}

// one long smooth piece (a snake, a worm, an eel): cut it into slices along its length
function sliceLong(islands, all) {
  const s = all.getSize(new THREE.Vector3());
  const axis = s.z >= s.x ? 'z' : 'x', len = s[axis], wide = Math.max(s.y, axis === 'z' ? s.x : s.z);
  if (len < wide * 3.5) return null;
  const n = Math.max(5, Math.min(12, Math.round(len / wide)));
  const v = new THREE.Vector3(), tri = [];
  for (const is of islands) {
    const pos = is.geo.attributes.position;
    for (const t of is.tris) { let c = 0; for (let k = 0; k < 3; k++) c += v.fromBufferAttribute(pos, t * 3 + k).applyMatrix4(is.mesh.matrixWorld)[axis]; tri.push([is, t, c / 3]); }
  }
  // the head is the thicker end
  const lo = all.min[axis], step = len / n;
  const thick = (i) => { const b = new THREE.Box3(); for (const [is, t, c] of tri) if (Math.floor((c - lo) / step) === i) for (let k = 0; k < 3; k++) b.expandByPoint(v.fromBufferAttribute(is.geo.attributes.position, t * 3 + k).applyMatrix4(is.mesh.matrixWorld)); return b.isEmpty() ? 0 : b.getSize(new THREE.Vector3()).y; };
  const dir = thick(n - 1) >= thick(0) ? 1 : -1;
  const pieces = new Map();
  for (const [is, t, c] of tri) {
    let i = Math.min(n - 1, Math.max(0, Math.floor((c - lo) / step)));
    if (dir > 0) i = n - 1 - i; // 0 = the head end
    const name = i === 0 ? 'head' : i === 1 ? 'body' : 'seg' + i;
    const key = name + '|' + is.mesh.uuid;
    if (!pieces.has(key)) pieces.set(key, { mesh: is.mesh, geo: is.geo, tris: [], name });
    pieces.get(key).tris.push(t);
  }
  const fwd = new THREE.Vector3(); fwd[axis] = dir;
  return { pieces: [...pieces.values()], fwd, n, axis, lo, step, dir };
}

export const ANIMAL_LABEL = { quad: '🐾 Four-legged animal', bird: '🐦 Bird', fish: '🐟 Fish', snake: '🐍 Snake', spider: '🕷️ Spider', insect: '🐝 Insect' };
const qFacing = (fwd) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(fwd.x, fwd.z));

const isAncestor = (a, b) => { for (let p = b.parent; p; p = p.parent) if (p === a) return true; return false; };
// FIX 3: a person whose bone names we don't know: 2 chains go down to the floor from the hips,
// one chain goes up to a chest where 2 chains go sideways (arms) and 1 goes up (head)
export function humanByShape(bones, all) {
  const kids = (b) => b.children.filter((c) => c.isBone);
  const H = all.max.y - all.min.y || 1, ground = all.min.y;
  const hubs = bones.filter((b) => kids(b).length >= 3).sort(byDepth);
  if (hubs.length < 2) return null;
  const hip = hubs[0], hp = wpos(hip);
  const chest = hubs.find((b) => b !== hip && isAncestor(hip, b) && wpos(b).y > hp.y);
  if (!chest) return null;
  const chainFrom = (b) => { const c = [b]; while (kids(b).length === 1) { b = kids(b)[0]; c.push(b); } return c; };
  const legs = kids(hip).filter((k) => !isAncestor(k, chest) && k !== chest).map(chainFrom)
    .filter((c) => wpos(c[c.length - 1]).y < hp.y - (hp.y - ground) * 0.5);
  if (legs.length !== 2) return null;
  const cp = wpos(chest);
  const up = kids(chest).map(chainFrom);
  const head = up.reduce((a, b) => (wpos(a[a.length - 1]).y >= wpos(b[b.length - 1]).y ? a : b));
  const arms = up.filter((c) => c !== head && Math.abs(wpos(c[c.length - 1]).x - cp.x) > H * 0.08);
  if (arms.length !== 2 || wpos(head[head.length - 1]).y <= cp.y) return null;
  const spine = []; for (let b = chest; b && b !== hip; b = b.parent) spine.unshift(b);
  const J = { body: spine[0] || chest, head: head[head.length - 1] };
  const sideOf = (c) => (wpos(c[c.length - 1]).x >= hp.x ? 'L' : 'R'); // glTF faces +z: its left is +x
  if (sideOf(legs[0]) === sideOf(legs[1]) || sideOf(arms[0]) === sideOf(arms[1])) return null;
  for (const c of legs) { const S = sideOf(c); J['leg' + S] = c[0]; if (c[1]) J['shin' + S] = c[1]; if (c[2]) J['foot' + S] = c[2]; }
  for (let c of arms) { const S = sideOf(c); if (c.length >= 4) c = c.slice(c.length - 3); J['arm' + S] = c[0]; if (c[1]) J['forearm' + S] = c[1]; if (c[2]) J['hand' + S] = c[2]; }
  return J;
}
// bones with names we don't know: read the skeleton's shape (legs reach the ground, the head is at the front…)
function bonesByShape(bones, all) {
  const kids = (b) => b.children.filter((c) => c.isBone);
  const H = all.max.y - all.min.y || 1, ground = all.min.y;
  // the hips: the bone where most branches meet
  const hub = bones.filter((b) => kids(b).length >= 3).sort((a, b) => kids(b).length - kids(a).length || byDepth(a, b))[0];
  if (!hub) return null;
  // each branch: follow it until it splits or ends
  const branches = [];
  const follow = (start, from) => { const chain = [start]; let b = start; while (kids(b).length === 1) { b = kids(b)[0]; chain.push(b); } branches.push({ chain, from, end: b }); for (const k of kids(b)) if (kids(b).length > 1) follow(k, b); };
  for (const k of kids(hub)) follow(k, hub);
  const hp = wpos(hub);
  // FIX 1: other root bones (back legs / tail parented to the Armature, not to a bone) also hang off the hips
  for (const r of bones) if (r !== hub && !(r.parent && r.parent.isBone) && !isAncestor(r, hub)) follow(r, hub);
  const info = branches.map((br) => { const a = wpos(br.chain[0]), e = wpos(br.end); return { ...br, a, e, d: e.clone().sub(a) }; });
  // FIX 2: a glTF bone has no tail, so the last bone's head is above the floor: compare with the hip height instead
  const legs = info.filter((b) => b.e.y < hp.y - (hp.y - ground) * 0.5 && b.d.y < 0);
  const others = info.filter((b) => !legs.includes(b) && b.chain.length);
  if (!others.length && !legs.length) return null;
  // long horizontal direction: from the hips to the end of the longest non-leg branch that is highest = head
  const ends = others.map((b) => ({ b, h: b.e.y, dir: b.e.clone().sub(hp).setY(0) })).filter((x) => x.dir.lengthSq() > 1e-8);
  if (!ends.length) return null;
  const headB = ends.reduce((a, b) => (a.h >= b.h ? a : b));
  const f = headB.dir.clone().normalize();
  const fwd = Math.abs(f.x) > Math.abs(f.z) ? new THREE.Vector3(Math.sign(f.x), 0, 0) : new THREE.Vector3(0, 0, Math.sign(f.z));
  const leftV = new THREE.Vector3(0, 1, 0).cross(fwd);
  const J = { body: hub };
  const hc = headB.b.chain; J.head = hc[hc.length - 1].parent && hc.length > 2 ? hc[hc.length - 2] : hc[hc.length - 1]; if (hc.length > 2) J.neck = hc[0];
  const tailB = ends.filter((x) => x !== headB && x.dir.dot(fwd) < 0).sort((a, b) => b.b.chain.length - a.b.chain.length)[0];
  if (tailB) { J.tail = tailB.b.chain[0]; if (tailB.b.chain.length > 2) J.tail2 = tailB.b.chain[Math.floor(tailB.b.chain.length / 2)]; }
  const sides = ends.filter((x) => x !== headB && x !== tailB && Math.abs(x.dir.dot(leftV)) > x.dir.length() * 0.6);
  const legList = legs.map((b) => ({ side: b.e.clone().sub(hp).dot(leftV) >= 0 ? 'L' : 'R', end: null, num: null, top: b.chain[0], lower: b.chain[1] || null }));
  const per = Math.max(legList.filter((l) => l.side === 'L').length, legList.filter((l) => l.side === 'R').length);
  for (const x of sides) { const S = x.dir.dot(leftV) > 0 ? 'L' : 'R'; const k = per ? 'wing' : 'fin'; if (!J[k + S]) J[k + S] = x.b.chain[0]; }
  return { J, legs: legList, fwd };
}

// main entry for animals (the scanner calls this when it finds no person)
export function scanAnimal(model, bones, named, preferBoxes = false) {
  model.updateWorldMatrix(true, true);
  const all = new THREE.Box3().setFromObject(model);
  const done = (J, family, fwd, mode) => {
    const joints = {}; for (const k of Object.keys(J)) if (J[k]) joints[k] = J[k];
    return { kind: 'animal', family, label: ANIMAL_LABEL[family], joints, F: qFacing(fwd), mode };
  };
  const withLegs = (J, legs) => {
    const fwd = facing(J, all);
    const { legJ, perSide } = nameLegs(legs, J, fwd);
    Object.assign(J, legJ);
    let fam = familyFrom(J, perSide);
    if (!fam && J.tail && !perSide && J.body) fam = 'fish';
    return { fam, fwd };
  };
  // a) bones with names
  if (bones.length >= 3 && !preferBoxes) {
    const { J, legs } = matchAnimalNames(bones);
    if (J.body || J.head) {
      const { fam, fwd } = withLegs(J, legs);
      // a snake: a long chain of spine bones and nothing else
      if (!fam) {
        const spine = bones.filter((b) => ['body', 'tail'].includes(nameRole(b.name).type)).sort(byDepth);
        if (spine.length >= 5) return done(snakeChain(spine, J.head), 'snake', facing(J, all), 'bones');
      }
      if (fam) return done(J, fam, fwd, 'bones');
    }
    const shaped = bonesByShape(bones, all);
    if (shaped) {
      const { legJ, perSide } = nameLegs(shaped.legs, shaped.J, shaped.fwd);
      Object.assign(shaped.J, legJ);
      const fam = familyFrom(shaped.J, perSide) || (shaped.J.tail ? 'fish' : null);
      if (fam) return done(shaped.J, fam, shaped.fwd, 'bones');
    }
  }
  // b) pieces with names
  const pieces = named.filter((o) => !o.isBone && o !== model);
  if (pieces.length >= 3 && !preferBoxes) {
    const { J, legs } = matchAnimalNames(pieces);
    if (J.body) {
      const { fam, fwd } = withLegs(J, legs);
      if (fam) return done(rigAnimalPieces(model, J, (n) => animalParent(n, J)), fam, fwd, 'pieces');
    }
  }
  // c) loose boxes, or one long smooth piece
  const meshes = []; model.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh) meshes.push(o); });
  let islands = [];
  for (const m of meshes) { const list = islandsOf(m); if (!list) { islands = null; break; } islands.push(...list); }
  if (!islands || !islands.length || islands.length > 600) return null;
  const cls = classifyAnimal(islands, all);
  if (cls) {
    const nodes = buildPieceMeshes(model, islands, cls.part);
    return done(rigAnimalPieces(model, nodes, (n) => animalParent(n, nodes)), cls.family, cls.fwd, 'boxes');
  }
  const sl = sliceLong(islands, all);
  if (sl) {
    const part = new Map(); const fake = [];
    for (const p of sl.pieces) { const is = { mesh: p.mesh, geo: p.geo, tris: p.tris }; fake.push(is); part.set(is, p.name); }
    const nodes = buildPieceMeshes(model, fake, part);
    for (const is of islands) if (is.mesh.parent) is.mesh.parent.remove(is.mesh);
    // each slice turns at its end nearest the head
    model.updateMatrixWorld(true);
    const J = {};
    const order = ['head', 'body', ...Array.from({ length: sl.n }, (_, i) => 'seg' + i)].filter((k) => nodes[k]);
    for (const name of order) {
      const node = nodes[name], b = new THREE.Box3().setFromObject(node), c = b.getCenter(new THREE.Vector3());
      const i = name === 'head' ? 1 : name === 'body' ? 1 : +name.slice(3);
      const front = sl.dir > 0 ? sl.lo + (sl.n - i) * sl.step : sl.lo + i * sl.step;
      c[sl.axis] = front;
      const piv = new THREE.Group(); piv.name = name + ' joint'; model.add(piv); piv.position.copy(model.worldToLocal(c.clone())); piv.updateMatrixWorld(true);
      piv.attach(node); J[name] = piv;
    }
    for (const name of order) { const par = animalParent(name, J); if (par && J[par]) J[par].attach(J[name]); }
    return done(J, 'snake', sl.fwd, 'boxes');
  }
  return null;
}
function snakeChain(spine, head) {
  const J = {}; const n = Math.min(12, spine.length);
  // the spine goes from the hips; the head end is where the head bone hangs (or the first bone)
  const list = head ? spine.slice().sort((a, b) => wpos(a).distanceTo(wpos(head)) - wpos(b).distanceTo(wpos(head))) : spine;
  for (let i = 0; i < n; i++) { const b = list[Math.floor(i * list.length / n)]; J[i === 0 ? 'body' : 'seg' + (i + 1)] = b; }
  if (head) J.head = head;
  return J;
}
// is this model more likely an animal than a person? (long and low, or more than two legs on the ground)
export function looksLikeAnimal(model) {
  const s = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  return Math.max(s.x, s.z) > s.y * 1.15;
}

// ===========================================================================
// Joints set by hand (the joint tool). rig = { family, face (radians), joints: { name: { at:[x,y,z], parent, pieces:['mesh:piece'], bone } } }
//   at = the turning point (in the model's own numbers) · pieces = which separate pieces move with it · bone = bone number (models with a skeleton)
// ===========================================================================
export const FAMILY_ROLES = {
  humanoid: ['body', 'head', 'armL', 'forearmL', 'armR', 'forearmR', 'legL', 'shinL', 'legR', 'shinR'],
  quad: ['body', 'neck', 'head', 'tail', 'tail2', 'legFL', 'shinFL', 'legFR', 'shinFR', 'legBL', 'shinBL', 'legBR', 'shinBR'],
  bird: ['body', 'neck', 'head', 'wingL', 'wingR', 'tail', 'legL', 'shinL', 'legR', 'shinR'],
  fish: ['body', 'head', 'finL', 'finR', 'tail', 'tail2'],
  snake: ['body', 'head', 'seg2', 'seg3', 'seg4', 'seg5', 'seg6', 'seg7', 'seg8', 'seg9', 'seg10', 'seg11', 'seg12'],
  spider: ['body', 'abdomen', 'head', ...[1, 2, 3, 4].flatMap((i) => ['leg' + i + 'L', 'knee' + i + 'L', 'leg' + i + 'R', 'knee' + i + 'R'])],
  insect: ['body', 'head', 'abdomen', 'wingL', 'wingR', ...[1, 2, 3].flatMap((i) => ['leg' + i + 'L', 'knee' + i + 'L', 'leg' + i + 'R', 'knee' + i + 'R'])],
};
// what a joint normally hangs on
export function defaultParent(name, family, have) {
  let p;
  if (family === 'humanoid') p = { head: 'body', armL: 'body', armR: 'body', forearmL: 'armL', forearmR: 'armR', shinL: 'legL', shinR: 'legR' }[name] || null;
  else p = animalParent(name, have);
  if (p && !have[p]) p = name !== 'body' && have.body ? 'body' : null;
  return p;
}
export function applyRig(model, rig) {
  model.updateWorldMatrix(true, true);
  const bones = []; model.traverse((o) => { if (o.isBone) bones.push(o); });
  const names = Object.keys(rig.joints || {});
  const want = new Map();
  for (const n of names) for (const k of rig.joints[n].pieces || []) want.set(k, n);
  let pieces = {};
  if (want.size) {
    const meshes = []; model.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh) meshes.push(o); });
    const islands = []; for (const m of meshes) { const l = islandsOf(m); if (l) islands.push(...l); }
    const part = new Map(); for (const is of islands) part.set(is, want.get(is.key) || (rig.joints.body ? 'body' : '_rest'));
    pieces = buildPieceMeshes(model, islands, part);
  }
  const out = {};
  for (const n of names) {
    const j = rig.joints[n];
    if (j.bone !== undefined && j.bone !== null) { if (bones[j.bone]) out[n] = bones[j.bone]; continue; }
    const piv = new THREE.Group(); piv.name = n + ' joint'; model.add(piv);
    piv.position.fromArray(j.at || [0, 0, 0]); piv.updateMatrixWorld(true);
    if (pieces[n]) piv.attach(pieces[n]);
    out[n] = piv;
  }
  const isUnder = (a, b) => { for (let p = a; p; p = p.parent) if (p === b) return true; return false; };
  for (const n of names) {
    const p = rig.joints[n].parent;
    if (!p || !out[p] || !out[n] || out[n].isBone || isUnder(out[p], out[n])) continue;
    out[p].attach(out[n]);
  }
  const family = rig.family || 'quad';
  return {
    kind: family === 'humanoid' ? 'character' : 'animal', family,
    label: (family === 'humanoid' ? '🧑 Character' : ANIMAL_LABEL[family]) + ' (joints set by hand)',
    joints: out, F: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rig.face || 0),
    mode: Object.values(out).some((o) => o.isBone) ? 'bones' : 'pieces',
  };
}
