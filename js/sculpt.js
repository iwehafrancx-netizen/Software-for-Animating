// Sculpt workspace: shape soft "clay" with brushes, like digital sculpting apps.
//   - a sculpt is made of pieces (a sphere, a box, a cylinder…). Separate pieces stay separate,
//     so in the animator the joint tool can give each piece to a joint (head, arm…).
//   - brushes: Draw, Clay, Smooth, Grab, Flatten, Scrape, Pinch, Crease, Inflate. Ctrl (or the "−" switch) pushes in instead of out,
//     Shift smooths. Mirror X does both sides at once.
//   - paint: Brush, Ink, Spray, Fill, Soften, Eraser and a colour picker paint colours onto the surface (colours on the points).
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
  ['scrape', '🪚', 'Scrape', 'Shaves off the bumps that stick out, leaving the low parts (A)'],
  ['inflate', '🎈', 'Inflate', 'Swells the surface outwards in every direction (I)'],
  ['pinch', '🤏', 'Pinch', 'Pulls the surface together to make sharp edges (P)'],
  ['crease', '〰️', 'Crease', 'Cuts a sharp line into the surface (E)'],
  ['move', '↔️', 'Move piece', 'Move, turn or resize a whole piece (M)'],
];
const PAINTS = [
  ['pbrush', '🖌️', 'Brush', 'Paint soft colour, like a paint brush (B). Hold Alt and click to take a colour from the model'],
  ['ink', '🖊️', 'Ink', 'Paint solid colour with a sharp edge, for lines, eyes and patterns (N)'],
  ['spray', '💨', 'Spray', 'Spray paint: little dots of colour that build up (V)'],
  ['fill', '🪣', 'Fill', 'Click a piece to paint all of it in one colour (F)'],
  ['soften', '🌫️', 'Soften', 'Blends the colours where you paint, for soft edges (J)'],
  ['erase', '🧽', 'Eraser', 'Takes the paint away again, back to how it was (K)'],
  ['picker', '💉', 'Pick colour', 'Click the model to take its colour (O, or Alt+click with any paint tool)'],
];
const PAINT_IDS = new Set(PAINTS.map((x) => x[0]));
const KEYS = { d: 'draw', c: 'clay', s: 'smooth', g: 'grab', t: 'flatten', a: 'scrape', i: 'inflate', p: 'pinch', e: 'crease', m: 'move', b: 'pbrush', n: 'ink', v: 'spray', f: 'fill', j: 'soften', k: 'erase', o: 'picker' };
const SHAPES = [['sphere', 'Sphere'], ['cube', 'Box'], ['cylinder', 'Cylinder'], ['capsule', 'Capsule'], ['torus', 'Ring'], ['plane', 'Flat sheet']];
const DETAIL = { low: 0.6, medium: 1, high: 1.6 };
const COLORS = { clay: '#c9a58a', white: '#e8e6e1', grey: '#a8adb4', red: '#c0584e', green: '#79a86a', blue: '#6e8fc4' };
// the paint box: everyday colours, skin tones and darks
const PALETTE = ['#ffffff', '#d9d9d9', '#8c8c8c', '#3a3a3a', '#111111', '#f2d0b5', '#d9a47e', '#a86b45', '#6b4128', '#3d2416',
  '#e53935', '#fb8c00', '#fdd835', '#7cb342', '#2e7d32', '#00acc1', '#1e88e5', '#3949ab', '#8e24aa', '#ec407a', '#c9a58a', '#79a86a'];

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
  else g = new THREE.IcosahedronGeometry(0.8, Math.round(30 * detail)); // (30 = about 19,000 triangles, like the other shapes)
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
// a colour list for the joined points, from colours of the original points
function weldColors(map, nJoined, colors) {
  const out = new Float32Array(nJoined * 3).fill(1);
  if (!colors) return out;
  const done = new Uint8Array(nJoined);
  for (let i = 0; i < map.length; i++) { const j = map[i]; if (done[j]) continue; done[j] = 1; out[j * 3] = colors[i * 3]; out[j * 3 + 1] = colors[i * 3 + 1]; out[j * 3 + 2] = colors[i * 3 + 2]; }
  return out;
}
const fillColor = (n, hex) => { const c = new THREE.Color(hex), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } return a; };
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
  // the new points follow the curve of the surface (a ball stays round, a flat side stays flat, sharp edges stay sharp)
  const N = geo.attributes.normal, P = g.attributes.position;
  if (N && P) {
    const na = new THREE.Vector3(), nb = new THREE.Vector3(), pa = new THREE.Vector3(), pb = new THREE.Vector3(), m = new THREE.Vector3();
    for (let e = 0; e < extra.length / 2; e++) {
      const a = extra[e * 2], b = extra[e * 2 + 1];
      na.fromBufferAttribute(N, a).normalize(); nb.fromBufferAttribute(N, b).normalize();
      if (na.dot(nb) < 0.7) continue;
      pa.fromBufferAttribute(geo.attributes.position, a); pb.fromBufferAttribute(geo.attributes.position, b);
      const d = pb.clone().sub(pa).dot(nb.clone().sub(na)) / 8;
      m.copy(na).add(nb).normalize();
      P.setXYZ(n0 + e, P.getX(n0 + e) + m.x * d, P.getY(n0 + e) + m.y * d, P.getZ(n0 + e) + m.z * d);
    }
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
      <label title="Brush size ([ and ] keys). Small brushes work too: the piece gets more points by itself where needed.">Size <input type="range" id="scRadius" min="0.01" max="0.8" step="0.005" value="0.18"> <b id="scRadiusNum" class="sc-num">18</b></label>
      <label title="How strong the brush is (for paint: how thick the colour goes on)">Strength <input type="range" id="scStrength" min="0.05" max="1" step="0.05" value="0.5"> <b id="scStrengthNum" class="sc-num">50%</b></label>
      <button id="scInvert" title="Push in instead of out (or hold Ctrl)">＋ Add</button>
      <button id="scSym" class="on" title="Do the same on both sides (left and right), for sculpting and painting (X)">⇋ Mirror X</button>
      <button id="scWire" title="Show the lines of the mesh">▦ Wires</button>
      <span class="spacer"></span>
      <button id="scExport" title="Download as an .obj file, with its colours (works in Blender and most 3D apps)">⤓ Export .obj</button>
      <button id="scUse" class="primary" title="Put this sculpt into your animation as a model">➜ Use in animation</button>
    </div>
    <div class="sc-main">
      <div class="sc-tools" id="scTools">
        <div class="sc-th">Sculpt</div><div id="scSculptTools" class="sc-tgroup"></div>
        <div class="sc-th">Paint</div><div id="scPaintTools" class="sc-tgroup"></div>
      </div>
      <div class="sc-view" id="scView"><canvas id="scCanvas"></canvas><div class="sc-hint" id="scHint"></div></div>
      <div class="sc-side">
        <div class="sc-h">Paint colour</div>
        <div class="sc-paintnow"><input type="color" id="scColor" value="#e53935" title="Choose any colour"><span id="scColorHex">#e53935</span></div>
        <div class="sc-row sc-palette" id="scPalette"></div>
        <div class="sc-row sc-palette" id="scRecent" title="Colours you used"></div>
        <div class="sc-row"><button id="scFillPiece" title="Paint the whole picked piece in the paint colour">🪣 Paint whole piece</button></div>
        <div class="sc-h">Pieces</div>
        <div id="scPieces" class="sc-pieces"></div>
        <div class="sc-row"><button id="scDup" title="Make a copy of the picked piece">Copy</button><button id="scMirror" title="Make a mirrored copy on the other side (for arms, legs, ears)">Mirror copy</button><button id="scDel" title="Remove the picked piece">Remove</button></div>
        <div class="sc-row"><button id="scMore" title="Give the picked piece more detail (4 times as many triangles), for finer sculpting and sharper paint">＋ More detail</button><button id="scSmoothAll" title="Smooth the whole picked piece a little">💧 Smooth all</button></div>
        <div class="sc-h">Add a shape</div>
        <div class="sc-grid" id="scShapes"></div>
        <label class="sc-field">Detail <select id="scDetail" title="More detail = finer sculpting, but slower"><option value="low">Low</option><option value="medium" selected>Medium</option><option value="high">High</option></select></label>
        <div class="sc-h sc-standalone">Start again</div>
        <div class="sc-row sc-standalone"><button id="scNew" title="Throw this sculpt away and start with a ball">New sculpt</button></div>
        <p class="sc-tip">Tips: drag on empty space to turn around. Paint needs points to sit on, so on a big flat area press <b>＋ More detail</b> first for sharper paint. Separate pieces (body, head, arms…) can each get a joint in the animator.</p>
      </div>
    </div>`;
  document.body.appendChild(el);
  const $ = (id) => el.querySelector('#' + id);

  // ---- 3D ----
  const canvas = $('scCanvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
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

  const state = { brush: 'draw', radius: 0.18, strength: 0.5, invert: false, sym: true, wire: false, color: 'clay', detail: 'medium', paint: '#e53935', recent: [] };
  // every piece shows its own colours (the colours on its points) on soft clay shading
  const clayMat = new THREE.MeshMatcapMaterial({ matcap: makeMatcap('#f4f4f4'), vertexColors: true });
  let pieces = []; let active = null; let nextNo = 1;
  const isPaint = (b) => PAINT_IDS.has(b);

  // colours of a piece: "color" on its points; "base" = how it was, for the eraser
  function giveColors(g, cols) {
    const n = g.attributes.position.count;
    g.setAttribute('color', new THREE.BufferAttribute(cols && cols.length === n * 3 ? cols : fillColor(n, COLORS.clay), 3));
  }
  function addPiece(kind, { geo = null, at = null, name = null, color = null, src = null, colors = null, base = null } = {}) {
    const g = geo || shapeGeometry(kind, DETAIL[state.detail]);
    const hex = COLORS[color] || color || COLORS[state.color];
    if (!g.attributes.color || g.attributes.color.itemSize !== 3 || colors) giveColors(g, colors || fillColor(g.attributes.position.count, hex));
    const m = new THREE.Mesh(g, clayMat);
    m.userData = { kind, name: name || (SHAPES.find((s) => s[0] === kind) || [0, 'Piece'])[1] + ' ' + nextNo++, color: color || state.color, adj: neighbours(g), src, base: base || g.attributes.color.array.slice(), painted: false };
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
    if (!pieces.length) box.innerHTML = '<p class="sc-tip">No pieces. Add a shape below.</p>';
  }

  // ---- undo: whole copies of the shapes and their colours ----
  const undoStack = [], redoStack = [];
  const snapshot = () => pieces.map((p) => { p.updateMatrix(); return { geo: p.geometry, adj: p.userData.adj, src: p.userData.src, base: p.userData.base, painted: p.userData.painted, pos: p.geometry.attributes.position.array.slice(), col: p.geometry.attributes.color.array.slice(), m: p.matrix.clone(), p }; });
  function pushUndo() { undoStack.push(snapshot()); if (undoStack.length > 30) undoStack.shift(); redoStack.length = 0; }
  function restore(snap) {
    for (const p of [...pieces]) if (!snap.some((s) => s.p === p)) { scene.remove(p); }
    pieces = snap.map((s) => s.p);
    for (const s of snap) {
      if (!s.p.parent) scene.add(s.p);
      if (s.p.geometry !== s.geo) { s.p.geometry = s.geo; s.p.userData.adj = s.adj; s.p.userData.src = s.src; s.p.userData.base = s.base; }
      s.p.userData.painted = s.painted;
      s.p.geometry.attributes.position.array.set(s.pos); s.p.geometry.attributes.position.needsUpdate = true; s.p.geometry.computeVertexNormals();
      s.p.geometry.attributes.color.array.set(s.col); s.p.geometry.attributes.color.needsUpdate = true;
      s.p.geometry.computeBoundingSphere(); s.p.geometry.computeBoundingBox();
      s.m.decompose(s.p.position, s.p.quaternion, s.p.scale);
    }
    if (!pieces.includes(active)) active = pieces[0] || null;
    pick(active); save();
  }
  // ---- more detail for the picked piece ----
  function moreDetail(p) {
    if (!p) return false;
    const tris = (p.userData.src ? p.userData.src.geo : p.geometry).index ? (p.userData.src ? p.userData.src.geo : p.geometry).index.count / 3 : p.geometry.attributes.position.count / 3;
    if (tris * 4 > 1600000) { toast('This piece already has as much detail as it can take'); return false; }
    pushUndo();
    if (p.userData.src) {
      const src = p.userData.src, g = src.geo.clone();
      writeBack(p, g, false, true);
      const baseG = g.clone(); baseG.setAttribute('color', new THREE.BufferAttribute(mapColors(p.userData.base, src.map), 3));
      const sub = subdivide(g), w = weld(sub), subBase = subdivide(baseG);
      p.geometry = w.proxy; p.userData.src = { key: src.key, geo: sub, map: w.map, orig: null };
      giveColors(p.geometry, weldColors(w.map, w.proxy.attributes.position.count, sub.attributes.color.array));
      p.userData.base = weldColors(w.map, w.proxy.attributes.position.count, subBase.attributes.color.array);
      p.userData.painted = true; // its colours now sit on the new points
    } else {
      const baseG = p.geometry.clone(); baseG.setAttribute('color', new THREE.BufferAttribute(p.userData.base.slice(), 3));
      const sub = subdivide(p.geometry); sub.computeVertexNormals(); p.geometry = sub;
      p.userData.base = subdivide(baseG).attributes.color.array;
    }
    p.userData.adj = neighbours(p.geometry); p.geometry.computeBoundingSphere();
    toast('＋ More detail: ' + Math.round(p.geometry.index.count / 3).toLocaleString() + ' triangles'); save();
    return true;
  }
  // colours of the joined points, spread back onto the model's own points
  function mapColors(cols, map) { const out = new Float32Array(map.length * 3); for (let i = 0; i < map.length; i++) { const j = map[i]; out[i * 3] = cols[j * 3]; out[i * 3 + 1] = cols[j * 3 + 1]; out[i * 3 + 2] = cols[j * 3 + 2]; } return out; }
  // copy the sculpted shape (and its paint) back onto the model's own piece (with its colours and textures)
  function writeBack(p, g, normals = true, colors = p.userData.painted) {
    const src = p.userData.src, P = g.attributes.position, Q = p.geometry.attributes.position.array, map = src.map;
    const N = g.attributes.normal, QN = p.geometry.attributes.normal.array, orig = src.orig;
    for (let i = 0; i < P.count; i++) {
      const j = map[i];
      const moved = !orig || Math.abs(orig[i * 3] - Q[j * 3]) + Math.abs(orig[i * 3 + 1] - Q[j * 3 + 1]) + Math.abs(orig[i * 3 + 2] - Q[j * 3 + 2]) > 1e-6;
      P.setXYZ(i, Q[j * 3], Q[j * 3 + 1], Q[j * 3 + 2]);
      if (normals && N && moved) N.setXYZ(i, QN[j * 3], QN[j * 3 + 1], QN[j * 3 + 2]);
    }
    P.needsUpdate = true; if (N) N.needsUpdate = true;
    if (colors) g.setAttribute('color', new THREE.BufferAttribute(mapColors(p.geometry.attributes.color.array, map), 3));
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
  const tmp = new THREE.Vector3(), paintC = new THREE.Color();
  // the points within r of a point: walk over the surface from the nearest point (fast even with many points)
  function nearestBrute(P, c) { let best = 0, bd = Infinity; for (let i = 0; i < P.length / 3; i++) { const d = (P[i * 3] - c.x) ** 2 + (P[i * 3 + 1] - c.y) ** 2 + (P[i * 3 + 2] - c.z) ** 2; if (d < bd) { bd = d; best = i; } } return best; }
  function nearPoints(mesh, center, r) {
    const P = mesh.geometry.attributes.position.array, n = P.length / 3, r2 = r * r, near = [];
    const { start, list } = mesh.userData.adj;
    const d2 = (i) => (P[i * 3] - center.x) ** 2 + (P[i * 3 + 1] - center.y) ** 2 + (P[i * 3 + 2] - center.z) ** 2;
    const ud = mesh.userData, key = center.x >= 0 ? 'sp' : 'sn';
    // 1. from the last spot, step to closer and closer neighbours
    let i = ud[key] != null && ud[key] < n ? ud[key] : nearestBrute(P, center), d = d2(i);
    for (let it = 0; it < 5000; it++) {
      let best = -1, bd = d;
      for (let j = start[i]; j < start[i + 1]; j++) { const v = list[j], dv = d2(v); if (dv < bd) { bd = dv; best = v; } }
      if (best < 0) break; i = best; d = bd;
    }
    if (d > r2 && d > 1e-12) { const b = nearestBrute(P, center); if (d2(b) < d) { i = b; d = d2(b); } } // stuck in a dip: look everywhere once
    ud[key] = i;
    if (d >= r2) return near;
    // 2. spread out from there over the surface, as far as the brush reaches
    if (!ud.mark || ud.mark.length !== n) { ud.mark = new Uint32Array(n); ud.markNo = 0; }
    const mark = ud.mark, no = ++ud.markNo; if (no > 4e9) { mark.fill(0); ud.markNo = 1; }
    const stack = [i]; mark[i] = ud.markNo;
    while (stack.length) {
      const v = stack.pop(), dv = d2(v);
      near.push(v, Math.sqrt(dv));
      for (let j = start[v]; j < start[v + 1]; j++) { const w = list[j]; if (mark[w] === ud.markNo) continue; mark[w] = ud.markNo; if (d2(w) < r2) stack.push(w); }
    }
    return near;
  }
  // a brush smaller than the gaps between the points would catch none: then it reaches out to the nearest points
  function reach(mesh, center, r) {
    let near = nearPoints(mesh, center, r);
    if (near.length >= 2) return { near, r };
    const P = mesh.geometry.attributes.position.array; if (!P.length) return { near: [], r };
    const k = mesh.userData[center.x >= 0 ? 'sp' : 'sn'], bd = (P[k * 3] - center.x) ** 2 + (P[k * 3 + 1] - center.y) ** 2 + (P[k * 3 + 2] - center.z) ** 2;
    const r2 = Math.max(r, Math.sqrt(bd) * 1.6 + 1e-6);
    return { near: nearPoints(mesh, center, r2), r: r2 };
  }
  // how far apart the points are where the brush touches
  function gapAt(mesh, face) {
    if (!face) return 0;
    const P = mesh.geometry.attributes.position, v = [face.a, face.b, face.c].map((i) => new THREE.Vector3().fromBufferAttribute(P, i));
    return Math.max(v[0].distanceTo(v[1]), v[1].distanceTo(v[2]), v[2].distanceTo(v[0]));
  }
  // one dab of a sculpt brush at a point (in the piece's own space)
  function dab(mesh, center, normalHint, brush, invert, strength) {
    const geo = mesh.geometry, P = geo.attributes.position.array, N = geo.attributes.normal.array;
    const scale = mesh.scale.x || 1, rUser = state.radius / scale;
    const { near, r } = reach(mesh, center, rUser);
    if (!near.length) return;
    // the average direction of the surface under the brush
    const avgN = new THREE.Vector3(), avgP = new THREE.Vector3(); let wsum = 0;
    for (let k = 0; k < near.length; k += 2) { const i = near[k], w = falloff(near[k + 1], r); avgN.x += N[i * 3] * w; avgN.y += N[i * 3 + 1] * w; avgN.z += N[i * 3 + 2] * w; avgP.x += P[i * 3] * w; avgP.y += P[i * 3 + 1] * w; avgP.z += P[i * 3 + 2] * w; wsum += w; }
    if (wsum <= 0) return;
    avgP.divideScalar(wsum); if (avgN.lengthSq() < 1e-12) avgN.copy(normalHint); avgN.normalize();
    const sgn = invert ? -1 : 1, s = strength * Math.max(rUser, r * 0.5) * 0.25;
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
      } else if (brush === 'flatten' || brush === 'scrape') {
        const d = (P[x] - avgP.x) * avgN.x + (P[x + 1] - avgP.y) * avgN.y + (P[x + 2] - avgP.z) * avgN.z;
        if (brush === 'scrape' && d * sgn <= 0) continue; // scrape only cuts what sticks out (Ctrl: fills what dips in)
        const t = Math.min(1, w * strength * 0.7); P[x] -= avgN.x * d * t; P[x + 1] -= avgN.y * d * t; P[x + 2] -= avgN.z * d * t;
      } else if (brush === 'pinch' || brush === 'crease') {
        const t = Math.min(1, w * strength * 0.25) * sgn;
        P[x] += (center.x - P[x]) * t; P[x + 1] += (center.y - P[x + 1]) * t; P[x + 2] += (center.z - P[x + 2]) * t;
        if (brush === 'crease') { const c = s * w * 0.8 * sgn; P[x] -= avgN.x * c; P[x + 1] -= avgN.y * c; P[x + 2] -= avgN.z * c; }
      }
    }
  }
  // one dab of paint
  function paintDab(mesh, center, tool, strength) {
    const { near, r } = reach(mesh, center, state.radius / (mesh.scale.x || 1));
    if (!near.length) return;
    const C = mesh.geometry.attributes.color.array, B = mesh.userData.base;
    paintC.set(state.paint);
    const { start, list } = mesh.userData.adj;
    for (let k = 0; k < near.length; k += 2) {
      const i = near[k], d = near[k + 1], w = falloff(d, r), x = i * 3; if (!w && tool !== 'ink') continue;
      if (tool === 'pbrush') { const t = Math.min(1, w * strength * 0.6); C[x] += (paintC.r - C[x]) * t; C[x + 1] += (paintC.g - C[x + 1]) * t; C[x + 2] += (paintC.b - C[x + 2]) * t; }
      else if (tool === 'ink') { if (d < r * 0.8) { const t = Math.min(1, 0.35 + strength); C[x] += (paintC.r - C[x]) * t; C[x + 1] += (paintC.g - C[x + 1]) * t; C[x + 2] += (paintC.b - C[x + 2]) * t; } }
      else if (tool === 'spray') {
        if (Math.random() < w * strength * 0.3) { const j = 0.85 + Math.random() * 0.3; C[x] = Math.min(1, paintC.r * j); C[x + 1] = Math.min(1, paintC.g * j); C[x + 2] = Math.min(1, paintC.b * j); }
      } else if (tool === 'erase') { const t = Math.min(1, w * strength * 0.7); C[x] += (B[x] - C[x]) * t; C[x + 1] += (B[x + 1] - C[x + 1]) * t; C[x + 2] += (B[x + 2] - C[x + 2]) * t; }
      else if (tool === 'soften') {
        let sr = 0, sg = 0, sb = 0; const a = start[i], b = start[i + 1]; if (b === a) continue;
        for (let j = a; j < b; j++) { const v = list[j] * 3; sr += C[v]; sg += C[v + 1]; sb += C[v + 2]; }
        const c = b - a, t = Math.min(1, w * strength * 1.2);
        C[x] += (sr / c - C[x]) * t; C[x + 1] += (sg / c - C[x + 1]) * t; C[x + 2] += (sb / c - C[x + 2]) * t;
      }
    }
    mesh.userData.painted = true;
  }
  function finishDabs(mesh, painted) {
    const geo = mesh.geometry;
    if (painted) { geo.attributes.color.needsUpdate = true; return; }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere(); geo.computeBoundingBox();
  }
  function fillPiece(mesh, hex) {
    if (!mesh) return;
    const c = new THREE.Color(hex), C = mesh.geometry.attributes.color.array;
    for (let i = 0; i < C.length; i += 3) { C[i] = c.r; C[i + 1] = c.g; C[i + 2] = c.b; }
    mesh.geometry.attributes.color.needsUpdate = true; mesh.userData.painted = true; mesh.userData.color = hex;
  }
  function pickColor(hit) {
    const C = hit.object.geometry.attributes.color, i = hit.face ? hit.face.a : 0;
    setPaint('#' + new THREE.Color(C.getX(i), C.getY(i), C.getZ(i)).getHexString());
    toast('💉 Colour picked: ' + state.paint);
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
  // a stroke from one point to the next (in the piece's own space), with dabs spaced along it
  function strokeTo(mesh, local, nrm, brush, invert, strength, last) {
    const step = Math.max(1e-4, state.radius / (mesh.scale.x || 1) * (brush === 'spray' ? 0.35 : 0.25));
    const from = last || local, dist = from.distanceTo(local), count = Math.max(1, Math.min(24, Math.ceil(dist / step)));
    const paint = isPaint(brush);
    for (let k = 1; k <= count; k++) {
      const c = from.clone().lerp(local, k / count), mc = new THREE.Vector3(-c.x, c.y, c.z);
      if (paint) { paintDab(mesh, c, brush, strength); if (state.sym) paintDab(mesh, mc, brush, strength); }
      else { dab(mesh, c, nrm, brush, invert, strength); if (state.sym) dab(mesh, mc, new THREE.Vector3(-nrm.x, nrm.y, nrm.z), brush, invert, strength); }
    }
    finishDabs(mesh, paint);
  }
  let stroke = null;
  function strokeAt(e) {
    const hit = hitAt(e); if (!hit) return;
    const mesh = hit.object, local = mesh.worldToLocal(hit.point.clone());
    const nrm = hit.face ? hit.face.normal.clone() : new THREE.Vector3(0, 1, 0);
    const brush = e.shiftKey && !isPaint(state.brush) ? 'smooth' : state.brush, invert = state.invert !== (e.ctrlKey || e.metaKey);
    strokeTo(mesh, local, nrm, brush, invert, state.strength, stroke.last && stroke.mesh === mesh ? stroke.last : null);
    stroke.mesh = mesh; stroke.last = local;
  }
  // a left-drag on empty space turns the view; on the shape it sculpts or paints
  $('scView').addEventListener('pointerdown', (e) => {
    if (e.target !== canvas) return;
    const onShape = !!hitAt(e) && !(state.brush === 'move');
    const overGizmo = state.brush === 'move' && gizmo.axis;
    orbit.mouseButtons.LEFT = onShape || overGizmo ? null : THREE.MOUSE.ROTATE;
    orbit.touches.ONE = onShape || overGizmo ? null : THREE.TOUCH.ROTATE;
  }, true);
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || state.brush === 'move' && gizmo.axis) return;
    let hit = hitAt(e);
    if (state.brush === 'move') { if (hit) pick(hit.object); return; }
    if (!hit) return;
    // a small brush on a shape with few points: give the shape more points first, so the brush has something to work on
    if (!['fill', 'picker', 'grab'].includes(state.brush) && !e.altKey) {
      let added = 0;
      for (let t = 0; t < 3; t++) {
        const m = hit.object, tris = m.geometry.index ? m.geometry.index.count / 3 : m.geometry.attributes.position.count / 3;
        if (gapAt(m, hit.face) <= (state.radius / (m.scale.x || 1)) * 1.3 || tris * 4 > 120000) break;
        if (!moreDetail(m)) break;
        added++; hit = hitAt(e); if (!hit) return;
      }
      if (added) toast('➕ Added more points to this piece, so the small brush can work on it');
    }
    if (state.brush === 'picker' || (e.altKey && isPaint(state.brush))) { pickColor(hit); if (state.brush === 'picker') setBrush(lastPaint); return; }
    canvas.setPointerCapture(e.pointerId);
    pushUndo();
    if (active !== hit.object) pick(hit.object);
    if (state.brush === 'fill') { fillPiece(hit.object, state.paint); remember(state.paint); save(); return; }
    if (state.brush === 'grab' && !e.shiftKey) { startGrab(hit.object, hit); return; }
    if (isPaint(state.brush)) remember(state.paint);
    stroke = { mesh: null, last: null }; strokeAt(e);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (grab) { moveGrab(e); return; }
    if (stroke) { strokeAt(e); return; }
    // the brush circle follows the mouse
    if (state.brush === 'move' || state.brush === 'fill' || state.brush === 'picker') { ring.visible = ring2.visible = false; canvas.style.cursor = state.brush === 'move' ? '' : 'crosshair'; return; }
    const hit = hitAt(e); ring.visible = !!hit; ring2.visible = !!hit && state.sym;
    canvas.style.cursor = hit ? 'none' : 'grab';
    if (hit) {
      const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      ring.material.color.set(isPaint(state.brush) ? state.paint : '#ffffff');
      ring.position.copy(hit.point); ring.lookAt(hit.point.clone().add(n)); ring.scale.setScalar(state.radius);
      const lp = hit.object.worldToLocal(hit.point.clone()); lp.x = -lp.x; ring2.position.copy(hit.object.localToWorld(lp));
      ring2.quaternion.copy(ring.quaternion); ring2.scale.setScalar(state.radius);
    }
  });
  const end = () => { if (grab || stroke) save(); grab = null; stroke = null; };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', () => { ring.visible = ring2.visible = false; });

  // ---- buttons ----
  const toolButtons = [];
  const makeTool = (box, [id, ico, label, tip]) => {
    const b = document.createElement('button'); b.dataset.b = id; b.title = tip; b.innerHTML = `<span class="ico">${ico}</span><span>${label}</span>`;
    b.onclick = () => setBrush(id); box.appendChild(b); toolButtons.push(b);
  };
  for (const t of BRUSHES) makeTool($('scSculptTools'), t);
  for (const t of PAINTS) makeTool($('scPaintTools'), t);
  let lastPaint = 'pbrush';
  const HINTS = {
    move: 'Click a piece, then drag the arrows. W move · E turn · R resize · drag empty space to turn around',
    fill: 'Click a piece to paint all of it in the paint colour',
    picker: 'Click the model to take its colour',
    paint: 'Paint on the model · Alt+click takes a colour · [ and ] change the size · drag empty space to turn around · wheel to zoom',
    sculpt: 'Drag on the shape to sculpt · Shift = smooth · Ctrl = push in · drag empty space to turn around · wheel to zoom · H to see everything',
  };
  function setBrush(id) {
    state.brush = id; for (const b of toolButtons) b.classList.toggle('on', b.dataset.b === id);
    if (isPaint(id) && id !== 'picker') lastPaint = id;
    if (id === 'move') { if (active) gizmo.attach(active); } else gizmo.detach();
    $('scHint').textContent = HINTS[id] || (isPaint(id) ? HINTS.paint : HINTS.sculpt);
    $('scInvert').disabled = isPaint(id);
  }
  // the paint colour
  function setPaint(hex) { state.paint = hex; $('scColor').value = hex; $('scColorHex').textContent = hex; for (const b of $('scPalette').children) b.classList.toggle('on', b.dataset.c === hex); }
  function remember(hex) {
    state.recent = [hex, ...state.recent.filter((x) => x !== hex)].slice(0, 8);
    const box = $('scRecent'); box.innerHTML = '';
    for (const c of state.recent) { const b = document.createElement('button'); b.className = 'sc-swatch small'; b.style.background = c; b.title = c; b.onclick = () => setPaint(c); box.appendChild(b); }
  }
  for (const c of PALETTE) {
    const b = document.createElement('button'); b.className = 'sc-swatch'; b.dataset.c = c; b.title = c; b.style.background = c;
    b.onclick = () => { setPaint(c); if (!isPaint(state.brush) || state.brush === 'picker') setBrush(lastPaint); };
    $('scPalette').appendChild(b);
  }
  $('scColor').oninput = (e) => setPaint(e.target.value);
  $('scFillPiece').onclick = () => { if (!active) return toast('Pick a piece first'); pushUndo(); fillPiece(active, state.paint); remember(state.paint); save(); };
  for (const [k, label] of SHAPES) {
    const b = document.createElement('button'); b.textContent = label; b.title = 'Add a ' + label.toLowerCase() + ' as a new piece';
    b.onclick = () => { pushUndo(); addShape(k); save(); };
    $('scShapes').appendChild(b);
  }
  // a new piece goes next to the others, where you can see it
  function addShape(k, { at = null, color = null, name = null } = {}) {
    const p = new THREE.Vector3();
    if (at) p.fromArray(at);
    else if (pieces.length) { const bx = new THREE.Box3(); for (const q of pieces) bx.expandByObject(q); p.set(bx.max.x + 0.9, bx.getCenter(new THREE.Vector3()).y, 0); }
    return addPiece(k, { at: p, color, name });
  }
  const showSize = () => { $('scRadius').value = state.radius; $('scRadiusNum').textContent = Math.round(state.radius * 100); $('scStrength').value = state.strength; $('scStrengthNum').textContent = Math.round(state.strength * 100) + '%'; };
  $('scRadius').oninput = (e) => { state.radius = +e.target.value; showSize(); };
  $('scStrength').oninput = (e) => { state.strength = +e.target.value; showSize(); };
  $('scDetail').onchange = (e) => { state.detail = e.target.value; toast('New shapes will have ' + e.target.value + ' detail'); };
  $('scInvert').onclick = () => { state.invert = !state.invert; $('scInvert').textContent = state.invert ? '－ Dig in' : '＋ Add'; $('scInvert').classList.toggle('on', state.invert); };
  $('scSym').onclick = () => { state.sym = !state.sym; $('scSym').classList.toggle('on', state.sym); };
  $('scWire').onclick = () => { state.wire = !state.wire; $('scWire').classList.toggle('on', state.wire); clayMat.wireframe = state.wire; };
  $('scUndo').onclick = undo; $('scRedo').onclick = redo;
  function duplicate(p) { const m = addPiece(p.userData.kind, { geo: p.geometry.clone(), color: p.userData.color, base: p.userData.base.slice() }); m.position.copy(p.position).add(new THREE.Vector3(0.25, 0, 0)); m.quaternion.copy(p.quaternion); m.scale.copy(p.scale); return m; }
  function mirrorCopy(p) {
    const g = p.geometry.clone(); const P = g.attributes.position.array; for (let i = 0; i < P.length; i += 3) P[i] = -P[i];
    const idx = g.index.array; for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } // keep the outside facing out
    g.computeVertexNormals();
    const m = addPiece(p.userData.kind, { geo: g, color: p.userData.color, name: p.userData.name + ' (mirror)', base: p.userData.base.slice() });
    m.position.set(-p.position.x, p.position.y, p.position.z);
    const e = new THREE.Euler().setFromQuaternion(p.quaternion); m.rotation.set(e.x, -e.y, -e.z); m.scale.copy(p.scale); return m;
  }
  function removePiece(p) { scene.remove(p); pieces = pieces.filter((x) => x !== p); pick(pieces[0] || null); }
  function smoothAll(p, times = 2) {
    const P = p.geometry.attributes.position.array, { start, list } = p.userData.adj, n = P.length / 3;
    for (let r = 0; r < times; r++) {
      const Q = P.slice();
      for (let i = 0; i < n; i++) { const a = start[i], b = start[i + 1]; if (b === a) continue; let sx = 0, sy = 0, sz = 0; for (let j = a; j < b; j++) { const v = list[j] * 3; sx += Q[v]; sy += Q[v + 1]; sz += Q[v + 2]; } const c = b - a; P[i * 3] += (sx / c - Q[i * 3]) * 0.5; P[i * 3 + 1] += (sy / c - Q[i * 3 + 1]) * 0.5; P[i * 3 + 2] += (sz / c - Q[i * 3 + 2]) * 0.5; }
    }
    finishDabs(p);
  }
  $('scDup').onclick = () => { if (!active) return; pushUndo(); duplicate(active); save(); };
  $('scMirror').onclick = () => { if (!active) return; pushUndo(); mirrorCopy(active); save(); };
  $('scMore').onclick = () => moreDetail(active);
  $('scSmoothAll').onclick = () => { if (!active) return; pushUndo(); smoothAll(active); save(); };
  $('scDel').onclick = () => { if (!active) return; pushUndo(); removePiece(active); save(); };
  $('scNew').onclick = async () => {
    if (!(await ask('Throw this sculpt away and start again with a ball?', { yes: 'Start again', danger: true }))) return;
    startOver();
  };
  function startOver() { pushUndo(); for (const p of pieces) scene.remove(p); pieces = []; nextNo = 1; addPiece('sphere'); frameAll(); save(); }
  function exportOBJ() {
    if (!pieces.length) return toast('Nothing to export yet');
    const blob = new Blob([toOBJ()], { type: 'text/plain' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'sculpt.obj'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast('⤓ sculpt.obj saved to your downloads');
  }
  $('scExport').onclick = exportOBJ;
  async function useOrFinish() {
    if (edit) return finishEdit();
    if (!pieces.length) { toast('Nothing to use yet'); return null; }
    if (onUse) return onUse(toOBJ(), 'Sculpt');
  }
  $('scUse').onclick = () => useOrFinish();
  $('scBack').onclick = () => close();

  // ---- sculpting a model from the animation: openEdit({ pieces: [{ key, geo, name, colors }], title, onDone }) ----
  let edit = null;
  async function openEdit({ pieces: list, title = 'Sculpt', onDone }) {
    if (!started) { started = true; if (!(await loadSaved())) addPiece('sphere'); }
    edit = { onDone, keys: list.map((x) => x.key), stash: pieces, stashActive: active, stashUndo: [undoStack.splice(0), redoStack.splice(0)] };
    for (const p of pieces) scene.remove(p);
    pieces = []; active = null;
    for (const x of list) {
      const w = weld(x.geo), cols = weldColors(w.map, w.proxy.attributes.position.count, x.colors);
      addPiece('import', { geo: w.proxy, name: x.name, colors: cols, src: { key: x.key, geo: x.geo, map: w.map, orig: x.geo.attributes.position.array.slice() } });
    }
    el.classList.add('editing');
    $('scUse').textContent = '✔ Done'; $('scUse').title = 'Put the sculpted and painted model back into your animation';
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
        res.edited.push({ key: p.userData.src.key, geo: g, painted: !!p.userData.painted });
      } else {
        const g = p.geometry.clone(); g.applyMatrix4(p.matrix);
        res.added.push({ geo: g, color: COLORS[p.userData.color] || p.userData.color, name: p.userData.name, painted: true });
      }
    }
    const still = new Set(pieces.filter((p) => p.userData.src).map((p) => p.userData.src.key));
    res.removed = edit.keys.filter((k) => !still.has(k));
    const done = edit.onDone;
    endEdit();
    return done ? done(res) : null;
  }
  function endEdit() {
    for (const p of pieces) scene.remove(p);
    pieces = edit.stash; active = edit.stashActive; for (const p of pieces) scene.add(p);
    undoStack.length = 0; redoStack.length = 0; undoStack.push(...edit.stashUndo[0]); redoStack.push(...edit.stashUndo[1]);
    edit = null; el.classList.remove('editing');
    $('scUse').textContent = '➜ Use in animation'; $('scUse').title = 'Put this sculpt into your animation as a model';
    $('scBack').textContent = '← Animation'; $('scBack').title = 'Go back to the animator';
    el.querySelector('.sc-title').textContent = 'Sculpt';
    drawPieces(); hide();
  }

  // ---- OBJ file: every piece as its own object, with its paint as colours on the points ----
  function toOBJ() {
    // colours go on each point (v x y z r g b, as the colours look on screen), and the smooth directions (vn) so it looks soft
    const v = new THREE.Vector3(), nm = new THREE.Matrix3(), c = new THREE.Color(), rgb = {};
    const out = ['# Made in the 3D Animator sculpt workspace\n']; let base = 1;
    for (const p of pieces) {
      p.updateMatrixWorld(true); nm.getNormalMatrix(p.matrixWorld);
      out.push(`o ${p.userData.name.replace(/\s+/g, '_')}\n`);
      const P = p.geometry.attributes.position, N = p.geometry.attributes.normal, C = p.geometry.attributes.color; const lines = [];
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(p.matrixWorld); c.setRGB(C.getX(i), C.getY(i), C.getZ(i)).getRGB(rgb, THREE.SRGBColorSpace);
        lines.push(`v ${v.x.toFixed(4)} ${(v.y + 1.2).toFixed(4)} ${v.z.toFixed(4)} ${rgb.r.toFixed(3)} ${rgb.g.toFixed(3)} ${rgb.b.toFixed(3)}`);
      }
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
    for (const p of pieces) p.updateMatrix(); // (the window may be closed, so the drawing loop has not done it)
    saveTimer = setTimeout(() => idbPut({
      v: 2, pieces: pieces.map((p) => ({ kind: p.userData.kind, name: p.userData.name, color: p.userData.color, m: p.matrix.toArray(), pos: b64(p.geometry.attributes.position.array), col: b64(p.geometry.attributes.color.array), base: b64(p.userData.base), idx: b64(p.geometry.index.array), big: p.geometry.index.array instanceof Uint32Array })),
    }), 600);
  }
  async function loadSaved() {
    const d = await idbGet();
    if (!d || !d.pieces || !d.pieces.length) return false;
    for (const s of d.pieces) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(unb64(s.pos, Float32Array), 3));
      g.setIndex(new THREE.BufferAttribute(unb64(s.idx, s.big ? Uint32Array : Uint16Array), 1)); g.computeVertexNormals();
      const cols = s.col ? unb64(s.col, Float32Array) : null; // older saves have one colour per piece
      const m = addPiece(s.kind, { geo: g, name: s.name, color: s.color, colors: cols, base: s.base ? unb64(s.base, Float32Array) : null });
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
  function render() {
    resize();
    const d = cam.position.distanceTo(orbit.target); cam.near = Math.max(0.001, d * 0.002); cam.far = Math.max(100, d * 200); cam.updateProjectionMatrix();
    renderer.render(scene, cam);
  }
  function loop() { if (!running) return; requestAnimationFrame(loop); render(); }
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
    if (e.key === '[') { state.radius = Math.max(0.01, state.radius / 1.15); showSize(); }
    if (e.key === ']') { state.radius = Math.min(0.8, state.radius * 1.15); showSize(); }
    if (e.key === 'Escape') close();
  }
  window.addEventListener('keydown', onKey, true);

  let started = false;
  async function open() {
    el.hidden = false; document.body.classList.add('sculpting');
    if (!started) { started = true; if (!(await loadSaved())) addPiece('sphere'); setBrush('draw'); frameAll(); drawPieces(); }
    running = true; loop();
  }
  function hide() { el.hidden = true; running = false; ring.visible = false; document.body.classList.remove('sculpting'); if (onClose) onClose(); }
  async function close() {
    if (edit) { if (await ask('Leave without changing the model? The sculpting and painting you did here are thrown away.', { yes: 'Leave', danger: true })) endEdit(); return; }
    hide();
  }
  setPaint(state.paint); setBrush('draw');

  // ---- for AI helpers (Claude Code through the connector): the same tools, by name and by points in space ----
  const findPiece = (who) => {
    if (who == null) return active;
    if (typeof who === 'number') return pieces[who] || null;
    const n = String(who).toLowerCase();
    return pieces.find((p) => p.userData.name.toLowerCase() === n) || pieces.find((p) => p.userData.name.toLowerCase().includes(n)) || null;
  };
  const r3 = (v) => v.toArray().map((x) => +x.toFixed(3));
  function describe() {
    return {
      open: !el.hidden, editingModel: edit ? el.querySelector('.sc-title').textContent.replace(/^Sculpt: /, '') : null,
      pieces: pieces.map((p, i) => {
        const b = new THREE.Box3().setFromObject(p);
        return { index: i, name: p.userData.name, picked: p === active, center: r3(b.getCenter(new THREE.Vector3())), size: r3(b.getSize(new THREE.Vector3())), triangles: p.geometry.index.count / 3, painted: !!p.userData.painted };
      }),
      brush: state.brush, size: state.radius, strength: state.strength, mirrorX: state.sym, paintColor: state.paint,
      note: 'Points are in the sculpt space: y is up, the view starts looking along -z. Mirror X copies everything across x = 0 of each piece.',
    };
  }
  // the nearest point on a piece's surface to a point in space (in the piece's own space), and its direction
  function surfacePoint(p, world) {
    const local = p.worldToLocal(new THREE.Vector3(...world)), P = p.geometry.attributes.position.array, N = p.geometry.attributes.normal.array;
    let best = 0, bd = Infinity;
    for (let i = 0; i < P.length / 3; i++) { const d = (P[i * 3] - local.x) ** 2 + (P[i * 3 + 1] - local.y) ** 2 + (P[i * 3 + 2] - local.z) ** 2; if (d < bd) { bd = d; best = i; } }
    return { at: new THREE.Vector3(P[best * 3], P[best * 3 + 1], P[best * 3 + 2]), n: new THREE.Vector3(N[best * 3], N[best * 3 + 1], N[best * 3 + 2]), i: best };
  }
  const api = {
    describe,
    open: async () => { await open(); return describe(); },
    pick: ({ piece }) => { const p = findPiece(piece); if (!p) throw new Error('No piece called ' + piece); pick(p); return describe(); },
    addShape: ({ shape = 'sphere', at, color, name, size }) => {
      if (!SHAPES.some((s) => s[0] === shape)) throw new Error('shape must be one of: ' + SHAPES.map((s) => s[0]).join(' '));
      pushUndo(); const p = addShape(shape, { at, name }); if (color) { fillPiece(p, color); p.userData.base = p.geometry.attributes.color.array.slice(); p.userData.painted = false; }
      if (size) p.scale.setScalar(+size); save(); return describe();
    },
    stroke: ({ piece, points, brush = 'draw', size, strength, invert = false, color, mirror }) => {
      const p = findPiece(piece); if (!p) throw new Error('No piece called ' + piece);
      if (![...BRUSHES.map((b) => b[0]), ...PAINTS.map((b) => b[0])].includes(brush) || ['move', 'fill', 'picker', 'grab'].includes(brush)) throw new Error('brush must be one of: draw clay smooth flatten scrape inflate pinch crease pbrush ink spray soften erase');
      if (!Array.isArray(points) || !points.length) throw new Error('points: a list of [x, y, z]');
      const keep = { radius: state.radius, strength: state.strength, sym: state.sym, paint: state.paint };
      if (size) state.radius = +size; if (strength) state.strength = +strength; if (mirror !== undefined) state.sym = !!mirror; if (color) state.paint = color;
      pushUndo(); pick(p);
      let last = null;
      for (const w of points) { const sp = surfacePoint(p, w); strokeTo(p, sp.at, sp.n, brush, !!invert, state.strength, last); last = sp.at; }
      if (isPaint(brush)) remember(state.paint);
      Object.assign(state, { radius: keep.radius, strength: keep.strength, sym: keep.sym }); setPaint(color ? state.paint : keep.paint);
      save(); return describe();
    },
    fill: ({ piece, color }) => { const p = findPiece(piece); if (!p) throw new Error('No piece called ' + piece); pushUndo(); fillPiece(p, color || state.paint); save(); return describe(); },
    transform: ({ piece, position, rotation, scale }) => {
      const p = findPiece(piece); if (!p) throw new Error('No piece called ' + piece); pushUndo();
      if (position) p.position.fromArray(position);
      if (rotation) p.rotation.set(...rotation.map((d) => THREE.MathUtils.degToRad(d)));
      if (scale != null) { if (Array.isArray(scale)) p.scale.fromArray(scale); else p.scale.setScalar(+scale); }
      save(); return describe();
    },
    copy: ({ piece, mirror = false }) => { const p = findPiece(piece); if (!p) throw new Error('No piece called ' + piece); pushUndo(); if (mirror) mirrorCopy(p); else duplicate(p); save(); return describe(); },
    remove: ({ piece }) => { const p = findPiece(piece); if (!p) throw new Error('No piece called ' + piece); pushUndo(); removePiece(p); save(); return describe(); },
    moreDetail: ({ piece }) => { const p = findPiece(piece); if (!p) throw new Error('No piece called ' + piece); moreDetail(p); return describe(); },
    smoothAll: ({ piece, times = 2 }) => { const p = findPiece(piece); if (!p) throw new Error('No piece called ' + piece); pushUndo(); smoothAll(p, Math.min(20, times)); save(); return describe(); },
    undo: () => { undo(); return describe(); },
    startOver: () => { if (edit) throw new Error('Not while a model from the scene is open: use cancel'); startOver(); return describe(); },
    screenshot: ({ width = 800, turn = 0, tilt = 0 } = {}) => {
      // a picture of the sculpt from the front (turned around it by "turn" degrees), without the brush circle
      const keepPos = cam.position.clone(), keepT = orbit.target.clone(); const rv = [ring.visible, ring2.visible, gizmoHelper.visible];
      ring.visible = ring2.visible = false; gizmoHelper.visible = false;
      frameAll();
      if (turn || tilt) { const off = cam.position.clone().sub(orbit.target); off.applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(turn)); const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), off).normalize(); off.applyAxisAngle(right, -THREE.MathUtils.degToRad(tilt)); cam.position.copy(orbit.target).add(off); cam.lookAt(orbit.target); }
      render();
      const W = Math.max(160, Math.min(1600, width | 0)), H = Math.round(W * canvas.height / Math.max(1, canvas.width));
      const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(canvas, 0, 0, W, H);
      const url = c.toDataURL('image/jpeg', 0.85);
      cam.position.copy(keepPos); orbit.target.copy(keepT); orbit.update(); [ring.visible, ring2.visible, gizmoHelper.visible] = rv; render();
      return url;
    },
    finish: async () => { const r = await useOrFinish(); return r; },
    cancel: () => { if (edit) endEdit(); else hide(); return 'closed'; },
    close: () => { if (edit) throw new Error('A model from the scene is open: use done or cancel'); hide(); return 'closed'; },
  };
  return { open, openEdit, close, isOpen: () => !el.hidden, isEditing: () => !!edit, toOBJ, api };
}
