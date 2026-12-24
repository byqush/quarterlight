// 3, 2, 1, GO. Every browser works out by itself what the server clock says, so all players see GO in the same moment without a message for each number.
import { HUD } from '../../shared/ids.js';

export const GO_MS = 900;            // how long GO stays
const LAMPS = 5;                     // at most this many start lamps under the number
const MOST = 60;

/**
 * What to show when GO is left ms away: { show: 3 | 2 | 1, 0 for GO, null for nothing yet; next: ms until that changes; over }.
 * n is the first number that is shown.
 */
export function countAt(left, n) {
  if (left <= -GO_MS) return { show: null, next: 0, over: true };
  if (left <= 0) return { show: 0, next: left + GO_MS, over: false };
  const show = Math.ceil(left / 1000);
  return show > n ? { show: null, next: left - n * 1000, over: false } : { show, next: left - (show - 1) * 1000, over: false };
}

export function createCount({ app }, { clear }) {
  const { h } = app.ui, [slot, order] = HUD.moment, runs = [];
  let part = null, box = null, shown = null;

  function draw(run, show) {
    const key = run && show !== null ? `${run.id}:${show}` : null;
    if (key === shown) return;
    shown = key;
    if (key === null) { part?.remove(); part = box = null; return; }
    part ??= app.ui.hud({ id: 'shell.count', slot, order, mount(el) { el.append(box = h('div.shell-count', { role: 'timer', 'aria-live': 'assertive' })); } });
    const go = show === 0, text = go ? run.go : String(show), lamps = Math.min(run.n, LAMPS);
    box.classList.toggle('is-go', go);
    box.replaceChildren(
      h('strong.shell-count-number', { style: { '--chars': String([...text].length) } }, text),
      h('span.shell-count-lamps', { 'aria-hidden': 'true' }, Array.from({ length: lamps }, (_, i) => h('i', { class: i < lamps - show + 1 ? 'is-lit' : '' }))),
    );
    if (!app.ui.root.classList.contains('hidden-hud')) app.audio.play(go ? 'count:go' : 'count:beep');
  }

  function step(run) {
    clearTimeout(run.timer);
    const left = run.until - app.net.now(), { show, next, over } = countAt(left, run.n);
    if (left <= 0) run.done(true);
    if (over) { drop(run); return; }
    if (runs.at(-1) === run) draw(run, show);
    run.timer = setTimeout(step, Math.max(1, Math.min(next, 5000)), run);     // the estimate of the server clock may still move a little, so look again
  }
  function drop(run) {
    clearTimeout(run.timer);
    const i = runs.indexOf(run);
    if (i >= 0) runs.splice(i, 1);
    const now = runs.at(-1);
    if (!now) draw(null, null); else step(now);
  }

  let serial = 0;
  /**
   * count(3, { until }) shows the numbers and resolves at GO. until is the server time (net.now()) of GO; without it the count starts now.
   * The answer is true, or false when the player left the world before GO or signal, an AbortSignal, took the count back.
   * A newer count takes the screen, the older one still resolves in time.
   */
  function count(n = 3, { until, go = 'GO', signal } = {}) {
    if (signal?.aborted) return Promise.resolve(false);
    n = Math.min(MOST, Math.max(0, Math.round(Number(n)) || 0));
    if (!Number.isFinite(until)) until = app.net.now() + n * 1000;
    return new Promise(resolve => {
      const run = { id: ++serial, n, until, go: String(go ?? 'GO').slice(0, 12) || 'GO', done: resolve, timer: 0 };
      runs.push(run);
      if (until - app.net.now() <= n * 1000) clear();
      signal?.addEventListener('abort', () => { if (runs.includes(run)) { drop(run); run.done(false); } }, { once: true });
      step(run);
    });
  }

  app.bus.on('world:leave', () => { for (const run of runs.splice(0)) { clearTimeout(run.timer); run.done(false); } draw(null, null); });
  return { count, get running() { return shown !== null; } };
}
