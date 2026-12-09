// Things characters hold: swords, tools, food… shown in a hand (or a dog's mouth) from a chosen frame.
// A flat item (sword, bread) is a 16×16 picture turned into little 3D pixels, like the blocky game does.
// A texture pack can give the real picture as "item.<name>". Big props (Ban Hammer, laser sword) are made of boxes.
import * as THREE from 'three';
import { packPicture } from './textures.js';

// ---- built-in pictures, drawn pixel by pixel (16×16) ----
function draw(fn) { const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d'); fn((x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); }); return c; }
const diag = (p, x0, y0, n, col, w = 1) => { for (let i = 0; i < n; i++) p(x0 + i, y0 - i, w, w, col); };
const BUILT_IN = {
  sword: (blade = '#5fe0d6', edge = '#2a9d95') => draw((p) => { diag(p, 5, 10, 10, edge, 2); diag(p, 6, 10, 9, blade); p(3, 10, 4, 1, '#5b3d1e'); p(5, 8, 1, 5, '#5b3d1e'); diag(p, 1, 14, 4, '#3d2812', 2); }),
  pickaxe: () => draw((p) => { diag(p, 2, 14, 11, '#6b4a24', 2); for (let i = 0; i < 9; i++) p(4 + i, 2 + Math.round(Math.abs(i - 4) * 0.6), 1, 2, '#5fe0d6'); }),
  bow: () => draw((p) => { for (let i = 0; i < 12; i++) { const t = i / 11; p(Math.round(2 + 11 * t), Math.round(13 - 11 * t + Math.sin(t * Math.PI) * -3), 2, 2, '#7a5328'); } diag(p, 3, 13, 11, '#dddddd'); }),
  arrow: () => draw((p) => { diag(p, 2, 13, 11, '#6b4a24'); p(11, 2, 3, 3, '#9a9a9a'); p(1, 12, 3, 3, '#eeeeee'); }),
  stick: () => draw((p) => diag(p, 3, 13, 10, '#6b4a24', 2)),
  bread: () => draw((p) => { p(2, 7, 12, 4, '#b8792f'); p(3, 6, 10, 1, '#d29a4a'); p(4, 8, 2, 1, '#e8bd78'); p(8, 8, 2, 1, '#e8bd78'); p(2, 11, 12, 1, '#8a5522'); }),
  cookie: () => draw((p) => { p(4, 3, 8, 10, '#c98a46'); p(3, 4, 10, 8, '#c98a46'); p(5, 5, 2, 2, '#4a2a14'); p(9, 7, 2, 2, '#4a2a14'); p(6, 10, 2, 1, '#4a2a14'); }),
  carrot: () => draw((p) => { diag(p, 3, 13, 8, '#f08a1c', 2); p(11, 2, 2, 3, '#3f9a2a'); p(12, 4, 3, 1, '#3f9a2a'); }),
  potato: () => draw((p) => { p(4, 5, 8, 7, '#c9a25a'); p(5, 4, 6, 9, '#c9a25a'); p(6, 6, 1, 1, '#8a6a32'); p(9, 9, 1, 1, '#8a6a32'); }),
  emerald: () => draw((p) => { p(6, 2, 4, 12, '#1fbf5a'); p(4, 4, 8, 8, '#1fbf5a'); p(6, 4, 2, 6, '#7af0a6'); }),
  apple: () => draw((p) => { p(4, 5, 8, 8, '#d6262a'); p(3, 6, 10, 6, '#d6262a'); p(7, 2, 1, 3, '#5b3d1e'); p(5, 6, 2, 2, '#ff8a8a'); }),
  diamond: () => draw((p) => { p(5, 4, 6, 8, '#5fe0d6'); p(4, 5, 8, 5, '#5fe0d6'); p(6, 5, 2, 3, '#c8fff8'); }),
  ironIngot: () => draw((p) => { p(3, 6, 10, 5, '#d8d8d8'); p(4, 7, 8, 1, '#ffffff'); }),
};
// real pack names for the same things (the movie's texture pack fills these in)
export const ITEM_LIST = [
  ['diamond_sword', '🗡️ Diamond sword', () => BUILT_IN.sword()], ['iron_sword', '🗡️ Iron sword', () => BUILT_IN.sword('#e8e8e8', '#9a9a9a')],
  ['wooden_sword', '🗡️ Wooden sword', () => BUILT_IN.sword('#a87b45', '#6b4a24')], ['diamond_pickaxe', '⛏️ Pickaxe', BUILT_IN.pickaxe],
  ['bow', '🏹 Bow', BUILT_IN.bow], ['arrow', '➶ Arrow', BUILT_IN.arrow], ['stick', '🥢 Stick', BUILT_IN.stick], ['bread', '🍞 Bread', BUILT_IN.bread],
  ['cookie', '🍪 Cookie', BUILT_IN.cookie], ['carrot', '🥕 Carrot', BUILT_IN.carrot], ['potato', '🥔 Potato', BUILT_IN.potato],
  ['emerald', '💚 Emerald', BUILT_IN.emerald], ['apple', '🍎 Apple', BUILT_IN.apple], ['diamond', '💎 Diamond', BUILT_IN.diamond], ['iron_ingot', '⬜ Iron ingot', BUILT_IN.ironIngot],
];
const FLAT = Object.fromEntries(ITEM_LIST.map(([id, , make]) => [id, make]));

// big props made of boxes: [x, y, z, w, h, d, color, glow]   (in blocks; the grip is at 0,0,0 and the thing points up, +y)
export const BOX_ITEMS = {
  banHammer: { label: '🔨 Ban Hammer', boxes: [[-0.06, -0.15, -0.06, 0.12, 1.25, 0.12, '#3a2414'], [-0.32, 0.95, -0.2, 0.64, 0.4, 0.4, '#d42a2a'],
    [-0.34, 1.0, -0.21, 0.02, 0.3, 0.42, '#f2c447'], [0.32, 1.0, -0.21, 0.02, 0.3, 0.42, '#f2c447'], [-0.08, -0.2, -0.08, 0.16, 0.12, 0.16, '#f2c447']] },
  laserSword: { label: '⚡ Laser sword', boxes: [[-0.05, -0.12, -0.05, 0.1, 0.28, 0.1, '#444b55'], [-0.07, 0.14, -0.07, 0.14, 0.04, 0.14, '#9aa3ad'], [-0.035, 0.18, -0.035, 0.07, 1.05, 0.07, '#4df3ff', 3]] },
  plug: { label: '🔌 Plug', boxes: [[-0.08, 0, -0.05, 0.16, 0.2, 0.1, '#222222'], [-0.05, 0.2, -0.01, 0.025, 0.1, 0.02, '#d8d8d8'], [0.025, 0.2, -0.01, 0.025, 0.1, 0.02, '#d8d8d8'], [-0.02, -0.5, -0.02, 0.04, 0.5, 0.04, '#222222']] },
  wrapper: { label: '🧾 Cookie wrapper', boxes: [[-0.12, 0, -0.01, 0.24, 0.18, 0.02, '#e8e2d0'], [-0.1, 0.05, -0.012, 0.2, 0.06, 0.024, '#c98a46']] },
};
export const ALL_ITEMS = [...ITEM_LIST.map(([id, label]) => [id, label]), ...Object.entries(BOX_ITEMS).map(([id, a]) => [id, a.label])];

// ---- making the 3D thing ----
const cache = new Map();
export function clearItemCache() { cache.clear(); }
function pixelMesh(canvas) {
  // every visible pixel becomes a small cube (1/16 block), all merged into one mesh with its colors
  const g = canvas.getContext('2d'), N = canvas.width, data = g.getImageData(0, 0, N, N).data;
  const pos = [], col = [], nor = [], idx = [];
  const solid = (x, y) => x >= 0 && y >= 0 && x < N && y < N && data[(y * N + x) * 4 + 3] > 100;
  const c = new THREE.Color();
  const face = (corners, n) => {
    const b = pos.length / 3;
    for (const p of corners) { pos.push(...p); nor.push(...n); col.push(c.r, c.g, c.b); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  const s = 1 / N, T = 1 / 16; // the item is one block tall; one block pixel thick
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (!solid(x, y)) continue;
    const i = (y * N + x) * 4; c.setRGB(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255, THREE.SRGBColorSpace);
    const z0 = x * s, z1 = z0 + s, y1 = 1 - y * s, y0 = y1 - s, x0 = -T / 2, x1 = T / 2; // the picture lies in the y-z plane, facing ±x
    face([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0]);
    face([[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]], [-1, 0, 0]);
    if (!solid(x, y - 1)) face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0]);
    if (!solid(x, y + 1)) face([[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]], [0, -1, 0]);
    if (!solid(x - 1, y)) face([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1]);
    if (!solid(x + 1, y)) face([[x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1]], [0, 0, 1]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
  m.castShadow = true;
  return m;
}
// the item, ready to hold: its handle (the picture's bottom-left corner area) is at 0,0,0
export function makeItem(name) {
  if (BOX_ITEMS[name]) {
    const g = new THREE.Group();
    for (const [x, y, z, w, h, d, color, glow] of BOX_ITEMS[name].boxes) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.6, emissive: glow ? color : 0x000000, emissiveIntensity: glow || 0 }));
      m.position.set(x + w / 2, y + h / 2, z + d / 2); m.castShadow = true; g.add(m);
    }
    g.userData.box = true;
    return g;
  }
  if (!cache.has(name)) {
    const pic = packPicture('item.' + name) || (FLAT[name] ? FLAT[name]() : null);
    cache.set(name, pic ? pixelMesh(pic) : null);
  }
  const m = cache.get(name); if (!m) return null;
  const g = new THREE.Group(), inner = m.clone();
  inner.position.set(0, -0.14, -0.14); // hold it near the handle end (bottom-left of the picture)
  g.add(inner);
  return g;
}
