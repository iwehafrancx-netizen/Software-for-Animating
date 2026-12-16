// Sounds under the timeline: music, voice recordings and sound effects.
// Each sound is a "clip" that starts at a moment of the animation.
// They play with the animation and are mixed into the exported video.
// Music clips are scanned for the beat (so moves can follow the music).

let nextClip = 1;
// how long a clip plays (it can be cut shorter at either end, like in CapCut)
export const clipLen = (c) => Math.max(0.05, c.len != null ? c.len : c.buffer.duration - (c.trim || 0));
// the loud and quiet parts of a sound, for drawing its wave on the timeline
export function peaks(c, n) {
  const d = c.buffer.getChannelData(0), sr = c.buffer.sampleRate, a0 = Math.floor((c.trim || 0) * sr), span = clipLen(c) * sr, out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = a0 + Math.floor(span * i / n), b = Math.min(d.length, a0 + Math.floor(span * (i + 1) / n)); let m = 0;
    for (let j = a; j < b; j += 8) { const v = Math.abs(d[j]); if (v > m) m = v; }
    out[i] = m;
  }
  return out;
}

export class AudioMix {
  constructor() { this.ctx = null; this.clips = []; this.playing = []; }

  audio() { if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)(); return this.ctx; }
  get loaded() { return this.clips.length > 0; }
  get end() { return this.clips.reduce((m, c) => Math.max(m, c.start + clipLen(c)), 0); }
  byId(id) { return this.clips.find((c) => c.id === id); }

  // kind: 'music' | 'voice' | 'sfx'
  async add(dataURL, { name = 'Sound', start = 0, kind = null, volume = 1, id = null, trim = 0, len = null, fadeIn = 0, fadeOut = 0 } = {}) {
    const bin = atob(dataURL.split(',')[1]); const buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    const buffer = await this.audio().decodeAudioData(buf.buffer);
    if (!kind) kind = buffer.duration > 20 || /music|song|beat|bgm|track|remix|mix|loop|instrumental|ncs/i.test(name) ? 'music' : 'voice';
    const clip = { id: id || 'c' + Date.now().toString(36) + (nextClip++), name, data: dataURL, start, kind, volume, buffer, bpm: 0, beats: [], trim, len, fadeIn, fadeOut };
    if (kind === 'music') findBeats(clip);
    this.clips.push(clip);
    return clip;
  }
  remove(id) { this.stop(); this.clips = this.clips.filter((c) => c.id !== id); }
  clear() { this.stop(); this.clips = []; }
  setKind(clip, kind) { clip.kind = kind; if (kind === 'music' && !clip.bpm) findBeats(clip); }
  toJSON() { return this.clips.map(({ id, name, data, start, kind, volume, trim, len, fadeIn, fadeOut }) => ({ id, name, data, start, kind, volume, trim, len, fadeIn, fadeOut })); }
  // ✂️ cut a clip in two at a moment of the animation (seconds); returns the new right-hand piece
  split(clip, atSec) {
    const cut = atSec - clip.start, L = clipLen(clip);
    if (cut <= 0.05 || cut >= L - 0.05) return null;
    const right = { ...clip, id: 'c' + Date.now().toString(36) + (nextClip++), start: atSec, trim: (clip.trim || 0) + cut, len: L - cut, fadeIn: 0 };
    clip.len = cut; clip.fadeOut = 0;
    this.clips.splice(this.clips.indexOf(clip) + 1, 0, right);
    return right;
  }
  copy(clip) {
    const c = { ...clip, id: 'c' + Date.now().toString(36) + (nextClip++), start: clip.start + clipLen(clip) };
    this.clips.push(c); return c;
  }
  // a gain that follows the clip's volume, fade in and fade out; `at` = when (context time) the clip's first sound plays, from = seconds into the clip
  gainFor(ctx, c, at, from) {
    const g = ctx.createGain(), L = clipLen(c), v = c.volume, fi = Math.min(c.fadeIn || 0, L / 2), fo = Math.min(c.fadeOut || 0, L / 2);
    const level = (t) => v * Math.min(1, fi > 0 ? t / fi : 1, fo > 0 ? (L - t) / fo : 1);
    g.gain.setValueAtTime(Math.max(0, level(from)), at);
    if (fi > 0 && from < fi) g.gain.linearRampToValueAtTime(v * Math.min(1, fo > 0 ? (L - fi) / fo : 1), at + (fi - from));
    if (fo > 0) { const s = Math.max(from, L - fo); g.gain.setValueAtTime(Math.max(0, level(s)), at + (s - from)); g.gain.linearRampToValueAtTime(0, at + (L - from)); }
    return g;
  }

  // play everything from a moment of the animation (seconds)
  play(timeSec, dest = null) {
    this.stop();
    const ctx = this.audio(); ctx.resume();
    for (const c of this.clips) {
      const offset = timeSec - c.start, L = clipLen(c);
      if (offset >= L) continue;
      const src = ctx.createBufferSource(); src.buffer = c.buffer;
      const from = Math.max(0, offset), at = ctx.currentTime + Math.max(0, -offset);
      const g = this.gainFor(ctx, c, at, from);
      src.connect(g); g.connect(ctx.destination); if (dest) g.connect(dest);
      src.start(at, (c.trim || 0) + from, L - from);
      this.playing.push(src);
    }
  }
  stop() { for (const s of this.playing) { try { s.stop(); } catch (e) { /* already stopped */ } } this.playing = []; }

  // a short "preview" of one clip
  preview(clip) {
    this.stop();
    const ctx = this.audio(); ctx.resume();
    const src = ctx.createBufferSource(); src.buffer = clip.buffer;
    const g = ctx.createGain(); g.gain.value = clip.volume; src.connect(g); g.connect(ctx.destination);
    src.start(0, clip.trim || 0, Math.min(3, clipLen(clip))); this.playing.push(src);
  }

  // how loud the voices are between two moments (0 = silent). Used for lip-sync.
  loudness(t0, t1) {
    const voices = this.clips.filter((c) => c.kind === 'voice');
    const list = voices.length ? voices : this.clips.filter((c) => c.kind !== 'sfx');
    let best = 0;
    for (const c of list) {
      const d = c.buffer.getChannelData(0), sr = c.buffer.sampleRate;
      const tr = c.trim || 0, L = clipLen(c);
      const a = Math.max(0, Math.floor((Math.max(t0 - c.start, 0) + tr) * sr)), b = Math.min(d.length, Math.floor((Math.min(t1 - c.start, L) + tr) * sr));
      if (b <= a) continue;
      let sum = 0; for (let i = a; i < b; i++) sum += d[i] * d[i];
      best = Math.max(best, Math.sqrt(sum / (b - a)) * c.volume);
    }
    return best;
  }

  // all beats (seconds on the animation's clock) of all music clips
  beats() {
    const out = [];
    for (const c of this.clips) if (c.kind === 'music') { const tr = c.trim || 0, L = clipLen(c); for (const b of c.beats) if (b >= tr && b <= tr + L) out.push(c.start + b - tr); }
    return out.sort((a, b) => a - b);
  }
  bpm() { const m = this.clips.find((c) => c.kind === 'music' && c.bpm); return m ? m.bpm : 0; }

  // mix everything into one sound for the video. fadeOut = seconds of fade at the end
  async mix(seconds, { sampleRate = 48000, fadeOut = 0 } = {}) {
    if (!this.clips.length) return null;
    const len = Math.max(1, Math.ceil(seconds * sampleRate));
    const off = new OfflineAudioContext(2, len, sampleRate);
    const master = off.createGain(); master.connect(off.destination);
    if (fadeOut > 0 && seconds > fadeOut) {
      master.gain.setValueAtTime(1, seconds - fadeOut);
      master.gain.linearRampToValueAtTime(0, seconds);
    }
    for (const c of this.clips) {
      if (c.start >= seconds) continue;
      const L = clipLen(c), from = Math.max(0, -c.start); if (from >= L) continue;
      const src = off.createBufferSource(); src.buffer = c.buffer;
      const at = Math.max(0, c.start), g = this.gainFor(off, c, at, from);
      src.connect(g); g.connect(master);
      src.start(at, (c.trim || 0) + from, L - from);
    }
    return off.startRendering();
  }
}

// ---------------------------------------------------------------------------
// Beat finder: looks for regular "hits" in the music and guesses the tempo.
// Good enough for most pop / EDM / game music with a clear beat.
// ---------------------------------------------------------------------------
function findBeats(clip) {
  const buf = clip.buffer, sr = buf.sampleRate, hop = 512;
  const ch = [buf.getChannelData(0)]; if (buf.numberOfChannels > 1) ch.push(buf.getChannelData(1));
  const n = Math.floor(buf.length / hop);
  if (n < 50) return;
  // 1) how much louder each slice is than the one before (onsets)
  const energy = new Float32Array(n);
  let lp = 0; const a = 0.15; // simple low-pass so kick drums count more
  for (let i = 0; i < n; i++) {
    let e = 0;
    for (let j = i * hop; j < (i + 1) * hop; j++) {
      const s = ch.length > 1 ? (ch[0][j] + ch[1][j]) / 2 : ch[0][j];
      lp += a * (s - lp); e += lp * lp + 0.25 * s * s;
    }
    energy[i] = Math.log1p(e * 100);
  }
  const onset = new Float32Array(n);
  for (let i = 1; i < n; i++) onset[i] = Math.max(0, energy[i] - energy[i - 1]);
  // remove the slow average
  const w = 16; let avg = 0;
  const flux = new Float32Array(n);
  for (let i = 0; i < n; i++) { avg += onset[i] - (i >= w ? onset[i - w] : 0); flux[i] = Math.max(0, onset[i] - avg / Math.min(i + 1, w)); }
  // 2) tempo: which beat spacing repeats the most (70 – 180 beats per minute)
  const fps = sr / hop;
  const minLag = Math.floor(fps * 60 / 180), maxLag = Math.ceil(fps * 60 / 70);
  const limit = Math.min(n, Math.floor(fps * 90)); // the first 90 seconds is plenty
  let bestLag = 0, best = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let s = 0; for (let i = lag; i < limit; i++) s += flux[i] * flux[i - lag];
    // gently prefer tempos near 120
    const bpm = 60 * fps / lag; s *= Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 1.0, 2));
    if (s > best) { best = s; bestLag = lag; }
  }
  if (!bestLag || best <= 0) return;
  // fine-tune the spacing (sub-slice accuracy) and find where the beats sit
  let period = bestLag, bestScore = -1, bestPhase = 0;
  for (let p = bestLag - 0.5; p <= bestLag + 0.5; p += 0.05) {
    for (let ph = 0; ph < p; ph += 1) {
      let s = 0; for (let t = ph; t < limit; t += p) s += flux[Math.round(t)] || 0;
      if (s > bestScore) { bestScore = s; bestPhase = ph; period = p; }
    }
  }
  clip.bpm = Math.round(60 * fps / period);
  clip.beats = [];
  for (let t = bestPhase; t < n; t += period) clip.beats.push(t / fps);
}

// a new copy of a recorded / uploaded blob as text (dataURL) so it can be saved in the project
export function blobToDataURL(blob) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
}
