// Four parts, each a file with one entry: create(arcade) -> { api?, start? }. A part that breaks is reported and left out, the others carry on.
//
// arcade = { k, inHall(room), scores, cabinets, prizes, hall }: the last four are what the parts put into api, or null. Look them up when you need them.
import { SLUG } from '../shared/ids.js';

const PARTS = {
  scores: () => import('./scores.js'),
  prizes: () => import('./prizes.js'),
  cabinets: () => import('./cabinets.js'),
  hall: () => import('./hall.js'),
};
let running = [];

export default {
  async setup(k) {
    running = [];
    const arcade = { k, inHall: room => room.world.system && room.world.slug === SLUG, scores: null, prizes: null, cabinets: null, hall: null };
    for (const [name, load] of Object.entries(PARTS)) {
      try {
        const part = (await load()).create(arcade) ?? {};
        arcade[name] = part.api ?? null;
        running.push([name, part]);
      } catch (err) { k.log.error(`The part "${name}" could not be set up`, err); }
    }
    k.provide('arcade', {
      lines: (game, limit) => arcade.scores?.lines(game, limit) ?? [],
      records: limit => arcade.scores?.records(limit) ?? [],
      tickets: userId => arcade.scores?.tickets(userId) ?? 0,
      busy: userId => arcade.cabinets?.plays?.(userId) === true,
    });
  },
  /** Everything of every module is registered now, services exist. */
  start(k) {
    for (const [name, part] of running) try { part.start?.(); } catch (err) { k.log.error(`The part "${name}" could not start`, err); }
  },
};
