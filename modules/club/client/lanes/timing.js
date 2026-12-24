// Tapping along: finds out how much later than the clock somebody hears and presses, and keeps it in the setting club.offset.
import { NEEDED, PERIOD, measure, offBeat } from './tap.js';

export const OFFSET = 'club.offset';
export const LIMITS = { min: -100, max: 300 };
const TICK = 'drum:rim', FIRST = 'drum:tick';
const KEEP = 24, WARM = 2;                   // taps that count, and first ones that do not: one has to find the beat
const SCALE = 300;                           // ms from the middle of the scale to its end
const TAPS = ['Space', 'KeyD', 'KeyF', 'KeyJ', 'KeyK'];              // these always count, and whatever keys the lanes have

export const pressedAt = (app, e) => {
  const t = performance.now(), stamp = Number(e?.timeStamp);
  return app.net.now() - (stamp > 0 && t - stamp >= 0 && t - stamp < 250 ? t - stamp : 0);         // when the finger moved, not when we came to hear of it
};
export const inWords = ms => (Math.abs(ms) < 4 ? 'exactly on the beat' : `${Math.abs(ms)} ms ${ms > 0 ? 'late' : 'early'}`);

/** Draws the page into el. o: { done() } is called after the value was kept. Returns the clean-up. */
export function mountTiming(club, el, o = {}) {
  const { app } = club, { h } = app.ui, start = Math.ceil(app.net.now() / PERIOD) * PERIOD + PERIOD;
  const counts = new Set([...TAPS, ...app.input.actions().filter(a => a.id.startsWith('club.lane')).flatMap(a => a.keys)]);
  let sent = 0, taps = [], skipped = 0, result = null, frame = 0, lastTap = 0;

  const lamp = h('i.club-lanes-lamp'), dots = h('div.club-lanes-dots', { 'aria-hidden': 'true' }), needle = h('i.club-lanes-needle', { hidden: true });
  const pad = h('button.club-lanes-tap', { 'data-autofocus': '' }, lamp, h('strong', null, 'TAP HERE'), app.input.device === 'keys' ? h('span', null, 'or use the keys of the lanes') : null);
  const words = h('p.club-lanes-verdict', { role: 'status' }), use = h('button.primary', { disabled: true, onclick: keep }, 'Use this');
  const again = h('button.ghost', { onclick: restart }, 'Start again'), zero = h('button.ghost', { onclick: () => { app.settings.set(OFFSET, 0); restart(); } }, 'Back to 0');
  el.append(h('div.club-lanes-timing', null,
    h('p', null, 'You hear a tick. Tap along with it, about ten times. Trust your ears, not the lamp.'), pad,
    h('div.club-lanes-scale', { 'aria-hidden': 'true' }, h('span', null, 'early'), h('span', null, 'late'), h('i.is-middle'), dots, needle), words, h('div.club-lanes-row', null, use, again, zero)));

  function say() {
    const now = app.settings.get(OFFSET), left = NEEDED + WARM - skipped - taps.length;
    use.disabled = !result?.steady;
    needle.hidden = !result;
    if (result) needle.style.left = place(result.ms);
    if (!result) words.textContent = taps.length || skipped ? `${left} more.` : `Set to ${now} ms at the moment.${heard() ? '' : ' Your sound is off, so follow the lamp.'}`;
    else if (!result.steady) words.textContent = 'Those taps are all over the place. Keep going, it settles.';
    else { words.textContent = `You are ${inWords(result.ms)}.`; use.textContent = `Use ${limit(result.ms)} ms`; }
  }
  const heard = () => app.audio.ready && app.audio.volume('master') > 0 && app.audio.volume('music') > 0;
  const limit = ms => Math.max(LIMITS.min, Math.min(LIMITS.max, ms));
  const place = ms => `${50 + Math.max(-1, Math.min(1, ms / SCALE)) * 50}%`;

  function tap(at) {
    if (at - lastTap < 120) return;                     // one finger, one tap
    if (lastTap && at - lastTap > PERIOD * 5) { taps = []; skipped = 0; dots.replaceChildren(); }           // that was a pause, begin afresh
    lastTap = at;
    pad.classList.remove('is-down'); void pad.offsetWidth; pad.classList.add('is-down');
    if (skipped < WARM) { skipped++; say(); return; }
    const off = offBeat(at - start);
    taps.push(off);
    if (taps.length > KEEP) { taps.shift(); dots.firstChild?.remove(); }
    dots.append(h('i', { style: { left: place(off) } }));
    result = measure(taps);
    say();
  }
  function restart() { taps = []; skipped = 0; lastTap = 0; result = null; use.textContent = 'Use this'; dots.replaceChildren(); say(); }
  function keep() {
    if (!result) return;
    app.settings.set(OFFSET, limit(result.ms));
    app.ui.toast(`Kept. The lights now come ${inWords(limit(result.ms)).replace('exactly ', '')}.`, { kind: 'good' });
    if (o.done) o.done(); else restart();
  }

  const onKey = e => {
    if (!counts.has(e.code) || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault(); e.stopImmediatePropagation();   // or Space would press the button that has the focus
    if (!e.repeat && e.type === 'keydown') tap(pressedAt(app, e));
  };
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKey, true);
  pad.addEventListener('pointerdown', e => tap(pressedAt(app, e)));
  pad.addEventListener('ui:pad', e => { if (e.detail.button === 'A' && !e.detail.repeat) { e.preventDefault(); tap(app.net.now()); } });
  pad.addEventListener('click', e => { if (e.detail === 0 && app.net.now() - lastTap > 250) tap(pressedAt(app, e)); });         // Enter, or a screen reader

  // The ticks are ordered a moment ahead and sound at their time by the clock of the server, like every song.
  function order() {
    const now = app.net.now();
    if (now > start + sent * PERIOD) sent = Math.ceil((now - start) / PERIOD);
    while (start + sent * PERIOD < now + 700) { app.audio.play(sent % 4 ? FIRST : TICK, { when: start + sent * PERIOD, volume: sent % 4 ? 1.1 : 1 }); sent++; }
  }
  const timer = setInterval(order, 150);
  function draw() {
    frame = requestAnimationFrame(draw);
    const phase = ((app.net.now() - start) % PERIOD + PERIOD) % PERIOD / PERIOD;
    lamp.style.opacity = club.flashes() ? Math.max(0.12, 1 - phase * 3).toFixed(2) : (0.35 + 0.3 * Math.cos(phase * Math.PI * 2)).toFixed(2);
  }
  app.audio.music.stop(250);
  order(); draw(); say();
  return () => {
    clearInterval(timer); cancelAnimationFrame(frame);
    window.removeEventListener('keydown', onKey, true); window.removeEventListener('keyup', onKey, true);
  };
}
