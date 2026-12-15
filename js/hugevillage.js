// The huge village: a big plains village with everything a big village in the blocky game has.
//   · a plaza with a fountain, the meeting bell, market stalls and benches
//   · four long roads lined with about 40 buildings: a house for every villager job (armorer, butcher,
//     cartographer, farmer, fisherman, fletcher, leatherworker, librarian, mason, shepherd, toolsmith,
//     weaponsmith), homes in different woods, two-storey houses and a tavern
//   · a temple with a bell tower (the cleric's place), a watchtower, gardens with beehives, an orchard
//   · farm fields with a barn, scarecrows and hay; animal pens, a chicken coop and a stable
//   · a fishing pond with a dock, a river with a bridge, lamp posts, trees all around and flowers
//   · villagers of every job, an iron golem, cats, a wandering trader and farm animals (in "mobs")
// It uses many block types (js/mcblocks.js). With "Real Minecraft textures" on they show the real pictures.
// Blocks are listed the same way as the other worlds: [x, y, z, texture, sx, sy, sz, turn] · ['fill', …]
import { FLOOR, rad, rng, toWorld, box, fill, stair, fence, torch, houseShell, doorThing, thing, bed } from './bigvillage.js';

const STYLES = {
  oak: { wall: 'planks', frame: 'log', base: 'cobble', roof: 'planks', floor: 'planks' },
  spruce: { wall: 'sprucePlanks', frame: 'spruceLog', base: 'cobble', roof: 'darkOakPlanks', floor: 'sprucePlanks' },
  birch: { wall: 'birchPlanks', frame: 'birchLog', base: 'stoneBricks', roof: 'sprucePlanks', floor: 'birchPlanks' },
  brick: { wall: 'brick', frame: 'darkOakLog', base: 'stoneBricks', roof: 'darkOakPlanks', floor: 'sprucePlanks' },
  stone: { wall: 'stoneBricks', frame: 'cobble', base: 'mossyCobble', roof: 'sprucePlanks', floor: 'smoothStone' },
  acacia: { wall: 'acaciaPlanks', frame: 'acaciaLog', base: 'terracottaOrange', roof: 'acaciaPlanks', floor: 'acaciaPlanks' },
  cherry: { wall: 'cherryPlanks', frame: 'cherryLog', base: 'cobble', roof: 'darkOakPlanks', floor: 'cherryPlanks' },
  white: { wall: 'whiteTerracotta', frame: 'strippedLog', base: 'stoneBricks', roof: 'terracottaBlue', floor: 'birchPlanks' },
};
const HOME_STYLES = ['oak', 'spruce', 'birch', 'oak', 'brick', 'acacia', 'cherry', 'white', 'spruce', 'oak', 'stone'];

// a fence with rails between the posts; gates = cells left open
function fenceLine(b, x0, z0, x1, z1, gates = []) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0)), dx = Math.sign(x1 - x0), dz = Math.sign(z1 - z0);
  const open = (x, z) => gates.some(([gx, gz]) => gx === x && gz === z);
  for (let i = 0; i <= n; i++) {
    const x = x0 + dx * i, z = z0 + dz * i;
    if (open(x, z)) continue;
    fence(b, x, 0, z, 1);
    if (i < n && !open(x + dx, z + dz)) for (const y of [0.35, 0.72]) box(b, x + dx / 2, y, z + dz / 2, 'planks', dx ? 1 : 0.12, 0.15, dz ? 1 : 0.12);
  }
}
const fenceRect = (b, x0, z0, x1, z1, gates) => { fenceLine(b, x0, z0, x1, z0, gates); fenceLine(b, x1, z0, x1, z1, gates); fenceLine(b, x1, z1, x0, z1, gates); fenceLine(b, x0, z1, x0, z0, gates); };
const table = (b, x, z) => { fence(b, x, 0, z, 1); box(b, x, 1, z, 'planks', 0.9, 0.0625, 0.9); };
const pot = (b, x, y, z, flower = '+poppy') => { box(b, x, y, z, 'terracotta', 0.38, 0.38, 0.38); box(b, x, y + 0.3, z, flower, 0.5, 0.5, 0.5); };
const carpet = (b, x0, z0, x1, z1, t) => fill(b, x0, 0, z0, x1, 0, z1, t, 0.0625);
const lantern = (b, x, y, z) => { box(b, x, y, z, 'lantern', 0.4, 0.45, 0.4); };
function tree(b, x0, z0, h, r, log = 'log', leaves = 'leaves') {
  for (let y = 0; y < h; y++) box(b, x0, y, z0, log);
  for (let y = h - 3; y <= h - 2; y++) for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) {
    if (x === 0 && z === 0) continue; if (Math.abs(x) === 2 && Math.abs(z) === 2 && r() < 0.7) continue;
    box(b, x0 + x, y, z0 + z, leaves);
  }
  for (let y = h - 1; y <= h; y++) for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) {
    if (y < h && x === 0 && z === 0) continue; if (Math.abs(x) === 1 && Math.abs(z) === 1 && (y === h || r() < 0.5)) continue;
    box(b, x0 + x, y, z0 + z, leaves);
  }
}
function spruceTree(b, x0, z0, h, r) {
  for (let y = 0; y < h; y++) box(b, x0, y, z0, 'spruceLog');
  for (let y = 2; y <= h; y++) {
    const rr = y === h ? 0 : (h - y) % 2 === 0 ? 2 : 1;
    for (let x = -rr; x <= rr; x++) for (let z = -rr; z <= rr; z++) {
      if ((x === 0 && z === 0 && y < h) || (Math.abs(x) === 2 && Math.abs(z) === 2)) continue;
      box(b, x0 + x, y, z0 + z, 'spruceLeaves');
    }
  }
  box(b, x0, h + 1, z0, 'spruceLeaves');
}

// ---- what goes inside each building (front with the door = +z, door at x = 0) ----
const JOB_BLOCK = {
  armorer: 'blastFurnace', butcher: 'smoker', cartographer: 'cartography', farmer: 'composter', fisherman: 'barrelBlock', fletcher: 'fletching',
  leatherworker: 'cauldron', librarian: 'lectern', mason: 'stonecutter', shepherd: 'loom', toolsmith: 'smithing', weaponsmith: 'grindstone',
};
function furnish(b, kind, W, D, r) {
  const L = -W + 1, R = W - 1, B = -D + 1, F = D - 1;
  const homeBits = () => { bed(b, L, B, 0, ['woolRed', 'woolBlue', 'woolYellow', 'woolGreen', 'woolPink', 'woolLightBlue'][Math.floor(r() * 6)]); box(b, R, 0, B, 'craftingTable'); box(b, R, 0, B + 1, 'barrelBlock'); torch(b, R, 1, B); };
  if (kind === 'home') {
    homeBits();
    if (W >= 3) { table(b, L, F); pot(b, L, 1.0625, F); }
    if (r() < 0.6) carpet(b, -1, -1, 1, 0, ['woolRed', 'woolBrown', 'woolCyan', 'woolOrange'][Math.floor(r() * 4)]);
    if (r() < 0.5) box(b, R, 0, F, 'bookshelf');
  } else if (JOB_BLOCK[kind]) {
    const ws = JOB_BLOCK[kind];
    box(b, 0, 0, B, ws, 1, kind === 'farmer' ? 0.95 : kind === 'librarian' ? 0.9 : 1, 1);
    bed(b, L, B, 0, 'woolWhite');
    torch(b, R, 1, B);
    if (kind === 'librarian') for (let x = L; x <= R; x++) if (x !== 0) for (let y = 0; y < 2; y++) box(b, x, y, B, 'bookshelf');
    if (kind === 'librarian') { table(b, R, F); torch(b, R, 1.0625, F); }
    if (kind === 'armorer') { box(b, R, 0, B, 'cauldron'); box(b, R, 0, F, 'iron', 0.5, 1.6, 0.3); box(b, R, 1.6, F, 'iron', 0.45, 0.45, 0.45); }
    if (kind === 'butcher') { box(b, R, 0, B, 'hayBale'); table(b, R, F); }
    if (kind === 'cartographer') { box(b, R, 0, B, 'bookshelf'); box(b, R, 1, B, 'bookshelf'); table(b, R, F); }
    if (kind === 'farmer') { box(b, R, 0, B, 'hayBale'); box(b, R, 1, B, 'hayBale'); box(b, R, 0, F, 'pumpkin'); }
    if (kind === 'fisherman') { box(b, R, 0, B, 'barrelBlock'); box(b, R, 1, B, 'barrelBlock'); box(b, R, 0, F, 'driedKelp'); }
    if (kind === 'fletcher') { box(b, R, 0, B, 'target'); table(b, R, F); }
    if (kind === 'leatherworker') { carpet(b, -1, -1, 1, 0, 'woolBrown'); box(b, R, 0, B, 'barrelBlock'); }
    if (kind === 'mason') { fill(b, L, 0, F, R, 0, F, 'polishedAndesite', 0.5); box(b, R, 0, B, 'terracottaCyan'); box(b, R, 1, B, 'terracottaYellow'); }
    if (kind === 'shepherd') { for (let i = 0; i < 4; i++) box(b, R, i % 2, B + Math.floor(i / 2), ['woolWhite', 'woolLightBlue', 'woolYellow', 'woolPink'][i]); }
    if (kind === 'toolsmith') { box(b, R, 0, B, 'anvil', 0.75, 0.25, 1); box(b, R, 0.25, B, 'anvil', 0.4, 0.4, 0.6); box(b, R, 0.65, B, 'anvil', 0.6, 0.35, 1); box(b, R, 0, F, 'chest', 0.875, 0.625, 0.875); }
  }
}

// a house on a lot: style + size + what's inside; returns the door's world spot
function house(T, name, kind, at, rot, style, opt = {}) {
  const H = { at, rot }, r = rng(at[0] * 31 + at[2] * 17 + 99);
  const W = opt.W || 3, D = opt.D || 3, h = opt.h || 4;
  const s = houseShell({ W, D, h, ...STYLES[style], windows: [['front', -2], ['front', 2], ['left', 0], ['right', 0], ['back', 0], ...(opt.windows || [])] });
  const b = s.blocks;
  if (opt.upstairs) { // a second floor, with a ladder up through a hole in it
    const y = 4, fl = STYLES[style].floor;
    fill(b, -W + 1, y - 1, -D + 1, W - 1, y - 1, D - 1, fl);
    b.push(['cut', W - 1, y - 1, D - 1]);
    for (let k = 0; k < y; k++) box(b, W - 1, k, D - 0.55, 'ladder', 1, 1, 0.1);
    box(b, -W + 1, y, -D + 1, 'woolBlue', 1, 0.5, 1); box(b, -W + 2, y, -D + 1, 'woolBlue', 1, 0.5, 1); box(b, -W + 1, y + 0.5, -D + 1, 'woolWhite', 0.9, 0.12, 0.8);
    box(b, W - 2, y, -D + 1, 'bookshelf'); box(b, 0, y, -D + 1, 'barrelBlock'); torch(b, W - 2, y + 1, -D + 1);
    carpet(b, -1, -1, 1, 1, 'woolCyan'); b[b.length - 1][2] = y; b[b.length - 1][5] = y;
  }
  furnish(b, kind, W, D, r);
  torch(b, -1, 2, D + 0.56); torch(b, 1, 2, D + 0.56);
  if (r() < 0.5) { pot(b, -2, 0.02, D + 1); pot(b, 2, 0.02, D + 1, '+dandelion'); }
  T.push({ type: 'build', name, at, rot, blocks: expandCuts(b), lights: opt.light ? [[0, h - 0.7, 0, '#ffc070', 1.2, 9]] : undefined });
  T.push(doorThing(name + ' door', H, 0, D));
  return toWorld([0, 0, D + 1], at, rot);
}
// "cut" removes a block a fill made (a ladder hole in a floor)
function expandCuts(b) {
  const cuts = b.filter((e) => e[0] === 'cut'); if (!cuts.length) return b;
  const out = [];
  for (const e of b) {
    if (e[0] === 'cut') continue;
    if (e[0] !== 'fill') { out.push(e); continue; }
    const [, x0, y0, z0, x1, y1, z1, t, h] = e;
    const hit = cuts.some(([, x, y, z]) => x >= Math.min(x0, x1) && x <= Math.max(x0, x1) && y >= Math.min(y0, y1) && y <= Math.max(y0, y1) && z >= Math.min(z0, z1) && z <= Math.max(z0, z1));
    if (!hit) { out.push(e); continue; }
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) {
      if (cuts.some(([, cx, cy, cz]) => cx === x && cy === y && cz === z)) continue;
      out.push(h && h !== 1 ? [x, y, z, t, 1, h, 1] : [x, y, z, t]);
    }
  }
  return out;
}

// the weaponsmith: an open-front stone smithy with a lava basin and a flat roof
function smithy(T, name, at, rot) {
  const b = [], W = 4, D = 3, h = 4;
  fill(b, -W, FLOOR, -D, W, FLOOR, D, 'cobble');
  for (let y = 0; y < h; y++) {
    for (let x = -W; x <= W; x++) box(b, x, y, -D, Math.abs(x) === W ? 'log' : 'cobble');
    for (const x of [-W, W]) box(b, x, y, D, 'log');
    for (let z = -D + 1; z <= D - 1; z++) for (const x of [-W, W]) { if (x === W && z >= 0 && y >= 1 && y <= 2) continue; box(b, x, y, z, y === 0 ? 'cobble' : 'stoneBricks'); }
  }
  fill(b, -W + 1, 3, D, W - 1, 3, D, 'log');
  fill(b, -W, h, -D, W, h, D, 'smoothStone', 0.5);
  fill(b, -3, 0, -2, -2, 0, -2, 'cobble'); box(b, -3, 0, -1, 'cobble'); box(b, -2, 0, -1, 'lava', 1, 0.9, 1);
  box(b, 0, 0, -2, 'furnace'); box(b, 1, 0, -2, 'grindstone', 0.8, 0.8, 0.6); box(b, 2, 0, -2, 'furnace'); box(b, 3, 0, -2, 'chest', 0.875, 0.625, 0.875);
  box(b, -3, 0, 1, 'anvil', 0.75, 0.25, 1); box(b, -3, 0.25, 1, 'anvil', 0.4, 0.4, 0.6); box(b, -3, 0.65, 1, 'anvil', 0.6, 0.35, 1);
  T.push({ type: 'build', name, at, rot, blocks: b, lights: [[-2, 1.2, -1, '#ff8a3a', 1.1, 7]] });
  return toWorld([0, 0, D + 1], at, rot);
}

// the temple: stone bricks, coloured windows, a tall bell tower, the cleric's brewing stand
function temple(T, at, rot) {
  const W = 4, D = 6, h = 7;
  const s = houseShell({ W, D, h, wall: 'stoneBricks', frame: 'chiseledStoneBricks', base: 'cobble', roof: 'deepslateBricks', floor: 'smoothStone',
    windows: [['left', -3, 2, 4], ['left', 0, 2, 4], ['left', 3, 2, 4], ['right', -3, 2, 4], ['right', 0, 2, 4], ['right', 3, 2, 4], ['front', -2, 3, 5], ['front', 2, 3, 5]] });
  const b = s.blocks, colours = ['glassRed', 'glassBlue', 'glassYellow', 'glassPurple', 'glassLime', 'glassOrange'];
  let k = 0; for (const e of b) if (e[3] === 'glass') e[3] = colours[k++ % colours.length];
  // the tower at the back, taller than the roof, with an open belfry
  const TH = 19;
  for (let y = 0; y < TH; y++) for (let x = -2; x <= 2; x++) for (let z = -D - 4; z <= -D; z++) {
    const edge = Math.abs(x) === 2 || z === -D - 4 || z === -D; if (!edge) continue;
    const corner = Math.abs(x) === 2 && (z === -D - 4 || z === -D);
    if (y >= 15 && y <= 17 && !corner) continue; // the belfry openings
    box(b, x, y, z, corner ? 'chiseledStoneBricks' : 'stoneBricks');
  }
  fill(b, -2, TH, -D - 4, 2, TH, -D, 'deepslateBricks', 0.5); fill(b, -1, TH + 0.5, -D - 3, 1, TH + 0.5, -D - 1, 'deepslateBricks', 0.5); box(b, 0, TH + 1, -D - 2, 'deepslateBricks', 1, 1.5, 1);
  fill(b, -1, 14, -D - 3, 1, 14, -D - 1, 'sprucePlanks', 0.5);
  box(b, 0, 16, -D - 2, 'bell', 0.6, 0.6, 0.6); fence(b, 0, 16.6, -D - 2, 2.4);
  // inside: pews, the altar with the brewing stand, candles (torches), carpet
  for (let z = -2; z <= 3; z += 2) for (const x of [-2, -1, 1, 2]) stair(b, x, 0, z, 'sprucePlanks', 's');
  carpet(b, 0, -4, 0, 5, 'woolRed');
  fill(b, -1, 0, -5, 1, 0, -5, 'quartz'); box(b, 0, 1, -5, '+brewingStand', 0.8, 0.8, 0.8); torch(b, -1, 1, -5); torch(b, 1, 1, -5);
  T.push({ type: 'build', name: 'Temple', at, rot, blocks: b, lights: [[0, 5, -2, '#ffd9a0', 1.4, 14]] });
  T.push(doorThing('Temple door', { at, rot }, 0, D));
  return toWorld([0, 0, D + 1], at, rot);
}

// the plaza: fountain, bell, stalls, benches
function plaza(T) {
  const b = [], r = rng(3);
  for (let x = -13; x <= 13; x++) for (let z = -13; z <= 13; z++) {
    const d = Math.hypot(x, z); if (d > 13.2) continue;
    box(b, x, FLOOR, z, d > 12 ? 'stoneBricks' : (x + z) % 2 === 0 ? 'polishedAndesite' : r() < 0.15 ? 'cobble' : 'stoneBricks');
  }
  T.push({ type: 'build', name: 'Plaza', at: [0, 0, 0], rot: 0, blocks: b });
  const f = [];
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
    const edge = Math.abs(x) === 3 || Math.abs(z) === 3;
    if (edge) box(f, x, 0, z, 'stoneBricks', 1, 0.75, 1); else box(f, x, -0.2, z, 'water', 1, 0.8, 1);
  }
  for (let y = 0; y < 3; y++) box(f, 0, y, 0, y === 2 ? 'chiseledStoneBricks' : 'stoneBricks');
  fill(f, -1, 3, -1, 1, 3, 1, 'smoothStone', 0.5); box(f, 0, 3.5, 0, 'water', 0.9, 0.4, 0.9);
  for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) box(f, x, 0.6, z, 'water', 0.3, 2.8, 0.3);
  T.push({ type: 'build', name: 'Fountain', at: [0, 0, 0], rot: 0, blocks: f });
  // the meeting bell
  const st = []; fence(st, -1, 0, 0, 3); fence(st, 1, 0, 0, 3); box(st, 0, 2.6, 0, 'log', 2.2, 0.25, 0.25);
  T.push({ type: 'build', name: 'Bell stand', at: [7, 0, -7], rot: rad(45), blocks: st });
  T.push({ type: 'build', name: 'Bell', at: [7, 2.6, -7], rot: rad(45), blocks: [[0, -0.15, 0, 'iron', 0.12, 0.15, 0.12], [0, -0.6, 0, 'bell', 0.5, 0.45, 0.5], [0, -0.72, 0, 'bell', 0.64, 0.14, 0.64], [0, -0.38, 0, 'bell', 0.36, 0.1, 0.36]] });
  // market stalls with striped awnings
  const goods = [['melon', 'pumpkin'], ['hayBale', '+carrots'], ['woolLightBlue', 'woolPink'], ['bookshelf', 'barrelBlock'], ['honeycomb', 'beeNest']];
  [[-8, -6, 45, 'woolRed'], [-8, 6, 135, 'woolYellow'], [8, 7, -135, 'woolBlue'], [-10, 0, 90, 'woolLime'], [10, 1, -90, 'woolOrange']].forEach(([x, z, turn, cloth], i) => {
    const s = [];
    for (const [px, pz] of [[-1, -0.5], [1, -0.5], [-1, 0.9], [1, 0.9]]) fence(s, px, 0, pz, 2.4);
    for (let k = -1; k <= 1; k++) box(s, k, 2.4, 0.2, k === 0 ? 'woolWhite' : cloth, 1, 0.15, 2.2);
    box(s, 0, 0, -0.3, 'sprucePlanks', 2.6, 0.9, 0.7);
    const [g1, g2] = goods[i % goods.length];
    box(s, -0.6, 0.9, -0.3, g1, 0.5, 0.5, 0.5); box(s, 0.6, 0.9, -0.3, g2, 0.5, 0.5, 0.5);
    box(s, 1.6, 0, 0.4, 'barrelBlock');
    T.push({ type: 'build', name: 'Market stall ' + (i + 1), at: [x, 0, z], rot: rad(turn), blocks: s });
  });
  // benches (stairs) facing the fountain
  const bn = [];
  for (const [x, z, up] of [[-6, -1, 'w'], [-6, 0, 'w'], [-6, 1, 'w'], [6, -1, 'e'], [6, 0, 'e'], [6, 1, 'e'], [-1, 6, 's'], [0, 6, 's'], [1, 6, 's']]) stair(bn, x, 0.02, z, 'sprucePlanks', up);
  T.push({ type: 'build', name: 'Benches', at: [0, 0, 0], rot: 0, blocks: bn });
}

function roads(T, doorPaths) {
  const b = [], r = rng(11);
  const cell = (x, z) => box(b, x, FLOOR, z, r() < 0.12 ? 'gravel' : 'path');
  for (let d = 13; d <= 84; d++) for (let w = -1; w <= 1; w++) { cell(d, w); cell(-d, w); cell(w, d); cell(w, -d); }
  for (let d = 95; d <= 104; d++) for (let w = -1; w <= 1; w++) cell(d, w); // the road goes on past the bridge
  for (const [x, z] of doorPaths) box(b, x, FLOOR, z, 'path');
  T.push({ type: 'build', name: 'Roads', at: [0, 0, 0], rot: 0, blocks: b });
}

function farms(T) {
  const crops = ['+wheat', '+carrots', '+potatoes', '+beetroots', 'pumpkinPatch', '+wheat', 'melonPatch', '+wheat', '+carrots'];
  let i = 0;
  for (const cx of [28, 44, 60]) for (const cz of [-28, -44, -60]) {
    const b = [], crop = crops[i++];
    for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) {
      if (x === 0) { box(b, x, FLOOR, z, 'water', 1, 1, 1); continue; }
      if (crop === 'pumpkinPatch' || crop === 'melonPatch') {
        box(b, x, FLOOR, z, 'dirt');
        if ((x + z) % 2 === 0) box(b, x, 0.02, z, crop === 'pumpkinPatch' ? 'pumpkin' : 'melon', 0.9, 0.9, 0.9);
        else box(b, x, 0.02, z, '+tallGrass', 0.6, 0.6, 0.6);
        continue;
      }
      box(b, x, FLOOR, z, 'farmland', 1, 1, 1);
      box(b, x, 0.02, z, crop, 1, 0.9, 1);
    }
    for (let x = -5; x <= 5; x++) for (const z of [-5, 5]) box(b, x, FLOOR + 0.5, z, 'log', 1, 1, 1, 90);
    for (let z = -4; z <= 4; z++) for (const x of [-5, 5]) box(b, x, FLOOR + 0.5, z, 'log');
    T.push({ type: 'build', name: 'Field ' + i, at: [cx, 0, cz], rot: 0, blocks: b });
  }
  // scarecrows: a fence post, hay body, pumpkin head, stick arms
  [[36, -36], [52, -52], [36, -52]].forEach(([x, z], k) => {
    const s = []; fence(s, 0, 0, 0, 1); box(s, 0, 1, 0, 'hayBale', 0.8, 0.9, 0.5); box(s, 0, 1.9, 0, 'pumpkin', 0.7, 0.7, 0.7); box(s, 0, 1.5, 0, 'planks', 1.8, 0.12, 0.12);
    T.push({ type: 'build', name: 'Scarecrow ' + (k + 1), at: [x, 0, z], rot: rad(180), blocks: s });
  });
  // the barn, hay stacks and composters
  const H = { at: [76, 0, -44], rot: -Math.PI / 2 };
  const s = houseShell({ W: 5, D: 4, h: 5, ...STYLES.spruce, windows: [['left', 0], ['right', 0], ['back', -2], ['back', 2]] });
  for (let x = -4; x <= 4; x++) for (let y = 0; y < (Math.abs(x) > 2 ? 2 : 1); y++) box(s.blocks, x, y, -3, 'hayBale');
  box(s.blocks, 3, 0, 2, 'composter', 1, 0.95, 1); box(s.blocks, -3, 0, 2, 'barrelBlock');
  T.push({ type: 'build', name: 'Barn', at: H.at, rot: H.rot, blocks: s.blocks });
  T.push(doorThing('Barn door', H, 0, 4));
  const hay = [];
  for (const [x, z, n] of [[0, 0, 3], [1, 0, 2], [0, 1, 2], [1, 1, 1], [3, -4, 2], [4, -4, 1]]) for (let y = 0; y < n; y++) box(hay, x, y, z, 'hayBale');
  box(hay, -2, 0, 3, 'composter', 1, 0.95, 1); box(hay, -3, 0, 3, 'composter', 1, 0.95, 1);
  T.push({ type: 'build', name: 'Hay stacks', at: [68, 0, -22], rot: 0, blocks: hay });
}

function pens(T, mobs) {
  // cows
  const c = []; fenceRect(c, -6, -5, 6, 5, [[0, 5]]); box(c, 4, 0, -3, 'hayBale'); box(c, -4, 0, -3, 'cauldron');
  T.push({ type: 'build', name: 'Cow pen', at: [-32, 0, 30], rot: 0, blocks: c });
  mobs.push(['Cow', [-34, 0, 29], 40], ['Cow', [-29, 0, 32], -60], ['Mooshroom', [-31, 0, 27], 150]);
  // sheep
  const s = []; fenceRect(s, -5, -5, 5, 5, [[0, 5]]);
  T.push({ type: 'build', name: 'Sheep pen', at: [-52, 0, 30], rot: 0, blocks: s });
  mobs.push(['Sheep', [-53, 0, 29], 20], ['Sheep', [-50, 0, 32], -90], ['Sheep', [-54, 0, 33], 200]);
  // pigs, in mud
  const p = []; fenceRect(p, -4, -4, 4, 4, [[0, -4]]); fill(p, -3, FLOOR, -3, 3, FLOOR, 3, 'mud'); box(p, 2, 0, 2, 'cauldron');
  T.push({ type: 'build', name: 'Pig pen', at: [-32, 0, 52], rot: 0, blocks: p });
  mobs.push(['Pig', [-33, 0, 51], 70], ['Pig', [-30, 0, 53], -120]);
  // chicken coop and run
  const co = []; fenceRect(co, -4, -4, 4, 4, [[0, -4]]);
  fill(co, 1, 0, 1, 3, 1, 3, 'sprucePlanks'); fill(co, 1, 2, 1, 3, 2, 3, 'hayBale', 0.5); box(co, 2, 0, 0.9, 'sprucePlanks', 0.8, 0.9, 0.1);
  T.push({ type: 'build', name: 'Chicken coop', at: [-52, 0, 52], rot: 0, blocks: co });
  mobs.push(['Chicken', [-53, 0, 51], 30], ['Chicken', [-51, 0, 49], -40], ['Chicken', [-54, 0, 49], 120]);
  // the stable: three open stalls under a roof, with hay and water
  const st = [];
  for (let x = -6; x <= 6; x += 3) { for (let y = 0; y < 3; y++) { box(st, x, y, -2, 'spruceLog'); box(st, x, y, 2, 'spruceLog'); } }
  for (let x = -6; x <= 6; x++) { box(st, x, 0, -2, 'sprucePlanks', 1, 1.2, 0.3); }
  for (let x = -6; x <= 6; x++) for (let z = -3; z <= 3; z++) box(st, x, 3, z, 'sprucePlanks', 1, 0.5, 1);
  for (const x of [-4.5, -1.5, 1.5, 4.5]) { box(st, x, 0, -1.4, 'hayBale', 1, 0.5, 0.6); box(st, x + 0.8, 0, -1.4, 'cauldron', 0.6, 0.6, 0.6); }
  T.push({ type: 'build', name: 'Stable', at: [-70, 0, 42], rot: rad(90), blocks: st });
  mobs.push(['horse', [-69, 0, 40], 90]);
}

function pond(T, mobs) {
  const b = [], cx = 42, cz = 34, rx = 10, rz = 7;
  for (let x = -rx - 1; x <= rx + 1; x++) for (let z = -rz - 1; z <= rz + 1; z++) {
    const d = (x * x) / (rx * rx) + (z * z) / (rz * rz);
    if (d <= 1) { box(b, x, FLOOR, z, 'water', 1, 1, 1); if (((x * 7 + z * 3) & 15) === 0) box(b, x, 0.035, z, 'lilyPad', 0.8, 0.02, 0.8); }
    else if (d <= 1.35) box(b, x, FLOOR, z, 'sand');
  }
  for (const [x, z] of [[-9, 3], [8, -4], [-6, -6], [9, 4]]) for (let y = 0; y < 2; y++) box(b, x, y, z, '+sugarCane');
  T.push({ type: 'build', name: 'Pond', at: [cx, 0, cz], rot: 0, blocks: b });
  // the fishing dock
  const d = [];
  for (let z = 0; z <= 6; z++) box(d, 0, -0.1, z, 'sprucePlanks', 2, 0.25, 1);
  for (const z of [0, 3, 6]) for (const x of [-1, 1]) box(d, x, -0.9, z, 'spruceLog', 0.3, 1.3, 0.3);
  box(d, 0.5, 0.15, 6, 'barrelBlock', 0.8, 0.8, 0.8);
  T.push({ type: 'build', name: 'Dock', at: [cx, 0, cz - rz - 1], rot: 0, blocks: d });
  // a little boat at the dock
  const bt = [];
  box(bt, 0, 0, 0, 'planks', 1.2, 0.15, 2.4); for (const x of [-0.6, 0.6]) box(bt, x, 0.15, 0, 'planks', 0.12, 0.35, 2.4); for (const z of [-1.2, 1.2]) box(bt, 0, 0.15, z, 'planks', 1.2, 0.35, 0.12);
  T.push({ type: 'build', name: 'Boat', at: [cx + 2.4, -0.05, cz - rz + 4], rot: 0.2, blocks: bt });
}

function river(T) {
  const b = [];
  for (let z = -125; z <= 125; z++) {
    const off = Math.round(Math.sin(z / 14) * 2);
    for (let x = 86; x <= 93; x++) {
      const xx = x + off;
      box(b, xx, FLOOR, z, x === 86 || x === 93 ? 'sand' : 'water');
    }
  }
  T.push({ type: 'build', name: 'River', at: [0, 0, 0], rot: 0, blocks: b });
  const br = [];
  for (let x = 83; x <= 96; x++) {
    const up = x <= 85 || x >= 94 ? 0.15 : 0.6;
    box(br, x, up - 0.1, 0, 'sprucePlanks', 1, 0.25, 3);
    for (const z of [-1.4, 1.4]) { if ((x & 1) === 0) fence(br, x, up + 0.15, z, 1); box(br, x, up + 0.85, z, 'planks', 1, 0.12, 0.12); }
  }
  T.push({ type: 'build', name: 'Bridge', at: [0, 0, 0], rot: 0, blocks: br });
}

function watchtower(T) {
  const b = [];
  for (let y = 0; y < 12; y++) for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) {
    const edge = Math.abs(x) === 2 || Math.abs(z) === 2; if (!edge) continue;
    if (z === 2 && x === 0 && y < 2) continue; // the door gap
    if (y % 4 === 2 && Math.abs(x) + Math.abs(z) === 2 && !(x === 0 && z === 2)) continue; // arrow slits
    box(b, x, y, z, Math.abs(x) === 2 && Math.abs(z) === 2 ? 'spruceLog' : y % 5 === 0 ? 'mossyCobble' : 'cobble');
  }
  for (let y = 0; y < 12; y++) box(b, 0, y, -1.45, 'ladder', 1, 1, 0.1);
  fill(b, -3, 12, -3, 3, 12, 3, 'sprucePlanks', 0.5);
  for (let x = -3; x <= 3; x++) for (const z of [-3, 3]) fence(b, x, 12.5, z, 1);
  for (let z = -2; z <= 2; z++) for (const x of [-3, 3]) fence(b, x, 12.5, z, 1);
  for (const [x, z] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) { fence(b, x, 13.5, z, 1.5); }
  fill(b, -3, 15, -3, 3, 15, 3, 'darkOakPlanks', 0.4);
  lantern(b, 0, 13.6, 0);
  T.push({ type: 'build', name: 'Watchtower', at: [-72, 0, -70], rot: 0, blocks: b, lights: [[0, 14, 0, '#ffbe55', 1, 9]] });
}

function gardens(T) {
  const b = [], r = rng(21), flowers = ['+poppy', '+dandelion', '+cornflower', '+redTulip', '+orangeTulip', '+whiteTulip', '+pinkTulip', '+allium', '+blueOrchid', '+oxeye', '+azure'];
  for (let i = 0; i < 4; i++) {
    const x0 = -64 + i * 8, z0 = -24;
    fill(b, x0, FLOOR, z0, x0 + 5, FLOOR, z0 - 3, 'dirt');
    for (let x = x0; x <= x0 + 5; x++) for (let z = z0 - 3; z <= z0; z++) box(b, x, 0.02, z, flowers[Math.floor(r() * flowers.length)], 1, 1, 1);
    for (let x = x0 - 1; x <= x0 + 6; x++) for (const z of [z0 + 1, z0 - 4]) box(b, x, FLOOR, z, 'stoneBricks');
  }
  T.push({ type: 'build', name: 'Flower gardens', at: [0, 0, 0], rot: 0, blocks: b });
  const hv = [];
  for (const [x, z] of [[0, 0], [2, 0], [4, 0]]) { box(hv, x, 0, z, 'beehive'); }
  for (let y = 0; y < 2; y++) box(hv, 6, y, 0, '+sunflower');
  T.push({ type: 'build', name: 'Beehives', at: [-62, 0, -31], rot: 0, blocks: hv });
}

function trees(T) {
  const b = [], r = rng(42);
  // a forest all around
  for (let i = 0; i < 130; i++) {
    const a = r() * Math.PI * 2, d = 100 + r() * 30;
    const x = Math.round(Math.cos(a) * d), z = Math.round(Math.sin(a) * d);
    if (x > 80 && x < 100) continue; // not in the river
    const k = r();
    if (k < 0.3) spruceTree(b, x, z, 6 + Math.floor(r() * 4), r);
    else if (k < 0.5) tree(b, x, z, 5 + Math.floor(r() * 2), r, 'birchLog', 'birchLeaves');
    else tree(b, x, z, 4 + Math.floor(r() * 3), r);
  }
  T.push({ type: 'build', name: 'Forest', at: [0, 0, 0], rot: 0, blocks: b });
  // an orchard of cherry and birch trees, and trees between the houses
  const o = [];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const x = -32 - i * 8, z = -60 - j * 8 + (i % 2) * 3;
    if ((i + j) % 2) tree(o, x, z, 5, r, 'cherryLog', 'cherryLeaves'); else tree(o, x, z, 5, r, 'birchLog', 'birchLeaves');
  }
  for (const [x, z] of [[22, 20], [62, 18], [70, 60], [24, 70], [-22, 74], [-75, 20], [-20, -20], [20, -20], [-76, -40], [55, 70], [80, -80], [-80, 80]]) tree(o, x, z, 5, r);
  T.push({ type: 'build', name: 'Orchard and trees', at: [0, 0, 0], rot: 0, blocks: o });
}

function campfire(T) {
  const b = [];
  for (const t of [0, 90]) box(b, 0, 0, 0, 'campfireLog', 1, 0.3, 0.3, t);
  box(b, 0, 0.3, 0, 'glowstone', 0.35, 0.25, 0.35); box(b, 0, 0.25, 0, '+torch', 0.7, 0.7, 0.7);
  for (const [x, z, t] of [[-2.2, 0, 90], [2.2, 0, 90], [0, 2.2, 0], [0, -2.2, 0]]) box(b, x, 0, z, 'spruceLog', 1.8, 0.5, 0.5, t);
  T.push({ type: 'build', name: 'Campfire', at: [64, 0, 52], rot: 0, blocks: b, lights: [[0, 0.8, 0, '#ff9a40', 1.1, 8]] });
}

function lamps(T) {
  let n = 0;
  for (const d of [16, 30, 44, 58, 72]) for (const [x, z] of [[d, 2.6], [-d, -2.6], [2.6, -d], [-2.6, d]]) {
    const b = []; fence(b, 0, 0, 0, 3); box(b, 0, 3, 0, 'darkOakPlanks', 0.9, 0.2, 0.9); lantern(b, 0, 2.45, 0); fence(b, 0, 2.85, 0, 0.15);
    T.push({ type: 'build', name: 'Lamp post ' + (++n), at: [x, 0, z], rot: 0, blocks: b, lights: d <= 16 ? [[0, 2.6, 0, '#ffbe55', 1, 9]] : undefined });
  }
  for (const [x, z] of [[11, 11], [-11, 11], [11, -11], [-11, -11]]) {
    const b = []; fence(b, 0, 0, 0, 3); box(b, 0, 3, 0, 'woolWhite', 0.8, 0.8, 0.8); for (const [tx, tz] of [[0.55, 0], [-0.55, 0], [0, 0.55], [0, -0.55]]) torch(b, tx, 3.1, tz);
    T.push({ type: 'build', name: 'Plaza lamp ' + (++n), at: [x, 0, z], rot: 0, blocks: b, lights: [[0, 3.4, 0, '#ffbe55', 1, 10]] });
  }
}

export function hugeVillage() {
  const T = [], mobs = [], doorPaths = [];
  plaza(T);
  // the lots along the four roads: [road, side, distance] → what stands there
  const LOTS = {
    'E-': ['tavern', 'toolsmith', 'farmer', 'home', 'home'], 'E+': ['big', 'home', 'fisherman', 'home', 'fletcher'],
    'W-': ['librarian', 'cartographer', 'home', 'mason', 'home'], 'W+': ['big', 'butcher', 'shepherd', 'leatherworker', 'home'],
    'N-': ['home', 'home', 'armorer', 'home', 'home'], 'N+': ['weaponsmith', 'home', 'home', 'big', 'home'],
    'S-': ['home', 'home', 'big', 'home', 'home'], 'S+': ['home', 'big', 'home', 'home', 'home'],
  };
  const jobs = [];
  let homeN = 0, styleN = 0;
  for (const [key, kinds] of Object.entries(LOTS)) {
    const road = key[0], side = key[1] === '+' ? 1 : -1;
    kinds.forEach((kind, i) => {
      const d = 20 + i * 14;
      let at, rot;
      if (road === 'E' || road === 'W') { at = [(road === 'E' ? 1 : -1) * d, 0, side * 9]; rot = side < 0 ? 0 : Math.PI; }
      else { at = [side * 9, 0, (road === 'S' ? 1 : -1) * d]; rot = side < 0 ? Math.PI / 2 : -Math.PI / 2; }
      const style = kind === 'librarian' ? 'brick' : kind === 'mason' ? 'stone' : kind === 'armorer' ? 'stone' : HOME_STYLES[styleN++ % HOME_STYLES.length];
      let door;
      if (kind === 'weaponsmith') door = smithy(T, 'Weaponsmith', at, rot);
      else if (kind === 'tavern') door = house(T, 'Tavern', 'home', at, rot, 'spruce', { W: 4, D: 4, h: 7, upstairs: true, light: true, windows: [['front', -3, 4, 5], ['front', 3, 4, 5], ['left', -2, 4, 5], ['right', -2, 4, 5]] });
      else if (kind === 'big') door = house(T, 'Big house ' + (++homeN), 'home', at, rot, style, { W: 4, D: 3, h: 7, upstairs: true, windows: [['front', -3, 4, 5], ['front', 3, 4, 5], ['back', -2, 4, 5]] });
      else if (kind === 'home') door = house(T, 'House ' + (++homeN), 'home', at, rot, style, { W: i % 2 ? 3 : 2, D: i % 3 ? 3 : 2 });
      else door = house(T, kind[0].toUpperCase() + kind.slice(1) + "'s house", kind, at, rot, style, { W: kind === 'librarian' ? 4 : 3, D: 3, h: kind === 'librarian' ? 5 : 4, light: kind === 'librarian' });
      if (kind !== 'home' && kind !== 'big' && kind !== 'tavern') jobs.push([kind, door, rot]);
      // a path from the door to the road
      const dir = [Math.sin(rot), Math.cos(rot)];
      for (let k = 0; k < 10; k++) {
        const x = Math.round(door[0] + dir[0] * k), z = Math.round(door[2] + dir[1] * k);
        if ((road === 'E' || road === 'W') ? Math.abs(z) <= 1 : Math.abs(x) <= 1) break;
        doorPaths.push([x, z]);
      }
    });
  }
  const templeDoor = temple(T, [-40, 0, -40], 0);
  for (let z = Math.round(templeDoor[2]); z <= -2; z++) doorPaths.push([-40, z]);
  roads(T, doorPaths);
  farms(T);
  pens(T, mobs);
  pond(T, mobs);
  river(T);
  watchtower(T);
  gardens(T);
  campfire(T);
  lamps(T);
  trees(T);
  // villagers at their work places, and the rest of the village people
  for (const [job, door, rot] of jobs) mobs.push(['job:' + job, [door[0] + Math.sin(rot) * 1.5, 0, door[2] + Math.cos(rot) * 1.5], (rot * 180) / Math.PI]);
  mobs.push(['job:cleric', [-40, 0, -31], 0], ['job:nitwit', [4, 0, 5], 200], ['job:unskilled', [-5, 0, 4], 130],
    ['Wandering trader', [-6, 0, -9], 30], ['Iron golem', [9, 0, 2], -100], ['Tabby cat', [3, 0, 8], 160], ['Tuxedo cat', [-12, 0, -3], 60],
    ['Wolf', [-70, 0, -64], 40]);
  // flowers and tall grass where nothing stands
  const used = new Set(), mark = (x, z) => used.add(Math.round(x) + ',' + Math.round(z));
  for (const t of T) for (const e of t.blocks) {
    const cells = [];
    if (e[0] === 'fill') { for (let x = Math.min(e[1], e[4]); x <= Math.max(e[1], e[4]); x++) for (let z = Math.min(e[3], e[6]); z <= Math.max(e[3], e[6]); z++) cells.push([x, e[2], z, 1, 1]); }
    else cells.push([e[0], e[1], e[2], e[4] || 1, e[6] || 1]);
    for (const [x, y, z, sx, sz] of cells) {
      if (y > 1.5) continue;
      const w = toWorld([x, y, z], t.at, t.rot || 0);
      for (let dx = -(sx - 1) / 2; dx <= (sx - 1) / 2 + 0.01; dx++) for (let dz = -(sz - 1) / 2; dz <= (sz - 1) / 2 + 0.01; dz++) mark(w[0] + dx, w[2] + dz);
    }
  }
  const fl = [], r = rng(5), kinds = ['+tallGrass', '+tallGrass', '+tallGrass', '+tallGrass', '+fern', '+poppy', '+dandelion', '+cornflower', '+oxeye', '+azure', '+allium', '+redTulip'];
  for (let i = 0; i < 2600; i++) {
    const x = Math.round((r() - 0.5) * 220), z = Math.round((r() - 0.5) * 220);
    if (used.has(x + ',' + z) || (x > 80 && x < 100) || (Math.abs(x) < 3 || Math.abs(z) < 3)) continue;
    box(fl, x, 0, z, kinds[Math.floor(r() * kinds.length)]);
  }
  T.push({ type: 'build', name: 'Flowers and grass', at: [0, 0, 0], rot: 0, blocks: fl });
  return { things: T, mobs, time: 10, camera: { edit: [70, 55, 95], target: [0, 0, 0], shot: [18, 7, 34], look: [0, 2, 0] } };
}
