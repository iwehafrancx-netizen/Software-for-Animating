// Sunny City: a big low-poly town (smooth shapes, not blocks), for Roblox-style animations.
//   · a grid of roads with crossings, street lamps and pavement
//   · about 30 buildings you can walk into (js/houses.js): shops, cafés, offices, flats, hotels and tall towers,
//     each facing its street, with stairs to every floor and furniture inside
//   · a park with a fountain and trees
//   · real-looking cars (sedan, taxi, police car, vans, trucks, ambulance, fire truck) parked and on the road
//   · low-poly people with hair and clothes, already rigged
// The models are free CC0 art (Kenney, via the NetForge CC0 library) kept in models/city/ (see CREDITS.txt).
// Each building, car and tree is its own thing, so it can be clicked, moved and animated.
import * as THREE from 'three';
import { KINDS, STOREY } from './houses.js';

// k: how many app units one model unit becomes (people are about 2 units tall)
export const CITY = {
  building_a: { name: 'Office', k: 7 }, building_b: { name: 'Office', k: 7 }, building_c: { name: 'Shop', k: 7 },
  building_d: { name: 'Apartments', k: 7 }, building_e: { name: 'Store', k: 7 }, building_f: { name: 'Apartments', k: 7 },
  building_g: { name: 'Hotel', k: 7 }, building_h: { name: 'Office', k: 7 },
  skyscraper_a: { name: 'Tower', k: 7 }, skyscraper_b: { name: 'Skyscraper', k: 7 }, skyscraper_c: { name: 'Skyscraper', k: 7 },
  sedan: { name: 'Car', k: 1.5, car: true }, sedan_sports: { name: 'Sports car', k: 1.5, car: true }, taxi: { name: 'Taxi', k: 1.5, car: true },
  police_car: { name: 'Police car', k: 1.5, car: true }, van: { name: 'Van', k: 1.5, car: true }, delivery_van: { name: 'Delivery van', k: 1.5, car: true },
  truck: { name: 'Pickup truck', k: 1.5, car: true }, ambulance: { name: 'Ambulance', k: 1.5, car: true }, firetruck: { name: 'Fire truck', k: 1.5, car: true },
  garbage_truck: { name: 'Garbage truck', k: 1.5, car: true },
  tree_oak: { name: 'Tree', k: 4.5 }, tree_pine: { name: 'Pine tree', k: 4.5 }, tree_fat: { name: 'Tree', k: 4.5 }, tree_palm: { name: 'Palm tree', k: 4.5 },
  tree_autumn: { name: 'Autumn tree', k: 4.5 }, bush: { name: 'Bush', k: 4 }, bush_large: { name: 'Bush', k: 4 }, fence: { name: 'Fence', k: 3 },
  'kc-road-straight': { k: 10 }, 'kc-road-straight-lightposts': { k: 10 }, 'kc-road-corner': { k: 10 }, 'kc-road-split': { k: 10 }, 'kc-road-intersection': { k: 10 },
  'kc-pavement': { k: 10 }, 'kc-pavement-fountain': { k: 10 }, 'kc-grass': { k: 10 }, 'kc-grass-trees': { k: 10 }, 'kc-grass-trees-tall': { k: 10 },
};
export const CARS = Object.keys(CITY).filter((k) => CITY[k].car);

const T = 10; // one road tile, in app units
const N = 13; // tiles across
const SINK = 0.45; // ground tiles are pushed down so their top is just above the floor
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const M = (x, y, z, rot, k) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot), new THREE.Vector3(k, k, k)).toArray().map((v) => +v.toFixed(4));

// the road pieces and the sides they join (S = +z, N = -z, E = +x, W = -x), before turning
const PIECES = [['kc-road-intersection', 'NSEW'], ['kc-road-split', 'WES'], ['kc-road-corner', 'SW'], ['kc-road-straight', 'NS']];
const DIR = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
function turned(side, a) { const [x, z] = DIR[side]; const c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a)); const x2 = x * c + z * s, z2 = -x * s + z * c; return Object.keys(DIR).find((d) => DIR[d][0] === x2 && DIR[d][1] === z2); }
function roadPiece(need) {
  const want = [...need].sort().join('');
  for (const [file, sides] of PIECES) for (let q = 0; q < 4; q++) {
    const a = q * Math.PI / 2;
    if ([...sides].map((d) => turned(d, a)).sort().join('') === want) return [file, a];
  }
  return ['kc-road-intersection', 0];
}

export function lowCity() {
  const R = rng(7), things = [], ground = [], people = [], houses = [];
  const half = (N - 1) / 2, X = (i) => (i - half) * T;
  const isRoad = (i, j) => i >= 0 && j >= 0 && i < N && j < N && (i % 4 === 0 || j % 4 === 0);
  const add = (item, at, rot = 0, name = null) => things.push({ type: 'model', name: name || CITY[item].name, at, rot, data: { builtin: 'city', item } });
  // the park: the city block in the middle-left
  const inPark = (i, j) => i > 4 && i < 8 && j > 4 && j < 8;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = X(i), z = X(j);
    if (isRoad(i, j)) {
      const need = Object.keys(DIR).filter((d) => isRoad(i + DIR[d][0], j + DIR[d][1]));
      let [file, a] = roadPiece(need);
      if (file === 'kc-road-straight' && (i + j) % 2 === 0) file = 'kc-road-straight-lightposts';
      ground.push({ type: 'model', data: { builtin: 'city', item: file }, m: M(x, -SINK, z, a, T) });
      continue;
    }
    if (inPark(i, j)) {
      // the middle is an open square (where the characters start), with the fountain just behind it
      const item = i === 6 && j === 6 ? 'kc-pavement' : i === 6 && j === 5 ? 'kc-pavement-fountain' : i !== 6 && j !== 6 ? (i === 5 ? 'kc-grass-trees' : 'kc-grass-trees-tall') : 'kc-grass';
      ground.push({ type: 'model', data: { builtin: 'city', item }, m: M(x, -SINK, z, 0, T) });
      continue;
    }
    ground.push({ type: 'model', data: { builtin: 'city', item: 'kc-pavement' }, m: M(x, -SINK, z, 0, T) });
    // a building on every lot, its front (+z) to the nearest road
    const face = ['S', 'N', 'E', 'W'].find((d) => isRoad(i + DIR[d][0], j + DIR[d][1])) || 'S';
    const rot = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 }[face];
    // every building can be walked into: a door at the front, stairs to every floor, furniture inside
    const centre = (i % 4 === 2 && j % 4 === 2);
    const nearPark = Math.abs(i - 6) <= 3 && Math.abs(j - 6) <= 3;
    const kind = centre ? 'tower' : nearPark && R() < 0.75 ? (R() < 0.5 ? 'shop' : 'cafe') : ['shop', 'cafe', 'office', 'apartments', 'apartments', 'hotel'][Math.floor(R() * 6)];
    const [f0, f1] = KINDS[kind].floors, floors = f0 + Math.floor(R() * (f1 - f0 + 1));
    const size = centre ? 9 : 7.6 + Math.round(R() * 2) * 0.4;
    const seed = 1 + i * 31 + j * 7;
    const name = KINDS[kind].label;
    things.push({ type: 'model', name, at: [x, -0.05, z], rot, data: { builtin: 'house', kind, floors, w: size, d: size, seed } });
    houses.push({ kind, at: [x, z], rot, d: size, floors });
  }
  things.unshift({ type: 'model', name: 'Streets', at: [0, 0, 0], data: { builtin: 'combo', natural: true, parts: ground } });
  // trees along the park and a few on the corners
  // a few trees on the grass beside the square
  for (const [x, z, t] of [[-8, -2, 'tree_oak'], [8, 2, 'tree_fat'], [-7, 4, 'tree_autumn'], [7, -4, 'tree_pine']]) add(t, [x, 0.15, z]);
  // cars: parked along the kerbs and a few on the road (lanes are 2.6 units from the middle of the road)
  const lanes = [];
  for (const r of [0, 4, 8, 12]) for (let s = 0; s < N; s++) if (s % 4) { lanes.push([X(r), X(s), 0]); lanes.push([X(s), X(r), 1]); }
  for (let n = 0; n < 22; n++) {
    const [lx, lz, alongX] = lanes[Math.floor(R() * lanes.length)];
    const side = R() < 0.5 ? -1 : 1, car = CARS[n % CARS.length];
    const off = side * 2.6, jit = (R() - 0.5) * 4;
    const at = alongX ? [lx + jit, 0.05, lz + off] : [lx + off, 0.05, lz + jit];
    // the cars face -z: drive on the right-hand side
    const rot = alongX ? (side > 0 ? -Math.PI / 2 : Math.PI / 2) : (side > 0 ? 0 : Math.PI);
    if (things.some((t) => t.data.builtin === 'city' && CITY[t.data.item].car && Math.hypot(t.at[0] - at[0], t.at[2] - at[2]) < 6)) continue;
    add(car, at, rot);
  }
  // people on the pavement around the park
  // (not the starter characters, so nobody has a twin)
  const ids = ['crowd_spectator_man_white_tshirt_beard', 'crowd_spectator_woman_pink_tshirt', 'radio_host_lu', 'crowd_spectator_man_red_shirt_cap', 'mentor_zelia', 'crowd_spectator_man_navy_suit_tie'];
  // in a loose circle round the square, facing the middle
  ids.forEach((id, n) => { const a = Math.PI * (0.25 + n * 0.3), px = Math.cos(a) * 4.2, pz = -Math.sin(a) * 4.2; people.push([id, [px, 0.15, pz], Math.atan2(-px, -pz)]); });
  const places = [
    ['The square', [12, 10, 18], [0, 1, 0]],
    ['The park', [X(7) + 8, 20, X(7) + 8], [X(6), 0, X(6)]],
    ['Main street', [X(4) + 3, 3, X(12) - 2], [X(4), 2, X(6)]],
    ['Skyscrapers', [X(2) + 20, 30, X(2) + 30], [X(2), 10, X(2)]],
    ['Crossing', [X(8) + 12, 8, X(8) + 12], [X(8), 0, X(8)]],
  ].map(([name, cam, look]) => ({ name, cam, look }));
  // places inside: stand just inside the front door and look in (local +z is the front)
  const inside = (h, lx, ly, lz) => { const c = Math.cos(h.rot), s = Math.sin(h.rot); return [+(h.at[0] + lx * c + lz * s).toFixed(2), ly, +(h.at[1] - lx * s + lz * c).toFixed(2)]; };
  const near = (k) => houses.filter((h) => h.kind === k).sort((a, b) => Math.hypot(...a.at) - Math.hypot(...b.at))[0];
  for (const [label, k] of [['Inside a café', 'cafe'], ['Inside a shop', 'shop'], ['Inside a flat', 'apartments'], ['Office floor', 'office'], ['Tower lobby', 'tower']]) {
    const h = near(k); if (!h) continue;
    const up = k === 'office' ? STOREY : 0;
    places.push({ name: label, cam: inside(h, 1.2, up + 1.85, h.d / 2 - 0.7), look: inside(h, 0.2, up + 1.1, -h.d / 2 + 1.5) });
  }
  return {
    things, realPeople: people, places, time: 14,
    camera: { edit: [14, 12, 24], target: [0, 1, -2], shot: [0, 2.2, 10], look: [0, 1.2, 0] },
  };
}
