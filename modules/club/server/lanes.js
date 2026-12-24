// The lanes: tables, runs, scores. Owner: W17.4.
//
// The browser only says which note was hit and how many ms off. Everything else is decided here: whether that note could have been hit at this moment,
// what it is worth, how long the streak is, who won. A run is a song played once, by one or two people, and has a number that never comes again.
//
// Public state of a table, room state club.lanes.<prop id>, gone while nobody is there:
//   { song, phase: 'choose' | 'play', run, startAt, endAt, players: [side 0, side 1] }      times in server ms, 0 while choosing
//   a player: null or { id, name, color, level, ready, score, streak, part, played, gone }  score, streak and part (0..1) of the run that is on or was the last, if there was one
import { CHART, CLOSE_MS, EARLY_MS, LATE_MS, LEAD_MS, LEVELS, SONGS, boardOf, chart, heldPart, stampOf, tally } from '../shared/chart.js';
import { MARK, MSG, PROP, SCHEMA, STATE } from '../shared/ids.js';

const REACH = 6;                       // metres from the table within which one can sit down
const AWAY = 4.5;                      // farther than this from the table one has left
const LOOK_MS = 250;                   // how often a table in use looks at the time and tells the room the scores
const PATIENCE_MS = 150000;            // a place is given free when its owner chooses for longer than this without playing
const GONE_MS = 3000;                  // how long a broken line may last before the place is given up
const PAID_FROM = 0.5;                 // a run pays when at least this part of it was right

/** A new sheet for a run: when every note was hit (NaN: not yet) and how much of the held ones was held. */
export function sheet(c) { return { offs: new Array(c.notes.length).fill(NaN), held: new Array(c.notes.length).fill(NaN) }; }

/**
 * Writes one report [index, off] on a sheet, or refuses it. c: the chart, since: ms since the start of the song on the server's clock.
 * An index below zero is the letting go of note -1 - index, off then counts from its end.
 */
export function mark(c, s, index, off, since) {
  if (!Number.isInteger(index) || !Number.isFinite(off)) return false;
  const letGo = index < 0, i = letGo ? -1 - index : index, n = c.notes[i];
  if (!n || (letGo ? !n.hold || Number.isNaN(s.offs[i]) || !Number.isNaN(s.held[i]) || off > CLOSE_MS || off < -n.hold - CLOSE_MS : !Number.isNaN(s.offs[i]) || Math.abs(off) > CLOSE_MS)) return false;
  const at = n.ms + (letGo ? n.hold : 0) + off;
  if (at > since + EARLY_MS || at < since - LATE_MS) return false;
  if (letGo) s.held[i] = heldPart(n, off); else s.offs[i] = off;
  return true;
}
const heldOr0 = s => s.held.map(v => (Number.isNaN(v) ? 0 : v));

export function create({ k, inFloat }) {
  const tablesOf = room => ((room.data.club ??= {}).lanes ??= new Map());

  for (const s of SONGS) for (const l of CHART.levels) k.scores.define(boardOf(s.id, l), { title: `${s.title}, ${LEVELS[l].title.toLowerCase()}`, order: 'high' });

  // ── what everybody sees ─────────────────────────────────────────────────
  const face = seat => seat && { id: seat.id, name: seat.name, color: seat.color, level: seat.level, ready: seat.ready, score: seat.score, streak: seat.streak, part: seat.part, played: !!seat.sheet, gone: seat.gone };
  const faceOf = t => ({ song: t.song, phase: t.phase, run: t.run, startAt: t.startAt, endAt: t.endAt, players: t.seats.map(face) });
  function show(t) {
    t.stale = false;
    t.room.state.set(STATE.lanes(t.prop.id), faceOf(t));
  }

  function count(t, seat, until) {
    const c = chart(t.song, seat.level), r = tally(c, seat.sheet.offs, heldOr0(seat.sheet), until);
    const part = Math.round(r.part * 1000) / 1000;
    if (r.score !== seat.score || r.streak !== seat.streak || part !== seat.part) t.stale = true;
    seat.score = r.score; seat.streak = r.streak; seat.part = part;
    return r;
  }

  // ── a table while somebody is there ─────────────────────────────────────
  function tableAt(room, prop) {
    const all = tablesOf(room);
    let t = all.get(prop.id);
    if (t) return t;
    t = { room, prop, song: SONGS[0].id, phase: 'choose', run: 0, startAt: 0, endAt: 0, seats: [null, null], stale: false, off: null };
    t.off = room.every(LOOK_MS, () => look(t));
    all.set(prop.id, t);
    return t;
  }
  function clear(t) {
    t.off?.();
    t.off = null;
    tablesOf(t.room).delete(t.prop.id);
    t.room.state.del(STATE.lanes(t.prop.id));
  }
  const sideOf = (t, userId) => t.seats.findIndex(s => s?.id === userId && !s.gone);
  const farFrom = (t, p, far) => { const k1 = Math.max(1, t.prop.scale || 1); return Math.hypot(p.x - t.prop.x, p.z - t.prop.z) > far * k1 || Math.abs(p.y - t.prop.y) > far * k1; };

  /** Somebody gives up the place. In the middle of a song the name stays until its end, so that the other one sees what happened. */
  function leave(t, side) {
    const seat = t.seats[side], other = t.seats[1 - side];
    if (!seat) return;
    if (t.phase === 'play' && other && !other.gone) { seat.gone = true; seat.ready = false; } else t.seats[side] = null;
    if (t.seats.every(s => !s || s.gone)) clear(t); else show(t);
  }

  function look(t) {
    const now = k.now();
    for (let side = 0; side < 2; side++) {
      const seat = t.seats[side], p = seat && t.room.players.get(seat.id);
      if (!seat || seat.gone) continue;
      if (!p || farFrom(t, p, AWAY) || (seat.lostAt && now - seat.lostAt > GONE_MS)) leave(t, side);
      else if (t.phase === 'choose' && now - seat.since > PATIENCE_MS) {
        p.send('notice', { text: 'Your place at the lanes is free again. Come back whenever you like.', kind: 'info' });
        leave(t, side);
      }
      if (!t.off) return;                                    // that was the last one
    }
    if (t.phase !== 'play') return;
    if (now >= t.endAt) { finish(t); return; }
    for (const seat of t.seats) if (seat && !seat.gone) count(t, seat, now - LATE_MS - t.startAt);
    if (t.stale) show(t);
  }

  function begin(t) {
    const song = SONGS.find(s => s.id === t.song), run = k.store.get('global', 'lanes.run', 0) % 9999999 + 1;
    k.store.set('global', 'lanes.run', run);
    t.phase = 'play'; t.run = run; t.startAt = Math.round(k.now()) + LEAD_MS; t.endAt = t.startAt + song.ms;
    for (const seat of t.seats) if (seat) Object.assign(seat, { sheet: sheet(chart(t.song, seat.level)), score: 0, streak: 0, part: 0 });
    show(t);
  }

  function finish(t) {
    const { song, run } = t, title = SONGS.find(s => s.id === song).title, seats = t.seats.filter(s => s && !s.gone);
    const results = seats.map(seat => ({ seat, r: count(t, seat, Infinity) }));
    t.phase = 'choose'; t.startAt = t.endAt = 0;
    t.seats = t.seats.map(s => (s?.gone ? null : s));
    for (const { seat } of results) { seat.ready = false; seat.since = k.now(); }
    show(t);
    for (const { seat, r } of results) {
      const level = LEVELS[seat.level], board = boardOf(song, seat.level), stamp = stampOf(r.part).id, rival = seats.find(s => s !== seat);
      let best = false, rank = 0, coins = 0;
      try {
        if (r.score > 0) ({ best, rank } = k.scores.submit(board, seat.id, r.score, { stamp, streak: r.longest }));
        if (best) keepBest(seat.id, song, seat.level, r.score);
      } catch (err) { k.log.error('a score of the lanes could not be kept', err); }
      try {
        if (r.part >= PAID_FROM) coins = k.tryUse('economy')?.reward(seat.id, { coins: Math.round(level.coins * r.part) }, `Played ${title}`, `club:lanes:${run}:${seat.id}`)?.coins ?? 0;
      } catch (err) { k.log.error('a run on the lanes could not be paid', err); }
      t.room.players.get(seat.id)?.send(MSG.result, {
        id: t.prop.id, run, song, level: seat.level, score: r.score, best, rank, full: r.counts.miss === 0, counts: r.counts, streak: r.longest, part: r.part, stamp, coins,
        rival: rival ? { name: rival.name, score: rival.score, level: rival.level } : null, top: topOf(song, seat.level),
      });
    }
  }

  const topOf = (song, level) => k.scores.top(boardOf(song, level), 3).map(e => ({ id: e.userId, name: e.name, initials: e.initials, score: e.score }));
  /** { 'first-coin|easy': score, ... } */
  const bestOf = userId => k.store.get(`user:${userId}`, 'lanes.best', {});
  const keepBest = (userId, song, level, score) => k.store.set(`user:${userId}`, 'lanes.best', { ...bestOf(userId), [`${song}|${level}`]: score });

  // ── what people ask for ─────────────────────────────────────────────────
  function sitDown(t, player, song, level) {
    if (t.phase === 'play') k.fail(`Somebody is in the middle of a song. It ends in ${Math.max(1, Math.ceil((t.endAt - k.now()) / 1000))} seconds.`);
    // The side one stands on; the other one when that is taken.
    const c = Math.cos(t.prop.yaw), s = Math.sin(t.prop.yaw), near = (player.x - t.prop.x) * s + (player.z - t.prop.z) * c >= 0 ? 0 : 1;
    const side = !t.seats[near] ? near : !t.seats[1 - near] ? 1 - near : -1;
    if (side < 0) k.fail('Both sides are taken. One song is about a minute.');
    for (const other of tablesOf(player.room).values()) { const at = other === t ? -1 : sideOf(other, player.id); if (at >= 0) leave(other, at); }
    // Whoever is alone chooses the song. The second one comes to the song that is there and brings a level.
    if (!t.seats[1 - side]) t.song = song;
    t.seats[side] = { id: player.id, name: player.name, color: player.user.color, level, ready: false, score: 0, streak: 0, part: 0, gone: false, since: k.now(), lostAt: 0, sheet: null };
    player.allowSpeed(40, 700);                               // the few steps to the edge of the table
    return side;
  }

  function open(ctx, { id, song, level }) {
    const { room, player } = ctx, prop = room.props.get(id);
    if (!prop || prop.type !== PROP.lanes) k.fail('That table is no longer there.');
    const t = tableAt(room, prop);
    let side = sideOf(t, player.id);
    try {
      if (side < 0) {
        if (farFrom(t, player, REACH)) k.fail('Come closer to the table.');
        side = sitDown(t, player, song, level);
      } else {
        if (t.phase === 'play') k.fail('The song is already running.');
        const seat = t.seats[side];
        if (t.song !== song) for (const s of t.seats) if (s) { s.ready = false; s.score = s.streak = s.part = 0; s.sheet = null; }
        if (seat.level !== level) { seat.ready = false; seat.score = seat.streak = seat.part = 0; seat.sheet = null; }
        t.song = song; seat.level = level; seat.since = k.now();
      }
    } finally { if (t.seats.every(s => !s)) clear(t); }
    show(t);
    return { ...faceOf(t), side, top: topOf(t.song, level), mine: bestOf(player.id) };
  }

  const mustSit = (ctx, id) => {
    const t = tablesOf(ctx.room).get(id), side = t ? sideOf(t, ctx.user.id) : -1;
    if (side < 0) k.fail('You are not at this table any more.');
    return { t, seat: t.seats[side], side };
  };

  k.net.on(MSG.open, { schema: SCHEMA.open, room: true, rate: [30, 10] }, open);

  k.net.on(MSG.ready, { schema: SCHEMA.ready, room: true, rate: [10, 5] }, (ctx, { id }) => {
    const { t, seat } = mustSit(ctx, id);
    if (t.phase === 'play') return {};
    seat.ready = true; seat.since = k.now();
    if (t.seats.every(s => !s || s.ready)) begin(t); else show(t);
    return {};
  });

  k.net.on(MSG.hits, { schema: SCHEMA.hits, room: true, rate: [60, 5] }, (ctx, { id, run, notes }) => {
    const { t, seat } = mustSit(ctx, id), now = k.now();
    if (t.phase !== 'play' || t.run !== run || now > t.endAt) k.fail('That song is over.');
    const c = chart(t.song, seat.level), since = now - t.startAt;
    let taken = 0;
    for (const [index, off] of notes) if (mark(c, seat.sheet, index, off, since)) taken++;
    return { taken };
  });

  k.net.on(MSG.leave, { schema: SCHEMA.leave, room: true, rate: [20, 5] }, (ctx, { id }) => {
    const t = tablesOf(ctx.room).get(id), side = t ? sideOf(t, ctx.user.id) : -1;
    if (side >= 0) leave(t, side);
    return {};
  });

  // ── people and tables that go away ──────────────────────────────────────
  const each = (room, userId, fn) => { for (const t of [...tablesOf(room).values()]) { const side = sideOf(t, userId); if (side >= 0) fn(t, side); } };
  k.bus.on('room:leave', ({ room, player }) => each(room, player.id, leave));
  k.bus.on('room:lost', ({ room, player }) => each(room, player.id, (t, side) => { t.seats[side].lostAt = k.now(); }));
  k.bus.on('room:back', ({ room, player }) => each(room, player.id, (t, side) => { t.seats[side].lostAt = 0; }));
  k.props.handle(PROP.lanes, { remove(room, prop) { const t = tablesOf(room).get(prop.id); if (t) clear(t); } });

  // The two tables of the Float.
  k.bus.on('room:open', ({ room }) => {
    if (!inFloat(room)) return;
    for (const m of room.world.marks[MARK.lanes] ?? []) room.props.add({ type: PROP.lanes, x: m.x, y: m.y, z: m.z, yaw: m.data?.yaw ?? 0 }, { save: false });
  });

  return {};
}
