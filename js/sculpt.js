// Sculpt workspace: shape soft "clay" with brushes, like digital sculpting apps.
//   - a sculpt is made of pieces (a sphere, a box, a cylinder…). Separate pieces stay separate,
//     so in the animator the joint tool can give each piece to a joint (head, arm…).
//   - brushes: Draw, Clay, Smooth, Grab, Flatten, Pinch, Crease, Inflate. Ctrl (or the "−" switch) pushes in instead of out,
//     Shift smooths. Mirror X does both sides at once.
//   - the work is kept in the browser (IndexedDB) so it is still there next time.
import * as THREE from 'three';
import { OrbitControls } from '../lib/addons/controls/OrbitControls.js';
import { TransformControls } from '../lib/addons/controls/TransformControls.js';
import { mergeVertices } from '../lib/addons/utils/BufferGeometryUtils.js';

const BRUSHES = [
  ['draw', '✏️', 'Draw', 'Builds up or digs in where you paint (D)'],
  ['clay', '🧱', 'Clay', 'Adds flat layers of clay, like pressing clay on (C)'],
  ['smooth', '💧', 'Smooth', 'Softens bumps (S, or hold Shift with any brush)'],
  ['grab', '✋', 'Grab', 'Pull a part of the shape around (G)'],
  ['flatten', '➖', 'Flatten', 'Makes the surface flat (T)'],
  ['inflate', '🎈', 'Inflate', 'Swells the surface outwards in every direction (I)'],
  ['pinch', '🤏', 'Pinch', 'Pulls the surface together to make sharp edges (P)'],
  ['crease', '〰️', 'Crease', 'Cuts a sharp line into the surface (E)'],
  ['move', '↔️', 'Move piece', 'Move, turn or resize a whole piece (M)'],
];
const KEYS = { d: 'draw', c: 'clay', s: 'smooth', g: 'grab', t: 'flatten', i: 'inflate', p: 'pinch', e: 'crease', m: 'move' };
const SHAPES = [['sphere', 'Sphere'], ['cube', 'Box'], ['cylinder', 'Cylinder'], ['capsule', 'Capsule'], ['torus', 'Ring'], ['plane', 'Flat sheet']];
const DETAIL = { low: 0.6, medium: 1, high: 1.6 };
const COLORS = { clay: '#c9a58a', white: '#e8e6e1', grey: '#a8adb4', red: '#c0584e', green: '#79a86a', blue: '#6e8fc4' };

// soft clay look: a "matcap" (a picture of a lit ball) painted on a canvas
function makeMatcap(hex) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const col = new THREE.Color(hex);
  const sh = (k) => `rgb(${Math.min(255, col.r * 255 * k) | 0},${Math.min(255, col.g * 255 * k) | 0},${Math.min(255, col.b * 255 * k) | 0})`;
  g.fillStyle = sh(0.25); g.fillRect(0, 0, 256, 256);
  const r = g.createRadialGradient(100, 90, 8, 128, 128, 128);
  r.addColorStop(0, sh(1.35)); r.addColorStop(0.35, sh(1.0)); r.addColorStop(0.8, sh(0.55)); r.addColorStop(1, sh(0.3));
  g.fillStyle = r; g.beginPath(); g.arc(128, 128, 128, 0, Math.PI * 2); g.fill();
  const rim = g.createRadialGradient(128, 128, 100, 128, 128, 128); rim.addColorStop(0, 'rgba(255,255,255,0)'); rim.addColorStop(1, 'rgba(255,255,255,.18)');
  g.fillStyle = rim; g.beginPath(); g.arc(128, 128, 128, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function shapeGeometry(kind, detail = 1) {
  const n = (k) => Math.max(4, Math.round(k * detail));
  let g;
  if (kind === 'cube') g = new THREE.BoxGeometry(1.2, 1.2, 1.2, n(40), n(40), n(40));
  else if (kind === 'cylinder') g = new THREE.CylinderGeometry(0.6, 0.6, 1.6, n(96), n(64), false);
  else if (kind === 'capsule') g = new THREE.CapsuleGeometry(0.5, 0.9, n(24), n(96));
  else if (kind === 'torus') g = new THREE.TorusGeometry(0.7, 0.28, n(48), n(160));
  else if (kind === 'plane') { g = new THREE.PlaneGeometry(2, 2, n(120), n(120)); g.rotateX(-Math.PI / 2); }
  else g = new THREE.IcosahedronGeometry(0.8, Math.round(5 * Math.min(1.4, detail) + (detail > 1.3 ? 1 : 0)));
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-5);
  g.computeVertexNormals();
  return g;
}

// for each point, its neighbours (to smooth) — stored as one long list + where each point's part starts
function neighbours(geo) {
  const idx = geo.index.array, n = geo.attributes.position.count;
  const sets = Array.from({ length: n }, () => new Set());
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    sets[a].add(b); sets[a].add(c); sets[b].add(a); sets[b].add(c); sets[c].add(a); sets[c].add(b);
  }
  const start = new Uint32Array(n + 1); let tot = 0;
  for (let i = 0; i < n; i++) { start[i] = tot; tot += sets[i].size; } start[n] = tot;
  const list = new Uint32Array(tot); let k = 0;
  for (const s of sets) for (const v of s) list[k++] = v;
  return { start, list };
}

const b64 = (arr) => { const u = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (str, T) => { const s = atob(str); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new T(u.buffer); };

// ---- sculpting a model that already exists (with its colours and textures) ----
// The model's pieces can have the same point several times (one per colour/texture seam). For sculpting,
// those are joined into one ("welded"), and `map` remembers which original point is which joined point.
export function weld(src) {
  const P = src.attributes.position.array, n = P.length / 3, map = new Uint32Array(n), seen = new Map(), pos = [];
  for (let i = 0; i < n; i++) {
    const k = Math.round(P[i * 3] * 1e4) + ',' + Math.round(P[i * 3 + 1] * 1e4) + ',' + Math.round(P[i * 3 + 2] * 1e4);
    let j = seen.get(k);
    if (j === undefined) { j = pos.length / 3; seen.set(k, j); pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); }
    map[i] = j;
  }
  const src3 = src.index ? src.index.array : null, count = src3 ? src3.length : n, idx = [];
  for (let t = 0; t + 2 < count; t += 3) {
    const a = map[src3 ? src3[t] : t], b = map[src3 ? src3[t + 1] : t + 1], c = map[src3 ? src3[t + 2] : t + 2];
    if (a !== b && b !== c && a !== c) idx.push(a, b, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return { proxy: g, map };
}
// more detail: every triangle becomes 4 (all the colours and texture positions follow)
export function subdivide(geo) {
  const n0 = geo.attributes.position.count;
  const idx = geo.index ? geo.index.array : Uint32Array.from({ length: n0 }, (_, i) => i);
  const edges = new Map(), extra = [], out = new Uint32Array(idx.length * 4);
  const mid = (a, b) => { const k = a < b ? a * n0 + b : b * n0 + a; let m = edges.get(k); if (m === undefined) { m = n0 + extra.length / 2; extra.push(a, b); edges.set(k, m); } return m; };
  for (let t = 0, o = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2], ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
    out.set([a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca], o); o += 12;
  }
  const g = new THREE.BufferGeometry(), n1 = n0 + extra.length / 2;
  for (const [name, at] of Object.entries(geo.attributes)) {
    if (name === 'skinIndex' || name === 'skinWeight') continue;
    const sz = at.itemSize, A = new at.array.constructor(n1 * sz);
    for (let i = 0; i < n0; i++) for (let k = 0; k < sz; k++) A[i * sz + k] = at.getComponent(i, k);
    for (let e = 0; e < extra.length / 2; e++) {
      const a = extra[e * 2], b = extra[e * 2 + 1];
      for (let k = 0; k < sz; k++) A[(n0 + e) * sz + k] = (at.getComponent(a, k) + at.getComponent(b, k)) / 2;
    }
    g.setAttribute(name, new THREE.BufferAttribute(A, sz, at.normalized));
  }
  g.setIndex(new THREE.BufferAttribute(n1 > 65535 ? out : Uint16Array.from(out), 1));
  for (const gr of geo.groups) g.addGroup(gr.start * 4, gr.count * 4, gr.materialIndex);
  return g;
}
// a shape as plain text (to keep it in the project file) and back
export function geoToJSON(g) {
  const attrs = {};
  for (const [name, at] of Object.entries(g.attributes)) if (name !== 'skinIndex' && name !== 'skinWeight') attrs[name] = { a: b64(at.array), s: at.itemSize, t: at.array.constructor.name, n: at.normalized };
  return { attrs, index: g.index ? { a: b64(g.index.array), t: g.index.array.constructor.name } : null, groups: g.groups.map((x) => [x.start, x.count, x.materialIndex]) };
}
export function geoFromJSON(j) {
  const g = new THREE.BufferGeometry();
  for (const [name, at] of Object.entries(j.attrs)) g.setAttribute(name, new THREE.BufferAttribute(unb64(at.a, globalThis[at.t] || Float32Array), at.s, !!at.n));
  if (j.index) g.setIndex(new THREE.BufferAttribute(unb64(j.index.a, globalThis[j.index.t] || Uint32Array), 1));
  for (const [a, b, c] of j.groups || []) g.addGroup(a, b, c);
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

// ---- keeping the sculpt between visits ----
const DB = 'blocky-sculpt', STORE = 'work';
function idb() { return new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
async function idbPut(v) { try { const d = await idb(); await new Promise((res, rej) => { const t = d.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(v, 'current'); t.oncomplete = res; t.onerror = () => rej(t.error); }); } catch (e) { /* private mode */ } }
async function idbGet() { try { const d = await idb(); return await new Promise((res) => { const r = d.transaction(STORE).objectStore(STORE).get('current'); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); } catch (e) { return null; } }

export function createSculpt({ toast = () => {}, ask = async () => true, onUse = null, onClose = null } = {}) {
  const el = document.createElement('div'); el.id = 'sculptSpace'; el.hidden = true;
  el.innerHTML = `
    <div class="sc-top">
      <button id="scBack" title="Go back to the animator">← Animation</button>
      <span class="sc-title">Sculpt</span>
      <span class="sc-sep"></span>
      <button id="scUndo" title="Undo (Ctrl+Z)">↶</button><button id="scRedo" title="Redo (Ctrl+Y)">↷</button>
      <span class="sc-sep"></span>
      <label title="Brush size ([ and ] keys)">Size <input type="range" id="scRadius" min="0.02" max="0.8" step="0.01" value="0.18"></label>
      <label title="How strong the brush is">Strength <input type="range" id="scStrength" min="0.05" max="1" step="0.05" value="0.5"></label>
      <button id="scInvert" title="Push in instead of out (or hold Ctrl)">＋ Add</button>
      <button id="scSym" class="on" title="Do the same on both sides (left and right)">⇋ Mirror X</button>
      <button id="scWire" title="Show the lines of the mesh">▦ Wires</button>
      <span class="spacer"></span>
      <button id="scExport" title="Download as an .obj file (works in Blender and most 3D apps)">⤓ Export .obj</button>
      <button id="scUse" class="primary" title="Put this sculpt into your animation as a model">➜ Use in animation</button>
    </div>
    <div class="sc-main">
      <div class="sc-tools" id="scTools"></div>
      <div class="sc-view"><canvas id="scCanvas"></canvas><div class="sc-hint" id="scHint">Drag on the shape to sculpt · right-drag or two fingers to turn around · wheel to zoom · H to see everything</div></div>
      <div class="sc-side">
        <div class="sc-h">Add a shape</div>
        <div class="sc-grid" id="scShapes"></div>
        <label class="sc-field">Detail <select id="scDetail" title="More detail = finer sculpting, but slower"><option value="low">Low</option><option value="medium" selected>Medium</option><option value="high">High</option></select></label>
        <div class="sc-h">Pieces</div>
        <div id="scPieces" class="sc-pieces"></div>
        <div class="sc-row"><button id="scDup" title="Make a copy of the picked piece">Copy</button><button id="scMirror" title="Make a mirrored copy on the other side (for arms, legs, ears)">Mirror copy</button><button id="scDel" title="Remove the picked piece">Remove</button></div>
        <div class="sc-row"><button id="scMore" title="Give the picked piece more detail (4 times as many triangles), for finer sculpting">＋ More detail</button></div>
        <div class="sc-h">Color</div>
        <div class="sc-row" id="scColors"></div>
        <div class="sc-h sc-standalone">Start again</div>
        <div class="sc-row sc-standalone"><button id="scNew" title="Throw this sculpt away and start with a ball">New sculpt</button></div>
        <p class="sc-tip">Tip: build a creature from separate pieces (body, head, arms…). In the animator, the joint tool can then make each piece move.</p>
      </div>
    </div>`;
  document.body.appendChild(el);
  const $ = (id) => el.querySelector('#' + id);

  // ---- 3D ----
  const canvas = $('scCanvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#2b2b30');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.01, 1000); cam.position.set(0, 0.4, 4);
  const orbit = new OrbitControls(cam, canvas); orbit.target.set(0, 0, 0); orbit.zoomToCursor = true;
  orbit.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  orbit.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_ROTATE };
  const grid = new THREE.GridHelper(10, 20, 0x45454d, 0x38383e); grid.position.y = -1.2; scene.add(grid);
  const gizmo = new TransformControls(cam, canvas); const gizmoHelper = gizmo.getHelper ? gizmo.getHelper() : gizmo; scene.add(gizmoHelper);
  gizmo.addEventListener('dragging-changed', (e) => { orbit.enabled = !e.value; if (e.value) pushUndo(); else save(); });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthTest: false, side: THREE.DoubleSide }));
  ring.renderOrder = 10; ring.visible = false; scene.add(ring);
  const ring2 = ring.clone(); scene.add(ring2);

  const state = { brush: 'draw', radius: 0.18, strength: 0.5, invert: false, sym: true, wire: false, color: 'clay', detail: 'medium' };
  const mats = new Map();
  const matFor = (c) => { if (!mats.has(c)) mats.set(c, new THREE.MeshMatcapMaterial({ matcap: makeMatcap(COLORS[c] || c), flatShading: false })); return mats.get(c); };
  let pieces = []; let active = null; let nextNo = 1;

  function addPiece(kind, { geo = null, at = null, name = null, color = null, src = null } = {}) {
    const g = geo || shapeGeometry(kind, DETAIL[state.detail]);
    const m = new THREE.Mesh(g, matFor(color || state.color));
    m.userData = { kind, name: name || (SHAPES.find((s) => s[0] === kind) || [0, 'Piece'])[1] + ' ' + nextNo++, color: color || state.color, adj: neighbours(g), src };
    if (at) m.position.copy(at);
    scene.add(m); pieces.push(m); pick(m);
    return m;
  }
  function pick(m) {
    active = m;
    if (state.brush === 'move' && m) gizmo.attach(m); else gizmo.detach();
    drawPieces();
  }
  function drawPieces() {
    const box = $('scPieces'); box.innerHTML = '';
    for (const p of pieces) {
      const b = document.createElement('button'); b.textContent = p.userData.name; b.classList.toggle('on', p === active);
      b.onclick = () => pick(p); box.appendChild(b);
    }
    if (!pieces.length) box.innerHTML = '<p class="sc-tip">No pieces. Add a shape above.</p>';
    for (const b of $('scColors').children) b.classList.toggle('on', active && b.dataset.c === active.userData.color);
  }

  // ---- undo: whole copies of the shapes (small enough for a few dozen steps) ----
  const undoStack = [], redoStack = [];
  const snapshot = () => pieces.map((p) => ({ geo: p.geometry, adj: p.userData.adj, src: p.userData.src, pos: p.geometry.attributes.position.array.slice(), m: p.matrix.clone(), p }));
  function pushUndo() { undoStack.push(snapshot()); if (undoStack.length > 30) undoStack.shift(); redoStack.length = 0; }
  function restore(snap) {
    for (const p of [...pieces]) if (!snap.some((s) => s.p === p)) { scene.remove(p); }
    pieces = snap.map((s) => s.p);
    for (const s of snap) {
      if (!s.p.parent) scene.add(s.p);
      if (s.p.geometry !== s.geo) { s.p.geometry = s.geo; s.p.userData.adj = s.adj; s.p.userData.src = s.src; }
      s.p.geometry.attributes.position.array.set(s.pos); s.p.geometry.attributes.position.needsUpdate = true; s.p.geometry.computeVertexNormals();
      s.p.geometry.computeBoundingSphere(); s.p.geometry.computeBoundingBox();
      s.m.decompose(s.p.position, s.p.quaternion, s.p.scale);
    }
    if (!pieces.includes(active)) active = pieces[0] || null;
    pick(active); save();
  }
  // ---- more detail for the picked piece ----
  function moreDetail(p) {
    if (!p) return;
    const tris = (p.userData.src ? p.userData.src.geo : p.geometry).index ? (p.userData.src ? p.userData.src.geo : p.geometry).index.count / 3 : p.geometry.attributes.position.count / 3;
    if (tris * 4 > 1600000) { toast('This piece already has as much detail as it can take'); return; }
    pushUndo();
    if (p.userData.src) {
      const src = p.userData.src, g = src.geo.clone();
      writeBack(p, g, false);
      const sub = subdivide(g), w = weld(sub);
      p.geometry = w.proxy; p.userData.src = { key: src.key, geo: sub, map: w.map, orig: null };
    } else {
      const sub = subdivide(p.geometry); sub.computeVertexNormals(); p.geometry = sub;
    }
    p.userData.adj = neighbours(p.geometry); p.geometry.computeBoundingSphere();
    toast('＋ More detail: ' + Math.round(p.geometry.index.count / 3).toLocaleString() + ' triangles'); save();
  }
  // copy the sculpted shape back onto the model's own piece (with its colours and textures)
  function writeBack(p, g, normals = true) {
    const src = p.userData.src, P = g.attributes.position, Q = p.geometry.attributes.position.array, map = src.map;
    const N = g.attributes.normal, QN = p.geometry.attributes.normal.array, orig = src.orig;
    for (let i = 0; i < P.count; i++) {
      const j = map[i];
      const moved = !orig || Math.abs(orig[i * 3] - Q[j * 3]) + Math.abs(orig[i * 3 + 1] - Q[j * 3 + 1]) + Math.abs(orig[i * 3 + 2] - Q[j * 3 + 2]) > 1e-6;
      P.setXYZ(i, Q[j * 3], Q[j * 3 + 1], Q[j * 3 + 2]);
      if (normals && N && moved) N.setXYZ(i, QN[j * 3], QN[j * 3 + 1], QN[j * 3 + 2]);
    }
    P.needsUpdate = true; if (N) N.needsUpdate = true;
  }
  const undo = () => { const u = undoStack.pop(); if (!u) return toast('Nothing to undo'); redoStack.push(snapshot()); restore(u); };
  const redo = () => { const u = redoStack.pop(); if (!u) return toast('Nothing to redo'); undoStack.push(snapshot()); restore(u); };

  // ---- the brushes ----
  const ray = new THREE.Raycaster(); const mouse = new THREE.Vector2();
  function hitAt(e) {
    const r = canvas.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, cam);
    return ray.intersectObjects(pieces, false)[0] || null;
  }
  const falloff = (d, r) => { const x = 1 - (d * d) / (r * r); return x > 0 ? x * x : 0; };
  const tmp = new THREE.Vector3(), tmpN = new THREE.Vector3();
  // one dab of the brush at a point (in the piece's own space)
  function dab(mesh, center, normalHint, brush, invert, strength) {
    const geo = mesh.geometry, P = geo.attributes.position.array, N = geo.attributes.normal.array, n = P.length / 3;
    const scale = mesh.scale.x || 1, r = state.radius / scale, r2 = r * r;
    const near = [];
    for (let i = 0; i < n; i++) {
      const dx = P[i * 3] - center.x, dy = P[i * 3 + 1] - center.y, dz = P[i * 3 + 2] - center.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < r2) near.push(i, Math.sqrt(d2));
    }
    if (!near.length) return;
    // the average direction of the surface under the brush
    const avgN = new THREE.Vector3(), avgP = new THREE.Vector3(); let wsum = 0;
    for (let k = 0; k < near.length; k += 2) { const i = near[k], w = falloff(near[k + 1], r); avgN.x += N[i * 3] * w; avgN.y += N[i * 3 + 1] * w; avgN.z += N[i * 3 + 2] * w; avgP.x += P[i * 3] * w; avgP.y += P[i * 3 + 1] * w; avgP.z += P[i * 3 + 2] * w; wsum += w; }
    if (wsum <= 0) return;
    avgP.divideScalar(wsum); if (avgN.lengthSq() < 1e-12) avgN.copy(normalHint); avgN.normalize();
    const sgn = invert ? -1 : 1, s = strength * r * 0.25;
    const { start, list } = mesh.userData.adj;
    for (let k = 0; k < near.length; k += 2) {
      const i = near[k], w = falloff(near[k + 1], r); if (!w) continue;
      const x = i * 3;
      if (brush === 'smooth') {
        let sx = 0, sy = 0, sz = 0; const a = start[i], b = start[i + 1]; if (b === a) continue;
        for (let j = a; j < b; j++) { const v = list[j] * 3; sx += P[v]; sy += P[v + 1]; sz += P[v + 2]; }
        const c = b - a, t = Math.min(1, w * strength * 1.4);
        P[x] += (sx / c - P[x]) * t; P[x + 1] += (sy / c - P[x + 1]) * t; P[x + 2] += (sz / c - P[x + 2]) * t;
      } else if (brush === 'draw') {
        P[x] += avgN.x * s * w * sgn; P[x + 1] += avgN.y * s * w * sgn; P[x + 2] += avgN.z * s * w * sgn;
      } else if (brush === 'inflate') {
        P[x] += N[x] * s * w * sgn; P[x + 1] += N[x + 1] * s * w * sgn; P[x + 2] += N[x + 2] * s * w * sgn;
      } else if (brush === 'clay') {
        // push up towards a plane just above the surface, so it builds flat layers
        const plane = tmp.copy(avgP).addScaledVector(avgN, r * 0.12 * sgn);
        const d = (P[x] - plane.x) * avgN.x + (P[x + 1] - plane.y) * avgN.y + (P[x + 2] - plane.z) * avgN.z;
        if (d * sgn < 0) { const t = Math.min(1, w * strength * 0.6); P[x] -= avgN.x * d * t; P[x + 1] -= avgN.y * d * t; P[x + 2] -= avgN.z * d * t; }
      } else if (brush === 'flatten') {
        const d = (P[x] - avgP.x) * avgN.x + (P[x + 1] - avgP.y) * avgN.y + (P[x + 2] - avgP.z) * avgN.z;
        const t = Math.min(1, w * strength * 0.7); P[x] -= avgN.x * d * t; P[x + 1] -= avgN.y * d * t; P[x + 2] -= avgN.z * d * t;
      } else if (brush === 'pinch' || brush === 'crease') {
        const t = Math.min(1, w * strength * 0.25) * sgn;
        P[x] += (center.x - P[x]) * t; P[x + 1] += (center.y - P[x + 1]) * t; P[x + 2] += (center.z - P[x + 2]) * t;
        if (brush === 'crease') { const c = s * w * 0.8 * sgn; P[x] -= avgN.x * c; P[x + 1] -= avgN.y * c; P[x + 2] -= avgN.z * c; }
      }
    }
  }
  function finishDabs(mesh) {
    const geo = mesh.geometry; geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere(); geo.computeBoundingBox();
  }
  // grab: the points under the brush follow the mouse
  let grab = null;
  function startGrab(mesh, hit) {
    const local = mesh.worldToLocal(hit.point.clone()), P = mesh.geometry.attributes.position.array, r = state.radius / (mesh.scale.x || 1);
    const pick1 = (c) => { const out = []; for (let i = 0; i < P.length / 3; i++) { const d = Math.hypot(P[i * 3] - c.x, P[i * 3 + 1] - c.y, P[i * 3 + 2] - c.z); const w = falloff(d, r); if (w > 0) out.push([i, w]); } return out; };
    const mirror = state.sym ? pick1(new THREE.Vector3(-local.x, local.y, local.z)) : [];
    grab = { mesh, list: pick1(local), mirror, orig: P.slice(), plane: new THREE.Plane().setFromNormalAndCoplanarPoint(cam.getWorldDirection(new THREE.Vector3()).negate(), hit.point), start: hit.point.clone() };
  }
  function moveGrab(e) {
    const r = canvas.getBoundingClientRect(); mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, cam); const p = ray.ray.intersectPlane(grab.plane, new THREE.Vector3()); if (!p) return;
    const m = grab.mesh, inv = new THREE.Matrix4().copy(m.matrixWorld).invert();
    const a = grab.start.clone().applyMatrix4(inv), b = p.applyMatrix4(inv), d = b.sub(a);
    const P = m.geometry.attributes.position.array; P.set(grab.orig);
    for (const [i, w] of grab.list) { P[i * 3] += d.x * w; P[i * 3 + 1] += d.y * w; P[i * 3 + 2] += d.z * w; }
    for (const [i, w] of grab.mirror) { P[i * 3] -= d.x * w; P[i * 3 + 1] += d.y * w; P[i * 3 + 2] += d.z * w; }
    finishDabs(m);
  }
  let stroke = null;
  function strokeAt(e) {
    const hit = hitAt(e); if (!hit) return;
    const mesh = hit.object, local = mesh.worldToLocal(hit.point.clone());
    const nrm = hit.face ? hit.face.normal.clone() : new THREE.Vector3(0, 1, 0);
    const brush = e.shiftKey ? 'smooth' : state.brush, invert = state.invert !== (e.ctrlKey || e.metaKey);
    // spacing: one dab every quarter of the brush size, filling the gap since the last one
    const last = stroke.last && stroke.mesh === mesh ? stroke.last : local, step = Math.max(1e-4, state.radius / (mesh.scale.x || 1) * 0.25);
    const dist = last.distanceTo(local), count = Math.max(1, Math.min(12, Math.ceil(dist / step)));
    for (let k = 1; k <= count; k++) {
      const c = last.clone().lerp(local, k / count);
      dab(mesh, c, nrm, brush, invert, state.strength);
      if (state.sym) dab(mesh, new THREE.Vector3(-c.x, c.y, c.z), new THREE.Vector3(-nrm.x, nrm.y, nrm.z), brush, invert, state.strength);
    }
    finishDabs(mesh); stroke.mesh = mesh; stroke.last = local;
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || state.brush === 'move' && gizmo.axis) return;
    const hit = hitAt(e);
    if (state.brush === 'move') { if (hit) pick(hit.object); return; }
    if (!hit) return;
    canvas.setPointerCapture(e.pointerId);
    pushUndo();
    if (active !== hit.object) pick(hit.object);
    if (state.brush === 'grab' && !e.shiftKey) { startGrab(hit.object, hit); return; }
    stroke = { mesh: null, last: null }; strokeAt(e);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (grab) { moveGrab(e); return; }
    if (stroke) { strokeAt(e); return; }
    // the brush circle follows the mouse
    if (state.brush === 'move') { ring.visible = ring2.visible = false; return; }
    const hit = hitAt(e); ring.visible = !!hit; ring2.visible = !!hit && state.sym;
    if (hit) {
      const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      ring.position.copy(hit.point); ring.lookAt(hit.point.clone().add(n)); ring.scale.setScalar(state.radius);
      const lp = hit.object.worldToLocal(hit.point.clone()); lp.x = -lp.x; ring2.position.copy(hit.object.localToWorld(lp));
      ring2.quaternion.copy(ring.quaternion); ring2.scale.setScalar(state.radius);
    }
  });
  const end = () => { if (grab || stroke) save(); grab = null; stroke = null; };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', () => { ring.visible = ring2.visible = false; });

  // ---- buttons ----
  const tools = $('scTools');
  for (const [id, ico, label, tip] of BRUSHES) {
    const b = document.createElement('button'); b.dataset.b = id; b.title = tip; b.innerHTML = `<span class="ico">${ico}</span><span>${label}</span>`;
    b.onclick = () => setBrush(id); tools.appendChild(b);
  }
  function setBrush(id) {
    state.brush = id; for (const b of tools.children) b.classList.toggle('on', b.dataset.b === id);
    if (id === 'move') { if (active) gizmo.attach(active); $('scHint').textContent = 'Click a piece, then drag the arrows. W move · E turn · R resize'; }
    else { gizmo.detach(); $('scHint').textContent = 'Drag on the shape to sculpt · Shift = smooth · Ctrl = push in · right-drag to turn around · wheel to zoom · H to see everything'; }
  }
  for (const [k, label] of SHAPES) {
    const b = document.createElement('button'); b.textContent = label; b.title = 'Add a ' + label.toLowerCase() + ' as a new piece';
    b.onclick = () => {
      pushUndo();
      // a new piece goes next to the others, where you can see it
      const at = new THREE.Vector3();
      if (pieces.length) { const bx = new THREE.Box3(); for (const q of pieces) bx.expandByObject(q); at.set(bx.max.x + 0.9, bx.getCenter(new THREE.Vector3()).y, 0); }
      addPiece(k, { at }); save();
    };
    $('scShapes').appendChild(b);
  }
  for (const c of Object.keys(COLORS)) {
    const b = document.createElement('button'); b.className = 'sc-swatch'; b.dataset.c = c; b.title = c; b.style.background = COLORS[c];
    b.onclick = () => { state.color = c; if (active) { active.material = matFor(c); active.userData.color = c; save(); } drawPieces(); };
    $('scColors').appendChild(b);
  }
  $('scRadius').oninput = (e) => { state.radius = +e.target.value; };
  $('scStrength').oninput = (e) => { state.strength = +e.target.value; };
  $('scDetail').onchange = (e) => { state.detail = e.target.value; toast('New shapes will have ' + e.target.value + ' detail'); };
  $('scInvert').onclick = () => { state.invert = !state.invert; $('scInvert').textContent = state.invert ? '－ Dig in' : '＋ Add'; $('scInvert').classList.toggle('on', state.invert); };
  $('scSym').onclick = () => { state.sym = !state.sym; $('scSym').classList.toggle('on', state.sym); };
  $('scWire').onclick = () => { state.wire = !state.wire; $('scWire').classList.toggle('on', state.wire); for (const m of mats.values()) m.wireframe = state.wire; };
  $('scUndo').onclick = undo; $('scRedo').onclick = redo;
  $('scDup').onclick = () => { if (!active) return; pushUndo(); const m = addPiece(active.userData.kind, { geo: active.geometry.clone(), color: active.userData.color }); m.position.copy(active.position).add(new THREE.Vector3(0.25, 0, 0)); m.quaternion.copy(active.quaternion); m.scale.copy(active.scale); save(); };
  $('scMirror').onclick = () => {
    if (!active) return; pushUndo();
    const g = active.geometry.clone(); const P = g.attributes.position.array; for (let i = 0; i < P.length; i += 3) P[i] = -P[i];
    const idx = g.index.array; for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } // keep the outside facing out
    g.computeVertexNormals();
    const m = addPiece(active.userData.kind, { geo: g, color: active.userData.color, name: active.userData.name + ' (mirror)' });
    m.position.set(-active.position.x, active.position.y, active.position.z);
    const e = new THREE.Euler().setFromQuaternion(active.quaternion); m.rotation.set(e.x, -e.y, -e.z); m.scale.copy(active.scale); save();
  };
  $('scMore').onclick = () => moreDetail(active);
  $('scDel').onclick = () => { if (!active) return; pushUndo(); scene.remove(active); pieces = pieces.filter((p) => p !== active); pick(pieces[0] || null); save(); };
  $('scNew').onclick = async () => {
    if (!(await ask('Throw this sculpt away and start again with a ball?', { yes: 'Start again', danger: true }))) return;
    pushUndo(); for (const p of pieces) scene.remove(p); pieces = []; nextNo = 1; addPiece('sphere'); frameAll(); save();
  };
  $('scExport').onclick = () => {
    if (!pieces.length) return toast('Nothing to export yet');
    const blob = new Blob([toOBJ()], { type: 'text/plain' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'sculpt.obj'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast('⤓ sculpt.obj saved to your downloads');
  };
  $('scUse').onclick = async () => {
    if (edit) { finishEdit(); return; }
    if (!pieces.length) return toast('Nothing to use yet');
    if (onUse) await onUse(toOBJ(), 'Sculpt');
  };
  $('scBack').onclick = () => close();

  // ---- sculpting a model from the animation: openEdit({ pieces: [{ key, geo, name }], title, onDone }) ----
  let edit = null;
  async function openEdit({ pieces: list, title = 'Sculpt', onDone }) {
    if (!started) { started = true; if (!(await loadSaved())) addPiece('sphere'); }
    edit = { onDone, keys: list.map((x) => x.key), stash: pieces, stashActive: active, stashUndo: [undoStack.splice(0), redoStack.splice(0)] };
    for (const p of pieces) scene.remove(p);
    pieces = []; active = null;
    for (const x of list) {
      const w = weld(x.geo);
      addPiece('import', { geo: w.proxy, name: x.name, color: 'clay', src: { key: x.key, geo: x.geo, map: w.map, orig: x.geo.attributes.position.array.slice() } });
    }
    el.classList.add('editing');
    $('scUse').textContent = '✔ Done sculpting'; $('scUse').title = 'Put the sculpted model back into your animation';
    $('scBack').textContent = '✕ Cancel'; $('scBack').title = 'Go back without changing the model';
    el.querySelector('.sc-title').textContent = title;
    el.hidden = false; document.body.classList.add('sculpting');
    setBrush('draw'); frameAll(); drawPieces();
    running = true; loop();
  }
  function finishEdit() {
    const res = { edited: [], added: [], removed: [] };
    for (const p of pieces) {
      p.updateMatrix();
      if (p.userData.src) {
        const g = p.userData.src.geo; writeBack(p, g);
        if (!p.matrix.equals(new THREE.Matrix4())) g.applyMatrix4(p.matrix);
        res.edited.push({ key: p.userData.src.key, geo: g });
      } else {
        const g = p.geometry.clone(); g.applyMatrix4(p.matrix);
        res.added.push({ geo: g, color: COLORS[p.userData.color] || p.userData.color, name: p.userData.name });
      }
    }
    const still = new Set(pieces.filter((p) => p.userData.src).map((p) => p.userData.src.key));
    res.removed = edit.keys.filter((k) => !still.has(k));
    const done = edit.onDone;
    endEdit();
    if (done) done(res);
  }
  function endEdit() {
    for (const p of pieces) scene.remove(p);
    pieces = edit.stash; active = edit.stashActive; for (const p of pieces) scene.add(p);
    undoStack.length = 0; redoStack.length = 0; undoStack.push(...edit.stashUndo[0]); redoStack.push(...edit.stashUndo[1]);
    edit = null; el.classList.remove('editing');
    $('scUse').textContent = '➜ Use in animation'; $('scUse').title = 'Put this sculpt into your animation as a model';
    $('scBack').textContent = '← Animation'; $('scBack').title = 'Go back to the animator';
    el.querySelector('.sc-title').textContent = 'Sculpt';
    drawPieces(); close();
  }

  // ---- OBJ file: every piece as its own object, with the colour as a material name ----
  function toOBJ() {
    // colours go on each point (v x y z r g b), and the smooth directions (vn) so it looks soft, not faceted
    let s = '# Made in the Blocky Animator sculpt workspace\n', base = 1; const v = new THREE.Vector3(), nm = new THREE.Matrix3();
    const out = [s];
    for (const p of pieces) {
      p.updateMatrixWorld(true); nm.getNormalMatrix(p.matrixWorld);
      const c = new THREE.Color(COLORS[p.userData.color] || p.userData.color), col = ` ${c.r.toFixed(3)} ${c.g.toFixed(3)} ${c.b.toFixed(3)}`;
      out.push(`o ${p.userData.name.replace(/\s+/g, '_')}\n`);
      const P = p.geometry.attributes.position, N = p.geometry.attributes.normal; const lines = [];
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(p.matrixWorld); lines.push(`v ${v.x.toFixed(4)} ${(v.y + 1.2).toFixed(4)} ${v.z.toFixed(4)}${col}`); }
      for (let i = 0; i < N.count; i++) { v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); lines.push(`vn ${v.x.toFixed(3)} ${v.y.toFixed(3)} ${v.z.toFixed(3)}`); }
      const idx = p.geometry.index.array;
      for (let i = 0; i < idx.length; i += 3) { const a = idx[i] + base, b = idx[i + 1] + base, d = idx[i + 2] + base; lines.push(`f ${a}//${a} ${b}//${b} ${d}//${d}`); }
      out.push(lines.join('\n') + '\n');
      base += P.count;
    }
    return out.join('');
  }

  // ---- keeping it ----
  let saveTimer = null;
  function save() {
    if (edit) return; // sculpting a model from the scene: nothing is kept until Done
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => idbPut({
      v: 1, pieces: pieces.map((p) => ({ kind: p.userData.kind, name: p.userData.name, color: p.userData.color, m: p.matrix.toArray(), pos: b64(p.geometry.attributes.position.array), idx: b64(p.geometry.index.array), big: p.geometry.index.array instanceof Uint32Array })),
    }), 600);
  }
  async function loadSaved() {
    const d = await idbGet();
    if (!d || !d.pieces || !d.pieces.length) return false;
    for (const s of d.pieces) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(unb64(s.pos, Float32Array), 3));
      g.setIndex(new THREE.BufferAttribute(unb64(s.idx, s.big ? Uint32Array : Uint16Array), 1)); g.computeVertexNormals();
      const m = addPiece(s.kind, { geo: g, name: s.name, color: s.color });
      new THREE.Matrix4().fromArray(s.m).decompose(m.position, m.quaternion, m.scale);
    }
    nextNo = pieces.length + 1;
    return true;
  }

  // ---- view ----
  function frameAll() {
    const box = new THREE.Box3(); for (const p of pieces) box.expandByObject(p);
    if (box.isEmpty()) { cam.position.set(0, 0.4, 4); orbit.target.set(0, 0, 0); orbit.update(); return; }
    const c = box.getCenter(new THREE.Vector3()), r = Math.max(0.5, box.getSize(new THREE.Vector3()).length());
    orbit.target.copy(c); cam.position.copy(c).add(new THREE.Vector3(0, 0.15, 1).normalize().multiplyScalar(r * 1.6)); orbit.update();
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  }
  let running = false;
  function loop() {
    if (!running) return; requestAnimationFrame(loop); resize();
    const d = cam.position.distanceTo(orbit.target); cam.near = Math.max(0.001, d * 0.002); cam.far = Math.max(100, d * 200); cam.updateProjectionMatrix();
    renderer.render(scene, cam);
  }
  function onKey(e) {
    if (el.hidden || ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (ctrl && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); e.stopPropagation(); redo(); return; }
    if (ctrl && k === 'z') { e.preventDefault(); e.stopPropagation(); undo(); return; }
    if (ctrl) return;
    e.stopPropagation();
    if (state.brush === 'move' && ['w', 'e', 'r'].includes(k)) { gizmo.setMode({ w: 'translate', e: 'rotate', r: 'scale' }[k]); return; }
    if (KEYS[k]) { setBrush(KEYS[k]); return; }
    if (k === 'h') frameAll();
    if (k === 'x') $('scSym').click();
    if (e.key === '[') { state.radius = Math.max(0.02, state.radius / 1.15); $('scRadius').value = state.radius; }
    if (e.key === ']') { state.radius = Math.min(0.8, state.radius * 1.15); $('scRadius').value = state.radius; }
    if (e.key === 'Escape') close();
  }
  window.addEventListener('keydown', onKey, true);

  let started = false;
  async function open() {
    el.hidden = false; document.body.classList.add('sculpting');
    if (!started) { started = true; if (!(await loadSaved())) addPiece('sphere'); setBrush('draw'); frameAll(); drawPieces(); }
    running = true; loop();
  }
  async function close() {
    if (edit) { if (await ask('Leave without changing the model? The sculpting you did here is thrown away.', { yes: 'Leave', danger: true })) endEdit(); return; }
    el.hidden = true; running = false; ring.visible = false; document.body.classList.remove('sculpting'); if (onClose) onClose(); }
  return { open, openEdit, close, isOpen: () => !el.hidden, isEditing: () => !!edit, toOBJ };
}
