// The best run of every person on every track: its time, its splits and its way. Written down by the server while they drive, kept under that person,
// and sent to nobody else. Owner: W14.4.
//
// The time is kept as 'run:<key>', the way, which is long, as 'way:<key>'. key: the id of a house track, or '<world id>:<track id>' for a road of a builder.
import { MSG } from '../../shared/ids.js';
import { LONGEST_WAY, STEP, layoutOf, packPath } from '../../shared/defs/control.js';

const BUILT = 12;                            // roads of builders one person keeps a ghost for; the oldest goes first

export function createGhosts(k) {
  const scope = userId => `user:${userId}`, keyOf = g => (g.track.house ? g.track.id : `${g.room.world.id}:${g.track.id}`);

  /** { ms, splits, keys } of the best run on this layout, or null. keys: the names of the splits, see shared/places.js. */
  function best(userId, g) {
    const run = k.store.get(scope(userId), `run:${keyOf(g)}`, null);
    return run?.layout === layoutOf(g.track) ? run : null;
  }

  /** Writes down where a cart was at every full STEP since GO. rec: { way: [], n }, e: a movement as cart:move tells it. */
  function record(rec, cart, startAt, { from, to, since, now }) {
    while (rec.n < LONGEST_WAY) {
      const t = startAt + rec.n * STEP;
      if (t > now) return;
      const f = now > since ? Math.min(1, Math.max(0, (t - since) / (now - since))) : 1;
      rec.way.push(from.x + (to.x - from.x) * f, from.y + (to.y - from.y) * f, from.z + (to.z - from.z) * f, cart.qx, cart.qy, cart.qz, cart.qw);
      rec.n++;
    }
  }

  function keep(userId, g, { ms, splits, keys, rec }) {
    const key = keyOf(g), at = k.now();
    k.db.tx(() => {
      k.store.set(scope(userId), `run:${key}`, { layout: layoutOf(g.track), ms, splits, keys, at });
      if (rec.n >= 2 && rec.n < LONGEST_WAY) k.store.set(scope(userId), `way:${key}`, { step: STEP, path: packPath(rec.way) });
      else k.store.del(scope(userId), `way:${key}`);
      if (g.track.house) return;
      const kept = Object.entries(k.store.all(scope(userId))).filter(([name]) => name.startsWith('run:') && name.includes(':', 4)).sort((a, b) => b[1].at - a[1].at);
      for (const [name] of kept.slice(BUILT)) { k.store.del(scope(userId), name); k.store.del(scope(userId), `way:${name.slice(4)}`); }
    });
  }

  /** Sends a person their own best run, unless the page has it already. sent: Map key -> ms, lives as long as the body in the room. */
  function show(player, g, run) {
    const sent = player.data.raceGhosts ??= new Map(), key = keyOf(g);
    if (!run || sent.get(key) === run.ms) return;
    const way = k.store.get(scope(player.id), `way:${key}`, null);
    if (!way) return;
    sent.set(key, run.ms);
    player.send(MSG.ghost, { track: g.track.id, step: way.step, path: way.path });
  }
  /** A page that came back after a broken line may be a new one, with nothing in it. */
  function forget(player) { player.data.raceGhosts?.clear(); }

  return { best, record, keep, show, forget };
}
