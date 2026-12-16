// The blocky game's OWN mob models, read from Mojang's official sample pack (github.com/Mojang/bedrock-samples)
// in the viewer's browser, the same way the real textures are. Nothing of theirs is stored in this app:
// this file only says which official file belongs to which mob, and how to read it.
//
// A model file lists "bones" (parts that turn around a pivot) and "cubes" (boxes with a spot on the skin picture).
// Numbers are in pixels (16 = one block); the mob looks toward -z, and +x is its left side.
import * as THREE from 'three';

export const GEO_BASE = 'https://raw.githubusercontent.com/Mojang/bedrock-samples/main/resource_pack/models/entity/';
const PX = 1 / 16, D = Math.PI / 180;

// kind = how its parts are named for the app's moves (see autoJoints)
// pose = the turns the game itself gives the parts when the mob stands still (from the official animation files);
//        rot turns the part and what hangs from it, hold turns only its own boxes (the game lays the cat's body flat this way)
// hide = parts the game does not show in the normal state (from the official render files)
const g = (file, id, kind, extra = {}) => ({ file, id, kind, ...extra });
const ZOMBIE_ARMS = { rightarm: { rot: [-90, 0, 0] }, leftarm: { rot: [-90, 0, 0] } };
export const OFFICIAL_MOBS = {
  pig: g('pig.v3.geo.json', 'geometry.pig.v3', 'quad'),
  cow: g('cow.v2.geo.json', 'geometry.cow.v2', 'quad'),
  mooshroom: g('mooshroom.v2.geo.json', 'geometry.mooshroom.v2', 'quad'),
  sheep: g('sheep.geo.json', 'geometry.sheep.v1.8', 'quad'),
  creeper: g('creeper.geo.json', 'geometry.creeper.v1.8', 'quad'),
  wolf: g('wolf.geo.json', 'geometry.wolf', 'quad', { pose: { body: { rot: [90, 0, 0] }, upperbody: { rot: [90, 0, 0] } }, names: { upperbody: 'mane' } }),
  chicken: g('chicken.geo.json', 'geometry.chicken.v1.12', 'bird'),
  cat: g('cat.geo.json', 'geometry.cat', 'cat', { pose: { body: { hold: [90, 0, 0] }, tail1: { rot: [-51.57, 0, 0] }, tail2: { rot: [62, 0, 0] } } }),
  ocelot: g('ocelot.geo.json', 'geometry.ocelot.v1.8', 'cat', { pose: { body: { hold: [90, 0, 0] }, tail1: { rot: [-51.57, 0, 0] }, tail2: { rot: [62, 0, 0] } } }),
  spider: g('spider.geo.json', 'geometry.spider.v1.8', 'spider', {
    pose: Object.fromEntries([[45, -45], [-45, 45], [22.5, -33.3], [-22.5, 33.3], [-22.5, -33.3], [22.5, 33.3], [-45, -45], [45, 45]].map(([y, z], i) => ['leg' + i, { rot: [0, y, z] }])),
  }),
  zombie: g('zombie.geo.json', 'geometry.zombie.v1.8', 'biped', { pose: ZOMBIE_ARMS }),
  husk: g('husk.geo.json', 'geometry.zombie.husk.v1.8', 'biped', { pose: ZOMBIE_ARMS }),
  drowned: g('drowned.geo.json', 'geometry.zombie.drowned.v1.16', 'biped', { pose: ZOMBIE_ARMS }),
  zombieVillager: g('zombie_villager_v2.geo.json', 'geometry.zombie.villager_v2', 'biped', { pose: ZOMBIE_ARMS }),
  zombiePiglin: g('piglin.geo.json', 'geometry.piglin', 'biped'),
  skeleton: g('skeleton.geo.json', 'geometry.skeleton.v1.8', 'biped'),
  stray: g('stray.geo.json', 'geometry.skeleton.stray.v1.8', 'biped', { overlay: ['stray_armor.geo.json', 'geometry.stray.armor.v1.8', 'entity/skeleton/stray_overlay.png'] }),
  witherSkeleton: g('wither_skeleton.geo.json', 'geometry.skeleton.wither.v1.8', 'biped'),
  bogged: g('bogged.geo.json', 'geometry.skeleton.bogged', 'biped', { overlay: ['bogged_armor.geo.json', 'geometry.bogged.armor', 'entity/skeleton/bogged_clothes.png'] }),
  enderman: g('enderman.geo.json', 'geometry.enderman.v1.8', 'biped'),
  pillager: g('pillager.geo.json', 'geometry.pillager', 'biped'),
  vindicator: g('vindicator.geo.json', 'geometry.vindicator.v1.8', 'villager', { hide: ['rightarm', 'leftarm', 'rightitem', 'leftitem'] }),
  evoker: g('evoker.geo.json', 'geometry.evoker.v1.8', 'villager', { hide: ['rightarm', 'leftarm', 'rightitem', 'leftitem'] }),
  villager: g('villager_v2.geo.json', 'geometry.villager_v2', 'villager'),
  witch: g('witch.geo.json', 'geometry.villager.witch.v1.8', 'villager'),
  ironGolem: g('iron_golem.geo.json', 'geometry.irongolem', 'golem'),
  snowGolem: g('snow_golem.geo.json', 'geometry.snowgolem.v1.8', 'snow', { pose: { arm1: { pos: [5, 0, 0], rot: [0, 0, 57.3] }, arm2: { pos: [-5, 0, 0], rot: [0, 180, -57.3] } } }),
};
// where a parent model lives when it is in another file
const PARENT_FILE = { 'geometry.villager.v1.8': 'villager.geo.json' };

// ---- reading the files ----
const fileCache = new Map();
function fetchFile(name) {
  if (!fileCache.has(name)) {
    fileCache.set(name, fetch(GEO_BASE + name).then((r) => { if (!r.ok) throw new Error('model ' + r.status); return r.text(); })
      .then((t) => JSON.parse(t.replace(/^\s*\/\/.*$/gm, '')))
      .catch((e) => { fileCache.delete(name); throw e; }));
  }
  return fileCache.get(name);
}
// find one model in a file (both the old and the new way of writing them)
function findModel(json, id) {
  for (const [k, v] of Object.entries(json)) {
    if (!k.startsWith('geometry.')) continue;
    const [name, parent] = k.split(':');
    if (name === id) return { bones: v.bones || [], tw: v.texturewidth, th: v.textureheight, parent };
  }
  for (const m of json['minecraft:geometry'] || []) {
    if (m.description.identifier === id) return { bones: m.bones || [], tw: m.description.texture_width, th: m.description.texture_height };
  }
  return null;
}
// a model and the model it is built on: parts with the same name get the new cubes added on top
async function readModel(file, id) {
  const m = findModel(await fetchFile(file), id);
  if (!m) throw new Error('no model ' + id);
  if (!m.parent) return m;
  const base = await readModel(PARENT_FILE[m.parent] || file, m.parent);
  const bones = base.bones.map((b) => ({ ...b, cubes: [...(b.cubes || [])] }));
  for (const b of m.bones) {
    const old = bones.find((x) => x.name === b.name);
    if (old) Object.assign(old, { ...b, cubes: [...old.cubes, ...(b.cubes || [])] });
    else bones.push(b);
  }
  return { bones, tw: m.tw || base.tw, th: m.th || base.th };
}
const modelCache = new Map();
export function loadOfficialModel(key) {
  const M = OFFICIAL_MOBS[key];
  if (!M) return Promise.reject(new Error('no official model for ' + key));
  if (!modelCache.has(key)) modelCache.set(key, readModel(M.file, M.id).catch((e) => { modelCache.delete(key); throw e; }));
  return modelCache.get(key);
}
export async function loadOverlay(key) {
  const o = OFFICIAL_MOBS[key] && OFFICIAL_MOBS[key].overlay;
  return o ? readModel(o[0], o[1]) : null;
}

// ---- turning a model into 3D parts ----
// the file's numbers → our scene: the mob turns round to face us (+z), and pixels become blocks.
// (Its right side stays at -x, its left at +x, as in the file.)
const P = (v) => new THREE.Vector3(v ? +v[0] : 0, v ? +v[1] : 0, v ? -v[2] : 0).multiplyScalar(PX);
const turn = (r) => new THREE.Euler((r[0] || 0) * D, -(r[1] || 0) * D, -(r[2] || 0) * D, 'ZYX');

// which part of the skin picture goes on each side of a box: [x1, y1, x2, y2] (x1,y1 = the corner the side starts at)
function boxFaces(c) {
  const [u, v] = c.uv || [0, 0], [w, h, d] = c.size.map((s) => +s);
  const f = {
    east: [u, v + d, u + d, v + d + h], west: [u + d + w, v + d, u + 2 * d + w, v + d + h],
    up: [u + d + w, v + d, u + d, v], down: [u + d + 2 * w, v, u + d + w, v + d],
    south: [u + 2 * d + w, v + d, u + 2 * d + 2 * w, v + d + h], north: [u + d, v + d, u + d + w, v + d + h],
  };
  if (c.mirror) {
    for (const k in f) { const [a, b, x, y] = f[k]; f[k] = [x, b, a, y]; }
    [f.east, f.west] = [f.west, f.east];
  }
  return f;
}
function perFaceUV(c) {
  const f = {};
  for (const k of ['north', 'south', 'east', 'west', 'up', 'down']) {
    const s = c.uv[k];
    if (s && s.uv) { const [x, y] = s.uv, [w, h] = s.uv_size || [0, 0]; f[k] = [x, y, x + w, y + h]; }
  }
  return f;
}
const SIDE_ORDER = ['east', 'west', 'up', 'down', 'south', 'north']; // the order the box's sides are stored in
function cubeMesh(c, mat, TW, TH) {
  const grow = (c.inflate || 0) * 2, [w, h, d] = c.size.map((s) => +s);
  const geo = new THREE.BoxGeometry(Math.max(w + grow, 0.001), Math.max(h + grow, 0.001), Math.max(d + grow, 0.001));
  const faces = c.uv && !Array.isArray(c.uv) ? perFaceUV(c) : boxFaces(c);
  const uv = geo.attributes.uv, idx = geo.index.array.slice();
  const keepTri = [];
  SIDE_ORDER.forEach((k, s) => {
    const r = faces[k];
    if (!r) return; // a side with no picture is left out
    const [x1, y1, x2, y2] = r;
    uv.setXY(s * 4, x1 / TW, 1 - y1 / TH); uv.setXY(s * 4 + 1, x2 / TW, 1 - y1 / TH);
    uv.setXY(s * 4 + 2, x1 / TW, 1 - y2 / TH); uv.setXY(s * 4 + 3, x2 / TW, 1 - y2 / TH);
    keepTri.push(...idx.slice(s * 6, s * 6 + 6));
  });
  if (keepTri.length < idx.length) geo.setIndex(keepTri);
  const SIDE_NAME = { north: 'front', south: 'back', east: 'right side', west: 'left side', up: 'top', down: 'bottom' };
  const sides = [];
  for (const k of ['north', 'south', 'east', 'west', 'up', 'down']) {
    const r = faces[k]; if (!r) continue;
    const x = Math.min(r[0], r[2]), y = Math.min(r[1], r[3]), sw = Math.abs(r[2] - r[0]), sh = Math.abs(r[3] - r[1]);
    if (sw >= 1 && sh >= 1) sides.push([SIDE_NAME[k], x / TW, y / TH, sw / TW, sh / TH]);
  }
  // the sides above are named as the modelling tools name them (looking at the mob from its front); turn it to face us
  geo.rotateY(Math.PI); geo.scale(PX, PX, PX);
  const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true;
  m.userData.skinSides = sides; // [side, x, y, w, h] as parts of the picture's width and height
  m.position.copy(P([+c.origin[0] + w / 2, +c.origin[1] + h / 2, +c.origin[2] + d / 2]));
  return m;
}

// build the parts; returns { top, bones: name → group } (lower-case names)
function buildBones(model, mat, TW, TH, opts = {}) {
  const top = new THREE.Group(), bones = {}, pivots = {};
  const hide = new Set((opts.hide || []).map((s) => s.toLowerCase()));
  for (const b of model.bones) {
    const n = b.name.toLowerCase(), grp = new THREE.Group(); grp.name = b.name;
    pivots[n] = P(b.pivot);
    if (b.rotation) grp.rotation.copy(turn(b.rotation));
    const pose = opts.pose && opts.pose[n];
    if (pose && pose.rot) { grp.quaternion.multiply(new THREE.Quaternion().setFromEuler(turn(pose.rot))); }
    // the shape itself sits in a holder at the pivot (a still-pose turn of only the shape goes there)
    const holder = new THREE.Group(); grp.add(holder); grp.userData.holder = holder;
    if (b.bind_pose_rotation) holder.rotation.copy(turn(b.bind_pose_rotation));
    if (pose && pose.hold) holder.rotation.copy(turn(pose.hold));
    if (pose && pose.pos) holder.position.copy(P(pose.pos));
    if (!b.neverRender && !hide.has(n)) {
      (b.cubes || []).forEach((c, ci) => {
        const m = cubeMesh({ mirror: b.mirror, ...c }, mat, TW, TH);
        m.userData.skinPart = b.name + (b.cubes.length > 1 ? ' ' + (ci + 1) : '');
        if (c.rotation) {
          // a turned box turns round its own pivot, or round its middle when it has none
          const cp = c.pivot ? P(c.pivot) : m.position.clone(), pg = new THREE.Group();
          pg.position.copy(cp).sub(pivots[n]); pg.rotation.copy(turn(c.rotation));
          m.position.sub(cp); pg.add(m); holder.add(pg);
        } else { m.position.sub(pivots[n]); holder.add(m); }
      });
    }
    bones[n] = grp;
  }
  // hook each part to its parent (a part can come before its parent in the file)
  for (const b of model.bones) {
    const n = b.name.toLowerCase(), p = b.parent && b.parent.toLowerCase(), grp = bones[n];
    const parent = p && bones[p] ? bones[p] : top;
    grp.position.copy(pivots[n]).sub(parent === top ? new THREE.Vector3() : pivots[p]);
    parent.add(grp);
  }
  return { top, bones, pivots };
}

// which official part is which app joint (so the ready-made moves and buttons work)
function autoJoints(kind, bones, pivots, names = {}) {
  // the mob's right side is at -x; parts that turn round the middle (golem arms) are told apart by where their boxes are
  const J = {}, side = (n) => {
    if (Math.abs(pivots[n].x) > 1e-4) return pivots[n].x < 0 ? 'R' : 'L';
    const c = new THREE.Box3().setFromObject(bones[n]).getCenter(new THREE.Vector3());
    return c.x < 0 ? 'R' : 'L';
  };
  const has = (n) => bones[n] && n;
  const put = (app, n) => { if (n && bones[n] && !J[app]) J[app] = n; };
  for (const [n, app] of Object.entries(names)) put(app, n);
  put('body', has('body') || has('body0') || has('piece2'));
  put('head', has('head'));
  const all = Object.keys(bones);
  const legs = all.filter((n) => /^(leg\d|rightleg|leftleg|backleg[lr]|frontleg[lr])$/.test(n));
  if (kind === 'quad' || kind === 'cat') {
    for (const n of legs) {
      const back = n.startsWith('back') || (!n.startsWith('front') && pivots[n].z < 0); // the back is at -z once it faces us
      put('leg' + (back ? 'B' : 'F') + side(n), n);
    }
    put('tail', has('tail') || has('tail1')); put('tail2', has('tail2'));
  } else if (kind === 'bird') {
    for (const n of legs) put('leg' + side(n), n);
    for (const n of all.filter((n) => /^wing\d$/.test(n))) put('wing' + side(n), n);
  } else if (kind === 'spider') {
    put('abdomen', has('body1'));
    for (const n of legs) { const i = +n.slice(3); put('leg' + (4 - Math.floor(i / 2)) + side(n), n); }
  } else if (kind === 'snow') {
    put('chest', has('piece1'));
    for (const n of all.filter((n) => /^arm\d$/.test(n))) put('arm' + side(n), n);
  } else {
    // two legs: biped, villager, golem
    for (const n of legs) put('leg' + side(n), n);
    if (kind === 'villager') { put('nose', has('nose')); put('arms', has('arms')); }
    for (const n of all.filter((n) => /^(rightarm|leftarm|arm\d)$/.test(n))) put('arm' + side(n), n);
    put('nose', has('nose'));
  }
  return J;
}

// make the whole mob: returns { root, J } like the app's own mob models
export function buildOfficialMob(key, model, picture, overlay = null, overlayPicture = null) {
  const M = OFFICIAL_MOBS[key];
  const TW = model.tw || picture.image.width, TH = model.th || picture.image.height;
  const mat = new THREE.MeshStandardMaterial({ map: picture, roughness: 1, alphaTest: 0.1, side: THREE.DoubleSide });
  const { top, bones, pivots } = buildBones(model, mat, TW, TH, M);
  if (overlay && overlayPicture) {
    // the clothes layer (stray, bogged): its boxes go on the matching parts
    const om = new THREE.MeshStandardMaterial({ map: overlayPicture, roughness: 1, alphaTest: 0.1, side: THREE.DoubleSide });
    const o = buildBones(overlay, om, overlay.tw || overlayPicture.image.width, overlay.th || overlayPicture.image.height, M);
    for (const [n, grp] of Object.entries(o.bones)) {
      const into = bones[n];
      if (into) for (const ch of [...grp.userData.holder.children]) into.userData.holder.add(ch);
    }
  }
  top.updateMatrixWorld(true);
  const map = autoJoints(M.kind, bones, pivots, M.names);
  const root = new THREE.Group(); root.add(top); root.updateMatrixWorld(true);
  const J = { root };
  for (const [app, n] of Object.entries(map)) J[app] = bones[n];
  // the app's part order: the body carries the head and (for animals) the legs; people's legs hang from the root.
  // Re-hanging keeps every part where it is; it only changes what follows what when it moves.
  const joints = new Set(Object.values(J));
  const jointAbove = (grp) => { for (let p = grp.parent; p && p !== root; p = p.parent) if (joints.has(p)) return p; return null; };
  const twoLegs = !['quad', 'cat', 'bird', 'spider'].includes(M.kind);
  if (J.body) {
    root.attach(J.body);
    for (const [app, grp] of Object.entries(J)) {
      if (app === 'root' || app === 'body') continue;
      if (twoLegs && /^leg[LR]$/.test(app)) root.attach(grp);
      else if (!jointAbove(grp)) J.body.attach(grp);
    }
  }
  for (const k in J) if (k !== 'root') { let mesh = null; J[k].traverse((m) => { if (!mesh && m.isMesh) mesh = m; }); J[k].userData.mesh = mesh || J[k]; }
  return { root, J };
}
