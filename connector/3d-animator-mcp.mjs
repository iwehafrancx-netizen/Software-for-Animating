#!/usr/bin/env node
// 3D Animator connector: lets an AI on your computer (Claude Code, Codex, or any app that speaks MCP)
// work inside the 3D Animator tab that is open in your web browser.
//
//   AI app  <— MCP (this program's input/output) —>  this program  <— local link (127.0.0.1) —>  3D Animator tab
//
// Everything happens in your own browser tab, so you watch every change live, and online projects
// are reached through your own sign-in there. Nothing is sent anywhere else, and no password or key
// is ever needed here. Needs Node.js 18 or newer. No extra packages.
//
// Set up (see connect.md on the website):
//   Claude Code:  claude mcp add --scope user 3d-animator -- node /path/to/3d-animator-mcp.mjs
//   Codex:        codex mcp add 3d-animator -- node /path/to/3d-animator-mcp.mjs
//
// Optional settings (environment variables):
//   ANIMATOR_URL      the address of the app (default https://3d-animator.iwehafrancx.workers.dev/)
//   ANIMATOR_PORT     the first local port to use (default 47833; the next two are tried if it is taken)
//   ANIMATOR_ORIGINS  more web addresses allowed to link, separated by commas
//   ANIMATOR_NO_OPEN  set to 1 to never open the browser by itself

import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const VERSION = '1.3.2';
const APP_URL = (process.env.ANIMATOR_URL || 'https://3d-animator.iwehafrancx.workers.dev/').replace(/\/?$/, '/');
const FIRST_PORT = +process.env.ANIMATOR_PORT || 47833;
const PORTS = [FIRST_PORT, FIRST_PORT + 1, FIRST_PORT + 2];
const log = (...a) => process.stderr.write('[3d-animator] ' + a.join(' ') + '\n'); // stdout is only for MCP

// ---------------------------------------------------------------------------
// Which web pages may link to this program: the app itself, local copies, and Claude's preview pages
// ---------------------------------------------------------------------------
const extraOrigins = (process.env.ANIMATOR_ORIGINS || '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);
// stop every request still waiting for the tab (it closed or another tab took over)
function dropPending(why) { for (const p of pending.values()) { clearTimeout(p.timer); p.reject(new Error(why)); } pending.clear(); }
function originAllowed(o) {
  if (!o) return false;
  o = o.replace(/\/$/, '');
  if (o === new URL(APP_URL).origin || extraOrigins.includes(o)) return true;
  try {
    const u = new URL(o);
    if (['localhost', '127.0.0.1', '[::1]', 'app.local'].includes(u.hostname)) return true;
  } catch (e) { /* not an address */ }
  return false;
}

// ---------------------------------------------------------------------------
// A small WebSocket server (no packages needed)
// ---------------------------------------------------------------------------
let page = null;            // the browser tab that is linked now
let pageInfo = null;        // what it said when it linked
let clientName = 'AI';      // who is using this program (Claude Code, Codex…), told to the page
let port = 0;
const pending = new Map();
let nextId = 1;

function wsSend(sock, text) {
  const data = Buffer.from(text, 'utf8'); const n = data.length;
  let head;
  if (n < 126) head = Buffer.from([0x81, n]);
  else if (n < 65536) { head = Buffer.alloc(4); head[0] = 0x81; head[1] = 126; head.writeUInt16BE(n, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x81; head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); }
  sock.write(Buffer.concat([head, data]));
}
function wsAttach(sock, onText, onClose) {
  let buf = Buffer.alloc(0), parts = [];
  sock.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    for (;;) {
      if (buf.length < 2) return;
      const fin = buf[0] & 0x80, op = buf[0] & 0x0f, masked = buf[1] & 0x80;
      let len = buf[1] & 0x7f, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      const need = off + (masked ? 4 : 0) + len;
      if (buf.length < need) return;
      let payload = buf.subarray(off + (masked ? 4 : 0), need);
      if (masked) { const m = buf.subarray(off, off + 4); payload = Buffer.from(payload); for (let i = 0; i < payload.length; i++) payload[i] ^= m[i & 3]; }
      buf = buf.subarray(need);
      if (op === 0x8) { try { sock.end(Buffer.from([0x88, 0])); } catch (e) { /* gone */ } return; }
      if (op === 0x9) { const pong = Buffer.concat([Buffer.from([0x8a, payload.length]), payload]); sock.write(pong); continue; }
      if (op === 0xa) continue;
      if (op === 0x1 || op === 0x0) { parts.push(payload); if (fin) { const t = Buffer.concat(parts).toString('utf8'); parts = []; onText(t); } }
    }
  });
  sock.on('close', onClose); sock.on('error', () => {});
}

function startServer(i = 0) {
  if (i >= PORTS.length) { log('all local ports are taken (' + PORTS.join(', ') + '): close another copy of this connector'); return; }
  const srv = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain', 'Access-Control-Allow-Origin': '*' });
    res.end(`3D Animator connector ${VERSION} is running. Open ${APP_URL} in your browser to link it.\n`);
  });
  srv.on('upgrade', (req, sock) => {
    const origin = req.headers.origin;
    if (req.url !== '/link' || !originAllowed(origin)) { log('refused a link from', origin || 'an unknown page'); sock.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
    const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
    sock.setNoDelay(true);
    const prev = page; page = sock; pageInfo = null;
    if (prev && prev !== sock) { dropPending('the app was opened in another tab, so this request was stopped. Try again.'); try { wsSend(prev, JSON.stringify({ type: 'replaced' })); prev.end(); } catch (e) { /* gone */ } }
    wsAttach(sock, (text) => {
      let m; try { m = JSON.parse(text); } catch (e) { return; }
      if (m.type === 'hello') { pageInfo = m; log('linked to', m.app || 'the app', 'in', origin); wsSend(sock, JSON.stringify({ type: 'hello', client: clientName, version: VERSION })); return; }
      const p = pending.get(m.id); if (!p) return;
      pending.delete(m.id); clearTimeout(p.timer);
      if (m.ok) p.resolve(m.result); else p.reject(new Error(m.error || 'the app could not do it'));
    }, () => { if (page === sock) { page = null; pageInfo = null; dropPending('the app tab was closed or reloaded, so this request was stopped. Open the app again and retry.'); log('the app tab was closed or reloaded'); } });
  });
  srv.on('error', (e) => { if (e.code === 'EADDRINUSE') startServer(i + 1); else log('server problem:', e.message); });
  srv.listen(PORTS[i], '127.0.0.1', () => { port = PORTS[i]; log('waiting for the 3D Animator tab on 127.0.0.1:' + port); });
}

// ---------------------------------------------------------------------------
// Asking the app tab to do things
// ---------------------------------------------------------------------------
let opened = false;
function openApp() {
  if (opened || process.env.ANIMATOR_NO_OPEN === '1') return false;
  opened = true;
  const url = APP_URL + '?ai=1' + (port && port !== 47833 ? '&aiport=' + port : '');
  const cmd = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url]] : ['xdg-open', [url]];
  try { spawn(cmd[0], cmd[1], { detached: true, stdio: 'ignore' }).unref(); log('opened', url); return true; } catch (e) { return false; }
}
async function waitForPage(ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (page && pageInfo) return true; await new Promise((r) => setTimeout(r, 250)); }
  return !!(page && pageInfo);
}
const NOT_LINKED = () => `The 3D Animator is not open and linked yet.
Ask the person to open their normal 3D Animator page (${APP_URL}) in Chrome or Edge on this computer and press 🤖 AI helper → "🔗 Link Claude Code / Codex" once (the page remembers it after that). If the browser asks to "access devices on your local network", they should press Allow. Then try again.`;
async function ask(op, args = {}, timeoutMs = 120000) {
  if (!(page && pageInfo)) {
    openApp();
    if (!(await waitForPage(25000))) throw new Error(NOT_LINKED());
  }
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`The app took too long (${Math.round(timeoutMs / 1000)} s) to answer "${op}".`)); }, timeoutMs);
    pending.set(id, { resolve, reject, timer });
    try { wsSend(page, JSON.stringify({ id, op, args })); } catch (e) { pending.delete(id); clearTimeout(timer); reject(e); }
  });
}

// ---------------------------------------------------------------------------
// The tools the AI can use
// ---------------------------------------------------------------------------
const text = (t) => ({ type: 'text', text: typeof t === 'string' ? t : JSON.stringify(t, null, 1) });
const image = (dataUrl) => { const m = /^data:([^;]+);base64,(.*)$/.exec(dataUrl || ''); return m ? { type: 'image', mimeType: m[1], data: m[2] } : text('(no picture)'); };
const obj = (props, required = []) => ({ type: 'object', properties: props, required, additionalProperties: false });

// ---------------------------------------------------------------------------
// The handbook ("skill") that teaches the AI how to use the app
// Newest copy from the website first, then a copy saved on this computer, then a short version
// ---------------------------------------------------------------------------
const GUIDE_URL = APP_URL + 'skill/3d-animator/SKILL.md';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const GUIDE_FILES = [path.join(HERE, 'SKILL.md'), path.join(os.homedir(), '.3d-animator', 'SKILL.md'),
  path.join(os.homedir(), '.claude', 'skills', '3d-animator', 'SKILL.md'), path.join(os.homedir(), '.codex', 'skills', '3d-animator', 'SKILL.md')];
let guideText = null;
async function guide() {
  if (guideText) return guideText;
  try {
    const r = await fetch(GUIDE_URL, { signal: AbortSignal.timeout(8000) });
    if (r.ok) { const t = await r.text(); if (t.includes('name: 3d-animator')) return (guideText = t); }
  } catch (e) { log('could not fetch the handbook:', e.message); }
  for (const f of GUIDE_FILES) { try { return (guideText = fs.readFileSync(f, 'utf8')); } catch (e) { /* try the next */ } }
  return `3D Animator handbook (short version; the full one is at ${GUIDE_URL}).
Work like this: animator_status first, animator_help once, animator_scene for exact names and joints, then animator_run
with a list of commands (start with {"do":"length","seconds":N}). 30 frames = 1 second. Check with animator_screenshot
(view "camera") at several frames, fix what looks wrong, play it with animator_timeline, and explain in plain words.
Never clear the person's scene, open another project or save over one unless they asked. Never ask for passwords.`;
}

const TOOLS = [
  {
    name: 'animator_guide',
    description: 'The 3D Animator handbook: how the app works, the right order to use these tools, the command language with joint names and angles, how to make animation look good, saving, importing, and fixing problems. Read it once at the start, before anything else.',
    inputSchema: obj({}),
    run: async () => [text(await guide())],
  },
  {
    name: 'animator_status',
    description: 'Check that the 3D Animator tab is open and linked. Says who is signed in, which project is open, what is in the scene, the frame and the length. Call this first.',
    inputSchema: obj({}),
    run: async () => [text(await ask('status'))],
  },
  {
    name: 'animator_help',
    description: 'The full list of scene commands that animator_run understands (add characters, pose joints, ready-made moves, walking paths, faces, camera, sound effects, words, sky, worlds, lights, textures). Read it before writing commands.',
    inputSchema: obj({}),
    run: async () => [text(await ask('help'))],
  },
  {
    name: 'animator_scene',
    description: 'Describe the scene that is open now: every thing with its name, kind, place, turn and joints, plus sounds, beats, words on the video, camera, length and frames per second.',
    inputSchema: obj({}),
    run: async () => [text(await ask('describe'))],
  },
  {
    name: 'animator_run',
    description: 'Run a list of scene commands in the open app (see animator_help). The person sees every change live. Example: [{"do":"add","what":"minecraft","name":"Steve","at":[0,0]},{"do":"move","who":"Steve","move":"walk","frame":0,"times":2}]. Returns what happened for each command. Set screenshot to true to also get a picture of the result. The person can undo it with Ctrl+Z.',
    inputSchema: obj({
      commands: { type: 'array', items: { type: 'object' }, description: 'The commands, in order. Each one is an object with "do".' },
      screenshot: { type: 'boolean', description: 'Also return a picture of the camera view afterwards.' },
    }, ['commands']),
    run: async (a) => {
      const r = await ask('run', { commands: a.commands }, 300000);
      const out = [text(r)];
      if (a.screenshot) out.push(image((await ask('screenshot', { view: 'camera' })).image));
      return out;
    },
  },
  {
    name: 'animator_screenshot',
    description: 'A picture of what the app shows. view "camera" = what the video camera sees (what will be exported), "editor" = the working view the person sees, with handles. frame = which moment to show (default: the current frame).',
    inputSchema: obj({
      view: { type: 'string', enum: ['camera', 'editor'] },
      frame: { type: 'integer', minimum: 0 },
      width: { type: 'integer', minimum: 160, maximum: 1920, description: 'Picture width in pixels (default 960).' },
    }),
    run: async (a) => { const r = await ask('screenshot', a); return [image(r.image), text(r.note || '')]; },
  },
  {
    name: 'animator_timeline',
    description: 'Go to a frame, or play / stop the animation so the person can watch it.',
    inputSchema: obj({ frame: { type: 'integer', minimum: 0 }, play: { type: 'boolean' }, stop: { type: 'boolean' } }),
    run: async (a) => [text(await ask('timeline', a))],
  },
  {
    name: 'animator_projects',
    description: 'List the projects saved online in the account that is signed in to the app (name, id, when saved).',
    inputSchema: obj({}),
    run: async () => [text(await ask('projects'))],
  },
  {
    name: 'animator_open_project',
    description: 'Open one of the online projects (by id, or by its name). What was open before is replaced, so save it first if needed (animator_save_project). The person can get the old scene back with the "Undo AI changes" button.',
    inputSchema: obj({ id: { type: 'string' }, name: { type: 'string' } }),
    run: async (a) => [text(await ask('open', a, 180000))],
  },
  {
    name: 'animator_save_project',
    description: 'Save what is open now to the online account (the person must be signed in in the app). Without as_new it saves over the online project that is open (or makes a new one). After the first save, every change saves online by itself, so the person can open the project from their Start screen, on any computer, and watch it change live. Save early when they want to watch.',
    inputSchema: obj({ name: { type: 'string', description: 'The project name.' }, as_new: { type: 'boolean', description: 'Save as a new project instead of over the open one.' } }),
    run: async (a) => [text(await ask('save', a, 180000))],
  },
  {
    name: 'animator_import',
    description: 'Bring a file from this computer into the scene: a 3D model (glb gltf fbx obj stl ply dae 3mf 3ds, or a zip with its textures), a Minecraft skin (png), a picture, or a sound (mp3 wav ogg). People and animals are rigged automatically unless kind is "object".',
    inputSchema: obj({
      path: { type: 'string', description: 'Full path of the file on this computer.' },
      kind: { type: 'string', enum: ['auto', 'object', 'rig'], description: 'auto = rig people and animals by itself (default), object = does not bend, rig = rig and let the person check the bones.' },
      appear: { type: 'integer', description: 'Frame it comes into the video: hidden before this frame, then it appears where it was placed (its first keyframe). Leave out or 0 = there from the start.' },
    }, ['path']),
    run: async (a) => {
      const p = path.resolve(a.path.replace(/^~(?=$|[\\/])/, os.homedir()));
      const st = fs.statSync(p); if (st.size > 80 * 1024 * 1024) throw new Error('That file is bigger than 80 MB.');
      const data = fs.readFileSync(p).toString('base64');
      return [text(await ask('import', { name: path.basename(p), data, kind: a.kind || 'auto', appear: a.appear || 0 }, 300000))];
    },
  },
  {
    name: 'animator_pieces',
    description: 'The separate pieces inside an imported model (a house: door, windows, roof, chairs…). A model comes in as one group. With only "thing": lists its pieces. take_out: piece names to take out of the group; each becomes a thing of its own (same place, same moves) that you can place, size, turn and animate like any thing. put_back: true with a taken-out piece as "thing" puts it back in its model.',
    inputSchema: obj({
      thing: { type: 'string', description: 'The model (or, with put_back, the piece that was taken out).' },
      take_out: { type: 'array', items: { type: 'string' }, description: 'Names of pieces to take out, e.g. ["Door"].' },
      put_back: { type: 'boolean' },
    }, ['thing']),
    run: async (a) => [text(await ask('pieces', a, 180000))],
  },
  {
    name: 'animator_sculpt',
    description: `Sculpt and paint, like the person does in the Sculpt workspace. Actions:
- edit {model}: open a model from the scene (by name) to change its shape and paint it; "done" puts it back (with its colours, textures and rig), "cancel" leaves it as it was.
- open: the sculpt workspace for making a new model from clay ("done" then puts it in the scene).
- describe: the pieces (name, center, size), the brush and the paint colour. Points are in sculpt space: y up, front faces +z.
- stroke {piece, points:[[x,y,z],…], brush, size, strength, invert, color, mirror}: drag a brush along points near the surface. Shape brushes: draw clay smooth flatten scrape inflate pinch crease. Paint brushes: pbrush (brush) ink spray soften erase. size ≈ radius in sculpt units (the model is about 2 tall).
- fill {piece, color}: paint a whole piece one colour. add_shape {shape: sphere box cylinder capsule torus plane, at:[x,y,z], color, name, size}. transform {piece, position, rotation (degrees), scale}. copy {piece, mirror}. remove {piece}. more_detail {piece} (sharper paint and shapes). smooth_all {piece, times}. pick {piece}. undo. start_over (new sculpts only).
- screenshot {width, turn, tilt}: a picture of the sculpt (turn = degrees around it). Look at it after a few strokes.`,
    inputSchema: obj({
      action: { type: 'string', enum: ['describe', 'open', 'edit', 'pick', 'add_shape', 'stroke', 'fill', 'transform', 'copy', 'remove', 'more_detail', 'smooth_all', 'undo', 'start_over', 'screenshot', 'done', 'cancel'] },
      model: { type: 'string', description: 'With edit: the model in the scene to open.' },
      piece: { description: 'Piece name or number (default: the picked piece).' },
      points: { type: 'array', items: { type: 'array', items: { type: 'number' } } },
      brush: { type: 'string' }, size: { type: 'number' }, strength: { type: 'number' }, invert: { type: 'boolean' }, mirror: { type: 'boolean' },
      color: { type: 'string', description: 'A colour like #e53935.' },
      shape: { type: 'string' }, at: { type: 'array', items: { type: 'number' } }, name: { type: 'string' },
      position: { type: 'array', items: { type: 'number' } }, rotation: { type: 'array', items: { type: 'number' } }, scale: {},
      times: { type: 'integer' }, width: { type: 'integer' }, turn: { type: 'number' }, tilt: { type: 'number' },
    }, ['action']),
    run: async (a) => {
      const r = await ask('sculpt', a, 180000);
      if (r && typeof r === 'object' && r.image) return [image(r.image), text(r.note || '')];
      return [text(r)];
    },
  },
  {
    name: 'animator_new_project',
    description: 'Start a new, empty animation (what is open now is replaced; the person can get it back with "Undo AI changes", but save it first with animator_save_project if it matters). style: general (realistic), minecraft or roblox. starter: true = two characters standing in the middle, like the start screen; false = nothing in the scene.',
    inputSchema: obj({
      style: { type: 'string', enum: ['general', 'minecraft', 'roblox'] },
      starter: { type: 'boolean', description: 'Put two characters in it (default true).' },
      name: { type: 'string', description: 'A name for the project, used when it is saved online.' },
    }),
    run: async (a) => [text(await ask('newProject', a, 180000))],
  },
  {
    name: 'animator_export_video',
    description: 'Make the finished video (MP4, with sound and words) from the open animation and save it as a file on this computer. Returns where it was saved. shape: wide (YouTube 16:9), tall (Shorts/TikTok 9:16) or square. quality: 360, 480, 720 (default), 1080, 1440 or 2160. It takes a little while; the app shows the progress.',
    inputSchema: obj({
      shape: { type: 'string', enum: ['wide', 'tall', 'square'] },
      quality: { type: 'integer', enum: [180, 360, 480, 720, 1080, 1440, 2160] },
      name: { type: 'string', description: 'File name without the ending (default: the project name and the time).' },
      folder: { type: 'string', description: 'Folder to save it in (default: Videos/3D Animator in the home folder).' },
    }),
    run: async (a) => {
      const r = await ask('exportVideo', { shape: a.shape, quality: a.quality }, 1800000);
      const home = os.homedir();
      const dir = a.folder ? path.resolve(a.folder.replace(/^~(?=$|[\\/])/, home))
        : path.join(fs.existsSync(path.join(home, 'Videos')) ? path.join(home, 'Videos') : home, '3D Animator');
      fs.mkdirSync(dir, { recursive: true });
      const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ').replace(':', '-');
      const base = (a.name || ('animation ' + stamp)).replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80);
      const file = path.join(dir, base + '.' + (/^(mp4|webm)$/.test(r.ext) ? r.ext : 'mp4'));
      const fd = fs.openSync(file, 'w');
      try { for (let i = 0, n = Math.min(Math.floor(+r.parts) || 0, 5000); i < n; i++) fs.writeSync(fd, Buffer.from((await ask('videoPart', { i }, 120000)).data, 'base64')); }
      finally { fs.closeSync(fd); }
      return [text({ saved: file, size_mb: +(r.size / 1e6).toFixed(1), width: r.width, height: r.height, seconds: r.seconds, with_sound: r.withSound })];
    },
  },
  {
    name: 'animator_undo_ai',
    description: 'Put the scene back the way it was before the AI started changing it in this session.',
    inputSchema: obj({}),
    run: async () => [text(await ask('undoAi'))],
  },
  {
    name: 'animator_js',
    description: 'Advanced: run JavaScript inside the app page for anything the commands cannot do. The code is the body of an async function; "blocky" is the app\'s scripting object (blocky.objects, blocky.nodes, blocky.keys, blocky.state, blocky.setFrame, blocky.saveKey, blocky.serialize, blocky.load, blocky.describe, blocky.run …). Return a value to get it back (it must be JSON-friendly).',
    inputSchema: obj({ code: { type: 'string' } }, ['code']),
    run: async (a) => [text(await ask('js', { code: a.code }, 300000))],
  },
];

const INSTRUCTIONS = `This connects you to 3D Animator, a 3D animation app open in the person's web browser (${APP_URL}).
Everything you do shows live in their tab. Before anything else, read the handbook with animator_guide (once per conversation).
Then: animator_status, animator_help once, and build with animator_run.
Check your work with animator_screenshot (look at it!) and fix what looks wrong. Save with animator_save_project when the person wants it kept online,
and make the video file with animator_export_video when they want the finished video.
The person may not be technical: explain what you did in plain words.`;

// ---------------------------------------------------------------------------
// MCP over standard input/output (one JSON message per line)
// ---------------------------------------------------------------------------
function reply(id, result) { process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n'); }
function fail(id, code, message) { process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n'); }
function friendly(name = '') {
  const n = name.toLowerCase();
  if (n.includes('claude-code') || n === 'claude code') return 'Claude Code';
  if (n.includes('claude')) return 'Claude';
  if (n.includes('codex')) return 'Codex';
  if (n.includes('cursor')) return 'Cursor';
  if (n.includes('gemini')) return 'Gemini';
  return name || 'AI';
}
async function handle(msg) {
  const { id, method, params = {} } = msg;
  if (method === 'initialize') {
    clientName = friendly(params.clientInfo && params.clientInfo.name);
    if (page) { try { wsSend(page, JSON.stringify({ type: 'hello', client: clientName, version: VERSION })); } catch (e) { /* gone */ } }
    return reply(id, { protocolVersion: params.protocolVersion || '2025-06-18', capabilities: { tools: {}, resources: {}, prompts: {} }, serverInfo: { name: '3d-animator', version: VERSION }, instructions: INSTRUCTIONS });
  }
  if (method === 'ping') return reply(id, {});
  if (method === 'tools/list') return reply(id, { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
  if (method === 'tools/call') {
    const t = TOOLS.find((x) => x.name === params.name);
    if (!t) return fail(id, -32602, 'Unknown tool ' + params.name);
    try { return reply(id, { content: await t.run(params.arguments || {}) }); } catch (e) { return reply(id, { content: [text(e.message)], isError: true }); }
  }
  if (method === 'resources/list') return reply(id, { resources: [{ uri: 'animator://guide', name: '3D Animator handbook', mimeType: 'text/markdown', description: 'How to use 3D Animator through these tools.' }] });
  if (method === 'resources/read') {
    if (params.uri !== 'animator://guide') return fail(id, -32602, 'Unknown resource ' + params.uri);
    return reply(id, { contents: [{ uri: 'animator://guide', mimeType: 'text/markdown', text: await guide() }] });
  }
  if (method === 'prompts/list') return reply(id, { prompts: [{ name: 'animate', description: 'Make an animation in 3D Animator', arguments: [{ name: 'idea', description: 'What the animation should show', required: true }] }] });
  if (method === 'prompts/get') {
    const idea = (params.arguments && params.arguments.idea) || '';
    return reply(id, { messages: [{ role: 'user', content: { type: 'text', text: `Read the 3D Animator handbook (animator_guide), then make this animation in the open 3D Animator tab, check it with screenshots, play it and tell me in plain words what you made:\n\n${idea}` } }] });
  }
  if (id !== undefined && id !== null) fail(id, -32601, 'Not supported: ' + method);
}

let inBuf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => {
  inBuf += d; let i;
  while ((i = inBuf.indexOf('\n')) >= 0) {
    const line = inBuf.slice(0, i).trim(); inBuf = inBuf.slice(i + 1);
    if (!line) continue;
    let msg; try { msg = JSON.parse(line); } catch (e) { fail(null, -32700, 'Bad JSON'); continue; }
    if (Array.isArray(msg)) msg.forEach((m) => handle(m)); else handle(msg);
  }
});
process.stdin.on('end', () => process.exit(0));
startServer();
