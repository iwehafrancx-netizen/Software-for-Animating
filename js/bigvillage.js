// The big village: a plains village like the blocky game's own, with houses you can walk into.
// Houses have a cobblestone bottom row, log corners, plank walls, glass panes and stair roofs.
// Doors, chests and the bell are separate things, so they can be opened, carried or animated.
//
// Floors sit 0.02 above the grass, so characters standing at height 0 walk straight in and out.
// Every build lists its blocks the same way as worlds.js:
//   [x, y, z, texture, sx, sy, sz, turn]  ·  ['fill', x0, y0, z0, x1, y1, z1, texture, height]
// A texture starting with "+" is a plant (two crossed pictures): flowers, grass, crops, torches.

const FLOOR = -0.98; // a floor block's bottom: its top is 0.02, just above the grass

// ---- small helpers ----
const rad = (deg) => deg * Math.PI / 180;
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
// where a point inside a turned build ends up in the world
function toWorld([x, y, z], at, rot) {
  const c = Math.cos(rot), s = Math.sin(rot);
  return [at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c];
}
const box = (b, x, y, z, t, sx = 1, sy = 1, sz = 1, turn = 0) => b.push(turn ? [x, y, z, t, sx, sy, sz, turn] : sx === 1 && sy === 1 && sz === 1 ? [x, y, z, t] : [x, y, z, t, sx, sy, sz]);
const fill = (b, x0, y0, z0, x1, y1, z1, t, h) => b.push(h ? ['fill', x0, y0, z0, x1, y1, z1, t, h] : ['fill', x0, y0, z0, x1, y1, z1, t]);
// a stair block, rising toward "up": 'n' (−z), 's' (+z), 'e' (+x), 'w' (−x)
function stair(b, x, y, z, t, up) {
  box(b, x, y, z, t, 1, 0.5, 1);
  const o = { n: [0, -0.25, 1, 0.5], s: [0, 0.25, 1, 0.5], e: [0.25, 0, 0.5, 1], w: [-0.25, 0, 0.5, 1] }[up];
  box(b, x + o[0], y + 0.5, z + o[1], t, o[2], 0.5, o[3]);
}
const fence = (b, x, y, z, h = 1) => box(b, x, y, z, 'planks', 0.25, h, 0.25);
const pane = (b, x, y, z, alongX) => box(b, x, y, z, 'glass', alongX ? 1 : 0.125, 1, alongX ? 0.125 : 1);
const torch = (b, x, y, z) => box(b, x, y, z, '+torch', 1, 1, 1);

// ---- a house ----
// Walls run from x = −W..W and z = −D..D (the outside ring). The front (with the door) is +z.
// h = wall height in blocks (the room is h blocks tall inside). Returns the blocks plus where the door goes.
function houseShell({ W = 3, D = 3, h = 4, wall = 'planks', frame = 'log', base = 'cobble', roof = 'planks', floor = 'planks',
  windows = [], doorX = 0, back = true } = {}) {
  const b = [];
  fill(b, -W, FLOOR, -D, W, FLOOR, D, floor);
  const isWin = (side, k, y) => windows.some(([s, kk, y0 = 1, y1 = 2]) => s === side && kk === k && y >= y0 && y <= y1);
  for (let y = 0; y < h; y++) {
    for (let x = -W; x <= W; x++) for (const z of [-D, D]) {
      if (z === -D && !back) continue;
      const corner = Math.abs(x) === W;
      if (z === D && x === doorX && y <= 1) continue; // the doorway
      const side = z === D ? 'front' : 'back';
      if (!corner && isWin(side, x, y)) { pane(b, x, y, z, true); continue; }
      box(b, x, y, z, corner ? frame : y === 0 ? base : wall);
    }
    for (let z = -D + 1; z <= D - 1; z++) for (const x of [-W, W]) {
      const side = x === W ? 'right' : 'left';
      if (isWin(side, z, y)) { pane(b, x, y, z, false); continue; }
      box(b, x, y, z, y === 0 ? base : wall);
    }
  }
  // log beams along the top of the walls, then the ceiling
  for (let x = -W; x <= W; x++) for (const z of [-D, D]) box(b, x, h, z, frame);
  for (let z = -D + 1; z <= D - 1; z++) for (const x of [-W, W]) box(b, x, h, z, frame);
  fill(b, -W + 1, h, -D + 1, W - 1, h, D - 1, floor);
  // a gable roof of stairs, the ridge running along x, with a block of overhang all round
  for (let k = 0; ; k++) {
    const r = D + 1 - k, y = h + k;
    if (r < 0) break;
    if (r === 0) { for (let x = -W - 1; x <= W + 1; x++) box(b, x, y, 0, roof, 1, 0.5, 1); break; }
    for (let x = -W - 1; x <= W + 1; x++) { stair(b, x, y, r, roof, 'n'); stair(b, x, y, -r, roof, 's'); }
    // the triangle walls at both ends
    if (k >= 1) for (let z = -r + 1; z <= r - 1; z++) for (const x of [-W, W]) box(b, x, y, z, wall);
  }
  return { blocks: b, door: [doorX, D] };
}
// a door is its own thing turning on its hinge, so it can open (add 90° to its turn)
function doorThing(name, house, doorX, D) {
  const at = toWorld([doorX - 0.5, 0, D + 0.41], house.at, house.rot);
  return { type: 'build', name, at, rot: house.rot, blocks: [[0.5, 0, 0, 'doorBottom', 1, 1, 0.1875], [0.5, 1, 0, 'doorTop', 1, 1, 0.1875]] };
}
function thing(name, house, local, blocks, turn = 0, lights) {
  const t = { type: 'build', name, at: toWorld(local, house.at, house.rot), rot: house.rot + rad(turn), blocks };
  if (lights) t.lights = lights;
  return t;
}
const bed = (b, x, z, turn = 0, color = 'woolRed') => { // a bed two blocks long; the pillow end at x (turn 0 = foot toward +x)
  const c = Math.cos(rad(turn)), s = Math.sin(rad(turn));
  const fx = x + c, fz = z - s;
  box(b, fx, 0, fz, color, 1, 0.5625, 1);
  box(b, x, 0, z, color, 1, 0.4375, 1);
  box(b, x - c * 0.1, 0.4375, z + s * 0.1, 'woolWhite', Math.abs(c) > 0.5 ? 0.7 : 0.9, 0.125, Math.abs(c) > 0.5 ? 0.9 : 0.7);
};

// ---- the pieces of the village ----
function steveHouse(T) {
  // Steve's home: big enough inside for a camera. The door faces the main road.
  const H = { at: [12, 0, 9], rot: Math.PI };
  const s = houseShell({ W: 4, D: 3, h: 4, windows: [['front', -2], ['front', 2], ['back', -2], ['back', 2], ['left', 0], ['right', 0]] });
  const b = s.blocks;
  // inside: bed in the back corner, crafting table and furnace on the right wall, bookshelf, carpet, torches
  bed(b, -3, -2, 0);                                     // pillow against the left wall, foot toward the middle
  box(b, 3, 0, -2, 'craftingTable', 1, 1, 1, 0);
  box(b, 3, 0, -1, 'furnace', 1, 1, 1, -90);            // furnace mouth faces the room
  box(b, 3, 0, 1, 'barrelBlock');
  for (let y = 0; y < 2; y++) box(b, -3, y, 2, 'bookshelf');
  box(b, -3, 2, 2, 'bookshelf');
  fill(b, -1, 0, -1, 1, 0, 1, 'woolRed', 0.0625);       // a red carpet in the middle
  box(b, -3, 0, 0, 'planks', 0.25, 1, 0.25);             // a small table: fence post + pressure plate
  box(b, -3, 1, 0, 'planks', 0.9, 0.0625, 0.9);
  torch(b, -3, 1.0625, 0);
  torch(b, 3, 1, -2);                                    // on the crafting table
  box(b, 0, 3.4, 0, 'lantern', 0.4, 0.45, 0.4);          // a lantern hanging from the ceiling
  fence(b, 0, 3.85, 0, 0.15);
  // outside: torches by the door
  torch(b, -1, 2, 3.56); torch(b, 1, 2, 3.56);
  T.push({ type: 'build', name: "Steve's house", at: H.at, rot: H.rot, blocks: b, lights: [[0, 3, 0, '#ffc070', 1.4, 9]] });
  T.push(doorThing("Steve's door", H, 0, 3));
  // the chest (Noob finds a cookie here) and its lid, which opens upward
  T.push(thing("Steve's chest", H, [1, 0, -2], [[0, 0, 0, 'chest', 0.875, 0.625, 0.875]]));
  T.push(thing("Steve's chest lid", H, [1, 0.625, -2.4375], [[0, 0, 0.4375, 'chestLid', 0.875, 0.3125, 0.875]]));
}
function smallHouse(T, name, at, rot, opt = {}, inside = 'bed') {
  const H = { at, rot };
  const W = opt.W || 3, D = opt.D || 3;
  const s = houseShell({ W, D, h: 4, windows: [['front', -2], ['front', 2], ['left', 0], ['right', 0], ['back', 0]], ...opt });
  const b = s.blocks;
  if (inside === 'bed') { bed(b, -W + 1, -D + 1, 0, opt.bedColor); box(b, W - 1, 0, -D + 1, 'craftingTable'); box(b, W - 1, 0, -D + 2, 'barrelBlock'); torch(b, W - 1, 1, -D + 1); }
  if (inside === 'farmer') { box(b, W - 1, 0, -D + 1, 'composter', 1, 0.95, 1); box(b, -W + 1, 0, -D + 1, 'hayBale'); bed(b, -W + 1, D - 1, 0, 'woolYellow'); }
  if (inside === 'cartographer') { box(b, 0, 0, -D + 1, 'cartography'); bed(b, -W + 1, -D + 1, 0, 'woolBlue'); }
  torch(b, -1, 2, D + 0.56); torch(b, 1, 2, D + 0.56);
  T.push({ type: 'build', name, at, rot, blocks: b });
  T.push(doorThing(name + ' door', H, 0, D));
}
function blacksmith(T) {
  // the weaponsmith: stone and cobblestone, open at the front, lava, furnaces, a flat roof Alex can stand on
  const at = [-13, 0, -10], rot = 0, b = [];
  const W = 4, D = 3, h = 4;
  fill(b, -W, FLOOR, -D, W, FLOOR, D, 'cobble');
  for (let y = 0; y < h; y++) {
    for (let x = -W; x <= W; x++) box(b, x, y, -D, Math.abs(x) === W ? 'log' : 'cobble'); // back wall
    for (const x of [-W, W]) box(b, x, y, D, 'log');                                           // front corner posts
    for (let z = -D + 1; z <= D - 1; z++) for (const x of [-W, W]) {                           // side walls, a window on the right
      if (x === W && z >= 0 && y >= 1 && y <= 2) continue;
      box(b, x, y, z, y === 0 ? 'cobble' : 'stoneBricks');
    }
  }
  fill(b, -W + 1, 3, D, W - 1, 3, D, 'log'); // a beam across the open front
  // flat roof: stone slabs with a cobblestone rim
  fill(b, -W, h, -D, W, h, D, 'smoothStone', 0.5);
  for (let x = -W; x <= W; x++) { box(b, x, h + 0.5, -D, 'cobble', 1, 0.5, 1); }
  // the forge: a lava pool in a cobblestone basin, furnaces, blast furnace, anvil, a chest
  fill(b, -3, 0, -2, -2, 0, -2, 'cobble'); box(b, -3, 0, -1, 'cobble'); box(b, -2, 0, -1, 'lava', 1, 0.9, 1);
  box(b, 0, 0, -2, 'furnace'); box(b, 1, 0, -2, 'blastFurnace'); box(b, 2, 0, -2, 'furnace');
  box(b, 3, 0, -2, 'smithing');
  box(b, -3, 0, 1, 'anvil', 0.75, 0.25, 1); box(b, -3, 0.25, 1, 'anvil', 0.4, 0.4, 0.6); box(b, -3, 0.65, 1, 'anvil', 0.6, 0.35, 1);
  T.push({ type: 'build', name: 'Blacksmith', at, rot, blocks: b, lights: [[-2, 1.2, -1, '#ff8a3a', 1.2, 7]] });
  T.push({ type: 'build', name: 'Blacksmith chest', at: [at[0] + 3, 0, at[2] + 1], rot: -Math.PI / 2, blocks: [[0, 0, 0, 'chest', 0.875, 0.625, 0.875], [0, 0.625, 0, 'chestLid', 0.875, 0.3125, 0.875]] });
  // archery targets for Alex, on posts in the field behind
  const tb = [];
  for (const [x, z] of [[0, 0], [3, -1], [6, 0]]) { fence(tb, x, 0, z, 1); box(tb, x, 1, z, 'target'); }
  T.push({ type: 'build', name: 'Targets', at: [-15, 0, -20], rot: 0, blocks: tb });
}
function library(T) {
  const H = { at: [13, 0, -12], rot: 0 };
  const s = houseShell({ W: 5, D: 4, h: 5, wall: 'planks', frame: 'log', base: 'cobble', roof: 'planks',
    windows: [['front', -3, 1, 3], ['front', 3, 1, 3], ['left', -1], ['left', 1], ['right', -1], ['right', 1], ['back', -3], ['back', 3], ['back', 0, 2, 3]] });
  const b = s.blocks;
  for (let x = -4; x <= 4; x++) if (Math.abs(x) !== 3 && x !== 0) for (let y = 0; y < 2; y++) box(b, x, y, -3, 'bookshelf');
  for (const z of [-2, 2]) for (let y = 0; y < 2; y++) { box(b, -4, y, z, 'bookshelf'); box(b, 4, y, z, 'bookshelf'); }
  box(b, 0, 0, -1, 'lectern', 1, 0.9, 1);
  for (const x of [-2, 2]) { fence(b, x, 0, 1); box(b, x, 1, 1, 'planks', 1, 0.0625, 1); }  // reading tables
  torch(b, -2, 1.0625, 1); torch(b, 2, 1.0625, 1);
  torch(b, -1, 2, 4.56); torch(b, 1, 2, 4.56);
  T.push({ type: 'build', name: 'Library', at: H.at, rot: H.rot, blocks: b, lights: [[0, 3.5, 0, '#ffc070', 1.4, 11]] });
  T.push(doorThing('Library door', H, 0, 4));
}
function farm(T) {
  // fields of wheat, carrots and potatoes with a water channel (the golem gets pushed in here)
  const at = [-14, 0, 11], b = [];
  const crops = ['+wheat', '+wheat', '+carrots', '+potatoes', '+wheat', '+beetroots'];
  for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) {
    if (x === 0) { box(b, x, FLOOR, z, 'water', 1, 1, 1); continue; }
    box(b, x, FLOOR, z, 'farmland', 1, 1, 1);
    box(b, x, 0.02, z, crops[(Math.abs(z) + (x > 0 ? 3 : 0)) % crops.length], 1, 0.9, 1);
  }
  for (let x = -5; x <= 5; x++) for (const z of [-5, 5]) box(b, x, FLOOR + 0.5, z, 'log', 1, 1, 1, 90);
  for (let z = -4; z <= 4; z++) for (const x of [-5, 5]) box(b, x, FLOOR + 0.5, z, 'log');
  box(b, 6, 0, -5, 'composter', 1, 0.95, 1);
  box(b, 6, 0, -3, 'hayBale'); box(b, 7, 0, -3, 'hayBale'); box(b, 6, 1, -3, 'hayBale'); box(b, 6, 0, -2, 'hayBale');
  T.push({ type: 'build', name: 'Farm', at, rot: 0, blocks: b });
}
function well(T) {
  // the meeting point: a cobblestone well with water, posts and a roof, and the bell next to it
  const b = [];
  for (let x = -2; x <= 1; x++) for (let z = -2; z <= 1; z++) {
    const edge = x === -2 || x === 1 || z === -2 || z === 1;
    box(b, x, FLOOR, z, edge ? 'cobble' : 'water', 1, 1, 1);
    if (edge) box(b, x, 0, z, 'cobble');
  }
  for (const [x, z] of [[-2, -2], [1, -2], [-2, 1], [1, 1]]) fence(b, x, 1, z, 2);
  fill(b, -2, 3, -2, 1, 3, 1, 'cobble', 0.5); fill(b, -1, 3.5, -1, 0, 3.5, 0, 'cobble', 0.5);
  T.push({ type: 'build', name: 'Well', at: [0.5, 0, 0.5], rot: 0, blocks: b });
  // the bell stand (stays) and the bell itself (Guest takes it)
  const st = []; fence(st, -1, 0, 0, 3); fence(st, 1, 0, 0, 3); box(st, 0, 2.6, 0, 'log', 2.2, 0.25, 0.25, 0);
  T.push({ type: 'build', name: 'Bell stand', at: [4, 0, -4], rot: 0, blocks: st });
  T.push({ type: 'build', name: 'Bell', at: [4, 2.6, -4], rot: 0, blocks: [[0, -0.15, 0, 'iron', 0.12, 0.15, 0.12], [0, -0.6, 0, 'bell', 0.5, 0.45, 0.5], [0, -0.72, 0, 'bell', 0.64, 0.14, 0.64], [0, -0.38, 0, 'bell', 0.36, 0.1, 0.36]] });
}
function paths(T) {
  const b = [];
  const strip = (x0, z0, x1, z1) => fill(b, x0, FLOOR, z0, x1, FLOOR, z1, 'path');
  // the square, then four roads, then little paths to each door
  for (let x = -6; x <= 6; x++) for (let z = -6; z <= 6; z++) if (Math.abs(x) + Math.abs(z) <= 9 && !(Math.abs(x - 0.5) <= 2.5 && Math.abs(z - 0.5) <= 2.5)) box(b, x, FLOOR, z, (x * 7 + z * 13) % 5 === 0 ? 'gravel' : 'path');
  strip(7, -1, 38, 1); strip(-38, -1, -7, 1); strip(-1, 7, 1, 30); strip(-1, -34, 1, -7);
  strip(12, 2, 12, 5);   // to Steve's door
  strip(13, -7, 13, -2); // to the library door
  strip(-24, 2, -24, 4); strip(24, -4, 24, -2); strip(-24, -4, -24, -2); strip(2, 24, 2, 24); strip(-2, 22, -2, 22); strip(26, 2, 26, 4);
  strip(-13, -6, -13, -2); // to the blacksmith
  T.push({ type: 'build', name: 'Paths', at: [0, 0, 0], rot: 0, blocks: b });
}
function lampPost(T, i, at) {
  const b = []; fence(b, 0, 0, 0, 3); box(b, 0, 3, 0, 'woolWhite', 0.9, 0.9, 0.9);
  for (const [x, z] of [[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]]) torch(b, x, 3.1, z);
  T.push({ type: 'build', name: 'Lamp post ' + i, at, rot: 0, blocks: b, lights: [[0, 3.4, 0, '#ffbe55', 1.1, 10]] });
}
function oak(b, x0, z0, h, r) {
  for (let y = 0; y < h; y++) box(b, x0, y, z0, 'log');
  for (let y = h - 3; y <= h - 2; y++) for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) {
    if (x === 0 && z === 0) continue; if (Math.abs(x) === 2 && Math.abs(z) === 2 && r() < 0.7) continue;
    box(b, x0 + x, y, z0 + z, 'leaves');
  }
  for (let y = h - 1; y <= h; y++) for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) {
    if (y < h && x === 0 && z === 0) continue; if (Math.abs(x) === 1 && Math.abs(z) === 1 && (y === h || r() < 0.5)) continue;
    box(b, x0 + x, y, z0 + z, 'leaves');
  }
}
function bigTree(T) {
  // the race ends at the top of this one: a huge 2×2 oak
  const b = [], r = rng(7), H = 14;
  for (let y = 0; y < H; y++) for (const [x, z] of [[0, 0], [1, 0], [0, 1], [1, 1]]) box(b, x, y, z, 'log');
  for (const [x, z, y] of [[-1, 0, 0], [2, 1, 0], [0, -1, 0], [1, 2, 0], [-1, 1, 1], [2, 0, 1]]) box(b, x, y, z, 'log'); // roots
  for (const [dx, dz] of [[-2, 0], [3, 1], [0, 3], [1, -2]]) for (let k = 1; k <= 2; k++) box(b, dx > 1 ? 1 + k : dx < 0 ? -k : dx, 9 + k, dz > 1 ? 1 + k : dz < 0 ? -k : dz, 'log');
  const cx = 0.5, cz = 0.5;
  for (let y = 8; y <= H + 4; y++) {
    const rr = y < 10 ? 3 : y < H + 1 ? 5 : y < H + 3 ? 4 : 2;
    for (let x = -6; x <= 7; x++) for (let z = -6; z <= 7; z++) {
      const d = Math.hypot(x - cx, z - cz) + (r() - 0.5) * 0.9;
      if (d > rr) continue; if (y < H && x >= 0 && x <= 1 && z >= 0 && z <= 1) continue;
      box(b, x, y, z, 'leaves');
    }
  }
  T.push({ type: 'build', name: 'Big tree', at: [-0.5, 0, -40], rot: 0, blocks: b });
}
function forest(T) {
  // trees all around the village, so every wide shot has a full background
  const b = [], r = rng(42);
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2, d = 44 + r() * 26;
    const x = Math.round(Math.cos(a) * d), z = Math.round(Math.sin(a) * d);
    oak(b, x, z, 4 + Math.floor(r() * 3), r);
  }
  // a few trees inside the village too
  for (const [x, z] of [[22, 14], [-22, 16], [28, -16], [-30, -14], [11, 27], [-8, -24], [32, 5], [-34, 6], [20, -24]]) oak(b, x, z, 5, r);
  T.push({ type: 'build', name: 'Trees', at: [0, 0, 0], rot: 0, blocks: b });
}
function flowers(T, avoid) {
  const b = [], r = rng(5), kinds = ['+tallGrass', '+tallGrass', '+tallGrass', '+tallGrass', '+poppy', '+dandelion', '+cornflower', '+oxeye', '+azure'];
  for (let i = 0; i < 900; i++) {
    const x = Math.round((r() - 0.5) * 100), z = Math.round((r() - 0.5) * 100);
    if (avoid(x, z)) continue;
    box(b, x, 0, z, kinds[Math.floor(r() * kinds.length)], 1, 1, 1);
  }
  T.push({ type: 'build', name: 'Flowers and grass', at: [0, 0, 0], rot: 0, blocks: b });
}

export function bigVillage() {
  const T = [];
  paths(T);
  well(T);
  steveHouse(T);
  blacksmith(T);
  library(T);
  farm(T);
  smallHouse(T, 'House 1', [-24, 0, 8], Math.PI, {}, 'farmer');
  smallHouse(T, 'House 2', [24, 0, -8], 0, { wall: 'planks', roof: 'planks' }, 'bed');
  smallHouse(T, 'House 3', [-24, 0, -8], 0, {}, 'cartographer');
  smallHouse(T, 'House 4', [5, 0, 24], Math.PI / 2 * 3, { W: 3, D: 2 }, 'bed');
  smallHouse(T, 'House 5', [-5, 0, 22], Math.PI / 2, { W: 3, D: 2, bedColor: 'woolGreen' }, 'bed');
  smallHouse(T, 'House 6', [26, 0, 8], Math.PI, {}, 'bed');
  bigTree(T);
  forest(T);
  [[5, 5], [-5, 5], [5, -6], [-6, -5], [20, 3], [-20, -3], [3, 15], [-3, -18]].forEach(([x, z], i) => lampPost(T, i + 1, [x, 0, z]));
  // the iron golem's poppy (it gets crushed in act 2; swap it for a fresh one at the end)
  T.push({ type: 'build', name: 'Golem flower', at: [7, 0, -3], rot: 0, blocks: [[0, 0, 0, '+poppy']] });
  // keep flowers off roads and out of buildings: mark every ground cell something stands on
  const used = new Set(), mark = (x, z) => used.add(Math.round(x) + ',' + Math.round(z));
  for (const t of T) for (const e of t.blocks) {
    const cells = e[0] === 'fill' ? [] : [[e[0], e[1], e[2], e[4] || 1, e[6] || 1]];
    if (e[0] === 'fill') for (let x = Math.min(e[1], e[4]); x <= Math.max(e[1], e[4]); x++) for (let z = Math.min(e[3], e[6]); z <= Math.max(e[3], e[6]); z++) cells.push([x, e[2], z, 1, 1]);
    for (const [x, y, z, sx, sz] of cells) {
      if (y > 1.5) continue;
      const w = toWorld([x, y, z], t.at, t.rot || 0);
      for (let dx = -(sx - 1) / 2; dx <= (sx - 1) / 2 + 0.01; dx++) for (let dz = -(sz - 1) / 2; dz <= (sz - 1) / 2 + 0.01; dz++) mark(w[0] + dx, w[2] + dz);
    }
  }
  flowers(T, (x, z) => used.has(x + ',' + z));
  return { things: T, time: 10.5, camera: { edit: [30, 26, 38], target: [0, 1, 0], shot: [8, 4, 22], look: [0, 1.5, 0] } };
}

// the building pieces, shared with the huge village (js/hugevillage.js)
export { FLOOR, rad, rng, toWorld, box, fill, stair, fence, pane, torch, houseShell, doorThing, thing, bed, oak, lampPost };
