// Armatures (rigs): a skeleton of bones that goes inside a 3D model, like in Blender.
//
//   1. pick a rig type (person, four legs, bird, fish, snake, spider, insect)
//   2. the app puts that skeleton inside the model, sized to fit (autoFit)
//   3. the person moves each point to the right place, one step at a time (the wizard in app.js)
//   4. the model is tied to the bones (buildArmature): every point of the model follows the
//      bones near it, so the body bends smoothly, like skin over a skeleton ("automatic weights")
//
// Bones are named like the joints of the built-in characters (armL, shinR, legFL, tail…),
// so every ready-made move for that body type works on any model rigged with it.
//
// Points are kept in the model's own coordinates (as in the file), in obj.data.armature:
//   { type: 'humanoid', face: 0, points: { body: [x, y, z], armL: [...], handL: [...], … } }
import * as THREE from 'three';
import { mergeGeometries } from '../lib/addons/utils/BufferGeometryUtils.js';

// ---- the rig types ----
// p(label, at, hint, opts): a point. `at` is where it usually is: x and z as a part of the width / depth
// (or of the height, for people), y as a part of the height. Front is +z, the left side is +x.
// bones: [name, head point, tip point(s) (the first one that is there), parent bone]
const p = (label, at, hint = '', opt = {}) => ({ label, at, hint, ...opt });
const L = (id) => id.replace(/L$/, 'R');

export const RIG_TYPES = {
  humanoid: {
    label: 'Human', long: 'Human, no fingers', icon: '🧍', units: 'height', view: 'front', family: 'humanoid',
    points: {
      body: p('Hips', [0, 0.52, 0], 'The middle of the body, just above where the legs start. The body bends here.'),
      chest: p('Chest', [0, 0.7, 0], 'The middle of the chest. The upper body bends here.', { optional: true }),
      head: p('Neck', [0, 0.84, 0], 'Where the neck meets the shoulders. The head turns here.'),
      headTop: p('Top of the head', [0, 1, 0], 'The very top of the head.'),
      shoulderL: p('Left collarbone', [0.025, 0.81, 0], 'Near the neck, where the collarbone starts.', { optional: true }),
      armL: p('Left shoulder', [0.11, 0.81, 0], 'Where the arm meets the body. (The character\'s left: on your right when it faces you.)'),
      forearmL: p('Left elbow', [0.15, 0.63, 0], 'Where the arm bends.'),
      handL: p('Left wrist', [0.17, 0.47, 0], 'Where the hand starts.'),
      handEndL: p('Left fingertips', [0.18, 0.37, 0], 'The end of the hand, at the tips of the fingers.', { optional: true }),
      legL: p('Left hip', [0.06, 0.5, 0], 'Where the leg meets the body.'),
      shinL: p('Left knee', [0.065, 0.27, 0], 'Where the leg bends.'),
      footL: p('Left ankle', [0.065, 0.04, 0], 'Where the foot starts.'),
      toeL: p('Left toes', [0.065, 0.01, 0.07], 'The front of the foot.', { optional: true }),
    },
    bones: [['body', 'body', ['chest', 'head'], null], ['chest', 'chest', ['head'], 'body'], ['head', 'head', ['headTop'], 'chest'],
      ['shoulderL', 'shoulderL', ['armL'], 'chest'], ['armL', 'armL', ['forearmL'], 'shoulderL'], ['forearmL', 'forearmL', ['handL'], 'armL'],
      ['handL', 'handL', ['fingers1L', 'index1L', 'handEndL'], 'forearmL'],
      ['legL', 'legL', ['shinL'], null], ['shinL', 'shinL', ['footL'], 'legL'], ['footL', 'footL', ['toeL'], 'shinL']],
  },
  quad: {
    label: 'Four legs', long: 'Four-legged animal (dog, horse, cat…)', icon: '🐕', view: 'side',
    points: {
      body: p('Back hips', [0, 0.62, -0.3], 'Above the back legs, in the middle of the body.'),
      neck: p('Neck', [0, 0.7, 0.3], 'Where the neck starts, above the front legs.', { optional: true }),
      head: p('Head', [0, 0.82, 0.38], 'Where the head turns, at the top of the neck.'),
      headEnd: p('Nose', [0, 0.8, 0.5], 'The tip of the nose.'),
      tail: p('Tail start', [0, 0.68, -0.42], 'Where the tail starts.', { optional: true }),
      tail2: p('Middle of the tail', [0, 0.6, -0.47], 'Halfway along the tail.', { optional: true }),
      tailEnd: p('Tail tip', [0, 0.5, -0.5], 'The end of the tail.', { optional: true }),
      legFL: p('Front left shoulder', [0.3, 0.55, 0.32], 'Where the front left leg meets the body.'),
      shinFL: p('Front left knee', [0.3, 0.3, 0.32], 'Where the front left leg bends.'),
      footFL: p('Front left paw', [0.3, 0.03, 0.32], 'The bottom of the front left leg.'),
      legBL: p('Back left hip', [0.3, 0.55, -0.32], 'Where the back left leg meets the body.'),
      shinBL: p('Back left knee', [0.3, 0.3, -0.34], 'Where the back left leg bends.'),
      footBL: p('Back left paw', [0.3, 0.03, -0.32], 'The bottom of the back left leg.'),
    },
    bones: [['body', 'body', ['neck', 'head'], null], ['neck', 'neck', ['head'], 'body'], ['head', 'head', ['headEnd'], 'neck'],
      ['tail', 'tail', ['tail2', 'tailEnd'], 'body'], ['tail2', 'tail2', ['tailEnd'], 'tail'],
      ['legFL', 'legFL', ['shinFL'], 'body'], ['shinFL', 'shinFL', ['footFL'], 'legFL'],
      ['legBL', 'legBL', ['shinBL'], 'body'], ['shinBL', 'shinBL', ['footBL'], 'legBL']],
  },
  bird: {
    label: 'Bird', long: 'Bird (wings and 2 legs)', icon: '🐦', view: 'side',
    points: {
      body: p('Middle of the body', [0, 0.45, -0.05], 'The middle of the body.'),
      neck: p('Neck', [0, 0.62, 0.15], 'Where the neck starts.', { optional: true }),
      head: p('Head', [0, 0.78, 0.25], 'Where the head turns.'),
      headEnd: p('Beak tip', [0, 0.8, 0.5], 'The tip of the beak.'),
      wingL: p('Left wing start', [0.2, 0.55, 0.05], 'Where the left wing meets the body.'),
      wingTipL: p('Left wing tip', [0.5, 0.5, -0.15], 'The end of the left wing.'),
      tail: p('Tail start', [0, 0.4, -0.3], 'Where the tail feathers start.', { optional: true }),
      tailEnd: p('Tail tip', [0, 0.3, -0.5], 'The end of the tail.', { optional: true }),
      legL: p('Left leg top', [0.1, 0.32, 0], 'Where the left leg meets the body.'),
      shinL: p('Left knee', [0.1, 0.16, 0.02], 'Where the left leg bends.'),
      footL: p('Left foot', [0.1, 0.01, 0.05], 'The foot.'),
    },
    bones: [['body', 'body', ['neck', 'head'], null], ['neck', 'neck', ['head'], 'body'], ['head', 'head', ['headEnd'], 'neck'],
      ['wingL', 'wingL', ['wingTipL'], 'body'], ['tail', 'tail', ['tailEnd'], 'body'],
      ['legL', 'legL', ['shinL'], 'body'], ['shinL', 'shinL', ['footL'], 'legL']],
  },
  fish: {
    label: 'Fish', long: 'Fish (fins and a tail)', icon: '🐟', view: 'side',
    points: {
      body: p('Middle of the body', [0, 0.5, 0], 'The middle of the body.'),
      head: p('Head', [0, 0.5, 0.25], 'Behind the eyes, where the head turns.'),
      headEnd: p('Mouth', [0, 0.5, 0.5], 'The front of the mouth.'),
      finL: p('Left fin start', [0.35, 0.42, 0.12], 'Where the left side fin meets the body.', { optional: true }),
      finTipL: p('Left fin tip', [0.5, 0.35, -0.05], 'The end of the left fin.', { optional: true }),
      tail: p('Tail start', [0, 0.5, -0.22], 'Where the body gets thin towards the tail.'),
      tail2: p('Tail fin start', [0, 0.5, -0.38], 'Where the tail fin starts.'),
      tailEnd: p('Tail tip', [0, 0.5, -0.5], 'The end of the tail fin.'),
    },
    bones: [['body', 'body', ['head'], null], ['head', 'head', ['headEnd'], 'body'], ['finL', 'finL', ['finTipL'], 'body'],
      ['tail', 'tail', ['tail2', 'tailEnd'], 'body'], ['tail2', 'tail2', ['tailEnd'], 'tail']],
  },
  snake: {
    label: 'Snake', long: 'Snake (one long body)', icon: '🐍', view: 'top',
    points: {
      head: p('Neck', [0, 0.5, 0.42], 'Just behind the head.'),
      headEnd: p('Nose', [0, 0.5, 0.5], 'The tip of the nose.'),
      body: p('Body 1', [0, 0.5, 0.32], 'The body, a little behind the head.'),
      ...Object.fromEntries([2, 3, 4, 5, 6, 7, 8].map((k) => ['seg' + k, p('Body ' + k, [0, 0.5, 0.32 - (k - 1) * 0.1], 'The next part of the body, towards the tail.')])),
      tailEnd: p('Tail tip', [0, 0.5, -0.5], 'The end of the tail.'),
    },
    bones: [['body', 'body', ['seg2'], null], ['head', 'head', ['headEnd'], 'body'],
      ...[2, 3, 4, 5, 6, 7, 8].map((k) => ['seg' + k, 'seg' + k, [k < 8 ? 'seg' + (k + 1) : 'tailEnd'], k === 2 ? 'body' : 'seg' + (k - 1)])],
  },
  spider: {
    label: 'Spider', long: 'Spider (8 legs)', icon: '🕷️', view: 'side',
    points: {
      body: p('Front body', [0, 0.42, 0.12], 'The middle of the front part of the body.'),
      head: p('Head', [0, 0.42, 0.3], 'The front of the body, near the eyes.'),
      headEnd: p('Front tip', [0, 0.4, 0.5], 'The very front.'),
      abdomen: p('Back body', [0, 0.48, -0.12], 'Where the big back part starts.'),
      abdEnd: p('Back tip', [0, 0.45, -0.5], 'The very back.'),
      ...Object.fromEntries([1, 2, 3, 4].flatMap((i) => {
        const z = [0.22, 0.14, 0.06, -0.02][i - 1], kz = [0.12, 0.04, -0.06, -0.14][i - 1], fz = [0.25, 0.08, -0.12, -0.3][i - 1];
        return [['leg' + i + 'L', p('Left leg ' + i + ' start', [0.08, 0.42, z], 'Where left leg ' + i + ' (counting from the front) meets the body.')],
          ['knee' + i + 'L', p('Left leg ' + i + ' knee', [0.3, 0.65, z + kz], 'The high bend of left leg ' + i + '.')],
          ['foot' + i + 'L', p('Left leg ' + i + ' tip', [0.5, 0, z + fz], 'Where left leg ' + i + ' touches the ground.')]];
      })),
    },
    bones: [['body', 'body', ['head'], null], ['head', 'head', ['headEnd'], 'body'], ['abdomen', 'abdomen', ['abdEnd'], 'body'],
      ...[1, 2, 3, 4].flatMap((i) => [['leg' + i + 'L', 'leg' + i + 'L', ['knee' + i + 'L'], 'body'], ['knee' + i + 'L', 'knee' + i + 'L', ['foot' + i + 'L'], 'leg' + i + 'L']])],
  },
  insect: {
    label: 'Insect', long: 'Insect (6 legs, wings)', icon: '🐝', view: 'side',
    points: {
      body: p('Middle body', [0, 0.45, 0.05], 'The middle part of the body, where the legs are.'),
      head: p('Head', [0, 0.5, 0.25], 'Where the head turns.'),
      headEnd: p('Front tip', [0, 0.5, 0.5], 'The front of the head.'),
      abdomen: p('Back body', [0, 0.45, -0.12], 'Where the back part starts.'),
      abdEnd: p('Back tip', [0, 0.4, -0.5], 'The very back.'),
      wingL: p('Left wing start', [0.06, 0.65, 0.05], 'Where the left wing meets the body.', { optional: true }),
      wingTipL: p('Left wing tip', [0.5, 0.75, -0.2], 'The end of the left wing.', { optional: true }),
      ...Object.fromEntries([1, 2, 3].flatMap((i) => {
        const z = [0.12, 0.04, -0.04][i - 1], kz = [0.1, 0, -0.1][i - 1], fz = [0.22, 0.02, -0.25][i - 1];
        return [['leg' + i + 'L', p('Left leg ' + i + ' start', [0.06, 0.42, z], 'Where left leg ' + i + ' (counting from the front) meets the body.')],
          ['knee' + i + 'L', p('Left leg ' + i + ' knee', [0.28, 0.5, z + kz], 'Where left leg ' + i + ' bends.')],
          ['foot' + i + 'L', p('Left leg ' + i + ' tip', [0.45, 0, z + fz], 'Where left leg ' + i + ' touches the ground.')]];
      })),
    },
    bones: [['body', 'body', ['head'], null], ['head', 'head', ['headEnd'], 'body'], ['abdomen', 'abdomen', ['abdEnd'], 'body'],
      ['wingL', 'wingL', ['wingTipL'], 'body'],
      ...[1, 2, 3].flatMap((i) => [['leg' + i + 'L', 'leg' + i + 'L', ['knee' + i + 'L'], 'body'], ['knee' + i + 'L', 'knee' + i + 'L', ['foot' + i + 'L'], 'leg' + i + 'L']])],
  },
};

// people with fingers, like Blender's human metarigs: the same body plus a mitten hand (2 fingers) or 5 fingers
const FINGERS5 = ['thumb', 'index', 'middle', 'ring', 'pinky'];
const FINGER_NAME = { thumb: 'thumb', index: 'pointing finger', middle: 'middle finger', ring: 'ring finger', pinky: 'little finger', fingers: 'fingers' };
function withFingers(names, label, long) {
  const H = RIG_TYPES.humanoid, points = { ...H.points }, bones = [...H.bones];
  for (const f of names) {
    const n = f === 'thumb' || f === 'fingers' && names.length === 2 ? 2 : 3; // joints in the finger
    for (let k = 1; k <= n + 1; k++) {
      const id = f + (k > n ? 'Tip' : k) + 'L';
      points[id] = p('Left ' + FINGER_NAME[f] + (k > n ? ' tip' : ' ' + k), [0.18, 0.4, 0], k === 1 ? 'Where the ' + FINGER_NAME[f] + ' starts.' : k > n ? 'The tip of the ' + FINGER_NAME[f] + '.' : 'Where the ' + FINGER_NAME[f] + ' bends.', { optional: true, finger: true });
      if (k <= n) bones.push([f + k + 'L', f + k + 'L', [f + (k === n ? 'Tip' : k + 1) + 'L'], k === 1 ? 'handL' : f + (k - 1) + 'L']);
    }
  }
  return { ...H, label, long, points, bones, fingers: names };
}
RIG_TYPES.humanoid2 = withFingers(['thumb', 'fingers'], 'Human, 2 fingers', 'Human with a thumb and a mitten hand');
RIG_TYPES.humanoid5 = withFingers(FINGERS5, 'Human, 5 fingers', 'Human with 5 fingers on each hand');
RIG_TYPES.humanoid2.icon = '✌️'; RIG_TYPES.humanoid5.icon = '🖐️';
// ---- face rigs: small bones on the head (jaw, eyebrows, eyelids, mouth corners), posed with small boxes ----
const FACE_BITS = {
  jaw: 'Jaw (the mouth opens here)', chin: 'Chin', browL: 'Left eyebrow', browTipL: 'Left eyebrow, outer end',
  lidL: 'Left eyelid', lidTipL: 'Left eyelid, front', mouthL: 'Left corner of the mouth', mouthTipL: 'Left corner of the mouth, end',
};
function withFace(base, long, human) {
  const B = RIG_TYPES[base], points = { ...B.points }, bones = [...B.bones];
  const ids = human ? Object.keys(FACE_BITS) : Object.keys(FACE_BITS).filter((k) => !/^mouth/.test(k));
  for (const id of ids) points[id] = p(FACE_BITS[id], [0, 0.9, 0.05], 'Put it on the face. It is placed for you from the head.', { optional: true, face: true });
  bones.push(['jaw', 'jaw', ['chin'], 'head'], ['browL', 'browL', ['browTipL'], 'head'], ['lidL', 'lidL', ['lidTipL'], 'head']);
  if (human) bones.push(['mouthL', 'mouthL', ['mouthTipL'], 'head']);
  return { ...B, label: B.label + ' + face', long, icon: B.icon, points, bones, face: true, human, base, family: rigFamily(base) };
}
// where the face points go, worked out from the head bone (neck → top of the head, or head → nose / beak)
export function facePoints(type, pts, force = false, bodyH = 0) {
  const T = RIG_TYPES[type]; if (!T || !T.face || !pts.head) return pts;
  const tipPt = pts.headTop || pts.headEnd; if (!tipPt) return pts;
  const H = pts.head, d = tipPt.clone().sub(H); let len = d.length() || 0.1;
  if (T.human && bodyH > 0) len = Math.min(len, bodyH * 0.135); // hair or a hat must not make the face too tall
  const need = (id) => force || !pts[id];
  const set = (id, v) => { if (need(id)) pts[id] = v; };
  let up, fwd;
  if (T.human) { up = d.clone().normalize(); fwd = new THREE.Vector3(0, 0, 1).addScaledVector(up, -up.z).normalize(); }
  else { fwd = new THREE.Vector3(d.x, 0, d.z); if (fwd.lengthSq() < 1e-8) fwd.set(0, 0, 1); fwd.normalize(); up = new THREE.Vector3(0, 1, 0); }
  const side = new THREE.Vector3().crossVectors(up, fwd).normalize(); // the character's left
  const at = (u, f, sd) => H.clone().addScaledVector(up, u * len).addScaledVector(fwd, f * len).addScaledVector(side, sd * len);
  if (T.human) {
    set('jaw', at(0.3, 0.08, 0)); set('chin', at(0.14, 0.36, 0));
    set('browL', at(0.66, 0.33, 0.07)); set('browTipL', at(0.67, 0.3, 0.2));
    set('lidL', at(0.58, 0.3, 0.13)); set('lidTipL', at(0.57, 0.37, 0.13));
    set('mouthL', at(0.31, 0.34, 0.05)); set('mouthTipL', at(0.31, 0.32, 0.11));
  } else {
    set('jaw', at(-0.12, 0.35, 0)); set('chin', at(-0.15, 0.95, 0));
    set('browL', at(0.2, 0.42, 0.16)); set('browTipL', at(0.21, 0.52, 0.2));
    set('lidL', at(0.12, 0.45, 0.18)); set('lidTipL', at(0.12, 0.56, 0.18));
  }
  for (const id of Object.keys(pts)) if (/L$/.test(id) && T.points[id] && T.points[id].face) { // the right side mirrors the left
    const r = id.replace(/L$/, 'R'); if (!need(r)) continue;
    const v = pts[id].clone().sub(H), k = v.dot(side); pts[r] = H.clone().add(v.addScaledVector(side, -2 * k));
  }
  return pts;
}
// put the face points just under the skin of the face (people look along +z)
function snapFace(type, verts, H, out) {
  const n = verts.length / 3, r = 0.018 * H;
  for (const id of Object.keys(out)) {
    const base = id.replace(/R$/, 'L'); if (!RIG_TYPES[type].points[base] || !RIG_TYPES[type].points[base].face || id === 'jaw') continue;
    const v = out[id]; let zmax = -Infinity;
    for (let i = 0; i < n; i++) { const x = verts[i * 3], y = verts[i * 3 + 1], z = verts[i * 3 + 2]; if (Math.abs(x - v.x) < r && Math.abs(y - v.y) < r && z > zmax && z < v.z + 0.12 * H) zmax = z; }
    if (zmax > -Infinity) v.z = zmax - 0.008 * H;
  }
}
// animals: each face point goes to the nearest spot on the skin, a little inside
function snapFaceNear(type, verts, H, out) {
  const n = verts.length / 3, hd = out.head; if (!hd) return;
  for (const id of Object.keys(out)) {
    const base = id.replace(/R$/, 'L'); if (!RIG_TYPES[type].points[base] || !RIG_TYPES[type].points[base].face || id === 'jaw') continue;
    const v = out[id]; let bd = Infinity, bi = -1;
    for (let i = 0; i < n; i++) { const dx = verts[i * 3] - v.x, dy = verts[i * 3 + 1] - v.y, dz = verts[i * 3 + 2] - v.z, d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; bi = i; } }
    if (bi < 0) continue;
    const s = new THREE.Vector3(verts[bi * 3], verts[bi * 3 + 1], verts[bi * 3 + 2]);
    v.copy(s.lerp(hd, 0.12));
  }
}
// which family of ready-made moves a rig type uses
export const rigFamily = (type) => (RIG_TYPES[type] && RIG_TYPES[type].family) || type;
// the plain rig a face rig is built on (quadF → quad)
export const baseRig = (type) => (RIG_TYPES[type] && RIG_TYPES[type].base) || type;
RIG_TYPES.humanoid5f = withFace('humanoid5', 'Human with 5 fingers and a face (jaw, eyebrows, eyelids, mouth)', true);
RIG_TYPES.humanoid5f.icon = '😀';
for (const [t, long] of [['quad', 'Four legs with a face (mouth opens, eyes blink)'], ['bird', 'Bird with a face (beak opens, eyes blink)'], ['fish', 'Fish with a face (mouth opens, eyes blink)'],
  ['snake', 'Snake with a face (mouth opens, eyes blink)'], ['spider', 'Spider with a face (jaws, eyes)'], ['insect', 'Insect with a face (jaws, eyes)']]) RIG_TYPES[t + 'F'] = withFace(t, long, false);
export const RIG_ORDER = ['humanoid', 'humanoid2', 'humanoid5', 'humanoid5f', 'quad', 'quadF', 'bird', 'birdF', 'fish', 'fishF', 'snake', 'snakeF', 'spider', 'spiderF', 'insect', 'insectF'];
// the rig menu, in groups: people first, then each animal with and without a face
export const RIG_GROUPS = [
  ['🧍 Human', ['humanoid', 'humanoid2', 'humanoid5', 'humanoid5f']],
  ['🐕 Four legs', ['quad', 'quadF']], ['🐦 Bird', ['bird', 'birdF']], ['🐟 Fish', ['fish', 'fishF']],
  ['🐍 Snake', ['snake', 'snakeF']], ['🕷️ Spider', ['spider', 'spiderF']], ['🐝 Insect', ['insect', 'insectF']],
];

// ---- hands and feet: the small points worked out from the big ones ----
// W: wrist, E: fingertips (Vector3). The hand points along W→E; fingers spread towards the front (+z).
export function handPoints(type, side, W, E) {
  const T = RIG_TYPES[type], out = {}; if (!T || !T.fingers) return out;
  const f = E.clone().sub(W); const h = f.length() || 0.01; f.normalize();
  const z = new THREE.Vector3(0, 0, 1);
  let spread = z.clone().addScaledVector(f, -f.dot(z));
  if (spread.lengthSq() < 1e-4) spread.set(0, 1, 0).addScaledVector(f, -f.y);
  spread.normalize();
  const n = f.clone().cross(spread).normalize();
  const S = side, P = (id, v) => { out[id + S] = v; };
  const chain = (name, base, dir, lens) => { let v = base.clone(); P(name + 1, v.clone()); lens.forEach((L, i) => { v = v.clone().addScaledVector(dir, L * h); P(name + (i === lens.length - 1 ? 'Tip' : i + 2), v.clone()); }); };
  const thumbBase = W.clone().addScaledVector(f, 0.12 * h).addScaledVector(spread, 0.2 * h).addScaledVector(n, 0.04 * h);
  const thumbDir = f.clone().multiplyScalar(0.55).addScaledVector(spread, 0.8).normalize();
  if (T.fingers.length === 2) {
    chain('thumb', thumbBase, thumbDir, [0.22, 0.18]);
    chain('fingers', W.clone().addScaledVector(f, 0.45 * h), f, [0.22, 0.17, 0.16]);
  } else {
    chain('thumb', thumbBase, thumbDir, [0.2, 0.15, 0.13]);
    const spots = { index: [0.19, 0.95], middle: [0.06, 1], ring: [-0.07, 0.95], pinky: [-0.19, 0.78] };
    for (const [name, [s, k]] of Object.entries(spots)) {
      const base = W.clone().addScaledVector(f, (0.45 - (1 - k) * 0.1) * h).addScaledVector(spread, s * h);
      const tip = E.clone().addScaledVector(spread, s * 1.15 * h).addScaledVector(f, -(1 - k) * 0.5 * h);
      const dir = tip.clone().sub(base); const L = dir.length() / h; dir.normalize();
      chain(name, base, dir, [0.42 * L, 0.32 * L, 0.26 * L]);
    }
  }
  return out;
}
// fill in the points that come from others (chest, collarbones, fingertips, toes, fingers) when they are missing.
// force: put them again even if they are there (after the main points were found on a model)
export function derivePoints(type, pts, H, force = false) {
  const T = RIG_TYPES[type]; if (!T) return pts;
  if (T.family !== 'humanoid') return facePoints(type, pts, force, H);
  const need = (id) => force || !pts[id];
  if (pts.body && pts.head && need('chest')) pts.chest = pts.body.clone().lerp(pts.head, 0.55);
  for (const S of ['L', 'R']) {
    const arm = pts['arm' + S], fore = pts['forearm' + S], W = pts['hand' + S];
    if (arm && pts.head && need('shoulder' + S)) pts['shoulder' + S] = new THREE.Vector3(pts.head.x + (arm.x - pts.head.x) * 0.25, arm.y - 0.005 * H, arm.z);
    if (W && fore && need('handEnd' + S)) pts['handEnd' + S] = W.clone().addScaledVector(W.clone().sub(fore).normalize(), 0.105 * H);
    const foot = pts['foot' + S];
    if (foot && need('toe' + S)) pts['toe' + S] = new THREE.Vector3(foot.x, foot.y - 0.03 * H * 0.9, foot.z + 0.075 * H);
    if (T.fingers && W && pts['handEnd' + S]) {
      const hp = handPoints(type, S, W, pts['handEnd' + S]);
      for (const [id, v] of Object.entries(hp)) if (need(id) || force) pts[id] = v;
    }
  }
  if (pts.toeL && pts.toeL.y < 0) pts.toeL.y = 0;
  if (pts.toeR && pts.toeR.y < 0) pts.toeR.y = 0;
  return facePoints(type, pts, force, H);
}
// points that move along when a point is dragged (the hand carries its fingers, the ankle carries the toes)
export function carriedPoints(type, id) {
  const T = RIG_TYPES[type]; if (!T) return [];
  if (T.face && /^(head|headTop|headEnd)$/.test(id)) return Object.keys(allPointsMap(type)).filter((k) => T.points[k.replace(/R$/, 'L')] && T.points[k.replace(/R$/, 'L')].face);
  if (T.family !== 'humanoid') return [];
  const m = id.match(/^(hand|foot)(L|R)$/); if (!m) return [];
  const S = m[2];
  if (m[1] === 'foot') return ['toe' + S];
  return Object.keys(allPointsMap(type)).filter((k) => k.endsWith(S) && (k === 'handEnd' + S || (T.points[k.slice(0, -1) + 'L'] && T.points[k.slice(0, -1) + 'L'].finger)));
}
const allPointsMap = (type) => Object.fromEntries(allPoints(type).map((x) => [x.id, x]));

// left points get a right twin (armL → armR); "Left" in a label becomes "Right"
export const isLeft = (id) => /L$/.test(id) && id !== 'L';
export const twin = L;
const rightLabel = (s) => s.replace(/\bLeft\b/, 'Right').replace(/\bleft\b/g, 'right').replace(/on your right/, 'on your left');

// every point of a rig type, the right side too: [{ id, label, hint, optional, mirrorOf }]
export function allPoints(type) {
  const T = RIG_TYPES[type], out = [];
  for (const [id, d] of Object.entries(T.points)) {
    out.push({ id, label: d.label, hint: d.hint, optional: !!d.optional, at: d.at });
    if (isLeft(id)) out.push({ id: L(id), label: rightLabel(d.label), hint: rightLabel(d.hint), optional: !!d.optional, at: [-d.at[0], d.at[1], d.at[2]], mirrorOf: id });
  }
  return out;
}
// every bone, right side too
export function allBones(type) {
  const out = [];
  for (const [n, h, tips, par] of RIG_TYPES[type].bones) {
    out.push([n, h, tips, par]);
    if (isLeft(n)) out.push([L(n), L(h), tips.map((t) => (isLeft(t) ? L(t) : t)), par && isLeft(par) ? L(par) : par]);
  }
  return out;
}

// ---- where the points go at first: the usual places, then nudged onto the model ----
// verts: the model's points in "holder" space (front = +z, standing on y = 0); box: their bounding box
export function autoFit(type, verts, box) {
  const T = RIG_TYPES[type], bt = baseRig(type);
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const H = size.y || 1;
  const sx = T.units === 'height' ? H : size.x, sz = T.units === 'height' ? H : size.z;
  const out = {};
  for (const pt of allPoints(type)) out[pt.id] = new THREE.Vector3(c.x + pt.at[0] * sx, box.min.y + pt.at[1] * H, c.z + pt.at[2] * sz);
  const n = verts.length / 3;
  // a few helpers that look at the model's own points
  const slice = (y0, y1, test = () => true) => { const r = []; for (let i = 0; i < n; i++) { const y = verts[i * 3 + 1]; if (y >= y0 && y <= y1 && test(verts[i * 3], verts[i * 3 + 2])) r.push(i); } return r; };
  const mean = (ids, k) => ids.reduce((s, i) => s + verts[i * 3 + k], 0) / Math.max(1, ids.length);
  let voxelOk = false; lastFit.voxel = false; lastFit.back = false; lastFit.hands = 0;
  if (T.family === 'humanoid' && verts.tris && verts.tris.length > 90) {
    try { voxelOk = lastFit.voxel = fitHumanVoxel(verts.tris, box, out); } catch (e) { console.warn('voxel fit failed', e); }
  }
  if (T.family === 'humanoid' && n > 20 && !voxelOk) {
    const y0 = box.min.y;
    // the legs: where the gap between them ends (the crotch)
    // going down from the belly: the first height where the middle is empty and stays mostly empty below (the gap between the legs)
    let crotch = 0.47 * H;
    const empty = (f) => { // true: a gap in the middle; null: too few points here to tell
      const all = slice(y0 + f * H, y0 + (f + 0.01) * H); if (all.length < 6) return null;
      return all.filter((i) => Math.abs(verts[i * 3] - c.x) < 0.004 * H).length <= 1;
    };
    for (let f = 0.62; f > 0.2; f -= 0.01) {
      if (empty(f) !== true) continue;
      let gaps = 0, n = 0; for (let g = f - 0.01; g > Math.max(0.05, f - 0.16); g -= 0.01) { const e = empty(g); if (e === null) continue; n++; if (e) gaps++; }
      if (n >= 3 && gaps / n >= 0.7) { crotch = (f + 0.01) * H; break; }
    }
    const side = (s) => (x) => (x - c.x) * s > 0.01 * H;
    for (const s of [1, -1]) {
      const sfx = s > 0 ? 'L' : 'R';
      const knee = slice(y0 + crotch * 0.5, y0 + crotch * 0.6, side(s)), ankle = slice(y0 + 0.03 * H, y0 + 0.09 * H, side(s));
      if (knee.length) out['shin' + sfx].set(mean(knee, 0), y0 + crotch * 0.55, mean(knee, 2));
      if (ankle.length) out['foot' + sfx].set(mean(ankle, 0), y0 + 0.045 * H, out['foot' + sfx].z);
      if (knee.length) out['leg' + sfx].set(mean(knee, 0), y0 + crotch * 0.98, c.z);
      // the arm: the farthest point out to this side, between the hips and the head, is the hand
      let far = -1, fx = 0;
      for (let i = 0; i < n; i++) { const y = verts[i * 3 + 1] - y0; if (y < 0.38 * H || y > 0.9 * H) continue; const x = (verts[i * 3] - c.x) * s; if (x > fx) { fx = x; far = i; } }
      const sh = out['arm' + sfx];
      sh.set(c.x + s * Math.max(0.09 * H, Math.min(0.14 * H, slice(y0 + 0.74 * H, y0 + 0.78 * H).reduce((m, i) => Math.max(m, (verts[i * 3] - c.x) * s), 0) * 0.72)), y0 + 0.81 * H, c.z);
      if (far >= 0 && fx > 0.2 * H) {
        // arms held out (T or A pose): wrist and elbow on the line from the shoulder to the hand
        const tip = new THREE.Vector3(verts[far * 3], verts[far * 3 + 1], c.z);
        out['hand' + sfx].copy(sh).lerp(tip, 0.86); out['forearm' + sfx].copy(sh).lerp(tip, 0.47);
      } else if (far >= 0) {
        const wr = slice(y0 + 0.44 * H, y0 + 0.5 * H, side(s)).filter((i) => (verts[i * 3] - c.x) * s > fx - 0.06 * H);
        const el = slice(y0 + 0.6 * H, y0 + 0.66 * H, side(s)).filter((i) => (verts[i * 3] - c.x) * s > fx - 0.07 * H);
        if (wr.length) out['hand' + sfx].set(mean(wr, 0), y0 + 0.47 * H, c.z);
        if (el.length) out['forearm' + sfx].set(mean(el, 0), y0 + 0.63 * H, c.z);
      }
    }
    out.body.set(c.x, y0 + crotch + 0.05 * H, c.z);
    out.headTop.y = box.max.y;
  }
  if (bt === 'quad' && n > 20) {
    // the feet: what touches the ground, front half and back half, left and right
    for (const fb of ['F', 'B']) for (const s of [1, -1]) {
      const ids = slice(box.min.y, box.min.y + 0.2 * H, (x, z) => (x - c.x) * s > 0 && (fb === 'F' ? z > c.z : z < c.z));
      if (ids.length < 3) continue;
      const x = mean(ids, 0), z = mean(ids, 2), sfx = fb + (s > 0 ? 'L' : 'R');
      out['foot' + sfx].set(x, box.min.y + 0.03 * H, z); out['shin' + sfx].set(x, box.min.y + 0.3 * H, z); out['leg' + sfx].set(x, box.min.y + 0.55 * H, z);
    }
  }
  // points in the middle of the body: put them in the middle of the model there (front-to-back for people)
  if (!voxelOk) for (const pt of allPoints(type)) {
    const v = out[pt.id], r = 0.04 * H;
    if (T.units === 'height') {
      const near = slice(v.y - r, v.y + r, (x) => Math.abs(x - v.x) < r);
      if (near.length > 2) v.z = (Math.min(...near.map((i) => verts[i * 3 + 2])) + Math.max(...near.map((i) => verts[i * 3 + 2]))) / 2;
    } else if (pt.at[0] === 0) {
      const near = slice(v.y - r * 2, v.y + r * 2, (x, z) => Math.abs(z - v.z) < r * 2);
      if (near.length > 2) v.x = (Math.min(...near.map((i) => verts[i * 3])) + Math.max(...near.map((i) => verts[i * 3]))) / 2;
    }
  }
  if (T.family === 'humanoid') {
    // the voxel fit found the fingertips and toes itself: keep them
    if (voxelOk) {
      // keep what the voxel fit found; work out the rest (collarbones, fingers) from it
      const core = /^(body|chest|head|headTop|(arm|forearm|hand|handEnd|leg|shin|foot|toe)[LR])$/;
      for (const k of Object.keys(out)) if (!core.test(k)) delete out[k];
      derivePoints(type, out, H, false);
    } else derivePoints(type, out, H, true);
  }
  else { if (n > 20) fitAnimal(bt, verts, box, out); facePoints(type, out, true); }
  if (T.face && n > 20) (T.human ? snapFace : snapFaceNear)(type, verts, H, out);
  return out;
}

// animals: read the shape so the bones land in the right places by themselves
// (the model faces +z: the nose is the front tip, the tail the back tip, the feet the lowest points)
function fitAnimal(type, verts, box, out) {
  const n = verts.length / 3, size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const y0 = box.min.y, H = size.y || 1, L = size.z || 1, Wd = size.x || 1;
  const X = (i) => verts[i * 3], Y = (i) => verts[i * 3 + 1], Z = (i) => verts[i * 3 + 2];
  const pick = (test) => { const r = []; for (let i = 0; i < n; i++) if (test(X(i), Y(i), Z(i))) r.push(i); return r; };
  const stat = (ids, f) => { let lo = Infinity, hi = -Infinity, s = 0; for (const i of ids) { const v = f(i); if (v < lo) lo = v; if (v > hi) hi = v; s += v; } return { lo, hi, mid: (lo + hi) / 2, mean: s / Math.max(1, ids.length) }; };
  // the belly: the lowest point of the body in the middle (below it are only legs)
  const core = pick((x, y, z) => Math.abs(z - c.z) < L * 0.08 && Math.abs(x - c.x) < Wd * 0.2);
  const legged = type === 'quad' || type === 'bird' || type === 'spider' || type === 'insect';
  let belly = y0;
  if (legged && core.length > 3) { const ys = core.map(Y).sort((a, b) => a - b); belly = ys[Math.floor(ys.length * 0.03)]; if (belly < y0 + H * 0.08) belly = y0; }
  // the tips: nose / mouth / beak in front, tail at the back
  const tip = (front) => {
    const ids = pick((x, y) => Math.abs(x - c.x) < Wd * 0.25 && y > belly - 1e-6);
    if (!ids.length) return null;
    const zz = stat(ids, Z), edge = front ? zz.hi : zz.lo, band = L * 0.03;
    const near = ids.filter((i) => Math.abs(Z(i) - edge) < band);
    return new THREE.Vector3(stat(near, X).mean, stat(near, Y).mean, edge);
  };
  const nose = tip(true), back = tip(false);
  const frontKey = { quad: 'headEnd', bird: 'headEnd', fish: 'headEnd', snake: 'headEnd', spider: 'headEnd', insect: 'headEnd' }[type];
  const backKey = { quad: 'tailEnd', bird: 'tailEnd', fish: 'tailEnd', snake: 'tailEnd', spider: 'abdEnd', insect: 'abdEnd' }[type];
  if (nose && out[frontKey]) out[frontKey].copy(nose);
  if (back && out[backKey]) out[backKey].copy(back);
  // points on the middle line: the middle (top to bottom, left to right) of the body at that length
  const slab = (z, w, above) => pick((x, y, zz) => Math.abs(zz - z) < w && Math.abs(x - c.x) < Wd * 0.3 && y >= above);
  for (const [id, v] of Object.entries(out)) {
    if (id === frontKey || id === backKey || /[LR]$/.test(id)) continue;
    const ids = slab(v.z, L * 0.025, legged ? belly : -Infinity);
    if (ids.length < 3) continue;
    const yy = stat(ids, Y), xx = stat(ids, X);
    v.y = id === 'tail' || id === 'tail2' ? yy.mid : yy.lo + (yy.hi - yy.lo) * (type === 'quad' && id === 'body' ? 0.62 : 0.5);
    v.x = xx.mid;
  }
  // legs: what touches the ground, in each corner (or row) of the body
  const ground = pick((x, y) => y < y0 + H * 0.07);
  const legAt = (foot, top, ids, sfx, names) => {
    const [legN, kneeN, footN] = names;
    if (!out[footN]) return;
    out[footN].copy(foot);
    const topY = Math.max(top.y, foot.y + H * 0.2);
    out[legN].set(top.x, topY, top.z);
    // the knee: the middle of the leg halfway down
    const ky = (topY + foot.y) / 2, kz = (top.z + foot.z) / 2, kx = (top.x + foot.x) / 2;
    const near = ids.filter((i) => Math.abs(Y(i) - ky) < H * 0.04 && Math.abs(Z(i) - kz) < L * 0.12 && Math.abs(X(i) - kx) < Wd * 0.2);
    out[kneeN].set(near.length > 2 ? stat(near, X).mean : kx, ky, near.length > 2 ? stat(near, Z).mean : kz);
  };
  if (type === 'quad' || type === 'bird') {
    const rows = type === 'quad' ? ['F', 'B'] : [''];
    for (const fb of rows) for (const s of [1, -1]) {
      const inQ = (x, z) => (x - c.x) * s > Wd * 0.02 && (fb === 'F' ? z > c.z : fb === 'B' ? z < c.z : true);
      const g = ground.filter((i) => inQ(X(i), Z(i)));
      if (g.length < 3) continue;
      const fx = stat(g, X).mean, fz = stat(g, Z).mean, sfx = fb + (s > 0 ? 'L' : 'R');
      // going up the leg: where it suddenly gets much wider, the body starts (that is where the leg joins)
      const quadIds = pick((x, y, z) => inQ(x, z) && Math.abs(z - fz) < L * 0.14);
      const width = (y) => { const r = quadIds.filter((i) => Math.abs(Y(i) - y) < H * 0.015); return r.length > 2 ? stat(r, Z) : null; };
      const w0s = []; for (let f = 0.08; f <= 0.2; f += 0.02) { const w = width(y0 + f * H); if (w) w0s.push(w.hi - w.lo); }
      const w0 = w0s.length ? w0s.sort((a, b) => a - b)[Math.floor(w0s.length / 4)] : L * 0.06;
      let joinY = belly > y0 ? belly : y0 + H * 0.55;
      for (let f = 0.2; f < 0.85; f += 0.02) { const w = width(y0 + f * H); if (w && w.hi - w.lo > Math.max(w0 * 2.6, L * 0.14)) { joinY = y0 + f * H; break; } }
      const legIds = pick((x, y, z) => inQ(x, z) && y < joinY + H * 0.1);
      const topIds = legIds.filter((i) => Math.abs(Y(i) - joinY) < H * 0.04 && Math.abs(Z(i) - fz) < L * 0.15);
      // the hip / shoulder sits inside the body, about a third of the way up from the belly to the back
      const bodyHere = pick((x, y, z) => Math.abs(z - fz) < L * 0.05 && Math.abs(x - c.x) < Wd * 0.3 && y > joinY);
      const backY = bodyHere.length > 2 ? stat(bodyHere, Y).hi : joinY;
      const top = new THREE.Vector3(topIds.length > 2 ? stat(topIds, X).mean : fx, joinY + (type === 'quad' ? (backY - joinY) * 0.4 : 0), topIds.length > 2 ? stat(topIds, Z).mean : fz);
      legAt(new THREE.Vector3(fx, y0 + H * 0.02, fz), top, legIds, sfx, type === 'quad' ? ['leg' + sfx, 'shin' + sfx, 'foot' + sfx] : ['leg' + sfx, 'shin' + sfx, 'foot' + sfx]);
    }
  }
  if (type === 'quad' && out.tail && out.tailEnd && out.body) {
    // the tail: everything behind the back feet; its tip is the point farthest from the hips, and the bones follow it
    const backFeet = ground.filter((i) => Z(i) < c.z);
    if (backFeet.length) {
      const rearZ = stat(backFeet, Z).lo - L * 0.03, hips = out.body;
      const tailIds = pick((x, y, z) => z < rearZ && y > y0 + H * 0.04 && Math.abs(x - c.x) < Wd * 0.3);
      if (tailIds.length > 8) {
        let tipI = tailIds[0], rootI = tailIds[0], dt = -1, dr = Infinity; const v = new THREE.Vector3();
        for (const i of tailIds) { v.set(X(i), Y(i), Z(i)); const d = v.distanceTo(hips); if (d > dt) { dt = d; tipI = i; } if (d < dr) { dr = d; rootI = i; } }
        const root = new THREE.Vector3(X(rootI), Y(rootI), Z(rootI)), tipP = new THREE.Vector3(X(tipI), Y(tipI), Z(tipI)), span = root.distanceTo(tipP);
        if (span > L * 0.08) {
          const along = (f) => { const ids = tailIds.filter((i) => Math.abs(v.set(X(i), Y(i), Z(i)).distanceTo(root) - span * f) < span * 0.08); return ids.length > 2 ? new THREE.Vector3(stat(ids, X).mean, stat(ids, Y).mean, stat(ids, Z).mean) : root.clone().lerp(tipP, f); };
          out.tail.copy(root.clone().lerp(hips, 0.15)); out.tail2.copy(along(0.5)); out.tailEnd.copy(tipP);
        }
      }
    }
  }
  if (type === 'spider' || type === 'insect') {
    const k = type === 'spider' ? 4 : 3;
    for (const s of [1, -1]) {
      const g = ground.filter((i) => (X(i) - c.x) * s > Wd * 0.08).sort((a, b) => Z(b) - Z(a));
      if (g.length < k * 3) continue;
      for (let j = 0; j < k; j++) {
        const part = g.slice(Math.floor(g.length * j / k), Math.floor(g.length * (j + 1) / k));
        const sfx = s > 0 ? 'L' : 'R', foot = new THREE.Vector3(stat(part, X).mean, y0 + H * 0.02, stat(part, Z).mean);
        const st = out['leg' + (j + 1) + sfx]; if (!st) continue;
        st.set(c.x + s * Wd * 0.06, belly + H * 0.12, out.body ? out.body.z + (foot.z - out.body.z) * 0.25 : foot.z);
        out['foot' + (j + 1) + sfx].copy(foot);
        // the knee: the highest bit of leg between the body and the foot
        const kx = st.x + (foot.x - st.x) * 0.5, kz = st.z + (foot.z - st.z) * 0.5;
        const col = pick((x, y, z) => Math.abs(x - kx) < Wd * 0.06 && Math.abs(z - kz) < L * 0.06);
        out['knee' + (j + 1) + sfx].set(kx, col.length > 2 ? stat(col, Y).hi - H * 0.03 : st.y + H * 0.15, kz);
      }
    }
  }
  if (type === 'bird') {
    // the wings: the farthest points to each side
    for (const s of [1, -1]) {
      const sfx = s > 0 ? 'L' : 'R'; if (!out['wingTip' + sfx]) continue;
      const ids = pick((x, y) => (x - c.x) * s > Wd * 0.25 && y > belly);
      if (ids.length < 3) continue;
      let far = ids[0]; for (const i of ids) if ((X(i) - c.x) * s > (X(far) - c.x) * s) far = i;
      out['wingTip' + sfx].set(X(far), Y(far), Z(far));
      const root = pick((x, y, z) => Math.abs((x - c.x) * s - Wd * 0.12) < Wd * 0.05 && y > belly);
      if (root.length > 2) out['wing' + sfx].set(c.x + s * Wd * 0.1, stat(root, Y).mid, stat(root, Z).mean);
    }
  }
}

// ---- tie a model to its bones ----
// holder: the group the model sits in; model: the loaded model (already placed in holder);
// arm: { type, points } with points in the model's own coordinates. Returns { joints, meshes }.
export function buildArmature(holder, model, arm) {
  holder.updateMatrixWorld(true);
  model.updateMatrix();
  const toHolder = model.matrix.clone();
  const pts = {};
  for (const [id, v] of Object.entries(arm.points)) if (v) pts[id] = new THREE.Vector3().fromArray(v).applyMatrix4(toHolder);
  // older rigs: add the newer points (chest, collarbones, hands, toes) worked out from the others
  if (RIG_TYPES[arm.type].family === 'humanoid') {
    const missing = Object.keys(arm.points).length && !('chest' in arm.points);
    if (missing) derivePoints(arm.type, pts, new THREE.Box3().setFromPoints(Object.values(pts)).getSize(new THREE.Vector3()).y || 1);
  }
  const { base, bones, order, segs } = boneChain(arm.type, pts);
  holder.add(base);
  const list = [base, ...order.map((d) => bones[d[0]])];
  holder.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(list);
  // the model's pieces become one skinned piece each, in holder space
  const holderInv = holder.matrixWorld.clone().invert();
  const meshes = []; model.updateMatrixWorld(true);
  model.traverse((m) => { if (m.isMesh) meshes.push(m); });
  const out = [];
  const segIndex = new Map(order.map((d, i) => [d[0], i + 1]));
  const size = new THREE.Box3().setFromPoints(Object.values(pts)).getSize(new THREE.Vector3()).length() || 1;
  let total = 0; for (const m of meshes) total += m.geometry.attributes.position.count;
  // the whole body is measured at once, so every piece (skin, shirt, shoes, hair) agrees on which bone it follows
  const geos = meshes.map((m) => bakeGeometry(m, holderInv));
  let field = null;
  // a model that brings its own weights for every piece needs none of the measuring below
  const own = !!arm.boneMap && meshes.every((m) => m.isSkinnedMesh && m.geometry.attributes.skinWeight);
  const armCap = own ? null : armCapsules(geos, segs), faceCap = own ? null : faceCapsules(segs);
  if (!own) try { field = boneField(geos, segs); } catch (e) { console.warn('voxel weights failed, using the simple way', e); }
  if (field) {
    // one "does this line cross the skin?" test for the whole body (all pieces together)
    let nv = 0, nt = 0; for (const g of geos) { nv += g.attributes.position.count; nt += g.index ? g.index.count : g.attributes.position.count - (g.attributes.position.count % 3); }
    const allP = new Float32Array(nv * 3), allT = new Uint32Array(nt); let ov = 0, ot = 0;
    for (const g of geos) {
      const P = g.attributes.position; allP.set(P.array.length === P.count * 3 ? P.array : Float32Array.from({ length: P.count * 3 }, (_, k) => P.getComponent((k / 3) | 0, k % 3)), ov * 3);
      if (g.index) for (let k = 0; k < g.index.count; k++) allT[ot++] = g.index.getX(k) + ov; else for (let k = 0; k < P.count - (P.count % 3); k++) allT[ot++] = k + ov;
      ov += P.count;
    }
    field.hit = makeHitTest(new THREE.BufferAttribute(allP, 3), allT, (nt / 3) | 0);
  }
  for (let mi = 0; mi < meshes.length; mi++) {
    const m = meshes[mi], g = geos[mi];
    // a model that came with good weights of its own (made by an artist): keep them, just point them at the app's bones
    if (!(arm.boneMap && m.isSkinnedMesh && ownWeights(g, m, arm.boneMap, segIndex))) weigh(g, segs, segIndex, size, total, field, armCap, faceCap);
    const sm = new THREE.SkinnedMesh(g, m.material);
    sm.name = m.name; sm.castShadow = true; sm.receiveShadow = true; sm.frustumCulled = false;
    holder.add(sm); out.push(sm);
  }
  holder.remove(model);
  holder.updateMatrixWorld(true);
  for (const sm of out) sm.bind(skeleton);
  addBoneShapes(bones, segs, false);
  return { joints: bones, meshes: out, base };
}

// the file's own weights, moved from its bones to the app's bones (boneMap: the file's bone name -> the app's bone)
function ownWeights(g, m, map, segIndex) {
  const SI = m.geometry.attributes.skinIndex, SW = m.geometry.attributes.skinWeight;
  if (!SI || !SW || !m.skeleton) return false;
  const to = m.skeleton.bones.map((b) => { for (let x = b; x; x = x.parent) { const id = map[x.name]; if (id && segIndex.has(id)) return segIndex.get(id); } return -1; });
  if (!to.some((j) => j >= 0)) return false;
  const n = SI.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const acc = new Map();
    for (let k = 0; k < 4; k++) { const w = SW.getComponent(i, k); if (w <= 0) continue; const j = to[SI.getComponent(i, k)]; if (j >= 0) acc.set(j, (acc.get(j) || 0) + w); }
    const top = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4);
    let sum = 0; for (const t of top) sum += t[1];
    if (!sum) { si[i * 4] = 1; sw[i * 4] = 1; continue; }
    top.forEach(([j, w], k) => { si[i * 4 + k] = j; sw[i * 4 + k] = w / sum; });
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  return true;
}

// the piece's shape as it looks now, in holder space (skinned files are "frozen" in their current pose)
const _v = new THREE.Vector3();
function bakeGeometry(m, holderInv) {
  const src = m.geometry;
  const g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(src.attributes)) if (!['skinIndex', 'skinWeight'].includes(k)) g.setAttribute(k, a.clone());
  if (src.index) g.setIndex(src.index.clone());
  for (const gr of src.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
  const M = holderInv.clone().multiply(m.matrixWorld);
  const P = g.attributes.position;
  if (m.isSkinnedMesh && m.skeleton) {
    m.skeleton.update();
    for (let i = 0; i < P.count; i++) { _v.fromBufferAttribute(src.attributes.position, i); m.applyBoneTransform(i, _v); P.setXYZ(i, _v.x, _v.y, _v.z); }
  }
  g.applyMatrix4(M);
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

// automatic weights, like Blender's "With Automatic Weights" (bone heat):
//   1. each point of the skin looks for the nearest bones it can "see" from inside the body
//      (a straight line to the bone that does not leave the body). So skin on the chest next to
//      the arm follows the chest, not the arm, even though the arm bone is close.
//   2. the weights are then spread smoothly over the skin (like heat), so joints bend softly.
function weigh(g, segs, segIndex, size, total = 0, field = null, armCap = null, faceCap = null) {
  const P = g.attributes.position, n = P.count, B = segs.length;
  // points at the same spot are one point of the skin (the file may split them for colours or seams)
  const q = size * 2e-4 || 1e-6, key = new Map(), weld = new Int32Array(n), uniq = [];
  for (let i = 0; i < n; i++) {
    const k = Math.round(P.getX(i) / q) + ',' + Math.round(P.getY(i) / q) + ',' + Math.round(P.getZ(i) / q);
    let w = key.get(k); if (w === undefined) { w = uniq.length; key.set(k, w); uniq.push(i); }
    weld[i] = w;
  }
  const U = uniq.length;
  const tri = g.index ? g.index.array : Uint32Array.from({ length: n - (n % 3) }, (_, i) => i);
  const T = (tri.length / 3) | 0;
  // neighbours on the skin
  const nb = Array.from({ length: U }, () => new Set());
  for (let t = 0; t < T; t++) {
    const a = weld[tri[t * 3]], b = weld[tri[t * 3 + 1]], c = weld[tri[t * 3 + 2]];
    if (a !== b) { nb[a].add(b); nb[b].add(a); } if (b !== c) { nb[b].add(c); nb[c].add(b); } if (a !== c) { nb[a].add(c); nb[c].add(a); }
  }
  const hit = makeHitTest(P, tri, T);
  const W = new Float32Array(U * B), sideU = new Array(U).fill(''), dU = new Float32Array(U);
  const v = new THREE.Vector3(), ab = new THREE.Vector3(), ap = new THREE.Vector3(), near = new THREE.Vector3();
  const dist = new Float64Array(B), eu = new Float64Array(B), eps = size * 0.002;
  const limb = segs.map((S) => /^(arm|forearm|leg|shin)(F|B)?[LR]$/.test(S.name));
  const reach = segs.map((S) => /^(arm|forearm|leg|shin)(F|B)?[LR]$/.test(S.name));
  const order = Array.from({ length: B }, (_, i) => i);
  const Nrm = g.attributes.normal, nv = new THREE.Vector3();
  const ban = []; // arm bones that must not move this point (kept out after the smoothing too)
  const sideOf = segs.map((S) => (/[a-z0-9]L$/.test(S.name) ? 'L' : /[a-z0-9]R$/.test(S.name) ? 'R' : ''));
  for (let u = 0; u < U; u++) {
    v.fromBufferAttribute(P, uniq[u]);
    const nearOn = (s) => {
      const S = segs[s]; ab.subVectors(S.b, S.a); ap.subVectors(v, S.a);
      const L2 = ab.lengthSq(), t = L2 > 0 ? Math.max(0, Math.min(1, ap.dot(ab) / L2)) : 0;
      return near.copy(S.a).addScaledVector(ab, t);
    };
    for (let s = 0; s < B; s++) dist[s] = nearOn(s).distanceTo(v);
    // inside-the-body distance (through the voxels): a bone can only be reached by going through flesh,
    // never by jumping across air, so the chest never follows the arm hanging next to it
    for (let s = 0; s < B; s++) eu[s] = dist[s];
    const geo = field && field.at(v, dist);
    if (geo) {
      // arms and legs only take skin close to them (a coat front next to a hanging arm stays with the body)
      let any = false;
      for (let s = 0; s < B; s++) if (!limb[s] || eu[s] <= Math.max(2.6 * field.radius[s], size * 0.03)) { if (dist[s] < Infinity) any = true; }
      if (any) for (let s = 0; s < B; s++) if (limb[s] && eu[s] > Math.max(2.6 * field.radius[s], size * 0.03)) dist[s] = Infinity;
    }
    // like Mixamo, use what a human body is: an arm or hand only takes skin around itself, never skin
    // further in toward the middle of the body (a jacket next to a hanging hand stays with the body)
    if (armCap) {
      let keep = false; for (let s = 0; s < B; s++) if (!armCap.arm[s] && dist[s] < Infinity) { keep = true; break; }
      if (keep) for (let s = 0; s < B; s++) if (armCap.arm[s] && !armCap.ok(s, v, nearOn(s), eu[s], Nrm && nv.fromBufferAttribute(Nrm, uniq[u]))) { dist[s] = Infinity; ban.push(u * B + s); }
    }
    // face bones only move the skin right around them, on the front of the head
    if (faceCap) for (let s = 0; s < B; s++) if (faceCap.face[s] && dist[s] < Infinity && !faceCap.ok(s, v, eu[s])) { dist[s] = Infinity; ban.push(u * B + s); }
    // with the voxel distances, arms, hands, legs and feet must also "see" the skin point from inside (nothing in between)
    const sees = geo ? (field.hit ? (s) => !reach[s] || eu[s] <= Math.max(1.7 * field.radius[s], size * 0.012) || !field.hit(v, nearOn(s)) : () => true) : (s) => !hit(v, nearOn(s));
    order.sort((x, y) => dist[x] - dist[y]);
    // the nearest bone it can see (only among the near ones: a bone just outside a thin part must not lose to a far one);
    // then the others that are nearly as near and can be seen too
    const lim = dist[order[0]] * 1.6 + eps * 4;
    let first = -1;
    const side0 = sideOf[order[0]];
    for (let k = 0; k < Math.min(B, 6); k++) { const s = order[k]; if (dist[s] > lim) break; if (side0 && sideOf[s] && sideOf[s] !== side0) continue; if (sees(s)) { first = s; break; } }
    let sight = first >= 0;
    if (!sight && geo) {
      // no near arm or leg can see it: it belongs to the nearest body bone (the coat by a hand stays with the body)
      const b = order.find((s) => !reach[s] && dist[s] < Infinity);
      if (b !== undefined) { first = b; sight = true; }
    }
    if (!sight) first = order[0];
    const d0 = dist[first], side = sideOf[first]; sideU[u] = side; dU[u] = d0;
    let sum = 0;
    for (let k = 0; k < Math.min(B, 6); k++) {
      const s = order[k]; if (dist[s] > d0 * 1.35 + eps * 3) break;
      if (side && sideOf[s] && sideOf[s] !== side) continue; // left skin never follows a right bone
      if (sight && s !== first && !sees(s)) continue;
      const w = 1 / Math.pow(dist[s] + eps, 2); W[u * B + s] = w; sum += w;
    }
    for (let s = 0; s < B; s++) W[u * B + s] /= sum || 1;
  }
  // where left skin touches right skin (the crotch, between the feet) neither leg may own it: the middle bone does,
  // otherwise lifting one leg tears that strip of skin
  const midBones = []; for (let s = 0; s < B; s++) if (!sideOf[s]) midBones.push(s);
  if (midBones.length) for (let u = 0; u < U; u++) {
    const side = sideU[u]; if (!side) continue;
    let seam = false; for (const m of nb[u]) if (sideU[m] && sideU[m] !== side) { seam = true; break; }
    if (!seam) continue;
    v.fromBufferAttribute(P, uniq[u]);
    let bm = midBones[0], bd = Infinity;
    for (const s of midBones) {
      const S = segs[s]; ab.subVectors(S.b, S.a); ap.subVectors(v, S.a);
      const L2 = ab.lengthSq(), t = L2 > 0 ? Math.max(0, Math.min(1, ap.dot(ab) / L2)) : 0;
      const d = near.copy(S.a).addScaledVector(ab, t).distanceTo(v); if (d < bd) { bd = d; bm = s; }
    }
    if (bd > dU[u] * 2.2 + eps * 4) continue; // far from the middle (between the ankles): leave it to its leg
    const o = u * B; for (let s = 0; s < B; s++) W[o + s] = 0; W[o + bm] = 1;
    sideU[u] = 'M';
  }
  for (let u = 0; u < U; u++) if (sideU[u] === 'M') sideU[u] = '';
  // spread it over the skin (only along the skin: separate pieces do not mix)
  const tmp = new Float32Array(U * B), rounds = 6;
  for (let r = 0; r < rounds; r++) {
    for (let u = 0; u < U; u++) {
      const ns = nb[u], o = u * B;
      if (!ns.size) { for (let s = 0; s < B; s++) tmp[o + s] = W[o + s]; continue; }
      for (let s = 0; s < B; s++) tmp[o + s] = W[o + s] * 0.5;
      const k = 0.5 / ns.size;
      for (const m of ns) { const mo = m * B; for (let s = 0; s < B; s++) { const x = W[mo + s]; if (x) tmp[o + s] += x * k; } }
    }
    W.set(tmp);
  }
  // the smoothing must not bring an arm back onto skin it may not move (big triangles spread it far)
  if (ban.length) {
    const touched = new Set(); for (const i of ban) { W[i] = 0; touched.add((i / B) | 0); }
    for (const u of touched) { const o = u * B; let sum = 0; for (let k = 0; k < B; k++) sum += W[o + k]; if (sum > 0) for (let k = 0; k < B; k++) W[o + k] /= sum; }
  }
  // a point on the left keeps only left and middle bones (and the other way round)
  for (let u = 0; u < U; u++) {
    const side = sideU[u]; if (!side) continue;
    const o = u * B; let sum = 0;
    for (let s = 0; s < B; s++) { if (sideOf[s] && sideOf[s] !== side) W[o + s] = 0; sum += W[o + s]; }
    if (sum > 0) for (let s = 0; s < B; s++) W[o + s] /= sum;
  }
  // a small separate piece (a strand of the tail, the mane, an ear) follows one chain of bones only:
  // the bone it mostly belongs to, the bones above it and the bones below it (a tail strand between the legs follows the tail)
  const comp = new Int32Array(U).fill(-1), comps = [];
  for (let u = 0; u < U; u++) {
    if (comp[u] >= 0) continue;
    const list = [u]; comp[u] = comps.length;
    for (let k = 0; k < list.length; k++) for (const m of nb[list[k]]) if (comp[m] < 0) { comp[m] = comps.length; list.push(m); }
    comps.push(list);
  }
  const idx = new Map(segs.map((S, i) => [S.name, i]));
  if (comps.length > 1 || total > U * 1.5) for (const list of comps) {
    if (list.length > Math.max(U, total * 0.85) * 0.25 || list.length < 3) continue;
    const tot = new Float64Array(B); let all = 0;
    for (const u of list) for (let s = 0; s < B; s++) { tot[s] += W[u * B + s]; all += W[u * B + s]; }
    let d = 0; for (let s = 1; s < B; s++) if (tot[s] > tot[d]) d = s;
    if (!segs[d].parent || tot[d] < all * 0.4) continue;
    const ok = new Set([d]);
    for (let p = segs[d].parent; p && idx.has(p); p = segs[idx.get(p)].parent) ok.add(idx.get(p));
    let grew = true; while (grew) { grew = false; for (let s = 0; s < B; s++) if (!ok.has(s) && segs[s].parent && ok.has(idx.get(segs[s].parent)) && isBelow(s)) { ok.add(s); grew = true; } }
    function isBelow(s) { for (let p = segs[s].parent; p && idx.has(p); p = segs[idx.get(p)].parent) if (idx.get(p) === d) return true; return false; }
    for (const u of list) {
      const o = u * B; let sum = 0;
      for (let s = 0; s < B; s++) { if (!ok.has(s)) W[o + s] = 0; sum += W[o + s]; }
      if (sum > 0) for (let s = 0; s < B; s++) W[o + s] /= sum; else W[o + d] = 1;
    }
  }
  // the 4 strongest bones of each point, as the skin needs them
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  const best = [0, 0, 0, 0], bw = [0, 0, 0, 0];
  for (let u = 0; u < U; u++) {
    best.fill(0); bw.fill(0);
    const o = u * B;
    for (let s = 0; s < B; s++) {
      const x = W[o + s]; if (x <= bw[3]) continue;
      let k = 3; while (k > 0 && x > bw[k - 1]) { bw[k] = bw[k - 1]; best[k] = best[k - 1]; k--; }
      bw[k] = x; best[k] = s;
    }
    let sum = 0; for (let k = 0; k < 4; k++) { if (bw[k] < 0.02) bw[k] = 0; sum += bw[k]; }
    for (let k = 0; k < 4; k++) { si[u * 4 + k] = segIndex.get(segs[best[k]].name) || 0; sw[u * 4 + k] = sum ? bw[k] / sum : k === 0 ? 1 : 0; }
  }
  const si2 = new Uint16Array(n * 4), sw2 = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const u = weld[i]; for (let k = 0; k < 4; k++) { si2[i * 4 + k] = si[u * 4 + k]; sw2[i * 4 + k] = sw[u * 4 + k]; } }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si2, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw2, 4));
}

// the small bones of a face rig: how far each may reach, and which way the face looks
function faceCapsules(segs) {
  const face = segs.map((S) => /^(jaw|brow|lid|mouth)/.test(S.name)); if (!face.some(Boolean)) return null;
  const head = segs.find((S) => S.name === 'head'); if (!head) return null;
  const d = head.b.clone().sub(head.a), len = d.length() || 1;
  const jaw = segs.find((S) => S.name === 'jaw');
  // the face looks the way the jaw points (from its hinge to the chin), flattened against the head line
  const fwd = jaw ? jaw.b.clone().sub(jaw.a) : new THREE.Vector3(0, 0, 1); const up = d.clone().normalize();
  fwd.addScaledVector(up, -fwd.dot(up)); if (fwd.lengthSq() < 1e-10) fwd.set(0, 0, 1); fwd.normalize();
  const mid = head.a.clone().addScaledVector(d, 0.45), tmp = new THREE.Vector3();
  return {
    face,
    ok(s, v, dd) {
      const nm = segs[s].name, reach = nm === 'jaw' ? 0.5 : /^mouth/.test(nm) ? 0.16 : 0.2;
      if (dd > reach * len) return false;
      return tmp.subVectors(v, mid).dot(fwd) > (nm === 'jaw' ? -0.05 : 0.1) * len;
    },
  };
}
// the arms of a human rig, measured from the skin: how thick each arm is and where the middle of the body is
function armCapsules(geos, segs) {
  const sideOf = segs.map((S) => (/[a-z0-9]L$/.test(S.name) ? 'L' : /[a-z0-9]R$/.test(S.name) ? 'R' : ''));
  const idx = new Map(segs.map((S, i) => [S.name, i]));
  if (!idx.has('armL') || !idx.has('armR') || !idx.has('legL') || !idx.has('legR')) return null;
  const isArm = (n) => /^(arm|forearm|hand|thumb|index|middle|ring|pinky|fingers)[A-Za-z0-9]*[LR]$/.test(n);
  const arm = segs.map((S) => isArm(S.name));
  const aL = segs[idx.get('armL')].a, aR = segs[idx.get('armR')].a;
  const lat = aL.clone().sub(aR); const half = lat.length() / 2; if (half < 1e-6) return null; lat.normalize();
  const mid = aL.clone().add(aR).multiplyScalar(0.5);
  // thickness of each upper arm: the typical distance of skin around its middle
  const rad = {}; const lat0 = aL.clone().sub(aR).normalize();
  const v = new THREE.Vector3(), ab = new THREE.Vector3(), ap = new THREE.Vector3();
  for (const side of ['L', 'R']) {
    const s0 = idx.get('arm' + side), S = segs[s0], L2 = ab.subVectors(S.b, S.a).lengthSq(); const ds = [];
    if (L2 <= 0) return null;
    for (const g of geos) {
      const P = g.attributes.position;
      for (let u = 0; u < P.count; u++) {
        v.fromBufferAttribute(P, u); ap.subVectors(v, S.a); const t = ap.dot(ab) / L2;
        if (t < 0.3 || t > 0.7) continue;
        // only the outer side of the arm: on the inner side the body may be touching it
        const off = ap.addScaledVector(ab, -t); if ((side === 'L' ? 1 : -1) * off.dot(lat0) < -0.3 * off.length()) continue;
        const d = off.length(); if (d < Math.sqrt(L2) * 0.6) ds.push(d);
      }
    }
    if (ds.length < 8) return null;
    ds.sort((x, y) => x - y); rad[side] = Math.min(Math.max(ds[(ds.length * 0.75) | 0], Math.sqrt(L2) * 0.06), Math.sqrt(L2) * 0.3); // inner layers (joint balls) must not make it look thinner
  }
  const upLen = { L: segs[idx.get('armL')].a.distanceTo(segs[idx.get('armL')].b), R: segs[idx.get('armR')].a.distanceTo(segs[idx.get('armR')].b) };
  const latOf = (p, side) => (side === 'L' ? 1 : -1) * ap.subVectors(p, mid).dot(lat);
  return {
    arm, latOf, half,
    ok(s, p, onBone, d, n) {
      const side = sideOf[s], r = rad[side]; if (!r) return true;
      const hand = /^(hand|thumb|index|middle|ring|pinky|fingers)/.test(segs[s].name);
      if (d > r * (hand ? 2.8 : 2.2)) return false;
      // near the shoulder the arm blends into the chest; further down, skin more inward than the arm is the body's
      const boneLat = latOf(onBone, side), sh = side === 'L' ? aL : aR;
      if (onBone.distanceTo(sh) < upLen[side] * 0.35) return true;
      const pl = latOf(p, side);
      if (pl < boneLat - r * 1.35) return false;
      // skin a little inward of the arm that faces out toward it is the side of the body (or coat) the arm touches,
      // not the arm: the inner side of a sleeve faces in, toward the body
      if (n && pl < boneLat - r * 0.25 && (side === 'L' ? 1 : -1) * n.dot(lat) > 0.35) return false;
      return true;
    },
  };
}

// ---- the body as small cubes (voxels) ----
// eachTri(fn) calls fn(ax, ay, az, bx, by, bz, cx, cy, cz) for every triangle of the skin.
// Returns the grid: body[i] = 1 for cubes of skin or inside the skin.
export function voxelize(eachTri, box, cells = 120, maxTotal = 900000) {
  const sz = box.getSize(new THREE.Vector3()), big = Math.max(sz.x, sz.y, sz.z) || 1;
  let h = big / cells;
  while ((sz.x / h + 5) * (sz.y / h + 5) * (sz.z / h + 5) > maxTotal) h *= 1.15;
  const mn = box.min.clone().subScalar(h * 2);
  const nx = Math.ceil(sz.x / h) + 5, ny = Math.ceil(sz.y / h) + 5, nz = Math.ceil(sz.z / h) + 5, N = nx * ny * nz;
  const id = (x, y, z) => (z * ny + y) * nx + x;
  const cx = (x) => Math.min(nx - 1, Math.max(0, Math.floor((x - mn.x) / h)));
  const cy = (y) => Math.min(ny - 1, Math.max(0, Math.floor((y - mn.y) / h)));
  const cz = (z) => Math.min(nz - 1, Math.max(0, Math.floor((z - mn.z) / h)));
  const solid = new Uint8Array(N);
  eachTri((ax, ay, az, bx, by, bz, qx, qy, qz) => {
    const L = Math.max(Math.hypot(ax - bx, ay - by, az - bz), Math.hypot(bx - qx, by - qy, bz - qz), Math.hypot(ax - qx, ay - qy, az - qz));
    const steps = Math.min(200, Math.ceil(L / (h * 0.5)) + 1);
    for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps - i; j++) {
      const a = i / steps, b = j / steps, c = 1 - a - b;
      solid[id(cx(ax * c + bx * a + qx * b), cy(ay * c + by * a + qy * b), cz(az * c + bz * a + qz * b))] = 1;
    }
  });
  // small holes in the skin (an open neck, gaps between pieces) are closed by growing the skin one cube first
  const grown = solid.slice();
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const i = id(x, y, z); if (!solid[i]) continue;
    grown[i - 1] = grown[i + 1] = grown[i - nx] = grown[i + nx] = grown[i - nx * ny] = grown[i + nx * ny] = 1;
  }
  // the outside: everything reachable from the edge of the box without crossing the (grown) skin
  const out = new Uint8Array(N), q = new Int32Array(N); let qh = 0, qt = 0;
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    if (x && y && z && x < nx - 1 && y < ny - 1 && z < nz - 1) continue;
    const i = id(x, y, z); if (!grown[i] && !out[i]) { out[i] = 1; q[qt++] = i; }
  }
  while (qh < qt) {
    const i = q[qh++], x = i % nx, y = ((i / nx) | 0) % ny, z = (i / (nx * ny)) | 0;
    if (x > 0 && !out[i - 1] && !grown[i - 1]) { out[i - 1] = 1; q[qt++] = i - 1; }
    if (x < nx - 1 && !out[i + 1] && !grown[i + 1]) { out[i + 1] = 1; q[qt++] = i + 1; }
    if (y > 0 && !out[i - nx] && !grown[i - nx]) { out[i - nx] = 1; q[qt++] = i - nx; }
    if (y < ny - 1 && !out[i + nx] && !grown[i + nx]) { out[i + nx] = 1; q[qt++] = i + nx; }
    if (z > 0 && !out[i - nx * ny] && !grown[i - nx * ny]) { out[i - nx * ny] = 1; q[qt++] = i - nx * ny; }
    if (z < nz - 1 && !out[i + nx * ny] && !grown[i + nx * ny]) { out[i + nx * ny] = 1; q[qt++] = i + nx * ny; }
  }
  // body = the skin, the inside, and the grown cubes that touch the inside (not the ones that only fill a narrow gap
  // between two parts: a hand hanging close to the leg must stay apart from it)
  const body = new Uint8Array(N); let count = 0;
  const inner = (i) => !out[i] && !grown[i];
  for (let i = 0; i < N; i++) {
    if (solid[i] || inner(i)) { body[i] = 1; count++; continue; }
    if (out[i]) continue;
    const x = i % nx, y = ((i / nx) | 0) % ny, z = (i / (nx * ny)) | 0;
    if (x > 0 && x < nx - 1 && y > 0 && y < ny - 1 && z > 0 && z < nz - 1 &&
      (inner(i - 1) || inner(i + 1) || inner(i - nx) || inner(i + nx) || inner(i - nx * ny) || inner(i + nx * ny))) { body[i] = 1; count++; }
  }
  const pos = (i, v = new THREE.Vector3()) => v.set(mn.x + ((i % nx) + 0.5) * h, mn.y + ((((i / nx) | 0) % ny) + 0.5) * h, mn.z + (((i / (nx * ny)) | 0) + 0.5) * h);
  return { nx, ny, nz, N, h, mn, id, cx, cy, cz, body, count, pos };
}
const OFFS = [], OCOST = [];
for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
  const k = Math.abs(dx) + Math.abs(dy) + Math.abs(dz); if (!k) continue;
  OFFS.push([dx, dy, dz]); OCOST.push(k === 1 ? 10 : k === 2 ? 14 : 17);
}
// distances through the body from the seed cubes (Dial's bucket queue). step(j) multiplies the cost of entering cube j
// (whole numbers, 1 or more). prev: optional Int32Array that gets the cube each one was reached from.
export function flood(G, seeds, D = null, step = null, prev = null, maxStep = 1) {
  const { nx, ny, nz, body } = G, INF = 0x3fffffff;
  D = D || new Int32Array(G.N).fill(INF);
  const NB = 17 * maxStep + 1, buckets = Array.from({ length: NB }, () => []);
  // starting cubes are let in when the walk reaches their distance (so far-apart starts never mix up in the buckets)
  const start = seeds.filter(([i, d]) => body[i] && d < D[i]).sort((a, b) => a[1] - b[1]);
  if (!start.length) return D;
  let si = 0, cur = start[0][1], empty = 0;
  for (;;) {
    while (si < start.length && start[si][1] <= cur) {
      const [i, d] = start[si++]; if (d < D[i]) { D[i] = d; buckets[d % NB].push(i); if (prev) prev[i] = -1; }
    }
    const bk = buckets[cur % NB];
    if (!bk.length) {
      if (++empty >= NB) { if (si >= start.length) break; cur = Math.max(cur + 1, start[si][1]); empty = 0; continue; }
      cur++; continue;
    }
    empty = 0;
    const i = bk.pop(); if (D[i] !== cur) continue;
    const x = i % nx, y = ((i / nx) | 0) % ny, z = (i / (nx * ny)) | 0;
    for (let o = 0; o < 26; o++) {
      const X = x + OFFS[o][0], Y = y + OFFS[o][1], Z = z + OFFS[o][2];
      if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue;
      const j = (Z * ny + Y) * nx + X; if (!body[j]) continue;
      const nd = cur + OCOST[o] * (step ? step(j) : 1);
      if (nd < D[j]) { D[j] = nd; buckets[nd % NB].push(j); if (prev) prev[j] = i; }
    }
  }
  return D;
}

// ---- people: find the joints from the body's shape (works for T pose, A pose and arms down) ----
// 1. the body becomes small cubes; 2. how deep each cube is inside the body;
// 3. the tips (top of the head, hands, feet) are the cubes farthest from the chest, going through the body;
// 4. each limb is followed along its middle back to the chest, and the joints are put along it.
// Returns false when the shape is not clear enough (then the usual places are used).
// what the last fit found: voxel (the shape was read), back (the toes point away from +z: the model faces the other way), hands
export const lastFit = { voxel: false, back: false, hands: 0 };
export function fitHumanVoxel(tris, box, out) {
  const H = box.max.y - box.min.y; if (!(H > 0)) return false;
  const T = tris.length / 9;
  const G = voxelize((fn) => { for (let t = 0; t < T; t++) { const o = t * 9; fn(tris[o], tris[o + 1], tris[o + 2], tris[o + 3], tris[o + 4], tris[o + 5], tris[o + 6], tris[o + 7], tris[o + 8]); } }, box, 150, 900000);
  const { nx, ny, nz, N, h, body, id, cx, cy, cz, pos } = G;
  if (G.count < 200) return false;
  const y0 = box.min.y, X = (i) => i % nx, Y = (i) => ((i / nx) | 0) % ny, Z = (i) => (i / (nx * ny)) | 0;
  const yOf = (i) => G.mn.y + (Y(i) + 0.5) * h, xOf = (i) => G.mn.x + (X(i) + 0.5) * h, zOf = (i) => G.mn.z + (Z(i) + 0.5) * h;
  // how deep inside the body each cube is
  const seeds = [];
  for (let i = 0; i < N; i++) if (!body[i]) continue; else {
    const x = X(i), y = Y(i), z = Z(i);
    if (!body[i - 1] || !body[i + 1] || !body[i - nx] || !body[i + nx] || !body[i - nx * ny] || !body[i + nx * ny]) seeds.push([i, 10]);
    void x; void y; void z;
  }
  const depth = flood(G, seeds);
  // the middle of the chest: the deepest cube between 55% and 78% of the height
  let root = -1, rd = -1, cxSum = 0, cxN = 0;
  for (let i = 0; i < N; i++) if (body[i]) { const f = (yOf(i) - y0) / H; if (f > 0.55 && f < 0.78 && depth[i] > rd) { rd = depth[i]; root = i; } }
  if (root < 0) return false;
  const c = new THREE.Vector3(xOf(root), 0, zOf(root));
  // distances from the chest through the body
  const geo = flood(G, [[root, 0]]);
  // the tips: cubes farther than everything around them
  const R = Math.max(2, Math.round(0.035 * H / h)), cand = [];
  for (let i = 0; i < N; i++) {
    if (!body[i] || geo[i] >= 0x3fffffff || geo[i] * h / 10 < 0.22 * H) continue;
    const x = X(i), y = Y(i), z = Z(i); let top = true;
    for (let dz = -R; dz <= R && top; dz++) for (let dy = -R; dy <= R && top; dy++) for (let dx = -R; dx <= R; dx++) {
      const a = x + dx, b = y + dy, e = z + dz; if (a < 0 || b < 0 || e < 0 || a >= nx || b >= ny || e >= nz) continue;
      const j = id(a, b, e); if (body[j] && geo[j] > geo[i] && geo[j] < 0x3fffffff) { top = false; break; }
    }
    if (top) cand.push(i);
  }
  cand.sort((a, b) => geo[b] - geo[a]);
  const tips = [];
  for (const i of cand) { const p = pos(i); if (tips.every((t) => t.p.distanceTo(p) > 0.12 * H)) tips.push({ i, p, g: geo[i] * h / 10 }); if (tips.length >= 9) break; }
  const lr = (p) => (p.x - c.x >= 0 ? 'L' : 'R');
  const head = tips.filter((t) => (t.p.y - y0) / H > 0.8 && Math.abs(t.p.x - c.x) < 0.15 * H).sort((a, b) => b.p.y - a.p.y)[0];
  const feet = {}, hands = {};
  for (const t of tips) if ((t.p.y - y0) / H < 0.15) { const s = lr(t.p); if (!feet[s] || t.g > feet[s].g) feet[s] = t; }
  for (const t of tips) {
    if (t === head || (t.p.y - y0) / H < 0.15) continue;
    const s = lr(t.p); if (Math.abs(t.p.x - c.x) < 0.06 * H) continue;
    if (!hands[s] || t.g > hands[s].g) hands[s] = t;
  }
  if (!feet.L || !feet.R || !head) return false;
  // a person stands on two legs: low down, between the two feet, there is no body (a duck or a box has body there)
  {
    const gx = cx((feet.L.p.x + feet.R.p.x) / 2), gy = cy(y0 + 0.1 * H);
    if (Math.abs(feet.L.p.x - feet.R.p.x) < 0.05 * H) return false;
    for (let z = 0; z < nz; z++) if (body[id(gx, gy, z)]) return false;
    if (Math.max(feet.L.g, feet.R.g) > 1.5 * Math.min(feet.L.g, feet.R.g)) return false; // the two legs are about as long
  }
  // the middle line of a limb: the path from its tip to the chest that keeps to the inside (deep cubes cost less)
  let dmax = 1; for (let i = 0; i < N; i++) if (body[i] && depth[i] > dmax && depth[i] < 0x3fffffff) dmax = depth[i];
  const prev = new Int32Array(N).fill(-1);
  // thin places (where a hand just touches the hip) cost a lot to cross, so the path stays inside the arm
  flood(G, [[root, 0]], null, (j) => (depth[j] <= 10 ? 14 : depth[j] <= 20 ? 5 : depth[j] <= 30 ? 2 : 1), prev, 14);
  const pathFrom = (i) => { const r = []; for (let k = 0; i >= 0 && k < N; k++) { r.push(pos(i)); i = prev[i]; } return r; };
  // the middle of the slice of a limb at height y, around the point p (only the piece of body that p is in)
  const sliceMid = (p, y, maxR) => {
    const yy = cy(y), seed = id(cx(p.x), yy, cz(p.z));
    let s0 = body[seed] ? seed : -1;
    if (s0 < 0) for (let r = 1; r <= 3 && s0 < 0; r++) for (let dz = -r; dz <= r && s0 < 0; dz++) for (let dx = -r; dx <= r; dx++) { const j = id(Math.min(nx - 1, Math.max(0, cx(p.x) + dx)), yy, Math.min(nz - 1, Math.max(0, cz(p.z) + dz))); if (body[j]) { s0 = j; break; } }
    if (s0 < 0) return null;
    const seen = new Set([s0]), list = [s0]; let sx = 0, sz = 0;
    for (let k = 0; k < list.length && list.length < 20000; k++) {
      const i = list[k]; sx += xOf(i); sz += zOf(i);
      for (const j of [i - 1, i + 1, i - nx * ny, i + nx * ny]) if (j >= 0 && j < N && Y(j) === yy && body[j] && !seen.has(j) && Math.hypot(xOf(j) - p.x, zOf(j) - p.z) < maxR) { seen.add(j); list.push(j); }
    }
    return new THREE.Vector3(sx / list.length, y, sz / list.length);
  };
  // the crotch: going up the middle line between the feet, the first body cube
  let crotch = 0.47 * H;
  const mx = (feet.L.p.x + feet.R.p.x) / 2;
  for (let yy = cy(y0 + 0.2 * H); yy < cy(y0 + 0.62 * H); yy++) {
    let hit = false;
    for (let z = 0; z < nz && !hit; z++) for (let dx = -1; dx <= 1; dx++) if (body[id(cx(mx) + dx, yy, z)]) { hit = true; break; }
    if (hit) { crotch = G.mn.y + yy * h - y0; break; }
  }
  if (crotch < 0.3 * H || crotch > 0.6 * H) crotch = 0.47 * H;
  for (const s of ['L', 'R']) {
    const f = feet[s], path = pathFrom(f.i);
    const at = (yy) => path.find((p) => p.y >= y0 + yy) || path[path.length - 1];
    const ankleY = y0 + 0.045 * H, hipY = y0 + crotch + 0.03 * H;
    const ankle = sliceMid(at(0.06 * H), y0 + 0.06 * H, 0.08 * H) || at(0.06 * H).clone();
    const thigh = sliceMid(at(crotch - 0.04 * H), y0 + crotch - 0.04 * H, 0.12 * H) || at(crotch - 0.04 * H).clone();
    const kneeY = (hipY + ankleY) / 2;
    const knee = sliceMid(at(kneeY - y0), kneeY, 0.1 * H) || at(kneeY - y0).clone();
    out['foot' + s].set(ankle.x, ankleY, ankle.z);
    out['shin' + s].set(knee.x, kneeY, knee.z + 0.008 * H); // a little forward, so the knee bends the right way
    out['leg' + s].set(thigh.x, hipY, thigh.z);
    out['toe' + s] = new THREE.Vector3(f.p.x, y0 + 0.01 * H, f.p.z);
  }
  lastFit.back = (feet.L.p.z + feet.R.p.z) / 2 < (out.footL.z + out.footR.z) / 2 - 0.005 * H;
  lastFit.hands = Object.keys(hands).length;
  // the spine
  const hipMid = out.legL.clone().lerp(out.legR, 0.5);
  out.body.set(hipMid.x, y0 + crotch + 0.05 * H, hipMid.z);
  // the neck: the narrowest place above the chest
  let neckY = 0.84 * H, best = Infinity;
  const top = head ? head.p.y : box.max.y;
  for (let f = 0.74; f < 0.92; f += 0.01) {
    const yy = y0 + f * H; if (yy > top - 0.08 * H) break;
    const m = sliceMid(new THREE.Vector3(c.x, yy, c.z), yy, 0.2 * H); if (!m) continue;
    let w = 0; for (let x = 0; x < nx; x++) if (body[id(x, cy(yy), cz(m.z))] && Math.abs(xOf(id(x, 0, 0)) - c.x) < 0.2 * H) w++;
    if (w < best - 0.5) { best = w; neckY = f * H; }
  }
  const neck = sliceMid(new THREE.Vector3(c.x, y0 + neckY, c.z), y0 + neckY, 0.1 * H) || new THREE.Vector3(c.x, y0 + neckY, c.z);
  out.head.set(neck.x, y0 + neckY, neck.z);
  out.headTop.set(neck.x, head ? head.p.y + h * 0.5 : box.max.y, neck.z);
  out.chest = out.body.clone().lerp(out.head, 0.55);
  // the arms. The shoulder: below the neck, a little in from the outside of the chest (unless the arm sticks out there).
  // The wrist and elbow: between the shoulder and the fingertips, each pushed into the middle of the arm there.
  // the middle of the arm near p, across the direction d (only cubes within r of p, in a thin slab across d)
  const across = (p, d, r) => {
    const R = Math.ceil(r / h); let n = 0; const m = new THREE.Vector3(), q = new THREE.Vector3();
    for (let dz = -R; dz <= R; dz++) for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const a = cx(p.x) + dx, b = cy(p.y) + dy, e = cz(p.z) + dz; if (a < 0 || b < 0 || e < 0 || a >= nx || b >= ny || e >= nz) continue;
      const j = id(a, b, e); if (!body[j]) continue;
      pos(j, q).sub(p); if (Math.abs(q.dot(d)) > h * 0.9 || q.length() > r) continue;
      m.add(q); n++;
    }
    return n > 3 ? p.clone().addScaledVector(m, 1 / n) : p.clone();
  };
  const shY = y0 + neckY - 0.035 * H, shoulders = {}, halves = {};
  for (const s of ['L', 'R']) {
    const sg = s === 'L' ? 1 : -1;
    // how far the chest reaches out to this side at shoulder height
    let xo = null; const zr = cz(out.head.z), yr = cy(shY);
    let gap = 0;
    for (let k = 0; k < nx; k++) {
      const x = cx(c.x) + sg * k; if (x < 0 || x >= nx) break;
      let any = false; for (let dz = -3; dz <= 3; dz++) for (let dy = -1; dy <= 1; dy++) if (body[id(x, Math.min(ny - 1, Math.max(0, yr + dy)), Math.min(nz - 1, Math.max(0, zr + dz)))]) any = true;
      if (any) { xo = G.mn.x + (x + 0.5) * h; gap = 0; } else if (++gap > 3 && k > 3) break;
    }
    const prior = 0.13 * neckY;
    halves[s] = xo !== null ? Math.min(1.25 * prior, Math.max(0.85 * prior, Math.abs(xo - c.x) - 0.045 * H)) : prior;
  }
  // people are the same on both sides: both shoulders as wide as the wider guess
  const half = Math.max(halves.L, halves.R);
  for (const s of ['L', 'R']) {
    const shoulder = new THREE.Vector3(c.x + (s === 'L' ? 1 : -1) * half, shY, out.head.z);
    out['arm' + s].copy(shoulder);
    shoulders[s] = shoulder;
  }
  // a hand must be about an arm's length from its shoulder; if one is missing or wrong, it mirrors the other
  const goodHand = (s) => hands[s] && !hands[s].mirror && shoulders[s] && (() => { const L = hands[s].p.distanceTo(shoulders[s]); return L > 0.3 * H && L < 0.62 * H && (hands[s].p.x - c.x) * (s === 'L' ? 1 : -1) > 0.03 * H; })();
  for (const s of ['L', 'R']) if (!goodHand(s)) hands[s] = null;
  if (!hands.L && hands.R) hands.L = { p: hands.R.p.clone().setX(2 * c.x - hands.R.p.x), mirror: true };
  if (!hands.R && hands.L) hands.R = { p: hands.L.p.clone().setX(2 * c.x - hands.L.p.x), mirror: true };
  for (const s of ['L', 'R']) {
    const t = hands[s], shoulder = shoulders[s];
    if (!t) continue;
    const tip = t.p.clone(), d = tip.clone().sub(shoulder), L = d.length(); d.normalize();
    if (L < 0.2 * H) continue;
    // a hand is about a quarter of the arm, the upper arm a bit longer than the forearm
    let wrist = shoulder.clone().addScaledVector(d, L * 0.76), elbow = shoulder.clone().addScaledVector(d, L * 0.42);
    wrist = across(wrist, d, 0.045 * H); elbow = across(elbow, d, 0.05 * H);
    out['forearm' + s].copy(elbow).setZ(elbow.z - 0.006 * H); out['hand' + s].copy(wrist);
    out['handEnd' + s] = tip;
  }
  return true;
}

// ---- geodesic voxel distances (like "geodesic voxel binding" in big 3D programs) ----
// 1. the space around the model is cut into small cubes; cubes the skin passes through are "body"
// 2. cubes closed in by the skin (the inside of the body) are body too
// 3. from each bone, the distance is spread through body cubes only (26 neighbours, like a flood)
// field.at(point, out) fills out[bone] with the distance from that point to each bone, going through the body.
export function boneField(geos, segs) {
  const box = new THREE.Box3(), v = new THREE.Vector3();
  for (const g of geos) { g.computeBoundingBox(); box.union(g.boundingBox); }
  for (const S of segs) { box.expandByPoint(S.a); box.expandByPoint(S.b); }
  const sz = box.getSize(new THREE.Vector3()), big = Math.max(sz.x, sz.y, sz.z) || 1;
  let h = big / 120;
  while ((sz.x / h + 5) * (sz.y / h + 5) * (sz.z / h + 5) > 900000) h *= 1.15;
  const mn = box.min.clone().subScalar(h * 2);
  const nx = Math.ceil(sz.x / h) + 5, ny = Math.ceil(sz.y / h) + 5, nz = Math.ceil(sz.z / h) + 5, N = nx * ny * nz;
  const id = (x, y, z) => (z * ny + y) * nx + x;
  const cx = (x) => Math.min(nx - 1, Math.max(0, Math.floor((x - mn.x) / h)));
  const cy = (y) => Math.min(ny - 1, Math.max(0, Math.floor((y - mn.y) / h)));
  const cz = (z) => Math.min(nz - 1, Math.max(0, Math.floor((z - mn.z) / h)));
  const solid = new Uint8Array(N);
  // 1. the skin
  const A = new THREE.Vector3(), Bv = new THREE.Vector3(), C = new THREE.Vector3();
  for (const g of geos) {
    const P = g.attributes.position, n = P.count;
    const tri = g.index ? g.index.array : null, T = tri ? tri.length / 3 : (n / 3) | 0;
    for (let t = 0; t < T; t++) {
      const i0 = tri ? tri[t * 3] : t * 3, i1 = tri ? tri[t * 3 + 1] : t * 3 + 1, i2 = tri ? tri[t * 3 + 2] : t * 3 + 2;
      A.fromBufferAttribute(P, i0); Bv.fromBufferAttribute(P, i1); C.fromBufferAttribute(P, i2);
      const steps = Math.min(200, Math.ceil(Math.max(A.distanceTo(Bv), Bv.distanceTo(C), A.distanceTo(C)) / (h * 0.5)) + 1);
      for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps - i; j++) {
        const a = i / steps, b = j / steps, c = 1 - a - b;
        solid[id(cx(A.x * c + Bv.x * a + C.x * b), cy(A.y * c + Bv.y * a + C.y * b), cz(A.z * c + Bv.z * a + C.z * b))] = 1;
      }
    }
  }
  // small holes in the skin (an open neck, gaps between pieces) are closed by growing the skin one cube first
  const grown = solid.slice();
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const i = id(x, y, z); if (!solid[i]) continue;
    grown[i - 1] = grown[i + 1] = grown[i - nx] = grown[i + nx] = grown[i - nx * ny] = grown[i + nx * ny] = 1;
  }
  // 2. the outside is everything reachable from the edge of the box without crossing the (grown) skin
  const out = new Uint8Array(N), q = new Int32Array(N); let qh = 0, qt = 0;
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    if (x && y && z && x < nx - 1 && y < ny - 1 && z < nz - 1) continue;
    const i = id(x, y, z); if (!grown[i] && !out[i]) { out[i] = 1; q[qt++] = i; }
  }
  while (qh < qt) {
    const i = q[qh++], x = i % nx, y = ((i / nx) | 0) % ny, z = (i / (nx * ny)) | 0;
    const nb6 = [x > 0 ? i - 1 : -1, x < nx - 1 ? i + 1 : -1, y > 0 ? i - nx : -1, y < ny - 1 ? i + nx : -1, z > 0 ? i - nx * ny : -1, z < nz - 1 ? i + nx * ny : -1];
    for (const j of nb6) if (j >= 0 && !out[j] && !grown[j]) { out[j] = 1; q[qt++] = j; }
  }
  // body = the skin itself, or closed in by it
  const body = new Uint8Array(N); let count = 0;
  for (let i = 0; i < N; i++) if (solid[i] || !out[i]) { body[i] = 1; count++; }
  // 3. distances from each bone, through the body (Dial's bucket queue, steps of 10 / 14 / 17 for 1, √2, √3)
  const offs = [], cost = [];
  for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const k = Math.abs(dx) + Math.abs(dy) + Math.abs(dz); if (!k) continue;
    offs.push([dx, dy, dz]); cost.push(k === 1 ? 10 : k === 2 ? 14 : 17);
  }
  const B = segs.length, INF = 0x3fffffff;
  const dist = Array.from({ length: B }, () => new Int32Array(N).fill(INF));
  const ab = new THREE.Vector3();
  for (let s = 0; s < B; s++) {
    const S = segs[s], D = dist[s], buckets = Array.from({ length: 18 }, () => []);
    let seeded = 0, start = 0;
    ab.subVectors(S.b, S.a); const L = ab.length(), k = Math.max(1, Math.ceil(L / (h * 0.5)));
    for (let i = 0; i <= k; i++) {
      v.copy(S.a).addScaledVector(ab, i / k);
      const j = id(cx(v.x), cy(v.y), cz(v.z));
      if (body[j] && D[j]) { D[j] = 0; buckets[0].push(j); seeded++; }
    }
    if (!seeded) {
      // the bone is outside the body (badly placed): start from the body cube nearest to its middle
      v.copy(S.a).lerp(S.b, 0.5); let best = -1, bd = Infinity;
      for (let i = 0; i < N; i++) if (body[i]) {
        const x = i % nx, y = ((i / nx) | 0) % ny, z = (i / (nx * ny)) | 0;
        const d = (mn.x + (x + 0.5) * h - v.x) ** 2 + (mn.y + (y + 0.5) * h - v.y) ** 2 + (mn.z + (z + 0.5) * h - v.z) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
      if (best < 0) continue;
      start = D[best] = Math.round(Math.sqrt(bd) / h * 10); buckets[start % 18].push(best);
    }
    let cur = start, empty = 0;
    while (empty < 18) {
      const bk = buckets[cur % 18];
      if (!bk.length) { cur++; empty++; continue; }
      empty = 0;
      const i = bk.pop(); if (D[i] !== cur) continue;
      const x = i % nx, y = ((i / nx) | 0) % ny, z = (i / (nx * ny)) | 0;
      for (let o = 0; o < 26; o++) {
        const X = x + offs[o][0], Y = y + offs[o][1], Z = z + offs[o][2];
        if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue;
        const j = id(X, Y, Z); if (!body[j]) continue;
        const nd = cur + cost[o]; if (nd < D[j]) { D[j] = nd; buckets[nd % 18].push(j); }
      }
    }
  }
  // how thick the body is around each bone (for arms and legs: skin much farther away than that is not theirs)
  const radius = new Float32Array(B);
  {
    const G2 = { nx, ny, nz, N, body };
    const seeds = [];
    for (let i = 0; i < N; i++) if (body[i]) { const x = i % nx, y = ((i / nx) | 0) % ny, z = (i / (nx * ny)) | 0; if (!x || !y || !z || x === nx - 1 || y === ny - 1 || z === nz - 1 || !body[i - 1] || !body[i + 1] || !body[i - nx] || !body[i + nx] || !body[i - nx * ny] || !body[i + nx * ny]) seeds.push([i, 10]); }
    const depth = flood(G2, seeds);
    for (let s = 0; s < B; s++) {
      const S = segs[s], vals = [];
      for (let k = 1; k < 8; k++) { v.copy(S.a).lerp(S.b, k / 8); const j = id(cx(v.x), cy(v.y), cz(v.z)); if (body[j] && depth[j] < INF) vals.push(depth[j] * h / 10); }
      vals.sort((a, b) => a - b); radius[s] = vals.length ? vals[vals.length >> 1] : 0;
    }
  }
  return {
    count, size: h, radius,
    // distance from a point of the skin to each bone; false when the point is not in the body (then the caller measures straight)
    at(p, outD) {
      let j = id(cx(p.x), cy(p.y), cz(p.z));
      if (!body[j]) {
        // look around for the nearest body cube
        let found = -1; const X0 = cx(p.x), Y0 = cy(p.y), Z0 = cz(p.z);
        for (let r = 1; r <= 2 && found < 0; r++) for (let dz = -r; dz <= r && found < 0; dz++) for (let dy = -r; dy <= r && found < 0; dy++) for (let dx = -r; dx <= r; dx++) {
          const X = X0 + dx, Y = Y0 + dy, Z = Z0 + dz; if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue;
          if (body[id(X, Y, Z)]) { found = id(X, Y, Z); break; }
        }
        if (found < 0) return false; j = found;
      }
      let any = false;
      for (let s = 0; s < B; s++) { const d = dist[s][j]; if (d < INF) { outD[s] = Math.max(outD[s], d * h / 10); any = true; } else outD[s] = Infinity; }
      return any;
    },
  };
}

// "does the straight line from a to b go through the skin?" — fast, with the triangles sorted into a grid
function makeHitTest(P, tri, T) {
  const box = new THREE.Box3();
  for (let i = 0; i < P.count; i++) box.expandByPoint(new THREE.Vector3().fromBufferAttribute(P, i));
  const size = box.getSize(new THREE.Vector3()), big = Math.max(size.x, size.y, size.z) || 1;
  const cell = Math.max(big / 48, Math.cbrt(size.x * size.y * size.z / Math.max(1, T) * 2) || big / 48);
  const nx = Math.max(1, Math.ceil(size.x / cell) + 1), ny = Math.max(1, Math.ceil(size.y / cell) + 1), nz = Math.max(1, Math.ceil(size.z / cell) + 1);
  const mn = box.min, X = new Float32Array(T * 9);
  for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) { const i = tri[t * 3 + k]; X[t * 9 + k * 3] = P.getX(i); X[t * 9 + k * 3 + 1] = P.getY(i); X[t * 9 + k * 3 + 2] = P.getZ(i); }
  const ci = (x, y, z) => (z * ny + y) * nx + x;
  const C = (val, lo, m) => Math.max(0, Math.min(m - 1, Math.floor((val - lo) / cell)));
  const count = new Int32Array(nx * ny * nz + 1);
  const each = (t, fn) => {
    const o = t * 9;
    const x0 = C(Math.min(X[o], X[o + 3], X[o + 6]), mn.x, nx), x1 = C(Math.max(X[o], X[o + 3], X[o + 6]), mn.x, nx);
    const y0 = C(Math.min(X[o + 1], X[o + 4], X[o + 7]), mn.y, ny), y1 = C(Math.max(X[o + 1], X[o + 4], X[o + 7]), mn.y, ny);
    const z0 = C(Math.min(X[o + 2], X[o + 5], X[o + 8]), mn.z, nz), z1 = C(Math.max(X[o + 2], X[o + 5], X[o + 8]), mn.z, nz);
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) fn(ci(x, y, z));
  };
  for (let t = 0; t < T; t++) each(t, (c) => count[c + 1]++);
  for (let c = 0; c < nx * ny * nz; c++) count[c + 1] += count[c];
  const fill = count.slice(), list = new Int32Array(count[nx * ny * nz]);
  for (let t = 0; t < T; t++) each(t, (c) => { list[fill[c]++] = t; });
  const seen = new Int32Array(T); let stamp = 0;
  // a ray against one triangle (Möller–Trumbore); t along a→b between lo and hi
  const hitTri = (t, ox, oy, oz, dx, dy, dz, lo, hi) => {
    const o = t * 9;
    const e1x = X[o + 3] - X[o], e1y = X[o + 4] - X[o + 1], e1z = X[o + 5] - X[o + 2];
    const e2x = X[o + 6] - X[o], e2y = X[o + 7] - X[o + 1], e2z = X[o + 8] - X[o + 2];
    const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
    const det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) return false;
    const inv = 1 / det, tx = ox - X[o], ty = oy - X[o + 1], tz = oz - X[o + 2];
    const u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) return false;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
    const w = (dx * qx + dy * qy + dz * qz) * inv; if (w < 0 || u + w > 1) return false;
    const d = (e2x * qx + e2y * qy + e2z * qz) * inv; return d > lo && d < hi;
  };
  return (a, b) => {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, len = Math.hypot(dx, dy, dz);
    if (len < 1e-9) return false;
    const lo = Math.min(0.02, (big * 2e-3) / len), hi = 1 - Math.min(0.02, (big * 1e-3) / len);
    stamp++;
    // walk the grid cells along the line
    let x = C(a.x, mn.x, nx), y = C(a.y, mn.y, ny), z = C(a.z, mn.z, nz);
    const ex = C(b.x, mn.x, nx), ey = C(b.y, mn.y, ny), ez = C(b.z, mn.z, nz);
    const sx = Math.sign(dx), sy = Math.sign(dy), sz = Math.sign(dz);
    const nextB = (i, s, lo0) => lo0 + (i + (s > 0 ? 1 : 0)) * cell;
    let tMaxX = sx ? (nextB(x, sx, mn.x) - a.x) / dx : Infinity, tMaxY = sy ? (nextB(y, sy, mn.y) - a.y) / dy : Infinity, tMaxZ = sz ? (nextB(z, sz, mn.z) - a.z) / dz : Infinity;
    const tdx = sx ? cell / Math.abs(dx) : Infinity, tdy = sy ? cell / Math.abs(dy) : Infinity, tdz = sz ? cell / Math.abs(dz) : Infinity;
    for (let guard = 0; guard < nx + ny + nz + 3; guard++) {
      const c = ci(x, y, z);
      for (let k = count[c]; k < count[c + 1]; k++) {
        const t = list[k]; if (seen[t] === stamp) continue; seen[t] = stamp;
        if (hitTri(t, a.x, a.y, a.z, dx, dy, dz, lo, hi)) return true;
      }
      if (x === ex && y === ey && z === ez) break;
      if (tMaxX < tMaxY && tMaxX < tMaxZ) { if (tMaxX > 1) break; x += sx; tMaxX += tdx; if (x < 0 || x >= nx) break; }
      else if (tMaxY < tMaxZ) { if (tMaxY > 1) break; y += sy; tMaxY += tdy; if (y < 0 || y >= ny) break; }
      else { if (tMaxZ > 1) break; z += sz; tMaxZ += tdz; if (z < 0 || z >= nz) break; }
    }
    return false;
  };
}

// which bone a clicked point of a skinned piece follows most
export function boneAtFace(mesh, face) {
  const si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight;
  if (!si || !face) return null;
  const tally = new Map();
  for (const vi of [face.a, face.b, face.c]) for (let k = 0; k < 4; k++) { const b = si.getComponent(vi, k), w = sw.getComponent(vi, k); tally.set(b, (tally.get(b) || 0) + w); }
  let best = null, bw = 0; for (const [b, w] of tally) if (w > bw) { bw = w; best = b; }
  const bone = mesh.skeleton.bones[best];
  return bone && bone.userData.joint ? bone.userData.joint : null;
}

// ---- the general "person" character: a smooth wooden-artist-style mannequin, rigged with the person rig ----
// standing 1.8 tall, facing +z. Its rig points are known exactly (MANNEQUIN_POINTS).
export const MANNEQUIN_POINTS = {
  body: [0, 0.98, 0], head: [0, 1.5, 0], headTop: [0, 1.8, 0],
  armL: [0.2, 1.43, 0], forearmL: [0.25, 1.15, 0], handL: [0.28, 0.88, 0.01],
  armR: [-0.2, 1.43, 0], forearmR: [-0.25, 1.15, 0], handR: [-0.28, 0.88, 0.01],
  legL: [0.095, 0.93, 0], shinL: [0.1, 0.5, 0.01], footL: [0.1, 0.08, 0],
  legR: [-0.095, 0.93, 0], shinR: [-0.1, 0.5, 0.01], footR: [-0.1, 0.08, 0],
  chest: [0, 1.24, 0], shoulderL: [0.055, 1.42, 0], shoulderR: [-0.055, 1.42, 0],
  handEndL: [0.29, 0.75, 0.015], handEndR: [-0.29, 0.75, 0.015], toeL: [0.1, 0.03, 0.15], toeR: [-0.1, 0.03, 0.15],
};
export function buildMannequin(color = '#d9b48f', accent = '#3d4250') {
  const parts = [], joints = [];
  const P = MANNEQUIN_POINTS, V = (a) => new THREE.Vector3(...a);
  // a rounded limb between two points
  const limb = (a, b, r0, r1 = r0) => {
    const A = V(a), B = V(b), len = A.distanceTo(B);
    const g = new THREE.CylinderGeometry(r1, r0, len, 20, 4, true);
    g.translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
    g.translate(A.x, A.y, A.z); return g;
  };
  const ball = (a, r, sy = 1, sz = 1) => { const g = new THREE.SphereGeometry(r, 24, 16); g.scale(1, sy, sz); g.translate(...a); return g; };
  const body = [
    // torso: a smooth shape from the hips up to the shoulders
    (() => { const pts = [[0.0, 0], [0.15, 0.02], [0.17, 0.12], [0.14, 0.24], [0.16, 0.36], [0.19, 0.46], [0.17, 0.52], [0.06, 0.58], [0.0, 0.6]].map(([r, y]) => new THREE.Vector2(r, y));
      const g = new THREE.LatheGeometry(pts, 28); g.scale(1, 1, 0.62); g.translate(0, 0.9, 0); return g; })(),
    limb([0, 1.46, 0], [0, 1.56, 0], 0.05, 0.045),             // neck
    ball([0, 1.66, 0.01], 0.115, 1.2, 1.05),                   // head
  ];
  for (const s of ['L', 'R']) {
    body.push(ball(P['arm' + s], 0.055), limb(P['arm' + s], P['forearm' + s], 0.05, 0.042), ball(P['forearm' + s], 0.042),
      limb(P['forearm' + s], P['hand' + s], 0.04, 0.032), ball([P['hand' + s][0] * 1.02, P['hand' + s][1] - 0.07, 0.015], 0.045, 1.6, 0.7),
      ball(P['leg' + s], 0.08), limb(P['leg' + s], P['shin' + s], 0.078, 0.06), ball(P['shin' + s], 0.058),
      limb(P['shin' + s], P['foot' + s], 0.055, 0.042), ball(P['foot' + s], 0.045));
    // the foot
    const f = new THREE.BoxGeometry(0.1, 0.06, 0.23, 2, 1, 3); f.translate(P['foot' + s][0], 0.03, 0.05); joints.push(f);
  }
  const clean = (g) => { const x = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(x.attributes)) if (k !== 'position' && k !== 'normal') x.deleteAttribute(k); return x; };
  const skin = new THREE.Mesh(mergeGeometries(body.map(clean)), new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05 }));
  const shoes = new THREE.Mesh(mergeGeometries(joints.map(clean)), new THREE.MeshStandardMaterial({ color: accent, roughness: 0.7 }));
  skin.name = 'Mannequin'; shoes.name = 'Shoes';
  const grp = new THREE.Group(); grp.add(skin, shoes);
  return grp;
}

// ---- bones on their own (an armature you can see, move and later join to things) ----
// pts: { pointId: Vector3 } in the space the bones will live in. The bones point nowhere (no turn) when standing still,
// so a bone's tip is simply "tip − head" in its own space.
export function boneChain(type, pts) {
  const all = allBones(type);
  const defs = all.filter(([, h]) => pts[h]);
  const have = new Set(defs.map((d) => d[0]));
  const parentOf = (name) => { let d = defs.find((x) => x[0] === name), par = d && d[3]; while (par && !have.has(par)) { const pd = all.find((x) => x[0] === par); par = pd ? pd[3] : null; } return par; };
  const base = new THREE.Bone(); base.name = 'rig-base';
  const bones = {}, segs = [], order = [], placed = new Set();
  while (order.length < defs.length) {
    const before = order.length;
    for (const d of defs) if (!placed.has(d[0]) && (!parentOf(d[0]) || placed.has(parentOf(d[0])))) { order.push(d); placed.add(d[0]); }
    if (order.length === before) break;
  }
  for (const [name, h, tips] of order) {
    const b = new THREE.Bone(); b.name = name; b.userData.joint = name;
    const par = parentOf(name), pb = par ? bones[par] : base;
    const parentPos = par ? pts[defs.find((x) => x[0] === par)[1]] : new THREE.Vector3();
    b.position.copy(pts[h]).sub(parentPos);
    pb.add(b); bones[name] = b;
    const tip = tips.map((t) => pts[t]).find(Boolean);
    segs.push({ name, parent: par || null, a: pts[h].clone(), b: tip ? tip.clone() : pts[h].clone() });
  }
  return { base, bones, order, segs };
}

// the look of a bone, like in Blender: a long diamond from the joint to the next one
// the look of a bone: a thin stick from the joint to the next one, like a matchstick (Blender's "Stick" look),
// with a small round end the same thickness, so joints do not look different from the bones
const STICK_GEO = new THREE.CylinderGeometry(1, 1, 1, 8, 1).translate(0, 0.5, 0);
const JOINT_GEO = new THREE.SphereGeometry(1, 10, 8);
const PICK_GEO = new THREE.CylinderGeometry(1, 1, 1, 6, 1).translate(0, 0.5, 0);
export const boneMats = {
  fill: new THREE.MeshBasicMaterial({ color: 0xe8eef8, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false }),
  pick: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false }),
  edge: new THREE.LineBasicMaterial({ color: 0x1c2333, transparent: true, opacity: 0.9, depthTest: false }),
  joint: new THREE.MeshBasicMaterial({ color: 0xe8eef8, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false }),
};
// own: true for an armature object (always shown in the editor); false for the bones inside a rigged model (shown on request)
export function addBoneShapes(bones, segs, own) {
  const up = new THREE.Vector3(0, 1, 0);
  // one thickness for the whole rig (from its size), so every stick looks the same
  const lens = segs.map((s) => s.b.distanceTo(s.a)).filter((l) => l > 1e-5).sort((a, b) => a - b);
  const r = Math.max(0.002, (lens[Math.floor(lens.length / 2)] || 0.2) * 0.045);
  for (const s of segs) {
    const b = bones[s.name]; if (!b) continue;
    const d = s.b.clone().sub(s.a); let len = d.length();
    if (len < 1e-5) { d.set(0, 1, 0); len = r * 4; }
    b.userData.tip = d.clone();
    const g = new THREE.Group(); g.userData.boneShape = true; g.userData.ownBones = own; g.name = 'bone-shape';
    const holder = new THREE.Group(); holder.quaternion.setFromUnitVectors(up, d.clone().normalize());
    const stick = new THREE.Mesh(STICK_GEO, boneMats.fill); stick.scale.set(r, len, r); stick.userData.boneShape = true;
    // a fatter see-through stick, only there so the thin one is easy to click
    const pick = new THREE.Mesh(PICK_GEO, boneMats.pick); pick.scale.set(r * 4, len, r * 4); pick.userData.boneShape = true;
    holder.add(stick, pick);
    const ball = new THREE.Mesh(JOINT_GEO, boneMats.joint); ball.scale.setScalar(r * 1.6); ball.userData.boneShape = true;
    g.add(holder, ball);
    for (const m of [stick, pick, ball]) { m.renderOrder = 30; m.castShadow = false; m.receiveShadow = false; }
    g.visible = own;
    b.add(g);
  }
}

// where the points of a new armature go when it is not inside anything: a usual size for that body type
const DEFAULT_BOX = { humanoid: [0.6, 1.8, 0.3], humanoid2: [0.6, 1.8, 0.3], humanoid5: [0.6, 1.8, 0.3], quad: [0.5, 1.0, 1.4], bird: [0.5, 0.7, 0.7], fish: [0.3, 0.5, 1.2], snake: [0.25, 0.25, 2.2], spider: [1.2, 0.5, 1.0], insect: [0.8, 0.5, 0.9] };
export function defaultPoints(type) {
  if (RIG_TYPES[type] && RIG_TYPES[type].family === 'humanoid') {
    const pts = {}; for (const [k, v] of Object.entries(MANNEQUIN_POINTS)) pts[k] = new THREE.Vector3().fromArray(v);
    derivePoints(type, pts, 1.8);
    return Object.fromEntries(Object.entries(pts).map(([k, v]) => [k, v.toArray().map((n) => +n.toFixed(4))]));
  }
  const [x, y, z] = DEFAULT_BOX[type] || DEFAULT_BOX[baseRig(type)] || [1, 1, 1];
  const box = new THREE.Box3(new THREE.Vector3(-x / 2, 0, -z / 2), new THREE.Vector3(x / 2, y, z / 2));
  const fit = autoFit(type, new Float32Array(0), box);
  return Object.fromEntries(Object.entries(fit).map(([k, v]) => [k, v.toArray().map((n) => +n.toFixed(4))]));
}
