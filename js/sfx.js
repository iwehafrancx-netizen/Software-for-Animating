// Built-in sound effects, made with math (no downloads, no copyright worries).
// Each one becomes a small .wav so it can be saved inside the project.

const SR = 44100;
const TAU = Math.PI * 2;

function make(seconds, fn) {
  const n = Math.floor(seconds * SR), d = new Float32Array(n);
  const st = { phase: 0, lp: 0, lp2: 0, brown: 0 };
  for (let i = 0; i < n; i++) d[i] = fn(i / SR, i / n, st);
  return d;
}
const env = (t, attack, decay) => (t < attack ? t / attack : Math.exp(-(t - attack) / decay));
const noise = () => Math.random() * 2 - 1;
function tone(st, freq, type = 'sine') {
  st.phase += freq / SR; const p = st.phase % 1;
  if (type === 'square') return p < 0.5 ? 1 : -1;
  if (type === 'saw') return p * 2 - 1;
  if (type === 'tri') return 1 - 4 * Math.abs(p - 0.5);
  return Math.sin(TAU * p);
}

export const SFX = [
  { id: 'pop', emoji: '🫧', label: 'Pop', make: () => make(0.12, (t, u, s) => tone(s, 900 - 6000 * t) * env(t, 0.002, 0.03) * 0.8) },
  { id: 'boing', emoji: '🦘', label: 'Boing', make: () => make(0.45, (t, u, s) => tone(s, 180 + 500 * u + 40 * Math.sin(TAU * 18 * t)) * env(t, 0.005, 0.18) * 0.7) },
  { id: 'whoosh', emoji: '💨', label: 'Whoosh', make: () => make(0.5, (t, u, s) => { const k = 0.02 + 0.25 * Math.sin(Math.PI * u); s.lp += k * (noise() - s.lp); return s.lp * Math.sin(Math.PI * u) * 2.2; }) },
  { id: 'punch', emoji: '👊', label: 'Punch', make: () => make(0.25, (t, u, s) => (tone(s, 120 - 200 * t) * 0.9 + noise() * Math.exp(-t / 0.02) * 0.6) * env(t, 0.001, 0.06)) },
  { id: 'ouch', emoji: '😖', label: 'Ouch', make: () => make(0.3, (t, u, s) => { const f = 330 - 220 * u; s.lp += 0.2 * (tone(s, f, 'saw') - s.lp); return s.lp * env(t, 0.01, 0.12) * 1.2; }) },
  { id: 'coin', emoji: '🪙', label: 'Coin', make: () => make(0.4, (t, u, s) => tone(s, t < 0.07 ? 988 : 1319, 'square') * env(t, 0.001, 0.15) * 0.25) },
  { id: 'levelup', emoji: '⭐', label: 'Level up', make: () => make(0.7, (t, u, s) => { const notes = [523, 659, 784, 1047]; const k = Math.min(3, Math.floor(t / 0.1)); return tone(s, notes[k], 'square') * env(t - k * 0.1, 0.002, k === 3 ? 0.25 : 0.08) * 0.22; }) },
  { id: 'ding', emoji: '🔔', label: 'Ding', make: () => make(1.2, (t, u, s) => (Math.sin(TAU * 1568 * t) + 0.4 * Math.sin(TAU * 3136 * t) + 0.2 * Math.sin(TAU * 4704 * t)) * env(t, 0.002, 0.35) * 0.35) },
  { id: 'boom', emoji: '💥', label: 'Boom', make: () => make(1.6, (t, u, s) => { s.brown = (s.brown + 0.03 * noise()) * 0.995; return (s.brown * 6 + Math.sin(TAU * (55 - 25 * u) * t) * 0.8) * env(t, 0.004, 0.4); }) },
  { id: 'break', emoji: '⛏️', label: 'Block break', make: () => make(0.3, (t, u, s) => { s.lp += 0.35 * (noise() - s.lp); return (s.lp * 1.5 + tone(s, 160, 'square') * 0.15) * env(t, 0.001, 0.07) * (1 + 0.6 * Math.sin(TAU * 40 * t)); }) },
  { id: 'steps', emoji: '👣', label: 'Footsteps', make: () => make(1.7, (t) => { const k = t % 0.42; s0.lp += 0.25 * (noise() - s0.lp); return (s0.lp * 1.6 + Math.sin(TAU * 90 * k) * 0.5) * Math.exp(-k / 0.03); }) },
  { id: 'click', emoji: '🖱️', label: 'Click', make: () => make(0.05, (t) => noise() * Math.exp(-t / 0.004) * 0.7) },
  { id: 'drum', emoji: '🥁', label: 'Drum', make: () => make(0.5, (t, u, s) => (tone(s, 60 + 120 * Math.exp(-t / 0.03)) + noise() * Math.exp(-t / 0.01) * 0.3) * env(t, 0.001, 0.15) * 0.9) },
  { id: 'fail', emoji: '📉', label: 'Fail', make: () => make(1.3, (t, u, s) => { const notes = [392, 370, 349, 330]; const k = Math.min(3, Math.floor(t / 0.28)); const f = notes[k] * (k === 3 ? 1 + 0.02 * Math.sin(TAU * 6 * t) : 1); s.lp += 0.15 * (tone(s, f, 'saw') - s.lp); return s.lp * env(t - k * 0.28, 0.01, k === 3 ? 0.4 : 0.2) * 0.6; }) },
];
const s0 = { lp: 0 };

// turn sound numbers into a .wav file (as text, so it fits in the project file)
export function wavDataURL(samples) {
  const n = samples.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, SR, true); v.setUint32(28, SR * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, n * 2, true);
  let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(samples[i]));
  const k = peak > 0.95 ? 0.95 / peak : 1;
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i] * k)) * 32767, true);
  const bytes = new Uint8Array(buf); let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return 'data:audio/wav;base64,' + btoa(bin);
}
export function sfxDataURL(id) { const s = SFX.find((x) => x.id === id); return s ? wavDataURL(s.make()) : null; }
