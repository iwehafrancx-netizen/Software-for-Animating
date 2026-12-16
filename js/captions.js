// Words on the video (titles, captions, meme text, a subscribe button).
// The same drawing is used for the preview and for the exported video.

export const TEXT_STYLES = [
  { id: 'title', emoji: '🅰️', label: 'Big title' },
  { id: 'caption', emoji: '💬', label: 'Caption (bottom)' },
  { id: 'meme', emoji: '😂', label: 'Meme (top, yellow)' },
  { id: 'subscribe', emoji: '🔔', label: 'Subscribe button' },
];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function wrap(ctx, text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const t = line ? line + ' ' + word : word;
      if (ctx.measureText(t).width > maxW && line) { out.push(line); line = word; } else line = t;
    }
    out.push(line);
  }
  return out;
}

// draw every text that is showing at time t (seconds) into a box (x, y, W, H) of ctx
export function drawTexts(ctx, texts, t, x0 = 0, y0 = 0, W = ctx.canvas.width, H = ctx.canvas.height) {
  const unit = Math.min(W, H);
  for (const tx of texts) {
    const big = Math.max(0.2, Math.min(4, +tx.size || 1)); // the words' Size slider (1 = normal)
    const age = t - tx.start, left = tx.start + tx.secs - t;
    if (age < 0 || left <= 0 || !tx.text && tx.style !== 'subscribe') continue;
    const pop = Math.min(1, age / 0.18), fade = Math.min(1, left / 0.2);
    const scale = 0.6 + 0.4 * (1 - Math.pow(1 - pop, 3)) + (pop < 1 ? 0 : 0);
    ctx.save();
    ctx.globalAlpha = Math.min(pop * 1.5, fade, 1);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    if (tx.style === 'subscribe') {
      const label = (tx.text || 'SUBSCRIBE').toUpperCase();
      const fs = unit * 0.055 * big; ctx.font = `900 ${fs}px Arial, sans-serif`;
      const w = ctx.measureText(label).width + fs * 2.6, h = fs * 1.9;
      const cx = x0 + W - w / 2 - unit * 0.05, cy = y0 + H - h / 2 - unit * 0.06;
      ctx.translate(cx, cy); ctx.scale(scale, scale);
      ctx.fillStyle = '#e62117'; roundRect(ctx, -w / 2, -h / 2, w, h, h * 0.2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText('🔔 ' + label, 0, fs * 0.05);
    } else if (tx.style === 'caption') {
      const fs = unit * 0.06 * big; ctx.font = `700 ${fs}px Arial, sans-serif`;
      const lines = wrap(ctx, tx.text, W * 0.82);
      const lh = fs * 1.25, bw = Math.max(...lines.map((l) => ctx.measureText(l).width)) + fs * 1.2, bh = lines.length * lh + fs * 0.6;
      const cy = y0 + H - unit * 0.08 - bh / 2;
      ctx.translate(x0 + W / 2, cy); ctx.scale(scale, scale);
      ctx.fillStyle = 'rgba(0,0,0,0.65)'; roundRect(ctx, -bw / 2, -bh / 2, bw, bh, fs * 0.3); ctx.fill();
      ctx.fillStyle = '#fff';
      lines.forEach((l, i) => ctx.fillText(l, 0, (i - (lines.length - 1) / 2) * lh));
    } else {
      const meme = tx.style === 'meme';
      const fs = unit * (meme ? 0.085 : 0.11) * big; ctx.font = `900 ${fs}px Impact, "Arial Black", Arial, sans-serif`;
      const lines = wrap(ctx, meme ? String(tx.text).toUpperCase() : tx.text, W * 0.88);
      const lh = fs * 1.1;
      const cy = meme ? y0 + unit * 0.06 + (lines.length * lh) / 2 : y0 + H * 0.5;
      ctx.translate(x0 + W / 2, cy); ctx.scale(scale, scale);
      ctx.lineWidth = fs * 0.16; ctx.strokeStyle = '#000'; ctx.fillStyle = meme ? '#ffe23f' : '#fff';
      lines.forEach((l, i) => { const y = (i - (lines.length - 1) / 2) * lh; ctx.strokeText(l, 0, y); ctx.fillText(l, 0, y); });
    }
    ctx.restore();
  }
}
