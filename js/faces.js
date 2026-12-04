// Face expressions for both characters.
// A "face" is: { expr, look, eye, pic }
//   expr: which expression ('default' = the character's own face)
//   look: where the eyes look: 'c' center, 'l' left, 'r' right, 'u' up, 'd' down
//   eye:  eye color (or null for normal)
//   pic:  a picture shown on the face (or null)

export const EXPRESSIONS = [
  { id: 'default', emoji: '🙂', label: 'Normal' },
  { id: 'happy', emoji: '😄', label: 'Happy' },
  { id: 'sad', emoji: '😢', label: 'Sad' },
  { id: 'angry', emoji: '😠', label: 'Angry' },
  { id: 'surprised', emoji: '😮', label: 'Shocked' },
  { id: 'scared', emoji: '😨', label: 'Scared' },
  { id: 'talk', emoji: '🗣️', label: 'Talking' },
  { id: 'blink', emoji: '😑', label: 'Eyes shut' },
  { id: 'wink', emoji: '😉', label: 'Wink' },
];

export const DEFAULT_FACE = { expr: 'default', look: 'c', eye: null, pic: null };

export function isPlainFace(f) { return !f || (f.expr === 'default' && (f.look || 'c') === 'c' && !f.eye); }

// ---------------------------------------------------------------------------
// Minecraft-style: paint pixels onto the front of the head (skin area x 8-15, y 8-15)
// ---------------------------------------------------------------------------
function hex(r, g, b) { return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''); }
function darker(h, amt) {
  const n = parseInt(h.slice(1), 16); const k = 1 - amt;
  return hex(Math.round(((n >> 16) & 255) * k), Math.round(((n >> 8) & 255) * k), Math.round((n & 255) * k));
}

export function paintMinecraftFace(ctx, face) {
  if (isPlainFace(face)) return;
  const FX = 8, FY = 8;
  const data = ctx.getImageData(FX, FY, 8, 8).data;
  const at = (x, y) => { const i = (y * 8 + x) * 4; return hex(data[i], data[i + 1], data[i + 2]); };
  // the skin color = the most common color in the lower face
  const count = {};
  for (let y = 5; y < 8; y++) for (let x = 0; x < 8; x++) { const c = at(x, y); count[c] = (count[c] || 0) + 1; }
  const skin = Object.entries(count).sort((a, b) => b[1] - a[1])[0][0];
  const hair = at(1, 0);
  let eye = face.eye;
  if (!eye) { const e = at(2, 4); eye = (e !== skin && e !== '#ffffff') ? e : '#3657c9'; }
  const mouth = darker(skin, 0.45), dark = darker(skin, 0.55), brow = darker(hair, 0.15);
  const P = (x, y, c) => { ctx.fillStyle = c; ctx.fillRect(FX + x, FY + y, 1, 1); };

  // clear the eyes-and-mouth area to plain skin (keeps hair at the top and sides)
  ctx.fillStyle = skin; ctx.fillRect(FX + 1, FY + 3, 6, 5);

  const look = face.look || 'c';
  const eyePair = (row, tall = false) => {
    // pupils: center = inside, l = both to the image's left, r = both to the image's right
    const left = look === 'l' ? [eye, '#ffffff'] : look === 'r' ? ['#ffffff', eye] : ['#ffffff', eye];
    const right = look === 'l' ? [eye, '#ffffff'] : look === 'r' ? ['#ffffff', eye] : [eye, '#ffffff'];
    P(1, row, left[0]); P(2, row, left[1]); P(5, row, right[0]); P(6, row, right[1]);
    if (tall) { P(1, row - 1, '#ffffff'); P(2, row - 1, '#ffffff'); P(5, row - 1, '#ffffff'); P(6, row - 1, '#ffffff'); }
  };
  const closed = (x) => { P(x, 4, dark); P(x + 1, 4, dark); };

  switch (face.expr) {
    case 'happy':
      eyePair(4); P(2, 6, mouth); P(3, 6, '#ffffff'); P(4, 6, '#ffffff'); P(5, 6, mouth); P(3, 7, mouth); P(4, 7, mouth); break;
    case 'sad':
      eyePair(4); P(2, 3, brow); P(5, 3, brow); P(3, 6, mouth); P(4, 6, mouth); P(2, 7, mouth); P(5, 7, mouth); P(1, 5, '#5fb0ff'); break;
    case 'angry':
      eyePair(4); P(1, 2, brow); P(2, 3, brow); P(6, 2, brow); P(5, 3, brow); // brows slope down to the middle
      P(2, 6, mouth); P(3, 6, mouth); P(4, 6, mouth); P(5, 6, mouth); break;
    case 'surprised':
      eyePair(4, true); P(3, 6, dark); P(4, 6, dark); P(3, 7, dark); P(4, 7, dark); break;
    case 'scared':
      eyePair(4, true); P(2, 6, mouth); P(3, 7, mouth); P(4, 6, mouth); P(5, 7, mouth); P(6, 3, '#7cc6ff'); break;
    case 'talk':
      eyePair(4); for (let x = 2; x <= 5; x++) { P(x, 6, dark); P(x, 7, dark); } P(3, 7, '#c0504d'); P(4, 7, '#c0504d'); break;
    case 'blink':
      closed(1); closed(5); P(3, 6, mouth); P(4, 6, mouth); break;
    case 'wink':
      eyePair(4); closed(5); P(2, 6, mouth); P(5, 6, mouth); P(3, 7, mouth); P(4, 7, mouth); break;
    default: // 'normal' (eye color or look changed)
      eyePair(4); P(3, 6, mouth); P(4, 6, mouth);
  }
}

// ---------------------------------------------------------------------------
// Roblox-style: a smooth drawn face
// ---------------------------------------------------------------------------
export function drawRobloxFace(ctx, size, face, skinColor) {
  const s = size, f = face || DEFAULT_FACE;
  ctx.fillStyle = skinColor; ctx.fillRect(0, 0, s, s);
  const look = { c: [0, 0], l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] }[f.look || 'c'];
  const ex = [s * 0.37, s * 0.63], ey = s * 0.42;
  const k = '#111111';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const ell = (x, y, rx, ry, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); };
  const line = (pts, w = s * 0.035) => { ctx.strokeStyle = k; ctx.lineWidth = w; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * s, y * s) : ctx.moveTo(x * s, y * s))); ctx.stroke(); };
  const arc = (cx, cy, r, a0, a1) => { ctx.strokeStyle = k; ctx.lineWidth = s * 0.035; ctx.beginPath(); ctx.arc(cx * s, cy * s, r * s, a0, a1); ctx.stroke(); };

  const openEye = (x, big = false) => {
    const rx = s * (big ? 0.08 : 0.05), ry = s * (big ? 0.11 : 0.09);
    const dx = look[0] * s * 0.025, dy = look[1] * s * 0.03;
    if (f.eye || big) {
      ell(x, ey, rx * 1.35, ry * 1.1, '#ffffff');
      ell(x + dx, ey + dy, rx * 0.8, ry * 0.65, f.eye || k);
      ell(x + dx, ey + dy, rx * 0.4, ry * 0.32, k);
    } else {
      ell(x + dx, ey + dy, rx, ry, k);
      ell(x + dx - rx * 0.3, ey + dy - ry * 0.4, rx * 0.3, ry * 0.2, '#ffffff');
    }
  };
  const shut = (x) => arc(x / s, 0.43, 0.06, Math.PI * 1.1, Math.PI * 1.9);

  switch (f.expr) {
    case 'happy': openEye(ex[0]); openEye(ex[1]);
      ctx.fillStyle = k; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.56, s * 0.18, 0, Math.PI); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(s * 0.38, s * 0.56, s * 0.24, s * 0.04); break;
    case 'sad': openEye(ex[0]); openEye(ex[1]); arc(0.5, 0.78, 0.14, Math.PI * 1.2, Math.PI * 1.8);
      line([[0.3, 0.28], [0.42, 0.25]]); line([[0.58, 0.25], [0.7, 0.28]]); ell(s * 0.33, s * 0.56, s * 0.025, s * 0.04, '#5fb0ff'); break;
    case 'angry': openEye(ex[0]); openEye(ex[1]);
      line([[0.28, 0.26], [0.44, 0.33]]); line([[0.56, 0.33], [0.72, 0.26]]); line([[0.38, 0.68], [0.62, 0.68]]); break;
    case 'surprised': openEye(ex[0], true); openEye(ex[1], true); ell(s * 0.5, s * 0.7, s * 0.07, s * 0.09, k); break;
    case 'scared': openEye(ex[0], true); openEye(ex[1], true);
      line([[0.34, 0.7], [0.4, 0.66], [0.46, 0.7], [0.52, 0.66], [0.58, 0.7], [0.64, 0.66]], s * 0.025); break;
    case 'talk': openEye(ex[0]); openEye(ex[1]); ell(s * 0.5, s * 0.66, s * 0.12, s * 0.08, k); ell(s * 0.5, s * 0.7, s * 0.06, s * 0.03, '#c0504d'); break;
    case 'blink': shut(ex[0]); shut(ex[1]); arc(0.5, 0.52, 0.18, 0.2 * Math.PI, 0.8 * Math.PI); break;
    case 'wink': openEye(ex[0]); shut(ex[1]); arc(0.5, 0.52, 0.18, 0.2 * Math.PI, 0.8 * Math.PI); break;
    default: openEye(ex[0]); openEye(ex[1]); arc(0.5, 0.52, 0.18, 0.2 * Math.PI, 0.8 * Math.PI);
  }
}
