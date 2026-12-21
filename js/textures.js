// Pixel textures made in code (blocks, grass), so no picture files are needed.
import * as THREE from 'three';
import { MC_BLOCKS } from './mcblocks.js';

export function rng(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

export function shade(hex, amt) {
  const c = new THREE.Color(hex); c.offsetHSL(0, 0, amt); return '#' + c.getHexString();
}

export function canvasTexture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  // sharp pixels up close; smaller copies (mipmaps) far away so distant blocks don't sparkle in videos
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; // big stretched blocks repeat the picture
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function pixelTex(draw, size = 16) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  return canvasTexture(c);
}

function noisy(base, spread, seed) {
  return (g, s) => {
    const r = rng(seed);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { g.fillStyle = shade(base, (r() - 0.5) * spread); g.fillRect(x, y, 1, 1); }
  };
}

const DRAW = {
  grassTop: noisy('#5fa83a', 0.12, 3),
  dirt: noisy('#7a5530', 0.12, 5),
  grassSide: (g, s) => {
    noisy('#7a5530', 0.12, 5)(g, s); const r = rng(9);
    for (let x = 0; x < s; x++) { const h = 3 + Math.floor(r() * 2); for (let y = 0; y < h; y++) { g.fillStyle = shade('#5fa83a', (r() - 0.5) * 0.12); g.fillRect(x, y, 1, 1); } }
  },
  stone: noisy('#8a8a8a', 0.15, 7),
  planks: (g, s) => {
    noisy('#b08850', 0.08, 11)(g, s); g.fillStyle = '#7a5a30';
    for (let y = 3; y < s; y += 4) g.fillRect(0, y, s, 1);
    g.fillRect(5, 0, 1, 3); g.fillRect(12, 4, 1, 3); g.fillRect(3, 8, 1, 3); g.fillRect(10, 12, 1, 3);
  },
  logSide: (g, s) => { noisy('#6b4f2a', 0.1, 13)(g, s); g.fillStyle = '#4e3a1e'; for (let x = 1; x < s; x += 4) g.fillRect(x, 0, 1, s); },
  logTop: (g, s) => { noisy('#b8945a', 0.06, 15)(g, s); g.strokeStyle = '#8a6a3a'; g.strokeRect(3.5, 3.5, 9, 9); g.strokeRect(6.5, 6.5, 3, 3); },
  sand: noisy('#e3d39a', 0.08, 17),
  brick: (g, s) => {
    g.fillStyle = '#c9c0b0'; g.fillRect(0, 0, s, s); const r = rng(19);
    for (let row = 0; row < 4; row++) for (let col = -1; col < 3; col++) {
      const x = col * 8 + (row % 2) * 4; g.fillStyle = shade('#9c4a3a', (r() - 0.5) * 0.1); g.fillRect(x + 1, row * 4 + 1, 7, 3);
    }
  },
  leaves: (g, s) => {
    const r = rng(23);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { g.fillStyle = r() < 0.15 ? '#1f4d14' : shade('#3c7a26', (r() - 0.5) * 0.2); g.fillRect(x, y, 1, 1); }
  },
  cobble: (g, s) => {
    g.fillStyle = '#5c5c5c'; g.fillRect(0, 0, s, s); const r = rng(29);
    for (const [x, y, w, h] of [[0, 0, 6, 4], [7, 0, 9, 5], [0, 5, 5, 6], [6, 6, 6, 5], [13, 6, 3, 6], [0, 12, 8, 4], [9, 12, 7, 4]]) {
      const c = shade('#8c8c8c', (r() - 0.5) * 0.2); g.fillStyle = c; g.fillRect(x, y, w - 1, h - 1);
      g.fillStyle = shade(c, 0.08); g.fillRect(x, y, w - 1, 1);
    }
  },
  glass: (g, s) => {
    g.clearRect(0, 0, s, s); g.fillStyle = 'rgba(200,235,255,0.25)'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#e8f6ff'; g.fillRect(0, 0, s, 1); g.fillRect(0, s - 1, s, 1); g.fillRect(0, 0, 1, s); g.fillRect(s - 1, 0, 1, s);
    g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillRect(3, 3, 1, 3); g.fillRect(4, 2, 2, 1); g.fillRect(10, 9, 1, 2);
  },
  water: (g, s) => { noisy('#2f6fd6', 0.06, 31)(g, s); g.fillStyle = 'rgba(255,255,255,0.35)'; for (let y = 2; y < s; y += 5) g.fillRect((y * 3) % s, y, 5, 1); },
  lava: (g, s) => {
    const r = rng(37);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const v = Math.sin(x * 0.8 + y * 0.5) + Math.sin(y * 0.9 - x * 0.3) + r() * 0.6; g.fillStyle = v > 1.2 ? '#ffe36b' : v > 0.2 ? '#ff9a1f' : '#d9430f'; g.fillRect(x, y, 1, 1); }
  },
  gold: (g, s) => { noisy('#f2c230', 0.08, 41)(g, s); g.fillStyle = '#fff3a6'; g.fillRect(1, 1, s - 2, 1); g.fillRect(1, 1, 1, s - 2); g.fillStyle = '#b8860b'; g.fillRect(1, s - 2, s - 2, 1); g.fillRect(s - 2, 1, 1, s - 2); },
  iron: (g, s) => { noisy('#d8d8d8', 0.06, 43)(g, s); g.fillStyle = '#ffffff'; g.fillRect(1, 1, s - 2, 1); g.fillRect(1, 1, 1, s - 2); g.fillStyle = '#9a9a9a'; g.fillRect(1, s - 2, s - 2, 1); g.fillRect(s - 2, 1, 1, s - 2); },
  diamond: (g, s) => { noisy('#5fe0d6', 0.1, 47)(g, s); g.fillStyle = '#d9fffb'; g.fillRect(1, 1, s - 2, 1); g.fillRect(1, 1, 1, s - 2); g.fillStyle = '#2a9d95'; g.fillRect(1, s - 2, s - 2, 1); g.fillRect(s - 2, 1, 1, s - 2); },
  obsidian: (g, s) => { noisy('#1d1530', 0.08, 53)(g, s); const r = rng(59); g.fillStyle = '#5b3c8f'; for (let i = 0; i < 10; i++) g.fillRect(Math.floor(r() * s), Math.floor(r() * s), 2, 1); },
  snow: noisy('#f4f8ff', 0.04, 61),
  ice: (g, s) => { noisy('#9cc8ff', 0.06, 67)(g, s); g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(2, 3, 6, 1); g.fillRect(8, 9, 5, 1); g.fillRect(4, 12, 3, 1); },
  woolWhite: noisy('#eeeeee', 0.06, 71), woolRed: noisy('#c33a33', 0.08, 73), woolBlue: noisy('#3a4fc3', 0.08, 79),
  woolGreen: noisy('#4f9a2c', 0.08, 83), woolYellow: noisy('#f2d23a', 0.08, 89), woolPink: noisy('#f29ac0', 0.08, 97), woolBlack: noisy('#222226', 0.08, 101),
  bookshelf: (g, s) => {
    DRAW.planks(g, s); const r = rng(103); const cols = ['#a33', '#36a', '#3a5', '#c93', '#639'];
    for (const y of [2, 9]) for (let x = 1; x < s - 1; x += 2) { g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fillRect(x, y, 1, 5); }
  },
  studs: (g, s) => {
    g.fillStyle = '#cfcfcf'; g.fillRect(0, 0, s, s);
    for (const [x, y] of [[2, 2], [10, 2], [2, 10], [10, 10]]) { g.fillStyle = '#e9e9e9'; g.fillRect(x, y, 4, 4); g.fillStyle = '#a9a9a9'; g.fillRect(x, y + 4, 4, 1); g.fillRect(x + 4, y, 1, 5); }
  },
  smooth: (g, s) => { g.fillStyle = '#d6d6d6'; g.fillRect(0, 0, s, s); g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, s, 1); },
  concrete: noisy('#9d9d9d', 0.03, 107),
  metal: (g, s) => { for (let y = 0; y < s; y++) { g.fillStyle = shade('#9aa4ad', Math.sin(y * 0.7) * 0.04); g.fillRect(0, y, s, 1); } g.fillStyle = '#6e7780'; for (const [x, y] of [[1, 1], [s - 2, 1], [1, s - 2], [s - 2, s - 2]]) g.fillRect(x, y, 1, 1); },
  neon: (g, s) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); },
  neonRed: (g, s) => { g.fillStyle = '#ff2a3a'; g.fillRect(0, 0, s, s); g.fillStyle = '#ff7a85'; g.fillRect(1, 1, s - 2, 1); },
  lantern: (g, s) => {
    g.fillStyle = '#3a2a1a'; g.fillRect(0, 0, s, s); const r = rng(109);
    for (let y = 3; y < s - 3; y++) for (let x = 3; x < s - 3; x++) { g.fillStyle = shade('#ffcf5a', (r() - 0.5) * 0.15); g.fillRect(x, y, 1, 1); }
    g.fillStyle = '#3a2a1a'; g.fillRect(7, 3, 2, s - 6); g.fillRect(3, 7, s - 6, 2);
  },
  path: (g, s) => { noisy('#9a7b4f', 0.1, 113)(g, s); const r = rng(127); g.fillStyle = '#7d6240'; for (let i = 0; i < 12; i++) g.fillRect(Math.floor(r() * s), Math.floor(r() * s), 1, 1); },
  farmland: (g, s) => { noisy('#5a3c20', 0.1, 131)(g, s); g.fillStyle = '#3e2914'; for (let y = 1; y < s; y += 4) g.fillRect(0, y, s, 1); },
  crops: (g, s) => {
    g.clearRect(0, 0, s, s); const r = rng(137);
    for (let x = 1; x < s; x += 3) { const h = 6 + Math.floor(r() * 7); for (let y = s - h; y < s; y++) { g.fillStyle = y < s - h + 3 ? '#d9b84a' : shade('#5aa83a', (r() - 0.5) * 0.2); g.fillRect(x, y, 1, 1); } }
  },
};
// furniture and village blocks (drawn in code; a texture pack can replace any of them)
const frame = (g, s, c) => { g.fillStyle = c; g.fillRect(0, 0, s, 1); g.fillRect(0, s - 1, s, 1); g.fillRect(0, 0, 1, s); g.fillRect(s - 1, 0, 1, s); };
Object.assign(DRAW, {
  gravel: (g, s) => { noisy('#8d8580', 0.18, 139)(g, s); },
  stoneBricks: (g, s) => { noisy('#8a8a8a', 0.08, 149)(g, s); g.fillStyle = '#5e5e5e'; g.fillRect(0, 7, s, 1); g.fillRect(0, 15, s, 1); g.fillRect(7, 0, 1, 7); g.fillRect(3, 8, 1, 7); g.fillRect(11, 8, 1, 7); },
  terracotta: noisy('#9a5c42', 0.06, 151),
  hay: (g, s) => { noisy('#c9a72a', 0.1, 157)(g, s); g.fillStyle = '#8a5a1a'; g.fillRect(0, 2, s, 1); g.fillRect(0, s - 3, s, 1); },
  hayTop: (g, s) => { noisy('#c9a72a', 0.12, 163)(g, s); g.strokeStyle = '#a8861e'; g.strokeRect(3.5, 3.5, 9, 9); },
  craftingTop: (g, s) => { DRAW.planks(g, s); frame(g, s, '#5a3a1a'); g.fillStyle = '#5a3a1a'; g.fillRect(5, 1, 1, s - 2); g.fillRect(10, 1, 1, s - 2); g.fillRect(1, 5, s - 2, 1); g.fillRect(1, 10, s - 2, 1); },
  craftingSide: (g, s) => { DRAW.planks(g, s); g.fillStyle = '#7a5530'; g.fillRect(0, 0, s, 3); g.fillStyle = '#9a9a9a'; g.fillRect(3, 6, 2, 6); g.fillStyle = '#6b4f2a'; g.fillRect(9, 6, 2, 8); g.fillStyle = '#9a9a9a'; g.fillRect(8, 5, 4, 2); },
  furnaceFront: (g, s) => { DRAW.cobble(g, s); g.fillStyle = '#2a2a2a'; g.fillRect(4, 9, 8, 5); g.fillStyle = '#555'; g.fillRect(4, 4, 8, 2); },
  furnaceSide: (g, s) => DRAW.cobble(g, s),
  chest: (g, s) => { noisy('#a26c2c', 0.08, 167)(g, s); frame(g, s, '#5c3a14'); g.fillStyle = '#5c3a14'; g.fillRect(0, 5, s, 1); g.fillStyle = '#cfcfcf'; g.fillRect(7, 4, 2, 4); },
  barrel: (g, s) => { DRAW.planks(g, s); g.fillStyle = '#4a4a4a'; g.fillRect(0, 2, s, 1); g.fillRect(0, s - 3, s, 1); },
  barrelTop: (g, s) => { DRAW.planks(g, s); frame(g, s, '#4a4a4a'); g.fillStyle = '#3a2a1a'; g.fillRect(6, 6, 4, 4); },
  doorTop: (g, s) => { g.fillStyle = '#9a6e3a'; g.fillRect(0, 0, s, s); frame(g, s, '#6b4a24'); g.clearRect(3, 3, 4, 5); g.clearRect(9, 3, 4, 5); },
  doorBottom: (g, s) => { g.fillStyle = '#9a6e3a'; g.fillRect(0, 0, s, s); frame(g, s, '#6b4a24'); g.fillStyle = '#6b4a24'; g.fillRect(2, 7, 12, 1); g.fillStyle = '#333'; g.fillRect(12, 2, 2, 1); },
  bedTop: (g, s) => { g.fillStyle = '#b02e26'; g.fillRect(0, 0, s, s); g.fillStyle = '#eeeeee'; g.fillRect(0, 0, s, 5); },
  bedSide: (g, s) => { g.fillStyle = '#9a6e3a'; g.fillRect(0, 0, s, s); g.fillStyle = '#b02e26'; g.fillRect(0, 0, s, 6); },
  tntSide: (g, s) => { g.fillStyle = '#d63b2a'; g.fillRect(0, 0, s, s); g.fillStyle = '#eeeeee'; g.fillRect(0, 5, s, 6); g.fillStyle = '#222'; g.font = 'bold 6px monospace'; g.fillText('TNT', 3, 10); },
  tntTop: (g, s) => { g.fillStyle = '#d63b2a'; g.fillRect(0, 0, s, s); g.fillStyle = '#555'; g.fillRect(6, 6, 4, 4); },
  torch: (g, s) => { g.clearRect(0, 0, s, s); g.fillStyle = '#6b4f2a'; g.fillRect(7, 6, 2, 10); g.fillStyle = '#ffd34a'; g.fillRect(7, 4, 2, 2); g.fillStyle = '#fff1a0'; g.fillRect(7, 5, 2, 1); },
  glowstone: (g, s) => { noisy('#e8c46a', 0.2, 173)(g, s); },
  tallGrass: (g, s) => { g.clearRect(0, 0, s, s); const r = rng(179); for (let x = 1; x < s; x += 2) { const h = 6 + Math.floor(r() * 9); for (let y = s - h; y < s; y++) { g.fillStyle = shade('#5aa83a', (r() - 0.5) * 0.25); g.fillRect(x, y, 1, 1); } } },
  poppy: (g, s) => { g.clearRect(0, 0, s, s); g.fillStyle = '#3f8a2a'; g.fillRect(7, 8, 1, 8); g.fillRect(5, 12, 2, 1); g.fillStyle = '#d42a1f'; g.fillRect(5, 4, 5, 4); g.fillStyle = '#222'; g.fillRect(7, 5, 1, 2); },
  dandelion: (g, s) => { g.clearRect(0, 0, s, s); g.fillStyle = '#3f8a2a'; g.fillRect(7, 9, 1, 7); g.fillStyle = '#f2d23a'; g.fillRect(6, 6, 3, 3); },
  cornflower: (g, s) => { g.clearRect(0, 0, s, s); g.fillStyle = '#3f8a2a'; g.fillRect(7, 9, 1, 7); g.fillStyle = '#4a6ad6'; g.fillRect(5, 5, 5, 4); },
  bell: (g, s) => { noisy('#e8b83a', 0.1, 181)(g, s); frame(g, s, '#a87a1a'); },
});
// colorful plastic with studs, like classic building-game bricks
function plastic(base) {
  return (g, s) => {
    g.fillStyle = base; g.fillRect(0, 0, s, s);
    for (const [x, y] of [[2, 2], [10, 2], [2, 10], [10, 10]]) {
      g.fillStyle = shade(base, 0.08); g.fillRect(x, y, 4, 4);
      g.fillStyle = shade(base, -0.12); g.fillRect(x, y + 4, 4, 1); g.fillRect(x + 4, y, 1, 5);
    }
  };
}
Object.assign(DRAW, {
  plasticRed: plastic('#d93b3b'), plasticBlue: plastic('#2f6fe0'), plasticGreen: plastic('#3fae4a'), plasticYellow: plastic('#f5cd2f'),
  plasticWhite: plastic('#eeeeee'), plasticBlack: plastic('#2b2b30'), plasticBrown: plastic('#8a5a35'), plasticPink: plastic('#f07ab8'),
  plasticOrange: plastic('#f08c2f'), plasticPurple: plastic('#8a4fd6'),
});
// these blocks give off their own light
export const SELF_LIT = new Set(['lava', 'neon', 'neonRed', 'lantern', 'torch', 'glowstone']);

// ---- Roblox-style materials: smooth (not pixel) pictures drawn in code, in the spirit of the game's
// part materials (wood, brick, concrete, diamond plate…). Our own drawings, not the game's files. ----
const RB_DRAW = {};
function speckle(g, s, base, n, spread, seed, size = 1) { const r = rng(seed); g.fillStyle = base; g.fillRect(0, 0, s, s); for (let i = 0; i < n; i++) { g.fillStyle = shade(base, (r() - 0.5) * spread); g.globalAlpha = 0.5 + r() * 0.5; g.fillRect(r() * s, r() * s, size + r() * size, size + r() * size); } g.globalAlpha = 1; }
Object.assign(RB_DRAW, {
  rbWood: (g, s) => { g.fillStyle = '#a0703f'; g.fillRect(0, 0, s, s); const r = rng(201); for (let i = 0; i < 26; i++) { const x = r() * s; g.strokeStyle = shade('#a0703f', -0.05 - r() * 0.08); g.lineWidth = 1 + r() * 2; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + (r() - 0.5) * 12, s / 3, x + (r() - 0.5) * 12, s * 2 / 3, x + (r() - 0.5) * 6, s); g.stroke(); } },
  rbPlanks: (g, s) => { RB_DRAW.rbWood(g, s); g.fillStyle = 'rgba(60,35,15,0.55)'; for (let y = 0; y < s; y += s / 4) g.fillRect(0, y, s, 2); const r = rng(203); for (let y = 0; y < s; y += s / 4) g.fillRect(Math.floor(r() * s), y, 2, s / 4); },
  rbBrick: (g, s) => { g.fillStyle = '#c9c3b8'; g.fillRect(0, 0, s, s); const r = rng(205), h = s / 8, w = s / 4; for (let row = 0; row < 8; row++) for (let c = -1; c < 5; c++) { const x = c * w + (row % 2) * w / 2; g.fillStyle = shade('#a8473a', (r() - 0.5) * 0.08); g.fillRect(x + 2, row * h + 2, w - 3, h - 3); } },
  rbConcrete: (g, s) => speckle(g, s, '#a3a3a0', 900, 0.12, 207),
  rbCobble: (g, s) => { g.fillStyle = '#6b6b66'; g.fillRect(0, 0, s, s); const r = rng(209); for (let i = 0; i < 28; i++) { const x = r() * s, y = r() * s, rr = 8 + r() * 10; g.fillStyle = shade('#8f8f88', (r() - 0.5) * 0.15); g.beginPath(); g.ellipse(x, y, rr, rr * (0.7 + r() * 0.3), r() * 3, 0, 7); g.fill(); } },
  rbGrass: (g, s) => { g.fillStyle = '#4f9a3a'; g.fillRect(0, 0, s, s); const r = rng(211); for (let i = 0; i < 500; i++) { g.strokeStyle = shade('#4f9a3a', (r() - 0.4) * 0.16); g.lineWidth = 1; const x = r() * s, y = r() * s; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y - 3 - r() * 4); g.stroke(); } },
  rbSand: (g, s) => speckle(g, s, '#e0cf9a', 1400, 0.14, 213),
  rbSlate: (g, s) => { g.fillStyle = '#5d6168'; g.fillRect(0, 0, s, s); const r = rng(215); for (let i = 0; i < 40; i++) { g.fillStyle = shade('#5d6168', (r() - 0.5) * 0.1); const y = r() * s; g.fillRect(0, y, s, 2 + r() * 8); } },
  rbMarble: (g, s) => { g.fillStyle = '#eceae6'; g.fillRect(0, 0, s, s); const r = rng(217); for (let i = 0; i < 9; i++) { g.strokeStyle = `rgba(110,110,120,${0.15 + r() * 0.3})`; g.lineWidth = 0.6 + r() * 1.6; g.beginPath(); let x = r() * s, y = 0; g.moveTo(x, y); while (y < s) { x += (r() - 0.5) * 18; y += 6 + r() * 10; g.lineTo(x, y); } g.stroke(); } },
  rbGranite: (g, s) => speckle(g, s, '#b9a69c', 1600, 0.35, 219),
  rbDiamondPlate: (g, s) => { g.fillStyle = '#a9b0b6'; g.fillRect(0, 0, s, s); const n = 8, d = s / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { g.save(); g.translate(x * d + d / 2, y * d + d / 2); g.rotate((x + y) % 2 ? 0.6 : -0.6); g.fillStyle = '#d6dbe0'; g.fillRect(-d * 0.32, -1.5, d * 0.64, 3); g.fillStyle = '#7d858c'; g.fillRect(-d * 0.32, 1.5, d * 0.64, 1); g.restore(); } },
  rbRust: (g, s) => { speckle(g, s, '#7a5a48', 900, 0.25, 221, 2); const r = rng(223); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${150 + r() * 60},${70 + r() * 30},30,0.35)`; g.beginPath(); g.arc(r() * s, r() * s, 2 + r() * 7, 0, 7); g.fill(); } },
  rbFabric: (g, s) => { g.fillStyle = '#7d8fb3'; g.fillRect(0, 0, s, s); for (let i = 0; i < s; i += 2) { g.fillStyle = i % 4 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'; g.fillRect(i, 0, 1, s); g.fillRect(0, i, s, 1); } },
  rbIce: (g, s) => { g.fillStyle = '#bfe3f5'; g.fillRect(0, 0, s, s); const r = rng(225); g.strokeStyle = 'rgba(255,255,255,0.75)'; for (let i = 0; i < 12; i++) { g.lineWidth = 0.5 + r(); g.beginPath(); let x = r() * s, y = r() * s; g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 30; y += (r() - 0.5) * 30; g.lineTo(x, y); } g.stroke(); } },
  rbPebble: (g, s) => { g.fillStyle = '#8b8378'; g.fillRect(0, 0, s, s); const r = rng(227); for (let i = 0; i < 140; i++) { g.fillStyle = shade('#a59c8f', (r() - 0.5) * 0.3); g.beginPath(); g.ellipse(r() * s, r() * s, 2 + r() * 4, 2 + r() * 3, r() * 3, 0, 7); g.fill(); } },
  rbFoil: (g, s) => { const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, '#d9dde2'); gr.addColorStop(0.5, '#9fa6ae'); gr.addColorStop(1, '#e6e9ec'); g.fillStyle = gr; g.fillRect(0, 0, s, s); const r = rng(229); for (let i = 0; i < 30; i++) { g.strokeStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.moveTo(r() * s, r() * s); g.lineTo(r() * s, r() * s); g.stroke(); } },
});
function smoothTex(draw, size = 128) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// ---- realistic textures (General mode): photos from Poly Haven, CC0 (assets/textures/real, see CREDITS.md) ----
const REAL = [
  ['leafy_grass', 'Grass'], ['sparse_grass', 'Dry grass'], ['forrest_ground_01', 'Forest floor'], ['brown_mud_leaves_01', 'Mud & leaves'], ['dirt_floor', 'Dirt'],
  ['sand_01', 'Sand'], ['gravel_floor', 'Gravel'], ['rock_face_03', 'Rock'], ['snow_02', 'Snow'], ['red_brick', 'Red brick'], ['stone_wall', 'Stone wall'],
  ['cobblestone_floor_04', 'Cobblestone'], ['asphalt_02', 'Asphalt road'], ['concrete_floor_worn_001', 'Concrete'], ['grey_plaster', 'Plaster wall'],
  ['beige_wall_001', 'Painted wall'], ['weathered_brown_planks', 'Old planks'], ['laminate_floor_02', 'Wood floor'], ['oak_veneer_01', 'Oak wood'],
  ['bark_brown_02', 'Tree bark'], ['interior_tiles', 'Tiles'], ['marble_01', 'Marble'], ['roof_slates_03', 'Roof slates'], ['ceramic_roof_01', 'Roof tiles'],
  ['metal_plate', 'Metal plate'], ['rusty_metal_02', 'Rusty metal'], ['corrugated_iron', 'Iron sheet'], ['denmin_fabric_02', 'Denim'], ['brown_leather', 'Leather'],
];
const realUrl = (name) => new URL('../assets/textures/real/' + name.slice(5) + '.jpg', import.meta.url).href;
export const isReal = (name) => typeof name === 'string' && name.startsWith('real:') && REAL.some(([id]) => 'real:' + id === name);
function realTex(name) {
  const t = new THREE.Texture(); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
  const img = new Image(); img.crossOrigin = 'anonymous'; img.onload = () => { t.image = img; t.needsUpdate = true; }; img.src = realUrl(name);
  return t;
}
// which mode shows which textures: General = realistic photos, Minecraft = pixel blocks, Roblox = plastic and Roblox-style materials
const ROBLOX_TEX = new Set(['studs', 'smooth', 'neon', 'neonRed', 'glass', 'concrete', 'metal', 'plasticRed', 'plasticBlue', 'plasticGreen', 'plasticYellow', 'plasticOrange', 'plasticPurple', 'plasticPink', 'plasticWhite', 'plasticBlack', 'plasticBrown']);
const MC_TOO = new Set(['glass']); // glass is in both
export const textureMode = (id) => (id.startsWith('real:') ? 'general' : RB_DRAW[id] ? 'roblox' : ROBLOX_TEX.has(id) ? (MC_TOO.has(id) ? 'minecraft roblox' : 'roblox') : 'minecraft');

// the textures you can put on the faces of things (in the order the picker shows them)
export const TEXTURES = [
  ['grassTop', 'Grass'], ['grassSide', 'Grass side'], ['dirt', 'Dirt'], ['stone', 'Stone'], ['cobble', 'Cobblestone'],
  ['planks', 'Wood'], ['logSide', 'Log'], ['logTop', 'Log top'], ['leaves', 'Leaves'], ['sand', 'Sand'], ['brick', 'Brick'],
  ['glass', 'Glass'], ['water', 'Water'], ['lava', 'Lava'], ['snow', 'Snow'], ['ice', 'Ice'], ['obsidian', 'Obsidian'],
  ['gold', 'Gold'], ['iron', 'Iron'], ['diamond', 'Diamond'], ['bookshelf', 'Bookshelf'],
  ['woolWhite', 'White wool'], ['woolRed', 'Red wool'], ['woolBlue', 'Blue wool'], ['woolGreen', 'Green wool'],
  ['woolYellow', 'Yellow wool'], ['woolPink', 'Pink wool'], ['woolBlack', 'Black wool'],
  ['studs', 'Studs (plastic)'], ['plasticRed', 'Red plastic'], ['plasticBlue', 'Blue plastic'], ['plasticGreen', 'Green plastic'],
  ['plasticYellow', 'Yellow plastic'], ['plasticOrange', 'Orange plastic'], ['plasticPurple', 'Purple plastic'], ['plasticPink', 'Pink plastic'],
  ['plasticWhite', 'White plastic'], ['plasticBlack', 'Black plastic'], ['plasticBrown', 'Brown plastic'],
  ['smooth', 'Smooth plastic'], ['concrete', 'Concrete'], ['metal', 'Metal'], ['neon', 'Neon'], ['neonRed', 'Red neon'],
  ['lantern', 'Lantern'], ['path', 'Dirt path'], ['farmland', 'Farmland'], ['crops', 'Crops'],
  ['gravel', 'Gravel'], ['stoneBricks', 'Stone bricks'], ['terracotta', 'Terracotta'], ['hay', 'Hay'], ['craftingTop', 'Crafting table'],
  ['furnaceFront', 'Furnace'], ['chest', 'Chest'], ['barrel', 'Barrel'], ['doorBottom', 'Door'], ['bedTop', 'Bed'], ['tntSide', 'TNT'],
  ['torch', 'Torch'], ['glowstone', 'Glowstone'], ['tallGrass', 'Tall grass'], ['poppy', 'Poppy'], ['dandelion', 'Dandelion'], ['cornflower', 'Cornflower'], ['bell', 'Bell'],
  ['rbWood', 'Wood'], ['rbPlanks', 'Wood planks'], ['rbBrick', 'Brick'], ['rbConcrete', 'Concrete'], ['rbCobble', 'Cobblestone'], ['rbGrass', 'Grass'],
  ['rbSand', 'Sand'], ['rbSlate', 'Slate'], ['rbMarble', 'Marble'], ['rbGranite', 'Granite'], ['rbDiamondPlate', 'Diamond plate'], ['rbRust', 'Corroded metal'],
  ['rbFabric', 'Fabric'], ['rbIce', 'Ice'], ['rbPebble', 'Pebble'], ['rbFoil', 'Foil'],
  ...REAL.map(([id, label]) => ['real:' + id, label]),
].map(([id, label]) => ({ id, label }));
export const SEE_THROUGH = new Set(['glass', 'water', 'ice', 'crops', 'torch', 'tallGrass', 'poppy', 'dandelion', 'cornflower', 'doorTop']);
export function textureThumb(id) { return id.startsWith('real:') ? realUrl(id) : tex(id).image.toDataURL(); }

const cache = {};
// A texture pack: pictures (16×16 or bigger, as canvases) that replace or add block textures by name.
// It belongs to a project, so any project can carry its own look without changing the app.
let pack = {};
export function setTexturePack(p) {
  pack = p || {};
  for (const k of Object.keys(cache)) delete cache[k];
}
export const packPicture = (name) => pack[name] || null; // a picture the texture pack gives (a canvas)
export const hasTexture = (name) => !!(pack[name] || DRAW[name] || ALIAS[name] || RB_DRAW[name] || isReal(name));
// names a texture pack may use that the app draws with a look-alike of its own
const ALIAS = {
  sprucePlanks: 'planks', spruceLog: 'logSide', strippedLog: 'logSide', smoothStone: 'stone', stoneSlab: 'stone', composter: 'planks',
  whiteTerracotta: 'terracotta', yellowWool: 'woolYellow', redWool: 'woolRed', oxeye: 'dandelion', azure: 'cornflower', chestLid: 'chest',
  wheat: 'crops', carrots: 'crops', potatoes: 'crops', beetroots: 'crops', fence: 'planks', target: 'hay', bellBlock: 'bell',
  pumpkinSide: 'terracotta', spruceTrapdoor: 'planks', glassPane: 'glass', anvil: 'iron', lectern: 'planks', smithing: 'iron',
  fletching: 'planks', cartography: 'planks', loom: 'planks', blastFurnace: 'furnaceFront', whiteBed: 'woolWhite', melon: 'woolGreen', pumpkin: 'terracotta',
};
// Every Minecraft block (js/mcblocks.js) works even without the real pictures: blocks the app doesn't draw
// itself get a look-alike in their own average colour (plants as a little sprig, coloured glass as a framed pane).
const sprig = (col) => (g, s) => {
  const r = rng(11);
  for (let x = 2; x < s - 2; x += 2) { const h = 6 + Math.floor(r() * 7); g.fillStyle = shade(col, (r() - 0.5) * 0.2); g.fillRect(x, s - h, 1, h); }
  g.fillStyle = shade(col, 0.15); g.fillRect(6, 3, 4, 4);
};
const leafy = (col) => (g, s) => { const r = rng(17); for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { if (r() < 0.18) continue; g.fillStyle = shade(col, (r() - 0.5) * 0.3); g.fillRect(x, y, 1, 1); } };
const pane = (col) => (g, s) => { g.fillStyle = col + '80'; g.fillRect(0, 0, s, s); frame(g, s, shade(col, -0.1)); };
const MC_LABEL = {};
for (const b of MC_BLOCKS) {
  MC_LABEL[b.id] = b.label;
  if (b.see) SEE_THROUGH.add(b.id);
  if (b.lit) SELF_LIT.add(b.id);
  if (DRAW[b.id] || (ALIAS[b.id] && b.see)) continue;
  delete ALIAS[b.id];
  DRAW[b.id] = /^glass[A-Z]/.test(b.id) ? pane(b.avg) : /Leaves$/.test(b.id) ? leafy(b.avg) : b.see ? sprig(b.avg) : noisy(b.avg, 0.14, b.id.length * 7 + 1);
}
{ const have = new Set(TEXTURES.map((t) => t.id)); for (const b of MC_BLOCKS) if (!have.has(b.id)) TEXTURES.push({ id: b.id, label: b.label, mc: b.group }); }
export const mcBlockLabel = (id) => MC_LABEL[id];

export function tex(name) {
  if (cache[name]) return cache[name];
  if (pack[name]) return (cache[name] = canvasTexture(pack[name]));
  if (isReal(name)) return (cache[name] = realTex(name));
  if (RB_DRAW[name]) return (cache[name] = smoothTex(RB_DRAW[name]));
  if (!DRAW[name] && ALIAS[name]) return (cache[name] = tex(ALIAS[name]));
  return (cache[name] = pixelTex(DRAW[name] || DRAW.stone));
}

export function blockMaterials(type) {
  const m = (t) => {
    const soft = /^(glass|water|ice)/.test(t); // see-through, not just holes
    const mat = new THREE.MeshStandardMaterial({ map: tex(t), roughness: 1, alphaTest: soft ? 0.02 : 0.1, transparent: soft, depthWrite: !soft });
    if (SELF_LIT.has(t) || SELF_LIT.has(t.split('.')[0])) { mat.emissive.set('#ffffff'); mat.emissiveMap = mat.map; mat.emissiveIntensity = 0.9; mat.userData.selfLit = true; }
    return mat;
  };
  // blocks with different sides: [right, left, top, bottom, front, back]
  const SIDES = {
    grass: ['grassSide', 'grassSide', 'grassTop', 'dirt', 'grassSide', 'grassSide'],
    log: ['logSide', 'logSide', 'logTop', 'logTop', 'logSide', 'logSide'],
    hayBale: ['hay', 'hay', 'hayTop', 'hayTop', 'hay', 'hay'],
    craftingTable: ['craftingSide', 'craftingSide', 'craftingTop', 'planks', 'craftingSide', 'craftingSide'],
    furnace: ['furnaceSide', 'furnaceSide', 'stone', 'stone', 'furnaceFront', 'furnaceSide'],
    barrelBlock: ['barrel', 'barrel', 'barrelTop', 'barrelTop', 'barrel', 'barrel'],
    tnt: ['tntSide', 'tntSide', 'tntTop', 'tntTop', 'tntSide', 'tntSide'],
    bed: ['bedSide', 'bedSide', 'bedTop', 'planks', 'bedSide', 'bedSide'],
  };
  // a pack can also give a block its own sides: "name.top", "name.bottom", "name.side", "name.front"
  const own = (f) => (pack[type + '.' + f] ? type + '.' + f : null);
  if (own('top') || own('side') || own('front')) {
    const side = own('side') || type, top = own('top') || side, bottom = own('bottom') || top, front = own('front') || side;
    const ms = {}; const get = (t) => ms[t] || (ms[t] = m(t));
    return [get(side), get(side), get(top), get(bottom), get(front), get(side)];
  }
  if (SIDES[type]) { const ms = {}; return SIDES[type].map((t) => ms[t] || (ms[t] = m(t))); }
  const one = m(hasTexture(type) ? type : 'stone'); return [one, one, one, one, one, one];
}
