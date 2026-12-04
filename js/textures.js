// Pixel textures made in code (blocks, grass), so no picture files are needed.
import * as THREE from 'three';

export function rng(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

export function shade(hex, amt) {
  const c = new THREE.Color(hex); c.offsetHSL(0, 0, amt); return '#' + c.getHexString();
}

export function canvasTexture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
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
};

const cache = {};
export function tex(name) { return cache[name] || (cache[name] = pixelTex(DRAW[name])); }

export function blockMaterials(type) {
  const m = (t) => new THREE.MeshStandardMaterial({ map: tex(t), roughness: 1, alphaTest: 0.1 });
  switch (type) {
    case 'grass': { const s = m('grassSide'); return [s, s, m('grassTop'), m('dirt'), s, s]; }
    case 'log': { const s = m('logSide'), t = m('logTop'); return [s, s, t, t, s, s]; }
    default: return m(DRAW[type] ? type : 'stone');
  }
}
