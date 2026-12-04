// Blocky Animator — main program.
// A tiny 3D animator for Minecraft-style and Roblox-style videos. Runs fully in the browser.
import * as THREE from 'three';
import { OrbitControls } from '../lib/addons/controls/OrbitControls.js';
import { TransformControls } from '../lib/addons/controls/TransformControls.js';
import { GLTFLoader } from '../lib/addons/loaders/GLTFLoader.js';
import { FBXLoader } from '../lib/addons/loaders/FBXLoader.js';
import { OBJLoader } from '../lib/addons/loaders/OBJLoader.js';
import { tex, blockMaterials } from './textures.js';
import { buildPixelGuy, buildBlockyGuy, setPixelSkin, setBlockyColor, setShirtPicture, applyFace, composeSkin, colorKey } from './characters.js';
import { EXPRESSIONS, DEFAULT_FACE } from './faces.js';
import { PRESETS } from './presets.js';
import { scanModel } from './scanner.js';
import { openSkinEditor, initSkinEditor } from './skineditor.js';

const $ = (id) => document.getElementById(id);
const VIDEO_ASPECT = 16 / 9;
const deg = THREE.MathUtils.degToRad;

// ===========================================================================
// 3D setup
// ===========================================================================
const canvas = $('canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#87ceeb');
scene.add(new THREE.HemisphereLight(0xffffff, 0x556644, 1.4));
const sun = new THREE.DirectionalLight(0xffffff, 1.8);
sun.position.set(8, 14, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 50 });
scene.add(sun);

const editCam = new THREE.PerspectiveCamera(50, 1, 0.05, 500);
editCam.position.set(5, 4, 7);
const shotCam = new THREE.PerspectiveCamera(45, VIDEO_ASPECT, 0.05, 500);
shotCam.position.set(0, 1.4, 6); shotCam.lookAt(0, 1, 0);
scene.add(shotCam);

const orbit = new OrbitControls(editCam, canvas);
orbit.target.set(0, 1, 0); orbit.update();
const gizmo = new TransformControls(editCam, canvas);
gizmo.setSize(0.85);
const gizmoHelper = gizmo.getHelper ? gizmo.getHelper() : gizmo;
scene.add(gizmoHelper);

const editorOnly = new THREE.Group(); scene.add(editorOnly);
const grid = new THREE.GridHelper(60, 60, 0x000000, 0x000000);
grid.material.opacity = 0.12; grid.material.transparent = true; grid.position.y = 0.002;
editorOnly.add(grid);

const groundTex = tex('grassTop').clone();
groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping; groundTex.repeat.set(60, 60); groundTex.needsUpdate = true;
const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
scene.add(ground);

// the little camera you see in the world
const camGizmo = new THREE.Group();
{
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.35), new THREE.MeshStandardMaterial({ color: 0x333333 }));
  body.position.z = 0.17;
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.14, 16), new THREE.MeshStandardMaterial({ color: 0x111111 }));
  lens.rotation.x = Math.PI / 2; lens.position.z = -0.06;
  const rec = new THREE.Mesh(new THREE.SphereGeometry(0.035), new THREE.MeshBasicMaterial({ color: 0xff3333 }));
  rec.position.set(0.1, 0.13, 0.25);
  const d = 1.2, h = Math.tan(deg(shotCam.fov / 2)) * d, w = h * VIDEO_ASPECT;
  const p = [[-w, h], [w, h], [w, -h], [-w, -h]].map(([x, y]) => new THREE.Vector3(x, y, -d));
  const o = new THREE.Vector3();
  const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([o, p[0], o, p[1], o, p[2], o, p[3], p[0], p[1], p[1], p[2], p[2], p[3], p[3], p[0]]),
    new THREE.LineBasicMaterial({ color: 0xffd23f }));
  [body, lens, rec].forEach((m) => { m.userData.pick = { objId: 'camera', nodeId: 'camera' }; });
  camGizmo.add(body, lens, rec, lines);
}
shotCam.add(camGizmo);

// ===========================================================================
// Things in the scene
// ===========================================================================
const objects = [];          // every character / block / model
const nodes = new Map();     // nodeId → the 3D piece that can be animated
const restPose = new Map();  // nodeId → its starting pose (for "Reset part")
let nextId = 1;
nodes.set('camera', shotCam);

const pack = (o) => [...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray()];
const unpack = (o, a) => { o.position.fromArray(a, 0); o.quaternion.fromArray(a, 3); o.scale.fromArray(a, 7); };
function registerNode(id, o) { nodes.set(id, o); restPose.set(id, pack(o)); }
function markPick(root, objId, nodeId) {
  root.traverse((m) => { if (m.isMesh) { m.userData.pick = { objId, nodeId }; m.castShadow = true; m.receiveShadow = true; } });
}
const objectById = (id) => objects.find((o) => o.id === id);
const isCharacter = (o) => o && (o.type === 'pixel' || o.type === 'blocky' || (o.type === 'model' && o.kind !== 'object'));

const JOINT_LABEL = {
  root: 'Whole body', body: 'Body', head: 'Head', armL: 'Left arm', forearmL: 'Left elbow', armR: 'Right arm', forearmR: 'Right elbow',
  legL: 'Left leg', shinL: 'Left knee', legR: 'Right leg', shinR: 'Right knee',
};
const PICK_ORDER = ['body', 'head', 'armL', 'armR', 'forearmL', 'forearmR', 'legL', 'legR', 'shinL', 'shinR'];

// Hook up a character's joints so they can be picked and animated
function setupJoints(obj, jointObjs, pickMode = 'pieces') {
  obj.joints = {}; obj.parts = [];
  for (const [name, o] of Object.entries(jointObjs)) {
    const id = obj.id + '/' + name;
    registerNode(id, o); obj.joints[name] = id;
    obj.parts.push({ nodeId: id, label: JOINT_LABEL[name] || name });
  }
  if (pickMode === 'near') markPick(obj.root, obj.id, '@near');
  else {
    markPick(obj.root, obj.id, obj.id + '/root');
    for (const n of PICK_ORDER) if (jointObjs[n]) markPick(jointObjs[n], obj.id, obj.joints[n]);
    // the chest picks the whole body (click again for just the body)
    if (obj.joints.body) obj.root.traverse((m) => { if (m.isMesh && m.userData.pick.nodeId === obj.joints.body) m.userData.pick = { objId: obj.id, nodeId: obj.joints.root }; });
  }
  computeNeutral(obj);
}

// Remember how each joint sits when standing normally; ready-made moves are measured from this.
function computeNeutral(obj) {
  obj.root.updateMatrixWorld(true);
  const rootInv = obj.root.getWorldQuaternion(new THREE.Quaternion()).invert();
  obj.neutral = {};
  for (const [name, id] of Object.entries(obj.joints)) {
    const o = nodes.get(id);
    const w = rootInv.clone().multiply(o.getWorldQuaternion(new THREE.Quaternion()));
    obj.neutral[name] = { q: o.quaternion.clone(), p: o.position.clone(), s: o.scale.clone(), w, wInv: w.clone().invert() };
  }
  obj.F = obj.F || new THREE.Quaternion();
  obj.k = obj.k || 1;
}

// ---- built-in characters ----
async function buildCharacter(obj) {
  const rig = obj.type === 'pixel' ? buildPixelGuy(obj) : buildBlockyGuy(obj);
  obj.root = rig.root;
  obj.kind = obj.type === 'pixel' ? 'minecraft' : 'roblox';
  setupJoints(obj, rig.J);
  if (obj.type === 'pixel' && obj.data.skin) { await setPixelSkin(obj, obj.data.skin); markPick(obj.root, obj.id, obj.id + '/root'); setupPickAgain(obj); }
  obj.data.faceKeys = obj.data.faceKeys || [];
}
function setupPickAgain(obj) {
  for (const n of PICK_ORDER) if (obj.joints[n]) markPick(nodes.get(obj.joints[n]), obj.id, obj.joints[n]);
  obj.root.traverse((m) => { if (m.isMesh && m.userData.pick.nodeId === obj.joints.body) m.userData.pick = { objId: obj.id, nodeId: obj.joints.root }; });
}

// ---- blocks ----
function buildBlock(obj) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), blockMaterials(obj.data.blockType));
  mesh.position.y = 0.5;
  obj.root = new THREE.Group(); obj.root.add(mesh);
  obj.kind = 'object';
  registerNode(obj.id + '/root', obj.root);
  obj.joints = { root: obj.id + '/root' };
  obj.parts = [{ nodeId: obj.id + '/root', label: 'Block' }];
  markPick(obj.root, obj.id, obj.id + '/root');
}

// ---- uploaded models: load, scan, rig ----
function dataURLToBuffer(url) {
  const bin = atob(url.split(',')[1]); const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return buf.buffer;
}
async function loadModelFile(data) {
  const fmt = data.format || 'glb';
  const buf = dataURLToBuffer(data.model);
  if (fmt === 'fbx') return new FBXLoader().parse(buf, '');
  if (fmt === 'obj') return new OBJLoader().parse(new TextDecoder().decode(buf));
  const gltf = await new Promise((res, rej) => new GLTFLoader().parse(buf, '', res, rej));
  return gltf.scene;
}
async function buildModel(obj) {
  const model = await loadModelFile(obj.data);
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.isSkinnedMesh) o.frustumCulled = false; } });
  // make it about as tall as a person (2 blocks) and stand it on the floor
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const big = Math.max(size.x, size.y, size.z) || 1;
  const k = 2 / (size.y > big * 0.3 ? size.y : big);
  const holder = new THREE.Group(); holder.scale.setScalar(k);
  model.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  holder.add(model);
  obj.root = new THREE.Group(); obj.root.add(holder);
  // texture size helps to spot Minecraft models (64x64 pictures)
  let texSize = 0;
  model.traverse((o) => { const m = o.isMesh && (Array.isArray(o.material) ? o.material[0] : o.material); if (m && m.map && m.map.image && !texSize) texSize = m.map.image.width; });
  const scan = scanModel(model, { texSize });
  obj.kind = scan.kind === 'object' ? 'object' : scan.kind;
  obj.scanLabel = scan.label; obj.F = scan.F; obj.k = 1;
  if (scan.kind === 'object') {
    registerNode(obj.id + '/root', obj.root);
    obj.joints = { root: obj.id + '/root' };
    obj.parts = [{ nodeId: obj.id + '/root', label: 'Whole thing' }];
    markPick(obj.root, obj.id, obj.id + '/root');
  } else {
    setupJoints(obj, { root: obj.root, ...scan.joints }, scan.mode === 'bones' ? 'near' : 'pieces');
    obj.scanLabel += ' · ' + (Object.keys(scan.joints).length) + ' joints';
  }
  // any other bones can still be picked from a list
  const used = new Set(Object.values(obj.joints).map((id) => nodes.get(id)));
  let i = 0;
  model.traverse((o) => {
    if (o.isBone && !used.has(o) && i < 150) {
      const id = obj.id + '/b' + i++;
      registerNode(id, o); obj.parts.push({ nodeId: id, label: '🦴 ' + (o.name || 'Bone ' + i) });
    }
  });
  obj.scan = scan;
}

async function addObject(type, data = {}, id = null, select = true) {
  const obj = { id: id || ('o' + nextId++), type, data: { ...data }, name: '' };
  const n = objects.filter((o) => o.type === type).length + 1;
  if (type === 'pixel') { obj.name = data.name || 'Minecraft guy ' + n; await buildCharacter(obj); }
  if (type === 'blocky') { obj.name = data.name || 'Roblox guy ' + n; await buildCharacter(obj); }
  if (type === 'block') { obj.name = data.name || 'Block'; buildBlock(obj); }
  if (type === 'model') { obj.name = data.name || 'Model'; await buildModel(obj); }
  obj.data.name = obj.name;
  scene.add(obj.root);
  objects.push(obj);
  if (select) selectNode(obj.joints.root);
  return obj;
}

function removeObject(obj) {
  if (selected && selected.objId === obj.id) selectNode(null);
  scene.remove(obj.root);
  for (const p of obj.parts) { nodes.delete(p.nodeId); restPose.delete(p.nodeId); }
  for (const k of keys.values()) for (const n of Object.keys(k)) if (n.startsWith(obj.id + '/')) delete k[n];
  for (const [f, k] of [...keys]) if (!Object.keys(k).length) keys.delete(f);
  objects.splice(objects.indexOf(obj), 1);
  tracksDirty = true; drawKeyDots(); changed();
}

function spawnSpot() {
  const p = orbit.target.clone(); p.y = 0; p.x = Math.round(p.x); p.z = Math.round(p.z);
  for (let i = 0; i < 40 && objects.some((o) => o.root.position.distanceTo(p) < 0.9); i++) p.x += 1;
  return p;
}

// ===========================================================================
// Animation: poses saved on frames, frames in between are filled in
// ===========================================================================
const state = { fps: 30, seconds: 5, frame: 0, playing: false, view: 'free', autoKey: true, ease: 'smooth', repeat: 2 };
const keys = new Map();   // frame → { nodeId: pose }   (pose[10] = 1 means "straight in-between")
let tracks = new Map(), tracksDirty = true;
const totalFrames = () => Math.round(state.fps * state.seconds);

function nodesOf(sel) {
  if (!sel) return [...nodes.keys()];
  if (sel.objId === 'camera') return ['camera'];
  const o = objectById(sel.objId); return o ? o.parts.map((p) => p.nodeId) : [];
}
function saveKey(frame = state.frame, ids = nodesOf(selected)) {
  const k = keys.get(frame) || {};
  for (const id of ids) { const o = nodes.get(id); if (o) k[id] = pack(o); }
  keys.set(frame, k); tracksDirty = true; drawKeyDots(); changed();
}
function deleteKey(frame = state.frame, ids = null) {
  const k = keys.get(frame); if (!k) return false;
  let did = false;
  if (!ids) { keys.delete(frame); did = true; }
  else { for (const id of ids) if (k[id]) { delete k[id]; did = true; } if (!Object.keys(k).length) keys.delete(frame); }
  if (did) { tracksDirty = true; drawKeyDots(); evaluate(state.frame); changed(); }
  return did;
}
function rebuildTracks() {
  tracks = new Map();
  for (const f of [...keys.keys()].sort((a, b) => a - b)) for (const [id, t] of Object.entries(keys.get(f))) {
    if (!tracks.has(id)) tracks.set(id, []); tracks.get(id).push([f, t]);
  }
  tracksDirty = false;
}

const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
function evaluate(frame) {
  if (tracksDirty) rebuildTracks();
  for (const [id, list] of tracks) {
    const o = nodes.get(id); if (!o) continue;
    let i = 0; while (i < list.length && list[i][0] <= frame) i++;
    const a = list[Math.max(0, i - 1)], b = list[Math.min(list.length - 1, i)];
    if (a === b || frame <= a[0]) { unpack(o, a[1]); continue; }
    if (frame >= b[0]) { unpack(o, b[1]); continue; }
    let t = (frame - a[0]) / (b[0] - a[0]);
    const A = a[1], B = b[1];
    if (state.ease === 'smooth' && A[10] !== 1) t = t * t * (3 - 2 * t);
    o.position.set(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
    _qa.fromArray(A, 3); _qb.fromArray(B, 3); o.quaternion.slerpQuaternions(_qa, _qb, t);
    o.scale.set(A[7] + (B[7] - A[7]) * t, A[8] + (B[8] - A[8]) * t, A[9] + (B[9] - A[9]) * t);
  }
  for (const obj of objects) {
    if (obj.type !== 'pixel' && obj.type !== 'blocky') continue;
    const f = faceAt(obj, frame), s = JSON.stringify(f);
    if (obj._faceShown !== s) { obj._faceShown = s; applyFace(obj, f); }
  }
}
function setFrame(f) {
  state.frame = Math.max(0, Math.min(totalFrames() - 1, Math.round(f)));
  evaluate(state.frame); updateTimelineUI();
}

// ---- faces over time ----
function faceAt(obj, frame) {
  let face = DEFAULT_FACE;
  for (const [f, fc] of obj.data.faceKeys || []) if (f <= frame) face = fc; else break;
  return face;
}
function setFace(patch) {
  const obj = selObj(); if (!obj || !obj.data.faceKeys) return;
  pushUndo();
  const next = { ...DEFAULT_FACE, ...faceAt(obj, state.frame), ...patch };
  obj.data.faceKeys = obj.data.faceKeys.filter(([f]) => f !== state.frame).concat([[state.frame, next]]).sort((a, b) => a[0] - b[0]);
  evaluate(state.frame); drawKeyDots(); updateFaceUI(); changed();
}

// ---- ready-made moves ----
function jointLocal(obj, name, euler) {
  const n = obj.neutral[name];
  const Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(deg(euler[0]), deg(euler[1]), deg(euler[2])));
  const Qf = obj.F.clone().multiply(Q).multiply(obj.F.clone().invert());
  return n.q.clone().multiply(n.wInv.clone().multiply(Qf).multiply(n.w));
}
function applyPreset(obj, P) {
  pushUndo();
  const nf = Math.max(2, Math.round(P.frames * state.fps / 30));
  const total = P.loop ? nf * state.repeat : nf;
  const start = state.frame, end = start + total;
  if (end > totalFrames() - 1) { state.seconds = Math.ceil((end + 1) / state.fps); $('seconds').value = state.seconds; drawTicks(); }
  evaluate(start);
  const rootNode = nodes.get(obj.joints.root);
  const bp = rootNode.position.clone(), bq = rootNode.quaternion.clone(), bs = rootNode.scale.clone();
  const ids = obj.parts.map((p) => p.nodeId);
  for (const [f, k] of [...keys]) if (f > start && f <= end) { for (const id of ids) delete k[id]; if (!Object.keys(k).length) keys.delete(f); }
  const forward = $('moveForward').checked;
  const frames = []; for (let f = 0; f < total; f += 2) frames.push(f); frames.push(total);
  for (const f of frames) {
    const t = P.loop ? (f % nf) / nf : Math.min(1, f / nf);
    const pose = P.fn(t);
    const k = keys.get(start + f) || {};
    for (const [name, id] of Object.entries(obj.joints)) {
      if (name === 'root') continue;
      const n = obj.neutral[name];
      const q = jointLocal(obj, name, pose.j[name] || [0, 0, 0]);
      k[id] = [...n.p.toArray(), ...q.toArray(), ...n.s.toArray(), 1];
    }
    const r = pose.r || {};
    const dist = forward && P.move ? P.move * (f / nf) * obj.k : 0;
    const off = new THREE.Vector3((r.x || 0) * obj.k, (r.y || 0) * obj.k, (r.z || 0) * obj.k + dist).applyQuaternion(obj.F).applyQuaternion(bq);
    const rq = new THREE.Quaternion().setFromEuler(new THREE.Euler(deg(r.rx || 0), deg(r.ry || 0), deg(r.rz || 0)));
    const q = bq.clone().multiply(obj.F.clone().multiply(rq).multiply(obj.F.clone().invert()));
    k[obj.joints.root] = [...bp.clone().add(off).toArray(), ...q.toArray(), ...bs.toArray(), 1];
    keys.set(start + f, k);
  }
  tracksDirty = true; drawKeyDots();
  toast(`${P.emoji} ${P.label}: frames ${start} → ${end}`);
  setFrame(start); play(); changed();
}

// ===========================================================================
// Undo
// ===========================================================================
const undoStack = [];
function pushUndo() {
  undoStack.push({ keys: JSON.stringify([...keys]), pose: Object.fromEntries([...nodes].map(([id, o]) => [id, pack(o)])),
    faces: objects.map((o) => [o.id, JSON.stringify(o.data.faceKeys || [])]), seconds: state.seconds });
  if (undoStack.length > 80) undoStack.shift();
}
function undo() {
  const u = undoStack.pop(); if (!u) { toast('Nothing to undo'); return; }
  keys.clear(); for (const [f, k] of JSON.parse(u.keys)) keys.set(f, k);
  for (const [id, t] of Object.entries(u.pose)) { const o = nodes.get(id); if (o) unpack(o, t); }
  for (const [id, f] of u.faces) { const o = objectById(id); if (o && o.data.faceKeys) o.data.faceKeys = JSON.parse(f); }
  state.seconds = u.seconds; $('seconds').value = u.seconds; drawTicks();
  tracksDirty = true; drawKeyDots(); evaluate(state.frame); updateFaceUI(); changed();
  toast('↩️ Undone');
}

// ===========================================================================
// Picking
// ===========================================================================
let selected = null; // { objId, nodeId }
const selObj = () => selected && objectById(selected.objId);
const raycaster = new THREE.Raycaster();

function selectNode(nodeId) {
  if (!nodeId) { selected = null; gizmo.detach(); updateSelUI(); return; }
  const objId = nodeId === 'camera' ? 'camera' : nodeId.split('/')[0];
  selected = { objId, nodeId };
  if (state.view === 'shot' && nodeId === 'camera') gizmo.detach(); else gizmo.attach(nodes.get(nodeId));
  const obj = selObj();
  const whole = nodeId === 'camera' || (obj && nodeId === obj.joints.root);
  setMode(whole ? 'translate' : 'rotate');
  updateSelUI(); drawKeyDots();
}
function setMode(mode) {
  gizmo.setMode(mode);
  gizmo.setSpace(mode === 'translate' ? 'world' : 'local');
  for (const [id, m] of [['modeMove', 'translate'], ['modeTurn', 'rotate'], ['modeSize', 'scale']]) $(id).classList.toggle('on', m === mode);
  updateHint();
}

// nearest joint to a clicked point (for skinned models)
const CHILD = { body: 'head', armL: 'forearmL', armR: 'forearmR', legL: 'shinL', legR: 'shinR' };
function nearestJoint(obj, p) {
  let best = null, bd = Infinity;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), seg = new THREE.Line3();
  for (const [name, id] of Object.entries(obj.joints)) {
    if (name === 'root') continue;
    const o = nodes.get(id); o.getWorldPosition(a);
    const child = CHILD[name] && obj.joints[CHILD[name]] ? nodes.get(obj.joints[CHILD[name]]) : o.children.find((c) => c.isBone);
    if (child) child.getWorldPosition(b); else b.copy(a).add(new THREE.Vector3(0, name === 'head' ? 0.35 : -0.3, 0));
    seg.set(a, b);
    const d = seg.closestPointToPoint(p, true, new THREE.Vector3()).distanceTo(p);
    if (d < bd) { bd = d; best = name; }
  }
  return best;
}

function viewRect() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (state.view !== 'shot') return { x: 0, y: 0, w, h };
  let vw = w, vh = w / VIDEO_ASPECT; if (vh > h) { vh = h; vw = h * VIDEO_ASPECT; }
  return { x: (w - vw) / 2, y: (h - vh) / 2, w: vw, h: vh };
}
const activeCam = () => (state.view === 'shot' ? shotCam : editCam);
function isShown(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }

let downAt = null;
canvas.addEventListener('pointerdown', (e) => { downAt = gizmo.axis ? null : { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerup', (e) => {
  if (!downAt || gizmo.dragging) return;
  const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y); downAt = null;
  if (moved > 6 || e.button !== 0) return;
  const r = canvas.getBoundingClientRect(), v = viewRect();
  raycaster.setFromCamera(new THREE.Vector2(((e.clientX - r.left - v.x) / v.w) * 2 - 1, -((e.clientY - r.top - v.y) / v.h) * 2 + 1), activeCam());
  const targets = [];
  scene.traverse((o) => { if (o.isMesh && o.userData.pick && isShown(o)) { if (o.isSkinnedMesh) o.boundingSphere = null; targets.push(o); } });
  const hit = raycaster.intersectObjects(targets, false)[0];
  if (!hit) { selectNode(null); return; }
  let { objId, nodeId } = hit.object.userData.pick;
  const obj = objectById(objId);
  if (nodeId === '@near') {
    const j = nearestJoint(obj, hit.point);
    nodeId = (!j || j === 'body') ? obj.joints.root : obj.joints[j];
  }
  // clicking the chest again picks just the body (to bend it)
  if (obj && selected && selected.nodeId === nodeId && nodeId === obj.joints.root && obj.joints.body) nodeId = obj.joints.body;
  selectNode(nodeId);
});

gizmo.addEventListener('dragging-changed', (e) => {
  orbit.enabled = !e.value;
  if (e.value) pushUndo();
  else if (state.autoKey) { saveKey(); firstKeyHint(); } else changed();
});
orbit.addEventListener('start', () => { if (state.view === 'shot') pushUndo(); });
orbit.addEventListener('end', () => { if (state.view === 'shot') { if (state.autoKey) saveKey(state.frame, ['camera']); else changed(); } });

// ===========================================================================
// Views
// ===========================================================================
const freeTarget = orbit.target.clone();
function setView(v) {
  if (state.playing) stop();
  state.view = v;
  $('viewFree').classList.toggle('on', v === 'free');
  $('viewShot').classList.toggle('on', v === 'shot');
  if (v === 'shot') {
    freeTarget.copy(orbit.target);
    orbit.object = shotCam; gizmo.camera = shotCam;
    const dir = shotCam.getWorldDirection(new THREE.Vector3());
    orbit.target.copy(shotCam.position).addScaledVector(dir, Math.max(2, shotCam.position.distanceTo(freeTarget)));
    if (selected && selected.nodeId === 'camera') gizmo.detach();
  } else {
    orbit.object = editCam; gizmo.camera = editCam;
    orbit.target.copy(freeTarget);
    if (selected) gizmo.attach(nodes.get(selected.nodeId));
  }
  orbit.update(); updatePip(); updateHint();
}
function putCameraHere() {
  pushUndo();
  shotCam.position.copy(editCam.position); shotCam.quaternion.copy(editCam.quaternion);
  if (state.autoKey) saveKey(state.frame, ['camera']); else changed();
  toast('📍 Camera placed! The small window shows what it films.');
}
function updatePip() { $('pip').hidden = !($('pipToggle').checked && state.view === 'free'); }
function updateHint() {
  let t;
  if (state.view === 'shot') t = '🎥 This is what the video shows. Drag to aim, scroll to zoom.';
  else if (!selected) t = 'Click a body part to pick it';
  else {
    const obj = selObj();
    const name = selected.objId === 'camera' ? 'camera' : (obj && obj.parts.find((p) => p.nodeId === selected.nodeId) || {}).label || 'it';
    const how = gizmo.mode === 'rotate' ? 'drag the colored rings to turn' : gizmo.mode === 'scale' ? 'drag the boxes to resize' : 'drag the arrows to move';
    t = `Picked: ${name.replace('🦴 ', '')} — ${how}`;
  }
  $('hint').textContent = t;
}

// ===========================================================================
// Drawing
// ===========================================================================
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const pr = renderer.getPixelRatio();
  if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr)) renderer.setSize(w, h, false);
  editCam.aspect = w / Math.max(1, h); editCam.updateProjectionMatrix();
}
function editorStuff(on) { editorOnly.visible = on; camGizmo.visible = on; gizmoHelper.visible = on; }

function renderShot(x, y, w, h) {
  const H = canvas.clientHeight;
  renderer.setScissorTest(true);
  renderer.setViewport(x, H - y - h, w, h); renderer.setScissor(x, H - y - h, w, h);
  shotCam.aspect = VIDEO_ASPECT; shotCam.updateProjectionMatrix();
  renderer.render(scene, shotCam);
  renderer.setScissorTest(false);
}
function draw() {
  resize();
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (state.view === 'shot') {
    editorStuff(false); gizmoHelper.visible = !!gizmo.object;
    renderer.setViewport(0, 0, w, h); renderer.setClearColor(0x111111); renderer.clear();
    const v = viewRect(); renderShot(v.x, v.y, v.w, v.h);
  } else {
    editorStuff(true);
    renderer.setViewport(0, 0, w, h);
    renderer.render(scene, editCam);
    if (!$('pip').hidden) {
      const pr = $('pip').getBoundingClientRect(), cr = canvas.getBoundingClientRect();
      editorStuff(false);
      renderShot(pr.left - cr.left + 3, pr.top - cr.top + 3, pr.width - 6, pr.height - 6);
      editorStuff(true);
    }
  }
}

let lastTime = performance.now(), playAcc = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = (now - lastTime) / 1000; lastTime = now;
  if (state.playing && !rendering) {
    playAcc += dt; const step = 1 / state.fps;
    if (playAcc >= step) {
      const n = Math.floor(playAcc / step); playAcc -= n * step;
      let f = state.frame + n; if (f >= totalFrames()) f = 0;
      setFrame(f);
    }
  }
  if (!rendering) draw();
}

// ===========================================================================
// Timeline
// ===========================================================================
const pct = (f) => (totalFrames() <= 1 ? 0 : f / (totalFrames() - 1)) * 100;
function updateTimelineUI() {
  $('playhead').style.left = pct(state.frame) + '%';
  $('frameLabel').textContent = `Frame ${state.frame} · ${(state.frame / state.fps).toFixed(1)}s`;
}
function drawTicks() {
  const el = $('ticks'); el.innerHTML = '';
  const every = state.seconds > 40 ? 10 : state.seconds > 15 ? 5 : 1;
  for (let s = 0; s <= state.seconds; s += every) {
    const t = document.createElement('div'); t.className = 'tick';
    t.style.left = pct(Math.min(totalFrames() - 1, s * state.fps)) + '%'; t.textContent = s + 's';
    el.appendChild(t);
  }
}
function drawKeyDots() {
  const el = $('keyDots'); el.innerHTML = '';
  const mine = new Set(selected ? nodesOf(selected) : []);
  for (const [f, k] of keys) {
    if (f >= totalFrames()) continue;
    const d = document.createElement('div');
    const my = Object.keys(k).filter((id) => mine.has(id));
    // big dot = a pose you saved, small dots = a ready-made move
    d.className = 'keydot' + (!my.length ? '' : my.every((id) => k[id][10] === 1) ? ' move' : ' mine');
    d.style.left = pct(f) + '%';
    el.appendChild(d);
  }
  const obj = selObj();
  if (obj && obj.data.faceKeys) for (const [f] of obj.data.faceKeys) {
    const d = document.createElement('div'); d.className = 'facedot'; d.style.left = pct(f) + '%'; el.appendChild(d);
  }
  updateTimelineUI();
}
function trackFrame(e) {
  const r = $('trackIn').getBoundingClientRect();
  return Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (totalFrames() - 1));
}
let scrubbing = false;
$('track').addEventListener('pointerdown', (e) => { stop(); scrubbing = true; $('track').setPointerCapture(e.pointerId); setFrame(trackFrame(e)); });
$('track').addEventListener('pointermove', (e) => { if (scrubbing) setFrame(trackFrame(e)); });
$('track').addEventListener('pointerup', () => { scrubbing = false; });

function play() { if (state.frame >= totalFrames() - 1) setFrame(0); state.playing = true; playAcc = 0; gizmo.enabled = false; $('tPlay').textContent = '⏸️ Stop'; }
function stop() { if (!state.playing) return; state.playing = false; gizmo.enabled = true; $('tPlay').textContent = '▶️ Play'; }
$('tPlay').onclick = () => (state.playing ? stop() : play());
$('tFirst').onclick = () => { stop(); setFrame(0); };
$('tLast').onclick = () => { stop(); setFrame(totalFrames() - 1); };
$('tPrev').onclick = () => { stop(); setFrame(state.frame - 1); };
$('tNext').onclick = () => { stop(); setFrame(state.frame + 1); };
$('keySave').onclick = () => { pushUndo(); saveKey(); toast('📸 Pose saved on frame ' + state.frame); };
$('keyDelete').onclick = () => {
  pushUndo();
  if (deleteKey(state.frame, selected ? nodesOf(selected) : null)) toast('❌ Pose removed'); else { undoStack.pop(); toast('No saved pose on this frame'); }
};
$('autoKey').onchange = (e) => { state.autoKey = e.target.checked; changed(); };
$('ease').onchange = (e) => { state.ease = e.target.value; evaluate(state.frame); changed(); };
$('fps').onchange = (e) => {
  const old = state.fps, nu = +e.target.value; pushUndo();
  const moved = [...keys].map(([f, k]) => [Math.round(f * nu / old), k]);
  keys.clear(); for (const [f, k] of moved) keys.set(f, { ...(keys.get(f) || {}), ...k });
  for (const o of objects) if (o.data.faceKeys) o.data.faceKeys = o.data.faceKeys.map(([f, fc]) => [Math.round(f * nu / old), fc]);
  state.fps = nu; tracksDirty = true;
  drawTicks(); drawKeyDots(); setFrame(Math.round(state.frame * nu / old)); changed();
};
$('seconds').onchange = (e) => {
  state.seconds = Math.max(1, Math.min(300, Math.round(+e.target.value || 5))); e.target.value = state.seconds;
  drawTicks(); drawKeyDots(); setFrame(state.frame); changed();
};
$('btnSettings').onclick = () => { $('settingsPop').hidden = !$('settingsPop').hidden; };

let keyHint = false;
function firstKeyHint() { if (!keyHint) { keyHint = true; toast('🟡 Pose saved! Now click further along the timeline and pose again.'); } }

// ===========================================================================
// Right panel (the picked thing)
// ===========================================================================
function updateSelUI() {
  $('selNone').hidden = !!selected; $('selBox').hidden = !selected;
  updateHint();
  if (!selected) return;
  const cam = selected.objId === 'camera';
  const obj = selObj();
  const char = !cam && isCharacter(obj);
  $('selName').textContent = cam ? '🎥 Video camera' : obj.name;
  $('selKind').textContent = cam ? 'Move it to film from a new place' : (obj.scanLabel || { pixel: '🟩 Minecraft-style character', blocky: '🟨 Roblox-style character', block: '🧱 Block' }[obj.type] || '');
  $('bodyMap').hidden = !char;
  if (char) {
    for (const b of document.querySelectorAll('#bodyMap [data-j]')) {
      b.classList.toggle('missing', !obj.joints[b.dataset.j]);
      b.classList.toggle('on', obj.joints[b.dataset.j] === selected.nodeId);
    }
  }
  const extra = obj && obj.parts.filter((p) => p.label.startsWith('🦴'));
  $('boneSelect').hidden = !(extra && extra.length);
  if (extra && extra.length) {
    const sel = $('boneSelect'); sel.innerHTML = '';
    const head = document.createElement('option'); head.value = ''; head.textContent = '🦴 More bones (' + extra.length + ')…'; sel.appendChild(head);
    for (const p of extra) { const o = document.createElement('option'); o.value = p.nodeId; o.textContent = p.label; sel.appendChild(o); }
    sel.value = extra.some((p) => p.nodeId === selected.nodeId) ? selected.nodeId : '';
  }
  $('secMoves').hidden = !char;
  const faced = obj && (obj.type === 'pixel' || obj.type === 'blocky');
  $('secFace').hidden = !faced;
  $('secLook').hidden = cam;
  $('lookPixel').hidden = !(obj && obj.type === 'pixel');
  $('lookBlocky').hidden = !(obj && obj.type === 'blocky');
  $('lookOther').hidden = !obj || faced;
  if (obj && obj.type === 'blocky') $('partColor').value = obj.data.colors[colorKey(partName() === 'root' ? 'body' : partName())] || '#ffffff';
  $('btnDelete').hidden = cam;
  for (const b of document.querySelectorAll('#lookSeg .ud')) b.hidden = !(obj && obj.type === 'blocky');
  updateFaceUI();
}
function partName() { const obj = selObj(); if (!obj) return null; return Object.keys(obj.joints).find((k) => obj.joints[k] === selected.nodeId) || null; }
function updateFaceUI() {
  const obj = selObj(); if (!obj || !obj.data.faceKeys) return;
  const f = faceAt(obj, state.frame);
  for (const b of document.querySelectorAll('#exprGrid button')) b.classList.toggle('on', b.dataset.expr === f.expr);
  for (const b of document.querySelectorAll('#lookSeg button')) b.classList.toggle('on', b.dataset.look === (f.look || 'c'));
}

// body map buttons
for (const b of document.querySelectorAll('#bodyMap [data-j]')) b.onclick = () => { const o = selObj(); if (o && o.joints[b.dataset.j]) selectNode(o.joints[b.dataset.j]); };
$('boneSelect').onchange = (e) => { if (e.target.value) selectNode(e.target.value); };
$('modeMove').onclick = () => setMode('translate');
$('modeTurn').onclick = () => setMode('rotate');
$('modeSize').onclick = () => setMode('scale');

// ready-made moves
for (const P of PRESETS) {
  const b = document.createElement('button'); b.innerHTML = `<b>${P.emoji}</b>${P.label}`;
  b.onclick = () => { const o = selObj(); if (isCharacter(o)) applyPreset(o, P); else toast('Pick a character first'); };
  $('presetGrid').appendChild(b);
}
for (const b of document.querySelectorAll('#repeatSeg button')) b.onclick = () => {
  state.repeat = +b.dataset.n; for (const x of document.querySelectorAll('#repeatSeg button')) x.classList.toggle('on', x === b);
};

// faces
for (const E of EXPRESSIONS) {
  const b = document.createElement('button'); b.dataset.expr = E.id; b.innerHTML = `<b>${E.emoji}</b>${E.label}`;
  b.onclick = () => setFace({ expr: E.id });
  $('exprGrid').appendChild(b);
}
for (const b of document.querySelectorAll('#lookSeg button')) b.onclick = () => setFace({ look: b.dataset.look });
$('eyeColor').onchange = (e) => setFace({ eye: e.target.value });
$('faceNormal').onclick = () => { setFace({ ...DEFAULT_FACE }); toast('↩️ Normal face from frame ' + state.frame); };
let picFor = 'face';
$('facePicBtn').onclick = () => { picFor = 'face'; $('filePic').click(); };
$('shirtPicBtn').onclick = () => { picFor = 'shirt'; $('filePic').click(); };
$('shirtPicOff').onclick = () => { const o = selObj(); if (o) { setShirtPicture(o, null); changed(); } };
$('filePic').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const url = await shrinkPicture(f, 512);
  const o = selObj(); if (!o) return;
  if (picFor === 'face') { setFace({ pic: url }); toast('🖼️ Picture on face from frame ' + state.frame + '. Use "Normal face" later to take it off.'); }
  else { setShirtPicture(o, url); changed(); }
};

// look & skin
$('partColor').oninput = (e) => {
  const o = selObj(); if (!o || o.type !== 'blocky') return;
  const p = partName(); setBlockyColor(o, colorKey(p === 'root' ? 'body' : p), e.target.value); changed();
};
$('btnSkinEdit').onclick = () => {
  const o = selObj(); if (!o || o.type !== 'pixel') return;
  openSkinEditor(o, (final) => { composeSkin(o); if (final) { o.data.skin = o.skinCanvas.toDataURL(); changed(); } });
};
$('btnSkinUpload').onclick = () => $('fileSkin').click();
$('fileSkin').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const o = selObj(); if (!o || o.type !== 'pixel') return;
  const url = await fileToDataURL(f);
  o.data.skin = url; o.data.skinOriginal = url;
  await setPixelSkin(o, url); setupPickAgain(o); changed(); toast('🎨 New skin on!' + (o.slim ? ' (slim arms)' : ''));
};
$('btnResetPart').onclick = () => {
  if (!selected) return;
  const o = nodes.get(selected.nodeId), rest = restPose.get(selected.nodeId); if (!o) return;
  pushUndo();
  if (selected.nodeId === 'camera' || selected.nodeId.endsWith('/root')) { o.quaternion.identity(); o.scale.set(1, 1, 1); }
  else if (rest) unpack(o, rest);
  if (state.autoKey) saveKey(); else changed();
};
$('btnDelete').onclick = () => { const o = selObj(); if (o) { removeObject(o); undoStack.length = 0; toast('🗑️ Deleted ' + o.name); } };

// ===========================================================================
// Adding things / uploads
// ===========================================================================
async function addAndPlace(type, data) {
  const spot = spawnSpot();
  const obj = await addObject(type, data);
  obj.root.position.copy(spot);
  for (const p of obj.parts) restPose.set(p.nodeId, pack(nodes.get(p.nodeId)));
  // so it does not jump around on frames that already have saved poses
  for (const k of keys.values()) for (const p of obj.parts) k[p.nodeId] = pack(nodes.get(p.nodeId));
  tracksDirty = true; changed();
  return obj;
}
$('addPixel').onclick = () => addAndPlace('pixel', {});
$('addBlocky').onclick = () => addAndPlace('blocky', {});
$('addBlock').onclick = () => addAndPlace('block', { blockType: $('blockType').value, name: $('blockType').selectedOptions[0].text + ' block' });
$('addUpload').onclick = () => $('fileUpload').click();
$('fileUpload').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) handleFile(f); };

async function handleFile(f) {
  const ext = f.name.split('.').pop().toLowerCase();
  const base = f.name.replace(/\.[^.]+$/, '');
  try {
    if (ext === 'png') {
      const url = await fileToDataURL(f);
      const obj = await addAndPlace('pixel', { skin: url, skinOriginal: url, name: base });
      toast('🟩 Skin found! Made a Minecraft guy' + (obj.slim ? ' (slim arms)' : '') + ' with it.');
    } else if (['glb', 'gltf', 'fbx', 'obj'].includes(ext)) {
      toast('🔍 Scanning ' + f.name + '…');
      const url = await fileToDataURL(f);
      const obj = await addAndPlace('model', { model: url, format: ext === 'gltf' ? 'glb' : ext, name: base });
      toast(obj.kind === 'object' ? '📦 Added as an object (no body parts found). You can move, turn and resize it.' : '✅ Found: ' + obj.scanLabel + '. Ready-made moves work on it!');
    } else alert('Please use a .glb, .fbx, .obj model or a .png skin.');
  } catch (err) {
    console.error(err);
    alert('Sorry, this file could not be opened. Tip: .glb files work best (a .gltf that needs extra files will not work).');
  }
}
const vp = $('viewport');
vp.addEventListener('dragover', (e) => { e.preventDefault(); $('dropHint').hidden = false; });
vp.addEventListener('dragleave', () => { $('dropHint').hidden = true; });
vp.addEventListener('drop', (e) => { e.preventDefault(); $('dropHint').hidden = true; for (const f of e.dataTransfer.files) handleFile(f); });

function fileToDataURL(file) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
}
// keep pictures small so projects stay light
function shrinkPicture(file, max) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src); res(c.toDataURL('image/png'));
    };
    img.onerror = rej; img.src = URL.createObjectURL(file);
  });
}

$('skyColor').oninput = (e) => { scene.background.set(e.target.value); changed(); };
$('showGround').onchange = (e) => { ground.visible = e.target.checked; changed(); };
$('viewFree').onclick = () => setView('free');
$('viewShot').onclick = () => setView('shot');
$('camHere').onclick = putCameraHere;
$('pipToggle').onchange = updatePip;
$('pip').onclick = () => setView('shot');

// ===========================================================================
// Save / open
// ===========================================================================
function serialize() {
  return {
    app: 'blocky-animator', version: 2,
    fps: state.fps, seconds: state.seconds, ease: state.ease, autoKey: state.autoKey, frame: state.frame,
    sky: '#' + scene.background.getHexString(), ground: ground.visible, nextId,
    objects: objects.map((o) => ({ id: o.id, type: o.type, data: o.data })),
    pose: Object.fromEntries([...nodes].map(([id, o]) => [id, pack(o)])),
    keys: [...keys],
    editCam: { p: editCam.position.toArray(), t: (orbit.object === editCam ? orbit.target : freeTarget).toArray() },
  };
}
async function load(p) {
  stop(); setView('free'); selectNode(null);
  for (const o of [...objects]) { scene.remove(o.root); for (const part of o.parts) { nodes.delete(part.nodeId); restPose.delete(part.nodeId); } }
  objects.length = 0; keys.clear(); undoStack.length = 0;
  Object.assign(state, { fps: p.fps || 30, seconds: p.seconds || 5, ease: p.ease || 'smooth', autoKey: p.autoKey !== false });
  nextId = p.nextId || 1;
  for (const o of p.objects || []) { try { await addObject(o.type, o.data, o.id, false); } catch (e) { console.error('Could not load', o.type, e); } }
  for (const [id, t] of Object.entries(p.pose || {})) { const n = nodes.get(id); if (n) unpack(n, t); }
  for (const [f, k] of p.keys || []) keys.set(f, k);
  scene.background.set(p.sky || '#87ceeb'); $('skyColor').value = p.sky || '#87ceeb';
  ground.visible = p.ground !== false; $('showGround').checked = ground.visible;
  if (p.editCam) { editCam.position.fromArray(p.editCam.p); orbit.target.fromArray(p.editCam.t); orbit.update(); }
  $('fps').value = state.fps; $('seconds').value = state.seconds; $('ease').value = state.ease; $('autoKey').checked = state.autoKey;
  tracksDirty = true; drawTicks(); drawKeyDots(); setFrame(p.frame || 0);
}
let saveTimer = null;
function changed() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { localStorage.setItem('blocky-animator-project', JSON.stringify(serialize())); } catch (e) { /* too big: use 💾 Save */ } }, 700);
}
$('btnSave').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(serialize())], { type: 'application/json' }));
  a.download = 'my-animation.blocky.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('💾 Saved to your downloads');
};
$('btnOpen').onclick = () => $('fileProject').click();
$('fileProject').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { await load(JSON.parse(await f.text())); toast('📂 Project opened'); } catch (err) { console.error(err); alert('Sorry, that file could not be opened.'); }
};
$('btnNew').onclick = async () => {
  if (!confirm('Start a new animation? (Save first if you want to keep this one.)')) return;
  await load({ objects: [] }); await starterScene(); toast('🆕 Fresh start!');
};
$('btnUndo').onclick = undo;

// ===========================================================================
// Make the video
// ===========================================================================
let rendering = false, cancelRender = false;
$('btnRender').onclick = () => { stop(); $('renderSetup').hidden = false; $('renderProgress').hidden = true; $('renderDone').hidden = true; $('renderModal').hidden = false; };
$('renderClose').onclick = () => { cancelRender = true; $('renderModal').hidden = true; };
$('renderGo').onclick = async () => {
  const [W, H] = $('renderSize').value.split('x').map(Number);
  $('renderSetup').hidden = true; $('renderProgress').hidden = false;
  try { await renderVideo(W, H); } catch (err) { console.error(err); rendering = false; alert('Sorry, the video could not be made in this browser. Try Chrome, Edge or Firefox.'); $('renderModal').hidden = true; }
};
const pickMime = () => ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
  .find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';

async function renderVideo(W, H) {
  rendering = true; cancelRender = false;
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const r2 = new THREE.WebGLRenderer({ canvas: out, antialias: true, preserveDrawingBuffer: true });
  r2.shadowMap.enabled = true; r2.shadowMap.type = THREE.PCFSoftShadowMap; r2.outputColorSpace = THREE.SRGBColorSpace;
  const cam = shotCam.clone(false);
  const mime = pickMime();
  const stream = out.captureStream(0), track = stream.getVideoTracks()[0];
  const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: W * H * 8 });
  const chunks = []; rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise((res) => { rec.onstop = res; });
  const saved = state.frame;
  editorStuff(false);
  rec.start();
  const n = totalFrames(), step = 1000 / state.fps, t0 = performance.now();
  for (let f = 0; f < n && !cancelRender; f++) {
    evaluate(f);
    cam.position.copy(shotCam.position); cam.quaternion.copy(shotCam.quaternion);
    cam.aspect = W / H; cam.updateProjectionMatrix();
    r2.render(scene, cam);
    if (track.requestFrame) track.requestFrame();
    $('renderBar').style.width = ((f + 1) / n * 100) + '%';
    $('renderText').textContent = `Recording frame ${f + 1} of ${n}…`;
    await new Promise((res) => setTimeout(res, Math.max(0, t0 + (f + 1) * step - performance.now())));
  }
  rec.stop(); await done; r2.dispose();
  rendering = false; setFrame(saved);
  if (cancelRender) return;
  const type = (mime || 'video/webm').split(';')[0];
  const url = URL.createObjectURL(new Blob(chunks, { type }));
  $('renderVideo').src = url; $('renderLink').href = url;
  $('renderLink').download = 'my-animation.' + (type.includes('mp4') ? 'mp4' : 'webm');
  $('renderProgress').hidden = true; $('renderDone').hidden = false;
}

// ===========================================================================
// Keys, help, start
// ===========================================================================
window.addEventListener('keydown', (e) => {
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
  if (!$('skinModal').hidden || !$('renderModal').hidden) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
  if (e.key === ' ') { e.preventDefault(); state.playing ? stop() : play(); }
  else if (e.key === 'ArrowRight') { stop(); setFrame(state.frame + 1); }
  else if (e.key === 'ArrowLeft') { stop(); setFrame(state.frame - 1); }
  else if (e.key === 'Delete' || e.key === 'Backspace') { if (selObj()) $('btnDelete').click(); }
  else if (e.key === 'w') setMode('translate');
  else if (e.key === 'e') setMode('rotate');
  else if (e.key === 'r') setMode('scale');
  else if (e.key === 'Escape') selectNode(null);
});
let toastTimer = null;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600); }
$('btnHelp').onclick = () => { $('helpModal').hidden = false; };
$('helpClose').onclick = () => { $('helpModal').hidden = true; try { localStorage.setItem('blocky-animator-helped', '1'); } catch (e) { /* ignore */ } };

async function starterScene() {
  const a = await addObject('pixel', {}, null, false); a.root.position.set(-0.8, 0, 0);
  const b = await addObject('blocky', {}, null, false); b.root.position.set(0.8, 0, 0);
  for (const [x, z, t] of [[-3, -2, 'log'], [-3, -3, 'log'], [3, -3, 'stone'], [2, -3, 'stone']]) {
    const blk = await addObject('block', { blockType: t, name: t + ' block' }, null, false); blk.root.position.set(x, 0, z);
  }
  for (const o of objects) for (const p of o.parts) restPose.set(p.nodeId, pack(nodes.get(p.nodeId)));
  shotCam.position.set(0, 1.4, 5.5); shotCam.lookAt(0, 1, 0);
  editCam.position.set(5, 4, 7); orbit.target.set(0, 1, 0); orbit.update();
  changed();
}

async function start() {
  initSkinEditor();
  window.addEventListener('resize', resize);
  drawTicks();
  let loaded = false;
  try {
    const saved = localStorage.getItem('blocky-animator-project');
    if (saved) { await load(JSON.parse(saved)); loaded = objects.length > 0; if (loaded) toast('👋 Welcome back! Your last animation is open.'); }
  } catch (e) { console.error(e); }
  if (!loaded) await starterScene();
  drawKeyDots(); setFrame(state.frame); updatePip();
  try { if (!localStorage.getItem('blocky-animator-helped')) $('helpModal').hidden = false; } catch (e) { $('helpModal').hidden = false; }
  requestAnimationFrame(loop);
}
start();

// handy for testing from the browser console
window.blocky = { state, keys, objects, nodes, setFrame, saveKey, selectNode, setView, serialize, load, applyPreset, PRESETS, handleFile, setFace };
