// Six parts, each a file with one entry: create(hunt) -> { start? }. A part that breaks is reported and left out, the others carry on.
//
// hunt = { k, engine, rounds,
//          trials,            Map id -> { riddle, hints(userId) -> [text], next(userId) -> { text, go } , missing() -> sentence or null }: each trial sets its own
//          book,              { all(), get(id) } the traces, filled by traces.js: { id, kind, title, place, text, trial }
//          next(userId, state, trials) -> { text, go, trial }        filled by journal.js
//          inWorld(room, slug) }
import { MSG, SCHEMA } from '../shared/ids.js';
import { createEngine } from './engine.js';
import { createPage } from './page.js';
import { createRounds } from './rounds.js';

const PARTS = {
  traces: () => import('./traces.js'),
  journal: () => import('./journal.js'),
  nerve: () => import('./nerve.js'),
  memory: () => import('./memory.js'),
  craft: () => import('./craft.js'),
  finale: () => import('./finale.js'),
};
let running = [];

export default {
  async setup(k) {
    running = [];
    const engine = createEngine(k), hunt = {
      k, engine, rounds: createRounds(k), trials: new Map(),
      book: { all: () => [], get: () => null },
      next: () => ({ text: '', go: null, trial: null }),
      inWorld: (room, slug) => room.world.system && room.world.slug === slug,
    };
    engine._book({ get: id => hunt.book.get(id) });
    const page = createPage(hunt);
    engine._page(page);
    for (const [name, load] of Object.entries(PARTS)) {
      try { running.push([name, (await load()).create(hunt) ?? {}]); } catch (err) { k.log.error(`The part "${name}" could not be set up`, err); }
    }
    k.net.on(MSG.page, { schema: SCHEMA.page, rate: [20, 10] }, ctx => page(ctx.user.id));
    k.provide('hunt', {
      /** Ids of the quarters somebody holds: 'nerve', 'memory', 'craft', 'fourth'. */
      quarters: engine.quarters,
      /** Somebody found a trace; true when it is new to them. */
      clue: engine.clue,
      /** The High Board: [{ rank, id, name, initials, quarters, finale, at }]. */
      leaders: engine.leaders,
      /** For townsfolk: a friend gives the fourth quarter. person { id, name }, line is engraved. True when it was taken, false when they hold one. */
      gift: engine.giftFromFolk,
      /** Does this player still need the fourth quarter, and know about it? Then a good friend may think of giving theirs. */
      wants: userId => engine.started(userId) && !engine.has(userId, 'fourth'),
    });
  },
  /** Everything of every module is registered now, services exist. */
  start(k) {
    for (const [name, part] of running) try { part.start?.(); } catch (err) { k.log.error(`The part "${name}" could not start`, err); }
  },
};
