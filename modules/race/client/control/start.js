// The one thing worth knowing on the grid: a pedal pressed exactly on GO gives a push. Whoever has not managed it yet reads it in peace: from the first
// moment there until GO it stands at one place, while the card goes and the numbers come. Nobody waits longer for it, and once it has worked it is not
// said again. Every other sentence of a race waits until GO. Owner: W14.4.
import { RULES } from '../../shared/ids.js';

const TELL = RULES.alone + RULES.count + 200;      // ms before GO. Alone that is all the time there is; whoever waits for others has something else to read first
const STAYS = 300, PROUD = 900;                    // ms after GO: it does not leave in the very moment it speaks of, and a little later when it has just worked
const LOOK = 100;                                  // ms between two looks
const ENOUGH = 15;                                 // starts after which it has been said often enough
const KEY = 'ql.race.';                            // + id of the player

export function createStart(race) {
  const { app } = race, { ui, input } = app, { h, icon } = ui, later = new Map();         // later: id of a hint -> timer
  let part = null, box = null, timer = 0, drawn = null, kept = null, shown = 0, worked = false;

  const sheet = document.createElement('link');
  sheet.rel = 'stylesheet';
  sheet.href = app.url('control/start.css');
  document.head.append(sheet);

  // ── what this player can do already ─────────────────────────────────────
  function memory() {
    const key = KEY + app.store.get('me')?.id;
    if (kept?.key === key) return kept;
    let old = null;
    try { old = JSON.parse(localStorage.getItem(key)); } catch { /* a private window tells it anew */ }
    return kept = { key, good: old?.good === true, told: Number(old?.told) || 0 };
  }
  function keep(change) {
    const { key, good, told } = Object.assign(memory(), change);
    try { localStorage.setItem(key, JSON.stringify({ good, told })); } catch { /* the same */ }
  }
  app.bus.on('race:push', ({ why }) => {
    if (why !== 'start') return;
    if (!memory().good) keep({ good: true });
    if (!box || worked) return;
    worked = true;                                   // the same words, ticked off: nobody has to read anything new while the cart leaps off
    box.classList.add('is-done');
    box.prepend(icon('check', 20));
  });

  // ── the plate ───────────────────────────────────────────────────────────
  const left = () => (race.run ? race.run.startAt - race.now() : -Infinity);
  /** So near GO that there is time for one sentence only. */
  const onGrid = () => left() > 0 && left() <= TELL;
  const pedal = () => (input.device === 'touch' ? '' : input.glyph(input.device === 'pad' ? 'race.gas' : 'forward'));
  function look() {
    const ms = left();
    if (ms <= -(worked ? PROUD : STAYS)) { stop(); return; }
    if (ms > TELL) return;
    part ??= ui.hud({ id: 'race.start', slot: 'bottom', order: -20, mount(el) { el.append(box = h('div.race-start', { role: 'status' })); } });
    shown += LOOK;
    const cap = pedal();
    if (cap === drawn || worked) return;
    drawn = cap;
    box.replaceChildren(h('p', null, ...(cap ? ['Press ', h('kbd', null, cap)] : ['Move the stick']), ' exactly on GO, not before: that gives a push.'));
  }
  function stop() {
    clearInterval(timer); timer = 0;
    if (!part) return;
    part.remove(); part = box = drawn = null; worked = false;
    if (shown > 1500) keep({ told: memory().told + 1 });
    shown = 0;
  }

  // ── what else a race has to say ─────────────────────────────────────────
  const offer = (id, text, opts) => app.tryUse('shell')?.hint?.(id, text, opts);
  /** A hint of the race. On a short grid it waits until GO: nobody reads two sentences there, and the countdown would tear it away after a moment. */
  function hint(id, text, opts) {
    clearTimeout(later.get(id));
    later.delete(id);
    if (!onGrid()) { offer(id, text, opts); return; }
    offer(id, text, { ...opts, still: () => false });                 // takes back what may wait there already
    later.set(id, setTimeout(() => { later.delete(id); if (race.run) offer(id, text, opts); }, left() + STAYS));
  }

  return {
    hint,
    /** Somebody stands on the grid. Do they still have to read it? */
    begin() {
      if (timer || left() <= 0 || memory().good || memory().told >= ENOUGH) return;
      timer = setInterval(look, LOOK);
      look();
    },
    clear() { stop(); for (const t of later.values()) clearTimeout(t); later.clear(); },
  };
}
