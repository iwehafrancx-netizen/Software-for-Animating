// A short guided tour of the app: a light on one part of the screen at a time, with a card that explains it.
// startTour(steps, { onEnd }) — each step: { at: '#selector' | null, title, text, before?: () => void }
// When a step's part is not on screen (for example on a phone), the card shows in the middle instead.

let cur = null;

export function tourIsOpen() { return !!cur; }

export function startTour(steps, { onEnd } = {}) {
  if (cur) cur.end(false);
  const shade = document.createElement('div'); shade.className = 'tour-shade';
  const hole = document.createElement('div'); hole.className = 'tour-hole';
  const card = document.createElement('div'); card.className = 'tour-card'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-live', 'polite');
  card.innerHTML = `
    <div class="tour-count"></div>
    <h3 class="tour-title"></h3>
    <p class="tour-text"></p>
    <div class="tour-dots"></div>
    <div class="tour-buttons">
      <button class="tour-skip" title="Close the tour (Esc)">Skip tour</button>
      <span class="spacer"></span>
      <button class="tour-back" title="The step before (←)">Back</button>
      <button class="tour-next green" title="The next step (→ or Enter)">Next</button>
    </div>`;
  document.body.append(shade, hole, card);
  let i = 0;
  const q = (s) => card.querySelector(s);

  function targetOf(step, onScreen = true) {
    if (!step.at) return null;
    const el = document.querySelector(step.at);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4 || el.closest('[hidden]')) return null;
    if (onScreen && (r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth)) return null;
    return { el, r };
  }
  function place() {
    const step = steps[i], t = targetOf(step);
    const pad = 6, vw = innerWidth, vh = innerHeight;
    if (!t) {
      hole.hidden = true; shade.hidden = false;
      card.classList.add('center'); card.style.left = card.style.top = '';
      return;
    }
    shade.hidden = true; hole.hidden = false; card.classList.remove('center');
    const r = t.r;
    const x = Math.max(2, r.left - pad), y = Math.max(2, r.top - pad);
    const w = Math.min(vw - 4, r.right + pad) - x, h = Math.min(vh - 4, r.bottom + pad) - y;
    Object.assign(hole.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    // put the card next to the lit part: below, above, right or left, whichever has room
    const cw = card.offsetWidth, ch = card.offsetHeight, gap = 12;
    let cx, cy;
    if (y + h + gap + ch < vh) { cy = y + h + gap; cx = x + w / 2 - cw / 2; }
    else if (y - gap - ch > 0) { cy = y - gap - ch; cx = x + w / 2 - cw / 2; }
    else if (x + w + gap + cw < vw) { cx = x + w + gap; cy = y + h / 2 - ch / 2; }
    else if (x - gap - cw > 0) { cx = x - gap - cw; cy = y + h / 2 - ch / 2; }
    else { cx = vw / 2 - cw / 2; cy = vh - ch - 16; }
    card.style.left = Math.round(Math.min(vw - cw - 8, Math.max(8, cx))) + 'px';
    card.style.top = Math.round(Math.min(vh - ch - 8, Math.max(8, cy))) + 'px';
  }
  function show(n) {
    i = Math.max(0, Math.min(steps.length - 1, n));
    const step = steps[i];
    try { step.before && step.before(); } catch (e) { console.warn('tour step', e); }
    q('.tour-count').textContent = 'Step ' + (i + 1) + ' of ' + steps.length;
    q('.tour-title').textContent = step.title;
    q('.tour-text').innerHTML = step.text;
    q('.tour-back').disabled = i === 0;
    q('.tour-next').textContent = i === steps.length - 1 ? 'Finish' : 'Next';
    q('.tour-dots').innerHTML = steps.map((_, k) => `<i class="${k === i ? 'on' : k < i ? 'done' : ''}"></i>`).join('');
    // wait a moment so panels that the step opened have their size
    requestAnimationFrame(() => {
      const t = targetOf(step, false);
      if (t) t.el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      requestAnimationFrame(place);
    });
    q('.tour-next').focus({ preventScroll: true });
  }
  function end(finished) {
    removeEventListener('resize', place); removeEventListener('keydown', onKey, true);
    shade.remove(); hole.remove(); card.remove(); cur = null;
    onEnd && onEnd(finished);
  }
  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(false); }
    else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); i === steps.length - 1 ? end(true) : show(i + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); show(i - 1); }
    else if (!e.ctrlKey && !e.metaKey && !['Tab', ' '].includes(e.key)) { e.stopPropagation(); } // the app's own shortcuts wait until the tour is closed
  }
  q('.tour-next').onclick = () => (i === steps.length - 1 ? end(true) : show(i + 1));
  q('.tour-back').onclick = () => show(i - 1);
  q('.tour-skip').onclick = () => end(false);
  addEventListener('resize', place); addEventListener('keydown', onKey, true);
  cur = { end };
  show(0);
}
