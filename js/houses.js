// Buildings you can walk into (Sunny City): made by the app from simple shapes, in a smooth low-poly style.
//   · an open front door, windows with glass on every floor, a flat roof with a low wall, air-con boxes
//   · inside: floors, ceiling lights, stairs that zig-zag up to every floor, and furniture for what the building is
//     (shop shelves and a till, café tables, office desks with screens, flats with sofas, beds and kitchens,
//     hotel rooms, a lobby with a front desk)
//   · some windows light up at night
// A building is described by a few numbers (kind, floors, size, colour, seed), so saved projects stay small.
// Sizes are app units: a person is about 2 tall, one floor is 3.4 tall.
import * as THREE from 'three';

export const STOREY = 3.4;
const T = 0.25; // wall thickness
const SLAB = 0.2;

// ---- materials (shared by every building) ----
const mats = new Map();
function mat(key, make) { if (!mats.has(key)) mats.set(key, make()); return mats.get(key); }
const std = (color, rough = 0.85, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });
const M = {
  facade: (c) => mat('f' + c, () => std(c, 0.9)),
  trim: (c) => mat('t' + c, () => std(c, 0.7)),
  plinth: () => mat('plinth', () => std('#4a4d52', 0.9)),
  roof: () => mat('roof', () => std('#5d6066', 0.95)),
  glass: () => mat('glass', () => std('#9fc3dc', 0.08, { transparent: true, opacity: 0.32, metalness: 0.3, depthWrite: false })),
  glassLit: () => mat('glassLit', () => std('#9fc3dc', 0.08, { transparent: true, opacity: 0.32, metalness: 0.3, depthWrite: false, emissive: new THREE.Color('#ffcf8a'), emissiveIntensity: 0 })),
  frame: () => mat('frame', () => std('#2f3238', 0.5)),
  wallIn: () => mat('wallIn', () => std('#ece7df', 0.95, { emissive: new THREE.Color('#ece7df'), emissiveIntensity: 0.18 })), // a little light bounces round inside
  wood: () => mat('wood', () => std('#a8784f', 0.7)),
  woodDark: () => mat('woodDark', () => std('#6b4a32', 0.7)),
  tile: () => mat('tile', () => std('#d9d6cf', 0.5)),
  carpet: () => mat('carpet', () => std('#7c8794', 1)),
  metal: () => mat('metal', () => std('#9aa1a8', 0.4, { metalness: 0.5 })),
  black: () => mat('black', () => std('#1d1f24', 0.4)),
  screen: () => mat('screen', () => std('#1b2a3a', 0.2, { emissive: new THREE.Color('#3d6d9e'), emissiveIntensity: 0.6 })),
  light: () => mat('light', () => std('#ffffff', 0.5, { emissive: new THREE.Color('#fff4de'), emissiveIntensity: 1.2 })),
  white: () => mat('white', () => std('#f4f4f1', 0.6)),
  plant: () => mat('plant', () => std('#3f7f3a', 0.9)),
  pot: () => mat('pot', () => std('#b86a45', 0.9)),
  fabric: (c) => mat('fab' + c, () => std(c, 1)),
  colour: (c) => mat('c' + c, () => std(c, 0.7)),
  sign: (text, bg, fg) => mat('s' + text + bg, () => std('#ffffff', 0.6, { map: signTexture(text, bg, fg), emissive: new THREE.Color('#ffffff'), emissiveMap: signTexture(text, bg, fg), emissiveIntensity: 0.15 })),
};
const signTex = new Map();
function signTexture(text, bg, fg) {
  const k = text + bg + fg; if (signTex.has(k)) return signTex.get(k);
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
  g.fillStyle = fg; g.font = 'bold 74px Inter, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; signTex.set(k, t); return t;
}
// windows light up at night (0 = day, 1 = night)
export function setNightGlow(f) { const m = M.glassLit(); m.emissiveIntensity = f * 1.4; m.opacity = 0.32 + f * 0.45; }

// ---- a small kit that collects boxes (and other shapes) per material, then makes one mesh per material ----
class Kit {
  constructor() { this.by = new Map(); this.xf = [0, 0, 0, 0]; }
  arr(m) { if (!this.by.has(m)) this.by.set(m, { p: [], n: [], uv: [] }); return this.by.get(m); }
  // work in a turned and moved frame for a while (furniture)
  at(x, y, z, q, fn) { const old = this.xf; const [ox, oy, oz, oq] = old; const [rx, rz] = rot(x, z, oq); this.xf = [ox + rx, oy + y, oz + rz, (oq + q) % 4]; fn(); this.xf = old; }
  box(m, x0, y0, z0, x1, y1, z1) {
    const [ox, oy, oz, q] = this.xf;
    let [ax, az] = rot(x0, z0, q), [bx, bz] = rot(x1, z1, q);
    const X0 = Math.min(ax, bx) + ox, X1 = Math.max(ax, bx) + ox, Z0 = Math.min(az, bz) + oz, Z1 = Math.max(az, bz) + oz, Y0 = Math.min(y0, y1) + oy, Y1 = Math.max(y0, y1) + oy;
    if (X1 - X0 < 1e-4 || Y1 - Y0 < 1e-4 || Z1 - Z0 < 1e-4) return;
    const a = this.arr(m);
    const F = [
      [[X1, Y0, Z1], [X1, Y0, Z0], [X1, Y1, Z0], [X1, Y1, Z1], [1, 0, 0], Z1 - Z0, Y1 - Y0],
      [[X0, Y0, Z0], [X0, Y0, Z1], [X0, Y1, Z1], [X0, Y1, Z0], [-1, 0, 0], Z1 - Z0, Y1 - Y0],
      [[X0, Y1, Z1], [X1, Y1, Z1], [X1, Y1, Z0], [X0, Y1, Z0], [0, 1, 0], X1 - X0, Z1 - Z0],
      [[X0, Y0, Z0], [X1, Y0, Z0], [X1, Y0, Z1], [X0, Y0, Z1], [0, -1, 0], X1 - X0, Z1 - Z0],
      [[X0, Y0, Z1], [X1, Y0, Z1], [X1, Y1, Z1], [X0, Y1, Z1], [0, 0, 1], X1 - X0, Y1 - Y0],
      [[X1, Y0, Z0], [X0, Y0, Z0], [X0, Y1, Z0], [X1, Y1, Z0], [0, 0, -1], X1 - X0, Y1 - Y0],
    ];
    for (const [p0, p1, p2, p3, n] of F) {
      for (const p of [p0, p1, p2, p0, p2, p3]) a.p.push(p[0], p[1], p[2]);
      for (let i = 0; i < 6; i++) a.n.push(n[0], n[1], n[2]);
      a.uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
    }
  }
  // any three.js shape (a round table top, a bush), moved into place
  geo(m, g, x, y, z) {
    const [ox, oy, oz, q] = this.xf; const [rx, rz] = rot(x, z, q);
    g = g.index ? g.toNonIndexed() : g; g.translate(rx + ox, y + oy, rz + oz);
    const a = this.arr(m), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) { a.p.push(P.getX(i), P.getY(i), P.getZ(i)); a.n.push(N.getX(i), N.getY(i), N.getZ(i)); a.uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0); }
  }
  cyl(m, x, y0, z, r, y1, sides = 10) { this.geo(m, new THREE.CylinderGeometry(r, r, y1 - y0, sides), x, (y0 + y1) / 2, z); }
  ball(m, x, y, z, r) { this.geo(m, new THREE.IcosahedronGeometry(r, 1), x, y, z); }
  build() {
    const g = new THREE.Group();
    for (const [m, a] of this.by) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(a.p, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(a.n, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(a.uv, 2));
      geo.computeBoundingBox(); geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, m); mesh.castShadow = !m.transparent; mesh.receiveShadow = true;
      g.add(mesh);
    }
    return g;
  }
}
// quarter turns: 0 = as drawn, 1 = 90° (front +z turns to +x), 2 = 180°, 3 = 270°
function rot(x, z, q) { return q === 1 ? [z, -x] : q === 2 ? [-x, -z] : q === 3 ? [-z, x] : [x, z]; }
function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// ---- walls with holes (doors, windows, shop fronts) ----
// along x at depth z (front/back) or along z at x (sides). holes: [{ a, b, y0, y1, glass, lit }]
function wall(k, m, along, fixed, from, to, y0, y1, holes, th = T, glassy = true) {
  const put = (a0, a1, b0, b1) => {
    if (b1 - b0 < 1e-3 || a1 - a0 < 1e-3) return;
    if (along === 'x') k.box(m, a0, b0, fixed - th / 2, a1, b1, fixed + th / 2);
    else k.box(m, fixed - th / 2, b0, a0, fixed + th / 2, b1, a1);
  };
  let c = from;
  for (const h of [...holes].sort((p, q) => p.a - q.a)) {
    put(c, h.a, y0, y1);
    put(h.a, h.b, y0, h.y0); put(h.a, h.b, h.y1, y1);
    if (h.glass && glassy) {
      const g = h.lit ? M.glassLit() : M.glass();
      if (along === 'x') { k.box(g, h.a, h.y0, fixed - 0.02, h.b, h.y1, fixed + 0.02); k.box(M.frame(), h.a, h.y0 - 0.06, fixed - T / 2 - 0.05, h.b, h.y0, fixed + T / 2 + 0.05); }
      else { k.box(g, fixed - 0.02, h.y0, h.a, fixed + 0.02, h.y1, h.b); k.box(M.frame(), fixed - T / 2 - 0.05, h.y0 - 0.06, h.a, fixed + T / 2 + 0.05, h.y0, h.b); }
      // a thin frame bar in the middle of wide windows
      if (h.b - h.a > 1.2 && !h.shop) { const mid = (h.a + h.b) / 2; if (along === 'x') k.box(M.frame(), mid - 0.04, h.y0, fixed - 0.05, mid + 0.04, h.y1, fixed + 0.05); else k.box(M.frame(), fixed - 0.05, h.y0, mid - 0.04, fixed + 0.05, h.y1, mid + 0.04); }
    }
    c = h.b;
  }
  put(c, to, y0, y1);
}

// ---- furniture (drawn facing +z, at the origin, then turned and moved with k.at) ----
const F = {
  sofa(k, c) { const f = M.fabric(c); k.box(f, -1, 0.15, -0.4, 1, 0.5, 0.4); k.box(f, -1, 0.5, -0.4, 1, 0.95, -0.2); k.box(f, -1, 0.15, -0.4, -0.85, 0.7, 0.4); k.box(f, 0.85, 0.15, -0.4, 1, 0.7, 0.4); k.box(M.black(), -0.95, 0, -0.35, 0.95, 0.15, 0.35); },
  table(k, w = 1.2, d = 0.8, h = 0.75, m = M.wood()) { k.box(m, -w / 2, h - 0.05, -d / 2, w / 2, h, d / 2); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.box(m, x * (w / 2 - 0.08) - 0.03, 0, z * (d / 2 - 0.08) - 0.03, x * (w / 2 - 0.08) + 0.03, h - 0.05, z * (d / 2 - 0.08) + 0.03); },
  roundTable(k) { k.cyl(M.white(), 0, 0.72, 0, 0.45, 0.76, 14); k.cyl(M.metal(), 0, 0, 0, 0.05, 0.72, 6); k.cyl(M.metal(), 0, 0, 0, 0.25, 0.03, 10); },
  chair(k, m = M.woodDark()) { k.box(m, -0.22, 0.42, -0.22, 0.22, 0.47, 0.22); k.box(m, -0.22, 0.47, -0.22, 0.22, 0.95, -0.18); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.box(m, x * 0.19 - 0.025, 0, z * 0.19 - 0.025, x * 0.19 + 0.025, 0.42, z * 0.19 + 0.025); },
  officeChair(k) { k.box(M.black(), -0.25, 0.45, -0.25, 0.25, 0.55, 0.25); k.box(M.black(), -0.24, 0.55, -0.27, 0.24, 1.1, -0.2); k.cyl(M.metal(), 0, 0.08, 0, 0.04, 0.45, 6); k.cyl(M.black(), 0, 0, 0, 0.3, 0.08, 5); },
  desk(k) { F.table(k, 1.4, 0.7, 0.74, M.white()); k.box(M.black(), -0.3, 0.74, -0.25, 0.3, 0.76, -0.1); k.box(M.black(), -0.03, 0.76, -0.2, 0.03, 0.95, -0.17); k.box(M.screen(), -0.32, 0.95, -0.22, 0.32, 1.32, -0.18); k.box(M.black(), -0.2, 0.74, 0.0, 0.2, 0.76, 0.14); },
  bed(k, c) { k.box(M.woodDark(), -0.85, 0, -1.05, 0.85, 0.35, 1.05); k.box(M.white(), -0.8, 0.35, -1.0, 0.8, 0.55, 1.0); k.box(M.fabric(c), -0.82, 0.55, -0.3, 0.82, 0.6, 1.02); k.box(M.white(), -0.6, 0.55, -0.95, 0.6, 0.72, -0.6); k.box(M.woodDark(), -0.9, 0, -1.12, 0.9, 1.1, -1.03); },
  tv(k) { k.box(M.woodDark(), -0.8, 0, -0.25, 0.8, 0.5, 0.2); k.box(M.black(), -0.75, 0.55, -0.08, 0.75, 1.35, -0.02); k.box(M.screen(), -0.72, 0.58, -0.02, 0.72, 1.32, -0.01); k.box(M.black(), -0.05, 0.5, -0.1, 0.05, 0.55, 0.0); },
  rug(k, c, w = 2.4, d = 1.6) { k.box(M.fabric(c), -w / 2, 0, -d / 2, w / 2, 0.02, d / 2); },
  plant(k, h = 1.2) { k.cyl(M.pot(), 0, 0, 0, 0.22, 0.4, 8); k.ball(M.plant(), 0, 0.4 + h * 0.4, 0, 0.35 + h * 0.12); k.ball(M.plant(), 0.12, 0.4 + h * 0.7, 0.05, 0.25); },
  shelf(k, R) { k.box(M.woodDark(), -1, 0, -0.25, 1, 2.0, -0.2); for (let i = 0; i < 4; i++) { const y = 0.15 + i * 0.5; k.box(M.wood(), -1, y, -0.25, 1, y + 0.04, 0.2); for (let x = -0.9; x < 0.85; x += 0.22) if (R() < 0.85) { const hh = 0.15 + R() * 0.25; k.box(M.colour(['#d9534f', '#f0ad4e', '#5bc0de', '#5cb85c', '#ffffff', '#9b59b6', '#e67e22'][Math.floor(R() * 7)]), x, y + 0.04, -0.15, x + 0.17, y + 0.04 + hh, 0.12); } } k.box(M.woodDark(), -1.02, 0, -0.25, -0.98, 2.0, 0.2); k.box(M.woodDark(), 0.98, 0, -0.25, 1.02, 2.0, 0.2); },
  counter(k, w = 2.4) { k.box(M.woodDark(), -w / 2, 0, -0.3, w / 2, 1.0, 0.3); k.box(M.white(), -w / 2 - 0.03, 1.0, -0.33, w / 2 + 0.03, 1.06, 0.33); k.box(M.black(), w / 2 - 0.6, 1.06, -0.15, w / 2 - 0.25, 1.3, 0.05); k.box(M.screen(), w / 2 - 0.58, 1.12, 0.05, w / 2 - 0.27, 1.28, 0.06); },
  kitchen(k, w = 3) { k.box(M.white(), -w / 2, 0, -0.3, w / 2, 0.9, 0.3); k.box(M.black(), -w / 2, 0.9, -0.3, w / 2, 0.95, 0.32); k.box(M.white(), -w / 2, 1.5, -0.3, w / 2, 2.2, 0.05); k.box(M.metal(), w / 2 - 0.1, 0, -0.3, w / 2 + 0.6, 1.9, 0.35); k.box(M.metal(), -0.4, 0.95, -0.2, 0.1, 0.97, 0.15); },
  desk2(k) { F.table(k, 1.8, 0.8, 1.05, M.woodDark()); k.box(M.wood(), -0.9, 0, 0.3, 0.9, 1.05, 0.4); },
  cooler(k) { k.box(M.white(), -0.18, 0, -0.18, 0.18, 1.0, 0.18); k.cyl(M.glass(), 0, 1.0, 0, 0.15, 1.45, 10); },
  nightstand(k) { k.box(M.wood(), -0.22, 0, -0.22, 0.22, 0.5, 0.22); k.cyl(M.white(), 0, 0.5, 0, 0.1, 0.75, 8); },
  lift(k) { k.box(M.metal(), -0.6, 0, -0.08, 0.6, 2.3, 0.0); k.box(M.black(), -0.01, 0, -0.1, 0.01, 2.3, 0.02); k.box(M.light(), -0.08, 2.4, -0.06, 0.08, 2.5, 0.0); },
};

// ---- the kinds of building ----
export const KINDS = {
  shop: { signs: ['MARKET', 'SHOP', 'BOOKS', 'SHOES', 'PHARMACY', 'TOYS', 'FLOWERS', 'BAKERY'], floors: [2, 3], label: 'Shop' },
  cafe: { signs: ['CAFÉ', 'PIZZA', 'BURGERS', 'SUSHI', 'DINER', 'COFFEE'], floors: [2, 3], label: 'Café' },
  office: { signs: ['OFFICES', 'BANK', 'STUDIO', 'AGENCY'], floors: [3, 5], label: 'Offices' },
  apartments: { floors: [3, 5], label: 'Apartments' },
  hotel: { signs: ['HOTEL'], floors: [5, 6], label: 'Hotel' },
  tower: { signs: ['TOWER'], floors: [9, 14], label: 'Tower' },
};
const FACADES = ['#a65440', '#d9c7a6', '#efe6d2', '#8d9196', '#6f7f95', '#c27a4f', '#e8e4da', '#b8a38a', '#7b8a6e'];
const SIGN_BG = ['#c0392b', '#2c3e50', '#16a085', '#8e44ad', '#d35400', '#27ae60', '#2980b9'];

// spec: { kind, floors, w, d, seed, color }
export function buildHouse(spec) {
  const k = new Kit(), R = rng(spec.seed || 1);
  const kind = KINDS[spec.kind] ? spec.kind : 'apartments';
  const tower = kind === 'tower';
  const floors = spec.floors || 3, W = spec.w || 8, D = spec.d || 8, H = STOREY;
  const x0 = -W / 2, x1 = W / 2, z0 = -D / 2, z1 = D / 2;
  const top = floors * H;
  const face = M.facade(tower ? '#55606e' : spec.color || FACADES[Math.floor(R() * FACADES.length)]);
  const trim = M.trim(tower ? '#2e3540' : R() < 0.5 ? '#f2efe8' : '#3e4248');
  const shopFront = kind === 'shop' || kind === 'cafe';
  // the stairs: two lanes at the back left, zig-zagging up (lane A on even floors, lane B on odd ones)
  const sx = x0 + T / 2, LW = 1.15, zb = z0 + T / 2, land = 1.1, run = 3.6;
  const flightZ0 = zb + land, flightZ1 = zb + land + run; // the part of the floor taken by a flight
  for (let f = 0; f < floors; f++) {
    const y = f * H, lit = () => R() < 0.45;
    // ---- outside walls with windows ----
    const winH0 = tower ? 0.35 : 0.9, winH1 = tower ? H - 0.25 : 2.5;
    const bays = (a, b, door = null) => {
      const holes = [], n = Math.max(1, Math.floor((b - a - 0.6) / (tower ? 1.6 : 2.0))), step = (b - a) / n;
      for (let i = 0; i < n; i++) {
        const c = a + step * (i + 0.5), half = tower ? step / 2 - 0.08 : Math.min(0.7, step / 2 - 0.3);
        if (door && c + half > door[0] - 0.2 && c - half < door[1] + 0.2) continue;
        holes.push({ a: c - half, b: c + half, y0: y + winH0, y1: y + winH1, glass: true, lit: lit() });
      }
      return holes;
    };
    let front;
    if (f === 0) {
      const door = [-0.9, 0.9];
      if (shopFront) front = [{ a: x0 + 0.5, b: -1.0, y0: y + 0.5, y1: y + 2.8, glass: true, shop: true, lit: true }, { a: -0.9, b: 0.9, y0: y, y1: y + 2.6 }, { a: 1.0, b: x1 - 0.5, y0: y + 0.5, y1: y + 2.8, glass: true, shop: true, lit: true }];
      else front = [...bays(x0 + 0.3, x1 - 0.3, door), { a: door[0], b: door[1], y0: y, y1: y + 2.6 }];
    } else front = bays(x0 + 0.3, x1 - 0.3);
    wall(k, face, 'x', z1 - T / 2, x0, x1, y, y + H, front);
    const back = bays(x0 + 0.3, x1 - 0.3), left = bays(z0 + T + 2.6, z1 - T - 0.2), right = bays(z0 + T + 0.2, z1 - T - 0.2);
    wall(k, face, 'x', z0 + T / 2, x0, x1, y, y + H, back);
    wall(k, face, 'z', x0 + T / 2, z0 + T, z1 - T, y, y + H, left);
    wall(k, face, 'z', x1 - T / 2, z0 + T, z1 - T, y, y + H, right);
    // the inside of the outside walls: painted plaster
    const L = 0.04, wi = M.wallIn();
    wall(k, wi, 'x', z1 - T - L / 2, x0 + T, x1 - T, y + SLAB, y + H, front, L, false);
    wall(k, wi, 'x', z0 + T + L / 2, x0 + T, x1 - T, y + SLAB, y + H, back, L, false);
    wall(k, wi, 'z', x0 + T + L / 2, z0 + T + L, z1 - T - L, y + SLAB, y + H, left, L, false);
    wall(k, wi, 'z', x1 - T - L / 2, z0 + T + L, z1 - T - L, y + SLAB, y + H, right, L, false);
    // ---- the floor (with the hole the stairs come up through) and the ceiling light ----
    const ix0 = x0 + T, ix1 = x1 - T, iz0 = z0 + T, iz1 = z1 - T;
    const floorM = f === 0 ? (shopFront || tower || kind === 'hotel' ? M.tile() : M.wood()) : kind === 'office' || tower ? M.carpet() : kind === 'hotel' ? M.carpet() : M.wood();
    if (f === 0) k.box(floorM, ix0, y, iz0, ix1, y + SLAB, iz1);
    else {
      const lane = (f - 1) % 2 === 0 ? 0 : 1, hx0 = sx + lane * LW, hx1 = hx0 + LW;
      k.box(floorM, ix0, y, iz0, hx0, y + SLAB, iz1);
      k.box(floorM, hx1, y, iz0, ix1, y + SLAB, iz1);
      k.box(floorM, hx0, y, iz0, hx1, y + SLAB, flightZ0);
      k.box(floorM, hx0, y, flightZ1, hx1, y + SLAB, iz1);
      // a rail along the open side of the hole
      const rx = lane === 0 ? hx1 : hx0;
      for (let rz = flightZ0 + 0.05; rz < flightZ1; rz += 0.6) k.box(M.metal(), rx - 0.025, y + SLAB, rz - 0.025, rx + 0.025, y + SLAB + 1.0, rz + 0.025);
      k.box(M.metal(), rx - 0.04, y + SLAB + 0.95, flightZ0, rx + 0.04, y + SLAB + 1.03, flightZ1);
    }
    // ceiling (white plaster under the next floor, open where the stairs go up) and its lights
    const cy = y + H - 0.03, cm = M.wallIn();
    if (f < floors - 1) {
      const hx0 = sx + (f % 2) * LW, hx1 = hx0 + LW;
      k.box(cm, ix0, cy, iz0, hx0, y + H, iz1); k.box(cm, hx1, cy, iz0, ix1, y + H, iz1);
      k.box(cm, hx0, cy, iz0, hx1, y + H, flightZ0); k.box(cm, hx0, cy, flightZ1, hx1, y + H, iz1);
    } else k.box(cm, ix0, cy, iz0, ix1, y + H, iz1);
    for (let lx = ix0 + 2.5; lx < ix1 - 0.8; lx += 2.6) for (let lz = iz0 + 1.6; lz < iz1 - 0.6; lz += 2.6) k.box(M.light(), lx - 0.4, y + H - 0.07, lz - 0.4, lx + 0.4, y + H - 0.03, lz + 0.4);
    // ---- the stairs up to the next floor ----
    if (f < floors - 1) {
      const lane = f % 2, lx0 = sx + lane * LW + 0.05, lx1 = lx0 + LW - 0.1, n = 12, rise = H / n, tread = run / n;
      for (let i = 0; i < n; i++) {
        // lane A climbs toward the back, lane B toward the front
        const za = lane === 0 ? flightZ1 - (i + 1) * tread : flightZ0 + i * tread;
        k.box(M.woodDark(), lx0, y + SLAB + i * rise, za, lx1, y + SLAB + (i + 1) * rise, za + tread);
      }
      // the side of the flight (a solid stringer under the steps)
      k.box(M.wallIn(), lx0 - 0.04, y + SLAB, flightZ0, lx0, y + H * 0.55, flightZ1);
    }
    // ---- furniture ----
    k.at(0, y + SLAB, 0, 0, () => furnish(k, kind, f, { x0: ix0, x1: ix1, z0: iz0, z1: iz1, sx1: sx + 2 * LW + 0.2, stairZ1: flightZ1 + land }, R));
    // a band between floors outside
    { const b0 = y + H - 0.18, b1 = y + H + 0.02, o = 0.06; // a ring round the outside, not through the rooms
      k.box(trim, x0 - o, b0, z0 - o, x1 + o, b1, z0); k.box(trim, x0 - o, b0, z1, x1 + o, b1, z1 + o);
      k.box(trim, x0 - o, b0, z0, x0, b1, z1); k.box(trim, x1, b0, z0, x1 + o, b1, z1); }
  }
  // roof, low wall round it, air-con boxes, a hut over the stairs
  k.box(M.roof(), x0 + T, top, z0 + T, x1 - T, top + SLAB, z1 - T);
  wall(k, trim, 'x', z1 - T / 2, x0, x1, top, top + 0.9, []); wall(k, trim, 'x', z0 + T / 2, x0, x1, top, top + 0.9, []);
  wall(k, trim, 'z', x0 + T / 2, z0 + T, z1 - T, top, top + 0.9, []); wall(k, trim, 'z', x1 - T / 2, z0 + T, z1 - T, top, top + 0.9, []);
  k.box(M.metal(), x1 - 2.4, top + SLAB, z0 + 1, x1 - 1.0, top + 1.2, z0 + 2.2);
  if (R() < 0.6) k.box(M.metal(), x1 - 2.4, top + SLAB, z0 + 2.6, x1 - 1.4, top + 0.9, z0 + 3.4);
  k.box(trim, x0 + 0.4, top, z0 + 0.4, x0 + 2.8, top + 2.4, z0 + 2.4);
  // a dark base at the bottom, a canopy over the door
  const P = M.plinth(), pt = 0.06;
  k.box(P, x0 - pt, 0, z0 - pt, x1 + pt, 0.45, z0); k.box(P, x0 - pt, 0, z0, x0, 0.45, z1 + pt); k.box(P, x1, 0, z0, x1 + pt, 0.45, z1 + pt);
  k.box(P, x0, 0, z1, shopFront ? x0 + 0.5 : -0.9, 0.45, z1 + pt); k.box(P, shopFront ? x1 - 0.5 : 0.9, 0, z1, x1, 0.45, z1 + pt);
  if (shopFront) { k.box(P, x0 + 0.5, 0, z1, -0.9, 0.5, z1 + pt); k.box(P, 0.9, 0, z1, x1 - 0.5, 0.5, z1 + pt); }
  k.box(trim, -1.3, 2.75, z1, 1.3, 2.9, z1 + 1.0);
  // shop fronts get an awning and a sign; offices, hotels and towers a sign over the door
  const K = KINDS[kind];
  if (K.signs) {
    const text = K.signs[Math.floor(R() * K.signs.length)], bg = SIGN_BG[Math.floor(R() * SIGN_BG.length)];
    if (shopFront) {
      const aw = M.colour(bg);
      k.box(aw, x0 + 0.3, 2.95, z1, x1 - 0.3, 3.05, z1 + 1.1);
      k.box(aw, x0 + 0.3, 2.75, z1 + 1.05, x1 - 0.3, 3.05, z1 + 1.12);
      k.box(M.sign(text, bg, '#ffffff'), -2.2, 3.15, z1 + 0.01, 2.2, 3.85, z1 + 0.12);
    } else k.box(M.sign(text, '#20252c', '#ffffff'), -1.6, 3.0, z1 + 0.01, 1.6, 3.6, z1 + 0.1);
  }
  const g = k.build();
  g.userData.house = { kind, floors, w: W, d: D };
  return g;
}

// the furniture of one floor; a = the room's inside edges, the stairs take the back left corner
function furnish(k, kind, f, a, R) {
  const { x0, x1, z0, z1, sx1, stairZ1 } = a;
  const cx = (sx1 + x1) / 2, fabric = ['#4f6d8f', '#8f4f4f', '#5c7f5a', '#7f6f5a', '#6b5a8f'][Math.floor(R() * 5)];
  const tower = kind === 'tower';
  const ground = f === 0;
  if ((kind === 'shop') && ground) {
    for (let z = z0 + 1.2; z < z1 - 2.5; z += 1.8) k.at(cx + 0.4, 0, z, 0, () => F.shelf(k, R));
    k.at(x1 - 0.4, 0, z1 - 2.2, 3, () => F.shelf(k, R));
    k.at(x0 + 1.6, 0, z1 - 1.6, 2, () => F.counter(k, 2.2));
    k.at(x1 - 0.6, 0, z1 - 0.6, 0, () => F.plant(k, 1));
    return;
  }
  if (kind === 'cafe' && ground) {
    k.at(cx, 0, z0 + 1.0, 0, () => F.counter(k, 3.2));
    for (const [x, z] of [[cx - 1.4, z1 - 1.3], [cx + 1.4, z1 - 1.3], [cx - 1.4, z1 - 3.4], [cx + 1.4, z1 - 3.4]]) k.at(x, 0, z, 0, () => { F.roundTable(k); k.at(-0.7, 0, 0, 1, () => F.chair(k)); k.at(0.7, 0, 0, 3, () => F.chair(k)); });
    k.at(x0 + 0.6, 0, z1 - 0.6, 0, () => F.plant(k, 1.3));
    return;
  }
  if ((kind === 'hotel' || tower || kind === 'office') && ground) {
    // a lobby: a front desk, sofas, plants and the lift
    k.at(cx, 0, z0 + 1.2, 0, () => F.desk2(k));
    k.at(cx + 1.0, 0, z0 + 0.5, 0, () => F.officeChair(k));
    k.at(x1 - 0.5, 0, z1 - 2.5, 3, () => F.sofa(k, fabric));
    k.at(x0 + 0.6, 0, z1 - 0.6, 0, () => F.plant(k, 1.6)); k.at(x1 - 0.6, 0, z1 - 0.6, 0, () => F.plant(k, 1.6));
    k.at(cx, 0, z1 - 2.6, 0, () => F.rug(k, '#8a6f54', 2.6, 2));
    k.at(x1 - 0.02, 0, z0 + 1.4, 3, () => F.lift(k));
    return;
  }
  if (kind === 'office' || tower) {
    for (let z = z0 + 1.0; z < z1 - 0.8; z += 1.9) for (let x = sx1 + 1.0; x < x1 - 0.6; x += 1.7) k.at(x, 0, z, 2, () => { F.desk(k); k.at(0, 0, -0.6, 0, () => F.officeChair(k)); });
    k.at(x0 + 0.5, 0, z1 - 0.5, 0, () => F.plant(k, 1.2));
    k.at(x0 + 1.4, 0, z1 - 0.5, 0, () => F.cooler(k));
    return;
  }
  if (kind === 'hotel') {
    for (let z = z0 + 1.4; z < z1 - 1.0; z += 2.6) { k.at(x1 - 1.2, 0, z, 3, () => F.bed(k, fabric)); k.at(x1 - 0.35, 0, z - 1.1, 0, () => F.nightstand(k)); }
    k.at(cx - 0.6, 0, z1 - 1.3, 0, () => { F.table(k, 1, 0.7); k.at(0, 0, -0.6, 0, () => F.chair(k)); });
    k.at(x0 + 0.6, 0, z1 - 0.6, 0, () => F.plant(k, 1));
    return;
  }
  // a flat (apartments, and the floors above shops and cafés): living room at the front, bedroom and kitchen at the back
  k.at(cx, 0, z1 - 2.0, 0, () => F.rug(k, ['#c9b79c', '#8f9fb0', '#b08f8f'][Math.floor(R() * 3)]));
  k.at(cx, 0, z1 - 3.0, 0, () => F.sofa(k, fabric));
  k.at(cx, 0, z1 - 1.9, 0, () => F.table(k, 1.0, 0.55, 0.42));
  k.at(cx, 0, z1 - 0.35, 2, () => F.tv(k));
  k.at(x1 - 1.1, 0, z0 + 1.25, 0, () => F.bed(k, fabric));
  k.at(x1 - 2.25, 0, z0 + 0.35, 0, () => F.nightstand(k));
  k.at(sx1 + 1.6, 0, z0 + 0.35, 0, () => F.kitchen(k, 2.0));
  k.at(sx1 + 1.4, 0, stairZ1 + 0.9, 0, () => { F.table(k, 1.1, 0.8); k.at(-0.75, 0, 0, 1, () => F.chair(k)); k.at(0.75, 0, 0, 3, () => F.chair(k)); });
  k.at(x0 + 0.5, 0, z1 - 0.5, 0, () => F.plant(k, 0.9));
}
