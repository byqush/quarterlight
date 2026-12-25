// Five parts, each a file with one entry: create(race) -> { api?, start? }. A part that breaks is reported and left out, the others carry on. Owner: L14, frozen.
import { createTools } from './lib.js';

const PARTS = {                                        // in this order: carts first, because everybody uses them
  carts: () => import('./carts.js'),
  garage: () => import('./garage.js'),
  control: () => import('./control.js'),
  mile: () => import('./mile.js'),
  kit: () => import('./kit.js'),
};
let running = [];

export default {
  async setup(k) {
    running = [];
    const race = createTools(k);
    for (const [name, load] of Object.entries(PARTS)) {
      try {
        const part = (await load()).create(race) ?? {};
        race[name] = part.api ?? {};
        running.push([name, part]);
      } catch (err) { k.log.error(`The part "${name}" could not be set up`, err); }
    }
    k.provide('race', {
      /** A cart for anybody's world: vehicle(room, 'cart' or a body such as 'bumper', { x, y, z, yaw }, owner id or null) -> Ent. */
      vehicle: (room, type, at, owner = null) => race.carts.vehicle(room, type, at, owner),
      /** The house tracks: [{ id, title, length, laps, medals }]. */
      tracks: () => race.houseTracks(),
      /** Stands on the grid or drives right now. */
      busy: userId => race.control?.races?.busy(userId) === true,
    });
  },
  /** Everything of every module is registered now, services exist. */
  start(k) {
    for (const [name, part] of running) try { part.start?.(); } catch (err) { k.log.error(`The part "${name}" could not start`, err); }
  },
};
