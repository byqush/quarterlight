// The machines on the server: who plays, whose coin lies on the glass, and every run played again while it is going on. Owner: W16.1.
//
// A desk is what the server knows of one machine while somebody is at it. It goes through: a run, the result on the glass, the offer to whoever has next.
//   run    { no, seed, game, opts, players: [face], clock: Referee or Match, startAt, waits, coinAt, heard: [ms], lost: [ms], ended }      one player: Referee, two: Match
//          waits: the rules stand on the glass until the first press (arcade.start). Only then there is a seed, so nobody can think a run out beforehand.
//   next   the coins on the glass, oldest first      offer  { id, until } the first of them may start now
//   wait   { id, other, until } somebody wants another run with the friend they have just played with      pair  { ids, until }
// Every run that ends is told on the bus as 'arcade:run' { userId, game, run, score, frames, counts, mode, won, partner, state, room, prop }.
import { MSG, PROP, SCHEMA, STATE } from '../shared/ids.js';
import { gameOf } from '../shared/games/index.js';
import { growth, sizeOf } from '../shared/defs/cabinets.js';
import { HZ } from '../shared/sim.js';
import { REST_MS, Referee } from './referee.js';
import { Match } from './cabinets/match.js';
import { createRing } from './cabinets/ring.js';

// Metres, at a machine of ordinary size; they grow with it (growth in shared/defs/cabinets.js).
const REACH = 4;                       // from which one can begin
const AWAY = 5;                        // farther than this one has left
const ROAM = 14;                       // farther than this one has forgotten the coin
const SEE = 22;                        // metres within which others are told every key
const COINS = 4;                       // that lie on one glass
const SILENT_MS = 20000;               // without a word from the player for so long the run is over
const LOST_MS = 6000;                  // how long a friend waits for somebody whose line broke
const OFFER_MS = 10000, RESULT_MS = 8000, LEAD_MS = 3000, WAIT_MS = 7000;
const READ_MS = 6500;                  // the count for two when one of them has never played this game: they have just come and read the rule for the first time
const PATIENCE_MS = 45000;             // so long somebody may still read the rules when a coin of somebody else lies on the glass
const GIVEN_UP = 20 * HZ;              // frames after which leaving a match means losing it
const SHUT_OUT_MS = 20000;             // whoever left a match does not step in again at once
const TELL_MS = 200;                   // how often a quiet match says how far it is
const KEEP_MS = 60000;                 // how long a result waits for somebody whose line broke

const APART = 'Your screen and the machine did not agree any more, so this run has ended. The next one is free.';       // the browser closes the run with this sentence
const REFUSED = { early: APART, late: APART, long: 'The game stood still for too long, so this run has ended. The next one is free.', keys: APART };
const late = name => `${name} was quicker. Come and watch, or put your coin on the glass.`;       // the same words whether the question went first or the answer came too late

export function create(arcade) {
  const { k } = arcade, desks = new Map();             // room -> Map of prop id -> desk
  const special = new Map();                           // prop type -> { ask, ended }
  const missed = new Map();                            // user id -> { at, result } that found nobody
  const deskOf = (room, id) => desks.get(room)?.get(id) ?? null;
  const desksIn = room => [...(desks.get(room)?.values() ?? [])];
  const faceOf = player => ({ id: player.id, name: player.name, initials: player.user.initials, color: player.user.color });
  const far = (p, prop) => Math.max(Math.hypot(p.x - prop.x, p.z - prop.z), Math.abs(p.y - prop.y)) / growth(prop);
  const sideOf = (d, id) => (d?.run ? d.run.players.findIndex(p => p.id === id) : -1);
  const tellNotice = (player, text) => player?.send('notice', { text, kind: 'info' });
  const ring = createRing(k, MSG.ring);
  const newSeed = () => Math.floor(Math.random() * 4294967296);

  // ── what everybody sees ─────────────────────────────────────────────────
  function show(d) {
    const { run, offer, wait, shown, room } = d, key = STATE.cabinet(d.prop.id), base = { game: d.game, run: run?.no ?? 0, next: d.next.map(p => ({ ...p })) };
    if (run) room.state.set(key, { ...base, phase: 'play', players: run.players, startAt: run.startAt, ...(run.waits ? { waits: true, asked: ring.names(d.prop.id) } : {}) });
    else if (offer) room.state.set(key, { ...base, phase: 'offer', players: [], until: offer.until });
    else if (wait || shown) room.state.set(key, { ...base, phase: 'result', players: shown?.players ?? [], until: (wait ?? shown).until });
    else {
      room.state.del(key);
      desks.get(room)?.delete(d.prop.id);
    }
  }
  function openDesk(room, prop) {
    if (!desks.has(room)) desks.set(room, new Map());
    const all = desks.get(room);
    if (!all.has(prop.id)) all.set(prop.id, { room, prop, game: prop.data.game ?? '', run: null, next: [], offer: null, wait: null, shown: null, pair: null, out: null });
    return all.get(prop.id);
  }

  // ── a run begins ────────────────────────────────────────────────────────
  function begin(d, players, { game, opts = {}, ended = null }) {
    const no = k.store.get('global', 'run', 0) % 999999999 + 1, now = k.now(), two = players.length === 2, seed = two ? newSeed() : 0;
    const all = { ...opts, players: players.length }, startAt = two ? now + (players.some(p => arcade.scores?.known(p.id, game.id) === false) ? READ_MS : LEAD_MS) : 0;
    k.store.set('global', 'run', no);
    d.run = { no, seed, game, opts: all, players: players.map(faceOf), startAt, waits: !two, coinAt: 0, clock: two ? new Match(game, seed, all, startAt) : new Referee(game, seed, all, now), heard: players.map(() => now), lost: [0, 0], ended, toldAt: 0 };
    d.game = game.id;
    d.offer = d.wait = d.shown = d.pair = null;
    show(d);
    return side => ({ run: no, game: game.id, opts: all, side, startAt, players: d.run.players, ...(two ? { seed } : { waits: true }) });
  }
  /** The first press: from now on the clock runs. A page that never got the answer asks again and begins anew, as long as not a step has been played. */
  function start(d) {
    const { run } = d, now = k.now();
    if (run.waits || !run.clock.tape.frame) {
      run.waits = false; run.seed = newSeed(); run.startAt = run.heard[0] = now;
      run.clock = new Referee(run.game, run.seed, run.opts, now);
      show(d);
    }
    return { run: run.no, seed: run.seed, startAt: run.startAt };
  }
  /** Tells both, or the one who has waited for a friend in vain. */
  function send(d, players, what) {
    const answer = begin(d, players, what);
    players.forEach((p, side) => p.send(MSG.begin, { id: d.prop.id, ...answer(side) }));
  }

  // ── a run ends ──────────────────────────────────────────────────────────
  function deliver(userId, result) {
    if (!k.net.toUser(userId, MSG.result, result)) missed.set(userId, { at: k.now(), result });
  }

  /** What a side has won: true, false, or null when nobody has or the game knows no winner. gone: the side that left. */
  function wonBy(run, side, gone) {
    if (run.players.length < 2 || run.game.mode !== 'versus') return null;
    if (gone >= 0) return side === gone ? false : run.clock.tape.frame >= GIVEN_UP ? true : null;
    const { winner } = run.clock.state;
    return winner === 0 || winner === 1 ? winner === side : null;
  }

  /** Counts the run and tells whoever played. more: goes into the result as it is. */
  function settle(d, gone = -1, more = {}) {
    const { run } = d, { state, counts, tape } = run.clock, two = run.players.length === 2, versus = two && run.game.mode === 'versus';
    d.run = null;
    ring.end(d.prop.id, more.joined ? late(more.joined) : '');
    if (!two && !tape.frame) {                                     // not a step has been played: there is nothing to count
      run.unbegun = true;
      deliver(run.players[0].id, { id: d.prop.id, run: run.no, game: run.game.id, score: 0, unbegun: true, ...more });
      return run;
    }
    run.players.forEach((face, side) => {
      const other = two ? run.players[1 - side] : null, player = d.room.players.get(face.id), won = wonBy(run, side, gone);
      const one = { userId: face.id, game: run.game.id, run: run.no, score: versus ? state.sides?.[side] ?? state.score : state.score, frames: tape.frame, counts, mode: two ? run.game.mode : 'solo', won, partner: other?.id ?? null, state, room: d.room, prop: d.prop };
      let worth = null;
      try { worth = run.ended ? run.ended(d.room, d.prop, player, one) : arcade.scores?.settle(one); } catch (err) { k.log.error('a run could not be settled', err); }
      k.bus.emit('arcade:run', one);
      deliver(face.id, { id: d.prop.id, run: run.no, game: run.game.id, score: one.score, ...worth, won, partner: other?.name ?? null, sides: versus ? state.sides ?? null : null, left: gone >= 0 && side !== gone, waiting: d.next.find(p => p.id !== face.id)?.name ?? null, ...more });
    });
    return run;
  }

  /** The run is over: count it, then the machine goes to whoever has next. gone: the side that left, -1 when the game itself ended. */
  function finish(d, gone = -1, more = {}) {
    if (!d.run) return;
    const { players, unbegun } = settle(d, gone, more), now = k.now();
    d.shown = unbegun ? null : { players, until: now + RESULT_MS };
    d.pair = players.length === 2 && gone < 0 ? { ids: players.map(p => p.id), until: now + RESULT_MS + OFFER_MS } : null;
    if (gone >= 0 && players.length === 2) d.out = { id: players[gone].id, until: now + SHUT_OUT_MS };
    handOn(d);
  }

  /** The machine is free: the oldest coin whose owner is still here gets it for a while. */
  function handOn(d) {
    d.offer = null;
    while (d.next.length) {
      const [face] = d.next, player = d.room.players.get(face.id);
      if (player && far(player, d.prop) <= ROAM) {
        d.offer = { id: face.id, until: k.now() + OFFER_MS };
        d.wait = d.pair = null;
        player.send(MSG.next, { id: d.prop.id, game: d.game, until: d.offer.until });
        break;
      }
      d.next.shift();
    }
    show(d);
  }

  // ── coins on the glass ──────────────────────────────────────────────────
  function coin(d, player) {
    let place = d.next.findIndex(p => p.id === player.id) + 1;
    if (!place) {
      if (d.next.length >= COINS) k.fail('Four coins lie on this glass already. Try the machine beside it, or watch until one is gone.');
      place = d.next.push(faceOf(player));
      show(d);
    }
    return { way: 'next', place };
  }
  function takeCoin(d, id, words = '') {
    const i = d.next.findIndex(p => p.id === id);
    if (i < 0) return false;
    d.next.splice(i, 1);
    if (words) tellNotice(d.room.players.get(id), words);
    if (d.offer?.id === id) handOn(d); else show(d);
    return true;
  }

  /** Somebody is no longer at this machine, whatever they did there. */
  function letGo(d, id) {
    const side = sideOf(d, id);
    if (side >= 0) { finish(d, d.run.players.length === 2 ? side : -1); return; }
    if (d.wait) {
      const { wait } = d, friend = wait.other === id ? d.room.players.get(wait.id) : null;
      if (wait.id === id || friend) { d.wait = d.pair = null; if (friend) alone(d, friend); else show(d); }
    } else if (d.pair?.ids.includes(id)) d.pair = null;
    takeCoin(d, id);
  }
  /** One person has one seat and one coin. */
  function leaveOthers(room, id, here) { for (const d of desksIn(room)) if (d !== here) letGo(d, id); }

  const whatOf = prop => ({ game: gameOf(prop.data.game) ?? k.fail('This machine has no game.') });
  function alone(d, player) { send(d, [player], whatOf(d.prop)); }

  /** May this person step in beside whoever plays? Only the first coin may, or anybody when none lies there. */
  function fits(d, player) {
    const { run } = d;
    if (run.game.players !== 2 || run.players.length !== 1 || run.ended || (d.next.length && d.next[0].id !== player.id)) return false;
    if (d.out?.id === player.id && k.now() < d.out.until) return false;
    return !k.tryUse('accounts')?.blocked?.(player.id, run.players[0].id);
  }

  /** A machine for two, and one stands there: the party and whoever is near are asked. */
  function call(d, player) {
    if (d.run.game.players !== 2 || d.run.ended) return;
    const { room, prop } = d, free = p => fits(d, p) && !desksIn(room).some(o => sideOf(o, p.id) >= 0) && k.tryUse('combat')?.hp?.(p) == null && k.tryUse('race')?.busy?.(p.id) !== true;
    if (ring.ask(prop.id, room, player, prop, free, { game: d.run.game.id }).length) show(d);
  }

  /** E at a machine. */
  function play(room, player, prop) {
    let d = openDesk(room, prop);
    const other = special.get(prop.type), ask = () => (other ? { ...other.ask(room, prop, player), ended: other.ended } : whatOf(prop));
    if (sideOf(d, player.id) >= 0) {                              // a page that has forgotten its run. A run nobody began takes its desk along
      finish(d, d.run.players.length === 2 ? sideOf(d, player.id) : -1);
      d = openDesk(room, prop);
    }
    if (d.run) {
      const first = room.players.get(d.run.players[0].id);
      if (!first || !fits(d, player)) return coin(d, player);
      const { game } = d.run;
      leaveOthers(room, player.id, d);
      d.next = d.next.filter(p => p.id !== player.id);
      ring.came(prop.id, player.id);
      settle(d, -1, { joined: player.name });                      // what the first one had reached counts as a run of their own
      send(d, [first, player], { game });
      return { way: 'join' };
    }
    if (d.offer && d.offer.id !== player.id) return coin(d, player);
    const now = k.now(), friendId = d.pair && now < d.pair.until && d.pair.ids.includes(player.id) ? d.pair.ids.find(id => id !== player.id) : null, friend = friendId && room.players.get(friendId);
    if (d.wait && d.wait.id !== player.id) {
      if (d.wait.other !== player.id || !friend) return coin(d, player);
      send(d, d.pair.ids.map(id => room.players.get(id)), whatOf(prop));
      return { way: 'join' };
    }
    if (friend && !d.offer && far(friend, prop) <= AWAY) {
      d.wait = { id: player.id, other: friendId, until: now + WAIT_MS };
      show(d);
      return { way: 'join' };
    }
    const what = ask();
    leaveOthers(room, player.id, d);
    d.next = d.next.filter(p => p.id !== player.id);
    const answer = begin(d, [player], what)(0);
    call(d, player);
    return { way: 'play', ...answer };
  }

  /** Whoever says yes to the card is brought there, from wherever they stand in this room. */
  function join(room, player, id) {
    const prop = room.props.get(id), d = deskOf(room, id), asked = ring.invited(id, player.id);
    if (!prop || !d?.run) k.fail('They have left the machine. Go up to it, and you can begin yourself.');
    const [first, second] = d.run.players;
    if (second) k.fail(late(second.name));                  // before the question itself: it ended because of that
    if (!asked && far(player, prop) > REACH) k.fail('That question has run out. Go up to the machine and step in there.');
    if (!fits(d, player)) k.fail(`${first.name} plays already. Go up to the machine and lay down a coin for the next game.`);
    const { stand } = sizeOf(prop.type), [x, z] = stand[1] ?? stand[0], c = Math.cos(prop.yaw), s = Math.sin(prop.yaw), g = prop.scale || 1;
    if (far(player, prop) > REACH / 2) {
      const at = room.roomAt(prop.x + (x * c + z * s) * g, prop.y, prop.z + (z * c - x * s) * g, 3) ?? k.fail('Something stands before the machine. Go there on foot.');
      player.teleport(...at, prop.yaw);
    }
    return play(room, player, prop);
  }

  // ── messages ────────────────────────────────────────────────────────────
  k.net.on(MSG.play, { schema: SCHEMA.play, room: true, rate: [12, 6] }, ({ room, player }, { id }) => {
    const prop = room.props.get(id);
    if (!prop || (!special.has(prop.type) && prop.type !== PROP.cabinet && prop.type !== PROP.double)) k.fail('That machine is no longer there.');
    if (far(player, prop) > REACH) k.fail('Come closer to the machine.');
    try { return play(room, player, prop); } finally { const d = deskOf(room, id); if (d && !d.run && !d.next.length && !d.wait && !d.shown) show(d); }        // a refusal leaves no empty desk behind
  });

  k.net.on(MSG.start, { schema: SCHEMA.start, room: true, rate: [12, 6] }, ({ room, player }, { id, run }) => {
    const d = deskOf(room, id);
    if (sideOf(d, player.id) !== 0 || d.run.no !== run || d.run.players.length !== 1) k.fail('That run is over.');
    return start(d);
  });
  k.net.on(MSG.join, { schema: SCHEMA.join, room: true, rate: [6, 6] }, ({ room, player }, { id }) => join(room, player, id));
  k.net.on(MSG.decline, { schema: SCHEMA.decline, room: true, rate: [6, 6] }, ({ room, player }, { id }) => {
    const d = deskOf(room, id);
    if (ring.no(id, player.id) && d?.run?.waits) show(d);
    return {};
  });

  k.net.on(MSG.keys, { schema: SCHEMA.keys, room: true, rate: [160, 5] }, ({ room, player }, { id, run, upto, keys }) => {
    const d = deskOf(room, id), side = sideOf(d, player.id), now = k.now();
    if (side < 0 || d.run.no !== run) k.fail('That run is over.');
    if (d.run.waits) k.fail(APART);
    const { clock } = d.run;
    d.run.heard[side] = now;
    if (clock instanceof Match) {
      const list = clock.take(now, side, keys);
      if (!list) k.fail(REFUSED.keys);
      if (list.length) tell(d, list);
      return {};
    }
    const why = clock.take(now, upto, keys);
    if (why) k.fail(REFUSED[why]);
    room.send(MSG.live, { id, run, upto: clock.tape.frame, keys: keys.map(([frame, held]) => [0, frame, held]) }, { except: player.id, near: nearOf(d) });
    if (clock.over) finish(d); else if (clock.waited > REST_MS) finish(d, -1, enough(d.run, 'This run has waited for you for two minutes in all, and longer the machine does not wait. What you had counts.'));
    return {};
  });
  /** A sentence for the result of a run that the house has ended, when there is something in it that counts. */
  const enough = ({ clock, ended }, why) => (!ended && clock.counts && clock.state.score > 0 ? { why } : {});
  const nearOf = ({ prop }) => [prop.x, prop.y, prop.z, SEE];
  function tell(d, keys) {
    d.run.toldAt = k.now();
    d.room.send(MSG.live, { id: d.prop.id, run: d.run.no, upto: d.run.clock.tape.frame, keys }, { near: nearOf(d) });
  }

  k.net.on(MSG.leave, { schema: SCHEMA.leave, room: true, rate: [12, 6] }, ({ room, player }, { id }) => {
    const d = deskOf(room, id);
    if (d) letGo(d, player.id);
    return {};
  });

  k.net.on(MSG.watch, { schema: SCHEMA.watch, room: true, rate: [20, 5] }, ({ room, user }, { id, run: mine }) => {
    const run = deskOf(room, id)?.run;
    if (mine && run?.no !== mine) return { run: 0, was: arcade.scores?.written(mine, user.id) ?? null };
    if (!run) return { run: 0 };
    if (run.waits) return { run: mine ? run.no : 0, waits: true, upto: 0, keys: [] };
    const { tape } = run.clock;
    return { run: run.no, seed: run.seed, game: run.game.id, opts: run.opts, upto: tape.frame, keys: tape.keys, players: run.players, startAt: run.startAt };
  });

  // ── time goes by ────────────────────────────────────────────────────────
  /** Twenty times a second: the tapes of the matches. */
  function wind(room) {
    const all = desks.get(room);
    if (!all?.size) return;
    const now = k.now();
    for (const d of all.values()) {
      const { run } = d;
      if (!(run?.clock instanceof Match) || now < run.startAt) continue;
      const over = run.clock.wind(now);
      if (over || now - run.toldAt >= TELL_MS) tell(d, []);
      if (over) finish(d);
    }
  }
  /** Four times a second: whoever has gone, and turns that nobody took. */
  function look(room) {
    const now = k.now();
    for (const id of ring.step(now, room)) { const d = deskOf(room, id); if (d?.run?.waits) show(d); }
    for (const d of desksIn(room)) {
      const { run } = d;
      if (!room.props.get(d.prop.id)) { removed(room, d.prop); continue; }
      if (run) for (let side = run.players.length - 1; side >= 0 && d.run === run; side--) {
        const p = room.players.get(run.players[side].id), two = run.players.length === 2, silent = !run.waits && now - run.heard[side] > SILENT_MS;
        if (!p || far(p, d.prop) > AWAY || silent || (two && run.lost[side] && now - run.lost[side] > LOST_MS)) finish(d, two ? side : -1, silent && !two ? enough(run, `You were away for ${SILENT_MS / 1000} seconds, so the run ended there. What you had counts.`) : {});
      }
      if (deskOf(room, d.prop.id) !== d) continue;
      if (run?.waits && d.run === run) {                             // reading takes as long as it takes, unless somebody else waits for the machine
        run.coinAt = d.next.length ? run.coinAt || now : 0;
        if (run.coinAt && now - run.coinAt > PATIENCE_MS) finish(d, -1, { why: `${d.next[0].name} was waiting, so the machine is theirs now. Lay down a coin and you are next.` });
      }
      for (const face of [...d.next]) { const p = room.players.get(face.id); if (!p || far(p, d.prop) > ROAM) takeCoin(d, face.id, 'You walked away from the machine. The coin is back in your pocket.'); }
      if (d.offer && now > d.offer.until) takeCoin(d, d.offer.id, 'Your turn at the machine has passed. The coin is back in your pocket.');
      if (d.wait && now > d.wait.until) { const p = room.players.get(d.wait.id); d.wait = d.pair = null; if (p) alone(d, p); else show(d); }
      if (!d.run && d.shown && now > d.shown.until) { d.shown = null; if (!d.wait) d.pair = null; show(d); }
    }
  }

  k.bus.on('room:open', ({ room }) => { room.onTick(() => wind(room)); room.every(250, () => look(room)); });
  k.bus.on('room:close', ({ room }) => { desks.delete(room); ring.step(Infinity, room); });
  k.bus.on('room:leave', ({ room, player }) => leaveOthers(room, player.id, null));
  k.bus.on('room:lost', ({ room, player }) => {
    for (const d of desksIn(room)) {
      const side = sideOf(d, player.id);
      if (side < 0) continue;
      d.run.lost[side] = k.now();
      if (d.run.clock instanceof Match) { const list = d.run.clock.take(k.now(), side, [[0, 0]]); if (list) tell(d, list); }     // nobody holds a key any more
    }
  });
  k.bus.on('room:back', ({ room, player }) => {
    for (const d of desksIn(room)) { const side = sideOf(d, player.id); if (side >= 0) { d.run.lost[side] = 0; d.run.heard[side] = k.now(); } }       // the page needs a moment until it says how far it got
    lateNews(player);
  });
  k.bus.on('room:join', ({ player }) => lateNews(player));
  function lateNews(player) {
    const news = missed.get(player.id);
    missed.delete(player.id);
    if (news && k.now() - news.at < KEEP_MS) player.send(MSG.result, news.result);
  }
  /** A player has taken the machine away: the bus tells it. A module did: look() finds out, because room.props.remove tells nobody. */
  function removed(room, prop) {
    const d = deskOf(room, prop.id);
    if (!d) return;
    if (d.run) settle(d, -1, { removed: true });
    for (const face of d.next) tellNotice(room.players.get(face.id), 'The machine was taken away. The coin is back in your pocket.');
    desks.get(room).delete(prop.id);
    room.state.del(STATE.cabinet(prop.id));
  }
  k.bus.on('prop:remove', ({ room, prop }) => removed(room, prop));
  k.bus.on('prop:update', ({ room, prop }) => {
    const d = deskOf(room, prop.id);
    if (d?.run && !d.run.ended && prop.data.game !== d.run.game.id) finish(d);
  });

  return {
    api: {
      /**
       * A machine of another type that plays a game of ours, for the broken cabinet.
       * ask(room, prop, player) answers { game, opts } or says with k.fail why not. ended(room, prop, player, run) runs instead of scores.settle; what it
       * returns goes to the player inside arcade.result. run = { userId, game, run, score, frames, counts, mode, won, partner, state, room, prop }, player may be gone (undefined).
       */
      special(type, { ask, ended }) { special.set(type, { ask, ended }); },
      /** Whether somebody plays at this machine. */
      busy: (room, propId) => !!deskOf(room, propId)?.run,
      /** Whether this person is in the middle of a run. While the rules wait on the glass, none has begun. */
      plays: userId => desksIn(k.rooms.ofUser(userId)).some(d => sideOf(d, userId) >= 0 && !d.run.waits),
    },
    /** Old results need not be kept for people who never come back. */
    start() { k.every(KEEP_MS, () => { const t = k.now() - KEEP_MS; for (const [id, news] of missed) if (news.at < t) missed.delete(id); }); },
  };
}
