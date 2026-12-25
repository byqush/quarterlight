// What every part gets, as `folk`. The other parts hang on it too: folk.street, folk.talk, folk.pets, folk.life, folk.favours, folk.raid. Frozen: ask the lead.
import { CITY, HOUSE, MSG, SCHEMA } from '../shared/ids.js';

/** 'one minute', '4 minutes': never less than one, because something is still to wait for. */
export const minutes = ms => { const n = Math.max(1, Math.ceil(ms / 60000)); return n === 1 ? 'one minute' : `${n} minutes`; };

export function createCommon(k) {
  const dry = new Map();                                                     // user -> the day on which the economy paid less than it was asked for
  const folk = {
    k,
    isCity: room => Boolean(room?.world.system) && room.world.slug === CITY,
    /** Every open copy of the city. */
    cities() { const w = k.worlds.bySlug(CITY); return w ? k.rooms.byWorld(w.id) : []; },

    /** Registers a message of ids.js: on('talk', (ctx, d) => ..., { rate, room, role }). The schema comes from SCHEMA. */
    on: (name, fn, opts = {}) => k.net.on(MSG[name], { schema: SCHEMA[name], rate: [10, 5], ...opts }, fn),

    /** A mark of a world as { x, y, z, yaw (of a prop there), data } or null. 'tram-stop#2' is the third of several. */
    mark(world, name) {
      const [id, n = 0] = name.split('#'), m = world.marks?.[id]?.[Number(n)];
      return m ? { x: m.x, y: m.y, z: m.z, yaw: m.data?.yaw ?? 0, data: m.data ?? {} } : null;
    },
    /** Puts a prop of ours into the city, never saved. Nothing happens when the type is not registered. */
    place(room, type, { x, y, z, yaw = 0 }, data) {
      return k.reg.props.has(type) ? room.props.add({ type, x, y, z, yaw, by: HOUSE, data }, { save: false }) : null;
    },

    /** One small saved record per player and part, for example folk.memory(id, 'talk', {}). Write it back with remember. Never a guest's loss: guests are saved, too. */
    memory: (userId, part, fallback) => structuredClone(k.store.get(`user:${userId}`, part, fallback)),
    remember: (userId, part, value) => k.store.set(`user:${userId}`, part, value),

    /** The day as people here count it, '2026-12-24', by the clock of this computer. */
    today() { const d = new Date(k.now()), two = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; },

    /** Pays a player through the economy with its daily caps. key: pays once, ever. Answers the coins that arrived. */
    pay(userId, coins, reason, key) {
      if (!(coins > 0)) return 0;
      try {
        const got = k.tryUse('economy')?.reward(userId, { coins }, reason, `folk:${key}`);
        if (got?.capped) dry.set(userId, folk.today());
        return got?.coins ?? 0;
      } catch (err) { k.log.error('A reward could not be paid', err); return 0; }
    },
    /** Coins the townsfolk can still pay this player today. payLeft of the economy knows it exactly; without it one knows it from the first pay that came out too small. */
    payLeft: userId => k.tryUse('economy')?.payLeft?.(userId, 'folk') ?? (dry.get(userId) === folk.today() ? 0 : Infinity),
    /** True while a module runs. */
    has: id => k.modules.list().some(m => m.id === id && m.on),
    dist: (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z),
  };
  return folk;
}
