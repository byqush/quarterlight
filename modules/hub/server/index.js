// Five parts, each a file with one entry: create(hub) -> { api?, start? }, hub = { k, inCity(room), cityRooms() }.
// api: members of the service "hub". A part that breaks is reported and left out, the others carry on.
import { SLUG } from '../shared/ids.js';

const PARTS = {
  doors: () => import('./doors.js'),
  voice: () => import('./voice.js'),
  life: () => import('./life.js'),
  rooms: () => import('./rooms.js'),
  below: () => import('./below.js'),
};
let running = [];

export default {
  async setup(k) {
    running = [];
    const service = {
      /** One line for the screens and the tape of the city, at most 64 letters. Only what really happened, and only names accounts has accepted. */
      news() { return false; },
      /** Lets the great sign say something to everybody in the city for a while: say({ text, sub, ms }). */
      say() { return false; },
      /** The door under the coin, if it leads this person to this world now, else null: ownDoorTo(room, userId, worldId) -> Prop. */
      ownDoorTo() { return null; },
    };
    const inCity = room => !!room && room.world.system && room.world.slug === SLUG.city;
    const hub = { k, service, inCity, cityRooms: () => k.rooms.all().filter(inCity) };
    for (const [name, load] of Object.entries(PARTS)) {
      try {
        const part = (await load()).create(hub) ?? {};
        Object.assign(service, part.api);
        running.push([name, part]);
      } catch (err) { k.log.error(`The part "${name}" could not be set up`, err); }
    }
    k.provide('hub', service);
  },
  /** Everything of every module is registered now, services exist. */
  start(k) {
    for (const [name, part] of running) try { part.start?.(); } catch (err) { k.log.error(`The part "${name}" could not start`, err); }
  },
};
