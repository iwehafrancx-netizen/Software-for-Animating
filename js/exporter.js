// Turns the animation into a real .mp4 file, frame by frame.
// Uses the browser's built-in video encoder (WebCodecs) — smooth even at 4K,
// because it never has to keep up with real time. Older browsers use a
// slower "record the screen" way instead (MediaRecorder).

export const QUALITIES = [
  { p: 180, label: '180p (tiny file)' }, { p: 360, label: '360p' }, { p: 480, label: '480p' },
  { p: 720, label: '720p HD' }, { p: 1080, label: '1080p Full HD' }, { p: 1440, label: '1440p 2K' }, { p: 2160, label: '2160p 4K' },
];
export const SHAPES = [
  { id: 'wide', emoji: '🖥️', label: 'YouTube', aspect: 16 / 9 },
  { id: 'tall', emoji: '📱', label: 'Shorts / TikTok', aspect: 9 / 16 },
  { id: 'square', emoji: '⬜', label: 'Square', aspect: 1 },
];
const even = (n) => Math.max(2, Math.round(n / 2) * 2);
// "1080p" = the short side is 1080 pixels
export function videoSize(shapeId, p) {
  if (shapeId === 'tall') return [even(p), even(p * 16 / 9)];
  if (shapeId === 'square') return [even(p), even(p)];
  return [even(p * 16 / 9), even(p)];
}

export const canWebCodecs = () => typeof window.VideoEncoder === 'function' && typeof window.VideoFrame === 'function';

async function pickVideoCodec(W, H, fps) {
  const bitrate = Math.round(W * H * fps * 0.12);
  const tries = [
    ['avc', 'avc1.640033'], ['avc', 'avc1.640028'], ['avc', 'avc1.4d0028'], ['avc', 'avc1.42001f'],
    ['vp9', 'vp09.00.51.08'], ['vp9', 'vp09.00.41.08'], ['av1', 'av01.0.08M.08'],
  ];
  for (const [muxCodec, codec] of tries) {
    const cfg = { codec, width: W, height: H, bitrate, framerate: fps, latencyMode: 'quality' };
    if (muxCodec === 'avc') cfg.avc = { format: 'avc' };
    try { const s = await VideoEncoder.isConfigSupported(cfg); if (s.supported) return { muxCodec, cfg }; } catch (e) { /* try next */ }
  }
  return null;
}
async function pickAudioCodec(sampleRate) {
  if (typeof window.AudioEncoder !== 'function') return null;
  for (const [muxCodec, codec] of [['aac', 'mp4a.40.2'], ['opus', 'opus']]) {
    const cfg = { codec, sampleRate, numberOfChannels: 2, bitrate: 192000 };
    try { const s = await AudioEncoder.isConfigSupported(cfg); if (s.supported) return { muxCodec, cfg }; } catch (e) { /* try next */ }
  }
  return null;
}

// job: { W, H, fps, frames, drawFrame(f) → canvas, audio: AudioBuffer|null, onProgress(done, total), isCancelled() }
export async function exportMP4(job) {
  const { Muxer, ArrayBufferTarget } = await import('../lib/mp4-muxer/mp4-muxer.mjs'); // fetched only when a video is made
  const { W, H, fps, frames } = job;
  const v = await pickVideoCodec(W, H, fps);
  if (!v) throw new Error('This browser cannot make ' + W + '×' + H + ' videos. Try a smaller size.');
  const a = job.audio ? await pickAudioCodec(job.audio.sampleRate) : null;
  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: v.muxCodec, width: W, height: H, frameRate: fps },
    audio: a ? { codec: a.muxCodec, sampleRate: job.audio.sampleRate, numberOfChannels: 2 } : undefined,
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });
  let failed = null;
  const venc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => { failed = e; } });
  venc.configure(v.cfg);
  const us = 1e6 / fps;
  for (let f = 0; f < frames; f++) {
    if (job.isCancelled()) { venc.close(); return null; }
    if (failed) throw failed;
    const canvas = job.drawFrame(f);
    const frame = new VideoFrame(canvas, { timestamp: Math.round(f * us), duration: Math.round(us) });
    venc.encode(frame, { keyFrame: f % (fps * 2) === 0 });
    frame.close();
    job.onProgress(f + 1, frames);
    // let the encoder catch up and the page breathe
    const pause = job.pause || ((ms) => new Promise((r) => setTimeout(r, ms)));
    while (venc.encodeQueueSize > 4) await pause(4);
    if (f % 3 === 0) await pause(0);
  }
  await venc.flush(); venc.close();
  if (failed) throw failed;

  if (a) {
    const aenc = new AudioEncoder({ output: (chunk, meta) => muxer.addAudioChunk(chunk, meta), error: (e) => { failed = e; } });
    aenc.configure(a.cfg);
    const buf = job.audio, sr = buf.sampleRate, block = 4096;
    const L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L;
    for (let i = 0; i < buf.length; i += block) {
      const n = Math.min(block, buf.length - i);
      const data = new Float32Array(n * 2); data.set(L.subarray(i, i + n), 0); data.set(R.subarray(i, i + n), n);
      const ad = new AudioData({ format: 'f32-planar', sampleRate: sr, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(i / sr * 1e6), data });
      aenc.encode(ad); ad.close();
      if (aenc.encodeQueueSize > 20) await new Promise((r) => setTimeout(r, 2));
    }
    await aenc.flush(); aenc.close();
    if (failed) throw failed;
  }
  muxer.finalize();
  return { blob: new Blob([muxer.target.buffer], { type: 'video/mp4' }), ext: 'mp4', withSound: !!a };
}

// Older browsers: play it in real time and record it
export async function exportRecorder(job) {
  const { fps, frames } = job;
  const first = job.drawFrame(0);
  const stream = first.captureStream(0), track = stream.getVideoTracks()[0];
  let audioCtx = null;
  if (job.audio) {
    audioCtx = new AudioContext({ sampleRate: job.audio.sampleRate });
    const dest = audioCtx.createMediaStreamDestination();
    const src = audioCtx.createBufferSource(); src.buffer = job.audio; src.connect(dest);
    stream.addTrack(dest.stream.getAudioTracks()[0]);
    job._startAudio = () => src.start();
  }
  const mime = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm']
    .find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
  const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: job.W * job.H * 8 });
  const chunks = []; rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise((res) => { rec.onstop = res; });
  rec.start(); if (job._startAudio) job._startAudio();
  const step = 1000 / fps, t0 = performance.now();
  for (let f = 0; f < frames && !job.isCancelled(); f++) {
    job.drawFrame(f);
    if (track.requestFrame) track.requestFrame();
    job.onProgress(f + 1, frames);
    await new Promise((res) => setTimeout(res, Math.max(0, t0 + (f + 1) * step - performance.now())));
  }
  rec.stop(); await done; if (audioCtx) audioCtx.close();
  if (job.isCancelled()) return null;
  const type = (mime || 'video/webm').split(';')[0];
  return { blob: new Blob(chunks, { type }), ext: type.includes('mp4') ? 'mp4' : 'webm', withSound: !!job.audio };
}
