// The life of a race: people gather on the grid, GO, gates, the finish, and everything that can go wrong in between. Owner: W14.4.
//
// A race g:  { id, room, track, by, phase: 'open' | 'count' | 'run' | 'done', openUntil, goAt, endsAt, racers: Map user id -> r, asked: Set of user ids, count, people, house, alone }
// A racer r: { id, name, color, race: g, slot, here, ready, cart, run, rec, best, lostAt, ms (0 until the finish), place, among, out: '' | 'quit' | 'gone' | 'time' | 'road' | 'left' | 'odd', ... }
// racers are people and nobody else; the drivers of the house are in g.house, see drivers.js. place, count: among everybody on the road; among, people: among people only.
// GO is always openUntil + RULES.count, so everybody stands on the grid with the right time from the beginning, and only a race that starts early tells them another one.
//
// hooks: { ask(room, player, track) -> [user id], near(room, player, track) -> may they start here, invite(g, player, ids), withdraw(g, ids), travel(g, user) -> Promise, seated(g, r, player), tell(player, r), record(rec, cart, startAt, move),
//          finished(g, r), forget(player) }: who is asked, what is said, what is kept. See ../control.js. starts: where somebody stands afterwards, see starts.js.
import { MSG, RULES, STATE } from '../../shared/ids.js';
import { splitKey } from '../../shared/places.js';
import { createCrews } from './drivers.js';
import { impossible, silence } from './limits.js';
import { backAt, crosses, forks, isFinish, metres, nextGate } from '../../shared/track.js';

const SETTLE = 300;                          // ms a finish waits for reports that are still on their way, so that the places are right; no report counts for longer either
const LATE = 60000;                          // ms somebody who came too late may take to arrive and still gets a race of their own
const SHOWN = 9000;                          // ms the result stays in the state of the room
const ORDER = 500;
const STILL = { below: 0.5, ms: 800, look: 100 };      // m/s, for how long, ms between two looks
const MEANT = new Set(['travel', 'kicked', 'banned']);  // reasons to leave a room after which nobody expects to find their race again
const ROAD = { text: 'Somebody changed the road, so this race is over.', kind: 'info' }, PUT_BACK = { text: 'This world was put back as it was before, so your race is over.', kind: 'info' };
const OFF = 1;                              // metres from the grid: from here on somebody has started, and only then can they stop

export function createRaces(race, starts, hooks) {
  const { k } = race, crews = createCrews(race), races = new Map(), mine = new Map(), rooms = new Map();         // race id -> g; user id -> r; Room -> { off, games: Set, late: Map user id -> { track, until } }

  const running = r => r && !r.out && !r.ms;
  const list = g => [...g.racers.values()];
  /** Where a driver of the house stands on the grid a person can still take the place, up to the last moment. */
  const joinable = g => g.phase === 'open' || crews.open(g, k.now());
  const waiting = (room, trackId) => [...(rooms.get(room)?.games ?? [])].find(g => joinable(g) && g.track.id === trackId) ?? null;

  // ── what everybody sees ─────────────────────────────────────────────────
  function publish(g) {
    if (g.room.closed) return;
    const racers = list(g).map(r => ({ id: r.id, name: r.name, color: r.color, ready: r.ready, here: r.here, ms: r.ms, place: r.place, out: r.out }));
    for (const h of g.house.size ? g.house.values() : g.left ?? []) racers.push({ id: h.id, name: h.name, color: h.color, ready: true, here: true, ms: h.ms, place: h.place, out: '', house: true });
    g.room.state.set(STATE.race(g.id), { id: g.id, track: g.track.id, title: g.track.title, laps: g.track.laps, phase: g.phase, by: g.by, openUntil: g.openUntil, goAt: g.goAt, endsAt: g.endsAt, alone: g.alone, racers });
  }
  function watch(room) {
    let w = rooms.get(room);
    if (!w) rooms.set(room, w = { games: new Set(), late: new Map(), off: room.onTick(() => step(room, w)) });
    room.data.raceControl ??= api;                                                     // whoever holds the room finds the same functions here, the tests for example
    return w;
  }
  function rest(room, w) { if (!w.games.size && !w.late.size) { w.off(); rooms.delete(room); } }

  // ── coming together ─────────────────────────────────────────────────────
  /** Starts a race, or joins the one that waits on this track. Answers the race. */
  function open(room, player, trackId) {
    const track = race.track(room, trackId) ?? k.fail('There is no such track here.'), old = mine.get(player.id);
    if (running(old) && old.race.room === room && old.race.track.id === track.id && old.race.phase !== 'run') return old.race;
    let g = waiting(room, track.id);
    if (g && g.racers.size >= RULES.most) k.fail(`All ${RULES.most} places in this race are taken. Try again when it has started.`);
    if (running(old)) drop(old, 'quit', { next: true });
    if (!g) {
      const asked = hooks.ask(room, player, track), now = k.now();
      g = { id: k.uid('r'), room, track, by: player.id, phase: 'open', openUntil: now + (asked.length ? RULES.open : RULES.alone), goAt: 0, endsAt: 0, racers: new Map(), asked: new Set(), count: 0, people: 0, house: new Map(), alone: crews.alone(player.id), dirty: false, toldAt: 0 };
      g.goAt = g.openUntil + RULES.count;
      races.set(g.id, g);
      watch(room).games.add(g);
      for (const id of asked) g.asked.add(id);
      add(g, player.user, player);
      hooks.invite(g, player, asked);
    } else add(g, player.user, player);
    return g;
  }

  function add(g, user, player) {
    const taken = new Set(list(g).map(r => r.slot)), slot = g.track.grid.findIndex((_, i) => !taken.has(i));
    const r = { id: user.id, name: user.name, color: user.color, race: g, slot, here: false, ready: false, cart: null, run: null, rec: { way: [], n: 0 }, best: null, lostAt: 0, ms: 0, place: 0, out: '', pause: 0, px: 0, py: 0, pz: 0, lookAt: 0, still: 0, counted: false, off: false };
    g.racers.set(r.id, r);
    mine.set(r.id, r);
    g.asked.delete(r.id);
    if (player) seat(g, r, player);
    settle(g);
    publish(g);
    return r;
  }
  /** They are really there: a cart on the grid, held until GO. */
  function seat(g, r, player) {
    r.here = true;
    player.data.raceOut = null;
    r.run = { race: g.id, track: g.track, userId: r.id, startAt: g.goAt, gate: 0, lap: 1, branch: '', helped: false, stops: 0, falls: 0, splits: [], keys: [], lapAt: 0, late: [], way: 0, told: 0 };      // late, way, told: see limits.js
    try { r.cart = race.carts.give(g.room, player, g.track.grid[r.slot], { hold: g.goAt }); } catch (err) { g.racers.delete(r.id); mine.delete(r.id); check(g); throw err; }
    ({ x: r.px, y: r.py, z: r.pz } = r.cart);
    starts.note(r);
    hooks.seated(g, r, player);
    crews.fill(g);
  }
  /** Nobody waits longer than necessary: when all are ready it starts now, and when nobody else can come, in a moment. */
  function settle(g) {
    if (g.phase !== 'open') return;
    const all = list(g), now = k.now();
    if (!all.length || !all.every(r => r.here)) return;
    if (all.every(r => r.ready)) sooner(g, now); else if (!g.asked.size || all.length >= RULES.most) sooner(g, now + RULES.alone);
  }
  function sooner(g, at) {
    if (g.openUntil - at < 100) return;
    g.openUntil = at;
    g.goAt = at + RULES.count;
    for (const r of g.racers.values()) {
      const player = g.room.players.get(r.id);
      if (!r.run) continue;
      r.run.startAt = g.goAt;
      race.carts.place(r.cart, g.track.grid[r.slot], g.goAt);
      if (player) hooks.tell(player, r);
    }
  }
  function ready(userId) {
    const r = mine.get(userId);
    if (!running(r) || r.race.phase !== 'open' || r.ready) return;
    r.ready = true;
    settle(r.race);
    publish(r.race);
  }
  /** Whoever has started a race sends the drivers of the house home, or asks them back. Everybody else only leaves a note for the next one they start. */
  function alone(userId, on) {
    const r = mine.get(userId), g = r?.race;
    crews.keepAlone(userId, on);
    if (!running(r) || g.by !== userId || g.phase === 'run' || g.alone === on) return;
    g.alone = on;
    crews.fill(g);
    if (g.phase === 'count' && !g.house.size) recall(g);
    publish(g);
  }
  /** Somebody who was asked says no, to one race or to all that wait for an answer. They are not asked again by the same person for a while, see control.js. */
  function decline(userId, raceId = null) {
    const said = [];
    for (const g of races.values()) if ((!raceId || g.id === raceId) && g.asked.delete(userId)) { said.push(g.by); settle(g); publish(g); }
    return said;
  }

  /** The answer to a card. user may be anywhere. */
  async function join(user, raceId) {
    const g = races.get(raceId);
    if (!g || !joinable(g)) k.fail('That race has already started. You can start the next one yourself.');
    const here = g.room.players.get(user.id);
    if (here) {                                                                         // without a card it is the same as using the sign, and that one has to stand at
      if (!g.racers.has(user.id) && !g.asked.has(user.id) && !hooks.near(g.room, here, g.track)) k.fail('That start is too far away. Go there first.');
      return open(g.room, here, g.track.id);
    }
    if (!g.asked.has(user.id) || k.tryUse('accounts')?.blocked?.(user.id, g.by)) k.fail('Nobody asked you to join that race.');
    if (g.racers.size >= RULES.most) k.fail(`All ${RULES.most} places in this race are taken. You can start the next one yourself.`);
    const old = mine.get(user.id);
    if (running(old)) drop(old, 'quit', { next: true });
    const r = add(g, user, null);
    try { await hooks.travel(g, user); } catch (err) { if (mine.get(user.id) === r && !r.here) drop(r, 'quit'); throw err; }
    return g;
  }
  /** A browser reports its body as soon as it shows the world, never before. */
  const arrived = player => !!player && player.flags !== 0;

  // ── GO ──────────────────────────────────────────────────────────────────
  function shut(g) {
    g.phase = 'count';
    if (!g.house.size) recall(g);
    publish(g);
  }
  function recall(g) {
    if (g.asked.size) hooks.withdraw(g, [...g.asked]);
    g.asked.clear();
  }
  function go(g) {
    g.phase = 'run';
    recall(g);
    for (const r of list(g)) {
      if (r.here) continue;
      g.racers.delete(r.id);                                                            // still loading: the others do not wait, and it takes the next race
      mine.delete(r.id);
      watch(g.room).late.set(r.id, { track: g.track.id, until: k.now() + LATE });
    }
    g.people = g.racers.size;
    if (!g.people) { over(g); return; }
    g.count = g.people + g.house.size;
    if (!g.racers.has(g.by)) g.by = list(g)[0].id;
    g.endsAt = g.goAt + RULES.longest;
    crews.go(g);
    publish(g);
    for (const r of list(g)) { const player = g.room.players.get(r.id); if (player) race.emit('run:start', { room: g.room, player, run: r.run }); }
  }

  // ── on the way ──────────────────────────────────────────────────────────
  /** The first gate on the way from a to b that counts for this run, not before t0: { step, t } or null. */
  function hit(track, run, a, b, t0) {
    let best = null;
    const next = nextGate(track, run);
    for (const step of next ? [next, ...forks(track, run)] : forks(track, run)) {
      if (step.allowed === false) continue;
      const t = crosses(step.gate, a, b);
      if (t >= t0 && (!best || t < best.t)) best = { step, t };
    }
    return best;
  }
  function moved({ room, player, cart, from, to, since, now, speed }) {
    const r = mine.get(player.id);
    if (!running(r) || r.cart !== cart || r.race.room !== room || now < r.race.goAt) return;
    const g = r.race, { run } = r;
    if (g.phase === 'open') shut(g);
    if (g.phase === 'count') go(g);
    record(r, cart, from, to, since, now);
    r.pause = Math.max(r.pause, silence(r, since, now));
    run.way += Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z); run.told += speed * (now - since) / 1000;
    const passed = run.splits.length;
    if (through(g, r, from, to, since, now, branch => race.emit('run:fork', { room, player, run, branch }))) hooks.tell(player, r);
    if (run.splits.length > passed) r.pause = 0;
  }
  /** The gates between two places, for a person and for a driver of the house. True when there is something to tell: a gate was passed, and it was not the finish. */
  function through(g, r, from, to, since, now, forked = null) {
    const { run } = r, { track } = g, begin = Math.max(since, now - SETTLE, run.startAt);
    let at = 0, told = false;
    for (let n = 0; n < 8; n++) {                                                       // after a pause of the line one report may pass more than one gate
      const h = hit(track, run, from, to, at);
      if (!h) break;
      at = h.t;
      const ms = Math.max(1, Math.round(begin + Math.max(0, now - begin) * h.t - run.startAt));
      if (h.step.lap > run.lap) run.lapAt = ms;
      if (h.step.branch && h.step.branch !== run.branch) forked?.(h.step.branch);
      run.gate = h.step.index; run.branch = h.step.branch; run.lap = h.step.lap;
      run.splits.push(ms); run.keys.push(splitKey(run)); run.late?.push(r.pause);
      told = true;
      if (isFinish(track, h.step)) { arrive(g, r, ms, now); return false; }
    }
    return told;
  }
  const record = (r, cart, from, to, since, now) => hooks.record(r.rec, cart, r.run.startAt, { from, to, since: Math.max(since, r.run.startAt), now });

  function arrive(g, r, ms, now) {
    const why = r.house ? '' : impossible(g.track, r.run);
    if (why) {                                                                          // it takes no place from anybody, and the driver is told
      k.log.warn(`A run on ${g.track.title} does not count: ${why}, ${ms} ms, ${r.id}`);
      k.metrics.count('race.odd');
      drop(r, 'odd');
      return;
    }
    r.ms = ms;
    r.doneAt = now;
    if (r.house) crews.arrived(g, r); else crews.greet(g);
    if (!r.house && !g.first) {                                                         // only a person hurries people
      g.first = now;
      if (list(g).some(running)) g.endsAt = Math.min(g.endsAt, now + RULES.after);
    }
    g.dirty = true;
  }
  /** Places by time, not by the order in which the reports came. */
  function rank(g, now, all = false) {
    const done = [...list(g), ...g.house.values()].filter(r => r.ms).sort((a, b) => a.ms - b.ms || a.doneAt - b.doneAt);
    let fresh = false, among = 0;
    for (const [i, r] of done.entries()) {
      if (!r.house) among++;
      if (r.place) continue;
      if (!all && now - r.doneAt < SETTLE) break;                                       // whoever was slower waits as well, or two would read the same rank on the table
      r.place = i + 1;
      fresh = true;
      if (r.house) continue;
      r.among = among;
      if (mine.get(r.id) === r) mine.delete(r.id);
      starts.forget(r.id);
      const player = g.room.players.get(r.id);
      hooks.finished(g, r);
      if (player) race.emit('run:end', { room: g.room, player, run: r.run, why: 'finish' });
    }
    g.dirty = done.some(r => !r.place);
    if (fresh) publish(g);
    check(g);
  }

  function back({ player, cart }) {
    const r = mine.get(player.id);
    if (!running(r) || r.cart !== cart) return false;
    if (k.now() < r.race.goAt) return true;
    r.run.falls++;
    const { track } = r.race;
    race.carts.place(cart, metres(track, r.run, cart) < 0 ? track.grid[r.slot] : backAt(track, r.run));      // nobody is put over a line they have not reached yet
    return true;
  }

  // ── leaving ─────────────────────────────────────────────────────────────
  /**
   * Out of the race. why: 'quit' | 'time' | 'gone' | 'road' (somebody has built on it) | 'left' (gone from this world, or sent away). Whoever is through the finish already keeps the result.
   * stay: they are out of the cart already. next: another race takes them at once. Everybody else stands before the start again, and whoever is offline is told when they come back.
   */
  function drop(r, why, { stay = false, next = false } = {}) {
    if (!running(r)) return;
    const g = r.race, player = g.room.players.get(r.id), started = g.phase === 'run';
    mine.delete(r.id);
    r.out = why;
    if (!started) g.racers.delete(r.id);
    if (g.by === r.id && g.racers.size && !started) g.by = list(g)[0].id;
    if (why !== 'gone') starts.forget(r.id);
    if (player) {
      const told = k.net.toUser(r.id, MSG.run, { race: null, why: next ? '' : why, track: g.track.id });
      player.data.raceOut = told ? null : { why, track: g.track.id };                    // a line that is broken for a moment: see room:back
      if (started) race.emit('run:end', { room: g.room, player, run: r.run, why });
      if (!stay && r.cart && race.carts.of(player) === r.cart) race.carts.leave(player);
      if (r.here && !next) starts.bring(g.room, player, g.track, r.slot);
    }
    if (why === 'road') k.net.toUser(r.id, 'notice', ROAD);                             // also to somebody who is still on their way here
    if (!started) crews.fill(g);
    settle(g);
    publish(g);
    check(g);
  }
  /** Is anything left to wait for? Once somebody is through, the drivers of the house may still come in as well, for a moment; with nobody at the finish they go at once. */
  function check(g) {
    if (g.phase === 'done' || g.dirty) return;
    if (g.phase === 'run' ? !list(g).some(running) && !(list(g).some(r => r.ms) && crews.rolling(g, k.now())) : !g.racers.size) over(g);
  }
  function over(g) {
    const { room } = g, w = rooms.get(room), ran = g.phase === 'run' && g.racers.size > 0;
    recall(g);
    g.phase = 'done';
    races.delete(g.id);
    w?.games.delete(g);
    if (room.closed) return;
    if (!ran || !list(g).some(r => r.ms)) crews.away(g);
    if (!ran) { room.state.set(STATE.race(g.id), null); return; }
    publish(g);
    room.after(SHOWN, () => { room.state.set(STATE.race(g.id), null); crews.away(g); });
  }

  // ── the clock ───────────────────────────────────────────────────────────
  function step(room, w) {
    const now = k.now();
    for (const g of [...w.games]) {
      for (const r of list(g)) if (!r.here && arrived(room.players.get(r.id))) try { seat(g, r, room.players.get(r.id)); settle(g); publish(g); } catch (err) { k.log.warn('A racer could not be put on the grid:', err); }
      for (const r of list(g)) if (r.lostAt && now - r.lostAt > RULES.lost && running(r)) drop(r, 'gone');
      if (g.phase === 'open' && now >= g.openUntil) shut(g);
      if (g.phase === 'count' && now >= g.goAt) go(g);
      crews.drive(g, now, (h, from, to, since, at) => through(g, h, from, to, since, at));
      if (g.phase !== 'run') continue;
      for (const r of g.racers.values()) if (running(r)) look(r, now);
      if (g.dirty) rank(g, now, !list(g).some(r => !r.out && !r.place)); else check(g);     // only the reports of people can be late. With all of them placed nothing waits, and the drivers of the house are free for the next race
      if (now >= g.endsAt) for (const r of list(g)) drop(r, 'time');
      if (g.phase === 'run' && now - g.toldAt >= ORDER) order(g, now);
    }
    for (const [id, l] of w.late) {
      const player = room.players.get(id);
      if (now > l.until) w.late.delete(id);
      else if (arrived(player)) {
        w.late.delete(id);
        if (running(mine.get(id))) continue;
        if (!race.track(room, l.track)) { player.send('notice', ROAD); continue; }          // no promise of a new race on a road that has a hole now
        player.send(MSG.run, { race: null, why: 'late' });
        try { open(room, player, l.track); } catch (err) { player.send('notice', { text: err.message, kind: 'warn' }); }
      }
    }
    rest(room, w);
  }
  /** Standing still. Waiting on the grid is no stop: one has to have started first. */
  function look(r, now) {
    if (now - r.lookAt < STILL.look) return;
    const dt = r.lookAt ? now - r.lookAt : STILL.look, { cart } = r, d = Math.hypot(cart.x - r.px, cart.y - r.py, cart.z - r.pz);
    r.lookAt = now;
    if (!r.off) { r.off = d > OFF; if (!r.off) return; }
    r.px = cart.x; r.py = cart.y; r.pz = cart.z;
    if (d / dt * 1000 >= STILL.below) { r.still = 0; r.counted = false; return; }
    r.still += dt;
    if (r.still >= STILL.ms && !r.counted) { r.counted = true; r.run.stops++; }
  }
  function order(g, now) {
    g.toldAt = now;
    const total = g.track.length * g.track.laps, rows = [];
    for (const r of g.racers.values()) if (!r.out) rows.push([r.id, r.ms ? total : Math.round(metres(g.track, r.run, r.cart)), r.ms || Infinity]);
    for (const h of g.house.values()) rows.push([h.id, h.ms ? total : Math.round(h.driver.far), h.ms || Infinity]);
    rows.sort((a, b) => a[2] - b[2] || b[1] - a[1]);
    g.room.send(MSG.order, { race: g.id, list: rows.map(([id, m]) => [id, m]) });
  }

  // ── what others do to a race ────────────────────────────────────────────
  race.on('cart:move', moved);
  race.on('cart:back', back);
  race.on('cart:leave', ({ player, userId, cart, why }) => {
    const r = mine.get(player?.id ?? userId);
    if (running(r) && r.cart === cart) drop(r, why === 'lost' ? 'gone' : 'quit', { stay: true });
  });
  k.bus.on('room:lost', ({ room, player }) => { const r = mine.get(player.id); if (running(r) && r.race.room === room && r.here) r.lostAt = k.now(); });
  k.bus.on('room:back', ({ room, player }) => {
    const r = mine.get(player.id), { raceOut } = player.data;
    hooks.forget(player);
    if (!running(r) || r.race.room !== room) {
      if (raceOut?.why === 'gone') starts.forget(player.id);
      player.send(MSG.run, { race: null, why: raceOut?.why ?? '', track: raceOut?.track });
      if (raceOut?.why === 'road') player.send('notice', ROAD);
      player.data.raceOut = null;
      return;
    }
    if (!r.here) return;
    r.lostAt = 0;
    if (race.carts.of(player) !== r.cart) { drop(r, 'gone', { stay: true }); return; }
    hooks.seated(r.race, r, player);                                                    // the page may be a new one that knows nothing of the race
  });
  // No builder here any more: the page has built the world anew and knows nothing of the race.
  k.bus.on('world:role', ({ world, userId, role }) => {
    const r = role === 'visitor' ? mine.get(userId) : null, player = r?.race.room.players.get(userId);
    if (running(r) && r.here && player && r.race.room.world.id === world.id) hooks.seated(r.race, r, player);
  });
  // Before the cart hears of it. A page that is loaded anew and a server that closes say goodbye as well: only those who went to another world meant it.
  k.bus.on('room:leave', ({ room, player, reason }) => {
    const r = mine.get(player.id);
    if (!running(r) || r.race.room !== room) return;
    drop(r, MEANT.has(reason) ? 'left' : 'gone', { stay: true });
    if (reason === 'travel' && k.rooms.get(room.key) !== room) player.send('notice', PUT_BACK);      // they went nowhere: the world was exchanged under their feet
  }, { order: -10 });
  k.bus.on('room:join', ({ room, player }) => {
    if (running(mine.get(player.id))) return;
    const note = starts.take(player.id, room);
    if (!note) return;
    starts.bring(room, player, race.track(room, note.track), note.slot);
    player.send(MSG.run, { race: null, why: 'gone', track: note.track });
  });
  k.bus.on('user:offline', ({ user }) => {
    const r = mine.get(user.id);
    if (running(r) && !r.here) drop(r, 'gone');
    decline(user.id);
  });
  k.bus.on('room:close', ({ room }) => {
    const w = rooms.get(room);
    if (!w) return;
    for (const g of [...w.games]) { if (g.dirty) rank(g, k.now(), true); if (g.phase !== 'done') over(g); }
    w.off();
    rooms.delete(room);
  });

  const api = {
    open, join, ready, decline, alone, warm: crews.warm, noteLast: crews.noteLast, waited: crews.waited,
    quit(userId) { const r = mine.get(userId); if (!running(r)) return false; drop(r, 'quit'); return true; },
    /** Somebody has built in this room. lies(track): is that road still as it was? */
    changed(room, lies) { for (const g of [...rooms.get(room)?.games ?? []]) if (!lies(g.track)) for (const r of list(g)) drop(r, 'road'); },
    /** The run of somebody who stands on the grid or drives, or null. */
    runOf(player) { const r = mine.get(player?.id); return running(r) ? r.run : null; },
    racerOf(player) { return mine.get(player?.id) ?? null; },
    busy: userId => running(mine.get(userId)) === true,
  };
  return api;
}
