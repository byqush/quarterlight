// Who is asked to go down along with somebody: the party, and whoever stands near. One card, twenty seconds, one key.
//
//   ask(key, room, by, at, free) -> Set of user ids     key: what it is about. at: { x, y, z } where it began. free(player): may this one be asked right now?
//   invited(key, id)   came(key, id)   no(key, id)   end(key): too late, or called off   step(now, room)
//
// The rules are those of the games of modules/logic (server/rules/ring.js there): whoever let the card run out is asked again the next time, whoever said "Not now"
// has a minute of peace from this person, and after three cards in a row without an answer silence is an answer too.
import { FLAGS } from '../../../shared/constants.js';

const RING_MS = 20000;
const NEAR = 15;                         // metres from where it began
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
    ask(key, room, by, at, free) {
      const now = k.now(), party = new Set(k.tryUse('social')?.party?.(by.id)?.members ?? []), accounts = k.tryUse('accounts'), asked = new Set();
      if (rests.size > 400) for (const [pair, r] of rests) if (r.until <= now) rests.delete(pair);
      for (const p of room.players.values()) {
        if (p.id === by.id || p.flags & FLAGS.AWAY || p._lostAt || (open.get(key)?.get(p.id)?.until ?? 0) > now || !free(p)) continue;
        if (!party.has(p.id) && Math.hypot(p.x - at.x, p.y - at.y, p.z - at.z) >= NEAR) continue;
        const pair = `${by.id}>${p.id}`;
        if ((rests.get(pair)?.until ?? 0) > now || accounts?.allows?.(p.id, 'invite', by.id) === false) continue;
        if (!open.has(key)) open.set(key, new Map());
        open.get(key).set(p.id, { room, pair, until: now + RING_MS });
        p.send(message, { key, by: by.name, seconds: RING_MS / 1000 });
        asked.add(p.id);
      }
      return asked;
    },
    invited: (key, id) => open.get(key)?.has(id) === true,
    came(key, id) {
      drop(key, id);
      for (const pair of rests.keys()) if (pair.endsWith(`>${id}`)) rests.delete(pair);
    },
    no(key, id) { const one = drop(key, id); if (one) rests.set(one.pair, { until: k.now() + REST_MS, n: 0 }); },
    end(key) {
      for (const [id, one] of open.get(key) ?? []) { one.room.players.get(id)?.send(message, { key, off: true }); silent(one, k.now()); }
      open.delete(key);
    },
    step(now, room) {
      for (const [key, all] of open) for (const [id, one] of all) {
        if (one.room !== room) continue;
        const here = room.players.has(id);
        if (here && now < one.until + LATE_MS) continue;
        drop(key, id);
        if (here) silent(one, now);
      }
    },
  };
}
