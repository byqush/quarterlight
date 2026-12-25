// The parts of the Breakers on the server, each a file with one entry: create(arena) -> { api?, start? }. A part that breaks is reported and left out.
// arena = { k, inYard(room), news, fight, pots, shots, arms, foes, bosses, pit, rings, kit, street }: the api of a part stands there under its name from its creation on.
// Use a later part only inside events and messages, with ?. because it may be missing.
import { BOARD, SLUG } from '../shared/ids.js';

const PARTS = {
  news: () => import('./news.js'),
  fight: () => import('./fight.js'),
  pots: () => import('./pots.js'),
  shots: () => import('./shots.js'),
  arms: () => import('./arms.js'),
  foes: () => import('./foes.js'),
  bosses: () => import('./bosses.js'),
  pit: () => import('./pit.js'),
  rings: () => import('./rings.js'),
  kit: () => import('./kit.js'),
  street: () => import('./street.js'),
};
let running = [];

export default {
  async setup(k) {
    running = [];
    const arena = { k, inYard: room => room.world.system && room.world.slug === SLUG };
    k.scores.define(BOARD.wave, { title: 'The Pit, waves', order: 'high' });
    k.scores.define(BOARD.duel, { title: 'The Ring, wins', order: 'high' });
    k.scores.define(BOARD.press, { title: 'The Press, fastest', order: 'low', format: 'time' });
    k.bus.on('room:open', ({ room }) => { room.data.arenaParts = arena; }, { order: -10 });      // for tests, and for the console
    for (const [name, load] of Object.entries(PARTS)) {
      try { const part = (await load()).create(arena) ?? {}; arena[name] = part.api ?? {}; running.push([name, part]); } catch (err) { k.log.error(`The part "${name}" could not be set up`, err); }
    }
  },
  /** Everything of every module is registered now, services exist. */
  start(k) {
    for (const [name, part] of running) try { part.start?.(); } catch (err) { k.log.error(`The part "${name}" could not start`, err); }
  },
};
