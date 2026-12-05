// The app's own question box and file saving.
// Browsers' built-in pop-ups (confirm/alert) and plain download links are
// blocked in some places (for example the Claude preview), so the app uses these instead.

const $ = (id) => document.getElementById(id);
let open = null;

// Ask a yes/no question. Resolves true (yes) or false (no).
export function ask(message, { yes = 'Yes', no = 'Cancel', danger = false, title = '' } = {}) {
  return show(message, { yes, no, danger, title });
}
// Show a message with one OK button.
export function tell(message, { title = '' } = {}) {
  return show(message, { yes: 'OK', no: null, title });
}
function show(message, { yes, no, danger = false, title }) {
  if (open) open(false);
  $('askTitle').textContent = title; $('askTitle').hidden = !title;
  $('askText').textContent = message;
  $('askYes').textContent = yes; $('askYes').className = 'wide ' + (danger ? 'red' : 'green');
  $('askNo').textContent = no || ''; $('askNo').hidden = !no;
  $('askModal').hidden = false;
  setTimeout(() => $('askYes').focus(), 0);
  return new Promise((resolve) => {
    open = (v) => { open = null; $('askModal').hidden = true; resolve(v); };
  });
}
export function initDialog() {
  $('askYes').onclick = () => open && open(true);
  $('askNo').onclick = () => open && open(false);
  document.addEventListener('keydown', (e) => {
    if (!open) return;
    if (e.key === 'Escape') { e.stopPropagation(); open(false); }
  }, true);
}
export const dialogOpen = () => !!open;

// ---- saving a file to the user's computer ----
// In the Claude preview, files go through its "downloads" service (it asks the user first).
// On a normal website, a normal download link is used.
let downloads = null;
function getDownloads() {
  if (!downloads && window.claude && typeof window.claude.use === 'function') downloads = window.claude.use('downloads').catch(() => null);
  return downloads || Promise.resolve(null);
}
getDownloads(); // start early where it is available

// data: a Blob or a string. Returns true if it was saved (or handed to the browser).
export async function saveFile(filename, data) {
  const blob = data instanceof Blob ? data : new Blob([data]);
  const dl = await getDownloads();
  if (dl) {
    try { await dl.save({ filename, data: blob }); return true; }
    catch (e) {
      if (e && e.code === 'declined') return false;
      if (e && e.code === 'rate_limited') { await tell('Please wait a moment, then try again.'); return false; }
      // any other problem: fall back to a normal download below
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return true;
}
