// Faces for both characters.
// A face is built from parts, so you can mix them freely:
//   eyes, brows (eyebrows), mouth, look (where the eyes look), eye (eye color),
//   blush, tears, sweat (true/false), pic (a picture covering the face)
// "default" means: keep the character's own face for that part.

export const DEFAULT_FACE = { eyes: 'default', brows: 'default', mouth: 'default', look: 'c', eye: null, blush: false, tears: false, sweat: false, pic: null };

export const EYES = [
  ['default', '🙂', 'Normal'], ['open', '👀', 'Open'], ['wide', '😳', 'Wide'], ['half', '😒', 'Half shut'], ['closed', '😑', 'Shut'],
  ['happy', '😊', 'Happy ^^'], ['wink', '😉', 'Wink'], ['tiny', '😶', 'Tiny'], ['dizzy', '😵', 'Dizzy'], ['hearts', '😍', 'Hearts'],
];
export const BROWS = [
  ['default', '➖', 'None'], ['normal', '〰️', 'Normal'], ['raised', '⬆️', 'Raised'], ['angry', '😠', 'Angry'], ['sad', '😟', 'Worried'], ['one', '🤨', 'One up'],
];
export const MOUTHS = [
  ['default', '🙂', 'Normal'], ['closed', '😐', 'Small'], ['smile', '🙂', 'Smile'], ['grin', '😁', 'Big grin'], ['sad', '🙁', 'Sad'],
  ['flat', '😑', 'Flat'], ['O', '😮', 'Oh!'], ['shout', '😱', 'Shout'], ['wavy', '😖', 'Wobbly'], ['smirk', '😏', 'Smirk'],
  ['teeth', '😬', 'Teeth'], ['tongue', '😛', 'Tongue'], ['talk', '🗣️', 'Talk'],
];

// Ready-made expressions = a set of parts
export const EXPRESSIONS = [
  { id: 'normal', emoji: '🙂', label: 'Normal', f: {} },
  { id: 'happy', emoji: '😄', label: 'Happy', f: { eyes: 'open', mouth: 'smile', brows: 'normal' } },
  { id: 'laugh', emoji: '😆', label: 'Laugh', f: { eyes: 'happy', mouth: 'grin', blush: true } },
  { id: 'sad', emoji: '🙁', label: 'Sad', f: { eyes: 'open', brows: 'sad', mouth: 'sad' } },
  { id: 'cry', emoji: '😭', label: 'Cry', f: { eyes: 'closed', brows: 'sad', mouth: 'shout', tears: true } },
  { id: 'angry', emoji: '😠', label: 'Angry', f: { eyes: 'open', brows: 'angry', mouth: 'flat' } },
  { id: 'furious', emoji: '🤬', label: 'Furious', f: { eyes: 'wide', brows: 'angry', mouth: 'shout', blush: true } },
  { id: 'shocked', emoji: '😮', label: 'Shocked', f: { eyes: 'wide', brows: 'raised', mouth: 'O' } },
  { id: 'scared', emoji: '😨', label: 'Scared', f: { eyes: 'tiny', brows: 'sad', mouth: 'wavy', sweat: true } },
  { id: 'nervous', emoji: '😬', label: 'Nervous', f: { eyes: 'open', brows: 'sad', mouth: 'teeth', sweat: true } },
  { id: 'love', emoji: '😍', label: 'In love', f: { eyes: 'hearts', mouth: 'smile', blush: true } },
  { id: 'sleepy', emoji: '😴', label: 'Sleepy', f: { eyes: 'half', mouth: 'closed' } },
  { id: 'confused', emoji: '🤔', label: 'Confused', f: { eyes: 'open', brows: 'one', mouth: 'wavy' } },
  { id: 'smug', emoji: '😏', label: 'Smug', f: { eyes: 'half', brows: 'one', mouth: 'smirk' } },
  { id: 'dizzy', emoji: '😵‍💫', label: 'Dizzy', f: { eyes: 'dizzy', mouth: 'wavy' } },
  { id: 'wink', emoji: '😉', label: 'Wink', f: { eyes: 'wink', mouth: 'smile' } },
  { id: 'silly', emoji: '😛', label: 'Silly', f: { eyes: 'happy', mouth: 'tongue' } },
  { id: 'blink', emoji: '😑', label: 'Blink', f: { eyes: 'closed' } },
];

// Turn old saved faces (version 2) into the new kind
const OLD = { default: 'normal', surprised: 'shocked', talk: null };
export function normalizeFace(f) {
  if (!f) return { ...DEFAULT_FACE };
  if (f.expr !== undefined) {
    const id = f.expr in OLD ? OLD[f.expr] : f.expr;
    const E = EXPRESSIONS.find((e) => e.id === id);
    const parts = f.expr === 'talk' ? { eyes: 'open', mouth: 'talk' } : E ? E.f : {};
    return { ...DEFAULT_FACE, ...parts, look: f.look || 'c', eye: f.eye || null, pic: f.pic || null };
  }
  return { ...DEFAULT_FACE, ...f };
}
export function expressionFace(id) { const E = EXPRESSIONS.find((e) => e.id === id); return { ...DEFAULT_FACE, ...(E ? E.f : {}) }; }
export function matchExpression(face) {
  const f = normalizeFace(face);
  for (const E of EXPRESSIONS) {
    const g = { ...DEFAULT_FACE, ...E.f };
    if (['eyes', 'brows', 'mouth', 'blush', 'tears', 'sweat'].every((k) => g[k] === f[k])) return E.id;
  }
  return null;
}
const isPlain = (f) => f.eyes === 'default' && f.brows === 'default' && f.mouth === 'default' && f.look === 'c' && !f.eye && !f.blush && !f.tears && !f.sweat;

// ===========================================================================
// Minecraft-style: pixels on the 8x8 front of the head (skin x 8-15, y 8-15)
// rows: 0-1 hair · 2-3 eyebrows · 3-4 eyes · 5 cheeks · 6-7 mouth
// ===========================================================================
function hex(r, g, b) { return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''); }
function darker(h, amt) {
  const n = parseInt(h.slice(1), 16), k = 1 - amt;
  return hex(Math.round(((n >> 16) & 255) * k), Math.round(((n >> 8) & 255) * k), Math.round((n & 255) * k));
}
const W = '#ffffff', TONGUE = '#d9534f', BLUSH = '#ff8fa3', TEAR = '#5fb0ff', SWEAT = '#a8e0ff', HEART = '#e0245e';

export function paintMinecraftFace(ctx, face) {
  const f = normalizeFace(face);
  if (isPlain(f)) return;
  const FX = 8, FY = 8;
  const data = ctx.getImageData(FX, FY, 8, 8).data;
  const at = (x, y) => { const i = (y * 8 + x) * 4; return hex(data[i], data[i + 1], data[i + 2]); };
  const count = {};
  for (let y = 5; y < 8; y++) for (let x = 0; x < 8; x++) { const c = at(x, y); count[c] = (count[c] || 0) + 1; }
  const skin = Object.entries(count).sort((a, b) => b[1] - a[1])[0][0];
  const hair = at(1, 0);
  let eyeC = f.eye;
  if (!eyeC) { const e = at(2, 4); eyeC = (e !== skin && e !== W) ? e : '#3657c9'; }
  const mouthC = darker(skin, 0.45), dark = darker(skin, 0.6), browC = darker(hair, 0.2);
  const P = (x, y, c) => { ctx.fillStyle = c; ctx.fillRect(FX + x, FY + y, 1, 1); };
  const clear = (x0, y0, x1, y1) => { ctx.fillStyle = skin; ctx.fillRect(FX + x0, FY + y0, x1 - x0 + 1, y1 - y0 + 1); };

  const look = f.look || 'c';
  const eyesChanged = f.eyes !== 'default' || look !== 'c' || f.eye;
  const eyes = f.eyes === 'default' ? 'open' : f.eyes;
  const tall = ['wide', 'hearts', 'tiny'].includes(eyes) || (eyes === 'open' && (look === 'u' || look === 'd'));

  // --- eyes ---
  if (eyesChanged) {
    clear(1, 3, 6, 4);
    // which column of each eye has the pupil: 0 = outer/left pixel, 1 = right pixel
    const colL = look === 'l' ? 0 : look === 'r' ? 1 : 1, colR = look === 'l' ? 0 : look === 'r' ? 1 : 0;
    const pupilRow = look === 'u' ? 3 : 4;
    const drawEye = (x, col, kind) => {
      switch (kind) {
        case 'closed': P(x, 4, dark); P(x + 1, 4, dark); break;
        case 'half': P(x, 3, dark); P(x + 1, 3, dark); P(x, 4, col ? W : eyeC); P(x + 1, 4, col ? eyeC : W); break;
        case 'happy': if (x < 4) { P(x, 4, dark); P(x + 1, 3, dark); } else { P(x, 3, dark); P(x + 1, 4, dark); } break;
        case 'hearts': P(x, 3, HEART); P(x + 1, 3, HEART); P(x, 4, HEART); P(x + 1, 4, HEART); break;
        case 'dizzy': P(x, 4, W); P(x + 1, 4, W); P(x < 4 ? x : x + 1, 4, '#222222'); break;
        case 'tiny': for (const y of [3, 4]) { P(x, y, W); P(x + 1, y, W); } P(x + col, look === 'u' ? 3 : 4, '#111111'); break;
        case 'wide': for (const y of [3, 4]) { P(x, y, W); P(x + 1, y, W); } P(x + col, pupilRow, eyeC); break;
        default: // open
          if (tall) { for (const y of [3, 4]) { P(x, y, W); P(x + 1, y, W); } P(x + col, pupilRow, eyeC); }
          else { P(x, 4, W); P(x + 1, 4, W); P(x + col, 4, eyeC); }
      }
    };
    drawEye(1, colL, eyes === 'wink' ? 'open' : eyes);
    drawEye(5, colR, eyes === 'wink' ? 'closed' : eyes);
  }
  // --- eyebrows ---
  if (f.brows !== 'default') {
    const r = tall ? 2 : 3;
    clear(1, Math.max(2, r - 1), 6, r - (tall ? 0 : 1));
    const B = (x, y) => P(x, Math.max(1, y), browC);
    switch (f.brows) {
      case 'raised': B(1, r - 1); B(2, r - 1); B(5, r - 1); B(6, r - 1); break;
      case 'angry': B(1, r - 1); B(2, r); B(6, r - 1); B(5, r); break;
      case 'sad': B(1, r); B(2, r - 1); B(6, r); B(5, r - 1); break;
      case 'one': B(1, r); B(2, r); B(5, r - 1); B(6, r - 1); break;
      default: B(1, r); B(2, r); B(5, r); B(6, r);
    }
  }
  // --- mouth ---
  if (f.mouth !== 'default') {
    clear(1, 6, 6, 7);
    const M = (pts, c = mouthC) => pts.forEach(([x, y]) => P(x, y, c));
    switch (f.mouth) {
      case 'closed': M([[3, 6], [4, 6]]); break;
      case 'smile': M([[2, 6], [5, 6], [3, 7], [4, 7]]); break;
      case 'grin': M([[2, 6], [5, 6], [3, 7], [4, 7]]); M([[3, 6], [4, 6]], W); break;
      case 'sad': M([[3, 6], [4, 6], [2, 7], [5, 7]]); break;
      case 'flat': M([[2, 6], [3, 6], [4, 6], [5, 6]]); break;
      case 'O': M([[3, 6], [4, 6], [3, 7], [4, 7]], dark); break;
      case 'shout': M([[2, 6], [3, 6], [4, 6], [5, 6], [2, 7], [5, 7]], dark); M([[3, 7], [4, 7]], TONGUE); break;
      case 'wavy': M([[2, 6], [3, 7], [4, 6], [5, 7]]); break;
      case 'smirk': M([[2, 6], [3, 6], [4, 6], [5, 5]]); break;
      case 'teeth': M([[2, 6], [5, 6], [2, 7], [5, 7]]); M([[3, 6], [4, 6], [3, 7], [4, 7]], W); break;
      case 'tongue': M([[2, 6], [3, 6], [4, 6], [5, 6]]); M([[4, 7]], TONGUE); break;
      case 'talk': M([[2, 6], [3, 6], [4, 6], [5, 6], [3, 7], [4, 7]], dark); break;
      default: M([[3, 6], [4, 6]]);
    }
  }
  // --- extras ---
  if (f.tears) { P(1, 5, TEAR); P(1, 6, TEAR); P(6, 5, TEAR); P(6, 6, TEAR); }
  if (f.blush) { const x = f.tears ? [0, 7] : [1, 6]; P(x[0], 5, BLUSH); P(x[1], 5, BLUSH); }
  if (f.sweat) { P(7, 2, SWEAT); P(7, 3, SWEAT); }
}

// ===========================================================================
// Roblox-style: smooth drawn face (128x128)
// ===========================================================================
export function drawRobloxFace(ctx, s, face, skinColor) {
  const f = normalizeFace(face);
  ctx.fillStyle = skinColor; ctx.fillRect(0, 0, s, s);
  const look = { c: [0, 0], l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] }[f.look || 'c'] || [0, 0];
  const K = '#111111', lw = s * 0.035;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const ell = (x, y, rx, ry, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x * s, y * s, rx * s, ry * s, 0, 0, Math.PI * 2); ctx.fill(); };
  const path = (pts, w = lw, c = K) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * s, y * s) : ctx.moveTo(x * s, y * s))); ctx.stroke(); };
  const arc = (cx, cy, r, a0, a1, w = lw) => { ctx.strokeStyle = K; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(cx * s, cy * s, r * s, a0, a1); ctx.stroke(); };
  const heart = (x, y, r) => {
    ctx.fillStyle = '#e0245e'; ctx.beginPath();
    ctx.moveTo(x * s, (y + r * 0.9) * s);
    ctx.bezierCurveTo((x - r * 1.4) * s, (y - r * 0.2) * s, (x - r * 0.6) * s, (y - r * 1.3) * s, x * s, (y - r * 0.4) * s);
    ctx.bezierCurveTo((x + r * 0.6) * s, (y - r * 1.3) * s, (x + r * 1.4) * s, (y - r * 0.2) * s, x * s, (y + r * 0.9) * s);
    ctx.fill();
  };
  const EX = [0.37, 0.63], EY = 0.42;
  const dx = look[0] * 0.025, dy = look[1] * 0.03;
  const eyes = f.eyes === 'default' ? 'open' : f.eyes;

  const drawEye = (x, kind) => {
    switch (kind) {
      case 'closed': arc(x, EY - 0.02, 0.06, Math.PI * 0.15, Math.PI * 0.85); break;
      case 'happy': arc(x, EY + 0.04, 0.06, Math.PI * 1.15, Math.PI * 1.85); break;
      case 'hearts': heart(x, EY, 0.065); break;
      case 'dizzy':
        ctx.strokeStyle = K; ctx.lineWidth = s * 0.02; ctx.beginPath();
        for (let a = 0; a < Math.PI * 5; a += 0.2) { const r = 0.008 * a; const px = (x + Math.cos(a) * r) * s, py = (EY + Math.sin(a) * r) * s; a ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
        ctx.stroke(); break;
      case 'tiny': ell(x, EY, 0.07, 0.085, '#ffffff'); ell(x + dx, EY + dy, 0.018, 0.022, K); break;
      case 'wide': ell(x, EY, 0.08, 0.1, '#ffffff'); ell(x + dx, EY + dy, 0.045, 0.055, f.eye || K); if (f.eye) ell(x + dx, EY + dy, 0.022, 0.027, K); break;
      default: // open and half
        if (f.eye) { ell(x, EY, 0.065, 0.09, '#ffffff'); ell(x + dx, EY + dy, 0.04, 0.055, f.eye); ell(x + dx, EY + dy, 0.02, 0.028, K); }
        else { ell(x + dx, EY + dy, 0.05, 0.09, K); ell(x + dx - 0.015, EY + dy - 0.035, 0.015, 0.018, '#ffffff'); }
        if (kind === 'half') { ctx.fillStyle = skinColor; ctx.fillRect((x - 0.09) * s, (EY - 0.12) * s, 0.18 * s, 0.11 * s); path([[x - 0.07, EY - 0.01], [x + 0.07, EY - 0.01]]); }
    }
  };
  drawEye(EX[0], eyes === 'wink' ? 'open' : eyes);
  drawEye(EX[1], eyes === 'wink' ? 'closed' : eyes);

  // eyebrows
  const by = EY - (['wide', 'tiny'].includes(eyes) ? 0.17 : 0.14);
  switch (f.brows) {
    case 'normal': path([[0.3, by], [0.44, by]]); path([[0.56, by], [0.7, by]]); break;
    case 'raised': arc(0.37, by + 0.02, 0.08, Math.PI * 1.2, Math.PI * 1.8); arc(0.63, by + 0.02, 0.08, Math.PI * 1.2, Math.PI * 1.8); break;
    case 'angry': path([[0.28, by - 0.03], [0.45, by + 0.04]]); path([[0.55, by + 0.04], [0.72, by - 0.03]]); break;
    case 'sad': path([[0.29, by + 0.03], [0.44, by - 0.03]]); path([[0.56, by - 0.03], [0.71, by + 0.03]]); break;
    case 'one': path([[0.3, by + 0.01], [0.44, by + 0.01]]); arc(0.63, by + 0.01, 0.08, Math.PI * 1.2, Math.PI * 1.8); break;
    default: break;
  }

  // mouth
  const MY = 0.66;
  const mouth = f.mouth === 'default' ? 'smile' : f.mouth;
  switch (mouth) {
    case 'closed': path([[0.46, MY], [0.54, MY]]); break;
    case 'sad': arc(0.5, MY + 0.12, 0.13, Math.PI * 1.25, Math.PI * 1.75); break;
    case 'flat': path([[0.38, MY], [0.62, MY]]); break;
    case 'O': ell(0.5, MY + 0.01, 0.055, 0.07, K); break;
    case 'shout': ell(0.5, MY + 0.02, 0.12, 0.1, K); ell(0.5, MY + 0.08, 0.07, 0.035, '#d9534f'); break;
    case 'wavy': path([[0.36, MY], [0.41, MY - 0.03], [0.46, MY], [0.51, MY - 0.03], [0.56, MY], [0.61, MY - 0.03], [0.64, MY]], s * 0.025); break;
    case 'smirk': ctx.strokeStyle = K; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(0.4 * s, MY * s); ctx.quadraticCurveTo(0.55 * s, (MY + 0.04) * s, 0.63 * s, (MY - 0.05) * s); ctx.stroke(); break;
    case 'teeth':
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = K; ctx.lineWidth = s * 0.02;
      ctx.beginPath(); ctx.roundRect(0.36 * s, (MY - 0.04) * s, 0.28 * s, 0.09 * s, 0.03 * s); ctx.fill(); ctx.stroke();
      path([[0.36, MY + 0.005], [0.64, MY + 0.005]], s * 0.012); for (const x of [0.43, 0.5, 0.57]) path([[x, MY - 0.04], [x, MY + 0.05]], s * 0.012); break;
    case 'talk': ell(0.5, MY + 0.01, 0.09, 0.055, K); ell(0.5, MY + 0.04, 0.05, 0.02, '#d9534f'); break;
    case 'grin':
      ctx.fillStyle = K; ctx.beginPath(); ctx.arc(0.5 * s, (MY - 0.08) * s, 0.17 * s, 0.1 * Math.PI, 0.9 * Math.PI); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0.38 * s, (MY - 0.03) * s, 0.24 * s, 0.035 * s); break;
    case 'tongue': arc(0.5, MY - 0.12, 0.16, 0.2 * Math.PI, 0.8 * Math.PI); ell(0.54, MY + 0.05, 0.04, 0.045, '#d9534f'); break;
    default: arc(0.5, MY - 0.14, 0.18, 0.2 * Math.PI, 0.8 * Math.PI); // smile
  }

  // extras
  if (f.blush) { ell(0.25, 0.56, 0.07, 0.035, 'rgba(255,110,140,0.55)'); ell(0.75, 0.56, 0.07, 0.035, 'rgba(255,110,140,0.55)'); }
  if (f.tears) for (const x of [0.33, 0.67]) { ell(x, 0.55, 0.022, 0.035, '#5fb0ff'); ell(x, 0.63, 0.018, 0.03, '#5fb0ff'); }
  if (f.sweat) {
    ctx.fillStyle = '#a8e0ff'; ctx.beginPath(); ctx.moveTo(0.84 * s, 0.14 * s);
    ctx.quadraticCurveTo(0.9 * s, 0.26 * s, 0.84 * s, 0.28 * s); ctx.quadraticCurveTo(0.78 * s, 0.26 * s, 0.84 * s, 0.14 * s); ctx.fill();
  }
}
