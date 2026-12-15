// Brick City: a big Roblox-style city made of plastic blocks, with buildings you can walk into.
//   · a grid of streets with sidewalks, crossings, traffic lights, street lamps, bus stops and parked cars
//   · about 20 buildings, each with its rooms furnished: a pizza place, a café, an arcade with a ball pit,
//     a cinema, a school, a hospital, a police station, a fire station with its truck, a bank with a vault,
//     a gym, a toy shop, a clothes shop, a supermarket, apartment towers (bedrooms, kitchens, living rooms),
//     and an obby tower with a parkour course inside
//   · a park with a fountain, a playground and trees; a spawn plaza in the middle
//   · Roblox people at work and at play inside ("people"), and "places" to jump the view inside a building
// Everything is made of single blocks (click one to break, place or take it out). Doors, cars, chairs,
// the lift and other things you may want to move are their own things, so they can be animated.
// Blocks are listed like the other worlds: [x, y, z, texture, sx, sy, sz, turn] · ['fill', …]
const FLOOR = -0.98;
const rad = (d) => d * Math.PI / 180;
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function toWorld([x, y, z], at, rot) { const c = Math.cos(rot), s = Math.sin(rot); return [at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c]; }
const box = (b, x, y, z, t, sx = 1, sy = 1, sz = 1, turn = 0) => b.push(turn ? [x, y, z, t, sx, sy, sz, turn] : sx === 1 && sy === 1 && sz === 1 ? [x, y, z, t] : [x, y, z, t, sx, sy, sz]);
const fill = (b, x0, y0, z0, x1, y1, z1, t, h) => b.push(h ? ['fill', x0, y0, z0, x1, y1, z1, t, h] : ['fill', x0, y0, z0, x1, y1, z1, t]);

const STORY = 4; // one storey is 4 blocks high (3 to stand in, 1 of floor)
const PLASTIC = ['plasticRed', 'plasticBlue', 'plasticGreen', 'plasticYellow', 'plasticOrange', 'plasticPurple', 'plasticPink', 'plasticWhite'];

// ---------------------------------------------------------------------------------------------
// A building shell: walls with windows, a doorway at the front (+z), floors, stairs and a flat roof.
//   W, D = half width and half depth (the walls stand at x = ±W, z = ±D); floors = how many storeys
function shell(b, W, D, floors, look) {
  const { wall, trim = 'plasticWhite', floor = 'smooth', win = 'glass', door = 2, shopFront = false, open = false } = look;
  const H = floors * STORY;
  for (let y = 0; y < H; y++) {
    const level = y % STORY; // 3 = the floor slab row
    for (let x = -W; x <= W; x++) for (const z of [-D, D]) {
      const corner = Math.abs(x) === W;
      if (z === D && y < 3 && Math.abs(x) < door) continue; // the doorway
      const glass = !corner && level !== 3 && (shopFront && z === D && y < 3 ? true : (level === 1 || level === 2) && x % 2 === 0);
      box(b, x, y, z, glass ? win : corner || level === 3 ? trim : wall);
    }
    for (let z = -D + 1; z <= D - 1; z++) for (const x of [-W, W]) {
      const glass = level !== 3 && (level === 1 || level === 2) && z % 3 === 0;
      box(b, x, y, z, glass ? win : level === 3 ? trim : wall);
    }
  }
  // the ground floor and the upper floors (with a hole over the stairs)
  fill(b, -W, FLOOR, -D, W, FLOOR, D, floor);
  for (let f = 1; f < floors && !open; f++) {
    const y = f * STORY - 1;
    for (let x = -W + 1; x <= W - 1; x++) for (let z = -D + 1; z <= D - 1; z++) {
      if (x >= -W + 1 && x <= -W + 2 && z >= -D + 1 && z <= -D + 5) continue; // stair hole
      box(b, x, y, z, floor);
    }
    // stairs up the left wall, toward the back
    for (let i = 0; i < 4; i++) for (const x of [-W + 1, -W + 2]) box(b, x, (f - 1) * STORY + i, -D + 5 - i, 'plasticWhite', 1, 1, 1);
  }
  // flat roof with a low wall round it
  fill(b, -W, H, -D, W, H, D, 'plasticWhite');
  for (let x = -W; x <= W; x++) { box(b, x, H + 1, -D, trim, 1, 0.5, 1); box(b, x, H + 1, D, trim, 1, 0.5, 1); }
  for (let z = -D + 1; z <= D - 1; z++) { box(b, -W, H + 1, z, trim, 1, 0.5, 1); box(b, W, H + 1, z, trim, 1, 0.5, 1); }
  return H;
}
// a sign over the door
function sign(b, W, D, y, letters, color = 'neon') {
  const n = Math.min(W * 2 - 1, letters);
  box(b, 0, y, D + 0.55, 'plasticBlack', n + 1, 1.2, 0.2);
  for (let i = 0; i < n; i++) box(b, -n / 2 + 0.5 + i, y + 0.3, D + 0.7, color, 0.6, 0.6, 0.1);
}

// furniture (small helpers; x, z are in the building, y = the floor the thing stands on)
const table = (b, x, y, z, t = 'plasticWhite') => { box(b, x, y, z, 'metal', 0.2, 0.8, 0.2); box(b, x, y + 0.8, z, t, 1.4, 0.15, 1.4); };
const chair = (b, x, y, z, t = 'plasticRed') => { box(b, x, y, z, t, 0.6, 0.5, 0.6); box(b, x, y + 0.5, z - 0.25, t, 0.6, 0.6, 0.12); };
const counter = (b, x0, x1, y, z, t = 'plasticWhite', top = 'smooth') => { for (let x = x0; x <= x1; x++) { box(b, x, y, z, t, 1, 1, 0.8); box(b, x, y + 1, z, top, 1, 0.1, 0.9); } };
const shelf = (b, x0, x1, y, z, t = 'planks') => { for (let x = x0; x <= x1; x++) { box(b, x, y, z, t, 1, 2.5, 0.5); for (const h of [0.6, 1.3, 2]) box(b, x, y + h, z + 0.3, PLASTIC[(((x * 3 + Math.round(h * 10)) % 8) + 8) % 8], 0.6, 0.35, 0.3); } };
const bed = (b, x, y, z, t = 'woolBlue') => { box(b, x, y, z, 'planks', 1.2, 0.4, 2.2); box(b, x, y + 0.4, z + 0.2, t, 1.1, 0.25, 1.7); box(b, x, y + 0.4, z - 0.8, 'woolWhite', 1, 0.3, 0.5); };
const sofa = (b, x, y, z, t = 'woolRed') => { box(b, x, y, z, t, 2.4, 0.5, 1); box(b, x, y + 0.5, z - 0.4, t, 2.4, 0.7, 0.25); box(b, x - 1.1, y + 0.5, z, t, 0.25, 0.4, 1); box(b, x + 1.1, y + 0.5, z, t, 0.25, 0.4, 1); };
const tv = (b, x, y, z) => { box(b, x, y, z, 'plasticBlack', 1.6, 0.6, 0.5); box(b, x, y + 0.6, z, 'plasticBlack', 2, 1.1, 0.12); box(b, x, y + 0.65, z + 0.07, 'neon', 1.8, 0.9, 0.02); };
const plant = (b, x, y, z) => { box(b, x, y, z, 'terracotta', 0.5, 0.5, 0.5); box(b, x, y + 0.5, z, 'leaves', 0.7, 0.8, 0.7); };
const fridge = (b, x, y, z) => { box(b, x, y, z, 'plasticWhite', 0.9, 2, 0.8); box(b, x + 0.3, y + 1, z + 0.42, 'metal', 0.08, 0.6, 0.05); };
const lamp = (b, x, y, z) => box(b, x, y, z, 'neon', 0.8, 0.12, 0.8);
const ceilingLights = (b, W, D, y) => { for (let x = -W + 3; x <= W - 3; x += 4) for (let z = -D + 3; z <= D - 3; z += 4) lamp(b, x, y + 2.86, z); };

// a thing of its own inside a building (a chair, a door, the lift…), so it can be moved and animated
function thingIn(T, name, house, local, blocks, turn = 0, lights) {
  const t = { type: 'build', name, at: toWorld(local, house.at, house.rot), rot: house.rot + rad(turn), blocks };
  if (lights) t.lights = lights;
  T.push(t);
}
function doorIn(T, house, D, color = 'plasticBlue') {
  // two glass doors that slide (move them sideways to open)
  const L = [], R = [];
  for (const [list, x] of [[L, -0.5], [R, 0.5]]) { box(list, x, 0, 0, 'glass', 1, 3, 0.15); box(list, x, 0, 0.0, color, 1, 0.2, 0.2); box(list, x, 2.8, 0, color, 1, 0.2, 0.2); }
  thingIn(T, house.name + ' door (left)', house, [-0.5, 0, D], L);
  thingIn(T, house.name + ' door (right)', house, [0.5, 0, D], R);
}

// ---------------------------------------------------------------------------------------------
// The buildings: each one gives its shell + furniture blocks, and adds things, people and places.
const BUILDINGS = {
  pizza(h, T, P, S) {
    const b = [], W = 6, D = 5; const top = shell(b, W, D, 1, { wall: 'plasticRed', trim: 'plasticWhite', floor: 'plasticWhite', shopFront: true });
    sign(b, W, D, 3.3, 5, 'neonRed');
    counter(b, -4, 4, 0, -2, 'plasticRed', 'plasticWhite');
    for (const x of [-4, 0, 4]) { box(b, x, 0, -4.2, 'brick', 2, 2, 1); box(b, x, 0.6, -3.65, 'neonRed', 1.2, 0.6, 0.05); } // the ovens glowing inside
    for (const [x, z] of [[-3.5, 2], [0, 2], [3.5, 2]]) { table(b, x, 0, z, 'plasticYellow'); }
    ceilingLights(b, W, D, 0);
    T.push({ ...h, blocks: b });
    for (const [x, z] of [[-3.5, 2], [0, 2], [3.5, 2]]) for (const dz of [-1, 1]) { const c = []; chair(c, 0, 0, 0, 'plasticRed'); thingIn(T, h.name + ' chair', h, [x, 0, z + dz], c, dz > 0 ? 180 : 0); }
    const pizza = []; box(pizza, 0, 0, 0, 'plasticYellow', 0.9, 0.06, 0.9); box(pizza, 0, 0.06, 0, 'plasticRed', 0.7, 0.03, 0.7); thingIn(T, 'Pizza', h, [0, 0.95, 2], pizza);
    doorIn(T, h, D, 'plasticRed');
    P.push(['Pizza chef', h, [0, 0, -3], 180, 'builder'], ['Hungry kid', h, [-3.5, 0, 3.2], 180, 'hoodie']);
    S.push(['🍕 Inside the pizza place', h, [0, 2.2, 4], [0, 1, -2]]);
    return top;
  },
  cafe(h, T, P, S) {
    const b = [], W = 5, D = 5; const top = shell(b, W, D, 1, { wall: 'plasticBrown', trim: 'plasticWhite', floor: 'planks', shopFront: true });
    sign(b, W, D, 3.3, 4, 'neon');
    counter(b, -3, 3, 0, -3, 'plasticBrown', 'smooth');
    box(b, -2, 1.1, -3.1, 'metal', 0.7, 0.8, 0.5); box(b, 2, 1.1, -3.1, 'glass', 1.2, 0.6, 0.5); // coffee machine, cake stand
    for (const x of [-3, 0, 3]) table(b, x, 0, 1.5, 'plasticWhite');
    plant(b, -4, 0, 4); plant(b, 4, 0, 4); ceilingLights(b, W, D, 0);
    T.push({ ...h, blocks: b });
    for (const x of [-3, 0, 3]) { const c = []; chair(c, 0, 0, 0, 'plasticBrown'); thingIn(T, h.name + ' chair', h, [x, 0, 2.6], c, 180); }
    const cup = []; box(cup, 0, 0, 0, 'plasticWhite', 0.2, 0.25, 0.2); box(cup, 0, 0.2, 0, 'plasticBrown', 0.16, 0.05, 0.16); thingIn(T, 'Coffee cup', h, [0, 0.95, 1.5], cup);
    doorIn(T, h, D, 'plasticBrown');
    P.push(['Barista', h, [0, 0, -4], 0, 'hoodie'], ['Reader', h, [3, 0, 2.6], 180, 'suit']);
    S.push(['☕ Inside the café', h, [0, 2.2, 4], [0, 1, -2]]);
    return top;
  },
  arcade(h, T, P, S) {
    const b = [], W = 7, D = 6; const top = shell(b, W, D, 1, { wall: 'plasticPurple', trim: 'plasticBlack', floor: 'plasticBlack' });
    sign(b, W, D, 3.3, 6, 'neon');
    for (let x = -6; x <= 6; x += 2) { const c = PLASTIC[((x + 7) % 8 + 8) % 8]; box(b, x, 0, -5, c, 1.2, 2.2, 0.9); box(b, x, 1.2, -4.53, 'neon', 0.9, 0.7, 0.05); box(b, x, 0.9, -4.4, 'plasticBlack', 1, 0.15, 0.4); }
    // the ball pit: low walls full of coloured balls
    for (let x = 1; x <= 6; x++) for (const z of [0, 4]) box(b, x, 0, z, 'plasticYellow', 1, 0.8, 1);
    for (let z = 1; z <= 3; z++) { box(b, 1, 0, z, 'plasticYellow', 1, 0.8, 1); box(b, 6, 0, z, 'plasticYellow', 1, 0.8, 1); }
    const r = rng(5); for (let x = 2; x <= 5; x++) for (let z = 1; z <= 3; z++) for (let k = 0; k < 4; k++) box(b, x - 0.3 + r() * 0.6, 0.05 + r() * 0.5, z - 0.3 + r() * 0.6, PLASTIC[Math.floor(r() * 7)], 0.3, 0.3, 0.3);
    // air hockey table
    box(b, -4, 0, 2, 'plasticBlue', 2.4, 0.9, 1.4); box(b, -4, 0.9, 2, 'plasticWhite', 2.2, 0.05, 1.2);
    ceilingLights(b, W, D, 0);
    T.push({ ...h, blocks: b });
    const puck = []; box(puck, 0, 0, 0, 'plasticRed', 0.25, 0.08, 0.25); thingIn(T, 'Air hockey puck', h, [-4, 0.96, 2], puck);
    doorIn(T, h, D, 'plasticPurple');
    P.push(['Gamer', h, [-2, 0, -3.6], 180, 'hoodie'], ['Ball pit kid', h, [3.5, 0, 2], 180, 'sport'], ['Hockey player', h, [-5.6, 0, 2], 90, 'sport']);
    S.push(['🕹️ Inside the arcade', h, [0, 2.4, 5], [0, 1, -2]]);
    return top;
  },
  cinema(h, T, P, S) {
    const b = [], W = 8, D = 8; const top = shell(b, W, D, 2, { wall: 'plasticBlack', trim: 'plasticRed', floor: 'woolRed', open: true });
    sign(b, W, D, 3.3, 7, 'neonRed');
    box(b, 0, 1, -7.4, 'neon', 13, 5, 0.1); // the big screen (it glows; put your own picture on it with 🖼️ Texture)
    for (let row = 0; row < 5; row++) for (let x = -6; x <= 6; x++) {
      if (x === 0) continue;
      const y = row * 0.5, z = -1 + row * 1.5; box(b, x, y, z, 'plasticBlack', 1, 0.5, 1.4); // steps
      box(b, x, y + 0.5, z + 0.1, 'woolRed', 0.8, 0.45, 0.7); box(b, x, y + 0.95, z + 0.45, 'woolRed', 0.8, 0.7, 0.15);
    }
    counter(b, -6, -3, 0, 6, 'plasticRed', 'plasticWhite'); // popcorn stand
    T.push({ ...h, blocks: b });
    const pop = []; box(pop, 0, 0, 0, 'plasticRed', 0.3, 0.4, 0.3); box(pop, 0, 0.4, 0, 'plasticYellow', 0.32, 0.12, 0.32); thingIn(T, 'Popcorn', h, [-4.5, 1.1, 6], pop);
    doorIn(T, h, D, 'plasticRed');
    P.push(['Movie fan', h, [-2, 1.5, 3.5], 180, 'hoodie'], ['Popcorn seller', h, [-4.5, 0, 7.1], 180, 'builder']);
    S.push(['🎬 Inside the cinema', h, [0, 4.2, 7], [0, 2.5, -7]]);
    return top;
  },
  school(h, T, P, S) {
    const b = [], W = 10, D = 7; const top = shell(b, W, D, 2, { wall: 'plasticOrange', trim: 'plasticWhite', floor: 'planks' });
    sign(b, W, D, 3.3, 6, 'neon');
    for (const f of [0, 1]) {
      const y = f * STORY;
      box(b, 3, y + 1, -6.45, 'plasticWhite', 8, 1.8, 0.1); box(b, 3, y + 0.9, -6.3, 'metal', 8, 0.1, 0.3); // whiteboard
      box(b, 3, y, -4, 'planks', 2, 0.9, 1); // the teacher's desk
      for (let x = -1; x <= 7; x += 2) for (let z = -1; z <= 4; z += 2.5) { box(b, x, y, z, 'metal', 0.15, 0.75, 0.15); box(b, x, y + 0.75, z, 'plasticYellow', 1.2, 0.1, 0.8); chair(b, x, y, z + 0.8, 'plasticBlue'); }
      shelf(b, -9, -5, y, -6.5, 'planks');
      ceilingLights(b, W, D, y);
    }
    T.push({ ...h, blocks: b });
    doorIn(T, h, D, 'plasticOrange');
    P.push(['Teacher', h, [3, 0, -5], 0, 'suit'], ['Student', h, [1, 0, 0.6], 180, 'hoodie'], ['Student 2', h, [5, 0, 3.1], 180, 'sport']);
    S.push(['🏫 Inside the school', h, [3, 2.4, 6], [3, 1, -5]], ['🏫 School upstairs', h, [3, 6.4, 6], [3, 5, -5]]);
    return top;
  },
  hospital(h, T, P, S) {
    const b = [], W = 9, D = 7; const top = shell(b, W, D, 3, { wall: 'plasticWhite', trim: 'plasticBlue', floor: 'smooth' });
    sign(b, W, D, 3.3, 7, 'neonRed');
    box(b, 0, STORY * 3 + 0.5, 0, 'neonRed', 3, 0.3, 1); box(b, 0, STORY * 3 + 0.5, 0, 'neonRed', 1, 0.3, 3); // red cross on the roof
    counter(b, -3, 3, 0, 1, 'plasticWhite', 'plasticBlue');
    for (const f of [1, 2]) {
      const y = f * STORY;
      for (let x = -5; x <= 7; x += 3) { bed(b, x, y, -4.5, 'woolWhite'); box(b, x + 1, y, -5.8, 'metal', 0.2, 1.6, 0.2); box(b, x + 1, y + 1.4, -5.6, 'neon', 0.4, 0.3, 0.1); }
      ceilingLights(b, W, D, y);
    }
    ceilingLights(b, W, D, 0);
    T.push({ ...h, blocks: b });
    const wheel = []; box(wheel, 0, 0.3, 0, 'metal', 0.7, 0.1, 0.7); box(wheel, 0, 0.4, -0.3, 'metal', 0.7, 0.7, 0.1); box(wheel, -0.38, 0, 0, 'plasticBlack', 0.08, 0.6, 0.6); box(wheel, 0.38, 0, 0, 'plasticBlack', 0.08, 0.6, 0.6);
    thingIn(T, 'Wheelchair', h, [5, 0, 4], wheel);
    doorIn(T, h, D, 'plasticBlue');
    P.push(['Doctor', h, [0, 4, -2.8], 180, 'suit'], ['Nurse', h, [0, 0, 0], 180, 'suit'], ['Patient', h, [-5, 4.65, -4.5], 0, 'hoodie']);
    S.push(['🏥 Hospital ward (upstairs)', h, [0, 6.6, 5], [0, 5, -4]]);
    return top;
  },
  police(h, T, P, S) {
    const b = [], W = 7, D = 6; const top = shell(b, W, D, 1, { wall: 'plasticBlue', trim: 'plasticWhite', floor: 'smooth' });
    sign(b, W, D, 3.3, 6, 'neon');
    counter(b, -3, 3, 0, 1, 'plasticBlue', 'smooth');
    for (const x of [-4, 4]) { box(b, x, 0, -3, 'planks', 2, 0.9, 1); box(b, x, 0.9, -3.2, 'plasticBlack', 0.8, 0.5, 0.1); }
    // a cell with metal bars at the back right
    for (let x = 2; x <= 6; x++) for (let k = 0; k < 3; k++) box(b, x - 0.25 + k * 0.25, 0, -1.5, 'metal', 0.08, 3, 0.08);
    ceilingLights(b, W, D, 0);
    T.push({ ...h, blocks: b });
    const cellDoor = []; for (let k = 0; k < 4; k++) box(cellDoor, k * 0.25, 0, 0, 'metal', 0.08, 3, 0.08); thingIn(T, 'Cell door', h, [6.6, 0, -1.5], cellDoor);
    doorIn(T, h, D, 'plasticBlue');
    P.push(['Police officer', h, [0, 0, 0], 180, 'police'], ['Detective', h, [-4, 0, -2], 180, 'suit']);
    S.push(['🚓 Inside the police station', h, [0, 2.3, 5], [0, 1, -3]]);
    return top;
  },
  fire(h, T, P, S) {
    const b = [], W = 7, D = 7; const top = shell(b, W, D, 2, { wall: 'brick', trim: 'plasticRed', floor: 'concrete', door: 5 });
    sign(b, W, D, 3.3, 4, 'neonRed');
    box(b, 4, 0, -5, 'metal', 0.15, STORY * 2 - 1, 0.15); // the pole
    for (let x = -6; x <= -2; x++) box(b, x, 0, -6, 'plasticRed', 1, 1.8, 0.6); // lockers
    for (let x = -4; x <= 4; x += 4) bed(b, x, STORY, -4, 'woolRed');
    ceilingLights(b, W, D, 0); ceilingLights(b, W, D, STORY);
    T.push({ ...h, blocks: b });
    // the fire truck: drive it out of the big door
    const tr = [];
    box(tr, 0, 0.5, 0, 'plasticRed', 2.2, 1.6, 5); box(tr, 0, 2.1, 1.6, 'plasticRed', 2.2, 1, 1.7); box(tr, 0, 2.2, 2.46, 'glass', 1.9, 0.7, 0.05);
    box(tr, 0, 2.1, -1.2, 'metal', 0.6, 0.3, 3.4); // ladder
    for (const [x, z] of [[-1.1, 1.6], [1.1, 1.6], [-1.1, -1.6], [1.1, -1.6]]) box(tr, x, 0, z, 'plasticBlack', 0.4, 1, 1);
    box(tr, -0.6, 3.1, 1.6, 'neonRed', 0.4, 0.2, 0.4); box(tr, 0.6, 3.1, 1.6, 'neon', 0.4, 0.2, 0.4);
    thingIn(T, 'Fire truck', h, [0, 0, 1], tr);
    P.push(['Firefighter', h, [-3, 0, 2], 90, 'builder'], ['Firefighter 2', h, [3, 0, -5], 0, 'builder']);
    S.push(['🚒 Inside the fire station', h, [5, 2.6, 6], [0, 1, -1]]);
    return top;
  },
  bank(h, T, P, S) {
    const b = [], W = 7, D = 6; const top = shell(b, W, D, 2, { wall: 'plasticWhite', trim: 'gold', floor: 'smooth' });
    sign(b, W, D, 3.3, 4, 'neon');
    for (const x of [-W + 0.5, W - 0.5]) for (const z of [D + 0.6]) box(b, x, 0, z, 'plasticWhite', 0.8, 3, 0.8); // pillars
    counter(b, -4, 4, 0, 0, 'plasticWhite', 'gold');
    for (let x = -4; x <= 4; x += 2) box(b, x, 1.1, 0, 'glass', 0.1, 1.2, 0.9);
    // the vault at the back, full of gold
    for (let x = -3; x <= 3; x++) for (const z of [-5, -2]) box(b, x, 0, z, 'metal', 1, 3, 0.5);
    for (let z = -4; z <= -3; z++) { box(b, -3, 0, z, 'metal', 1, 3, 1); box(b, 3, 0, z, 'metal', 1, 3, 1); }
    for (let x = -2; x <= 2; x++) for (let k = 0; k < 2; k++) box(b, x, k * 0.4, -4, 'gold', 0.8, 0.4, 0.5);
    ceilingLights(b, W, D, 0);
    T.push({ ...h, blocks: b });
    const vd = []; box(vd, 0, 0, 0, 'metal', 2, 2.6, 0.3); box(vd, 0, 1.3, 0.2, 'gold', 0.7, 0.7, 0.1); thingIn(T, 'Vault door (turn it to open)', h, [0, 0, -1.7], vd);
    doorIn(T, h, D, 'gold');
    P.push(['Banker', h, [0, 0, -1], 0, 'suit'], ['Customer', h, [2, 0, 2], 180, 'hoodie']);
    S.push(['🏦 Inside the bank', h, [0, 2.4, 5], [0, 1, -3]]);
    return top;
  },
  gym(h, T, P, S) {
    const b = [], W = 7, D = 6; const top = shell(b, W, D, 1, { wall: 'plasticGreen', trim: 'plasticBlack', floor: 'plasticBlack', shopFront: true });
    sign(b, W, D, 3.3, 3, 'neon');
    for (const x of [-5, -2.5, 0]) { box(b, x, 0, -4, 'plasticBlack', 1, 0.3, 2.2); box(b, x, 0.3, -4, 'metal', 0.9, 0.05, 2); box(b, x, 0, -5, 'metal', 0.9, 1.3, 0.15); } // treadmills
    for (let x = 3; x <= 6; x++) box(b, x, 0, -5.4, 'glass', 1, 2.6, 0.05); // mirror
    for (const x of [3.5, 5.5]) { box(b, x, 0, -2, 'plasticBlack', 1.6, 0.4, 0.6); box(b, x, 1, -2.6, 'metal', 2, 0.08, 0.08); }
    T.push({ ...h, blocks: b });
    const bar = []; box(bar, 0, 0, 0, 'metal', 1.8, 0.06, 0.06); box(bar, -0.8, -0.15, 0, 'plasticBlack', 0.12, 0.36, 0.36); box(bar, 0.8, -0.15, 0, 'plasticBlack', 0.12, 0.36, 0.36); thingIn(T, 'Dumbbell bar', h, [4.5, 0.2, 0.5], bar);
    doorIn(T, h, D, 'plasticGreen');
    P.push(['Runner', h, [-2.5, 0.35, -4], 180, 'sport'], ['Lifter', h, [4.5, 0, 1.2], 180, 'sport']);
    S.push(['🏋️ Inside the gym', h, [0, 2.4, 5], [0, 1, -3]]);
    return top;
  },
  toys(h, T, P, S) {
    const b = [], W = 6, D = 5; const top = shell(b, W, D, 1, { wall: 'plasticYellow', trim: 'plasticBlue', floor: 'plasticWhite', shopFront: true });
    sign(b, W, D, 3.3, 4, 'neon');
    shelf(b, -5, 5, 0, -4.4, 'plasticBlue'); shelf(b, -3, 3, 0, -0.5, 'plasticYellow');
    counter(b, 3, 5, 0, 3, 'plasticBlue', 'plasticWhite');
    T.push({ ...h, blocks: b });
    const ball = []; box(ball, 0, 0, 0, 'plasticRed', 0.5, 0.5, 0.5); thingIn(T, 'Toy ball', h, [-3, 0, 2.5], ball);
    const bear = []; box(bear, 0, 0, 0, 'plasticBrown', 0.5, 0.6, 0.4); box(bear, 0, 0.6, 0, 'plasticBrown', 0.45, 0.4, 0.4); box(bear, -0.18, 0.95, 0, 'plasticBrown', 0.15, 0.15, 0.1); box(bear, 0.18, 0.95, 0, 'plasticBrown', 0.15, 0.15, 0.1); thingIn(T, 'Teddy bear', h, [-1, 0, 2.5], bear);
    doorIn(T, h, D, 'plasticBlue');
    P.push(['Shop keeper', h, [4, 0, 2], 180, 'hoodie']);
    S.push(['🧸 Inside the toy shop', h, [0, 2.2, 4], [0, 1, -3]]);
    return top;
  },
  clothes(h, T, P, S) {
    const b = [], W = 6, D = 5; const top = shell(b, W, D, 1, { wall: 'plasticPink', trim: 'plasticWhite', floor: 'planks', shopFront: true });
    sign(b, W, D, 3.3, 5, 'neon');
    for (const z of [-3, 0]) { box(b, 0, 2, z, 'metal', 8, 0.06, 0.06); for (let x = -3.5; x <= 3.5; x += 0.7) box(b, x, 1, z, PLASTIC[((Math.round(x * 3) % 8) + 8) % 8], 0.12, 0.9, 0.7); }
    for (const x of [-5, 5]) { box(b, x, 0, -4, 'glass', 1, 2.8, 0.1); } // mirrors
    counter(b, 2, 4, 0, 3, 'plasticPink', 'plasticWhite');
    T.push({ ...h, blocks: b });
    doorIn(T, h, D, 'plasticPink');
    P.push(['Shopper', h, [-2, 0, 1.5], 0, 'princess'], ['Cashier', h, [3, 0, 4], 180, 'hoodie']);
    S.push(['👕 Inside the clothes shop', h, [0, 2.2, 4], [0, 1, -3]]);
    return top;
  },
  market(h, T, P, S) {
    const b = [], W = 9, D = 7; const top = shell(b, W, D, 1, { wall: 'plasticGreen', trim: 'plasticWhite', floor: 'smooth', shopFront: true, door: 3 });
    sign(b, W, D, 3.3, 7, 'neon');
    for (const z of [-5, -2, 1]) shelf(b, -7, 7, 0, z, 'plasticWhite');
    for (const x of [-6, -3]) { counter(b, x, x + 1, 0, 4.5, 'plasticBlack', 'metal'); }
    for (let x = 3; x <= 7; x++) { box(b, x, 0, 4.5, 'plasticWhite', 1, 1, 1); box(b, x, 1, 4.5, 'glass', 1, 0.5, 1); } // freezers
    ceilingLights(b, W, D, 0);
    T.push({ ...h, blocks: b });
    const cart = []; box(cart, 0, 0.5, 0, 'metal', 0.7, 0.6, 1); box(cart, 0, 0, 0, 'metal', 0.6, 0.5, 0.08); box(cart, 0, 1.1, -0.55, 'plasticRed', 0.7, 0.08, 0.08); thingIn(T, 'Shopping cart', h, [0, 0, 3], cart);
    doorIn(T, h, D, 'plasticGreen');
    P.push(['Shopper with cart', h, [0, 0, 2.2], 0, 'hoodie'], ['Cashier', h, [-5.5, 0, 5.5], 180, 'hoodie']);
    S.push(['🛒 Inside the supermarket', h, [0, 2.4, 6], [0, 1, -3]]);
    return top;
  },
  apartments(h, T, P, S, floors = 5, color = 'plasticBlue') {
    const b = [], W = 7, D = 6; const top = shell(b, W, D, floors, { wall: color, trim: 'plasticWhite', floor: 'planks' });
    sign(b, W, D, 3.3, 4, 'neon');
    // the lobby
    counter(b, 2, 5, 0, -2, 'plasticWhite', 'smooth'); plant(b, 6, 0, 5); plant(b, -6, 0, 5);
    for (let f = 1; f < floors; f++) {
      const y = f * STORY;
      // a wall splits each floor in two flats (with a doorway)
      for (let z = -D + 1; z <= D - 1; z++) if (Math.abs(z) > 1) for (let k = 0; k < 3; k++) box(b, 0, y + k, z, 'plasticWhite');
      const r = 1;
      // bedroom side
      bed(b, -5 * r, y, -3.5, ['woolBlue', 'woolPink', 'woolGreen', 'woolYellow', 'woolRed'][f % 5]); box(b, -3.5 * r, y, -5.2, 'planks', 1, 1.6, 0.6); plant(b, -2 * r, y, 4);
      // living room + kitchen side
      sofa(b, 4 * r, y, 3); tv(b, 4 * r, y, -1); fridge(b, 6 * r, y, -4.8); counter(b, 2, 4, y, -5, 'plasticWhite', 'smooth');
      ceilingLights(b, W, D, y);
    }
    T.push({ ...h, blocks: b });
    // the lift: a platform you can move up and down
    const lift = []; box(lift, 0, 0, 0, 'metal', 1.8, 0.1, 1.8); for (const [x, z] of [[-0.9, 0], [0.9, 0]]) box(lift, x, 0.1, z, 'glass', 0.05, 2.6, 1.8);
    thingIn(T, h.name + ' lift (move it up and down)', h, [5.5, 0.02, -4.5], lift);
    doorIn(T, h, D, color);
    P.push([h.name + ' gamer', h, [4, STORY, 3.2], 180, 'hoodie'], [h.name + ' sleeper', h, [-5, STORY + 0.65, -3.5], 0, 'sport']);
    S.push(['🏢 A flat in ' + h.name, h, [2, STORY + 2.2, 4.5], [5, STORY + 0.8, -2]]);
    return top;
  },
  obbyTower(h, T, P, S) {
    const b = [], W = 6, D = 6, floors = 4; const top = shell(b, W, D, floors, { wall: 'plasticRed', trim: 'plasticYellow', floor: 'smooth', win: 'glass', open: true });
    sign(b, W, D, 3.3, 4, 'neon');
    // floating parkour pads spiralling up inside, with red "kill bricks" between them
    const r = rng(9); let a = 0;
    for (let i = 0; i < 22; i++) {
      a += 0.75; const x = Math.round(Math.cos(a) * 3.5), z = Math.round(Math.sin(a) * 3.5), y = Math.min(STORY * floors - 2, 0.6 + i * 0.62);
      box(b, x, y, z, PLASTIC[i % PLASTIC.length], 1.2, 0.3, 1.2);
      if (i % 4 === 2) box(b, x * 0.6, y, z * 0.6, 'neonRed', 0.8, 0.2, 0.8);
    }
    box(b, 0, STORY * floors - 1.6, 0, 'gold', 1.5, 0.3, 1.5); // the win pad
    T.push({ ...h, blocks: b });
    const flag = []; box(flag, 0, 0, 0, 'metal', 0.1, 2, 0.1); box(flag, 0.4, 1.4, 0, 'plasticGreen', 0.8, 0.5, 0.05); thingIn(T, 'Win flag', h, [0, STORY * floors - 1.3, 0], flag);
    doorIn(T, h, D, 'plasticYellow');
    P.push(['Obby runner', h, [3, 1.2, 1], 0, 'sport']);
    S.push(['🏁 Inside the obby tower', h, [4, 2, 5], [-1, 7, -1]]);
    return top;
  },
};

// ---------------------------------------------------------------------------------------------
// streets, cars and the park
function car(T, name, at, rot, color) {
  const c = [];
  box(c, 0, 0.35, 0, color, 1.8, 0.7, 3.6); box(c, 0, 1.05, -0.2, color, 1.6, 0.7, 2); box(c, 0, 1.1, 0.82, 'glass', 1.5, 0.55, 0.05); box(c, 0, 1.1, -1.22, 'glass', 1.5, 0.55, 0.05);
  for (const [x, z] of [[-0.9, 1.1], [0.9, 1.1], [-0.9, -1.1], [0.9, -1.1]]) box(c, x, 0, z, 'plasticBlack', 0.3, 0.7, 0.7);
  box(c, -0.6, 0.5, 1.81, 'neon', 0.4, 0.2, 0.05); box(c, 0.6, 0.5, 1.81, 'neon', 0.4, 0.2, 0.05); box(c, -0.6, 0.5, -1.81, 'neonRed', 0.4, 0.2, 0.05); box(c, 0.6, 0.5, -1.81, 'neonRed', 0.4, 0.2, 0.05);
  T.push({ type: 'build', name, at, rot, blocks: c });
}
function streetLamp(T, i, at) {
  const b = []; box(b, 0, 0, 0, 'plasticBlack', 0.25, 4, 0.25); box(b, 0.5, 3.9, 0, 'plasticBlack', 1.2, 0.15, 0.2); box(b, 1, 3.7, 0, 'neon', 0.5, 0.2, 0.5);
  T.push({ type: 'build', name: 'Street lamp ' + i, at, rot: 0, blocks: b }); // the neon glows by itself (no light, so the city stays fast)
}
function trafficLight(T, i, at, rot) {
  const b = []; box(b, 0, 0, 0, 'metal', 0.2, 3, 0.2); box(b, 0, 3, 0, 'plasticBlack', 0.5, 1.3, 0.4);
  box(b, 0, 3.95, 0.21, 'neonRed', 0.3, 0.25, 0.02); box(b, 0, 3.55, 0.21, 'plasticYellow', 0.3, 0.25, 0.02); box(b, 0, 3.15, 0.21, 'plasticGreen', 0.3, 0.25, 0.02);
  T.push({ type: 'build', name: 'Traffic light ' + i, at, rot, blocks: b });
}
function blobTree(b, x, z, r) {
  box(b, x, 0, z, 'plasticBrown', 0.8, 3, 0.8);
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let y = 3; y <= 4; y++) if (!(Math.abs(dx) + Math.abs(dz) === 2 && (y === 4 || r() < 0.5))) box(b, x + dx, y, z + dz, 'plasticGreen');
  box(b, x, 5, z, 'plasticGreen');
}

// the city grid: blocks of 26 with 8-wide streets between them
const CELL = 34, ROAD = 8, N = 4; // 4 × 4 city blocks
export function robloxCity() {
  const T = [], P = [], S = [];
  const half = (N * CELL) / 2;
  // the ground: grass-green studs, then concrete streets with dashes and crossings, and sidewalks
  // (Roblox builds with "parts" of any size, so the baseplate, streets and sidewalks are long parts, not thousands of cubes)
  const g = []; box(g, 0, FLOOR - 0.02, 0, 'studs', N * CELL + 14, 1, N * CELL + 14);
  T.push({ type: 'build', name: 'Baseplate', at: [0, 0, 0], rot: 0, blocks: g });
  const st = [];
  for (let i = 0; i <= N; i++) {
    const c = -half + i * CELL; // a street runs along x and one along z through this line
    box(st, 0, FLOOR, c, 'concrete', N * CELL + 10, 1, ROAD); box(st, c, FLOOR + 0.001, 0, 'concrete', ROAD, 1, N * CELL + 10);
    for (let k = -half - 2; k <= half + 2; k += 3) { box(st, k, 0.03, c, 'plasticYellow', 1.6, 0.04, 0.2); box(st, c, 0.03, k, 'plasticYellow', 0.2, 0.04, 1.6); }
  }
  T.push({ type: 'build', name: 'Streets', at: [0, 0, 0], rot: 0, blocks: st });

  // what goes in each city block: one big building, or two small ones back to back (facing both streets)
  const plan = [
    [['pizza', 'Pizza Place'], ['cafe', 'Café']], [['arcade', 'Arcade']], [['cinema', 'Cinema']], [['school', 'School']],
    [['hospital', 'Hospital']], [['police', 'Police Station']], [['fire', 'Fire Station']], [['bank', 'Bank']],
    [['gym', 'Gym']], [['toys', 'Toy Shop'], ['clothes', 'Clothes Shop']], [['market', 'Supermarket']], [['apartments', 'Blue Apartments']],
    [['obbyTower', 'Obby Tower']], [['apartments', 'Green Apartments', 6, 'plasticGreen']],
  ];
  const DEPTH = { pizza: 5, cafe: 5, arcade: 6, cinema: 8, school: 7, hospital: 7, police: 6, fire: 7, bank: 6, gym: 6, toys: 5, clothes: 5, market: 7, apartments: 6, obbyTower: 6 };
  let k = 0; const r = rng(3);
  for (let bx = 0; bx < N; bx++) for (let bz = 0; bz < N; bz++) {
    const cx = -half + bx * CELL + CELL / 2, cz = -half + bz * CELL + CELL / 2;
    const side = CELL - ROAD; // the block between the streets
    const sw = []; // sidewalk round the block
    for (const z of [-1, 1]) box(sw, 0, FLOOR + 0.12, z * (side / 2 - 1), 'smooth', side, 1, 2);
    for (const x of [-1, 1]) box(sw, x * (side / 2 - 1), FLOOR + 0.121, 0, 'smooth', 2, 1, side - 4);
    // the park and the spawn plaza in the two middle blocks
    if ((bx === 1 || bx === 2) && bz === 1) {
      const pk = [];
      if (bx === 1) {
        box(pk, 0, FLOOR + 0.1, 0, 'plasticGreen', 19, 1, 19);
        for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) if (Math.abs(x) === 2 || Math.abs(z) === 2) box(pk, x, 0, z, 'smooth', 1, 0.8, 1); else box(pk, x, 0, z, 'water', 1, 0.6, 1);
        box(pk, 0, 0, 0, 'smooth', 0.6, 2, 0.6); box(pk, 0, 2, 0, 'water', 1.2, 0.3, 1.2);
        const rr = rng(4); for (const [x, z] of [[-7, -7], [7, -7], [-7, 7], [7, 6], [-7, 0]]) blobTree(pk, x, z, rr);
        // the playground: a slide and a swing frame
        for (let y = 0; y < 3; y++) box(pk, 5, y, 0, 'plasticBlue', 0.2, 1, 0.2);
        box(pk, 5.5, 3, 0.5, 'plasticBlue', 1.2, 0.2, 1.2); for (let i = 0; i < 6; i++) box(pk, 6.5 + i * 0.4, 2.8 - i * 0.5, 0.5, 'plasticYellow', 0.6, 0.15, 1);
        for (const x of [2.5, 5.5]) { box(pk, x, 0, -5, 'plasticRed', 0.2, 3, 0.2); }
        box(pk, 4, 3, -5, 'plasticRed', 3.2, 0.2, 0.2);
        T.push({ type: 'build', name: 'Park', at: [cx, 0, cz], rot: 0, blocks: pk });
        for (const x of [3.3, 4.7]) { const sw2 = []; box(sw2, 0, 0, 0, 'metal', 0.05, 2.2, 0.05); box(sw2, 0, -0.1, 0, 'plasticBlack', 0.6, 0.1, 0.4); thingIn(T, 'Swing', { at: [cx, 0, cz], rot: 0, name: 'Park' }, [x, 0.8, -5], sw2); }
        P.push(['Kid on the slide', { at: [cx, 0, cz], rot: 0 }, [5.5, 3.2, 0.5], 90, 'sport']);
        S.push(['🌳 The park', { at: [cx, 0, cz], rot: 0 }, [0, 6, 14], [0, 1, 0]]);
      } else {
        box(pk, 0, FLOOR + 0.1, 0, 'plasticWhite', 19, 1, 19);
        fill(pk, -3, 0, -3, 3, 0, 3, 'smooth', 0.3); box(pk, 0, 0.3, 0, 'plasticBlue', 4, 0.1, 4); box(pk, 0, 0.4, 0, 'neon', 2, 0.05, 2);
        T.push({ type: 'build', name: 'Spawn plaza', at: [cx, 0, cz], rot: 0, blocks: pk });
        S.push(['🟦 Spawn plaza', { at: [cx, 0, cz], rot: 0 }, [0, 7, 16], [0, 1, 0]]);
      }
      T.push({ type: 'build', name: 'Sidewalk', at: [cx, 0, cz], rot: 0, blocks: sw });
      continue;
    }
    T.push({ type: 'build', name: 'Sidewalk', at: [cx, 0, cz], rot: 0, blocks: sw });
    const here = plan[k++] || [];
    // the front of a building is at the sidewalk; a second one stands back to back, facing the other street
    here.forEach(([kind, name, ...extra], i) => {
      const dz = side / 2 - 2 - DEPTH[kind];
      const h = { type: 'build', name, at: [cx, 0, cz + (i ? -dz : dz)], rot: i ? Math.PI : 0 };
      BUILDINGS[kind](h, T, P, S, ...extra);
    });
    // street lamps on the corners
    for (const [x, z] of [[-1, -1], [1, 1]]) streetLamp(T, T.length, [cx + x * (side / 2 - 1), 0, cz + z * (side / 2 - 1)]);
  }
  // traffic lights at a few crossings, cars parked and on the road
  let n = 1;
  for (const [x, z] of [[-CELL, 0], [0, 0], [CELL, 0], [0, CELL], [0, -CELL]]) trafficLight(T, n++, [x + ROAD / 2 + 0.5, 0, z + ROAD / 2 + 0.5], 0);
  const colors = ['plasticRed', 'plasticBlue', 'plasticYellow', 'plasticWhite', 'plasticBlack', 'plasticGreen', 'plasticOrange', 'plasticPurple'];
  n = 1;
  for (let i = 0; i < 14; i++) {
    const along = (r() - 0.5) * N * CELL * 0.9, line = -half + Math.floor(r() * (N + 1)) * CELL;
    const lane = (r() < 0.5 ? -1 : 1) * 1.8;
    if (i % 2) car(T, 'Car ' + n++, [along, 0, line + lane], lane > 0 ? Math.PI / 2 : -Math.PI / 2, colors[i % colors.length]);
    else car(T, 'Car ' + n++, [line + lane, 0, along], lane > 0 ? Math.PI : 0, colors[i % colors.length]);
  }
  // a bus at the spawn plaza
  { const bus = []; box(bus, 0, 0.4, 0, 'plasticYellow', 2.4, 2.4, 8); for (let z = -3; z <= 3; z += 1.5) { box(bus, -1.21, 1.7, z, 'glass', 0.05, 0.8, 1.2); box(bus, 1.21, 1.7, z, 'glass', 0.05, 0.8, 1.2); }
    for (const [x, z] of [[-1.2, 2.8], [1.2, 2.8], [-1.2, -2.8], [1.2, -2.8]]) box(bus, x, 0, z, 'plasticBlack', 0.4, 0.8, 0.8);
    T.push({ type: 'build', name: 'Bus', at: [CELL / 2 + 0.5, 0, -half + CELL * 1 - 2], rot: Math.PI / 2, blocks: bus }); }

  // the people: [name, where (in a building), outfit]
  const people = P.map(([name, h, local, turn, outfit]) => [name, toWorld(local, h.at, h.rot), (turn * Math.PI) / 180 + (h.rot || 0), outfit]);
  const places = S.map(([name, h, cam, look]) => ({ name, cam: toWorld(cam, h.at, h.rot), look: toWorld(look, h.at, h.rot) }));
  return {
    things: T, people, places, time: 13,
    camera: { edit: [-18, 34, half + 40], target: [0, 2, 0], shot: [CELL / 2, 3, -half + CELL + 14], look: [CELL / 2, 1.5, -half + CELL] },
  };
}
