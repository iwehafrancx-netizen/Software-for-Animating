// Blocky Animator — a tiny, simple 3D animator for blocky (Minecraft / Roblox style) videos.
// Everything runs in the browser. No server needed.

import * as THREE from 'three';
import { OrbitControls } from './lib/addons/controls/OrbitControls.js';
import { TransformControls } from './lib/addons/controls/TransformControls.js';
import { GLTFLoader } from './lib/addons/loaders/GLTFLoader.js';

const $ = (id) => document.getElementById(id);
const PX = 1 / 16;          // one Minecraft "pixel" in world units (a block is 1 unit)
const VIDEO_ASPECT = 16 / 9;

// ---------------------------------------------------------------------------
// Basic 3D setup
// ---------------------------------------------------------------------------
const canvas = $('canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#87ceeb');

scene.add(new THREE.HemisphereLight(0xffffff, 0x556644, 1.4));
const sun = new THREE.DirectionalLight(0xffffff, 1.8);
sun.position.set(8, 14, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 50 });
scene.add(sun);

// The editor camera (for looking around) and the video camera (what the video shows)
const editCam = new THREE.PerspectiveCamera(50, 1, 0.05, 500);
editCam.position.set(5, 4, 7);
const shotCam = new THREE.PerspectiveCamera(45, VIDEO_ASPECT, 0.05, 500);
shotCam.position.set(0, 1.6, 6);
shotCam.lookAt(0, 1, 0);
scene.add(shotCam);

const orbit = new OrbitControls(editCam, canvas);
orbit.target.set(0, 1, 0);
orbit.enableDamping = false;
orbit.update();

const gizmo = new TransformControls(editCam, canvas);
gizmo.setSize(0.9);
const gizmoHelper = gizmo.getHelper ? gizmo.getHelper() : gizmo;
scene.add(gizmoHelper);

// Things that only show while editing (never in the video)
const editorOnly = new THREE.Group();
scene.add(editorOnly);
const grid = new THREE.GridHelper(60, 60, 0x000000, 0x000000);
grid.material.opacity = 0.12; grid.material.transparent = true;
grid.position.y = 0.002;
editorOnly.add(grid);

// ---------------------------------------------------------------------------
// Pixel textures (made in code, so no image files are needed)
// ---------------------------------------------------------------------------
function rng(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
function shade(hex, amt) {
  const c = new THREE.Color(hex); c.offsetHSL(0, 0, amt); return '#' + c.getHexString();
}
function pixelTex(draw, size = 16) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function noisy(base, spread, seed) {
  return (g, s) => { const r = rng(seed); for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    g.fillStyle = shade(base, (r() - 0.5) * spread); g.fillRect(x, y, 1, 1); } };
}
const TEX = {};
function tex(name) {
  if (TEX[name]) return TEX[name];
  const make = {
    grassTop: noisy('#5fa83a', 0.12, 3),
    dirt: noisy('#7a5530', 0.12, 5),
    grassSide: (g, s) => { noisy('#7a5530', 0.12, 5)(g, s); const r = rng(9);
      for (let x = 0; x < s; x++) { const h = 3 + Math.floor(r() * 2); for (let y = 0; y < h; y++) { g.fillStyle = shade('#5fa83a', (r() - .5) * .12); g.fillRect(x, y, 1, 1); } } },
    stone: noisy('#8a8a8a', 0.15, 7),
    planks: (g, s) => { noisy('#b08850', 0.08, 11)(g, s); g.fillStyle = '#7a5a30';
      for (let y = 3; y < s; y += 4) g.fillRect(0, y, s, 1); g.fillRect(5, 0, 1, 3); g.fillRect(12, 4, 1, 3); g.fillRect(3, 8, 1, 3); g.fillRect(10, 12, 1, 3); },
    logSide: (g, s) => { noisy('#6b4f2a', 0.1, 13)(g, s); g.fillStyle = '#4e3a1e'; for (let x = 1; x < s; x += 4) g.fillRect(x, 0, 1, s); },
    logTop: (g, s) => { noisy('#b8945a', 0.06, 15)(g, s); g.strokeStyle = '#8a6a3a'; g.strokeRect(3.5, 3.5, 9, 9); g.strokeRect(6.5, 6.5, 3, 3); },
    sand: noisy('#e3d39a', 0.08, 17),
    brick: (g, s) => { g.fillStyle = '#c9c0b0'; g.fillRect(0, 0, s, s); const r = rng(19);
      for (let row = 0; row < 4; row++) for (let col = -1; col < 3; col++) { const x = col * 8 + (row % 2) * 4;
        g.fillStyle = shade('#9c4a3a', (r() - .5) * .1); g.fillRect(x + 1, row * 4 + 1, 7, 3); } },
    leaves: (g, s) => { const r = rng(23); for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      g.fillStyle = r() < 0.15 ? '#1f4d14' : shade('#3c7a26', (r() - .5) * .2); g.fillRect(x, y, 1, 1); } },
  }[name];
  return (TEX[name] = pixelTex(make));
}
function blockMaterials(type) {
  const m = (t) => new THREE.MeshStandardMaterial({ map: tex(t), roughness: 1, transparent: type === 'leaves', alphaTest: 0.1 });
  const all = (t) => Array(6).fill(m(t));
  switch (type) {
    case 'grass': { const s = m('grassSide'); return [s, s, m('grassTop'), m('dirt'), s, s]; }
    case 'log': { const s = m('logSide'), t = m('logTop'); return [s, s, t, t, s, s]; }
    default: return all(type);
  }
}

// Ground: a big flat grass floor
const groundTex = tex('grassTop').clone();
groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping; groundTex.repeat.set(60, 60);
groundTex.needsUpdate = true;
const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
scene.add(ground);

// ---------------------------------------------------------------------------
// The video camera's little picture in the editor
// ---------------------------------------------------------------------------
const camGizmo = new THREE.Group();
{
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.35), new THREE.MeshStandardMaterial({ color: 0x333333 }));
  body.position.z = 0.17;
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.14, 16), new THREE.MeshStandardMaterial({ color: 0x111111 }));
  lens.rotation.x = Math.PI / 2; lens.position.z = -0.06;
  const rec = new THREE.Mesh(new THREE.SphereGeometry(0.035), new THREE.MeshBasicMaterial({ color: 0xff3333 }));
  rec.position.set(0.1, 0.13, 0.25);
  // frame lines showing what the camera sees
  const d = 1.2, h = Math.tan(THREE.MathUtils.degToRad(shotCam.fov / 2)) * d, w = h * VIDEO_ASPECT;
  const p = [[-w, h], [w, h], [w, -h], [-w, -h]].map(([x, y]) => new THREE.Vector3(x, y, -d));
  const o = new THREE.Vector3();
  const pts = [o, p[0], o, p[1], o, p[2], o, p[3], p[0], p[1], p[1], p[2], p[2], p[3], p[3], p[0]];
  const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffd23f }));
  [body, lens, rec].forEach((m) => { m.userData.pick = { objId: 'camera', nodeId: 'camera' }; });
  camGizmo.add(body, lens, rec, lines);
}
shotCam.add(camGizmo);

// ---------------------------------------------------------------------------
// Objects in the scene
// ---------------------------------------------------------------------------
const objects = [];             // { id, type, name, root, parts: [{nodeId,label,icon}], data }
const nodes = new Map();        // nodeId -> Object3D that can be animated
const restPose = new Map();     // nodeId -> transform used by "Reset this part"
let nextId = 1;
nodes.set('camera', shotCam);

function registerNode(id, obj3d) { nodes.set(id, obj3d); restPose.set(id, packTransform(obj3d)); }
function packTransform(o) { return [...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray()]; }
function unpackTransform(o, a) { o.position.fromArray(a, 0); o.quaternion.fromArray(a, 3); o.scale.fromArray(a, 7); }

function markPick(root, objId, nodeId) {
  root.traverse((m) => { if (m.isMesh) { m.userData.pick = { objId, nodeId }; m.castShadow = true; m.receiveShadow = true; } });
}

// A body part: a pivot (the joint) with a box hanging off it
function makePart(name, size, pivotPos, boxOffset, material) {
  const pivot = new THREE.Group(); pivot.name = name;
  pivot.position.copy(pivotPos);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.copy(boxOffset);
  pivot.add(mesh);
  pivot.userData.mesh = mesh;
  return pivot;
}

const PART_INFO = {
  root: ['🧍', 'Whole guy'], body: ['👕', 'Body'], head: ['🙂', 'Head'],
  armL: ['💪', 'Left arm'], armR: ['💪', 'Right arm'], legL: ['🦵', 'Left leg'], legR: ['🦵', 'Right leg'],
};

// Build a character skeleton shared by both styles.
// dims are in world units. Returns {root, parts:{body,head,armL,armR,legL,legR}}
function buildRig(d, mats) {
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const root = new THREE.Group();
  const legL = makePart('legL', [d.legW, d.legH, d.legD], v(d.legW / 2, d.legH, 0), v(0, -d.legH / 2, 0), mats.legL);
  const legR = makePart('legR', [d.legW, d.legH, d.legD], v(-d.legW / 2, d.legH, 0), v(0, -d.legH / 2, 0), mats.legR);
  const body = makePart('body', [d.bodyW, d.bodyH, d.bodyD], v(0, d.legH, 0), v(0, d.bodyH / 2, 0), mats.body);
  const head = makePart('head', [d.headW, d.headH, d.headD], v(0, d.bodyH, 0), v(0, d.headH / 2, 0), mats.head);
  const sx = d.bodyW / 2 + d.armW / 2, sy = d.bodyH - d.shoulderDrop;
  const armL = makePart('armL', [d.armW, d.armH, d.armD], v(sx, sy, 0), v(0, -(d.armH / 2 - d.shoulderDrop), 0), mats.armL);
  const armR = makePart('armR', [d.armW, d.armH, d.armD], v(-sx, sy, 0), v(0, -(d.armH / 2 - d.shoulderDrop), 0), mats.armR);
  body.add(head, armL, armR);
  root.add(legL, legR, body);
  return { root, parts: { body, head, armL, armR, legL, legR } };
}

function finishCharacter(obj, rig) {
  const { root, parts } = rig;
  obj.root = root;
  registerNode(obj.id + '/root', root);
  for (const [k, p] of Object.entries(parts)) {
    registerNode(obj.id + '/' + k, p);
    markPick(p, obj.id, obj.id + '/' + k);
  }
  // clicking the chest picks the whole character (most common thing to move)
  markPick(parts.body.userData.mesh, obj.id, obj.id + '/root');
  obj.parts = ['root', 'head', 'body', 'armL', 'armR', 'legL', 'legR'].map((k) => ({ nodeId: obj.id + '/' + k, icon: PART_INFO[k][0], label: PART_INFO[k][1] }));
}

// ---- Minecraft-style guy (uses a normal 64x64 skin picture) ----
function defaultSkinCanvas() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); const r = rng(42);
  const fill = (x, y, w, h, col, n = 0.06) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    g.fillStyle = shade(col, (r() - .5) * n); g.fillRect(x + i, y + j, 1, 1); } };
  const skin = '#d9a066', hair = '#4a2f1a', shirt = '#e04848', pants = '#3b4a8c', shoe = '#555555';
  fill(0, 0, 32, 16, skin);                 // head
  fill(8, 0, 8, 8, hair); fill(0, 8, 32, 2, hair); fill(0, 10, 8, 2, hair); fill(16, 10, 8, 2, hair); fill(24, 8, 8, 8, hair);
  g.fillStyle = '#ffffff'; g.fillRect(9, 12, 2, 1); g.fillRect(13, 12, 2, 1);   // eyes
  g.fillStyle = '#2b4fa8'; g.fillRect(10, 12, 1, 1); g.fillRect(13, 12, 1, 1);
  g.fillStyle = '#8a5a3a'; g.fillRect(11, 14, 2, 1);                             // mouth
  fill(16, 16, 24, 16, shirt);              // body
  fill(40, 16, 16, 16, skin); fill(40, 16, 16, 7, shirt);     // right arm: sleeve + skin
  fill(32, 48, 16, 16, skin); fill(32, 48, 16, 7, shirt);     // left arm
  fill(0, 16, 16, 16, pants); fill(0, 28, 16, 4, shoe);        // right leg
  fill(16, 48, 16, 16, pants); fill(16, 60, 16, 4, shoe);      // left leg
  return c;
}

// Put the right piece of a skin picture on each side of a box (standard skin layout)
function skinUV(geo, u, v, w, h, d, texW, texH) {
  const rects = [
    [u + d + w, v + d, d, h],     // +x side (the guy's left side)
    [u, v + d, d, h],             // -x side (the guy's right side)
    [u + d, v, w, d],             // top
    [u + d + w, v, w, d],         // bottom
    [u + d, v + d, w, h],         // front
    [u + 2 * d + w, v + d, w, h], // back
  ];
  const uv = geo.attributes.uv;
  rects.forEach(([x, y, rw, rh], f) => {
    const x0 = x / texW, x1 = (x + rw) / texW, y0 = 1 - y / texH, y1 = 1 - (y + rh) / texH;
    uv.setXY(f * 4, x0, y0); uv.setXY(f * 4 + 1, x1, y0); uv.setXY(f * 4 + 2, x0, y1); uv.setXY(f * 4 + 3, x1, y1);
  });
  uv.needsUpdate = true;
}

function buildPixelGuy(obj) {
  const d = { legW: 4 * PX, legH: 12 * PX, legD: 4 * PX, bodyW: 8 * PX, bodyH: 12 * PX, bodyD: 4 * PX,
    headW: 8 * PX, headH: 8 * PX, headD: 8 * PX, armW: 4 * PX, armH: 12 * PX, armD: 4 * PX, shoulderDrop: 2 * PX };
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, alphaTest: 0.5 });
  const rig = buildRig(d, { legL: mat, legR: mat, body: mat, head: mat, armL: mat, armR: mat });
  finishCharacter(obj, rig);
  obj.skinMat = mat;
  obj.rig = rig;
  applySkin(obj, obj.data.skin);
}

// boxes: [part, uvX, uvY, w, h, d] for base layer and outer layer (64x64 skins)
const SKIN_MAP = {
  head: [[0, 0], [32, 0], 8, 8, 8], body: [[16, 16], [16, 32], 8, 12, 4],
  armR: [[40, 16], [40, 32], 4, 12, 4], armL: [[32, 48], [48, 48], 4, 12, 4],
  legR: [[0, 16], [0, 32], 4, 12, 4], legL: [[16, 48], [0, 48], 4, 12, 4],
};

function applySkin(obj, dataURL) {
  const img = new Image();
  img.onload = () => {
    const tall = img.height >= img.width;  // 64x64 (new) vs 64x32 (old) skins
    const texW = 64, texH = tall ? 64 : 32;
    const t = new THREE.Texture(img);
    t.magFilter = t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.needsUpdate = true;
    if (obj.skinMat.map) obj.skinMat.map.dispose();
    obj.skinMat.map = t; obj.skinMat.needsUpdate = true;
    if (!obj.outerMat) obj.outerMat = new THREE.MeshStandardMaterial({ roughness: 1, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
    obj.outerMat.map = t; obj.outerMat.needsUpdate = true;
    for (const [k, [base, outer, w, h, dd]] of Object.entries(SKIN_MAP)) {
      const part = obj.rig.parts[k];
      let [bu, bv] = base;
      if (!tall && (k === 'armL' || k === 'legL')) [bu, bv] = SKIN_MAP[k === 'armL' ? 'armR' : 'legR'][0];
      skinUV(part.userData.mesh.geometry, bu, bv, w, h, dd, texW, texH);
      // outer layer (hat, jacket, sleeves...)
      if (part.userData.outer) { part.remove(part.userData.outer); part.userData.outer.geometry.dispose(); part.userData.outer = null; }
      if (tall || k === 'head') {
        const grow = k === 'head' ? 1 : 0.5;
        const g = new THREE.BoxGeometry((w + grow) * PX, (h + grow) * PX, (dd + grow) * PX);
        skinUV(g, outer[0], outer[1], w, h, dd, texW, texH);
        const m = new THREE.Mesh(g, obj.outerMat);
        m.position.copy(part.userData.mesh.position);
        m.userData.pick = part.userData.mesh.userData.pick;
        m.castShadow = true;
        part.add(m); part.userData.outer = m;
      }
    }
  };
  img.src = dataURL || defaultSkinURL;
}
const defaultSkinURL = defaultSkinCanvas().toDataURL();

// ---- Roblox-style guy (classic blocky look, colors you can change) ----
const BLOCKY_COLORS = { head: '#f5cd30', body: '#0d69ac', armL: '#f5cd30', armR: '#f5cd30', legL: '#a4bd47', legR: '#a4bd47' };
function faceTexture(color) {
  return pixelTex((g, s) => {
    g.fillStyle = color; g.fillRect(0, 0, s, s);
    g.fillStyle = '#111';
    g.beginPath(); g.ellipse(s * 0.36, s * 0.4, s * 0.05, s * 0.09, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(s * 0.64, s * 0.4, s * 0.05, s * 0.09, 0, 0, Math.PI * 2); g.fill();
    g.lineWidth = s * 0.035; g.lineCap = 'round';
    g.beginPath(); g.arc(s * 0.5, s * 0.52, s * 0.18, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
  }, 128);
}
function buildBlockyGuy(obj) {
  const s = 0.4;
  const d = { legW: 1 * s, legH: 2 * s, legD: 1 * s, bodyW: 2 * s, bodyH: 2 * s, bodyD: 1 * s,
    headW: 1.15 * s, headH: 1.1 * s, headD: 1.15 * s, armW: 1 * s, armH: 2 * s, armD: 1 * s, shoulderDrop: 0.5 * s };
  obj.data.colors = { ...BLOCKY_COLORS, ...(obj.data.colors || {}) };
  const mats = {};
  for (const k of Object.keys(BLOCKY_COLORS)) mats[k] = new THREE.MeshStandardMaterial({ color: obj.data.colors[k], roughness: 0.7 });
  const headMats = Array.from({ length: 6 }, () => mats.head);
  obj.faceMat = new THREE.MeshStandardMaterial({ map: faceTexture(obj.data.colors.head), roughness: 0.7 });
  headMats[4] = obj.faceMat;
  const rig = buildRig(d, { ...mats, head: headMats });
  obj.mats = mats;
  obj.rig = rig;
  finishCharacter(obj, rig);
}
function setBlockyColor(obj, part, color) {
  obj.data.colors[part] = color;
  obj.mats[part].color.set(color);
  if (part === 'head') { obj.faceMat.map.dispose(); obj.faceMat.map = faceTexture(color); obj.faceMat.needsUpdate = true; }
}

// ---- Block ----
function buildBlock(obj) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), blockMaterials(obj.data.blockType));
  mesh.position.y = 0.5;
  const root = new THREE.Group(); root.add(mesh);
  obj.root = root;
  registerNode(obj.id + '/root', root);
  markPick(root, obj.id, obj.id + '/root');
  obj.parts = [{ nodeId: obj.id + '/root', icon: '🧱', label: 'Block' }];
}

// ---- Uploaded 3D model ----
const gltfLoader = new GLTFLoader();
function dataURLToArrayBuffer(url) {
  const b64 = url.split(',')[1]; const bin = atob(b64); const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return buf.buffer;
}
function buildModel(obj) {
  return new Promise((resolve, reject) => {
    gltfLoader.parse(dataURLToArrayBuffer(obj.data.model), '', (gltf) => {
      const model = gltf.scene;
      // make it about as tall as a person and stand it on the floor
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const k = size.y > 0 ? 2 / Math.max(size.x, size.y, size.z) : 1;
      const holder = new THREE.Group(); holder.scale.setScalar(k);
      model.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
      holder.add(model);
      const root = new THREE.Group(); root.add(holder);
      obj.root = root;
      registerNode(obj.id + '/root', root);
      markPick(root, obj.id, obj.id + '/root');
      obj.parts = [{ nodeId: obj.id + '/root', icon: '📦', label: 'Whole model' }];
      // poseable pieces: bones if the model has a skeleton, otherwise its named pieces
      const pieces = [];
      model.traverse((o) => { if (o.isBone) pieces.push(o); });
      if (!pieces.length) model.traverse((o) => { if (o !== model && o.name && !o.isMesh && o.children.length) pieces.push(o); });
      if (!pieces.length) model.children.forEach((o) => pieces.push(o));
      pieces.slice(0, 120).forEach((o, i) => {
        const id = obj.id + '/p' + i;
        registerNode(id, o);
        obj.parts.push({ nodeId: id, icon: '🦴', label: o.name || ('Part ' + (i + 1)) });
      });
      resolve();
    }, reject);
  });
}

async function addObject(type, data = {}, id = null, select = true) {
  const obj = { id: id || ('o' + nextId++), type, data: { ...data }, name: '' };
  const counts = objects.filter((o) => o.type === type).length + 1;
  if (type === 'pixel') { obj.name = data.name || ('Minecraft guy ' + counts); buildPixelGuy(obj); }
  if (type === 'blocky') { obj.name = data.name || ('Roblox guy ' + counts); buildBlockyGuy(obj); }
  if (type === 'block') { obj.name = data.name || ((data.blockType || 'grass') + ' block'); buildBlock(obj); }
  if (type === 'model') { obj.name = data.name || 'Model'; await buildModel(obj); }
  obj.data.name = obj.name;
  scene.add(obj.root);
  objects.push(obj);
  if (select) selectNode(obj.parts[0].nodeId);
  return obj;
}

function removeObject(obj) {
  if (selected && selected.objId === obj.id) selectNode(null);
  scene.remove(obj.root);
  obj.root.traverse((m) => { if (m.isMesh) m.geometry.dispose(); });
  for (const p of obj.parts) { nodes.delete(p.nodeId); restPose.delete(p.nodeId); }
  for (const k of keys.values()) for (const n of Object.keys(k)) if (n.startsWith(obj.id + '/')) delete k[n];
  for (const [f, k] of [...keys]) if (!Object.keys(k).length) keys.delete(f);
  objects.splice(objects.indexOf(obj), 1);
  tracksDirty = true; drawKeyDots(); changed();
}

// place new things in front of the camera, on the floor, not on top of each other
function spawnSpot() {
  const dir = new THREE.Vector3(); editCam.getWorldDirection(dir); dir.y = 0;
  if (dir.lengthSq() < 1e-4) dir.set(0, 0, -1); dir.normalize();
  const p = orbit.target.clone(); p.y = 0;
  p.x = Math.round(p.x); p.z = Math.round(p.z);
  for (let i = 0; i < 30; i++) {
    const taken = objects.some((o) => o.root.position.distanceTo(p) < 0.6);
    if (!taken) break;
    p.x += 1;
  }
  return p;
}

// ---------------------------------------------------------------------------
// Animation: poses saved on frames ("keyframes"), and in-between frames are filled in
// ---------------------------------------------------------------------------
const state = { fps: 30, seconds: 5, frame: 0, playing: false, view: 'free', autoKey: true, ease: 'smooth' };
const keys = new Map();         // frame -> { nodeId: transform array }
let tracks = new Map();         // nodeId -> [[frame, transform], ...] sorted
let tracksDirty = true;
const totalFrames = () => Math.round(state.fps * state.seconds);

function snapshot() { const s = {}; for (const [id, o] of nodes) s[id] = packTransform(o); return s; }
function saveKey(frame = state.frame) { keys.set(frame, snapshot()); tracksDirty = true; drawKeyDots(); changed(); }
function deleteKey(frame = state.frame) { if (keys.delete(frame)) { tracksDirty = true; drawKeyDots(); evaluate(state.frame); changed(); return true; } return false; }

function rebuildTracks() {
  tracks = new Map();
  const frames = [...keys.keys()].sort((a, b) => a - b);
  for (const f of frames) for (const [id, t] of Object.entries(keys.get(f))) {
    if (!tracks.has(id)) tracks.set(id, []);
    tracks.get(id).push([f, t]);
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
    if (a === b || frame <= a[0]) { unpackTransform(o, (frame < a[0] ? a : a)[1]); continue; }
    if (frame >= b[0]) { unpackTransform(o, b[1]); continue; }
    let t = (frame - a[0]) / (b[0] - a[0]);
    if (state.ease === 'smooth') t = t * t * (3 - 2 * t);
    const A = a[1], B = b[1];
    o.position.set(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
    _qa.fromArray(A, 3); _qb.fromArray(B, 3); o.quaternion.slerpQuaternions(_qa, _qb, t);
    o.scale.set(A[7] + (B[7] - A[7]) * t, A[8] + (B[8] - A[8]) * t, A[9] + (B[9] - A[9]) * t);
  }
}

function setFrame(f) {
  state.frame = Math.max(0, Math.min(totalFrames() - 1, Math.round(f)));
  evaluate(state.frame);
  updateTimelineUI();
}

// ---------------------------------------------------------------------------
// Undo (poses and keyframes)
// ---------------------------------------------------------------------------
const undoStack = [];
function pushUndo() {
  undoStack.push({ keys: JSON.stringify([...keys]), pose: snapshot() });
  if (undoStack.length > 80) undoStack.shift();
}
function undo() {
  const u = undoStack.pop();
  if (!u) { toast('Nothing to undo'); return; }
  keys.clear(); for (const [f, k] of JSON.parse(u.keys)) keys.set(f, k);
  for (const [id, t] of Object.entries(u.pose)) { const o = nodes.get(id); if (o) unpackTransform(o, t); }
  tracksDirty = true; drawKeyDots(); evaluate(state.frame); changed();
  toast('↩️ Undone');
}

// ---------------------------------------------------------------------------
// Picking things
// ---------------------------------------------------------------------------
let selected = null; // { objId, nodeId }
const raycaster = new THREE.Raycaster();

function objectById(id) { return objects.find((o) => o.id === id); }

function selectNode(nodeId) {
  if (!nodeId) { selected = null; gizmo.detach(); updateSelUI(); return; }
  const objId = nodeId === 'camera' ? 'camera' : nodeId.split('/')[0];
  selected = { objId, nodeId };
  if (state.view === 'shot' && nodeId === 'camera') gizmo.detach(); else gizmo.attach(nodes.get(nodeId));
  const isWhole = nodeId.endsWith('/root') || nodeId === 'camera';
  setMode(isWhole ? 'translate' : 'rotate');
  updateSelUI();
}

function setMode(mode) {
  gizmo.setMode(mode);
  gizmo.setSpace(mode === 'translate' ? 'world' : 'local');
  gizmo.showY = true;
  for (const [id, m] of [['modeMove', 'translate'], ['modeTurn', 'rotate'], ['modeSize', 'scale']]) $(id).classList.toggle('on', m === mode);
}

// Find which rectangle of the canvas shows the 3D picture (camera view is letter-boxed to 16:9)
function viewRect() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (state.view !== 'shot') return { x: 0, y: 0, w, h };
  let vw = w, vh = w / VIDEO_ASPECT;
  if (vh > h) { vh = h; vw = h * VIDEO_ASPECT; }
  return { x: (w - vw) / 2, y: (h - vh) / 2, w: vw, h: vh };
}
function activeCam() { return state.view === 'shot' ? shotCam : editCam; }

let downAt = null;
canvas.addEventListener('pointerdown', (e) => { downAt = gizmo.axis ? null : { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerup', (e) => {
  if (!downAt || gizmo.dragging) return;
  const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y); downAt = null;
  if (moved > 5 || e.button !== 0) return;
  const r = canvas.getBoundingClientRect(), v = viewRect();
  const x = ((e.clientX - r.left - v.x) / v.w) * 2 - 1, y = -((e.clientY - r.top - v.y) / v.h) * 2 + 1;
  raycaster.setFromCamera(new THREE.Vector2(x, y), activeCam());
  const targets = []; scene.traverse((o) => { if (o.isMesh && o.userData.pick && o.visible) targets.push(o); });
  const hit = raycaster.intersectObjects(targets, false).find((h) => isShown(h.object));
  if (!hit) { selectNode(null); return; }
  const { nodeId } = hit.object.userData.pick;
  // clicking the same character's chest again picks the body (for bending)
  if (selected && selected.nodeId === nodeId && nodeId.endsWith('/root') && nodes.has(nodeId.replace('/root', '/body'))) selectNode(nodeId.replace('/root', '/body'));
  else selectNode(nodeId);
});
function isShown(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }

// gizmo: stop the view spinning while dragging; save the pose when done
gizmo.addEventListener('dragging-changed', (e) => {
  orbit.enabled = !e.value;
  if (e.value) pushUndo();
  else if (state.autoKey) { saveKey(); flashKeyHint(); }
  else changed();
});

// Moving the view while in camera view moves the video camera
orbit.addEventListener('start', () => { if (state.view === 'shot') pushUndo(); });
orbit.addEventListener('end', () => { if (state.view === 'shot') { if (state.autoKey) saveKey(); else changed(); } });

// ---------------------------------------------------------------------------
// Views: look around vs. camera view
// ---------------------------------------------------------------------------
let freeTarget = orbit.target.clone();
function setView(v) {
  if (state.playing) stop();
  state.view = v;
  $('viewFree').classList.toggle('on', v === 'free');
  $('viewShot').classList.toggle('on', v === 'shot');
  if (v === 'shot') {
    freeTarget.copy(orbit.target);
    orbit.object = shotCam;
    gizmo.camera = shotCam;
    const dir = new THREE.Vector3(); shotCam.getWorldDirection(dir);
    orbit.target.copy(shotCam.position).addScaledVector(dir, Math.max(2, shotCam.position.distanceTo(freeTarget)));
    if (selected && selected.nodeId === 'camera') gizmo.detach();
    $('hint').textContent = 'This is what the video shows. Drag to aim the camera, scroll to move closer.';
  } else {
    orbit.object = editCam; gizmo.camera = editCam;
    orbit.target.copy(freeTarget);
    if (selected) gizmo.attach(nodes.get(selected.nodeId));
    $('hint').textContent = 'Click a body part to pick it. Drag the colored rings to move it.';
  }
  orbit.update();
}

function putCameraHere() {
  pushUndo();
  shotCam.position.copy(editCam.position);
  shotCam.quaternion.copy(editCam.quaternion);
  if (state.autoKey) saveKey(); else changed();
  toast('🎥 Camera placed! Click "Camera view" to check it.');
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
    renderer.setSize(w, h, false);
  }
  editCam.aspect = w / Math.max(1, h); editCam.updateProjectionMatrix();
}

function setEditorStuffVisible(on) {
  editorOnly.visible = on; camGizmo.visible = on; gizmoHelper.visible = on;
}

function draw() {
  resize();
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (state.view === 'shot') {
    setEditorStuffVisible(false);
    gizmoHelper.visible = !!gizmo.object;
    const v = viewRect();
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, w, h); renderer.setClearColor(0x111111); renderer.clear();
    renderer.setScissorTest(true);
    renderer.setViewport(v.x, h - v.y - v.h, v.w, v.h); renderer.setScissor(v.x, h - v.y - v.h, v.w, v.h);
    shotCam.aspect = VIDEO_ASPECT; shotCam.updateProjectionMatrix();
    renderer.render(scene, shotCam);
    renderer.setScissorTest(false);
  } else {
    setEditorStuffVisible(true);
    camGizmo.visible = true;
    renderer.setViewport(0, 0, w, h);
    renderer.render(scene, editCam);
  }
}

let lastTime = performance.now(), playAcc = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = (now - lastTime) / 1000; lastTime = now;
  if (state.playing && !rendering) {
    playAcc += dt;
    const step = 1 / state.fps;
    if (playAcc >= step) {
      const n = Math.floor(playAcc / step); playAcc -= n * step;
      let f = state.frame + n;
      if (f >= totalFrames()) f = 0;
      setFrame(f);
    }
  }
  if (!rendering) draw();
}

// ---------------------------------------------------------------------------
// Timeline UI
// ---------------------------------------------------------------------------
function framePct(f) { return (totalFrames() <= 1 ? 0 : f / (totalFrames() - 1)) * 100; }
function updateTimelineUI() {
  $('playhead').style.left = framePct(state.frame) + '%';
  const sec = (state.frame / state.fps).toFixed(2);
  $('frameLabel').textContent = `Frame ${state.frame} · ${sec}s` + (keys.has(state.frame) ? ' 🟡' : '');
}
function drawTicks() {
  const el = $('ticks'); el.innerHTML = '';
  const n = totalFrames();
  for (let s = 0; s <= state.seconds; s++) {
    const f = Math.min(n - 1, s * state.fps);
    const t = document.createElement('div'); t.className = 'tick sec'; t.style.left = framePct(f) + '%'; t.textContent = s + 's';
    el.appendChild(t);
  }
}
function drawKeyDots() {
  const el = $('keyDots'); el.innerHTML = '';
  for (const f of keys.keys()) {
    if (f >= totalFrames()) continue;
    const d = document.createElement('div'); d.className = 'keydot'; d.style.left = framePct(f) + '%';
    d.title = 'Pose saved on frame ' + f;
    el.appendChild(d);
  }
  updateTimelineUI();
}
function trackToFrame(e) {
  const r = $('track').getBoundingClientRect();
  const t = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
  return Math.round(t * (totalFrames() - 1));
}
let scrubbing = false;
$('track').addEventListener('pointerdown', (e) => { if (state.playing) stop(); scrubbing = true; $('track').setPointerCapture(e.pointerId); setFrame(trackToFrame(e)); });
$('track').addEventListener('pointermove', (e) => { if (scrubbing) setFrame(trackToFrame(e)); });
$('track').addEventListener('pointerup', () => { scrubbing = false; });

function play() {
  if (state.frame >= totalFrames() - 1) setFrame(0);
  state.playing = true; playAcc = 0; gizmo.enabled = false;
  $('tPlay').textContent = '⏸️ Stop';
}
function stop() { state.playing = false; gizmo.enabled = true; $('tPlay').textContent = '▶️ Play'; }

$('tPlay').onclick = () => (state.playing ? stop() : play());
$('tFirst').onclick = () => { stop(); setFrame(0); };
$('tLast').onclick = () => { stop(); setFrame(totalFrames() - 1); };
$('tPrev').onclick = () => { stop(); setFrame(state.frame - 1); };
$('tNext').onclick = () => { stop(); setFrame(state.frame + 1); };
$('keySave').onclick = () => { pushUndo(); saveKey(); toast('📸 Pose saved on frame ' + state.frame); };
$('keyDelete').onclick = () => { pushUndo(); if (deleteKey()) toast('❌ Pose removed'); else { undoStack.pop(); toast('No pose on this frame'); } };
$('autoKey').onchange = (e) => { state.autoKey = e.target.checked; changed(); };
$('ease').onchange = (e) => { state.ease = e.target.value; evaluate(state.frame); changed(); };
$('fps').onchange = (e) => {
  // keep poses at the same moment in time when FPS changes
  const old = state.fps, nu = +e.target.value; pushUndo();
  const moved = [...keys].map(([f, k]) => [Math.round(f * nu / old), k]);
  keys.clear(); for (const [f, k] of moved) keys.set(f, k);
  state.fps = nu; tracksDirty = true;
  drawTicks(); drawKeyDots(); setFrame(Math.round(state.frame * nu / old)); changed();
};
$('seconds').onchange = (e) => {
  state.seconds = Math.max(1, Math.min(120, Math.round(+e.target.value || 5)));
  e.target.value = state.seconds;
  drawTicks(); drawKeyDots(); setFrame(state.frame); changed();
};

let keyHintShown = false;
function flashKeyHint() { if (!keyHintShown) { keyHintShown = true; toast('🟡 Pose saved on this frame. Now pick another frame!'); } }

// ---------------------------------------------------------------------------
// Picked-thing panel
// ---------------------------------------------------------------------------
function updateSelUI() {
  const none = !selected;
  $('selNone').hidden = !none; $('selBox').hidden = none;
  if (none) return;
  if (selected.objId === 'camera') {
    $('selName').textContent = '🎥 Video camera';
    $('partChips').innerHTML = ''; $('partSelect').hidden = true;
    $('colorRow').hidden = true; $('btnSkin').hidden = true; $('btnDelete').hidden = true;
    return;
  }
  const obj = objectById(selected.objId); if (!obj) return;
  $('btnDelete').hidden = false;
  $('selName').textContent = obj.name;
  const chips = $('partChips'); chips.innerHTML = '';
  const sel = $('partSelect');
  if (obj.type === 'model' && obj.parts.length > 1) {
    chips.innerHTML = ''; sel.hidden = false; sel.innerHTML = '';
    obj.parts.forEach((p) => { const o = document.createElement('option'); o.value = p.nodeId; o.textContent = p.icon + ' ' + p.label; sel.appendChild(o); });
    sel.value = selected.nodeId;
  } else {
    sel.hidden = true;
    if (obj.parts.length > 1) obj.parts.forEach((p) => {
      const b = document.createElement('button'); b.textContent = p.icon + ' ' + p.label;
      b.classList.toggle('on', p.nodeId === selected.nodeId);
      b.onclick = () => selectNode(p.nodeId);
      chips.appendChild(b);
    });
  }
  const partKey = selected.nodeId.split('/')[1];
  const canColor = obj.type === 'blocky' && partKey !== 'root';
  $('colorRow').hidden = !canColor;
  if (canColor) $('partColor').value = obj.data.colors[partKey];
  $('btnSkin').hidden = obj.type !== 'pixel';
}
$('partSelect').onchange = (e) => selectNode(e.target.value);
$('modeMove').onclick = () => setMode('translate');
$('modeTurn').onclick = () => setMode('rotate');
$('modeSize').onclick = () => setMode('scale');
$('partColor').oninput = (e) => {
  const obj = selected && objectById(selected.objId); if (!obj || obj.type !== 'blocky') return;
  setBlockyColor(obj, selected.nodeId.split('/')[1], e.target.value); changed();
};
$('btnResetPart').onclick = () => {
  if (!selected) return;
  const o = nodes.get(selected.nodeId), rest = restPose.get(selected.nodeId);
  if (!o) return;
  pushUndo();
  if (selected.nodeId === 'camera' || selected.nodeId.endsWith('/root')) { o.quaternion.identity(); o.scale.set(1, 1, 1); }
  else if (rest) unpackTransform(o, rest);
  if (state.autoKey) saveKey(); else changed();
};
$('btnDelete').onclick = () => {
  const obj = selected && objectById(selected.objId); if (!obj) return;
  if (confirm('Delete ' + obj.name + '?')) { removeObject(obj); undoStack.length = 0; }
};
$('btnSkin').onclick = () => $('fileSkin').click();
$('fileSkin').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const obj = selected && objectById(selected.objId); if (!obj || obj.type !== 'pixel') return;
  obj.data.skin = await fileToDataURL(f);
  applySkin(obj, obj.data.skin); changed(); toast('🎨 New skin on!');
};

// ---------------------------------------------------------------------------
// Adding things
// ---------------------------------------------------------------------------
async function addAndPlace(type, data) {
  const spot = spawnSpot();
  const obj = await addObject(type, data);
  obj.root.position.copy(spot);
  if (type === 'pixel' || type === 'blocky') obj.root.rotation.y = 0;
  // the new thing should not jump around on frames that already have poses
  for (const k of keys.values()) for (const p of obj.parts) k[p.nodeId] = packTransform(nodes.get(p.nodeId));
  tracksDirty = true; changed();
}
$('addPixel').onclick = () => addAndPlace('pixel', {});
$('addBlocky').onclick = () => addAndPlace('blocky', {});
$('addBlock').onclick = () => addAndPlace('block', { blockType: $('blockType').value, name: $('blockType').selectedOptions[0].text + ' block' });
$('addModel').onclick = () => $('fileModel').click();
$('fileModel').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const url = await fileToDataURL(f);
    await addAndPlace('model', { model: url, name: f.name.replace(/\.(glb|gltf)$/i, '') });
    toast('📦 Model added!');
  } catch (err) {
    console.error(err);
    alert('Sorry, this model could not be opened. Try a .glb file (a .gltf that needs extra files will not work).');
  }
};
$('skyColor').oninput = (e) => { scene.background.set(e.target.value); changed(); };
$('showGround').onchange = (e) => { ground.visible = e.target.checked; changed(); };
$('viewFree').onclick = () => setView('free');
$('viewShot').onclick = () => setView('shot');
$('camHere').onclick = putCameraHere;

function fileToDataURL(file) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
}

// ---------------------------------------------------------------------------
// Save / open projects (also kept in the browser automatically)
// ---------------------------------------------------------------------------
function serialize() {
  return {
    app: 'blocky-animator', version: 1,
    fps: state.fps, seconds: state.seconds, ease: state.ease, autoKey: state.autoKey, frame: state.frame,
    sky: '#' + scene.background.getHexString(), ground: ground.visible,
    nextId,
    objects: objects.map((o) => ({ id: o.id, type: o.type, data: o.data })),
    pose: snapshot(),
    keys: [...keys],
    editCam: { p: editCam.position.toArray(), t: orbit.object === editCam ? orbit.target.toArray() : freeTarget.toArray() },
  };
}

async function load(p) {
  stop(); setView('free'); selectNode(null);
  for (const o of [...objects]) { scene.remove(o.root); for (const part of o.parts) { nodes.delete(part.nodeId); restPose.delete(part.nodeId); } }
  objects.length = 0; keys.clear(); undoStack.length = 0;
  Object.assign(state, { fps: p.fps || 30, seconds: p.seconds || 5, ease: p.ease || 'smooth', autoKey: p.autoKey !== false });
  nextId = p.nextId || 1;
  for (const o of p.objects || []) {
    try { await addObject(o.type, o.data, o.id, false); } catch (e) { console.error('Could not load', o, e); }
  }
  for (const [id, t] of Object.entries(p.pose || {})) { const n = nodes.get(id); if (n) unpackTransform(n, t); }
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
  saveTimer = setTimeout(() => {
    try { localStorage.setItem('blocky-animator-project', JSON.stringify(serialize())); }
    catch (e) { /* too big for the browser's storage (big models) — use 💾 Save instead */ }
  }, 600);
}

$('btnSave').onclick = () => {
  const blob = new Blob([JSON.stringify(serialize())], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'my-animation.blocky.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('💾 Saved to your downloads');
};
$('btnOpen').onclick = () => $('fileProject').click();
$('fileProject').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { await load(JSON.parse(await f.text())); toast('📂 Project opened'); }
  catch (err) { console.error(err); alert('Sorry, that file could not be opened.'); }
};
$('btnNew').onclick = async () => {
  if (!confirm('Start a new animation? (Save first if you want to keep this one.)')) return;
  await load({ objects: [] }); await starterScene(); toast('🆕 Fresh start!');
};
$('btnUndo').onclick = undo;

// ---------------------------------------------------------------------------
// Making the video
// ---------------------------------------------------------------------------
let rendering = false, cancelRender = false;
$('btnRender').onclick = () => {
  stop();
  $('renderSetup').hidden = false; $('renderProgress').hidden = true; $('renderDone').hidden = true;
  $('renderModal').hidden = false;
};
$('renderClose').onclick = () => { cancelRender = true; $('renderModal').hidden = true; };
$('renderGo').onclick = async () => {
  const [W, H] = $('renderSize').value.split('x').map(Number);
  $('renderSetup').hidden = true; $('renderProgress').hidden = false;
  try { await renderVideo(W, H); }
  catch (err) { console.error(err); alert('Sorry, the video could not be made in this browser. Try Chrome, Edge or Firefox.'); $('renderModal').hidden = true; }
};

function pickMime() {
  const list = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  return list.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
}

async function renderVideo(W, H) {
  rendering = true; cancelRender = false;
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const r2 = new THREE.WebGLRenderer({ canvas: out, antialias: true, preserveDrawingBuffer: true });
  r2.shadowMap.enabled = true; r2.shadowMap.type = THREE.PCFSoftShadowMap; r2.outputColorSpace = THREE.SRGBColorSpace;
  const cam = shotCam.clone(); // keep the same lens but use the video's shape
  const mime = pickMime();
  const stream = out.captureStream(0);
  const track = stream.getVideoTracks()[0];
  const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: W * H * 8 });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise((res) => { rec.onstop = res; });
  const savedFrame = state.frame;
  const wasSel = gizmo.object;
  setEditorStuffVisible(false); gizmoHelper.visible = false;
  rec.start();
  const n = totalFrames(), step = 1000 / state.fps;
  const t0 = performance.now();
  for (let f = 0; f < n && !cancelRender; f++) {
    evaluate(f);
    cam.position.copy(shotCam.position); cam.quaternion.copy(shotCam.quaternion);
    cam.aspect = W / H; cam.updateProjectionMatrix();
    r2.render(scene, cam);
    track.requestFrame ? track.requestFrame() : stream.requestFrame && stream.requestFrame();
    $('renderBar').style.width = ((f + 1) / n * 100) + '%';
    $('renderText').textContent = `Recording frame ${f + 1} of ${n}…`;
    // wait until it is time for the next frame, so the video plays at the right speed
    const wait = t0 + (f + 1) * step - performance.now();
    await new Promise((res) => setTimeout(res, Math.max(0, wait)));
  }
  rec.stop(); await done;
  r2.dispose();
  rendering = false;
  if (wasSel) gizmo.attach(wasSel);
  setFrame(savedFrame);
  if (cancelRender) return;
  const type = (mime || 'video/webm').split(';')[0];
  const blob = new Blob(chunks, { type });
  const url = URL.createObjectURL(blob);
  $('renderVideo').src = url;
  $('renderLink').href = url;
  $('renderLink').download = 'my-animation.' + (type.includes('mp4') ? 'mp4' : 'webm');
  $('renderProgress').hidden = true; $('renderDone').hidden = false;
}

// ---------------------------------------------------------------------------
// Keyboard shortcuts
// ---------------------------------------------------------------------------
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
  if (e.key === ' ') { e.preventDefault(); state.playing ? stop() : play(); }
  else if (e.key === 'ArrowRight') { stop(); setFrame(state.frame + 1); }
  else if (e.key === 'ArrowLeft') { stop(); setFrame(state.frame - 1); }
  else if (e.key === 'Delete' || e.key === 'Backspace') { if (selected && selected.objId !== 'camera') $('btnDelete').click(); }
  else if (e.key === 'w') setMode('translate');
  else if (e.key === 'e') setMode('rotate');
  else if (e.key === 'r') setMode('scale');
  else if (e.key === 'Escape') selectNode(null);
});

// ---------------------------------------------------------------------------
// Help, toasts, start-up
// ---------------------------------------------------------------------------
let toastTimer = null;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}
$('btnHelp').onclick = () => { $('helpModal').hidden = false; };
$('helpClose').onclick = () => { $('helpModal').hidden = true; localStorage.setItem('blocky-animator-helped', '1'); };

async function starterScene() {
  const guy = await addObject('pixel', {}, null, false);
  guy.root.position.set(0, 0, 0);
  for (const [x, z, t] of [[-3, -2, 'log'], [-3, -3, 'log'], [3, -3, 'stone'], [2, -3, 'stone']]) {
    const b = await addObject('block', { blockType: t, name: t + ' block' }, null, false);
    b.root.position.set(x, 0, z);
  }
  shotCam.position.set(0, 1.4, 5); shotCam.lookAt(0, 1, 0);
  editCam.position.set(5, 4, 7); orbit.target.set(0, 1, 0); orbit.update();
  changed();
}

async function start() {
  window.addEventListener('resize', resize);
  drawTicks();
  let loaded = false;
  try {
    const saved = localStorage.getItem('blocky-animator-project');
    if (saved) { await load(JSON.parse(saved)); loaded = true; toast('👋 Welcome back! Your last animation is open.'); }
  } catch (e) { console.error(e); }
  if (!loaded) await starterScene();
  drawKeyDots(); setFrame(state.frame);
  if (!localStorage.getItem('blocky-animator-helped')) $('helpModal').hidden = false;
  requestAnimationFrame(loop);
}
start();

// handy for testing in the browser console
window.blocky = { state, keys, objects, nodes, setFrame, saveKey, selectNode, setView, serialize, load };
