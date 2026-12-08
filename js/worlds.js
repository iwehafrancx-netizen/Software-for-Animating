// Ready-made worlds: a blocky village and a bright plastic "obby" town.
// Each world is a list of things. A "build" is many blocks that move together (a house, a tree…).
//
// A build's blocks are a list of entries:
//   [x, y, z, texture]                      one block; x/z = its middle, y = its bottom
//   [x, y, z, texture, sx, sy, sz]          one block, stretched
//   ['fill', x0, y0, z0, x1, y1, z1, texture, height]  a whole box of blocks (height: optional, for thin slabs)
// lights: [[x, y, z, color, brightness, reach]] real lights inside the build (lanterns, street lamps)

const fill = (list, x0, y0, z0, x1, y1, z1, t, h) => list.push(['fill', x0, y0, z0, x1, y1, z1, t, h]);

// ---------------------------------------------------------------------------
// village pieces
// ---------------------------------------------------------------------------
function house({ w = 5, d = 5, h = 3, wall = 'planks', corner = 'logSide', roof = 'brick', base = 'cobble' } = {}) {
  const b = [], hw = Math.floor(w / 2), hd = Math.floor(d / 2);
  fill(b, -hw, 0, -hd, hw, 0, hd, base);
  for (let y = 1; y <= h; y++) for (let x = -hw; x <= hw; x++) for (let z = -hd; z <= hd; z++) {
    const edgeX = Math.abs(x) === hw, edgeZ = Math.abs(z) === hd;
    if (!edgeX && !edgeZ) continue;
    if (z === hd && x === 0 && y <= 2) continue; // the door
    const window = y === 2 && ((edgeZ && Math.abs(x) === 1 && !edgeX) || (edgeX && z === 0 && !edgeZ));
    b.push([x, y, z, edgeX && edgeZ ? corner : window ? 'glass' : wall]);
  }
  // a stepped roof
  for (let k = 0; ; k++) {
    const rx = hw + 1 - k, rz = hd + 1 - k; if (rx < 0 || rz < 0) break;
    for (let x = -rx; x <= rx; x++) for (let z = -rz; z <= rz; z++) if (Math.abs(x) === rx || Math.abs(z) === rz || rx === 0 || rz === 0) b.push([x, h + 1 + k, z, roof]);
  }
  // a lantern over the door
  b.push([0, 3.2, hd + 0.75, 'lantern', 0.45, 0.5, 0.45]);
  return { blocks: b }; // the lantern shines by itself; the lamp posts give the real light
}
function tree(h = 4, leaves = 'leaves', trunk = 'logSide') {
  const b = [];
  for (let y = 0; y < h; y++) b.push([0, y, 0, trunk]);
  for (let y = h - 2; y <= h - 1; y++) for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) {
    if (Math.abs(x) === 2 && Math.abs(z) === 2) continue; if (x === 0 && z === 0) continue; b.push([x, y, z, leaves]);
  }
  for (let y = h; y <= h + 1; y++) for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) if (y === h || x === 0 || z === 0) b.push([x, y, z, leaves]);
  return { blocks: b };
}
function well() {
  const b = [];
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) b.push([x, 0, z, x === 0 && z === 0 ? 'water' : 'cobble']);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (let y = 1; y <= 2; y++) b.push([x, y, z, 'planks', 0.3, 1, 0.3]);
  fill(b, -1, 3, -1, 1, 3, 1, 'planks', 0.4);
  return { blocks: b };
}
function farm() {
  const b = [];
  for (let x = -3; x <= 3; x++) for (let z = -2; z <= 2; z++) {
    if (z === 0) { b.push([x, -0.9, z, 'water']); continue; }
    b.push([x, -0.9, z, 'farmland']); b.push([x, 0.1, z, 'crops', 0.9, 0.8, 0.9]);
  }
  for (const x of [-4, 4]) for (let z = -3; z <= 3; z++) b.push([x, 0, z, 'logSide', 0.25, 1, 0.25]);
  for (const z of [-3, 3]) for (let x = -3; x <= 3; x++) b.push([x, 0, z, 'logSide', 0.25, 1, 0.25]);
  for (const z of [-3, 3]) b.push([0, 0.55, z, 'planks', 8, 0.15, 0.15]);
  for (const x of [-4, 4]) b.push([x, 0.55, 0, 'planks', 0.15, 0.15, 6]);
  return { blocks: b };
}
function lampPost(top = 'lantern', post = 'logSide', light = '#ffbe55') {
  return { blocks: [[0, 0, 0, post, 0.3, 1, 0.3], [0, 1, 0, post, 0.3, 1, 0.3], [0, 2, 0, post, 0.3, 1, 0.3], [0, 3, 0, top, 0.6, 0.6, 0.6]], lights: [[0, 3.3, 0, light, 3, 12]] };
}
function sheep(color = 'woolWhite') {
  return { blocks: [
    [0, 0.45, 0, color, 1.1, 0.7, 0.75], [0.68, 0.75, 0, 'stone', 0.4, 0.45, 0.45],
    [0.35, 0, 0.22, color, 0.2, 0.45, 0.2], [-0.35, 0, 0.22, color, 0.2, 0.45, 0.2], [0.35, 0, -0.22, color, 0.2, 0.45, 0.2], [-0.35, 0, -0.22, color, 0.2, 0.45, 0.2],
  ] };
}
function paths(list) {
  const b = [];
  fill(b, -3, -0.94, -3, 3, -0.94, 3, 'path');      // the square in the middle
  fill(b, 4, -0.94, -1, 22, -0.94, 1, 'path');       // east
  fill(b, -22, -0.94, -1, -4, -0.94, 1, 'path');     // west
  fill(b, -1, -0.94, 4, 1, -0.94, 20, 'path');       // south
  fill(b, -1, -0.94, -20, 1, -0.94, -4, 'path');     // north
  list.push({ type: 'build', name: 'Paths', at: [0, 0, 0], blocks: b });
}

export function village() {
  const t = [];
  paths(t);
  const H = (name, at, rot, opt) => t.push({ type: 'build', name, at, rot, ...house(opt) });
  H('House 1', [9, 0, -7], Math.PI, {});
  H('House 2', [-9, 0, -7], Math.PI, { wall: 'cobble', roof: 'planks', corner: 'logSide' });
  H('House 3', [9, 0, 8], 0, { w: 7, wall: 'planks', roof: 'cobble' });
  H('House 4', [-10, 0, 8], 0, { wall: 'brick', roof: 'planks', corner: 'stone', h: 4 });
  H('Big house', [0, 0, -15], Math.PI, { w: 9, d: 7, h: 4, wall: 'planks', roof: 'brick', corner: 'logSide' });
  t.push({ type: 'build', name: 'Well', at: [5, 0, 0], ...well() });
  t.push({ type: 'build', name: 'Farm', at: [-16, 0, -2], ...farm() });
  [[15, 0, -14, 5], [-16, 0, -12, 4], [16, 0, 15, 5], [-17, 0, 14, 4], [6, 0, -20, 5], [-6, 0, 17, 4], [20, 0, 2, 4], [-5, 0, -21, 5]]
    .forEach(([x, y, z, h], i) => t.push({ type: 'build', name: 'Tree ' + (i + 1), at: [x, y, z], ...tree(h) }));
  [[3, 3], [-3, 3], [3, -3], [-3, -3]].forEach(([x, z], i) => t.push({ type: 'build', name: 'Lamp post ' + (i + 1), at: [x * 1.5, 0, z * 1.5], ...lampPost() }));
  t.push({ type: 'build', name: 'Sheep', at: [-14, 0, 6], rot: 0.6, ...sheep() });
  t.push({ type: 'build', name: 'Black sheep', at: [-12, 0, 4.5], rot: -0.8, ...sheep('woolBlack') });
  return { things: t, time: 16, camera: { edit: [24, 19, 30], target: [0, 1, 0], shot: [0, 2.2, 9], look: [0, 1.3, 0] } };
}

// ---------------------------------------------------------------------------
// bright plastic town with an obby course
// ---------------------------------------------------------------------------
function tower(color, h) {
  const b = [];
  for (let y = 0; y < h; y++) for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) {
    if (Math.abs(x) !== 2 && Math.abs(z) !== 2) continue;
    const corner = Math.abs(x) === 2 && Math.abs(z) === 2;
    b.push([x, y, z, !corner && y % 2 === 1 && y > 0 ? 'glass' : color]);
  }
  fill(b, -2, h, -2, 2, h, 2, 'plasticWhite', 0.5);
  return { blocks: b };
}
function shop() {
  const b = [];
  for (let y = 0; y < 4; y++) for (let x = -3; x <= 3; x++) for (let z = -2; z <= 2; z++) {
    if (Math.abs(x) !== 3 && Math.abs(z) !== 2) continue;
    if (z === 2 && Math.abs(x) <= 1 && y < 3) continue; // a wide door
    b.push([x, y, z, 'plasticWhite']);
  }
  fill(b, -3, 4, -2, 3, 4, 2, 'plasticRed', 0.5);
  for (let x = -3; x <= 3; x++) b.push([x, 3, 2.7, x % 2 ? 'plasticRed' : 'plasticWhite', 1, 0.2, 1.4]); // striped awning
  b.push([0, 4.5, 2.1, 'neon', 4, 0.8, 0.2]); // the sign
  return { blocks: b, lights: [[0, 3.2, 3.5, '#fff2d0', 2, 10]] };
}
function obby() {
  const b = [];
  const colors = ['plasticGreen', 'plasticBlue', 'plasticYellow', 'plasticPink', 'plasticOrange', 'plasticPurple'];
  for (let i = 0; i < 10; i++) {
    const x = i * 3, y = 0.6 + i * 0.7, z = Math.sin(i * 0.9) * 2;
    b.push([x, y, z, colors[i % colors.length], 2, 0.4, 2]);
    if (i % 3 === 2) b.push([x + 1.5, y - 0.3, z, 'neonRed', 1, 0.2, 2.5]); // don't touch the red!
  }
  b.push([30, 7.6, 0, 'gold', 3, 0.4, 3]);         // the finish
  b.push([30, 8, -1.2, 'plasticWhite', 0.2, 2.5, 0.2], [30.6, 9.8, -1.2, 'plasticRed', 1.2, 0.7, 0.1]); // a flag
  return { blocks: b };
}
function blobTree() {
  const b = [[0, 0, 0, 'plasticBrown', 0.6, 1, 0.6], [0, 1, 0, 'plasticBrown', 0.6, 1, 0.6]];
  b.push([0, 2, 0, 'plasticGreen', 2.6, 2.2, 2.6], [0, 3.6, 0, 'plasticGreen', 1.6, 1, 1.6]);
  return { blocks: b };
}
export function town() {
  const t = [];
  const base = []; fill(base, -24, -0.96, -24, 24, -0.96, 24, 'studs');
  t.push({ type: 'build', name: 'Baseplate', at: [0, 0, 0], blocks: base });
  const road = []; fill(road, -24, -0.9, 9, 24, -0.9, 12, 'concrete');
  for (let x = -23; x <= 23; x += 3) road.push([x, 0.1, 10.5, 'plasticYellow', 1.6, 0.04, 0.25]);
  t.push({ type: 'build', name: 'Road', at: [0, 0, 0], blocks: road });
  const pad = [['fill', -2, 0, -2, 2, 0, 2, 'smooth', 0.3], [0, 0.3, 0, 'plasticBlue', 2.2, 0.08, 2.2]];
  t.push({ type: 'build', name: 'Spawn pad', at: [0, 0, 3], blocks: pad });
  t.push({ type: 'build', name: 'Blue tower', at: [-14, 0, -12], ...tower('plasticBlue', 12) });
  t.push({ type: 'build', name: 'Red tower', at: [-6, 0, -16], ...tower('plasticRed', 8) });
  t.push({ type: 'build', name: 'Yellow tower', at: [16, 0, -16], ...tower('plasticYellow', 10) });
  t.push({ type: 'build', name: 'Shop', at: [10, 0, 1], rot: -Math.PI / 2, ...shop() });
  t.push({ type: 'build', name: 'Obby', at: [-12, 0, -2], ...obby() });
  [[-20, 18], [-8, 18], [6, 18], [20, 18], [20, -4], [-21, 4]].forEach(([x, z], i) => t.push({ type: 'build', name: 'Tree ' + (i + 1), at: [x, 0, z], ...blobTree() }));
  [[-16, 8], [-5, 8], [5, 8], [16, 8]].forEach(([x, z], i) => t.push({ type: 'build', name: 'Street lamp ' + (i + 1), at: [x, 0, z], ...lampPost('neon', 'plasticBlack', '#ffffff') }));
  return { things: t, time: 12, camera: { edit: [22, 16, 30], target: [0, 1, 0], shot: [0, 2.2, 11], look: [0, 1.4, 0] } };
}
