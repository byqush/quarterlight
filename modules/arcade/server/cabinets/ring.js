// Who is asked to come along when somebody begins something that is better with company: the party, and whoever stands near. One card, twenty seconds, one key.
//
//   ask(key, room, by, at, free, card) -> [name]     key: what it is about. at: { x, y, z } of the thing. free(player): may this one be asked right now? card: what the browser is sent
//   invited(key, id)   came(key, id)   no(key, id)   end(key, taken): called off, or somebody else was quicker and taken is the sentence about it   names(key): who has not answered yet   step(now, room) -> [key] where a question ran out
//
// The rules are those of the games of modules/logic (server/rules/ring.js there): whoever let the card run out is asked again the next time, whoever said "Not now"
// has a minute of peace from this person, and after three cards in a row without an answer silence is an answer too.
import { FLAGS } from '../../../../shared/constants.js';

export const RING_MS = 20000;
const NEAR = 15;                         // metres from the thing, or from whoever began
const LATE_MS = 1500;                    // a yes may still be on its way when the card has gone
const REST_MS = 60000, SILENT = 3;

export function createRing(k, message) {
  const open = new Map();                // key -> Map user id -> { room, pair, until }
  const rests = new Map();               // "asker>asked" -> { until, n cards in a row without an answer }

  function silent({ pair }, now) {
    const n = (rests.get(pair)?.n ?? 0) + 1;
    rests.set(pair, n < SILENT ? { until: 0, n } : { until: now + REST_MS, n: 0 });
  }
  function drop(key, id) {
    const all = open.get(key), one = all?.get(id) ?? null;
    all?.delete(id);
    if (all && !all.size) open.delete(key);
    return one;
  }

  return {
    ask(key, room, by, at, free, card) {
      const now = k.now(), party = new Set(k.tryUse('social')?.party?.(by.id)?.members ?? []), accounts = k.tryUse('accounts'), names = [];
      if (rests.size > 400) for (const [pair, r] of rests) if (r.until <= now) rests.delete(pair);
      for (const p of room.players.values()) {
        if (p.id === by.id || p.flags & FLAGS.AWAY || p._lostAt || (open.get(key)?.get(p.id)?.until ?? 0) > now || !free(p)) continue;
        const near = o => Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z) < NEAR;
        if (!party.has(p.id) && !near(at) && !near(by)) continue;
        const pair = `${by.id}>${p.id}`;
        if ((rests.get(pair)?.until ?? 0) > now || accounts?.allows?.(p.id, 'invite', by.id) === false) continue;
        if (!open.has(key)) open.set(key, new Map());
        open.get(key).set(p.id, { room, pair, until: now + RING_MS });
        p.send(message, { ...card, key, by: by.name, seconds: RING_MS / 1000 });
        names.push(p.name);
      }
      return names;
    },
    invited: (key, id) => open.get(key)?.has(id) === true,
    names: key => [...open.get(key) ?? []].filter(([, a]) => a.until > k.now()).map(([id, a]) => a.room.players.get(id)?.name).filter(Boolean),
    came(key, id) {
      drop(key, id);
      for (const pair of rests.keys()) if (pair.endsWith(`>${id}`)) rests.delete(pair);
    },
    no(key, id) { const one = drop(key, id); if (one) rests.set(one.pair, { until: k.now() + REST_MS, n: 0 }); return !!one; },
    end(key, taken = '') {
      for (const [id, one] of open.get(key) ?? []) {
        one.room.players.get(id)?.send(message, { key, off: true, ...(taken ? { taken } : {}) });
        if (!taken) silent(one, k.now());                    // whoever was only slower has not kept silent
      }
      open.delete(key);
    },
    step(now, room) {
      const changed = [];
      for (const [key, all] of open) for (const [id, one] of all) {
        if (one.room !== room) continue;
        const here = one.room.players.has(id);
        if (here && now < one.until) continue;
        if (!one.told) { one.told = true; changed.push(key); }
        if (here && now < one.until + LATE_MS) continue;
        drop(key, id);
        if (here) silent(one, now);
      }
      return changed;
    },
  };
}
