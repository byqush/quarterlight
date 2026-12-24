// Remembers who was refused by the checks of the kernel, so that a cheat stands out from a bad line. Owner: W08.3.
//
// createGuard(s) -> { recent() -> [{ id, name, what, count, at }] } of the last ten minutes, the busiest first.
// what: the reason of server/kernel/room-move.js ('speed', 'wall', 'rise' ...), 'frames' for broken messages, 'flood' for far too many.
//
// Everybody is refused now and then: a line that stood still, a block that appeared where one was walking. Such refusals come alone. Somebody who cheats
// is refused again and again, because the next try is refused as well. So every refusal weighs one, the weight wears off with time, and only somebody who
// gets above PATIENCE is listed, with everything that was counted until then.

const KEEP = 600000, MOST = 200;
const WEAR_MS = 15000;                   // one refusal is forgiven in this time
const PATIENCE = { fly: 2, outside: 2, flood: 0 };         // a line can be late, but it never makes anybody fly
const USUAL = 5;
const SETTLE_MS = 5000;                  // after a broken line the browser and the server have to find each other again

export function createGuard({ k }) {
  const seen = new Map();                // "user what" -> { id, what, count, at, weight, out }
  const settling = new Map();            // user -> until when refusals are the fault of the line

  function note(id, what) {
    const t = k.now();
    if ((settling.get(id) ?? 0) > t && what !== 'flood') return;
    const key = `${id} ${what}`, e = seen.get(key) ?? { id, what, count: 0, at: t, weight: 0, out: false };
    e.weight = Math.max(0, e.weight - (t - e.at) / WEAR_MS) + 1;
    if (e.weight === 1 && !e.out) e.count = 0;             // the ones before are long forgiven
    e.count++;
    e.at = t;
    e.out ||= e.weight > (PATIENCE[what] ?? USUAL);
    seen.delete(key);                    // the one that was heard last stands at the end
    seen.set(key, e);
    if (seen.size > MOST) makeRoom(key);
  }
  /** Somebody who is only suspected goes first: a crowd of guests with one refusal each must not wash away the one who cheats. */
  function makeRoom(newest) {
    for (const [key, e] of seen) if (!e.out && key !== newest) { seen.delete(key); return; }
    seen.delete(seen.keys().next().value);
  }

  k.bus.on('player:refused', ({ player, why, built }) => { if (!built) note(player.id, why); });      // built: blocks were put around them, and they were let out
  k.bus.on('net:strike', ({ user, why }) => note(user.id, /flood/.test(why) ? 'flood' : 'frames'));
  k.bus.on('room:back', ({ player }) => {
    const t = k.now();
    for (const [id, until] of settling) if (until <= t) settling.delete(id);
    settling.set(player.id, t + SETTLE_MS);
  });
  k.bus.on('user:remove', ({ user }) => {
    settling.delete(user.id);
    for (const [key, e] of seen) if (e.id === user.id) seen.delete(key);
  });

  function recent() {
    const from = k.now() - KEEP;
    for (const [key, e] of seen) if (e.at < from) seen.delete(key);
    return [...seen.values()].filter(e => e.out && k.users.get(e.id))
      .map(({ id, what, count, at }) => ({ id, name: k.users.get(id).name, what, count, at }))
      .sort((a, b) => b.count - a.count || b.at - a.at);
  }
  return { recent };
}
