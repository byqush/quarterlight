// Six parts, each a file with one entry: create(folk) -> its own small API, with start() if it needs one. A part that breaks is reported and left out,
// the others carry on: ask for another part as folk.<name>?.<call>?.() and only inside handlers. What every part gets is described in common.js.
import { POINTS } from '../shared/favours.js';
import { CLOSE } from '../shared/ids.js';
import { createCommon } from './common.js';

const PARTS = {
  street: () => import('./street.js'),         // W19.1 where everybody is
  talk: () => import('./talk.js'),             // W19.2 what they say and remember
  pets: () => import('./pets.js'),             // W19.3 companions
  life: () => import('./life.js'),             // W19.4 pigeons and grain
  favours: () => import('./favours.js'),       // W19.4 favours and quests
  raid: () => import('./raid.js'),             // W19.5 the Collectors
};

export default {
  async setup(k) {
    const folk = this.folk = createCommon(k), names = Object.keys(PARTS), files = await Promise.allSettled(names.map(name => PARTS[name]()));
    names.forEach((name, i) => {
      try {
        if (files[i].status === 'rejected') throw files[i].reason;
        folk[name] = files[i].value.create(folk) ?? {};
      } catch (err) { folk[name] = null; k.log.error(`The part "${name}" could not be set up`, err); }
    });

    k.provide('folk', {
      /** Puts another person somewhere: { id, name, trade, recipe, world: slug, mark or at: [x, y, z, yaw], lines: [text], talk?(ctx) }. Returns an Off. */
      person: def => folk.talk?.person?.(def),
      /** 0 to 100. From 70 on somebody is a close friend; that takes days of talk, favours and gifts. */
      friendship: (userId, personId) => folk.talk?.friendship?.(userId, personId) ?? 0,
      /** How many favours it still takes until they are close friends, 0 when they are. */
      left: (userId, personId) => Math.ceil(Math.max(0, CLOSE - (folk.talk?.friendship?.(userId, personId) ?? 0)) / POINTS),
      /** The favour that comes next for somebody: { kind: 'open' | 'ask' | 'talk', who, title, where }, see server/favours.js. null without favours. */
      next: userId => folk.favours?.next?.(userId) ?? null,
      /** One more thing a townsperson can be spoken to about: { id, who, label, when(userId) -> bool, run({ userId, player }) -> text or { text, mood, note } }. Returns an Off. */
      topic: def => folk.talk?.topic?.(def),
      /** A favour of another squad, in the shape of shared/favours.js. Call it in start(). */
      quest: def => folk.favours?.quest?.(def),
      /** Something was done that a favour may be waiting for. mark: what it was done with, for favours that want different ones. */
      progress: (userId, key, n = 1, mark = null) => folk.favours?.progress?.(userId, key, n, mark),
      /** The raid that is running in the city, or null: { id, phase, meters: number still on doors } */
      raid: () => folk.raid?.now?.() ?? null,
    });
  },
  /** Everything of every module is registered now, services exist. */
  start(k) {
    for (const name of Object.keys(PARTS)) try { this.folk[name]?.start?.(); } catch (err) { k.log.error(`The part "${name}" could not start`, err); }
  },
};
