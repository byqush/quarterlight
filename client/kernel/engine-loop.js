// The one loop of the page. Handlers run in ORDER, fixed steps come at a steady 60 per second,
// a handler that throws never stops the others, and every handler is timed under the name of its owner.
import { ORDER, PHYS_HZ } from '../../shared/constants.js';

const STEP = 1 / PHYS_HZ;
const MAX_STEPS = 5;             // after a long stall the world slows down instead of freezing the page
const MAX_DT = 0.1;
const GIVE_UP = 120;             // a handler that fails this many times in a row is switched off
const REPORT_EVERY = 5000;       // ms between two reports of the same failing handler

function insert(list, rec) {
  let i = list.length;
  while (i > 0 && list[i - 1].order > rec.order) i--;
  const next = list.slice();                          // a running pass keeps walking the old array
  next.splice(i, 0, rec);
  return next;
}

/**
 * @param {{ owner(): string, report(owner: string, err: Error, where: string): void, now?(): number }} host
 */
export function createLoop({ owner, report, now = () => performance.now() }) {
  const costs = new Map();       // owner -> { sum, ms }
  let updates = [], fixed = [], acc = 0, tick = 0, frames = 0;

  function costOf(id) {
    let c = costs.get(id);
    if (!c) costs.set(id, c = { sum: 0, ms: 0 });
    return c;
  }

  function add(which, fn, order) {
    if (typeof fn !== 'function') throw new Error('engine: an update handler must be a function');
    const id = owner();
    const rec = { fn, order, id, cost: costOf(id), alive: true, fails: 0, told: -Infinity };
    if (which === 'fixed') fixed = insert(fixed, rec); else updates = insert(updates, rec);
    return () => drop(rec);
  }

  function drop(rec) {
    rec.alive = false;
    updates = updates.filter(r => r !== rec);
    fixed = fixed.filter(r => r !== rec);
  }

  function failed(rec, err, where, at) {
    rec.fails++;
    if (at - rec.told > REPORT_EVERY) { rec.told = at; report(rec.id, err, where); }
    if (rec.fails < GIVE_UP) return;
    drop(rec);
    report(rec.id, new Error(`switched off after failing ${GIVE_UP} times in a row: ${err?.message ?? err}`), where);
  }

  let clock = 0;                                      // when the last handler ended: that is when the next one begins, so the clock is asked once for each
  function run(rec, a, b, where) {
    const t0 = clock;
    try { rec.fn(a, b); rec.fails = 0; } catch (err) { failed(rec, err, where, t0); }
    clock = now();
    rec.cost.sum += clock - t0;
  }

  function steps() {
    let n = 0;
    while (acc >= STEP && n < MAX_STEPS) {
      acc -= STEP;
      n++;
      tick++;
      const list = fixed;
      for (let i = 0; i < list.length; i++) if (list[i].alive) run(list[i], STEP, tick, 'fixed step');
    }
    if (acc >= STEP) acc %= STEP;
  }

  return {
    onUpdate: (fn, order = 0) => add('update', fn, order),
    onFixed: (fn, order = 0) => add('fixed', fn, order),

    /** Fraction of a fixed step that has passed since the last one, 0..1: how far to blend from the previous state to the current one. */
    get alpha() { return acc / STEP; },

    /** Runs one frame. Fixed steps happen between NET and SIM, so they see fresh input and everything after them sees their result. */
    frame(seconds, t) {
      const dt = Math.min(Math.max(seconds, 0), MAX_DT), list = updates;
      clock = now();
      acc += dt;
      let i = 0;
      for (; i < list.length && list[i].order < ORDER.SIM; i++) if (list[i].alive) run(list[i], dt, t, 'frame update');
      steps();
      for (; i < list.length; i++) if (list[i].alive) run(list[i], dt, t, 'frame update');
      if (++frames >= 30) {
        for (const c of costs.values()) { c.ms = c.sum / frames; c.sum = 0; }
        frames = 0;
      }
      return dt;
    },

    /** Adds time that an owner spent outside of its handlers. */
    charge(id, ms) { costOf(id).sum += ms; },

    /** Milliseconds per frame by owner, slowest first. */
    costs() {
      const out = [];
      for (const [id, c] of costs) if (c.ms > 0.0005) out.push({ id, ms: c.ms });
      return out.sort((a, b) => b.ms - a.ms);
    },
  };
}
