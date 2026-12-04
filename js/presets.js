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
