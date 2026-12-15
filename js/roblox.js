// Roblox-style clothes: Shirts and Pants made from the usual 585×559 clothing template.
// A shirt covers the body (torso) and both arms; pants cover the torso's lower part and both legs.
// Any shirt or pants template picture works (one you made, or one you drew from the blank template).
// Places on the template (pixels):
//   torso:     top (231,8 128×64) · right side (165,74 64×128) · front (231,74 128×128) · left side (361,74 64×128) · back (427,74 128×128) · bottom (231,204 128×64)
//   right arm / right leg: top (217,289) bottom (217,485) 64×64 · row at y 355, each 64×128: outside (19) back (85) inside (151) front (217)
//   left arm  / left leg:  top (308,289) bottom (308,485) 64×64 · row at y 355: front (308) inside (374) back (440) outside (506)
import * as THREE from 'three';
import { canvasTexture } from './textures.js';
import { colorKey } from './characters.js';

export const TW = 585, TH = 559;
// each box's six sides, in three.js order: +x, −x, top, bottom, front (+z), back (−z). The character faces +z; its right is −x.
const TORSO = [[361, 74, 64, 128], [165, 74, 64, 128], [231, 8, 128, 64], [231, 204, 128, 64], [231, 74, 128, 128], [427, 74, 128, 128]];
const RIGHT = [[19, 355, 64, 128], [151, 355, 64, 128], [217, 289, 64, 64], [217, 485, 64, 64], [217, 355, 64, 128], [85, 355, 64, 128]];
const LEFT = [[374, 355, 64, 128], [506, 355, 64, 128], [308, 289, 64, 64], [308, 485, 64, 64], [308, 355, 64, 128], [440, 355, 64, 128]];
// a limb is two boxes (upper and lower): the sides are split in half
const half = (rects, lower) => rects.map(([x, y, w, h], i) => (i < 2 || i > 3 ? [x, y + (lower ? 64 : 0), w, 64] : [x, y, w, h]));
const PART_RECTS = {
  body: TORSO, armR: half(RIGHT, false), forearmR: half(RIGHT, true), armL: half(LEFT, false), forearmL: half(LEFT, true),
  legR: half(RIGHT, false), shinR: half(RIGHT, true), legL: half(LEFT, false), shinL: half(LEFT, true),
};
const ON_TOP = new Set(['body', 'armR', 'forearmR', 'armL', 'forearmL']);

function setUV(geo, rects) {
  const uv = geo.attributes.uv;
  rects.forEach(([x, y, w, h], f) => {
    const u0 = x / TW, u1 = (x + w) / TW, v0 = 1 - y / TH, v1 = 1 - (y + h) / TH;
    uv.setXY(f * 4, u0, v0); uv.setXY(f * 4 + 1, u1, v0); uv.setXY(f * 4 + 2, u0, v1); uv.setXY(f * 4 + 3, u1, v1);
  });
  uv.needsUpdate = true;
}
const imgCache = new Map();
function loadImg(url) {
  if (!imgCache.has(url)) imgCache.set(url, new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = url; }));
  return imgCache.get(url);
}
const fillRects = (g, rects, color) => { g.fillStyle = color; for (const [x, y, w, h] of rects) g.fillRect(x, y, w, h); };

// put the clothes on (or take them off when there are none); call again after a colour change
export async function applyClothes(obj) {
  const J = obj.rig && obj.rig.J; if (!J) return;
  const { shirt, pants } = obj.data;
  const meshes = Object.keys(PART_RECTS).map((j) => [j, J[j] && J[j].userData.mesh]).filter(([, m]) => m);
  if (!shirt && !pants) { for (const [j, m] of meshes) m.material = obj.mats[colorKey(j)]; obj.clothes = null; return; }
  const [si, pi] = await Promise.all([shirt ? loadImg(shirt) : null, pants ? loadImg(pants) : null]);
  if (!obj.clothes) {
    const make = () => { const c = document.createElement('canvas'); c.width = TW; c.height = TH; const t = canvasTexture(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return { c, t, m: new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }) }; };
    obj.clothes = { top: make(), legs: make() };
  }
  const C = obj.data.colors;
  // torso and arms: the body colours, then the pants' torso part, then the shirt
  const top = obj.clothes.top, gt = top.c.getContext('2d');
  gt.clearRect(0, 0, TW, TH);
  fillRects(gt, TORSO, C.body); fillRects(gt, RIGHT, C.armR); fillRects(gt, LEFT, C.armL);
  if (pi) { gt.save(); gt.beginPath(); for (const [x, y, w, h] of TORSO) gt.rect(x, y, w, h); gt.clip(); gt.drawImage(pi, 0, 0, TW, TH); gt.restore(); }
  if (si) gt.drawImage(si, 0, 0, TW, TH);
  top.t.needsUpdate = true;
  // legs: their colours, then the pants
  const legs = obj.clothes.legs, gl = legs.c.getContext('2d');
  gl.clearRect(0, 0, TW, TH);
  fillRects(gl, RIGHT, C.legR); fillRects(gl, LEFT, C.legL);
  if (pi) gl.drawImage(pi, 0, 0, TW, TH);
  legs.t.needsUpdate = true;
  for (const [j, m] of meshes) { setUV(m.geometry, PART_RECTS[j]); m.material = ON_TOP.has(j) ? top.m : legs.m; }
}

// ---- a blank template to paint in any drawing app ----
export function blankTemplate() {
  const c = document.createElement('canvas'); c.width = TW; c.height = TH; const g = c.getContext('2d');
  g.font = 'bold 14px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const lab = (rects, names, col) => rects.forEach(([x, y, w, h], i) => { g.fillStyle = col; g.fillRect(x, y, w, h); g.strokeStyle = '#333'; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); g.fillStyle = '#333'; g.fillText(names[i], x + w / 2, y + h / 2); });
  lab(TORSO, ['LEFT', 'RIGHT', 'UP', 'DOWN', 'FRONT', 'BACK'], '#dfe8f5');
  lab(RIGHT, ['OUT', 'IN', 'UP', 'DOWN', 'FRONT', 'BACK'], '#f5e3df');
  lab(LEFT, ['IN', 'OUT', 'UP', 'DOWN', 'FRONT', 'BACK'], '#e2f5df');
  g.fillStyle = '#333'; g.font = 'bold 13px sans-serif';
  g.fillText('BODY', 296, 290); g.fillText('RIGHT ARM / RIGHT LEG', 140, 300); g.fillText('LEFT ARM / LEFT LEG', 460, 300);
  return c.toDataURL();
}

// ---- ready-made outfits, drawn here (no pictures needed) ----
function blank() { const c = document.createElement('canvas'); c.width = TW; c.height = TH; return c; }
const F = TORSO[4], B = TORSO[5];
function sleeves(g, color, length = 1) { // length 1 = long sleeves, 0.5 = short sleeves
  for (const rects of [RIGHT, LEFT]) rects.forEach(([x, y, w, h], i) => { g.fillStyle = color; if (i === 2) g.fillRect(x, y, w, h); else if (i !== 3) g.fillRect(x, y, w, h * length); });
}
function legsDraw(g, color, shoe, length = 1) {
  for (const rects of [RIGHT, LEFT]) rects.forEach(([x, y, w, h], i) => {
    if (i === 2) { g.fillStyle = color; g.fillRect(x, y, w, h); return; }
    if (i === 3) { g.fillStyle = shoe; g.fillRect(x, y, w, h); return; }
    g.fillStyle = color; g.fillRect(x, y, w, h * length); g.fillStyle = shoe; g.fillRect(x, y + h - 18, w, 18);
  });
}
function torso(g, color) { fillRects(g, TORSO, color); }
const front = (g, fn) => { g.save(); g.translate(F[0], F[1]); fn(g); g.restore(); };
const back = (g, fn) => { g.save(); g.translate(B[0], B[1]); fn(g); g.restore(); };
export const OUTFITS = {
  hoodie: { label: '🧥 Hoodie and jeans', draw(s, p) {
    torso(s, '#3d4f7a'); sleeves(s, '#3d4f7a');
    front(s, (g) => { g.fillStyle = '#2f3e63'; g.fillRect(24, 78, 80, 34); g.fillStyle = '#ffffff'; g.fillRect(52, 6, 4, 30); g.fillRect(72, 6, 4, 30); g.fillStyle = '#2f3e63'; g.fillRect(0, 118, 128, 10); });
    for (const r of [RIGHT, LEFT]) { const [x, y, w, h] = r[4]; s.fillStyle = '#2f3e63'; s.fillRect(x, y + h - 10, w, 10); }
    torso(p, 'rgba(0,0,0,0)'); legsDraw(p, '#3d6ea8', '#2b2b2b'); fillRects(p, [[231, 170, 128, 34], [165, 170, 64, 32], [361, 170, 64, 32], [427, 170, 128, 34]], '#3d6ea8');
    front(p, (g) => { g.fillStyle = '#5a3a1e'; g.fillRect(0, 96, 128, 6); g.fillStyle = '#c9a227'; g.fillRect(58, 95, 12, 8); });
  } },
  suit: { label: '🤵 Suit and tie', draw(s, p) {
    torso(s, '#1e1f24'); sleeves(s, '#1e1f24');
    front(s, (g) => { g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(40, 0); g.lineTo(88, 0); g.lineTo(64, 70); g.fill(); g.fillStyle = '#b3202a'; g.fillRect(59, 4, 10, 12); g.beginPath(); g.moveTo(59, 16); g.lineTo(69, 16); g.lineTo(72, 58); g.lineTo(64, 66); g.lineTo(56, 58); g.fill(); g.fillStyle = '#d8d8d8'; for (const y of [78, 96]) g.fillRect(61, y, 6, 6); g.fillStyle = '#ffffff'; g.fillRect(14, 24, 18, 4); });
    for (const r of [RIGHT, LEFT]) { const [x, y, w, h] = r[4]; s.fillStyle = '#ffffff'; s.fillRect(x, y + h - 8, w, 8); }
    legsDraw(p, '#1e1f24', '#0d0d0d'); fillRects(p, [[231, 170, 128, 34], [165, 170, 64, 32], [361, 170, 64, 32], [427, 170, 128, 34]], '#1e1f24');
  } },
  sport: { label: '⚽ Sports kit', draw(s, p) {
    torso(s, '#d12c2c'); sleeves(s, '#d12c2c', 0.45);
    for (const r of [RIGHT, LEFT]) for (const i of [0, 1, 4, 5]) { const [x, y, w] = r[i]; s.fillStyle = '#ffffff'; s.fillRect(x, y + 52, w, 6); }
    const num = (g) => { g.fillStyle = '#ffffff'; g.font = 'bold 72px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('7', 64, 68); };
    front(s, (g) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 6); g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.fillText('7', 64, 70); });
    back(s, num);
    legsDraw(p, '#ffffff', '#1f1f1f', 0.45); for (const r of [RIGHT, LEFT]) for (const i of [0, 1, 4, 5]) { const [x, y, w, h] = r[i]; p.fillStyle = '#d12c2c'; p.fillRect(x, y + h - 40, w, 22); }
  } },
  builder: { label: '👷 Builder (plaid and overalls)', draw(s, p) {
    const plaid = (g, x, y, w, h) => { g.fillStyle = '#b8342c'; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(30,20,20,0.45)'; for (let k = 0; k < w; k += 16) g.fillRect(x + k, y, 5, h); for (let k = 0; k < h; k += 16) g.fillRect(x, y + k, w, 5); };
    for (const [x, y, w, h] of TORSO) plaid(s, x, y, w, h);
    for (const r of [RIGHT, LEFT]) r.forEach(([x, y, w, h], i) => { if (i !== 3) plaid(s, x, y, w, h); });
    // overall straps and bib (on the pants, so a shirt can be swapped)
    front(p, (g) => { g.fillStyle = '#2f5d9e'; g.fillRect(20, 0, 16, 60); g.fillRect(92, 0, 16, 60); g.fillRect(20, 50, 88, 78); g.fillStyle = '#c9a227'; g.fillRect(24, 54, 8, 8); g.fillRect(96, 54, 8, 8); g.fillStyle = '#244b80'; g.fillRect(44, 70, 40, 24); });
    back(p, (g) => { g.fillStyle = '#2f5d9e'; g.fillRect(20, 0, 16, 128); g.fillRect(92, 0, 16, 128); g.fillRect(0, 90, 128, 38); });
    fillRects(p, [[165, 164, 64, 38], [361, 164, 64, 38]], '#2f5d9e');
    legsDraw(p, '#2f5d9e', '#6b4422');
  } },
  police: { label: '👮 Police uniform', draw(s, p) {
    torso(s, '#1c2c55'); sleeves(s, '#1c2c55');
    front(s, (g) => { g.fillStyle = '#e8c547'; g.beginPath(); g.moveTo(86, 22); g.lineTo(100, 26); g.lineTo(98, 42); g.lineTo(92, 48); g.lineTo(86, 42); g.fill(); g.fillStyle = '#c0c6d0'; for (const y of [20, 44, 68, 92]) g.fillRect(61, y, 6, 6); g.fillStyle = '#121212'; g.fillRect(0, 108, 128, 14); g.fillStyle = '#9a9a9a'; g.fillRect(56, 108, 16, 14); });
    back(s, (g) => { g.fillStyle = '#ffffff'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.fillText('POLICE', 64, 50); });
    legsDraw(p, '#1c2c55', '#0d0d0d'); fillRects(p, [[231, 170, 128, 34], [165, 170, 64, 32], [361, 170, 64, 32], [427, 170, 128, 34]], '#1c2c55');
  } },
  ninja: { label: '🥷 Ninja', draw(s, p) {
    torso(s, '#16161a'); sleeves(s, '#16161a');
    front(s, (g) => { g.fillStyle = '#26262c'; g.beginPath(); g.moveTo(10, 0); g.lineTo(64, 70); g.lineTo(118, 0); g.lineTo(100, 0); g.lineTo(64, 48); g.lineTo(28, 0); g.fill(); g.fillStyle = '#c4202a'; g.fillRect(0, 96, 128, 14); g.fillRect(70, 110, 10, 18); });
    for (const r of [RIGHT, LEFT]) { const [x, y, w, h] = r[4]; s.fillStyle = '#c4202a'; s.fillRect(x, y + h - 12, w, 8); }
    legsDraw(p, '#16161a', '#26262c'); fillRects(p, [[231, 170, 128, 34], [165, 170, 64, 32], [361, 170, 64, 32], [427, 170, 128, 34]], '#16161a');
  } },
  princess: { label: '👸 Pink dress', draw(s, p) {
    torso(s, '#f07ab8'); sleeves(s, '#f9b7d8', 0.35);
    front(s, (g) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 6); g.fillStyle = '#fff1a8'; for (const [x, y] of [[30, 40], [90, 60], [60, 90], [20, 100], [100, 20]]) { g.fillRect(x, y, 6, 6); } g.fillStyle = '#d94f98'; g.fillRect(0, 70, 128, 8); });
    legsDraw(p, '#f07ab8', '#ffffff', 0.55); fillRects(p, [[231, 140, 128, 64], [165, 140, 64, 62], [361, 140, 64, 62], [427, 140, 128, 64]], '#f07ab8');
  } },
  astronaut: { label: '🧑‍🚀 Space suit', draw(s, p) {
    torso(s, '#e9edf2'); sleeves(s, '#e9edf2');
    front(s, (g) => { g.fillStyle = '#c9d0da'; g.fillRect(30, 30, 68, 46); g.fillStyle = '#d33'; g.fillRect(38, 38, 12, 8); g.fillStyle = '#3a7bd5'; g.fillRect(56, 38, 12, 8); g.fillStyle = '#2bb24c'; g.fillRect(74, 38, 12, 8); g.fillStyle = '#f08c2f'; g.fillRect(0, 108, 128, 8); });
    for (const r of [RIGHT, LEFT]) { const [x, y, w] = r[4]; s.fillStyle = '#3a7bd5'; s.fillRect(x + 20, y + 14, 24, 16); }
    legsDraw(p, '#e9edf2', '#8a8f98'); fillRects(p, [[231, 170, 128, 34], [165, 170, 64, 32], [361, 170, 64, 32], [427, 170, 128, 34]], '#e9edf2');
  } },
};
const outfitCache = new Map();
// { shirt, pants } as pictures (data URLs)
export function outfitPictures(id) {
  if (!outfitCache.has(id)) {
    const o = OUTFITS[id]; if (!o) return null;
    const s = blank(), p = blank();
    o.draw(s.getContext('2d'), p.getContext('2d'));
    outfitCache.set(id, { shirt: s.toDataURL(), pants: p.toDataURL() });
  }
  return outfitCache.get(id);
}
export { TORSO, RIGHT, LEFT };
