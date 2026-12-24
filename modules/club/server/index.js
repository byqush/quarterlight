// Four parts, each a file with one entry: create({ k, inFloat }) -> { start? }. A part that breaks is reported and left out, the others carry on.
import { SLUG } from '../shared/ids.js';

const PARTS = {
  float: () => import('./float.js'),
  records: () => import('./records.js'),
  lanes: () => import('./lanes.js'),
  make: () => import('./make.js'),
};
let running = [];

export default {
  async setup(k) {
    running = [];
    const club = { k, inFloat: room => room.world.system && room.world.slug === SLUG };
    for (const [name, load] of Object.entries(PARTS)) {
      try { running.push([name, (await load()).create(club) ?? {}]); } catch (err) { k.log.error(`The part "${name}" could not be set up`, err); }
    }
  },
  /** Everything of every module is registered now, services exist. */
  start(k) {
    for (const [name, part] of running) try { part.start?.(); } catch (err) { k.log.error(`The part "${name}" could not start`, err); }
  },
};
