import { saveFile } from './dialog.js';
// Skin editor: shows the whole skin picture big, lets you paint on it,
// put a picture into a part (like the face), and go back to the original.
const $ = (id) => document.getElementById(id);
const Z = 8; // each skin pixel is drawn 8x8 on screen

// Every side of every body part on a 64x64 skin, with a friendly name
const PARTS = [
  ['Head', 0, 0, 8, 8, 8], ['Body', 16, 16, 8, 12, 4], ['Right arm', 40, 16, 4, 12, 4], ['Left arm', 32, 48, 4, 12, 4],
  ['Right leg', 0, 16, 4, 12, 4], ['Left leg', 16, 48, 4, 12, 4],
  ['Hat', 32, 0, 8, 8, 8], ['Jacket', 16, 32, 8, 12, 4], ['Right sleeve', 40, 32, 4, 12, 4], ['Left sleeve', 48, 48, 4, 12, 4],
  ['Right trouser', 0, 32, 4, 12, 4], ['Left trouser', 0, 48, 4, 12, 4],
];
const TILES = [];
for (const [name, u, v, w, h, d] of PARTS) {
  TILES.push([name + ' – top', u + d, v, w, d], [name + ' – bottom', u + d + w, v, w, d],
    [name + ' – right side', u, v + d, d, h], [name + ' – front', u + d, v + d, w, h],
    [name + ' – left side', u + d + w, v + d, d, h], [name + ' – back', u + 2 * d + w, v + d, w, h]);
}
TILES.find((t) => t[0] === 'Head – front')[0] = 'Face';
TILES.find((t) => t[0] === 'Hat – front')[0] = 'Hat – front (over the face)';
const tileAt = (x, y) => TILES.find(([, tx, ty, tw, th]) => x >= tx && x < tx + tw && y >= ty && y < ty + th);

// Quick-pick areas: [label, rect where a picture goes]
const AREAS = {
  face: ['🙂 Face', [8, 8, 8, 8]],
  hatface: ['🎩 Over face', [40, 8, 8, 8]],
  chest: ['👕 Shirt front', [20, 20, 8, 12]],
  back: ['🔙 Back', [32, 20, 8, 12]],
  head: ['🙂 Whole head', [0, 8, 32, 8]],
  custom: ['📌 The side I picked', [8, 8, 8, 8]], // set by the "Choose side" tool
};
// base parts can't have holes (they would show as black), so cleaning them paints them one colour
const isOverlay = (name) => /^(Hat|Jacket|Right sleeve|Left sleeve|Right trouser|Left trouser)/.test(name);

let obj = null, onChange = null, tool = 'paint', color = '#ff0000', area = 'face';
let undo = [], drawing = false, hover = null, lockTile = null;
const view = () => $('skinView');

export function openSkinEditor(target, changed) {
  obj = target; onChange = changed; undo = [];
  if (!obj.data.skinOriginal) obj.data.skinOriginal = obj.skinCanvas.toDataURL();
  $('skinModal').hidden = false;
  setTool('paint'); setArea('face');
  draw();
}

function draw() {
  const c = view(), g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  // checkerboard = see-through
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { g.fillStyle = (x + y) % 2 ? '#3a3c55' : '#44466a'; g.fillRect(x * Z, y * Z, Z, Z); }
  // dim the unused parts of the skin
  g.drawImage(obj.skinCanvas, 0, 0, 64 * Z, 64 * Z);
  g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1;
  for (const [, x, y, w, h] of TILES) g.strokeRect(x * Z + 0.5, y * Z + 0.5, w * Z - 1, h * Z - 1);
  // highlight the chosen area
  const [, [ax, ay, aw, ah]] = AREAS[area];
  g.strokeStyle = '#ffd23f'; g.lineWidth = 3; g.strokeRect(ax * Z + 1.5, ay * Z + 1.5, aw * Z - 3, ah * Z - 3);
  if (hover) { g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.strokeRect(hover[1] * Z + 1, hover[2] * Z + 1, hover[3] * Z - 2, hover[4] * Z - 2); }
}

function pixelFrom(e) {
  const r = view().getBoundingClientRect();
  return [Math.floor((e.clientX - r.left) / r.width * 64), Math.floor((e.clientY - r.top) / r.height * 64)];
}
function saveUndo() { undo.push(obj.skinCanvas.getContext('2d').getImageData(0, 0, 64, 64)); if (undo.length > 50) undo.shift(); }
function changed() { onChange(false); draw(); }

function paintAt(x, y) {
  if (lockTile) { const [, tx, ty, tw, th] = lockTile; if (x < tx || y < ty || x >= tx + tw || y >= ty + th) return; } // stay inside one side
  const g = obj.skinCanvas.getContext('2d');
  if (tool === 'erase') g.clearRect(x, y, 1, 1);
  else { g.fillStyle = color; g.fillRect(x, y, 1, 1); }
}
function fillAt(x, y) {
  const t = tileAt(x, y); if (!t) return;
  const [, tx, ty, tw, th] = t;
  const g = obj.skinCanvas.getContext('2d');
  const img = g.getImageData(0, 0, 64, 64), d = img.data;
  const idx = (px, py) => (py * 64 + px) * 4;
  const start = d.slice(idx(x, y), idx(x, y) + 4).join();
  const n = parseInt(color.slice(1), 16), rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
  if (start === rgb.join()) return;
  const stack = [[x, y]];
  while (stack.length) {
    const [px, py] = stack.pop();
    if (px < tx || py < ty || px >= tx + tw || py >= ty + th) continue;
    const i = idx(px, py);
    if (d.slice(i, i + 4).join() !== start) continue;
    d.set(rgb, i);
    stack.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]);
  }
  g.putImageData(img, 0, 0);
}
// one whole side at once: 'side' paints it the chosen colour, 'clean' wipes it clean
function wholeSide(x, y, how) {
  const t = tileAt(x, y); if (!t) return false;
  const [name, tx, ty, tw, th] = t, g = obj.skinCanvas.getContext('2d');
  if (how === 'clean' && isOverlay(name)) g.clearRect(tx, ty, tw, th);
  else { g.fillStyle = how === 'clean' ? cleanColor(t) : color; g.fillRect(tx, ty, tw, th); }
  return true;
}
// the colour a cleaned base side gets: the most common colour on it (so a face becomes plain skin)
function cleanColor([, tx, ty, tw, th]) {
  const d = obj.skinCanvas.getContext('2d').getImageData(tx, ty, tw, th).data, n = new Map();
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const k = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; n.set(k, (n.get(k) || 0) + 1); }
  let best = 0xc69c7b, most = 0; for (const [k, c] of n) if (c > most) { most = c; best = k; }
  return '#' + best.toString(16).padStart(6, '0');
}
function pickAt(x, y) {
  const d = obj.skinCanvas.getContext('2d').getImageData(x, y, 1, 1).data;
  if (d[3] === 0) return;
  color = '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('');
  $('skinColor').value = color; setTool('paint');
}

function setTool(t) {
  tool = t;
  for (const b of document.querySelectorAll('#skinTools [data-tool]')) b.classList.toggle('on', b.dataset.tool === t);
}
function setArea(a) {
  area = a;
  for (const b of document.querySelectorAll('#skinAreas [data-area]')) b.classList.toggle('on', b.dataset.area === a);
  if (obj) draw();
}

// ---- wire up the buttons (once) ----
export function initSkinEditor() {
  const c = view();
  c.addEventListener('pointerdown', (e) => {
    const [x, y] = pixelFrom(e);
    saveUndo();
    if (tool === 'fill') { fillAt(x, y); changed(); return; }
    if (tool === 'pick') { undo.pop(); pickAt(x, y); return; }
    if (tool === 'side' || tool === 'clean') { if (wholeSide(x, y, tool)) changed(); else undo.pop(); return; }
    if (tool === 'aim') { undo.pop(); const t = tileAt(x, y); if (t) { AREAS.custom[1] = t.slice(1); $('skinWhere').textContent = '📌 Picked: ' + t[0]; setArea('custom'); } return; }
    lockTile = $('skinLock').checked ? tileAt(x, y) || null : null;
    drawing = true; c.setPointerCapture(e.pointerId); paintAt(x, y); changed();
  });
  c.addEventListener('pointermove', (e) => {
    const [x, y] = pixelFrom(e);
    const t = tileAt(x, y);
    $('skinWhere').textContent = t ? '👉 ' + t[0] : 'Empty space (not used)';
    hover = t || null;
    if (drawing) { paintAt(x, y); changed(); } else draw();
  });
  c.addEventListener('pointerup', () => { drawing = false; });
  c.addEventListener('pointerleave', () => { hover = null; if (obj) draw(); });

  for (const b of document.querySelectorAll('#skinTools [data-tool]')) b.onclick = () => setTool(b.dataset.tool);
  const areas = $('skinAreas');
  for (const [k, [label]] of Object.entries(AREAS)) {
    const b = document.createElement('button'); b.dataset.area = k; b.textContent = label; b.onclick = () => setArea(k); areas.appendChild(b);
  }
  $('skinColor').oninput = (e) => { color = e.target.value; if (tool !== 'erase') setTool('paint'); };
  $('skinUndo').onclick = () => { const u = undo.pop(); if (u) { obj.skinCanvas.getContext('2d').putImageData(u, 0, 0); changed(); } };
  $('skinPicBtn').onclick = () => $('skinPicFile').click();
  $('skinPicFile').onchange = (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const img = new Image();
    img.onload = () => {
      saveUndo();
      const [, [x, y, w, h]] = AREAS[area];
      const g = obj.skinCanvas.getContext('2d');
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.clearRect(x, y, w, h);
      g.drawImage(img, x, y, w, h);
      URL.revokeObjectURL(img.src);
      changed();
    };
    img.src = URL.createObjectURL(f);
  };
  $('skinReset').onclick = () => {
    const img = new Image();
    img.onload = () => { saveUndo(); const g = obj.skinCanvas.getContext('2d'); g.clearRect(0, 0, 64, 64); g.drawImage(img, 0, 0); changed(); };
    img.src = obj.data.skinOriginal;
  };
  $('skinDownload').onclick = () => {
    obj.skinCanvas.toBlob((b) => b && saveFile((obj.name || 'skin').replace(/[^\w -]/g, '') + '.png', b), 'image/png');
  };
  $('skinDone').onclick = () => { $('skinModal').hidden = true; onChange(true); };
}
