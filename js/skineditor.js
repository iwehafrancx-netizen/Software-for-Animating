import { saveFile, ask } from './dialog.js';
// Skin editor: shows a skin picture big, split into its sections (the face, the front of the body…).
//   · click a section to pick it, then 🗑️ delete it, 🖼️ put your own picture in it, or ↩️ bring it back
//   · or paint on it pixel by pixel
// It works on "sheets": a Minecraft skin is one sheet; a Roblox guy has a face, a shirt and pants sheet;
// a model from General mode has the pictures its own materials use (like Blender's image editor).
//
// openSkinEditor(target, onChange) — target is a Minecraft guy (obj with skinCanvas), or
//   { name, sheets: [{ key, label, canvas, sections: [[name, x, y, w, h, overlay?]], original, quick: {key: section name} }] }
const $ = (id) => document.getElementById(id);
const VIEW = 512; // the editor shows the sheet this many screen pixels wide

// ---- Minecraft: every side of every body part on a 64x64 skin, with a friendly name ----
const PARTS = [
  ['Head', 0, 0, 8, 8, 8], ['Body', 16, 16, 8, 12, 4], ['Right arm', 40, 16, 4, 12, 4], ['Left arm', 32, 48, 4, 12, 4],
  ['Right leg', 0, 16, 4, 12, 4], ['Left leg', 16, 48, 4, 12, 4],
  ['Hat', 32, 0, 8, 8, 8], ['Jacket', 16, 32, 8, 12, 4], ['Right sleeve', 40, 32, 4, 12, 4], ['Left sleeve', 48, 48, 4, 12, 4],
  ['Right trouser', 0, 32, 4, 12, 4], ['Left trouser', 0, 48, 4, 12, 4],
];
const isOverlay = (name) => /^(Hat|Jacket|Right sleeve|Left sleeve|Right trouser|Left trouser)/.test(name);
export const MC_SECTIONS = [];
for (const [name, u, v, w, h, d] of PARTS) {
  for (const s of [[name + ' – top', u + d, v, w, d], [name + ' – bottom', u + d + w, v, w, d], [name + ' – right side', u, v + d, d, h],
    [name + ' – front', u + d, v + d, w, h], [name + ' – left side', u + d + w, v + d, d, h], [name + ' – back', u + 2 * d + w, v + d, w, h]]) MC_SECTIONS.push([...s, isOverlay(name)]);
}
MC_SECTIONS.find((t) => t[0] === 'Head – front')[0] = 'Face';
MC_SECTIONS.find((t) => t[0] === 'Hat – front')[0] = 'Hat – front (over the face)';
MC_SECTIONS.push(['Whole head (all round)', 0, 8, 32, 8, false]);
const MC_QUICK = { '🙂 Face': 'Face', '🎩 Over face': 'Hat – front (over the face)', '👕 Shirt front': 'Body – front', '🔙 Back': 'Body – back', '🙂 Whole head': 'Whole head (all round)' };

let sheets = [], sheet = null, onChange = null, tool = 'section', color = '#ff0000';
let picked = null, undo = [], drawing = false, hover = null, lockTile = null, dragFrom = null;
const view = () => $('skinView');
const W = () => sheet.canvas.width, H = () => sheet.canvas.height;
const ctx = () => sheet.canvas.getContext('2d');

export function openSkinEditor(target, changed) {
  onChange = changed; undo = [];
  if (target.skinCanvas) {
    if (!target.data.skinOriginal) target.data.skinOriginal = target.skinCanvas.toDataURL();
    sheets = [{ key: 'skin', label: '🧍 Skin', canvas: target.skinCanvas, sections: MC_SECTIONS, original: target.data.skinOriginal, quick: MC_QUICK }];
  } else sheets = target.sheets;
  $('skinTitle').textContent = '🎨 Skin editor' + (target.name ? ' — ' + target.name : '');
  const tabs = $('skinSheets'); tabs.innerHTML = ''; tabs.hidden = sheets.length < 2;
  for (const s of sheets) { const b = document.createElement('button'); b.textContent = s.label; b.dataset.key = s.key; b.onclick = () => useSheet(s.key); tabs.appendChild(b); }
  $('skinModal').hidden = false;
  useSheet(sheets[0].key);
}
function useSheet(key) {
  sheet = sheets.find((s) => s.key === key); picked = null; hover = null;
  for (const b of $('skinSheets').children) b.classList.toggle('on', b.dataset.key === key);
  const c = view(); c.width = VIEW; c.height = Math.round(VIEW * H() / W());
  const q = $('skinAreas'); q.innerHTML = '';
  for (const [label, name] of Object.entries(sheet.quick || {})) {
    const b = document.createElement('button'); b.textContent = label; b.onclick = () => pickSection(sheet.sections.find((s) => s[0] === name)); q.appendChild(b);
  }
  $('skinQuick').hidden = !q.children.length;
  setTool('section'); pickSection(sheet.quick ? sheet.sections.find((s) => s[0] === Object.values(sheet.quick)[0]) : null);
}

function draw() {
  const c = view(), g = c.getContext('2d'), k = c.width / W();
  g.imageSmoothingEnabled = false;
  // checkerboard = see-through
  const cell = Math.max(4, k * (W() <= 128 ? 1 : 8));
  for (let y = 0; y < c.height; y += cell) for (let x = 0; x < c.width; x += cell) { g.fillStyle = ((x + y) / cell) % 2 ? '#3a3c55' : '#44466a'; g.fillRect(x, y, cell, cell); }
  g.drawImage(sheet.canvas, 0, 0, c.width, c.height);
  g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 1;
  for (const [, x, y, w, h] of sheet.sections) g.strokeRect(x * k + 0.5, y * k + 0.5, w * k - 1, h * k - 1);
  if (hover) { g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.strokeRect(hover[1] * k + 1, hover[2] * k + 1, hover[3] * k - 2, hover[4] * k - 2); }
  if (picked) { g.strokeStyle = '#ffd23f'; g.lineWidth = 3; g.setLineDash([]); g.strokeRect(picked[1] * k + 1.5, picked[2] * k + 1.5, picked[3] * k - 3, picked[4] * k - 3); }
  if (dragFrom && dragFrom.to) { const [x0, y0, x1, y1] = dragRect(); g.strokeStyle = '#ffd23f'; g.setLineDash([5, 4]); g.strokeRect(x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k); g.setLineDash([]); }
}
function pixelFrom(e) {
  const r = view().getBoundingClientRect();
  return [Math.max(0, Math.min(W() - 1, Math.floor((e.clientX - r.left) / r.width * W()))), Math.max(0, Math.min(H() - 1, Math.floor((e.clientY - r.top) / r.height * H())))];
}
// the smallest section under the pointer
const sectionAt = (x, y) => sheet.sections.filter(([, sx, sy, sw, sh]) => x >= sx && x < sx + sw && y >= sy && y < sy + sh).sort((a, b) => a[3] * a[4] - b[3] * b[4])[0];
const dragRect = () => { const [ax, ay] = dragFrom.at, [bx, by] = dragFrom.to; return [Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx) + 1, Math.max(ay, by) + 1]; };
function saveUndo() { undo.push([sheet, ctx().getImageData(0, 0, W(), H())]); if (undo.length > 40) undo.shift(); }
function changed() { onChange(false, sheet.key); draw(); }

// ---- sections ----
function pickSection(s) {
  picked = s || null;
  $('skinPicked').textContent = picked ? '🟨 ' + picked[0] : 'No section picked: click one on the skin';
  for (const id of ['secDelete', 'secBack', 'skinPicBtn']) $(id).disabled = !picked;
  draw();
}
// delete a section: overlay layers and clothes become see-through; a base part becomes its plain main colour
function deleteSection() {
  if (!picked) return; saveUndo();
  const [, x, y, w, h, overlay] = picked, g = ctx();
  if (overlay || sheet.clearTo === 'clear') g.clearRect(x, y, w, h);
  else { g.fillStyle = sheet.clearTo || mainColour(x, y, w, h); g.fillRect(x, y, w, h); }
  changed();
}
function mainColour(x, y, w, h) {
  const d = ctx().getImageData(x, y, w, h).data, n = new Map();
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const k = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; n.set(k, (n.get(k) || 0) + 1); }
  let best = 0xc69c7b, most = 0; for (const [k, c] of n) if (c > most) { most = c; best = k; }
  return '#' + best.toString(16).padStart(6, '0');
}
// bring a section back from the picture the skin had when the editor first saw it
function bringBack(all = false) {
  if (!sheet.original || (!all && !picked)) return;
  const img = new Image();
  img.onload = () => {
    saveUndo(); const g = ctx();
    const [x, y, w, h] = all ? [0, 0, W(), H()] : picked.slice(1, 5);
    g.clearRect(x, y, w, h); g.drawImage(img, x * img.width / W(), y * img.height / H(), w * img.width / W(), h * img.height / H(), x, y, w, h);
    changed();
  };
  img.src = sheet.original;
}
function pictureInto(file) {
  if (!picked) return;
  const img = new Image();
  img.onload = () => {
    saveUndo();
    const [, x, y, w, h] = picked, g = ctx();
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.clearRect(x, y, w, h); g.drawImage(img, x, y, w, h);
    URL.revokeObjectURL(img.src); changed();
  };
  img.src = URL.createObjectURL(file);
}

// ---- painting ----
function brush() { return Math.max(1, Math.round(W() / 64 * (+$('skinBrush').value || 1))); }
function paintAt(x, y) {
  if (lockTile) { const [, tx, ty, tw, th] = lockTile; if (x < tx || y < ty || x >= tx + tw || y >= ty + th) return; }
  const g = ctx(), s = brush(), o = Math.floor(s / 2);
  if (tool === 'erase') g.clearRect(x - o, y - o, s, s);
  else { g.fillStyle = color; g.fillRect(x - o, y - o, s, s); }
}
function fillAt(x, y) {
  const t = sectionAt(x, y); if (!t) return;
  const [, tx, ty, tw, th] = t, g = ctx();
  const img = g.getImageData(0, 0, W(), H()), d = img.data, idx = (px, py) => (py * W() + px) * 4;
  const start = d.slice(idx(x, y), idx(x, y) + 4).join();
  const n = parseInt(color.slice(1), 16), rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
  if (start === rgb.join()) return;
  const stack = [[x, y]];
  while (stack.length) {
    const [px, py] = stack.pop();
    if (px < tx || py < ty || px >= tx + tw || py >= ty + th) continue;
    const i = idx(px, py); if (d.slice(i, i + 4).join() !== start) continue;
    d.set(rgb, i); stack.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]);
  }
  g.putImageData(img, 0, 0);
}
function pickColour(x, y) {
  const d = ctx().getImageData(x, y, 1, 1).data; if (d[3] === 0) return;
  color = '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('');
  $('skinColor').value = color; setTool('paint');
}
function setTool(t) {
  tool = t;
  for (const b of document.querySelectorAll('#skinTools [data-tool]')) b.classList.toggle('on', b.dataset.tool === t);
  $('skinTip').textContent = t === 'section' ? 'Click a section (like the face) to pick it. Drag to pick your own box.' : t === 'pick' ? 'Click the skin to take its colour.' : 'Draw on the skin.';
}

// ---- wire up the buttons (once) ----
export function initSkinEditor() {
  const c = view();
  c.addEventListener('pointerdown', (e) => {
    const [x, y] = pixelFrom(e);
    if (tool === 'section') { dragFrom = { at: [x, y] }; c.setPointerCapture(e.pointerId); return; }
    if (tool === 'pick') { pickColour(x, y); return; }
    saveUndo();
    if (tool === 'fill') { fillAt(x, y); changed(); return; }
    lockTile = $('skinLock').checked ? sectionAt(x, y) || null : null;
    drawing = true; c.setPointerCapture(e.pointerId); paintAt(x, y); changed();
  });
  c.addEventListener('pointermove', (e) => {
    if (!sheet) return;
    const [x, y] = pixelFrom(e), t = sectionAt(x, y);
    $('skinWhere').textContent = t ? '👉 ' + t[0] : 'Empty space (not used)';
    hover = t || null;
    if (dragFrom) { dragFrom.to = [x, y]; draw(); return; }
    if (drawing) { paintAt(x, y); changed(); } else draw();
  });
  c.addEventListener('pointerup', (e) => {
    drawing = false;
    if (dragFrom) {
      const [x, y] = pixelFrom(e), far = dragFrom.to && (Math.abs(dragFrom.at[0] - x) > 1 || Math.abs(dragFrom.at[1] - y) > 1);
      if (far) { const [x0, y0, x1, y1] = dragRect(); pickSection(['My box', x0, y0, x1 - x0, y1 - y0, sheet.clearTo === 'clear']); }
      else pickSection(sectionAt(x, y));
      dragFrom = null; draw();
    }
  });
  c.addEventListener('pointerleave', () => { hover = null; if (sheet) draw(); });

  for (const b of document.querySelectorAll('#skinTools [data-tool]')) b.onclick = () => setTool(b.dataset.tool);
  $('skinColor').oninput = (e) => { color = e.target.value; if (tool !== 'erase') setTool('paint'); };
  $('secDelete').onclick = deleteSection;
  $('secBack').onclick = () => bringBack(false);
  $('skinUndo').onclick = () => { const u = undo.pop(); if (u) { const [s, d] = u; if (s !== sheet) useSheet(s.key); ctx().putImageData(d, 0, 0); changed(); } };
  $('skinPicBtn').onclick = () => $('skinPicFile').click();
  $('skinUploadAll').onclick = () => $('skinAllFile').click();
  $('skinAllFile').onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    // one part, or the whole skin?
    const whole = !picked || picked[0] === 'Whole picture' || await ask(`Put this picture on the whole skin, or only on the part you picked ("${picked[0]}")?`, { yes: '🧍 Whole skin', no: '✂️ Only this part', title: 'Where should it go?' });
    if (!whole) { pictureInto(f); return; }
    const img = new Image();
    img.onload = () => {
      saveUndo(); const g = ctx();
      g.imageSmoothingEnabled = img.width > W(); // small pixel skins made bigger stay sharp
      g.clearRect(0, 0, W(), H()); g.drawImage(img, 0, 0, W(), H());
      URL.revokeObjectURL(img.src); changed();
    };
    img.src = URL.createObjectURL(f);
  };
  $('skinPicFile').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) pictureInto(f); };
  $('skinReset').onclick = () => bringBack(true);
  $('skinDownload').onclick = () => sheet.canvas.toBlob((b) => b && saveFile(sheet.label.replace(/[^\w -]/g, '').trim() + '.png', b), 'image/png');
  $('skinDone').onclick = () => { $('skinModal').hidden = true; onChange(true, null); };
}
