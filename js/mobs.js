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
    label: 'Dog', body: 'quad', tex: [64, 32], colors: { base: '#d8d2c8', dark: '#b3aca1', nose: '#3a3330' },
    parts: [
      ['body', 'root', [0, 14, 2], [[-3, -2, -3, 6, 9, 6, 18, 14]], Math.PI / 2],
      ['mane', 'body', [-1, 14, -3], [[-3, -3, -3, 8, 6, 7, 21, 0]], Math.PI / 2],
      ['head', 'body', [-1, 13.5, -7], [[-2, -3, -2, 6, 6, 4, 0, 0], [-2, -5, 0, 2, 2, 1, 16, 14], [2, -5, 0, 2, 2, 1, 16, 14], [-0.5, -0.001, -5, 3, 3, 4, 0, 10]]],
      ['legBR', 'body', [-2.5, 16, 7], [[0, 0, -1, 2, 8, 2, 0, 18]]],
      ['legBL', 'body', [0.5, 16, 7], [[0, 0, -1, 2, 8, 2, 0, 18]]],
      ['legFR', 'body', [-2.5, 16, -4], [[0, 0, -1, 2, 8, 2, 0, 18]]],
      ['legFL', 'body', [0.5, 16, -4], [[0, 0, -1, 2, 8, 2, 0, 18]]],
      ['tail', 'body', [-1, 12, 8], [[0, 0, -1, 2, 8, 2, 9, 18]], 1.1],
    ],
  },
  golem: {
    label: 'Iron golem', body: 'humanoid', tex: [128, 128], colors: { base: '#d7d3cc', dark: '#a7a29a', nose: '#c9a07a' },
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
    label: 'Villager', body: 'humanoid', tex: [64, 64], colors: { base: '#bd8b72', dark: '#6b4a32', nose: '#a87a62' },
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

// ---------------------------------------------------------------------------------------------
// More creatures, written the easy way: y goes UP from the ground, the front is +z, its left is +x.
//   part: [name, parent, [pivot x, y, z] (from the ground, not from the parent), [boxes], holder turn [x, y, z] (radians, optional)]
//   box:  [centre x, y, z (from the pivot), width, height, depth, colour name, see-through 0–1 (optional)]
// The holder turn sets how a part sits when standing normally (a horse's neck leaning forward), so 0 still means "normal".
// body = which family of moves it uses: quad (4 legs), bird, fish, snake, spider (8 legs), insect (6 legs + wings).
const spiderLegs = () => {
  const out = [], fan = [-0.65, -0.22, 0.22, 0.65], zs = [3.5, 1.5, -0.5, -2.5];
  for (let i = 0; i < 4; i++) for (const [S, sx] of [['L', 1], ['R', -1]]) {
    const b = fan[i] * sx, up = 0.6, L = 8;
    const kx = sx * (3.5 + L * Math.cos(up) * Math.cos(fan[i])), kz = zs[i] - L * Math.cos(up) * Math.sin(fan[i]);
    out.push(['leg' + (i + 1) + S, 'body', [sx * 3.5, 6, zs[i]], [[sx * L / 2, 0, 0, L, 1.2, 1.2, 'base']], [0, b, sx * up]]);
    out.push(['knee' + (i + 1) + S, 'leg' + (i + 1) + S, [kx, 6 + L * Math.sin(up), kz], [[0, -5.2, 0, 1, 10.6, 1, 'dark']], [0, 0, -sx * 0.18]]);
  }
  return out;
};
const insectLegs = () => {
  const out = [];
  [[1.6, 0.35], [0, 0], [-1.6, -0.35]].forEach(([z, fan], i) => {
    for (const [S, sx] of [['L', 1], ['R', -1]]) {
      out.push(['leg' + (i + 1) + S, 'body', [sx * 2.4, 6.5, z], [[sx * 2, 0, 0, 4, 0.7, 0.7, 'dark']], [0, -fan * sx, sx * 0.35]]);
      out.push(['knee' + (i + 1) + S, 'leg' + (i + 1) + S, [sx * 6.1, 7.9, z + 1.4 * Math.sin(fan)], [[0, -2.8, 0, 0.6, 5.6, 0.6, 'dark']], [0, 0, -sx * 0.25]]);
    }
  });
  return out;
};
const snakeBody = (n = 8) => {
  const out = [['body', 'root', [0, 1.3, 18], [[0, 0, -3, 3.4, 2.6, 6, 'base'], [0, 1.31, -3, 1.6, 0.05, 6, 'dark']]],
    ['head', 'body', [0, 1.3, 18], [[0, 0.3, 2.6, 4.2, 2.8, 5.2, 'base'], [-1.3, 1.2, 4.6, 0.8, 0.8, 0.8, 'eye'], [1.3, 1.2, 4.6, 0.8, 0.8, 0.8, 'eye'], [0, -0.6, 5.6, 0.5, 0.2, 2, 'tongue']]]];
  for (let i = 2; i <= n; i++) {
    const w = 3.4 - Math.max(0, i - n + 3) * 0.7, z = 18 - (i - 1) * 6;
    out.push(['seg' + i, i === 2 ? 'body' : 'seg' + (i - 1), [0, 1.3, z], [[0, -(3.4 - w) / 3, -3, w, 2.6 - (3.4 - w) / 1.5, 6, i % 2 ? 'base' : 'dark']]]);
  }
  return out;
};
export const CREATURES = {
  cat: {
    label: 'Cat', body: 'quad', colors: { base: '#e0954a', dark: '#b86a2c', light: '#f6e3c8', eye: '#2f7d32', nose: '#d77a8a' },
    shape: [
      ['body', 'root', [0, 10, 0], [[0, 1, 0, 6, 6, 15, 'base'], [0, -1.6, 0.5, 5.6, 0.8, 12, 'light'], [0, 4.05, -1, 4, 0.2, 10, 'dark']]],
      ['head', 'body', [0, 12, 7], [[0, 2, 2.8, 6, 5, 5, 'base'], [0, 0.8, 5.6, 3, 2, 1, 'light'], [0, 1.6, 6.15, 1, 0.8, 0.3, 'nose'],
        [-1.6, 3, 5.35, 1, 1.2, 0.3, 'eye'], [1.6, 3, 5.35, 1, 1.2, 0.3, 'eye'], [-2, 5.2, 1.8, 1.6, 1.6, 1, 'base'], [2, 5.2, 1.8, 1.6, 1.6, 1, 'base']]],
      ['legFL', 'body', [2, 8, 5.5], [[0, -4, 0, 2, 8, 2, 'base'], [0, -7.6, 0.3, 2.2, 0.8, 2.6, 'light']]],
      ['legFR', 'body', [-2, 8, 5.5], [[0, -4, 0, 2, 8, 2, 'base'], [0, -7.6, 0.3, 2.2, 0.8, 2.6, 'light']]],
      ['legBL', 'body', [2, 8, -5.5], [[0, -4, 0, 2, 8, 2, 'base'], [0, -7.6, 0.3, 2.2, 0.8, 2.6, 'light']]],
      ['legBR', 'body', [-2, 8, -5.5], [[0, -4, 0, 2, 8, 2, 'base'], [0, -7.6, 0.3, 2.2, 0.8, 2.6, 'light']]],
      ['tail', 'body', [0, 13, -7.5], [[0, 0, -3.5, 1.6, 1.6, 7, 'base']], [0.55, 0, 0]],
      ['tail2', 'tail', [0, 13 + 7 * Math.sin(0.55), -7.5 - 7 * Math.cos(0.55)], [[0, 0, -3, 1.6, 1.6, 6, 'dark']], [0.9, 0, 0]],
    ],
  },
  horse: {
    label: 'Horse', body: 'quad', colors: { base: '#8b5a2b', dark: '#3b2414', hoof: '#2a2522', eye: '#151010', light: '#a8733f' },
    shape: [
      ['body', 'root', [0, 18, 0], [[0, 2, 0, 10, 10, 22, 'base'], [0, 7.05, -2, 9, 0.1, 16, 'light']]],
      ['neck', 'body', [0, 21, 8.5], [[0, 6, 0.5, 5, 13, 7, 'base'], [0, 6.5, -3.2, 1.6, 13, 1.6, 'dark']], [0.55, 0, 0]],
      ['head', 'neck', [0, 21 + 12 * Math.cos(0.55), 8.5 + 12 * Math.sin(0.55)], [[0, 0.5, 4, 5.4, 5.4, 11, 'base'], [0, -0.2, 9.6, 5.6, 4.4, 1, 'dark'],
        [-2.75, 2, 2.5, 0.3, 1.2, 1.2, 'eye'], [2.75, 2, 2.5, 0.3, 1.2, 1.2, 'eye'], [-1.6, 4.2, -0.6, 1.4, 2.6, 1, 'base'], [1.6, 4.2, -0.6, 1.4, 2.6, 1, 'base']], [-0.55, 0, 0]],
      ...[['FL', 3, 8], ['FR', -3, 8], ['BL', 3, -8], ['BR', -3, -8]].flatMap(([k, x, z]) => [
        ['leg' + k, 'body', [x, 15, z], [[0, -4, 0, 3.2, 9, 3.6, 'base']]],
        ['shin' + k, 'leg' + k, [x, 7.5, z], [[0, -3.4, 0, 2.6, 7, 2.6, 'base'], [0, -6.8, 0.1, 3.2, 1.6, 3.2, 'hoof']]],
      ]),
      ['tail', 'body', [0, 22.5, -11], [[0, -5.5, -1, 3, 12, 3, 'dark']], [0.45, 0, 0]],
    ],
  },
  bird: {
    label: 'Bird', body: 'bird', colors: { base: '#3b78d8', dark: '#244f96', light: '#f2f2f2', beak: '#f0a020', leg: '#d89a3a', eye: '#111111' },
    shape: [
      ['body', 'root', [0, 6, 0], [[0, 2, 0, 5, 5, 8, 'base'], [0, 0.6, 0.8, 4.4, 2.4, 6, 'light']]],
      ['head', 'body', [0, 9, 3], [[0, 2, 1, 4, 4, 4, 'base'], [0, 1.5, 3.8, 1.4, 1.2, 2.4, 'beak'], [-2.05, 2.6, 2, 0.2, 0.9, 0.9, 'eye'], [2.05, 2.6, 2, 0.2, 0.9, 0.9, 'eye']]],
      ['wingL', 'body', [2.6, 9.4, 1.2], [[0.5, -1.6, -2.2, 1, 4, 7, 'dark']]],
      ['wingR', 'body', [-2.6, 9.4, 1.2], [[-0.5, -1.6, -2.2, 1, 4, 7, 'dark']]],
      ['tail', 'body', [0, 8, -4], [[0, 0, -2.6, 3.4, 1, 5.2, 'dark']], [0.3, 0, 0]],
      ['legL', 'body', [1.2, 5.5, 0.4], [[0, -2.5, 0, 0.8, 5, 0.8, 'leg'], [0, -4.7, 0.8, 1.6, 0.6, 2.4, 'leg']]],
      ['legR', 'body', [-1.2, 5.5, 0.4], [[0, -2.5, 0, 0.8, 5, 0.8, 'leg'], [0, -4.7, 0.8, 1.6, 0.6, 2.4, 'leg']]],
    ],
  },
  chicken: {
    label: 'Chicken', body: 'bird', colors: { base: '#f4f1ea', dark: '#dcd6c8', beak: '#f2b632', comb: '#d43a2f', leg: '#e8a83a', eye: '#111111' },
    shape: [
      ['body', 'root', [0, 6, 0], [[0, 2.5, 0, 6, 6, 8, 'base']]],
      ['neck', 'body', [0, 10, 3], [[0, 2, 0.6, 4, 4, 3, 'base']]],
      ['head', 'neck', [0, 13, 3.5], [[0, 1.6, 0.4, 4, 4, 3.4, 'base'], [0, 1.4, 2.8, 2.4, 1.4, 1.8, 'beak'], [0, -0.3, 2.4, 1.4, 1.8, 1, 'comb'], [0, 4, 0.4, 1, 1.4, 2.6, 'comb'],
        [-2.05, 2.4, 1.2, 0.2, 0.9, 0.9, 'eye'], [2.05, 2.4, 1.2, 0.2, 0.9, 0.9, 'eye']]],
      ['wingL', 'body', [3, 10, 1.6], [[0.5, -2, -2.4, 1, 4.4, 6.4, 'dark']]],
      ['wingR', 'body', [-3, 10, 1.6], [[-0.5, -2, -2.4, 1, 4.4, 6.4, 'dark']]],
      ['tail', 'body', [0, 9.5, -4], [[0, 1.4, -1.2, 4, 4, 2.4, 'base']], [-0.3, 0, 0]],
      ['legL', 'body', [1.4, 5.5, 0.4], [[0, -2.5, 0, 0.9, 5, 0.9, 'leg'], [0, -4.7, 0.9, 2, 0.6, 2.6, 'leg']]],
      ['legR', 'body', [-1.4, 5.5, 0.4], [[0, -2.5, 0, 0.9, 5, 0.9, 'leg'], [0, -4.7, 0.9, 2, 0.6, 2.6, 'leg']]],
    ],
  },
  fish: {
    label: 'Fish', body: 'fish', colors: { base: '#f08a24', dark: '#c55f10', light: '#fff1e0', eye: '#111111' },
    shape: [
      ['body', 'root', [0, 8, 0], [[0, 0, 0, 3.2, 6.4, 8, 'base'], [0, 0, 1.2, 3.25, 6.45, 1.2, 'light'], [0, 3.9, -1, 0.6, 2.2, 4.6, 'dark']]],
      ['head', 'body', [0, 8, 4], [[0, -0.2, 2, 3, 5.6, 4, 'base'], [-1.55, 1, 2.4, 0.2, 1.2, 1.2, 'eye'], [1.55, 1, 2.4, 0.2, 1.2, 1.2, 'eye']]],
      ['finL', 'body', [1.6, 6.6, 2], [[1.4, 0, -1, 2.8, 0.4, 2, 'dark']], [0, 0, -0.4]],
      ['finR', 'body', [-1.6, 6.6, 2], [[-1.4, 0, -1, 2.8, 0.4, 2, 'dark']], [0, 0, 0.4]],
      ['tail', 'body', [0, 8, -4], [[0, 0, -2.4, 2.4, 4.6, 4.8, 'base'], [0, 0, -2.4, 2.45, 1, 4.8, 'light']]],
      ['tail2', 'tail', [0, 8, -8.8], [[0, 0, -2, 0.6, 7.4, 4, 'dark']]],
    ],
  },
  snake: { label: 'Snake', body: 'snake', colors: { base: '#4f9a3a', dark: '#356b26', eye: '#f2d22c', tongue: '#d8323c' }, shape: snakeBody(8) },
  spider: {
    label: 'Spider', body: 'spider', colors: { base: '#3a322c', dark: '#2a2420', eye: '#e0262a' },
    shape: [
      ['body', 'root', [0, 6, 1], [[0, 0, 1, 7, 5, 6, 'base'], [-1.5, 1, 4.05, 1.2, 1.2, 0.3, 'eye'], [1.5, 1, 4.05, 1.2, 1.2, 0.3, 'eye'],
        [-0.6, 1.9, 4.05, 0.6, 0.6, 0.3, 'eye'], [0.6, 1.9, 4.05, 0.6, 0.6, 0.3, 'eye']]],
      ['abdomen', 'body', [0, 7, -2], [[0, 1, -4.5, 9, 7, 9, 'dark'], [0, 4.55, -4.5, 3, 0.1, 5, 'base']]],
      ...spiderLegs(),
    ],
  },
  bee: {
    label: 'Bee', body: 'insect', colors: { base: '#f2c230', dark: '#2a2420', wing: '#e8f4ff', eye: '#111111' },
    shape: [
      ['body', 'root', [0, 8, 0], [[0, 0, 0, 5, 5, 4.6, 'base']]],
      ['head', 'body', [0, 8.4, 2.3], [[0, 0, 1.5, 4, 4, 3, 'dark'], [-1.2, 2.6, 2.4, 0.4, 2.4, 0.4, 'dark'], [1.2, 2.6, 2.4, 0.4, 2.4, 0.4, 'dark'],
        [-2.05, 0.4, 1.8, 0.2, 1.4, 1.4, 'eye'], [2.05, 0.4, 1.8, 0.2, 1.4, 1.4, 'eye']]],
      ['abdomen', 'body', [0, 8, -2.3], [[0, -0.3, -3.5, 5.4, 5.2, 7, 'base'], [0, -0.3, -2.2, 5.5, 5.3, 1.2, 'dark'], [0, -0.3, -4.6, 5.5, 5.3, 1.2, 'dark'], [0, -0.3, -7.3, 1, 1, 0.8, 'dark']]],
      ['wingL', 'body', [1, 10.5, 0], [[3, 0, -1, 6, 0.3, 4, 'wing', 0.55]], [0, 0, 0.25]],
      ['wingR', 'body', [-1, 10.5, 0], [[-3, 0, -1, 6, 0.3, 4, 'wing', 0.55]], [0, 0, -0.25]],
      ...insectLegs(),
    ],
  },
};
Object.assign(MOBS, CREATURES);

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
  if (M.shape) return buildShapeRig(M);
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

// the creatures written the easy way (see CREATURES): plain coloured boxes
const colourMats = new Map();
function colourMat(c, see) {
  const k = c + '|' + (see || 1);
  if (!colourMats.has(k)) colourMats.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, transparent: !!see, opacity: see || 1, depthWrite: !see }));
  return colourMats.get(k);
}
function buildShapeRig(M) {
  const root = new THREE.Group(); const J = { root };
  for (const [name, parent, [px, py, pz], boxes, turn] of M.shape) {
    const g = new THREE.Group(); g.name = name;
    const P = J[parent] || root;
    const abs = new THREE.Vector3(px * PX, py * PX, pz * PX);
    g.position.copy(abs).sub(P.userData.abs || new THREE.Vector3()); g.userData.abs = abs;
    const holder = new THREE.Group(); if (turn) holder.rotation.set(turn[0], turn[1], turn[2]); g.add(holder);
    for (const [x, y, z, w, h, d, col, see] of boxes) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w * PX, h * PX, d * PX), colourMat(M.colors[col] || col, see));
      m.position.set(x * PX, y * PX, z * PX); m.castShadow = !see; m.receiveShadow = true;
      holder.add(m);
    }
    P.add(g); J[name] = g;
  }
  for (const k in J) if (k !== 'root') J[k].userData.mesh = J[k].children[0].children[0];
  return { root, J };
}
