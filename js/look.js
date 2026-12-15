// How things look on the outside: textures on the faces of blocks (and on uploaded models),
// and "glow" (the thing shines, and can light up what is around it).
//
// data.faces: 6 entries, one per face of a block, in this order:
//   0 right, 1 left, 2 top, 3 bottom, 4 front, 5 back
//   each entry is null (the block's normal look), { t: 'stone' } (a built-in texture),
//   { img: 'data:image/png;base64,…' } (your own picture) or { c: '#ff0000' } (a plain color).
//   Uploaded models use entry 0 for the whole model.
// data.glow: { on, color, power (0–5), light (true = lights up things nearby) }
import * as THREE from 'three';
import { tex, blockMaterials, canvasTexture, SEE_THROUGH, SELF_LIT } from './textures.js';

export const FACE_NAMES = ['Right', 'Left', 'Top', 'Bottom', 'Front', 'Back'];

// pictures you uploaded, turned into textures (kept so the same picture is loaded once)
const pictures = new Map();
function pictureTexture(url) {
  if (pictures.has(url)) return pictures.get(url);
  const t = new THREE.Texture(); t.colorSpace = THREE.SRGBColorSpace;
  const img = new Image();
  img.onload = () => {
    t.image = img;
    const small = Math.max(img.width, img.height) <= 64; // pixel art stays sharp
    t.magFilter = small ? THREE.NearestFilter : THREE.LinearFilter;
    t.minFilter = small ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = !small; t.needsUpdate = true;
  };
  img.src = url;
  pictures.set(url, t);
  return t;
}

export function faceMaterial(spec) {
  if (spec.c) return new THREE.MeshStandardMaterial({ color: spec.c, roughness: 0.8 });
  if (spec.img) return new THREE.MeshStandardMaterial({ map: pictureTexture(spec.img), roughness: 0.9, transparent: true, alphaTest: 0.05 });
  const see = SEE_THROUGH.has(spec.t);
  const mat = new THREE.MeshStandardMaterial({
    map: tex(spec.t), roughness: spec.t === 'metal' || spec.t === 'gold' || spec.t === 'iron' ? 0.4 : spec.t === 'smooth' || spec.t === 'studs' ? 0.6 : 1,
    metalness: spec.t === 'metal' || spec.t === 'gold' || spec.t === 'iron' ? 0.5 : 0,
    transparent: see, opacity: see ? (spec.t === 'glass' ? 1 : 0.8) : 1, alphaTest: spec.t === 'glass' ? 0 : 0.1, depthWrite: !see,
  });
  if (SELF_LIT.has(spec.t)) { mat.emissive.set('#ffffff'); mat.emissiveMap = mat.map; mat.emissiveIntensity = 0.9; mat.userData.selfLit = true; }
  return mat;
}

// the meshes that belong to the thing itself (not helpers)
function ownMeshes(obj) {
  const list = []; obj.root.traverse((m) => { if (m.isMesh && !m.userData.bulb) list.push(m); }); return list;
}

export function applyLook(obj) {
  const faces = obj.data.faces;
  if (obj.type === 'block') {
    const mesh = obj.root.children[0];
    const base = blockMaterials(obj.data.blockType);
    mesh.material = base.map((m, i) => (faces && faces[i] ? faceMaterial(faces[i]) : m));
  } else if (obj.type === 'model' || obj.type === 'shape') {
    for (const m of ownMeshes(obj)) {
      if (!m.userData.origMat) m.userData.origMat = m.material;
      m.material = faces && faces[0] ? faceMaterial(faces[0]) : m.userData.origMat;
    }
  }
  applyGlow(obj);
}

function eachMaterial(obj, fn) {
  for (const m of ownMeshes(obj)) for (const mat of Array.isArray(m.material) ? m.material : [m.material]) if (mat && mat.emissive) fn(mat);
}

export function applyGlow(obj) {
  const g = obj.data.glow;
  const on = !!(g && g.on);
  const color = new THREE.Color(on ? g.color || '#ffd27a' : '#000000');
  eachMaterial(obj, (mat) => {
    const self = !on && mat.userData.selfLit; // lava, neon and lanterns always shine a little
    mat.emissive.copy(self ? new THREE.Color('#ffffff') : color);
    mat.emissiveIntensity = on ? 0.25 + (g.power ?? 1.5) * 0.35 : self ? 0.9 : 1;
    const map = on || self ? mat.map || null : null;
    if (mat.emissiveMap !== map) { mat.emissiveMap = map; mat.needsUpdate = true; }
  });
  // a real light inside the thing, so the ground and things around it light up too
  const wantLight = on && g.light !== false;
  if (wantLight && !obj.glowLight) {
    obj.glowLight = new THREE.PointLight(0xffffff, 1, 0, 2);
    obj.root.add(obj.glowLight);
  }
  if (obj.glowLight) {
    obj.glowLight.visible = wantLight;
    if (wantLight) {
      obj.glowLight.color.copy(color);
      obj.glowLight.intensity = 6 * (g.power ?? 1.5) * (g.power ?? 1.5);
      obj.glowLight.distance = 4 + 4 * (g.power ?? 1.5);
      const box = new THREE.Box3(); for (const m of ownMeshes(obj)) box.expandByObject(m);
      if (!box.isEmpty()) { const c = obj.root.worldToLocal(box.getCenter(new THREE.Vector3())); obj.glowLight.position.copy(c); }
    }
  }
}

// a small picture of a face's look (for the face buttons)
export function faceThumb(spec, fallbackTex) {
  if (!spec) return fallbackTex ? tex(fallbackTex).image.toDataURL() : '';
  if (spec.img) return spec.img;
  if (spec.c) { const c = document.createElement('canvas'); c.width = c.height = 4; const g = c.getContext('2d'); g.fillStyle = spec.c; g.fillRect(0, 0, 4, 4); return c.toDataURL(); }
  return tex(spec.t).image.toDataURL();
}

// shrink a big uploaded picture so the project file stays small
export function shrinkPicture(url, max = 256) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      if (k >= 1) { res(url); return; }
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g = c.getContext('2d'); g.imageSmoothingEnabled = img.width > 64; g.drawImage(img, 0, 0, c.width, c.height);
      res(c.toDataURL('image/png'));
    };
    img.onerror = () => res(url);
    img.src = url;
  });
}
export { canvasTexture };
