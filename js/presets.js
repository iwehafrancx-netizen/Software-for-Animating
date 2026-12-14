// Ready-made moves ("defaults"). Each one says, for a moment t (0 → 1), how much
// each joint is turned (in degrees) and how the whole body is shifted.
//
// Directions (the character faces the camera, +z):
//   arms/legs  x: minus = swing forward, plus = swing back
//   elbows     x: minus = bend (hand comes forward)     knees x: plus = bend (foot goes back)
//   left arm   z: plus  = out to the side               right arm z: minus = out to the side
//   body       x: plus  = lean forward                  head x: plus = look down
//   r.y = up/down, r.z = forward, r.x = sideways (in "character heights / 2")

const TAU = Math.PI * 2;
const sin = (t, ph = 0) => Math.sin(TAU * t + ph);
const cos = (t) => Math.cos(TAU * t);
const pos = (v) => Math.max(0, v);
const smooth = (x) => x * x * (3 - 2 * x);

// Blend between a list of poses at given moments
function sequence(points) {
  return (t) => {
    let i = 0;
    while (i < points.length - 1 && points[i + 1][0] <= t) i++;
    const [ta, a] = points[i];
    const [tb, b] = points[Math.min(i + 1, points.length - 1)];
    const u = tb > ta ? smooth(Math.min(1, Math.max(0, (t - ta) / (tb - ta)))) : 0;
    const out = { j: {}, r: {} };
    const names = new Set([...Object.keys(a.j || {}), ...Object.keys(b.j || {})]);
    for (const k of names) {
      const A = (a.j && a.j[k]) || [0, 0, 0], B = (b.j && b.j[k]) || [0, 0, 0];
      out.j[k] = A.map((v, n) => v + (B[n] - v) * u);
    }
    for (const k of ['x', 'y', 'z', 'rx', 'ry', 'rz']) {
      const A = (a.r && a.r[k]) || 0, B = (b.r && b.r[k]) || 0;
      out.r[k] = A + (B - A) * u;
    }
    return out;
  };
}
const N = {}; // neutral pose

export const PRESETS = [
  {
    id: 'idle', emoji: '🧍', label: 'Stand', frames: 60, loop: true, move: 0,
    fn: (t) => ({ j: {
      body: [1.5 * sin(t), 0, 0], head: [2 * sin(t, 1), 0, 0],
      armL: [0, 0, 3 + 2 * sin(t)], armR: [0, 0, -3 - 2 * sin(t)], forearmL: [-6, 0, 0], forearmR: [-6, 0, 0],
    }, r: {} }),
  },
  {
    id: 'walk', emoji: '🚶', label: 'Walk', frames: 30, loop: true, move: 1.4,
    fn: (t) => { const s = sin(t), c = cos(t); return { j: {
      legL: [-30 * s, 0, 0], legR: [30 * s, 0, 0], shinL: [5 + 35 * pos(c), 0, 0], shinR: [5 + 35 * pos(-c), 0, 0],
      armL: [30 * s, 0, 3], armR: [-30 * s, 0, -3], forearmL: [-15, 0, 0], forearmR: [-15, 0, 0],
      body: [3, 4 * s, 0], head: [-2, -3 * s, 0],
    }, r: { y: 0.05 * (1 - Math.abs(s)) } }; },
  },
  {
    id: 'run', emoji: '🏃', label: 'Run', frames: 20, loop: true, move: 2.6,
    fn: (t) => { const s = sin(t), c = cos(t); return { j: {
      legL: [-55 * s, 0, 0], legR: [55 * s, 0, 0], shinL: [20 + 80 * pos(c), 0, 0], shinR: [20 + 80 * pos(-c), 0, 0],
      armL: [60 * s, 0, 6], armR: [-60 * s, 0, -6], forearmL: [-85, 0, 0], forearmR: [-85, 0, 0],
      body: [14, 6 * s, 0], head: [-10, -5 * s, 0],
    }, r: { y: 0.12 * (1 - Math.abs(s)) } }; },
  },
  {
    id: 'jump', emoji: '🦘', label: 'Jump', frames: 36, loop: false, move: 0,
    fn: sequence([
      [0, N],
      [0.22, { j: { legL: [-40, 0, 0], legR: [-40, 0, 0], shinL: [75, 0, 0], shinR: [75, 0, 0], body: [25, 0, 0], head: [-15, 0, 0],
        armL: [45, 0, 10], armR: [45, 0, -10], forearmL: [-20, 0, 0], forearmR: [-20, 0, 0] }, r: { y: -0.22 } }],
      [0.36, { j: { legL: [5, 0, 0], legR: [5, 0, 0], shinL: [5, 0, 0], shinR: [5, 0, 0], body: [-5, 0, 0],
        armL: [-170, 0, 10], armR: [-170, 0, -10] }, r: { y: 0.65 } }],
      [0.5, { j: { legL: [-35, 0, 0], legR: [-35, 0, 0], shinL: [55, 0, 0], shinR: [55, 0, 0], body: [5, 0, 0],
        armL: [-150, 0, 20], armR: [-150, 0, -20] }, r: { y: 1.0 } }],
      [0.68, { j: { legL: [-10, 0, 0], legR: [-10, 0, 0], shinL: [10, 0, 0], shinR: [10, 0, 0],
        armL: [-60, 0, 40], armR: [-60, 0, -40] }, r: { y: 0.35 } }],
      [0.8, { j: { legL: [-40, 0, 0], legR: [-40, 0, 0], shinL: [75, 0, 0], shinR: [75, 0, 0], body: [25, 0, 0], head: [-10, 0, 0],
        armL: [20, 0, 25], armR: [20, 0, -25], forearmL: [-20, 0, 0], forearmR: [-20, 0, 0] }, r: { y: -0.22 } }],
      [1, N],
    ]),
  },
  {
    id: 'dance', emoji: '💃', label: 'Dance', frames: 40, loop: true, move: 0,
    fn: (t) => { const s = sin(t), s2 = sin(2 * t); return { j: {
      armL: [-150 + 30 * s, 0, 20], armR: [-150 - 30 * s, 0, -20], forearmL: [-30 - 20 * s, 0, 0], forearmR: [-30 + 20 * s, 0, 0],
      body: [0, 15 * s, 6 * s2], head: [0, 0, 10 * s],
      legL: [-12 * pos(s), 0, 0], shinL: [25 * pos(s), 0, 0], legR: [-12 * pos(-s), 0, 0], shinR: [25 * pos(-s), 0, 0],
    }, r: { x: 0.1 * s, y: 0.04 * Math.abs(s2) } }; },
  },
  {
    id: 'wave', emoji: '👋', label: 'Wave', frames: 30, loop: true, move: 0,
    fn: (t) => ({ j: {
      armR: [-10, 0, -150], forearmR: [0, 0, -15 + 30 * sin(t)], armL: [0, 0, 3], forearmL: [-8, 0, 0], head: [0, 0, -5], body: [0, 0, 2],
    }, r: {} }),
  },
  {
    id: 'cheer', emoji: '🙌', label: 'Cheer', frames: 24, loop: true, move: 0,
    fn: (t) => { const hop = Math.sin(Math.PI * t); return { j: {
      armL: [0, 0, 155 + 10 * sin(t)], armR: [0, 0, -155 - 10 * sin(t)], forearmL: [0, 0, 15], forearmR: [0, 0, -15],
      legL: [-15 * (1 - hop), 0, 0], legR: [-15 * (1 - hop), 0, 0], shinL: [30 * (1 - hop), 0, 0], shinR: [30 * (1 - hop), 0, 0], head: [-10, 0, 0],
    }, r: { y: 0.3 * hop - 0.05 * (1 - hop) } }; },
  },
  {
    id: 'mine', emoji: '⛏️', label: 'Hit / Mine', frames: 16, loop: true, move: 0,
    fn: (t) => ({ j: {
      armR: [-75 - 45 * cos(t), 0, 0], forearmR: [-20, 0, 0], armL: [0, 0, 4], body: [5, -10, 0], head: [12, -8, 0],
    }, r: {} }),
  },
  {
    id: 'zombie', emoji: '🧟', label: 'Zombie', frames: 40, loop: true, move: 0.7,
    fn: (t) => { const s = sin(t), c = cos(t); return { j: {
      armL: [-90, 0, 4], armR: [-90, 0, -4], legL: [-20 * s, 0, 0], legR: [20 * s, 0, 0], shinL: [20 * pos(c), 0, 0], shinR: [20 * pos(-c), 0, 0],
      body: [8, 0, 4 * s], head: [10, 0, 10 * sin(t, 1)],
    }, r: { y: 0.03 * (1 - Math.abs(s)) } }; },
  },
  {
    id: 'sneak', emoji: '🥷', label: 'Sneak', frames: 40, loop: true, move: 0.6,
    fn: (t) => { const s = sin(t), c = cos(t); return { j: {
      body: [28, 0, 0], head: [-25, 0, 0], legL: [-30 - 20 * s, 0, 0], legR: [-30 + 20 * s, 0, 0], shinL: [45 + 20 * pos(c), 0, 0], shinR: [45 + 20 * pos(-c), 0, 0],
      armL: [15 + 20 * s, 0, 5], armR: [15 - 20 * s, 0, -5], forearmL: [-20, 0, 0], forearmR: [-20, 0, 0],
    }, r: { y: -0.12 } }; },
  },
  {
    id: 'sit', emoji: '🪑', label: 'Sit down', frames: 15, loop: false, move: 0,
    fn: sequence([[0, N], [1, { j: { legL: [-90, 0, 3], legR: [-90, 0, -3], armL: [-25, 0, 5], armR: [-25, 0, -5], forearmL: [-20, 0, 0], forearmR: [-20, 0, 0] }, r: { y: -0.62 } }]]),
  },
  {
    id: 'fall', emoji: '😵', label: 'Fall over', frames: 24, loop: false, move: 0,
    fn: sequence([
      [0, N],
      [0.3, { j: { armL: [-60, 0, 60], armR: [-60, 0, -60], body: [-10, 0, 0], head: [-10, 0, 0] }, r: { rx: -15 } }],
      [1, { j: { armL: [-160, 0, 25], armR: [-160, 0, -25], head: [5, 0, 0] }, r: { rx: -90, y: 0.13 } }],
    ]),
  },
];

// ---------------------------------------------------------------------------
// Moves for other body types. Same idea; the joint names are the animal's own.
//   4 legs (quad): legFL legFR legBL legBR (+ shinFL… on long legs), body, neck, head, tail, tail2
//     legs x: minus = forward · head x: plus = look down · tail x: plus = up, y = wag sideways
//   birds: wingL z plus = open (wingR minus), legL/legR like legs, head, neck, tail
//   fish: body/tail/tail2 y = swish sideways, finL z plus = up (finR minus)
//   snake: body, head, seg2…seg8 y = bend sideways
//   spider / insect: leg1L… y = step (left legs forward with minus, right with plus), z = lift (left plus, right minus);
//     knee1L… z = bend the lower leg; insects also have wingL/wingR
// ---------------------------------------------------------------------------
const legNames = (n) => { const o = []; for (let i = 1; i <= n; i++) o.push(i); return o; };

const QUAD = [
  {
    id: 'idle', emoji: '🐕', label: 'Stand', frames: 60, loop: true, move: 0,
    fn: (t) => ({ j: { head: [3 * sin(t), 4 * sin(t, 1), 0], neck: [2 * sin(t), 0, 0], tail: [8, 12 * sin(t), 0], tail2: [5, 10 * sin(t, 0.6), 0], body: [0.8 * sin(t), 0, 0] }, r: {} }),
  },
  {
    id: 'walk', emoji: '🐾', label: 'Walk', frames: 32, loop: true, move: 1.0,
    fn: (t) => { const s = sin(t), c = cos(t); return { j: {
      legFL: [-25 * s, 0, 0], legBR: [-25 * s, 0, 0], legFR: [25 * s, 0, 0], legBL: [25 * s, 0, 0],
      shinFL: [35 * pos(c), 0, 0], shinFR: [35 * pos(-c), 0, 0], shinBL: [-30 * pos(-c), 0, 0], shinBR: [-30 * pos(c), 0, 0],
      head: [2, 5 * s, 0], neck: [3 * sin(2 * t), 0, 0], tail: [10, 15 * s, 0], tail2: [5, 12 * s, 0], body: [0, 2 * s, 0],
    }, r: { y: 0.02 * (1 - Math.abs(s)) } }; },
  },
  {
    id: 'run', emoji: '🐎', label: 'Run / gallop', frames: 16, loop: true, move: 2.2,
    fn: (t) => { const a = sin(t), b = sin(t, 0.5), c = cos(t); return { j: {
      legFL: [-50 * a, 0, 0], legFR: [-50 * b, 0, 0], legBL: [45 * sin(t, 2.4), 0, 0], legBR: [45 * sin(t, 2.9), 0, 0],
      shinFL: [60 * pos(c), 0, 0], shinFR: [60 * pos(cos(t + 0.08)), 0, 0], shinBL: [-45 * pos(-c), 0, 0], shinBR: [-45 * pos(-cos(t + 0.08)), 0, 0],
      body: [6 * a, 0, 0], head: [-6 * a, 0, 0], neck: [8 * a, 0, 0], tail: [30 + 10 * a, 0, 0], tail2: [10, 0, 0],
    }, r: { y: 0.08 * pos(a) } }; },
  },
  {
    id: 'jump', emoji: '🦘', label: 'Jump', frames: 30, loop: false, move: 0,
    fn: sequence([
      [0, N],
      [0.25, { j: { body: [-8, 0, 0], legFL: [20, 0, 0], legFR: [20, 0, 0], legBL: [-30, 0, 0], legBR: [-30, 0, 0], head: [10, 0, 0] }, r: { y: -0.08 } }],
      [0.5, { j: { body: [-15, 0, 0], legFL: [-70, 0, 0], legFR: [-70, 0, 0], legBL: [60, 0, 0], legBR: [60, 0, 0], head: [-10, 0, 0], tail: [30, 0, 0] }, r: { y: 0.6, z: 0.3 } }],
      [0.75, { j: { body: [12, 0, 0], legFL: [-20, 0, 0], legFR: [-20, 0, 0], legBL: [20, 0, 0], legBR: [20, 0, 0], tail: [15, 0, 0] }, r: { y: 0.2, z: 0.5 } }],
      [1, { j: {}, r: { z: 0.6 } }],
    ]),
  },
  {
    id: 'sit', emoji: '🪑', label: 'Sit', frames: 18, loop: false, move: 0,
    fn: sequence([[0, N], [1, { j: { body: [-35, 0, 0], legFL: [35, 0, 0], legFR: [35, 0, 0], legBL: [-55, 0, 0], legBR: [-55, 0, 0],
      shinBL: [-30, 0, 0], shinBR: [-30, 0, 0], head: [30, 0, 0], neck: [-10, 0, 0], tail: [-30, 0, 0] }, r: { y: -0.12, z: -0.12 } }]]),
  },
  {
    id: 'lie', emoji: '🛌', label: 'Lie down', frames: 22, loop: false, move: 0,
    fn: sequence([[0, N], [1, { j: { legFL: [-85, 0, 0], legFR: [-85, 0, 0], legBL: [-80, 0, 8], legBR: [-80, 0, -8],
      shinFL: [0, 0, 0], shinBL: [0, 0, 0], head: [-5, 0, 0], tail: [-20, 25, 0] }, r: { y: -0.4 } }]]),
  },
  {
    id: 'wag', emoji: '😊', label: 'Happy wag', frames: 12, loop: true, move: 0,
    fn: (t) => ({ j: { tail: [35, 45 * sin(t), 0], tail2: [10, 35 * sin(t, 0.8), 0], head: [-5, 0, 8 * sin(t)], body: [0, 3 * sin(t), 0] }, r: { y: 0.01 * pos(sin(2 * t)) } }),
  },
  {
    id: 'sniff', emoji: '👃', label: 'Sniff / eat', frames: 30, loop: true, move: 0,
    fn: (t) => ({ j: { neck: [45, 0, 0], head: [45 + 6 * sin(2 * t), 6 * sin(t), 0], legFL: [-5, 0, 0], legFR: [-5, 0, 0], body: [5, 0, 0], tail: [5, 8 * sin(t), 0] }, r: {} }),
  },
];

const BIRD = [
  {
    id: 'idle', emoji: '🐦', label: 'Stand', frames: 50, loop: true, move: 0,
    fn: (t) => ({ j: { head: [0, 25 * Math.sign(sin(t)) * pos(Math.abs(sin(t)) - 0.3), 0], tail: [5 * sin(t), 0, 0], body: [1.5 * sin(t), 0, 0] }, r: {} }),
  },
  {
    id: 'walk', emoji: '🐾', label: 'Hop / walk', frames: 20, loop: true, move: 0.5,
    fn: (t) => { const s = sin(t); return { j: { legL: [-30 * s, 0, 0], legR: [30 * s, 0, 0], head: [5 * sin(2 * t), 0, 0], neck: [6 * sin(2 * t), 0, 0], body: [3, 0, 4 * s], tail: [6 * s, 0, 0] },
      r: { y: 0.05 * Math.abs(s) } }; },
  },
  {
    id: 'peck', emoji: '🌾', label: 'Peck', frames: 20, loop: true, move: 0,
    fn: (t) => { const p = pos(sin(t)); return { j: { body: [35 * p, 0, 0], neck: [30 * p, 0, 0], head: [30 * p, 0, 0], tail: [-25 * p, 0, 0], legL: [-30 * p, 0, 0], legR: [-30 * p, 0, 0] }, r: {} }; },
  },
  {
    id: 'flap', emoji: '🪽', label: 'Flap wings', frames: 10, loop: true, move: 0,
    fn: (t) => { const w = 60 + 50 * sin(t); return { j: { wingL: [0, 0, w], wingR: [0, 0, -w], head: [-5, 0, 0], tail: [10, 0, 0] }, r: { y: 0.03 * pos(sin(t)) } }; },
  },
  {
    id: 'fly', emoji: '🕊️', label: 'Fly', frames: 12, loop: true, move: 1.8,
    fn: (t) => { const w = 50 + 60 * sin(t); return { j: { wingL: [0, 0, w], wingR: [0, 0, -w], legL: [70, 0, 0], legR: [70, 0, 0], head: [-15, 0, 0], neck: [-10, 0, 0], tail: [-5, 0, 0], body: [-5, 0, 0] },
      r: { y: 1.4 + 0.08 * sin(t, Math.PI) } }; },
  },
  {
    id: 'glide', emoji: '🪁', label: 'Glide', frames: 40, loop: true, move: 1.4,
    fn: (t) => ({ j: { wingL: [0, 0, 88 + 4 * sin(t)], wingR: [0, 0, -88 - 4 * sin(t)], legL: [70, 0, 0], legR: [70, 0, 0], head: [-10, 0, 0], body: [0, 0, 6 * sin(t)] },
      r: { y: 1.4 + 0.1 * sin(t), rz: 6 * sin(t) } }),
  },
];

const FISH = [
  {
    id: 'walk', emoji: '🐟', label: 'Swim', frames: 30, loop: true, move: 0.8,
    fn: (t) => ({ j: { head: [0, -6 * sin(t), 0], body: [0, 8 * sin(t, 0.5), 0], tail: [0, 25 * sin(t, 1.2), 0], tail2: [0, 25 * sin(t, 2), 0],
      finL: [0, 20 * sin(t), 15 * sin(t, 1)], finR: [0, -20 * sin(t), -15 * sin(t, 1)] }, r: { y: 0.03 * sin(t) } }),
  },
  {
    id: 'run', emoji: '💨', label: 'Fast swim', frames: 12, loop: true, move: 1.8,
    fn: (t) => ({ j: { head: [0, -8 * sin(t), 0], body: [0, 10 * sin(t, 0.5), 0], tail: [0, 40 * sin(t, 1.2), 0], tail2: [0, 40 * sin(t, 2), 0], finL: [0, -30, 30], finR: [0, 30, -30] }, r: {} }),
  },
  {
    id: 'idle', emoji: '🫧', label: 'Float', frames: 60, loop: true, move: 0,
    fn: (t) => ({ j: { tail: [0, 10 * sin(t), 0], tail2: [0, 12 * sin(t, 1), 0], finL: [0, 0, 25 * sin(2 * t)], finR: [0, 0, -25 * sin(2 * t)], head: [3 * sin(t), 0, 0] }, r: { y: 0.06 * sin(t) } }),
  },
  {
    id: 'jump', emoji: '🌊', label: 'Leap', frames: 36, loop: false, move: 0,
    fn: (t) => { const a = Math.sin(Math.PI * t); return { j: { tail: [0, 30 * sin(3 * t), 0], tail2: [0, 30 * sin(3 * t, 1), 0], body: [0, 0, 0] },
      r: { y: 1.2 * a, z: 1.2 * t, rx: -60 + 120 * t } }; },
  },
];

const segs = ['body', 'seg2', 'seg3', 'seg4', 'seg5', 'seg6', 'seg7', 'seg8', 'seg9', 'seg10', 'seg11', 'seg12'];
const SNAKE = [
  {
    id: 'walk', emoji: '🐍', label: 'Slither', frames: 36, loop: true, move: 0.7,
    fn: (t) => { const j = { head: [0, -14 * sin(t, 0.6), 0] }; segs.forEach((n, i) => { j[n] = [0, (i ? 28 : 14) * sin(t, -i * 0.9), 0]; }); return { j, r: {} }; },
  },
  {
    id: 'idle', emoji: '🌀', label: 'Sway', frames: 60, loop: true, move: 0,
    // the front rises: the body slopes down to the ground, the rest lies flat
    fn: (t) => { const j = { body: [-35, 12 * sin(t), 0], head: [30, -10 * sin(t, 0.6), 0] }; segs.slice(1).forEach((n, i) => { j[n] = [i === 0 ? 35 : 0, (i < 3 ? 8 : 18) * sin(t, -i * 0.7), 0]; }); return { j, r: { y: 0.36 } }; },
  },
  {
    id: 'strike', emoji: '⚡', label: 'Strike', frames: 24, loop: false, move: 0,
    fn: sequence([
      [0, N],
      [0.35, { j: { body: [-40, 0, 0], head: [35, 0, 0], seg2: [40, 0, 0], seg3: [0, 25, 0], seg4: [0, -25, 0] }, r: { y: 0.4, z: -0.1 } }],
      [0.5, { j: { body: [-10, 0, 0], head: [10, 0, 0], seg2: [10, 0, 0] }, r: { y: 0.1, z: 0.35 } }],
      [1, { j: {}, r: { z: 0.2 } }],
    ]),
  },
];

function bugMove(count, { step = 25, lift = 18, bend = 10, frames = 24, move = 0.6, label = 'Crawl', emoji = '🕷️', id = 'walk', extra = () => ({}) } = {}) {
  return {
    id, emoji, label, frames, loop: true, move,
    fn: (t) => {
      const j = {};
      // two groups that take turns: L1 R2 L3 R4 / R1 L2 R3 L4
      for (const i of legNames(count)) for (const [S, sx] of [['L', 1], ['R', -1]]) {
        const ph = ((i + (S === 'L' ? 0 : 1)) % 2) * Math.PI, s = sin(t, ph), c = Math.cos(TAU * t + ph);
        j['leg' + i + S] = [0, -sx * step * s, sx * lift * pos(c)];
        j['knee' + i + S] = [0, 0, -sx * bend * pos(c)];
      }
      return { j: { ...j, ...extra(t) }, r: { y: 0.01 * Math.abs(sin(2 * t)) } };
    },
  };
}
const legPose = (count, fnL) => { const j = {}; for (const i of legNames(count)) for (const [S, sx] of [['L', 1], ['R', -1]]) { const [a, b] = fnL(i, sx); j['leg' + i + S] = [0, 0, sx * a]; j['knee' + i + S] = [0, 0, sx * b]; } return j; };
const SPIDER = [
  bugMove(4),
  bugMove(4, { id: 'run', label: 'Run', emoji: '💨', frames: 10, move: 1.2, step: 30, lift: 22 }),
  { id: 'idle', emoji: '🕸️', label: 'Wait', frames: 60, loop: true, move: 0,
    fn: (t) => ({ j: { abdomen: [3 * sin(t), 0, 0], leg1L: [0, 0, 6 * pos(sin(2 * t))], leg1R: [0, 0, -6 * pos(sin(2 * t, 1))] }, r: {} }) },
  { id: 'jump', emoji: '🦘', label: 'Pounce', frames: 30, loop: false, move: 0,
    fn: sequence([
      [0, N],
      [0.3, { j: { ...legPose(4, () => [-15, 15]), abdomen: [-10, 0, 0] }, r: { y: -0.08 } }],
      [0.55, { j: { ...legPose(4, (i) => (i < 3 ? [35, -10] : [10, -5])), body: [-15, 0, 0] }, r: { y: 0.5, z: 0.5 } }],
      [1, { j: {}, r: { z: 0.9 } }],
    ]) },
];
const buzz = (t) => ({ wingL: [0, 0, 30 * sin(8 * t)], wingR: [0, 0, -30 * sin(8 * t)] });
const INSECT = [
  bugMove(3, { emoji: '🐜' }),
  { id: 'fly', emoji: '🐝', label: 'Fly', frames: 24, loop: true, move: 1.0,
    fn: (t) => ({ j: { ...buzz(t), ...legPose(3, () => [-25, 20]), abdomen: [8 + 4 * sin(t), 0, 0] }, r: { y: 1.2 + 0.1 * sin(t), rx: 5 } }) },
  { id: 'idle', emoji: '🌼', label: 'Rest', frames: 40, loop: true, move: 0,
    fn: (t) => ({ j: { abdomen: [4 * sin(t), 0, 0], head: [0, 8 * sin(t, 1), 0] }, r: {} }) },
  { id: 'flap', emoji: '🪽', label: 'Buzz wings', frames: 24, loop: true, move: 0, fn: (t) => ({ j: buzz(t), r: {} }) },
];

export const FAMILY_PRESETS = { humanoid: PRESETS, quad: QUAD, bird: BIRD, fish: FISH, snake: SNAKE, spider: SPIDER, insect: INSECT };
export const FAMILY_LABEL = { humanoid: '🧍 Person', quad: '🐕 Four legs', bird: '🐦 Bird', fish: '🐟 Fish', snake: '🐍 Snake', spider: '🕷️ Spider (8 legs)', insect: '🐝 Insect (6 legs)' };
export const presetsFor = (family) => FAMILY_PRESETS[family] || PRESETS;
// find a move by id for that body type; if it has none, use its first move that travels (or its first move)
export function findPreset(family, id) {
  const L = presetsFor(family);
  return L.find((p) => p.id === id) || (id === 'walk' || id === 'run' ? L.find((p) => p.move > 0) : null) || null;
}
