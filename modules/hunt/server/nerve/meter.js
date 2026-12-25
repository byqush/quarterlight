// The meter in the last hall. Its clock runs here and nowhere else. Owner: W13.2. Not served to browsers.
//
// Room state hunt.nerve = { phase, until, presses, by, here, of }, times in ms of the server:
//   asleep    nobody is there
//   wait      some are there, the others are still on their way. until: then it starts without them
//   count     until: when it reaches zero. More than ten steps before that it is still saying thank you
//   quiet     everything is out. until: when that ends
//   over      until: when it began
import { PROP } from '../../shared/ids.js';
import { TAPE } from '../../shared/defs/common.js';
import { NERVE, REACH, RINGS, SITE, STATE, STEP } from '../../shared/defs/nerve.js';
import { inHall } from './walk.js';
import { FLAGS } from '../../../../shared/constants.js';

// words: she speaks for nearly six seconds. prize: six more in which nobody asks for anything, the screen and what she said are what one came for.
export const TIMES = { wait: 20000, thanks: 1700, quiet: 2500, words: 3600, prize: 15400, told: 17000, empty: 20000, again: 5000 };
const TRIES = 60;                        // so often a quarter that could not be saved is tried again
const PATIENCE = 5;                      // presses after which one more label lights up
export const WORDS = 'It only ever knew how to count down. Nobody waited to see what comes after.';
const CASE = 'The meter is not the machine.', WALL = 'It has to stop somewhere.';

/**
 * owe(ids) in the moment it is over: write down whose it is. prize(userId) at the end for everybody who was there -> the sentence they read, or null.
 * pressed(player) after each press. late(player): came in when all was over.
 */
export function createMeter(room, k, { prize, pressed, owe = () => {}, late = () => {} }) {
  const { shutter: s, door, upY: y } = SITE;
  let phase = 'asleep', until = 0, presses = 0, by = '', emptyAt = 0, shown = '', things = [], due = null, known = new Set();

  const here = () => [...room.players.values()].filter(p => inHall(p) && !(p.flags & FLAGS.AWAY));
  const present = () => [...room.players.values()].filter(p => !(p.flags & FLAGS.AWAY)).length;
  function tell(more = {}) {
    const value = { phase, until, presses, by, ...more }, text = JSON.stringify(value);
    if (text === shown) return;
    shown = text;
    room.state.set(STATE.meter, value);
  }
  function add(type, x, py, z, yaw, data) {
    if (k.reg.props.has(type)) things.push(room.props.add({ type, x, y: py, z, yaw, data }, { save: false }).id);
  }
  function shutter(shut) {
    const cells = [], cell = shut ? k.reg.blocks.get('core:plate-ash').num : 0;
    for (let cy = s.y0; cy <= s.y1; cy++) for (let z = s.z0; z <= s.z1; z++) cells.push(s.x, cy, z, cell);
    room.edit(cells, { save: false });
  }

  function begin(now) { phase = 'count'; until = now + RINGS * STEP; tell(); }
  function sleep() {
    if (phase === 'over') shutter(true);
    for (const id of things) room.props.remove(id);
    things = []; phase = 'asleep'; until = 0; presses = 0; by = ''; emptyAt = 0;
    tell();
  }
  /** Zero has come and gone. Whoever stood here then has it, also if they walk out or lose the line before it rolls into the tray. */
  function open(now, people) {
    phase = 'over'; until = now; emptyAt = 0;
    tell();
    add(PROP.label, SITE.meter[0], y + 0.42 * SITE.big, SITE.meter[2] + 0.46 * SITE.big + 0.01, 0, { text: CASE, color: TAPE.teal, size: 0.2 });
    due = { at: now + TIMES.prize, ids: people.map(p => p.id) };
    try { owe(due.ids); } catch (err) { k.log.error('Whose quarter of Nerve it is could not be written down:', err); }
    known = new Set(due.ids);
    room.after(TIMES.words, () => room.send(NERVE.words, { text: WORDS }));
    room.after(TIMES.prize + 400, () => { if (phase !== 'over') return; shutter(false); add('core:portal', door.x, y, door.z, door.yaw, { world: 'overglass', accent: '#ff7a3d' }); });
  }
  function pay(ids, tries = 0) {
    for (const id of ids) {
      let text = null;
      try { text = k.users.get(id) ? prize(id) : null; } catch (err) {            // it could not be saved: it is tried again, also when they have gone and the hall is closed
        k.log.error('The quarter of Nerve could not be given:', err);
        if (tries < TRIES) k.after(TIMES.again, () => pay([id], tries + 1));
      }
      if (text) k.after(Math.max(0, TIMES.told - TIMES.prize), () => k.net.toUser(id, NERVE.told, { text }));
    }
  }

  function step(now) {
    if (due && now >= due.at) { const { ids } = due; due = null; pay(ids); }
    const people = here();
    if (phase === 'over') {
      for (const p of people) if (!known.has(p.id)) { known.add(p.id); late(p); }
      emptyAt = people.length ? 0 : emptyAt || now;
      if (emptyAt && !due && now - emptyAt > TIMES.empty) sleep();
      return;
    }
    if (!people.length) { if (phase !== 'asleep') sleep(); return; }
    const of = present();
    if (phase === 'asleep') { phase = 'wait'; until = now + TIMES.wait; }
    if (phase === 'wait') { if (people.length >= of || now >= until) begin(now); else tell({ here: people.length, of }); return; }
    if (now < until) return;
    if (phase === 'count') { phase = 'quiet'; until = now + TIMES.quiet; tell(); return; }
    open(now, people);
  }

  return {
    step,
    press(player) {
      const [x, , z] = SITE.meter;
      if (phase !== 'count') k.fail(phase === 'over' ? 'It is not asking any more.' : 'The screen is dark. Nothing to press.');
      if (Math.hypot(player.x - x, player.z - z) > REACH + 1 || !inHall(player)) k.fail('Step up to the meter first.');
      const now = k.now();
      if (until - now > RINGS * STEP) return;                    // it is still thanking the last one
      presses++; by = player.name; until = now + TIMES.thanks + RINGS * STEP;
      if (presses === PATIENCE) add(PROP.label, 44.4, y + 2.3, 8.02, 0, { text: WALL, color: TAPE.rose, size: 0.28 });
      tell();
      pressed(player);
    },
    /** Somebody went, or the room closes: what they have earned must not be lost. */
    left(userId) { if (due?.ids.includes(userId)) { due.ids = due.ids.filter(id => id !== userId); pay([userId]); } },
    get phase() { return phase; }, get until() { return until; }, get presses() { return presses; },
  };
}
