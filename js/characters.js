// The two built-in characters, with a full rig:
// head, body, upper arms + elbows, upper legs + knees.
import * as THREE from 'three';
import { canvasTexture, rng, shade } from './textures.js';
import { paintMinecraftFace, drawRobloxFace, DEFAULT_FACE } from './faces.js';

export const PX = 1 / 16; // one Minecraft pixel; a block is 1 unit

// Joint names used everywhere (presets, body map, scanner)
export const JOINTS = ['root', 'body', 'head', 'armL', 'forearmL', 'armR', 'forearmR', 'legL', 'shinL', 'legR', 'shinR'];

function box(w, h, d, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function pivot(name, x, y, z) { const g = new THREE.Group(); g.name = name; g.position.set(x, y, z); return g; }

// Build the skeleton. d = sizes in world units. mats[joint] = material for that piece.
function buildRig(d, mats) {
  const root = new THREE.Group();
  const J = { root };
  const hipY = d.thigh + d.shin;
  for (const [side, sx] of [['L', 1], ['R', -1]]) {
    const leg = pivot('leg' + side, sx * d.legW / 2, hipY, 0);
    const legM = box(d.legW, d.thigh, d.legD, mats['leg' + side]); legM.position.y = -d.thigh / 2; leg.add(legM);
    const shin = pivot('shin' + side, 0, -d.thigh, 0);
    const shinM = box(d.legW, d.shin, d.legD, mats['shin' + side]); shinM.position.y = -d.shin / 2; shin.add(shinM);
    leg.add(shin); root.add(leg);
    J['leg' + side] = leg; J['shin' + side] = shin;
  }
  const body = pivot('body', 0, hipY, 0);
  const bodyM = box(d.bodyW, d.bodyH, d.bodyD, mats.body); bodyM.position.y = d.bodyH / 2; body.add(bodyM);
  const head = pivot('head', 0, d.bodyH, 0);
  const headM = box(d.headW, d.headH, d.headD, mats.head); headM.position.y = d.headH / 2; head.add(headM);
  body.add(head); root.add(body);
  J.body = body; J.head = head;
  for (const [side, sx] of [['L', 1], ['R', -1]]) {
    const arm = pivot('arm' + side, sx * (d.bodyW / 2 + d.armW / 2), d.bodyH - d.drop, 0);
    const armM = box(d.armW, d.upper, d.armD, mats['arm' + side]); armM.position.y = d.drop - d.upper / 2; arm.add(armM);
    const fore = pivot('forearm' + side, 0, d.drop - d.upper, 0);
    const foreM = box(d.armW, d.lower, d.armD, mats['forearm' + side]); foreM.position.y = -d.lower / 2; fore.add(foreM);
    arm.add(fore); body.add(arm);
    J['arm' + side] = arm; J['forearm' + side] = fore;
  }
  for (const k in J) if (k !== 'root') J[k].userData.mesh = J[k].children.find((c) => c.isMesh);
  return { root, J, d };
}

// A flat picture stuck on the front of a box (used for "picture on face" / "picture on shirt")
function decal(w, h) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ transparent: true, alphaTest: 0.05, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.visible = false; m.castShadow = false;
  return m;
}
const picCache = new Map();
export function pictureTexture(url) {
  if (picCache.has(url)) return picCache.get(url);
  const t = new THREE.TextureLoader().load(url);
  t.colorSpace = THREE.SRGBColorSpace;
  picCache.set(url, t);
  return t;
}
function showDecal(m, url) {
  if (!url) { m.visible = false; return; }
  m.material.map = pictureTexture(url); m.material.needsUpdate = true; m.visible = true;
}

// ===========================================================================
// Minecraft-style guy (any normal skin .png works, wide or slim arms)
// ===========================================================================
// where each body part is on a 64x64 skin: [base x,y], [outer layer x,y], w, h, d
const SKIN = {
  head: [[0, 0], [32, 0], 8, 8, 8], body: [[16, 16], [16, 32], 8, 12, 4],
  armR: [[40, 16], [40, 32], 4, 12, 4], armL: [[32, 48], [48, 48], 4, 12, 4],
  legR: [[0, 16], [0, 32], 4, 12, 4], legL: [[16, 48], [0, 48], 4, 12, 4],
};

// Put the right piece of the skin on each side of a box. y0..y1 = which rows of the part (for split arms/legs)
function skinUV(geo, u, v, w, h, d, y0 = 0, y1 = h) {
  const rects = [
    [u + d + w, v + d + y0, d, y1 - y0],     // +x side (the guy's left)
    [u, v + d + y0, d, y1 - y0],             // -x side (the guy's right)
    [u + d, v, w, d],                        // top
    [u + d + w, v, w, d],                    // bottom
    [u + d, v + d + y0, w, y1 - y0],         // front
    [u + 2 * d + w, v + d + y0, w, y1 - y0], // back
  ];
  const uv = geo.attributes.uv;
  rects.forEach(([x, y, rw, rh], f) => {
    const x0 = x / 64, x1 = (x + rw) / 64, ya = 1 - y / 64, yb = 1 - (y + rh) / 64;
    uv.setXY(f * 4, x0, ya); uv.setXY(f * 4 + 1, x1, ya); uv.setXY(f * 4 + 2, x0, yb); uv.setXY(f * 4 + 3, x1, yb);
  });
  uv.needsUpdate = true;
}

export function defaultSkinCanvas() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); const r = rng(42);
  const fill = (x, y, w, h, col, n = 0.06) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { g.fillStyle = shade(col, (r() - 0.5) * n); g.fillRect(x + i, y + j, 1, 1); } };
  const skin = '#d9a066', hair = '#4a2f1a', shirt = '#e04848', pants = '#3b4a8c', shoe = '#555555';
  fill(0, 0, 32, 16, skin);
  fill(8, 0, 8, 8, hair); fill(0, 8, 32, 2, hair); fill(0, 10, 8, 2, hair); fill(16, 10, 8, 2, hair); fill(24, 8, 8, 8, hair);
  g.fillStyle = '#ffffff'; g.fillRect(9, 12, 1, 1); g.fillRect(14, 12, 1, 1);
  g.fillStyle = '#2b4fa8'; g.fillRect(10, 12, 1, 1); g.fillRect(13, 12, 1, 1);
  g.fillStyle = '#8a5a3a'; g.fillRect(11, 14, 2, 1);
  fill(16, 16, 24, 16, shirt);
  fill(40, 16, 16, 16, skin); fill(40, 16, 16, 7, shirt);
  fill(32, 48, 16, 16, skin); fill(32, 48, 16, 7, shirt);
  fill(0, 16, 16, 16, pants); fill(0, 28, 16, 4, shoe);
  fill(16, 48, 16, 16, pants); fill(16, 60, 16, 4, shoe);
  return c;
}

// Turn any skin picture into a 64x64 canvas; old 64x32 skins get their left arm/leg copied over.
// A skin is 64×64, or a bigger HD copy of the same layout (128, 256, 512, 1024…): HD skins keep all their detail.
export const MAX_SKIN = 1024;
export function normalizeSkin(img) {
  const N = Math.max(64, Math.min(MAX_SKIN, Math.round(img.width / 64) * 64)), k = N / 64;
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = img.width > N; g.imageSmoothingQuality = 'high';
  if (img.height * 2 === img.width) { // old 64×32 skins: the left arm and leg are copies of the right ones
    g.drawImage(img, 0, 0, img.width, img.height, 0, 0, N, N / 2);
    g.imageSmoothingEnabled = false;
    g.drawImage(c, 0, 16 * k, 16 * k, 16 * k, 16 * k, 48 * k, 16 * k, 16 * k);
    g.drawImage(c, 40 * k, 16 * k, 16 * k, 16 * k, 32 * k, 48 * k, 16 * k, 16 * k);
  } else {
    g.drawImage(img, 0, 0, img.width, img.height, 0, 0, N, N);
  }
  return c;
}

// Slim (Alex-type) skins leave the 4th arm column see-through
export function isSlimSkin(canvas) {
  const k = canvas.width / 64, d = canvas.getContext('2d').getImageData(54 * k, 20 * k, 2 * k, 12 * k).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] !== 0) return false;
  return true;
}

export function loadImage(url) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
}

export function buildPixelGuy(obj) {
  obj.skinCanvas = defaultSkinCanvas();
  obj.comp = document.createElement('canvas'); obj.comp.width = obj.comp.height = 64;
  obj.tex = canvasTexture(obj.comp);
  const base = new THREE.MeshStandardMaterial({ map: obj.tex, roughness: 1, alphaTest: 0.5 });
  obj.outerMat = new THREE.MeshStandardMaterial({ map: obj.tex, roughness: 1, alphaTest: 0.5, side: THREE.DoubleSide });
  const d = pixelDims(false);
  const mats = {}; for (const j of JOINTS) mats[j] = base;
  const rig = buildRig(d, mats);
  obj.rig = rig;
  obj.facePic = decal(8 * PX, 8 * PX);
  obj.facePic.position.set(0, 4 * PX, 4.5 * PX + 0.004);
  rig.J.head.add(obj.facePic);
  obj.face = { ...DEFAULT_FACE };
  pixelGeometry(obj, false);
  composeSkin(obj);
  return rig;
}

function pixelDims(slim) {
  const aw = slim ? 3 : 4;
  return { legW: 4 * PX, legD: 4 * PX, thigh: 6 * PX, shin: 6 * PX, bodyW: 8 * PX, bodyH: 12 * PX, bodyD: 4 * PX,
    headW: 8 * PX, headH: 8 * PX, headD: 8 * PX, armW: aw * PX, armD: 4 * PX, upper: 6 * PX, lower: 6 * PX, drop: 2 * PX };
}

// (Re)make the boxes with skin pictures on them; also adds the outer layer (hat, jacket, sleeves…)
export function pixelGeometry(obj, slim) {
  obj.slim = slim;
  const { J } = obj.rig, d = pixelDims(slim);
  const aw = slim ? 3 : 4;
  // [joint, skin part, rows from, rows to, which end grows]
  const pieces = [
    ['head', 'head', 0, 8, 'all'], ['body', 'body', 0, 12, 'all'],
    ['armL', 'armL', 0, 6, 'up'], ['forearmL', 'armL', 6, 12, 'down'], ['armR', 'armR', 0, 6, 'up'], ['forearmR', 'armR', 6, 12, 'down'],
    ['legL', 'legL', 0, 6, 'up'], ['shinL', 'legL', 6, 12, 'down'], ['legR', 'legR', 0, 6, 'up'], ['shinR', 'legR', 6, 12, 'down'],
  ];
  for (const [joint, part, y0, y1, grow] of pieces) {
    const [[bu, bv], [ou, ov], w0, , dd] = SKIN[part];
    const w = part.startsWith('arm') ? aw : w0;
    const h = y1 - y0;
    const mesh = J[joint].userData.mesh;
    mesh.geometry.dispose();
    mesh.geometry = new THREE.BoxGeometry(w * PX, h * PX, dd * PX);
    skinUV(mesh.geometry, bu, bv, w, SKIN[part][3], dd, y0, y1);
    // outer layer
    if (J[joint].userData.outer) { J[joint].remove(J[joint].userData.outer); J[joint].userData.outer.geometry.dispose(); }
    const g = grow === 'all' ? (part === 'head' ? 1 : 0.5) : 0.5;
    const gy = grow === 'all' ? g : 0.25;
    const og = new THREE.BoxGeometry((w + g) * PX, (h + gy) * PX, (dd + g) * PX);
    skinUV(og, ou, ov, w, SKIN[part][3], dd, y0, y1);
    const om = new THREE.Mesh(og, obj.outerMat);
    om.position.copy(mesh.position);
    if (grow === 'up') om.position.y += gy / 2 * PX;
    if (grow === 'down') om.position.y -= gy / 2 * PX;
    om.castShadow = true;
    om.userData.pick = mesh.userData.pick;
    J[joint].add(om); J[joint].userData.outer = om;
  }
  J.armL.position.x = d.bodyW / 2 + d.armW / 2;
  J.armR.position.x = -(d.bodyW / 2 + d.armW / 2);
}

// 🟩 pixel art = sharp little squares; ✏️ hand-drawn = smooth (the picture was made big and smooth first, so it is not blurry)
export function skinLook(tex, style) {
  const mag = style === 'drawn' ? THREE.LinearFilter : THREE.NearestFilter, min = style === 'drawn' ? THREE.LinearMipmapLinearFilter : THREE.NearestMipmapLinearFilter;
  if (tex.magFilter !== mag || tex.minFilter !== min) { tex.magFilter = mag; tex.minFilter = min; tex.needsUpdate = true; }
}
// Draw skin + face changes into the picture the 3D model uses
export function composeSkin(obj) {
  const N = obj.skinCanvas.width, k = N / 64;
  if (obj.comp.width !== N) { // an HD skin: a bigger picture on the GPU, with all its detail
    obj.comp.width = obj.comp.height = N; obj.tex.dispose(); obj.tex.needsUpdate = true;
  }
  skinLook(obj.tex, obj.data.skinStyle);
  const g = obj.comp.getContext('2d');
  g.clearRect(0, 0, N, N);
  g.drawImage(obj.skinCanvas, 0, 0);
  // the ready-made face moves are 8×8 pixel art: on a detailed (hand-drawn) skin they would cover the drawing with blocks,
  // so there the drawn face stays as it is (change it with a skin keyframe instead)
  if (k === 1) paintMinecraftFace(g, obj.face);
  obj.tex.needsUpdate = true;
  showDecal(obj.facePic, obj.face.pic);
}

export async function setPixelSkin(obj, url) {
  const img = await loadImage(url);
  const c = normalizeSkin(img);
  obj.skinCanvas.width = obj.skinCanvas.height = c.width; // (setting the size also clears it)
  obj.skinCanvas.getContext('2d').drawImage(c, 0, 0);
  const slim = isSlimSkin(c);
  if (slim !== obj.slim) pixelGeometry(obj, slim);
  composeSkin(obj);
}

// ===========================================================================
// Roblox-style guy (blocky body, colors you can change, drawn face)
// ===========================================================================
export const BLOCKY_COLORS = { head: '#f5cd30', body: '#0d69ac', armL: '#f5cd30', armR: '#f5cd30', legL: '#a4bd47', legR: '#a4bd47' };
export const colorKey = (joint) => joint.replace('forearm', 'arm').replace('shin', 'leg');

export function buildBlockyGuy(obj) {
  const s = 0.4;
  const d = { legW: 1 * s, legD: 1 * s, thigh: 1 * s, shin: 1 * s, bodyW: 2 * s, bodyH: 2 * s, bodyD: 1 * s,
    headW: 1.2 * s, headH: 1.2 * s, headD: 1.2 * s, armW: 1 * s, armD: 1 * s, upper: 1 * s, lower: 1 * s, drop: 0.5 * s };
  obj.data.colors = { ...BLOCKY_COLORS, ...(obj.data.colors || {}) };
  obj.mats = {};
  for (const k of Object.keys(BLOCKY_COLORS)) obj.mats[k] = new THREE.MeshStandardMaterial({ color: obj.data.colors[k], roughness: 0.7 });
  obj.faceCanvas = document.createElement('canvas'); obj.faceCanvas.width = obj.faceCanvas.height = 128;
  obj.faceTex = canvasTexture(obj.faceCanvas); obj.faceTex.magFilter = THREE.LinearFilter; obj.faceTex.minFilter = THREE.LinearFilter;
  obj.faceMat = new THREE.MeshStandardMaterial({ map: obj.faceTex, roughness: 0.7 });
  const headMats = Array.from({ length: 6 }, () => obj.mats.head); headMats[4] = obj.faceMat;
  const mats = {}; for (const j of JOINTS) mats[j] = obj.mats[colorKey(j)];
  mats.head = headMats;
  const rig = buildRig(d, mats);
  obj.rig = rig;
  obj.facePic = decal(d.headW * 0.98, d.headH * 0.98);
  obj.facePic.position.set(0, d.headH / 2, d.headD / 2 + 0.003);
  rig.J.head.add(obj.facePic);
  obj.shirtPic = decal(d.bodyW * 0.9, d.bodyH * 0.9);
  obj.shirtPic.position.set(0, d.bodyH / 2, d.bodyD / 2 + 0.003);
  rig.J.body.add(obj.shirtPic);
  showDecal(obj.shirtPic, obj.data.shirtPic);
  obj.face = { ...DEFAULT_FACE };
  drawBlockyFace(obj);
  return rig;
}

export function drawBlockyFace(obj) {
  const g = obj.faceCanvas.getContext('2d');
  // a face made in the skin editor replaces the drawn one (its own picture, 128×128)
  if (obj.data.skinFace) {
    if (!obj._skinFace || obj._skinFace.url !== obj.data.skinFace) {
      const img = new Image(); obj._skinFace = { url: obj.data.skinFace, img, ok: false };
      img.onload = () => { if (obj._skinFace && obj._skinFace.img === img) { obj._skinFace.ok = true; drawBlockyFace(obj); } };
      img.src = obj.data.skinFace;
    }
    if (obj._skinFace.ok) {
      const im = obj._skinFace.img, N = Math.max(128, Math.min(1024, im.width)); // a detailed face keeps its detail
      if (obj.faceCanvas.width !== N) { obj.faceCanvas.width = obj.faceCanvas.height = N; obj.faceTex.dispose(); }
      const g2 = obj.faceCanvas.getContext('2d');
      g2.fillStyle = obj.data.colors.head; g2.fillRect(0, 0, N, N); g2.drawImage(im, 0, 0, N, N); obj.faceTex.needsUpdate = true; showDecal(obj.facePic, obj.face.pic); return;
    }
  }
  if (obj.faceCanvas.width !== 128) { obj.faceCanvas.width = obj.faceCanvas.height = 128; obj.faceTex.dispose(); }
  drawRobloxFace(obj.faceCanvas.getContext('2d'), 128, obj.face, obj.data.colors.head);
  obj.faceTex.needsUpdate = true;
  showDecal(obj.facePic, obj.face.pic);
}

export function setBlockyColor(obj, part, color) {
  obj.data.colors[part] = color;
  obj.mats[part].color.set(color);
  if (part === 'head') drawBlockyFace(obj);
}

export function setShirtPicture(obj, url) {
  obj.data.shirtPic = url || null;
  showDecal(obj.shirtPic, obj.data.shirtPic);
}

// Show a face (expression / eyes / picture) on either character
export function applyFace(obj, face) {
  obj.face = { ...DEFAULT_FACE, ...face };
  if (obj.type === 'pixel') composeSkin(obj);
  else if (obj.type === 'blocky') drawBlockyFace(obj);
}
