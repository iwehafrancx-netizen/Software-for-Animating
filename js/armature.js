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
    label: 'Person', long: 'Person (2 arms, 2 legs)', icon: '🧍', units: 'height', view: 'front',
    points: {
      body: p('Hips', [0, 0.52, 0], 'The middle of the body, just above where the legs start. The body bends here.'),
      head: p('Neck', [0, 0.84, 0], 'Where the neck meets the shoulders. The head turns here.'),
      headTop: p('Top of the head', [0, 1, 0], 'The very top of the head.'),
      armL: p('Left shoulder', [0.11, 0.81, 0], 'Where the arm meets the body. (The character\'s left: on your right when it faces you.)'),
      forearmL: p('Left elbow', [0.15, 0.63, 0], 'Where the arm bends.'),
      handL: p('Left wrist', [0.17, 0.47, 0], 'Where the hand starts.'),
      legL: p('Left hip', [0.06, 0.5, 0], 'Where the leg meets the body.'),
      shinL: p('Left knee', [0.065, 0.27, 0], 'Where the leg bends.'),
      footL: p('Left ankle', [0.065, 0.04, 0], 'Where the foot starts.'),
    },
    bones: [['body', 'body', ['head'], null], ['head', 'head', ['headTop'], 'body'],
      ['armL', 'armL', ['forearmL'], 'body'], ['forearmL', 'forearmL', ['handL'], 'armL'],
      ['legL', 'legL', ['shinL'], null], ['shinL', 'shinL', ['footL'], 'legL']],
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
export const RIG_ORDER = ['humanoid', 'quad', 'bird', 'fish', 'snake', 'spider', 'insect'];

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
  const T = RIG_TYPES[type];
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const H = size.y || 1;
  const sx = T.units === 'height' ? H : size.x, sz = T.units === 'height' ? H : size.z;
  const out = {};
  for (const pt of allPoints(type)) out[pt.id] = new THREE.Vector3(c.x + pt.at[0] * sx, box.min.y + pt.at[1] * H, c.z + pt.at[2] * sz);
  const n = verts.length / 3;
  // a few helpers that look at the model's own points
  const slice = (y0, y1, test = () => true) => { const r = []; for (let i = 0; i < n; i++) { const y = verts[i * 3 + 1]; if (y >= y0 && y <= y1 && test(verts[i * 3], verts[i * 3 + 2])) r.push(i); } return r; };
  const mean = (ids, k) => ids.reduce((s, i) => s + verts[i * 3 + k], 0) / Math.max(1, ids.length);
  if (type === 'humanoid' && n > 20) {
    const y0 = box.min.y;
    // the legs: where the gap between them ends (the crotch)
    let crotch = 0.47 * H;
    for (let f = 0.2; f < 0.62; f += 0.01) {
      const mid = slice(y0 + f * H, y0 + (f + 0.01) * H, (x) => Math.abs(x - c.x) < 0.015 * H);
      if (mid.length > 2) { crotch = f * H; break; }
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
  if (type === 'quad' && n > 20) {
    // the feet: what touches the ground, front half and back half, left and right
    for (const fb of ['F', 'B']) for (const s of [1, -1]) {
      const ids = slice(box.min.y, box.min.y + 0.2 * H, (x, z) => (x - c.x) * s > 0 && (fb === 'F' ? z > c.z : z < c.z));
      if (ids.length < 3) continue;
      const x = mean(ids, 0), z = mean(ids, 2), sfx = fb + (s > 0 ? 'L' : 'R');
      out['foot' + sfx].set(x, box.min.y + 0.03 * H, z); out['shin' + sfx].set(x, box.min.y + 0.3 * H, z); out['leg' + sfx].set(x, box.min.y + 0.55 * H, z);
    }
  }
  // points in the middle of the body: put them in the middle of the model there (front-to-back for people)
  for (const pt of allPoints(type)) {
    const v = out[pt.id], r = 0.04 * H;
    if (T.units === 'height') {
      const near = slice(v.y - r, v.y + r, (x) => Math.abs(x - v.x) < r);
      if (near.length > 2) v.z = (Math.min(...near.map((i) => verts[i * 3 + 2])) + Math.max(...near.map((i) => verts[i * 3 + 2]))) / 2;
    } else if (pt.at[0] === 0) {
      const near = slice(v.y - r * 2, v.y + r * 2, (x, z) => Math.abs(z - v.z) < r * 2);
      if (near.length > 2) v.x = (Math.min(...near.map((i) => verts[i * 3])) + Math.max(...near.map((i) => verts[i * 3]))) / 2;
    }
  }
  return out;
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
  for (const m of meshes) {
    const g = bakeGeometry(m, holderInv);
    weigh(g, segs, segIndex, size);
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

// automatic weights: each point of the model follows the bones closest to it
function weigh(g, segs, segIndex, size) {
  const P = g.attributes.position, n = P.count;
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  const ab = new THREE.Vector3(), ap = new THREE.Vector3(), v = new THREE.Vector3();
  const eps = size * 0.004;
  const dist = new Float64Array(segs.length);
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(P, i);
    for (let s = 0; s < segs.length; s++) {
      const S = segs[s]; ab.subVectors(S.b, S.a); ap.subVectors(v, S.a);
      const L2 = ab.lengthSq(); const t = L2 > 0 ? Math.max(0, Math.min(1, ap.dot(ab) / L2)) : 0;
      dist[s] = ap.addScaledVector(ab, -t).length();
    }
    // the 3 closest bones; closer ones count much more
    const best = [...dist.keys()].sort((a, b) => dist[a] - dist[b]).slice(0, 3);
    const d0 = dist[best[0]];
    let ws = best.map((s) => (dist[s] > d0 * 1.8 + eps ? 0 : 1 / Math.pow(dist[s] + eps, 4)));
    let sum = ws.reduce((a, b) => a + b, 0);
    ws = ws.map((w) => w / sum);
    ws = ws.map((w) => (w < 0.04 ? 0 : w)); sum = ws.reduce((a, b) => a + b, 0) || 1;
    for (let k = 0; k < 3; k++) { si[i * 4 + k] = segIndex.get(segs[best[k]].name) || 0; sw[i * 4 + k] = ws[k] / sum; }
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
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
    segs.push({ name, a: pts[h].clone(), b: tip ? tip.clone() : pts[h].clone() });
  }
  return { base, bones, order, segs };
}

// the look of a bone, like in Blender: a long diamond from the joint to the next one
const BONE_GEO = (() => {
  const w = 0.1, y = 0.14;
  const v = [0, 0, 0, w, y, 0, 0, y, w, -w, y, 0, 0, y, -w, 0, 1, 0];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setIndex([0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 1, 4, 5, 1, 2, 5, 2, 3, 5, 3, 4, 5, 4, 1]);
  g.computeVertexNormals(); return g;
})();
const BONE_EDGES = new THREE.EdgesGeometry(BONE_GEO);
const JOINT_GEO = new THREE.SphereGeometry(1, 12, 8);
export const boneMats = {
  fill: new THREE.MeshBasicMaterial({ color: 0xc9d8f2, transparent: true, opacity: 0.7, depthTest: false, depthWrite: false }),
  edge: new THREE.LineBasicMaterial({ color: 0x1c2333, transparent: true, opacity: 0.9, depthTest: false }),
  joint: new THREE.MeshBasicMaterial({ color: 0xdfe6f3, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false }),
};
// own: true for an armature object (always shown in the editor); false for the bones inside a rigged model (shown on request)
export function addBoneShapes(bones, segs, own) {
  const up = new THREE.Vector3(0, 1, 0);
  for (const s of segs) {
    const b = bones[s.name]; if (!b) continue;
    const d = s.b.clone().sub(s.a); let len = d.length();
    if (len < 1e-5) { d.set(0, 1, 0); len = 0.05; }
    b.userData.tip = d.clone();
    const g = new THREE.Group(); g.userData.boneShape = true; g.userData.ownBones = own; g.name = 'bone-shape';
    const fill = new THREE.Mesh(BONE_GEO, boneMats.fill); fill.userData.boneShape = true;
    const edge = new THREE.LineSegments(BONE_EDGES, boneMats.edge);
    const ball = new THREE.Mesh(JOINT_GEO, boneMats.joint); ball.scale.setScalar(0.075 * len * 0.9); ball.userData.boneShape = true;
    const holder = new THREE.Group(); holder.quaternion.setFromUnitVectors(up, d.clone().normalize()); holder.scale.setScalar(len);
    holder.add(fill, edge); g.add(holder, ball);
    for (const m of [fill, edge, ball]) { m.renderOrder = 30; m.castShadow = false; m.receiveShadow = false; }
    g.visible = own;
    b.add(g);
  }
}

// where the points of a new armature go when it is not inside anything: a usual size for that body type
const DEFAULT_BOX = { humanoid: [0.6, 1.8, 0.3], quad: [0.5, 1.0, 1.4], bird: [0.5, 0.7, 0.7], fish: [0.3, 0.5, 1.2], snake: [0.25, 0.25, 2.2], spider: [1.2, 0.5, 1.0], insect: [0.8, 0.5, 0.9] };
export function defaultPoints(type) {
  if (type === 'humanoid') return Object.fromEntries(Object.entries(MANNEQUIN_POINTS).map(([k, v]) => [k, v && v.slice()]));
  const [x, y, z] = DEFAULT_BOX[type] || [1, 1, 1];
  const box = new THREE.Box3(new THREE.Vector3(-x / 2, 0, -z / 2), new THREE.Vector3(x / 2, y, z / 2));
  const fit = autoFit(type, new Float32Array(0), box);
  return Object.fromEntries(Object.entries(fit).map(([k, v]) => [k, v.toArray().map((n) => +n.toFixed(4))]));
}
