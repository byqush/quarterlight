// Race control: who is asked, what a racer is told, what a finish is worth, and the tables of records. The race itself is in control/races.js, ghosts in control/ghosts.js. Owner: W14.4.
import { MSG, PROP, RULES, SCHEMA, STATE, boardOf } from '../shared/ids.js';
import { medalOf } from '../shared/track.js';
import { MEDALS, MEDAL_NAMES, PAYS, layoutOf, payFor } from '../shared/defs/control.js';
import { TITLES, houseTracks } from '../shared/defs/tracks.js';
import { BOARDS, G } from '../shared/site.js';
import { FLAGS } from '../../../shared/constants.js';
import { createGhosts } from './control/ghosts.js';
import { createRaces } from './control/races.js';

const TOP = 10, SHOWN = 5, KEPT = 50;        // lines in the panel, on the table in the world, in the book of a world somebody built
const COUNTS_FROM = 200;                     // metres a road of a builder must have before a finish on it is news for the rest of the platform
const NOT_AGAIN = 60000;                     // ms after a no in which the same person does not ask again

export function create(race) {
  const { k } = race, ghosts = createGhosts(k), said = new Map(), missed = new Map();       // "by>to" -> when they said no; user id -> a result that found nobody
  for (const [id, title] of Object.entries(TITLES)) k.scores.define(boardOf(id), { title, order: 'low', format: 'time' });

  // ── asking people ───────────────────────────────────────────────────────
  /** Everybody near the one who starts, everybody in this world who sits in a cart, and their party wherever it is. Nobody who drives already, is away, has just said no, or does not want to be asked by this person. */
  function ask(room, player, track) {
    const ids = new Set(), accounts = k.tryUse('accounts'), now = k.now();
    for (const p of room.players.values()) if (!(p.flags & FLAGS.AWAY) && (race.carts.of(p) || Math.hypot(p.x - player.x, p.y - player.y, p.z - player.z) <= RULES.near)) ids.add(p.id);
    for (const id of k.tryUse('social')?.party?.(player.id)?.members ?? []) if (k.users.isOnline(id) && (room.players.has(id) || mayCome(room, player.id, id))) ids.add(id);
    ids.delete(player.id);
    for (const [key, at] of said) if (now - at > NOT_AGAIN) said.delete(key);
    return [...ids].filter(id => !races.busy(id) && !said.has(`${player.id}>${id}`) && !accounts?.blocked?.(player.id, id));
  }
  /** A private world opens only for those whom its builders may bring along. */
  function mayCome(room, hostId, guestId) {
    const guest = k.users.get(guestId), worlds = k.tryUse('worlds');
    if (!guest || room.instance && !/^main(-\d+)?$/.test(room.instance)) return false;
    return k.worlds.can(guest, room.world, 'visit') || (!!worlds?.bring && worlds.bring(room.world.id, hostId, guestId) === null);
  }
  const card = (g, until) => ({ race: g.id, track: g.track.id, title: g.track.title, by: g.by, name: k.users.get(g.by)?.name ?? '', until });
  function invite(g, player, ids) { k.net.toUsers(ids, MSG.ask, card(g, g.openUntil)); }
  /** Takes the cards back: until lies in the past. */
  function withdraw(g, ids) { k.net.toUsers(ids, MSG.ask, card(g, 0)); }

  async function travel(g, user) {
    const { room } = g, net = k.tryUse('net');
    if (net?.gather) {
      const { moved, left } = await net.gather([user.id], room.world.id, { instance: room.instance });
      if (!moved.includes(user.id)) k.fail(left[0]?.reason ?? `The way to ${room.world.name} is blocked right now. Try again in a moment.`);
    } else await k.rooms.send(user.id, room.world.id, { instance: room.instance });
    if (!room.players.has(user.id)) k.fail(`There was no place left beside them, so you are in another copy of ${room.world.name}. You can start a race here too.`);
  }

  // ── what a racer is told ────────────────────────────────────────────────
  const view = ({ race: g, run, best }) => ({
    race: g.id, track: g.track.id, startAt: run.startAt, lap: run.lap, laps: g.track.laps, gate: run.gate, branch: run.branch, gates: g.track.gates.length,
    splits: run.splits, best: best?.ms ?? 0, against: best?.splits ?? [], helped: run.helped, falls: run.falls,
  });
  function seated(g, r, player) {
    r.best = ghosts.best(r.id, g);
    ghosts.show(player, g, r.best);
    player.data.raceTrack = g.track.id;                                                  // see near(): "again" works from the finish, for guests of a race as well
    player.send(MSG.run, view(r));
  }
  const tellRacer = (player, r) => player.send(MSG.run, view(r));
  /** For the other parts: something about this run has changed. */
  function tell(player) { const r = races.racerOf(player); if (r?.run && !r.ms) tellRacer(player, r); }

  // ── the finish ──────────────────────────────────────────────────────────
  function finished(g, r) {
    const { track, count } = g, { ms, place, id, run } = r;
    if (!k.users.get(id)) return;
    const medal = medalOf(track, ms), before = r.best?.ms ?? 0, meta = { place, count, medal };
    const { best, rank } = track.house ? k.scores.submit(boardOf(track.id), id, ms, meta) : note(g, id, ms);
    if (!before || ms < before) ghosts.keep(id, g, { ms, splits: run.splits, rec: r.rec });
    const coins = track.house ? pay(g, r, medal) : 0;
    const result = { race: g.id, track: track.id, ms, place, count, best: !before || ms < before, before, rank, medal, splits: run.splits, helped: run.helped, coins };
    if (!k.net.toUser(id, MSG.done, result)) missed.set(id, result);
    k.metrics.count(`race.finish.${track.house ? track.id : 'built'}`);
    if (best && rank <= SHOWN) publishTop(g.room.world, track);
    if (track.house || track.length * track.laps >= COUNTS_FROM) k.bus.emit('race:finish', { userId: id, track: track.id, ms, place, count });
    if (track.house && track.id === 'mile') k.bus.emit('race:mile', { userId: id, ms, place, helped: run.helped, stops: run.stops });
  }

  /** Coming in, everybody beaten, and once in a lifetime every medal. Gold pays what the lesser ones would have paid as well. */
  function pay(g, r, medal) {
    const economy = k.tryUse('economy'), { id } = g.track;
    if (!economy?.reward) return 0;
    const give = fn => { try { return fn()?.coins ?? 0; } catch (err) { k.log.error('A race could not be paid:', err); return 0; } };
    const drove = give(() => economy.reward(r.id, { coins: payFor(id, r.place, g.count) }, g.count > 1 && r.place === 1 ? `Won ${g.track.title}` : `Drove ${g.track.title}`, `race:${id}:${g.id}:${r.id}`));
    if (!medal) return drove;
    // The note that a medal is paid and its coins go into the book together: when one of them fails, the next medal time pays both.
    return drove + give(() => k.db.tx(() => {
      const won = MEDALS.slice(MEDALS.indexOf(medal)).filter(m => k.store.claim(`user:${r.id}`, `medal:${id}:${m}`, k.now()));
      return won.length ? economy.reward(r.id, { coins: won.reduce((n, m) => n + PAYS.medal[m], 0), once: true }, `${MEDAL_NAMES[medal]} on ${g.track.title}`, `race:medal:${id}:${medal}:${r.id}`) : null;
    }));
  }

  // ── records ─────────────────────────────────────────────────────────────
  // House tracks use the scores of the kernel. Roads of builders have a book that lies with their world and goes with it, new for every new layout.
  const bookOf = (world, track) => { const b = k.store.get(`world:${world.id}`, `times:${track.id}`, null); return b?.layout === layoutOf(track) ? b.list.filter(e => k.users.get(e.userId)) : []; };
  function note({ room, track }, userId, ms) {
    const list = bookOf(room.world, track), old = list.find(e => e.userId === userId), best = !old || ms < old.ms;
    const next = best ? [...list.filter(e => e !== old), { userId, ms, at: k.now() }].sort((a, b) => a.ms - b.ms || a.at - b.at) : list;
    if (best) k.store.set(`world:${room.world.id}`, `times:${track.id}`, { layout: layoutOf(track), list: next.slice(0, KEPT) });
    return { best, rank: next.findIndex(e => e.userId === userId) + 1 };
  }
  function linesOf(world, track, limit) {
    if (track.house) return k.scores.top(boardOf(track.id), limit).map(({ rank, name, initials, score }) => ({ rank, name, initials, ms: score }));
    return bookOf(world, track).slice(0, limit).map(({ userId, ms }, i) => { const u = k.users.get(userId); return { rank: i + 1, name: u.name, initials: u.initials, ms }; });
  }
  function publishTop(world, track, only = null) {
    const top = linesOf(world, track, SHOWN);
    for (const room of only ? [only] : k.rooms.byWorld(world.id)) room.state.set(STATE.top(track.id), top.length ? top : null);
  }
  function mineOn(world, track, userId) {
    if (!track.house) { const list = bookOf(world, track), i = list.findIndex(e => e.userId === userId); return i < 0 ? null : { rank: i + 1, ms: list[i].ms, medal: '' }; }
    const rank = k.scores.rank(boardOf(track.id), userId);
    if (!rank) return null;
    const { ms } = linesOf(world, track, rank).at(-1);
    return { rank, ms, medal: medalOf(track, ms) };
  }

  const chutes = () => k.rooms.all().filter(race.inChutes);
  const again = userId => {                    // a name on a table has changed, or is gone
    const [room] = chutes();
    if (room) for (const track of houseTracks().tracks.values()) if (!userId || k.scores.rank(boardOf(track.id), userId)) publishTop(room.world, track);
  };
  k.bus.on('user:update', ({ user, patch }) => { if ('name' in patch || 'initials' in patch) again(user.id); });
  k.bus.on('user:remove', ({ user }) => {
    missed.delete(user.id);
    k.after(500, () => again(null));
  });

  const races = createRaces(race, { ask, near, invite, withdraw, travel, seated, tell: tellRacer, record: ghosts.record, finished, forget: ghosts.forget });

  // ── what people ask ─────────────────────────────────────────────────────
  /** On a road somebody built one starts where it begins, so that a race is no way through a wall. Whoever has just come in there may go again from the finish. */
  function near(room, player, track) {
    if (track.house) return true;
    const g = track.gates[0];
    return player.data.raceTrack === track.id || Math.hypot(player.x - g.x, player.y - g.y, player.z - g.z) <= RULES.near;
  }
  function open(room, player, trackId) {
    const track = race.track(room, trackId);
    if (track && !near(room, player, track)) k.fail('That start is too far away. Go there first.');
    const g = races.open(room, player, trackId);
    if (!track.house) publishTop(room.world, track, room);                               // the road may be another one since the last race
    return { race: g.id };
  }
  k.net.on(MSG.open, { schema: SCHEMA.open, rate: [6, 10], room: true }, ({ room, player }, { track }) => open(room, player, track));
  k.net.on(MSG.join, { schema: SCHEMA.join, rate: [6, 10] }, async ({ user }, { race: id }) => ({ race: (await races.join(user, id)).id }));
  k.net.on(MSG.ready, { schema: SCHEMA.none, rate: [6, 5] }, ({ user }) => { races.ready(user.id); return {}; });
  k.net.on(MSG.quit, { schema: SCHEMA.quit, rate: [6, 5] }, ({ user }, { race: id }) => {   // a no to one card says nothing about the others, and nothing about the race one sits in
    if (id || !races.quit(user.id)) for (const by of races.decline(user.id, id)) said.set(`${by}>${user.id}`, k.now());
    return {};
  });
  k.net.on(MSG.board, { schema: SCHEMA.board, rate: [20, 10] }, ({ user, room }, { track: id }) => {
    const track = houseTracks().tracks.get(id) ?? (room && race.track(room, id)) ?? k.fail('There is no such track any more.');
    return { title: track.title, medals: track.medals, mine: mineOn(room?.world, track, user.id), top: linesOf(room?.world, track, TOP) };
  });

  k.props.handle(PROP.board, { use: (room, prop, player) => open(room, player, prop.data.track) });
  k.bus.on('room:open', ({ room }) => {
    if (race.inChutes(room)) for (const b of BOARDS) {
      room.props.add({ type: PROP.board, x: b.x, y: G, z: b.z, yaw: b.yaw, by: 'race', data: { track: b.track } }, { save: false });
      room.props.add({ type: PROP.records, x: b.records.x, y: G, z: b.records.z, yaw: b.records.yaw, by: 'race', data: { track: b.track } }, { save: false });
    }
    for (const track of race.layout(room).tracks.values()) publishTop(room.world, track, room);
  });
  const deliver = ({ player }) => { const d = missed.get(player.id); if (!d) return; missed.delete(player.id); player.send(MSG.done, d); };
  k.bus.on('room:back', deliver);
  k.bus.on('user:offline', ({ user }) => { k.after(RULES.lost * 3, () => { if (!k.users.isOnline(user.id)) missed.delete(user.id); }); });

  return { api: { open, runOf: races.runOf, tell, races } };
}
