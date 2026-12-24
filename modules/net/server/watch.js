// Being with somebody with the eyes only. Owner: W08.4.
//
// createWatch(s) -> {
//   start(watcherId, targetId), stop(watcherId)         for modules such as arenas; the screen of the watcher follows. start throws a sentence when it may not be
//   of(userId) -> [userId]                              who is watching this person
// }
// player._eye of the kernel is the player whose surroundings the snapshots of the watcher go by, null for the own.
//
// Nobody who is watched is watching: whoever looks at a watcher sees what that one sees, so there are no chains and no circles.
// The one who is watched always knows how many there are (net.watched, extra.watched) and can switch it off; extra.unwatched tells the others.
import { EXTRA, MOST } from '../shared/messages.js';

const CLOSED = 'unwatched';              // public field: this person is not to be watched
const GONE = { left: 'has left.', lost: 'did not come back.', kicked: 'was sent out.', banned: 'was sent out.' };

const pause = () => new Promise(done => setImmediate(done));

export function createWatch(s) {
  const { k } = s;
  const eyes = new Map();                // watcher -> { id: the watched, going: true while they travel after that person }
  const told = new Map();                // watched -> the names they were told last
  const crossed = new Set();             // watched people who are between two rooms at this very moment

  const of = userId => { const out = []; for (const [w, e] of eyes) if (e.id === userId) out.push(w); return out; };
  const allowed = id => k.store.get(`user:${id}`, 'watchable', true);
  const tell = (watcherId, id, reason = null) => k.net.toUser(watcherId, 'net.watching', { id, reason });

  /** The one who is watched hears who is with them, when that has changed. */
  function count(id, again = false) {
    const names = of(id).map(s.nameOf).sort((a, b) => a.localeCompare(b)), text = names.join('\n');
    if (!again && (told.get(id) ?? '') === text) return;
    if (names.length) told.set(id, text); else told.delete(id);
    k.rooms.playerOf(id)?.extra({ [EXTRA.watched]: names.length || null });
    k.net.toUser(id, 'net.watched', { count: names.length, names });
  }

  function release(watcherId) {
    const e = eyes.get(watcherId);
    if (!e) return false;
    eyes.delete(watcherId);
    const p = k.rooms.playerOf(watcherId);
    if (p) p._eye = null;
    count(e.id);
    return true;
  }
  /** The server ends it, and says why. */
  function end(watcherId, reason) { if (release(watcherId)) tell(watcherId, null, reason); }

  function look(watcherId, id) {
    const before = eyes.get(watcherId)?.id;
    eyes.set(watcherId, { id, going: false });
    k.rooms.playerOf(watcherId)._eye = k.rooms.playerOf(id);
    if (before && before !== id) count(before);
    count(id);
  }

  /** Why these eyes may not go there, or null. It never says which of the two does not want it. */
  function hurdle(watcherId, id) {
    const p = k.rooms.playerOf(watcherId), q = k.rooms.playerOf(id), name = s.nameOf(id);
    if (!p) return 'You are between worlds right now. Try again in a moment.';
    if (!q || q.room !== p.room) return `${name} is not here any more.`;
    if (s.blocked(watcherId, id) || !allowed(id)) return `${name} cannot be watched right now.`;
    if (eyes.get(watcherId)?.id !== id && of(id).length >= MOST.watchers) return `${name} has ${MOST.watchers} people watching already.`;
    return null;
  }

  /** Returns who is watched in the end: whoever chooses a watcher sees through the same window. */
  function begin(watcherId, targetId) {
    if (watcherId === targetId) k.fail('That is you.');
    const on = eyes.get(targetId)?.id;
    if (on === watcherId) k.fail(`${s.nameOf(targetId)} is watching you, so you cannot watch them.`);
    const id = on ?? targetId, why = hurdle(watcherId, id);
    if (why) k.fail(why);
    const mine = of(watcherId);
    look(watcherId, id);
    for (const w of mine) {                                  // those who watched the new watcher go along
      const no = hurdle(w, id);
      if (no) { end(w, `${s.nameOf(watcherId)} is watching somebody else now.`); continue; }
      look(w, id);
      tell(w, id, `${s.nameOf(watcherId)} is watching ${s.nameOf(id)} now, and so are you.`);
    }
    return id;
  }

  // ── through a door ──────────────────────────────────────────────────────
  /** Why this watcher cannot come along, or null. A world that is closed to them is not named. */
  function barred(w, id, room) {
    const name = s.nameOf(id), here = k.rooms.ofUser(w);
    if (!here || k.rooms.playerOf(w)._lostAt) return `${name} has left.`;
    if (s.blocked(w, id) || k.tryUse('accounts')?.allows?.(id, 'where', w) === false) return `${name} has left.`;
    if (!s.isOpen(here)) return `${name} left the round. You are still in it.`;
    if (!s.mayEnter(w, room)) return `${name} went to a world that is closed to you.`;
    // An unlisted world is for those who have its address, and following would hand it over. The unlisted worlds of the house belong to nobody and are for everybody.
    if (room.world.visibility === 'unlisted' && room.world.ownerId && here.world.id !== room.world.id && k.worlds.role(w, room.world.id) === 'visitor' && !s.close(w, id)) return `${name} went into a world that only opens with its address. Ask them for it.`;
    if (!k.rooms._travel.keep(room, [w])) return `${name} went to ${room.world.name}, and it is full there.`;
    return null;
  }
  async function follow(w, id) {
    const e = eyes.get(w);
    if (!e || e.id !== id || e.going) return;
    e.going = true;
    for (;;) {
      const room = k.rooms.ofUser(id);
      if (eyes.get(w) !== e) return;                         // it is over, or they look at somebody else
      if (!room) { end(w, `${s.nameOf(id)} has left.`); return; }
      if (k.rooms.ofUser(w) === room) break;
      const why = barred(w, id, room);
      if (why) { end(w, why); return; }
      try { await k.rooms.send(w, room.world.id, { instance: room.instance, at: s.copies.spotNear(room, room.world.spawn) }); } catch (err) {
        k.rooms._travel.free(w);
        if (!err.expose) k.log.error(`${s.nameOf(w)} could not follow:`, err);
        if (eyes.get(w) === e) end(w, `You could not follow ${s.nameOf(id)}.`);
        return;
      }
      if (eyes.get(w) !== e) return;
      if (k.rooms.ofUser(w) !== room && k.rooms.ofUser(id) === room) { end(w, `You could not follow ${s.nameOf(id)}.`); return; }
    }
    look(w, id);
    count(id, true);
    tell(w, id);
  }

  k.bus.on('room:leave', ({ player, reason }) => {
    const { id } = player, own = eyes.get(id);
    if (own && !(own.going && reason === 'travel')) { if (own.going) end(id, null); else release(id); }
    const watchers = of(id);
    if (!watchers.length) return;
    if (reason === 'travel') {                               // they arrive somewhere else in the same breath: 'room:join' goes on from here
      crossed.add(id);
      for (const w of watchers) { const p = k.rooms.playerOf(w); if (p) p._eye = null; }
      return;
    }
    for (const w of watchers) end(w, reason === 'closed' ? 'This place has closed.' : `${s.nameOf(id)} ${GONE[reason] ?? 'has left.'}`);
  });
  k.bus.on('room:join', ({ player }) => {
    const { id } = player;
    if (!allowed(id)) player.extra({ [CLOSED]: true });
    if (!crossed.delete(id)) return;
    told.delete(id);
    const watchers = of(id);
    (async () => {
      for (const w of watchers) { await pause(); await follow(w, id); }        // one after another: an arrival costs the server a few milliseconds
    })().catch(err => k.log.error('following through a door:', err));
  });

  // ── lines that break ────────────────────────────────────────────────────
  // A watcher who is gone does not count. Their page asks again when it is back. Somebody who is watched stays in the picture until their place is given away.
  k.bus.on('room:lost', ({ player }) => { release(player.id); });
  k.bus.on('room:back', ({ player }) => { if (of(player.id).length) count(player.id, true); });

  // ── those who do not want it ────────────────────────────────────────────
  k.bus.on('accounts:block', ({ userId, otherId, on }) => {
    if (!on) return;
    for (const [w, id] of [[userId, otherId], [otherId, userId]]) if (eyes.get(w)?.id === id && s.blocked(w, id)) end(w, `${s.nameOf(id)} cannot be watched right now.`);
  });
  s.on('net.watchable', ({ user }, { on }) => {
    k.store.set(`user:${user.id}`, 'watchable', on);
    k.rooms.playerOf(user.id)?.extra({ [CLOSED]: on ? null : true });
    if (!on) for (const w of of(user.id)) end(w, `${user.name} cannot be watched right now.`);
    return {};
  });

  s.on('net.watch', ({ user }, { id }) => ({ id: begin(user.id, id) }));
  s.on('net.unwatch', ({ user }) => { release(user.id); return {}; });

  return {
    start(watcherId, targetId) { tell(watcherId, begin(watcherId, targetId)); },
    stop: watcherId => end(watcherId, null),
    of,
  };
}
