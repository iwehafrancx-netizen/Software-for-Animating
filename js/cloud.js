// Saving projects online with Supabase (https://supabase.com), without any extra library: plain web requests.
//
// Setup (once): put your project's address and its public "anon" key in config.js, and run supabase/schema.sql
// in the Supabase SQL editor. See DEPLOY.md.
//
// How it is stored:
//   - the project file goes into the Storage bucket "projects", at  <user id>/<project id>.json
//   - a row in the table "projects" keeps its name, a small picture and when it was saved (for the list)
// Each person can only see and change their own projects (row level security, see schema.sql).

const CFG = (window.BLOCKY_CONFIG || {});
const URL_ = (CFG.supabaseUrl || '').replace(/\/+$/, '');
const KEY = CFG.supabaseAnonKey || '';
const SESSION_KEY = 'blocky-cloud-session';

export const cloudReady = () => !!(URL_ && KEY);

let session = null;
try { session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { session = null; }
const listeners = new Set();
export const onAuthChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
function setSession(s) {
  session = s;
  try { if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s)); else localStorage.removeItem(SESSION_KEY); } catch (e) { /* private mode */ }
  for (const fn of listeners) fn(user());
}
export const user = () => (session && session.user ? { id: session.user.id, email: session.user.email } : null);

async function call(path, { method = 'GET', body, headers = {}, auth = true, raw = false } = {}) {
  if (!cloudReady()) throw new Error('Online saving is not set up yet (see DEPLOY.md).');
  if (auth && session) await refreshIfNeeded();
  // newer Supabase keys (sb_publishable_…) go only in "apikey"; older ones (eyJ…) may also be sent as the bearer
  const bearer = auth && session ? session.access_token : KEY.startsWith('eyJ') ? KEY : null;
  const h = { apikey: KEY, ...(bearer ? { Authorization: 'Bearer ' + bearer } : {}), ...headers };
  if (body !== undefined && !(body instanceof Blob) && !h['Content-Type']) h['Content-Type'] = 'application/json';
  const payload = body === undefined ? undefined : (body instanceof Blob || typeof body === 'string' ? body : JSON.stringify(body));
  // the internet can drop for a moment: try again twice before giving up
  let res = null;
  for (let tryNo = 0; ; tryNo++) {
    try { res = await fetch(URL_ + path, { method, headers: h, body: payload }); break; }
    catch (e) {
      if (tryNo >= 2) throw new Error(cannotReach());
      await new Promise((r) => setTimeout(r, tryNo ? 3000 : 1000));
    }
  }
  if (!res.ok) {
    let msg = res.status + ' ' + res.statusText;
    try { const j = await res.json(); msg = j.msg || j.message || j.error_description || j.error || msg; } catch (e) { /* not json */ }
    if (res.status === 401 && auth && session) setSession(null);
    throw new Error(plainError(msg, res.status));
  }
  if (raw) return res;
  const t = await res.text();
  return t ? JSON.parse(t) : null;
}

// "Failed to fetch": the browser could not reach the online storage at all
function cannotReach() {
  const here = location.hostname;
  if (!/workers\.dev$|localhost|127\.0\.0\.1/.test(here) && /claude|anthropic|usercontent/.test(here))
    return 'Online saving does not work inside the Claude test link (it is not allowed to reach the internet). Open your website https://3d-animator.iwehafrancx.workers.dev to save online.';
  if (navigator.onLine === false) return 'You are offline. Check your internet, then press Save again.';
  return 'Could not reach the online storage (the connection failed). Check your internet. If you use an ad blocker, Brave shields or a VPN, allow "supabase.co" on this site, then press Save again.';
}

// Supabase's messages in plain words
function plainError(msg, status) {
  const m = String(msg).toLowerCase();
  if (m.includes('bucket not found')) return 'The online storage is not set up yet: in Supabase open SQL Editor, paste the file supabase/schema.sql and press Run.';
  if (m.includes('row-level security') || m.includes('violates row')) return 'Supabase refused to save (its safety rules). In Supabase open SQL Editor, paste the file supabase/schema.sql and press Run again.';
  if (m.includes('payload too large') || m.includes('maximum allowed size') || status === 413) return 'This project is too big to save online (over 50 MB). Big imported models make it big. Use 💾 Save a file instead.';
  if (m.includes('rate limit') || status === 429) return 'Too many emails or tries in a short time. Please wait about an hour and try again.';
  if (m.includes('email not confirmed')) return 'Your email is not confirmed yet. Open the email we sent (look in Spam too) and click the link, or press "Send the link again".';
  if (m.includes('invalid login credentials')) return 'Wrong email or password. If you made the account with Google, use "Continue with Google".';
  if (m.includes('already registered') || m.includes('already been registered')) return 'This email already has an account. Sign in, or press "Forgot password?".';
  if (m.includes('error sending')) return 'We could not send the email right now. Please try again later.';
  if (m.includes('password should be') || m.includes('weak password')) return 'That password is too short or too easy. Use at least 6 letters and numbers.';
  if (m.includes('signups not allowed')) return 'New accounts are switched off on this site right now.';
  if (m.includes('provider is not enabled')) return 'That sign-in way is not switched on yet. Use your email and password for now.';
  return msg;
}

function keep(j) {
  if (!j || !j.access_token) return null;
  setSession({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at || (Math.floor(Date.now() / 1000) + (j.expires_in || 3600)), user: j.user });
  return user();
}
async function refreshIfNeeded() {
  if (!session || !session.refresh_token) return;
  if (session.expires_at && session.expires_at - 60 > Date.now() / 1000) return;
  let res;
  for (let i = 0; ; i++) {
    try {
      res = await fetch(URL_ + '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: session.refresh_token }),
      });
      break;
    } catch (e) { if (i >= 2) throw new Error(cannotReach()); await new Promise((r) => setTimeout(r, i ? 3000 : 1000)); }
  }
  // only a real "no" signs you out; a passing server hiccup keeps you signed in
  if (!res.ok) { if (res.status === 400 || res.status === 401 || res.status === 403) setSession(null); throw new Error(res.status >= 500 ? 'The online service is busy. Please try again in a moment.' : 'Please sign in again.'); }
  keep(await res.json());
}

// ---- accounts ----
// where links in emails (and Google) send people back to: this very page
const backHere = () => encodeURIComponent(location.origin + location.pathname);
export async function signUp(email, password) {
  const j = await call('/auth/v1/signup?redirect_to=' + backHere(), { method: 'POST', body: { email, password }, auth: false });
  // with "confirm email" on, there is no session yet: the person must click the link in the email first
  if (j && j.access_token) return { user: keep(j), confirm: false };
  // Supabase answers the same way for an email that already has an account, but with no "identities"
  const u = (j && j.user) || j;
  if (u && Array.isArray(u.identities) && u.identities.length === 0) throw new Error(plainError('already registered'));
  return { user: null, confirm: true };
}
// send the "confirm your email" link again
export async function resendConfirm(email) {
  await call('/auth/v1/resend?redirect_to=' + backHere(), { method: 'POST', body: { type: 'signup', email }, auth: false });
}
export async function signIn(email, password) {
  return keep(await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password }, auth: false }));
}
export async function signOut() {
  try { if (session) await call('/auth/v1/logout', { method: 'POST' }); } catch (e) { /* already gone */ }
  setSession(null);
}
export async function resetPassword(email) {
  await call('/auth/v1/recover?redirect_to=' + backHere(), { method: 'POST', body: { email }, auth: false });
}
// after a "forgot password" link: choose the new password
export async function setPassword(password) {
  await call('/auth/v1/user', { method: 'PUT', body: { password } });
}
// ---- Continue with Google / Apple ----
// which ways to sign in are switched on in the Supabase project (Authentication → Sign In / Providers)
let settings = null;
export async function providers() {
  if (!settings) {
    let r = null; try { r = await fetch(URL_ + '/auth/v1/settings', { headers: { apikey: KEY } }); } catch (e) { return {}; } // offline: try again next time
    settings = r.ok ? await r.json() : { external: {} };
  }
  return settings.external || {};
}
// go to Google's (or Apple's) sign-in page; it comes back here with #access_token=… in the address
export function signInWith(provider) {
  location.href = `${URL_}/auth/v1/authorize?provider=${provider}&redirect_to=${backHere()}`;
}
// coming back with an error instead (#error_description=…)
export function readAuthError() {
  const h = new URLSearchParams(location.hash.slice(1)), q = new URLSearchParams(location.search);
  const msg = h.get('error_description') || q.get('error_description'); if (!msg) return null;
  history.replaceState(null, '', location.pathname);
  const code = h.get('error_code') || q.get('error_code') || '';
  if (code === 'otp_expired' || /expired|invalid/i.test(msg)) return 'That email link has expired or was already used. Sign in with your email and password; if it says the email is not confirmed, press "Send the link again" for a new link.';
  return msg.replace(/\+/g, ' ');
}
// coming back from Google or an email link (#access_token=… in the address).
// Gives the person, plus how they came: 'recovery' (forgot password), 'signup' (confirm email) or '' (Google / Apple)
export function readSessionFromURL() {
  if (!location.hash.includes('access_token=')) return null;
  const p = new URLSearchParams(location.hash.slice(1)); const via = p.get('type') || '';
  const j = { access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_in: +p.get('expires_in') || 3600 };
  history.replaceState(null, '', location.pathname + location.search);
  setSession({ ...j, expires_at: Math.floor(Date.now() / 1000) + j.expires_in, user: null });
  return call('/auth/v1/user').then((u) => { session.user = u; setSession(session); return { ...user(), via }; });
}

// ---- projects ----
// a random id like 3f2a…-…; randomUUID only exists on https pages, so make one by hand otherwise
function newId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
export async function listProjects() {
  if (!user()) return [];
  return call('/rest/v1/projects?select=id,name,thumb,updated_at,size&order=updated_at.desc');
}
export async function saveProject({ id, name, data, thumb }) {
  const u = user(); if (!u) throw new Error('Sign in first.');
  id = id || newId();
  const text = JSON.stringify(data);
  // packed small (gzip) before it goes online: imported models make projects big, and the limit is 50 MB
  const packed = await gzip(text);
  if (packed.size > 50 * 1024 * 1024) throw new Error(`This project is too big to save online (${Math.round(packed.size / 1048576)} MB, the most is 50 MB). Big imported models make it big. Use "Save locally" instead, or remove a big model.`);
  await call(`/storage/v1/object/projects/${u.id}/${id}.json`, {
    method: 'POST', body: packed, headers: { 'x-upsert': 'true', 'Content-Type': packed.type },
  });
  const now = new Date();
  await call('/rest/v1/projects?on_conflict=id', {
    method: 'POST', body: [{ id, user_id: u.id, name: name || 'Untitled', thumb: thumb || null, size: packed.size, updated_at: now.toISOString() }],
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
  });
  return { id, stamp: now.getTime() };
}
// when a project was last saved (to follow changes made somewhere else)
export async function projectInfo(id) {
  if (!user()) return null;
  const r = await call('/rest/v1/projects?select=name,updated_at&id=eq.' + encodeURIComponent(id));
  return r && r[0] || null;
}
export async function openProject(id) {
  const u = user(); if (!u) throw new Error('Sign in first.');
  const res = await call(`/storage/v1/object/authenticated/projects/${u.id}/${id}.json`, { raw: true });
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) return JSON.parse(await gunzip(bytes)); // packed (newer saves)
  return JSON.parse(new TextDecoder().decode(bytes)); // older saves are plain text
}
async function gzip(text) {
  if (typeof CompressionStream === 'undefined') return new Blob([text], { type: 'application/json' });
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Blob([await new Response(stream).arrayBuffer()], { type: 'application/gzip' });
}
async function gunzip(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}
export async function deleteProject(id) {
  const u = user(); if (!u) throw new Error('Sign in first.');
  await call(`/storage/v1/object/projects/${u.id}/${id}.json`, { method: 'DELETE' }).catch(() => {});
  await call('/rest/v1/projects?id=eq.' + encodeURIComponent(id), { method: 'DELETE' });
}
export async function renameProject(id, name) {
  await call('/rest/v1/projects?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: { name }, headers: { Prefer: 'return=minimal' } });
}
