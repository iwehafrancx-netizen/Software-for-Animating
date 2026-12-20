// Link to an AI on this computer (Claude Code, Codex…) through the 3D Animator connector
// (connector/3d-animator-mcp.mjs, see connect.md). The connector listens on 127.0.0.1; this tab
// connects to it only after the person switched the link on (🤖 AI helper → Link, or ?ai=1 in the address),
// then does what the AI asks, here in the open tab, so every change is seen live.

const KEY = 'animator-ai-link';
const DEFAULT_PORT = 47833;

export function startAiLink(api) {
  const q = new URLSearchParams(location.search);
  const ports = q.get('aiport') ? [+q.get('aiport')] : [DEFAULT_PORT, DEFAULT_PORT + 1, DEFAULT_PORT + 2];
  let on = false; try { on = localStorage.getItem(KEY) === '1'; } catch (e) { /* private mode */ }
  if (q.get('ai') === '1') {
    on = true; try { localStorage.setItem(KEY, '1'); } catch (e) { /* ignore */ }
    q.delete('ai'); q.delete('aiport'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
  }
  const socks = new Map();   // port → WebSocket that is linked
  const names = new Map();   // port → 'Claude Code', 'Codex'…
  let timer = null, tries = 0, replaced = false;

  function status() {
    const who = [...names.values()];
    api.onStatus({ on, linked: who.length > 0, who, replaced });
  }
  const connecting = new Set();
  function tryPort(port) {
    if (socks.has(port) || connecting.has(port)) return; // never open a second line to the same place
    let ws; try { ws = new WebSocket(`ws://127.0.0.1:${port}/link`); } catch (e) { return; }
    connecting.add(port);
    let opened = false;
    ws.onopen = () => { connecting.delete(port); opened = true; socks.set(port, ws); tries = 0; ws.send(JSON.stringify({ type: 'hello', app: '3D Animator', version: 1, page: location.href })); };
    ws.onmessage = async (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.type === 'hello') { const first = !names.has(port); names.set(port, m.client || 'AI'); status(); if (first) api.notify(`🤖 ${m.client || 'AI'} is linked. You will see its changes here.`); return; }
      if (m.type === 'replaced') { replaced = true; stop(); status(); return; }
      if (!m.id) return;
      const who = names.get(port) || 'AI';
      try {
        const f = api.ops[m.op]; if (!f) throw new Error('unknown request ' + m.op);
        const result = await f(m.args || {}, who);
        ws.send(JSON.stringify({ id: m.id, ok: true, result: result === undefined ? null : result }));
      } catch (e) {
        ws.send(JSON.stringify({ id: m.id, ok: false, error: String(e && e.message || e) }));
      }
    };
    ws.onclose = () => { connecting.delete(port); socks.delete(port); if (names.delete(port)) { status(); if (on) api.notify('🤖 The AI link was closed.'); } };
    ws.onerror = () => { if (!opened) ws.close(); };
  }
  function loop() {
    clearTimeout(timer); if (!on) return;
    for (const p of ports) tryPort(p);
    tries++;
    timer = setTimeout(loop, tries < 10 ? 3000 : 10000); // look for the connector every few seconds
  }
  function start() { on = true; replaced = false; tries = 0; try { localStorage.setItem(KEY, '1'); } catch (e) { /* ignore */ } status(); loop(); }
  function stop() { clearTimeout(timer); for (const ws of socks.values()) ws.close(); socks.clear(); names.clear(); }
  function off() { on = false; try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } stop(); status(); }
  status(); if (on) loop();
  return { start, off, isOn: () => on, linked: () => names.size > 0 };
}
