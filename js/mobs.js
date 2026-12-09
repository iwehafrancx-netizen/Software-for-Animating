// Animals and mobs made of boxes, like the blocky game's own models: a dog (wolf), an iron golem and villagers.
// Each model is a list of parts. A part turns around its pivot and holds boxes.
// Sizes are in pixels (16 pixels = 1 block). Boxes use the usual "box skin" layout, so a normal
// mob skin picture (64×32, 64×64 or 128×128) fits straight on. Without a picture, plain colors are used.
import * as THREE from 'three';
import { canvasTexture } from './textures.js';

const PX = 1 / 16;

// Model numbers are written the way mob makers write them: y goes DOWN from 24 (the ground),
// and the front is -z. They are turned into our world here (y up, front = +z).
//   part: [name, parent, [pivot x, y, z], [boxes], rotation x (radians, optional)]
//   box:  [x, y, z, w, h, d, u, v, grow]   (x y z = corner relative to the pivot)
export const MOBS = {
  dog: {
    label: 'Dog', tex: [64, 32], colors: { base: '#d8d2c8', dark: '#b3aca1', nose: '#3a3330' },
    parts: [
      ['body', 'root', [0, 14, 2], [[-3, -2, -3, 6, 9, 6, 18, 14]], Math.PI / 2],
      ['mane', 'root', [-1, 14, -3], [[-3, -3, -3, 8, 6, 7, 21, 0]], Math.PI / 2],
      ['head', 'root', [-1, 13.5, -7], [[-2, -3, -2, 6, 6, 4, 0, 0], [-2, -5, 0, 2, 2, 1, 16, 14], [2, -5, 0, 2, 2, 1, 16, 14], [-0.5, -0.001, -5, 3, 3, 4, 0, 10]]],
      ['legBR', 'root', [-2.5, 16, 7], [[0, 0, -1, 2, 8, 2, 0, 18]]],
      ['legBL', 'root', [0.5, 16, 7], [[0, 0, -1, 2, 8, 2, 0, 18]]],
      ['legFR', 'root', [-2.5, 16, -4], [[0, 0, -1, 2, 8, 2, 0, 18]]],
      ['legFL', 'root', [0.5, 16, -4], [[0, 0, -1, 2, 8, 2, 0, 18]]],
      ['tail', 'root', [-1, 12, 8], [[0, 0, -1, 2, 8, 2, 9, 18]], 1.1],
    ],
  },
  golem: {
    label: 'Iron golem', tex: [128, 128], colors: { base: '#d7d3cc', dark: '#a7a29a', nose: '#c9a07a' },
    parts: [
      ['body', 'root', [0, -7, 0], [[-9, -2, -6, 18, 12, 11, 0, 40], [-4.5, 10, -3, 9, 5, 6, 0, 70, 0.5]]],
      ['head', 'body', [0, -7, -2], [[-4, -12, -5.5, 8, 10, 8, 0, 0], [-1, -5, -7.5, 2, 4, 2, 24, 0]]],
      ['armR', 'body', [0, -7, 0], [[-13, -2.5, -3, 4, 30, 6, 60, 21]]],
      ['armL', 'body', [0, -7, 0], [[9, -2.5, -3, 4, 30, 6, 60, 58]]],
      ['legR', 'root', [-4, 11, 0], [[-3.5, -3, -3, 6, 16, 5, 37, 0]]],
      ['legL', 'root', [5, 11, 0], [[-3.5, -3, -3, 6, 16, 5, 60, 0]]],
    ],
  },
  villager: {
    label: 'Villager', tex: [64, 64], colors: { base: '#bd8b72', dark: '#6b4a32', nose: '#a87a62' },
    parts: [
      ['body', 'root', [0, 0, 0], [[-4, 0, -3, 8, 12, 6, 16, 20], [-4, 0, -3, 8, 20, 6, 0, 38, 0.5]]],
      ['head', 'body', [0, 0, 0], [[-4, -10, -4, 8, 10, 8, 0, 0], [-4, -10, -4, 8, 10, 8, 32, 0, 0.51]]],
      ['nose', 'head', [0, -2, 0], [[-1, -1, -6, 2, 4, 2, 24, 0]]],
      ['arms', 'body', [0, 3, -1], [[-8, -2, -2, 4, 8, 4, 44, 22], [4, -2, -2, 4, 8, 4, 44, 22], [-4, 2, -2, 8, 4, 4, 40, 38]], -0.75],
      ['legR', 'root', [-2, 12, 0], [[-2, 0, -2, 4, 12, 4, 0, 22]]],
      ['legL', 'root', [2, 12, 0], [[-2, 0, -2, 4, 12, 4, 0, 22]]],
    ],
  },
};

// put the right piece of a box skin on each side of a box (same layout as player skins)
function boxUV(geo, u, v, w, h, d, TW, TH) {
  const rects = [[u + d + w, v + d, d, h], [u, v + d, d, h], [u + d, v, w, d], [u + d + w, v, w, d], [u + d, v + d, w, h], [u + 2 * d + w, v + d, w, h]];
  const uv = geo.attributes.uv;
  rects.forEach(([x, y, rw, rh], f) => {
    const x0 = x / TW, x1 = (x + rw) / TW, ya = 1 - y / TH, yb = 1 - (y + rh) / TH;
    uv.setXY(f * 4, x0, ya); uv.setXY(f * 4 + 1, x1, ya); uv.setXY(f * 4 + 2, x0, yb); uv.setXY(f * 4 + 3, x1, yb);
  });
  uv.needsUpdate = true;
}

// a simple painted skin when no picture is given (so the app works on its own)
function plainSkin(kind) {
  const M = MOBS[kind], [TW, TH] = M.tex;
  const c = document.createElement('canvas'); c.width = TW; c.height = TH;
  const g = c.getContext('2d');
  g.fillStyle = M.colors.base; g.fillRect(0, 0, TW, TH);
  for (let i = 0; i < 400; i++) { g.fillStyle = Math.random() < 0.5 ? M.colors.dark : M.colors.base; g.globalAlpha = 0.25; g.fillRect(Math.floor(Math.random() * TW), Math.floor(Math.random() * TH), 1, 1); }
  g.globalAlpha = 1;
  return c;
}

const skinCache = new Map();
function skinTexture(obj) {
  const key = obj.data.skin || 'plain:' + obj.data.mob;
  if (!skinCache.has(key)) {
    if (obj.data.skin) {
      const img = new Image(); const c = document.createElement('canvas');
      const t = canvasTexture(c);
      img.onload = () => { c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0); t.needsUpdate = true; };
      img.src = obj.data.skin;
      skinCache.set(key, t);
    } else skinCache.set(key, canvasTexture(plainSkin(obj.data.mob)));
  }
  return skinCache.get(key);
}

// make the mob: returns { root, J } (J = joint name → group)
export function buildMobRig(obj) {
  const M = MOBS[obj.data.mob] || MOBS.dog;
  const [TW, TH] = M.tex;
  const mat = new THREE.MeshStandardMaterial({ map: skinTexture(obj), roughness: 1, alphaTest: 0.5, side: THREE.DoubleSide });
  const root = new THREE.Group(); const J = { root };
  for (const [name, parent, [px, py, pz], boxes, rx] of M.parts) {
    const g = new THREE.Group(); g.name = name;
    const P = J[parent] || root;
    // pivot in world numbers (y up from the ground, front = +z); a child's pivot is relative to its parent's pivot
    const abs = new THREE.Vector3(px * PX, (24 - py) * PX, -pz * PX);
    const parentAbs = P.userData.abs || new THREE.Vector3();
    g.position.copy(abs).sub(parentAbs); g.userData.abs = abs;
    // the shape is turned (like the dog's body lying flat); that turn lives inside the part, so 0 = standing normally
    const holder = new THREE.Group(); if (rx) holder.rotation.x = rx; g.add(holder);
    for (const [x, y, z, w, h, d, u, v, grow = 0] of boxes) {
      const geo = new THREE.BoxGeometry((w + grow * 2) * PX, (h + grow * 2) * PX, (d + grow * 2) * PX);
      boxUV(geo, u, v, w, h, d, TW, TH);
      const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true;
      m.position.set((x + w / 2) * PX, -(y + h / 2) * PX, -(z + d / 2) * PX);
      holder.add(m);
    }
    P.add(g); J[name] = g;
  }
  for (const k in J) if (k !== 'root') J[k].userData.mesh = J[k].children[0].children[0];
  return { root, J };
}

// how the dog's legs follow the ready-made moves (made for two legs): front-left goes with back-right
export function quadPose(j) {
  const L = j.legL || [0, 0, 0], R = j.legR || [0, 0, 0];
  return { legFL: L, legBR: L, legFR: R, legBL: R, head: j.head, body: [0, 0, 0], tail: [20 + (j.armL ? j.armL[0] * 0.5 : 0), 0, (j.legL ? j.legL[0] : 0) * 0.6] };
}
