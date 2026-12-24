// Lines that break and come back: a lost player keeps the place for a while, and is let in again as the same body.
//
// createLines(kernel, r) belongs to rooms.js; r holds what the files about rooms share. Events on the bus: 'room:lost' { room, player, until }, 'room:back' { room, player }.
//
// A page that opened its line with /ws?asks=1 asks with 'resume' after a break and says what it still holds. It gets the answer { way }:
//   'back'    it is the same room. 'world.back' follows, with everything 'world.enter' has, then only the chunks that are different, then 'world.ready'
//   'enter'   it is another room, or the page may not be right about it: 'world.enter' follows, as after a journey
// Everybody else (tools, tests, old pages) is let in without asking, with 'world.enter'.
import { MAX_SIZE, MODES, ROLES } from '../../shared/constants.js';
import { Stream, readSums } from './room-stream.js';
import { CLOSE } from './net.js';

export const HOLD_MS = 30000;            // a lost player keeps the place for this long
const KEEP_EVERY = 10;                   // seconds between two notes on the disk where somebody stands, for the case of a power cut
const KEEP_FROM = 2;                     // metres; whoever stayed closer than this to the last note needs no new one
const EXACT = 0.05;                      // metres between two places that are the same
const FAR_REPORTS = 100;                 // the check of steps shall go by the time that passed, not by the number of reports that got lost
const SUMS = Math.ceil(MAX_SIZE[0] * MAX_SIZE[1] * MAX_SIZE[2] * 4 / 3) * 4;         // letters for four bytes per chunk of the largest world

const RESUME = {
  room: 'string:3..110', role: 'string:1..20', size: { list: 'int:1..64', min: 3, max: 3 }, netId: 'int:0..65535', warp: 'int:0..65535',
  at: 'vec3', yaw: 'num:-7..7', mode: MODES, sums: `string:4..${SUMS}`,
};

export function createLines(kernel, r) {
  const { net, bus, store, log } = kernel;
  const asking = new Map();              // user id -> question of a page that is just being let in again
  const kept = new WeakMap();            // player -> the place that is on the disk
  let turn = 0;

  /** Tells a person about the room: everything from scratch, or what is different for a page that asked. */
  function admit(p) {
    const { room } = p, q = asking.get(p.id);
    if (q) { adopt(p, q); return; }
    p._warp = room.nextWarp(p.id);
    p._seq = -1;
    p._edits.clear();                                        // a page that begins anew counts its edits anew
    p._move.reset();
    p._stream = new Stream(room, p);
    net._setRoom(p.id, room);
    p.send('world.enter', room.welcome(p, p._stream.count));
  }
  function wake(p) {
    const lost = p._lostAt > 0;
    p.vx = p.vy = p.vz = 0;
    p._lostAt = 0;
    p.flags = 0;
    p._remember();
    p._touch();
    return () => { if (lost) bus.emit('room:back', { room: p.room, player: p }); };      // after the page knows the room again: modules send it more from here
  }
  /** The same body again: after a lost connection, or because the rights in this world have changed. */
  function readmit(p, at) {
    if (at) [p.x, p.y, p.z, p.yaw] = at;
    const tell = wake(p);
    admit(p);
    tell();
  }

  // ── a page that still has its world ─────────────────────────────────────
  /** Sends what a page that knows the room needs. The number of its last teleport stays, unless the body is not where the page has it. */
  function catchUp(p, q, moved) {
    const { room } = p;
    if (moved) p._warp = room.nextWarp(p.id);
    p._move.reset();
    p._stream = new Stream(room, p, q.known);
    net._setRoom(p.id, room);
    p.send('world.back', room.welcome(p, p._stream.count));
  }
  /** The body is still here. */
  function takeBack(p, q) {
    const moved = !follow(p, q);
    if (!moved) [p.x, p.y, p.z, p.yaw] = [...q.at, q.yaw];
    const tell = wake(p);
    catchUp(p, q, moved);
    tell();
  }
  /** The server was started again, or the place was given away: a new body that takes the numbers of the old one, so the page need not exchange it. */
  function adopt(p, q) {
    const { room } = p, taken = room.ents.byNet.has(q.netId) || room.list.some(o => o !== p && o.netId === q.netId);
    if (q.netId && !taken) p.netId = p._view.netId = q.netId;
    p._warp = q.warp;
    room._warps.set(p.id, q.warp);
    catchUp(p, q, !near(p, q.at));
  }
  const near = (p, [x, y, z]) => Math.hypot(p.x - x, p.y - y, p.z - z) <= EXACT;

  /** May the body stand where the page has it? It may have walked on for some seconds before anybody knew that the line was gone. */
  function follow(p, q) {
    const { room } = p, [x, y, z] = q.at;
    if (p._warp !== q.warp || y < room.world.rules.voidY) return false;                   // it was moved while nobody could tell the page
    if (near(p, q.at)) return true;
    if (p._move.check({ x, y, z, mode: q.mode }, FAR_REPORTS) === null) return true;
    const spot = r.travel.spotFor(room, p.user, q.at);
    return !!spot && near({ x: spot[0], y: spot[1], z: spot[2] }, q.at);
  }
  /** The place somebody had in this world, as far as it is known. */
  function lastSpot(room, user) {
    const saved = store.get(`user:${user.id}`, 'place', null), at = r.places.get(user.id)?.get(room.world.id) ?? (saved?.world === room.world.id ? saved.at : null);
    const free = at && room.roomAt(at[0], at[1], at[2]);
    return free ? [...free, at[3]] : null;
  }

  /** Reads the rest of a question. Without an answer the page has another idea of this room than we do, and begins anew. */
  function agrees(room, user, q) {
    if (room.key !== q.room || kernel.worlds.role(user.id, room.world.id) !== q.role || room.world.size.some((n, i) => n !== q.size[i])) return false;
    q.known = readSums(q.sums, room.voxels.count);
    return q.known !== null;
  }

  net.on('resume', { schema: RESUME, rate: [12, 10] }, async ({ user }, q) => {
    const cut = q.room.lastIndexOf(':'), there = r.playerOf(user.id);
    let room = there?.room;
    if (!there) room = await r.travel.route(user, q.room.slice(0, cut), q.room.slice(cut + 1));
    const same = agrees(room, user, q);
    return net._answerThen({ way: same ? 'back' : 'enter', ...(!kernel.worlds.get(q.room.slice(0, cut)) && { gone: true }) }, () => {      // gone: the world was taken down meanwhile, and its people were sent home
      if (room.closed) { r.goHome(user.id); return; }
      const p = r.playerOf(user.id);
      if (p) { if (same && p.room === room) takeBack(p, q); else readmit(p); return; }
      if (same) asking.set(user.id, q);
      try { r.join(room, user, r.travel.spotFor(room, user, q.at) ?? lastSpot(room, user)); } finally { asking.delete(user.id); }
    });
  });

  // ── lines that break ────────────────────────────────────────────────────
  function lose(p) {
    p._lose();
    bus.emit('room:lost', { room: p.room, player: p, until: p._lostAt + HOLD_MS });
  }
  function disconnected(userId, code) {
    r.travel.forget(userId);
    const p = r.playerOf(userId);
    if (!p) return;
    if (code === CLOSE.KICKED) r.leave(p, 'kicked');
    else if (code === 1000 || code === CLOSE.GOING_AWAY) r.leave(p, 'left');      // the page was closed on purpose
    else if (!p._lostAt) lose(p);
  }
  function reconnected(userId) {
    const p = r.playerOf(userId);
    if (!p) return;
    if (!p._lostAt) lose(p);                                 // a second tab took over, or this page noticed the break before we did: it will say itself where it wants to go
    else if (!net._asks(userId)) readmit(p);
  }

  /** Once a second: places that nobody came back to are given away, and where people stand is written down. */
  function sweep(t) {
    turn++;
    for (const room of [...r.rooms.values()]) for (const p of room.list.slice()) {
      if (p._lostAt && t - p._lostAt > HOLD_MS) r.leave(p, 'lost');
      else if ((turn + p.netId) % KEEP_EVERY === 0) keep(p);
    }
  }
  function keep(p) {
    const old = kept.get(p);
    if (old && Math.hypot(old[0] - p.x, old[1] - p.y, old[2] - p.z) < KEEP_FROM) return;
    const at = [p.x, p.y, p.z, p.yaw];
    kept.set(p, at);
    try { kernel.db._brief(() => store.set(`user:${p.id}`, 'place', { world: p.room.world.id, at })); } catch (err) { log.error('last place:', err); }
  }

  return { admit, readmit, disconnected, reconnected, sweep };
}
