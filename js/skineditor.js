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
let redo = [], atOpen = null; // atOpen: every picture as it was when the editor opened (for 🚫 Discard changes)
let zoom = null; // [x, y, w, h]: only this part of the picture is shown, big, square by square
// where the picture sits in the view: the shown part (rx, ry, rw, rh), how big one square is (s), the gap around it (ox, oy)
function tf() {
  const c = view(), [rx, ry, rw, rh] = zoom || [0, 0, W(), H()];
  const s = Math.min(c.width / rw, c.height / rh), z = zoom ? Math.max(1, Math.floor(s)) : s;
  return { rx, ry, rw, rh, s: z, ox: (c.width - rw * z) / 2, oy: (c.height - rh * z) / 2 };
}
const view = () => $('skinView');
const W = () => sheet.canvas.width, H = () => sheet.canvas.height;
const ctx = () => sheet.canvas.getContext('2d');
// Sections are written for the picture's first size (64×64 for a Minecraft skin). A detailed (HD) picture is bigger,
// so the sections grow with it: k = how many times bigger the picture is now.
const scaleOf = (s) => s.canvas.width / s.baseW;
function secs() {
  const k = scaleOf(sheet); if (k === 1) return sheet.sections;
  if (sheet._k !== k) { sheet._k = k; sheet._secs = sheet.sections.map(([n, x, y, w, h, o]) => [n, x * k, y * k, w * k, h * k, o]); }
  return sheet._secs;
}
// make the picture bigger (or set it back to a size), so a detailed picture keeps all its detail.
// keep = stretch what is there now to the new size (square pixels stay sharp)
function resizeSheet(s, w, h, keep = true, smooth = false) {
  const c = s.canvas; if (c.width === w && c.height === h) return;
  const old = keep ? Object.assign(document.createElement('canvas'), { width: c.width, height: c.height }) : null;
  if (old) old.getContext('2d').drawImage(c, 0, 0);
  const name = s === sheet && picked ? picked[0] : null, f = w / c.width;
  c.width = w; c.height = h;
  if (old) { const g = c.getContext('2d'); g.imageSmoothingEnabled = smooth; g.imageSmoothingQuality = 'high'; g.drawImage(old, 0, 0, w, h); }
  if (s.tex) { s.tex.dispose(); s.tex.needsUpdate = true; } // (it stays sharp up close: nearest pixel, no blur)
  if (s === sheet) {
    if (name) picked = secs().find((x) => x[0] === name) || null;
    if (zoom) zoom = zoom.map((v) => v * f);
    hover = null;
  }
}
// ✏️ hand-drawn: make the picture big, smoothly, so on the character it is neither blocky nor blurry
function smoothUp(s) {
  const f = MAX_SIDE / Math.max(s.canvas.width, s.canvas.height); if (f <= 1) return false;
  // "smooth pixels": a little smoothing (the first ×2) softens the edges, the rest is made bigger sharply, so it is clear, not blurry
  const f1 = Math.min(2, f), w0 = s.canvas.width, h0 = s.canvas.height;
  resizeSheet(s, Math.round(w0 * f1), Math.round(h0 * f1), true, true);
  if (f > f1) resizeSheet(s, Math.round(w0 * f), Math.round(h0 * f), true, false);
  return true;
}
function showStyle() {
  const v = styleApi ? styleApi.get() : 'pixel';
  $('skinStylePixel').classList.toggle('on', v !== 'drawn'); $('skinStyleDrawn').classList.toggle('on', v === 'drawn');
}
function setStyle(v) {
  if (!styleApi) return;
  if (v === 'drawn') for (const s of sheets) { undo.push([s, s.canvas.getContext('2d').getImageData(0, 0, s.canvas.width, s.canvas.height)]); if (smoothUp(s)) onChange(false, s.key); }
  styleApi.set(v); showStyle(); draw();
}
const MAX_SIDE = 1024, maxSide = () => MAX_SIDE; // HD skins go up to 1024×1024 (sharp, and still quick to save)
// grow the picture so a picture of imgW × imgH fits into w × h of it with no detail lost
function growFor(imgW, imgH, w, h) {
  const need = Math.max(imgW / w, imgH / h); if (need <= 1.01) return;
  let f = 1; while (f < need && W() * f * 2 <= maxSide() && H() * f * 2 <= maxSide()) f *= 2;
  if (f > 1) resizeSheet(sheet, W() * f, H() * f);
}

let styleApi = null; // { get(), set('pixel' | 'drawn') }: pixel art or hand-drawn look (not for every kind of skin)
export function openSkinEditor(target, changed, style = null) {
  onChange = changed; undo = []; redo = []; styleApi = style;
  $('skinStyleRow').hidden = !style; showStyle();
  if (target.skinCanvas) {
    // (the Minecraft sections are for a 64×64 skin; an HD skin is a bigger copy of the same layout)
    if (!target.data.skinOriginal) target.data.skinOriginal = target.skinCanvas.toDataURL();
    sheets = [{ key: 'skin', label: '🧍 Skin', canvas: target.skinCanvas, sections: MC_SECTIONS, original: target.data.skinOriginal, quick: MC_QUICK }];
  } else sheets = target.sheets;
  for (const s of sheets) s.baseW = s.sections === MC_SECTIONS ? 64 : (s.baseW || s.canvas.width);
  $('skinTitle').textContent = '🎨 Skin editor' + (target.name ? ' — ' + target.name : '');
  const tabs = $('skinSheets'); tabs.innerHTML = ''; tabs.hidden = sheets.length < 2;
  for (const s of sheets) { const b = document.createElement('button'); b.textContent = s.label; b.dataset.key = s.key; b.onclick = () => useSheet(s.key); tabs.appendChild(b); }
  atOpen = sheets.map((s) => [s, s.canvas.getContext('2d').getImageData(0, 0, s.canvas.width, s.canvas.height)]);
  const fr = window.blocky && window.blocky.state ? window.blocky.state.frame : 0;
  $('skinDoneKey').textContent = `🎬 Done: change it from frame ${fr} on (keyframe)`;
  $('skinModal').hidden = false;
  useSheet(sheets[0].key);
}
function useSheet(key) {
  sheet = sheets.find((s) => s.key === key); picked = null; hover = null;
  for (const b of $('skinSheets').children) b.classList.toggle('on', b.dataset.key === key);
  const c = view(); c.width = VIEW; c.height = VIEW; zoom = null; showZoom();
  const q = $('skinAreas'); q.innerHTML = '';
  for (const [label, name] of Object.entries(sheet.quick || {})) {
    const b = document.createElement('button'); b.textContent = label; b.onclick = () => pickSection(secs().find((s) => s[0] === name)); q.appendChild(b);
  }
  $('skinQuick').hidden = !q.children.length;
  setTool('section'); pickSection(sheet.quick ? secs().find((s) => s[0] === Object.values(sheet.quick)[0]) : null);
}

function draw() {
  const c = view(), g = c.getContext('2d'), { rx, ry, rw, rh, s: k, ox, oy } = tf();
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#1b1c26'; g.fillRect(0, 0, c.width, c.height);
  // checkerboard = see-through
  const cell = zoom ? k : Math.max(4, k * (W() <= 128 ? 1 : 8));
  for (let y = 0; y < rh * k; y += cell) for (let x = 0; x < rw * k; x += cell) { g.fillStyle = (Math.round(x / cell) + Math.round(y / cell)) % 2 ? '#3a3c55' : '#44466a'; g.fillRect(ox + x, oy + y, Math.min(cell, rw * k - x), Math.min(cell, rh * k - y)); }
  g.drawImage(sheet.canvas, rx, ry, rw, rh, ox, oy, rw * k, rh * k);
  const box = (x, y, w, h, inset) => g.strokeRect(ox + (x - rx) * k + inset, oy + (y - ry) * k + inset, w * k - 2 * inset, h * k - 2 * inset);
  if (zoom && k >= 6) {
    // every square of the picture, so each one can be painted on its own
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1; g.beginPath();
    for (let i = 0; i <= rw; i++) { g.moveTo(ox + i * k + 0.5, oy); g.lineTo(ox + i * k + 0.5, oy + rh * k); }
    for (let j = 0; j <= rh; j++) { g.moveTo(ox, oy + j * k + 0.5); g.lineTo(ox + rw * k, oy + j * k + 0.5); }
    g.stroke();
  } else {
    g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 1;
    for (const [, x, y, w, h] of secs()) box(x, y, w, h, 0.5);
  }
  if (hover && !zoom) { g.strokeStyle = '#ffffff'; g.lineWidth = 2; box(hover[1], hover[2], hover[3], hover[4], 1); }
  if (picked && !zoom) { g.strokeStyle = '#ffd23f'; g.lineWidth = 3; g.setLineDash([]); box(picked[1], picked[2], picked[3], picked[4], 1.5); }
  if (zoom) { g.strokeStyle = '#ffd23f'; g.lineWidth = 2; g.strokeRect(ox + 1, oy + 1, rw * k - 2, rh * k - 2); }
  if (dragFrom && dragFrom.to) { const [x0, y0, x1, y1] = dragRect(); g.strokeStyle = '#ffd23f'; g.setLineDash([5, 4]); box(x0, y0, x1 - x0, y1 - y0, 0); g.setLineDash([]); }
}
function pixelFrom(e) {
  const r = view().getBoundingClientRect(), c = view(), { rx, ry, rw, rh, s, ox, oy } = tf();
  const cx = (e.clientX - r.left) / r.width * c.width, cy = (e.clientY - r.top) / r.height * c.height;
  return [Math.max(rx, Math.min(rx + rw - 1, rx + Math.floor((cx - ox) / s))), Math.max(ry, Math.min(ry + rh - 1, ry + Math.floor((cy - oy) / s)))];
}
// 🔍 edit only the picked part, big: every square of it can be painted one by one
function zoomIn() {
  if (!picked) return;
  zoom = picked.slice(1, 5); hover = null;
  if (tool === 'section') setTool('paint');
  showZoom(); draw();
}
function zoomOut() { zoom = null; showZoom(); draw(); }
function showZoom() {
  $('skinZoom').hidden = !!zoom; $('skinUnzoom').hidden = !zoom;
  $('skinZoom').disabled = !picked;
  $('skinZoomName').hidden = !zoom; if (zoom && picked) $('skinZoomName').textContent = '🔍 Only: ' + picked[0] + ' (' + zoom[2] + ' × ' + zoom[3] + ' squares)';
}
// the smallest section under the pointer
const sectionAt = (x, y) => secs().filter(([, sx, sy, sw, sh]) => x >= sx && x < sx + sw && y >= sy && y < sy + sh).sort((a, b) => a[3] * a[4] - b[3] * b[4])[0];
const dragRect = () => { const [ax, ay] = dragFrom.at, [bx, by] = dragFrom.to; return [Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx) + 1, Math.max(ay, by) + 1]; };
function saveUndo() { undo.push([sheet, ctx().getImageData(0, 0, W(), H())]); redo = []; while (undo.length > (W() * H() > 300000 ? 20 : 60)) undo.shift(); } // big HD pictures: fewer steps kept, to save memory
function stepBack(from, to) {
  const u = from.pop(); if (!u) return;
  const [s, d] = u; if (s !== sheet) useSheet(s.key);
  to.push([sheet, ctx().getImageData(0, 0, W(), H())]);
  resizeSheet(sheet, d.width, d.height, false); ctx().putImageData(d, 0, 0); changed();
}
function changed() { onChange(false, sheet.key); draw(); }

// ---- sections ----
function pickSection(s) {
  picked = s || null;
  $('skinPicked').textContent = picked ? '🟨 ' + picked[0] : 'No section picked: click one on the skin';
  for (const id of ['secDelete', 'secBack', 'skinPicBtn']) $(id).disabled = !picked;
  showZoom(); draw();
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
    saveUndo(); const g = ctx(); g.imageSmoothingEnabled = img.width >= W();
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
    growFor(img.width, img.height, picked[3], picked[4]); // a detailed picture makes the skin more detailed, not blurrier
    const [, x, y, w, h] = picked, g = ctx();
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.clearRect(x, y, w, h); g.drawImage(img, x, y, w, h);
    URL.revokeObjectURL(img.src); changed();
  };
  img.src = URL.createObjectURL(file);
}

// ---- painting ----
function brush() { return zoom ? (+$('skinBrush').value || 1) : Math.max(1, Math.round(W() / 64 * (+$('skinBrush').value || 1))); }
function paintAt(x, y) {
  if (lockTile) { const [, tx, ty, tw, th] = lockTile; if (x < tx || y < ty || x >= tx + tw || y >= ty + th) return; }
  const g = ctx(), s = brush(), o = Math.floor(s / 2);
  if (tool === 'erase') g.clearRect(x - o, y - o, s, s);
  else { g.fillStyle = color; g.fillRect(x - o, y - o, s, s); }
}
function fillAt(x, y) {
  const t = zoom ? ['', ...zoom] : sectionAt(x, y); if (!t) return;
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
    lockTile = zoom ? ['', ...zoom] : $('skinLock').checked ? sectionAt(x, y) || null : null;
    drawing = true; c.setPointerCapture(e.pointerId); paintAt(x, y); changed();
  });
  c.addEventListener('pointermove', (e) => {
    if (!sheet) return;
    const [x, y] = pixelFrom(e), t = sectionAt(x, y);
    $('skinWhere').textContent = zoom ? '✏️ Square ' + (x - zoom[0] + 1) + ', ' + (y - zoom[1] + 1) : t ? '👉 ' + t[0] + ' (double-click to edit only it, big)' : 'Empty space (not used)';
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
  c.addEventListener('dblclick', (e) => { if (zoom || tool !== 'section') return; const [x, y] = pixelFrom(e); const t = sectionAt(x, y); if (t) { pickSection(t); zoomIn(); } });
  $('skinZoom').onclick = zoomIn; $('skinUnzoom').onclick = zoomOut;

  for (const b of document.querySelectorAll('#skinTools [data-tool]')) b.onclick = () => setTool(b.dataset.tool);
  $('skinColor').oninput = (e) => { color = e.target.value; if (tool !== 'erase') setTool('paint'); };
  $('secDelete').onclick = deleteSection;
  $('secBack').onclick = () => bringBack(false);
  $('skinUndo').onclick = () => stepBack(undo, redo);
  $('skinRedo').onclick = () => stepBack(redo, undo);
  // Ctrl+Z / Ctrl+Y (and Cmd on a Mac) while the skin editor is open
  window.addEventListener('keydown', (e) => {
    if ($('skinModal').hidden || !(e.ctrlKey || e.metaKey) || !$('askModal').hidden) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); e.stopImmediatePropagation(); stepBack(undo, redo); }
    else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); e.stopImmediatePropagation(); stepBack(redo, undo); }
  }, true);
  $('skinDiscard').onclick = async () => {
    if (undo.length && !await ask('Throw away everything you changed on this skin since you opened the editor?', { yes: '🚫 Discard', no: 'Keep editing', danger: true })) return;
    for (const [s, d] of atOpen || []) { resizeSheet(s, d.width, d.height, false); s.canvas.getContext('2d').putImageData(d, 0, 0); onChange(false, s.key); }
    undo = []; redo = [];
    $('skinModal').hidden = true; onChange(true, null, 'discard');
  };
  $('skinPicBtn').onclick = () => $('skinPicFile').click();
  $('skinUploadAll').onclick = () => $('skinAllFile').click();
  $('skinStylePixel').onclick = () => setStyle('pixel');
  $('skinStyleDrawn').onclick = () => setStyle('drawn');
  $('skinAllFile').onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    // one part, or the whole skin?
    const whole = !picked || picked[0] === 'Whole picture' || await ask(`Put this picture on the whole skin, or only on the part you picked ("${picked[0]}")?`, { yes: '🧍 Whole skin', no: '✂️ Only this part', title: 'Where should it go?' });
    if (!whole) { pictureInto(f); return; }
    // pixel art or hand-drawn? (pixel art stays little sharp squares; hand-drawn is made smooth and big)
    const drawn = styleApi ? !(await ask('What kind of skin is this?\n\n🟩 Pixel art: made of little squares, like Minecraft.\n✏️ Hand-drawn: drawn smoothly by hand.', { yes: '🟩 Pixel art', no: '✏️ Hand-drawn', title: 'Pixel art or hand-drawn?' })) : false;
    const img = new Image();
    img.onload = () => {
      saveUndo();
      // a detailed (HD) skin keeps its own size, so hand-drawn faces stay sharp; a small one is drawn bigger square by square
      const legacy = sheet.sections === MC_SECTIONS && img.width === img.height * 2; // old 64×32 Minecraft skins
      const k = Math.min(maxSide(), img.width) / sheet.baseW;
      if (k > 1) resizeSheet(sheet, Math.round(sheet.baseW * k), Math.round(H() / scaleOf(sheet) * k), false);
      const g = ctx(); g.imageSmoothingEnabled = img.width > W();
      g.clearRect(0, 0, W(), H());
      if (legacy) { g.drawImage(img, 0, 0, W(), H() / 2); g.drawImage(sheet.canvas, 0, W() / 4, W() / 4, W() / 4, W() / 4, W() * 3 / 4, W() / 4, W() / 4); g.drawImage(sheet.canvas, W() * 5 / 8, W() / 4, W() / 4, W() / 4, W() / 2, W() * 3 / 4, W() / 4, W() / 4); }
      else g.drawImage(img, 0, 0, W(), H());
      if (styleApi) { if (drawn) smoothUp(sheet); styleApi.set(drawn ? 'drawn' : 'pixel'); showStyle(); }
      URL.revokeObjectURL(img.src); changed();
    };
    img.src = URL.createObjectURL(f);
  };
  $('skinPicFile').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) pictureInto(f); };
  $('skinReset').onclick = () => bringBack(true);
  $('skinDownload').onclick = () => sheet.canvas.toBlob((b) => b && saveFile(sheet.label.replace(/[^\w -]/g, '').trim() + '.png', b), 'image/png');
  $('skinDone').onclick = () => { $('skinModal').hidden = true; onChange(true, null, 'all'); };
  $('skinDoneKey').onclick = () => { $('skinModal').hidden = true; onChange(true, null, 'key'); };
}
