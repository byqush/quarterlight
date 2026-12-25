// The Ring and the Lot: who has put their name down, what they agree on, and when it starts. The match itself is in rings/match.js. Owner: W15.4.
//
// Message arena.ring { do, place, stake, mode } -> {}      place: 'ring' or 'lot'
//   sign     put the name down, or change the offer. The stake counts only when everybody on the list has chosen the same one
//   ready    I am here, let us begin
//   leave    take the name off, or give the match up
//   again    the same once more, with the same stake (after a machine: the machine again)
//   machine  spar with a machine: offered after 20 s alone, never with a stake
//   terms    -> { no }: why this person may not fight for coins, '' when they may. Changes nothing
//
// Room state 'arena.ring' and 'arena.lot', the same shape, for people who fight and for people who watch:
//   { list: [{ id, name, stake, mode, ready, away }],     the first one on the list has made the offer. away: the line is broken
//     agreed, go, offer,                            all chose the same; server time at which it starts without waiting any longer, 0; a machine is offered
//     top: [{ name, initials, score }],             the Ring only: most wins
//     match: null or { id, bout, phase, kind, machine, stake, round, to, extra, until, left, waits, sides, last, winner, why, lamps } }
//   phase: count, play, round, over. kind: duel, teams, lamp. until: server time at which the phase ends; 0 while the clock stands still, then left holds the ms
//   waits: { name, until } of somebody whose line broke. sides: ember first, [{ name, score, people: [{ id, name, in }] }]. last: { side, why } of the last round
//   winner: ember, teal or null for a draw. why: score, time, rounds, extra, left, line, cancelled. lamps: [{ v: -100 (ember) .. 100 (teal), side, both }]
// arena.ring.tell { do: 'result', ... } to one: how it ended for them. { do: 'out', side, name, by } and { do: 'lamp', n, side } to all: what has just happened.
import { BOARD, MARK, MSG, PROP, SCHEMA, STATE } from '../shared/ids.js';
import { RULES, STAKES } from '../shared/defs/rings.js';
import { DAY_MOST } from './pots.js';
import { Match } from './rings/match.js';
import { freeSpot } from './spot.js';

const NEAR = 40;                           // metres round the post within which somebody is taken to be there
const WAITS = 600000;                      // ms after which a name is taken off the list
const CALL = 60000;                        // ms between two calls through the yard for the same person
const TITLE = { ring: 'the Ring', lot: 'the Lot' };

class Place {
  constructor(arena, room, place) {
    Object.assign(this, { arena, room, place, k: arena.k, size: RULES.size[place] });
    this.list = []; this.match = null; this.go = 0; this.called = new Map(); this.before = new Map(); this.told = ''; this.top = place === 'ring' ? this.best() : null;
    this.show();
  }
  get title() { return TITLE[this.place]; }
  best() { return this.k.scores.top(BOARD.duel, 3).map(({ name, initials, score }) => ({ name, initials, score })); }
  entry(id) { return this.list.find(e => e.id === id); }
  get agreed() { const [a, ...more] = this.list; return more.length > 0 && more.every(e => e.stake === a.stake && e.mode === a.mode); }
  get running() { return !!this.match && !this.match.done; }
  show() {
    const e0 = this.list[0], value = {
      list: this.list.map(e => ({ id: e.id, name: e.name, stake: e.stake, mode: e.mode, ready: this.set(e), away: this.lost(e) })), agreed: this.agreed, go: this.go,
      offer: !this.running && this.list.length === 1 && this.room.now - e0.since >= RULES.alone, top: this.top, match: this.match?.show() ?? null,
    };
    const text = JSON.stringify(value);
    if (text === this.told) return;
    this.told = text;
    this.room.state.set(STATE[this.place], value);
  }

  // ── the list ────────────────────────────────────────────────────────────
  sign(player, { stake = 0, mode = 'teams' }) {
    const { k, list } = this, { pots, fight } = this.arena, old = this.entry(player.id), f = fight.of(player);
    if (this.place === 'ring') mode = 'duel';
    if (!STAKES.includes(stake)) k.fail(`The stakes are ${STAKES.slice(0, -1).join(', ')} or ${STAKES.at(-1)} coins.`);
    if (f && f.bout.kind !== 'court' && !(this.match?.phase === 'over' && f.bout === this.match.bout)) k.fail('Finish this fight first.');
    if (stake) {
      const has = k.wallet.balance(player.id), may = pots.left(player.id);
      if (has < stake) k.fail(`You have ${has} coins. Choose a smaller stake, or fight without coins.`);
      if (may < stake) k.fail(may ? `You can put ${may} more coins at stake today. Choose less, or fight without coins.` : `You have put ${DAY_MOST} coins at stake today, and that is the most. You can still fight without coins.`);
      this.earned(player, list[0]);
    }
    if (!old) {
      if (list.length >= this.size) k.fail(this.place === 'ring' ? `${list[0].name} and ${list[1].name} have the next one. Watch it, then it is your turn.` : 'Eight people are on the list. Watch this one, then it is your turn.');
      if (this.place === 'ring' && list[0] && k.tryUse('accounts')?.blocked?.(player.id, list[0].id)) k.fail(`${list[0].name} cannot be reached.`);
    }
    // In the Lot the first one sets the terms and the others say yes to them. In the Ring both may make an offer.
    if (this.place === 'lot' && list[0] && list[0].id !== player.id && (list[0].stake !== stake || list[0].mode !== mode)) {
      k.fail(`${list[0].name} plays ${list[0].mode === 'lamp' ? 'for the three lamps' : 'for lights out'}, ${list[0].stake ? `${list[0].stake} coins each` : 'without coins'}. Join that, or wait for the next match.`);
    }
    for (const p of this.room.data.arenaRings.all) if (p !== this) p.off(player.id);
    const e = old ?? { id: player.id, name: player.name, since: this.room.now };
    const changed = old && (old.stake !== stake || old.mode !== mode);
    Object.assign(e, { stake, mode, ready: false });
    if (!old) list.push(e);
    if (changed || !old) this.go = 0;
    if (changed) for (const o of list) o.ready = false;
    if (list.length === 1) this.call(player, stake);          // from the second one on, the question on everybody's screen says who came and for how much (client/rings.js)
    this.tick(this.room.now);
  }
  /** A lost stake is a gift. So it takes what every gift takes, or ten new names would each lose their welcome coins to the same person. */
  earned(player, first) {
    const no = this.barred(player);
    if (no) this.k.fail(`${no} ${this.place === 'lot' && first && first.id !== player.id ? `${first.name} has set the stake for this one. Wait for the next match: everybody may fight without coins.` : 'Everybody may fight without coins.'}`);
  }
  /** What somebody still needs before they may fight for coins, only what is really missing, or ''. */
  barred(player) {
    const no = this.k.tryUse('economy')?.mayGive?.(player.id);
    if (!no) return '';
    const coins = /\d+ coins earned here/.exec(no)?.[0], needs = [this.k.users.get(player.id)?.guest && 'a password', coins].filter(Boolean).join(' and ');
    return [`To fight for coins your name needs ${needs}.`, /You have earned .*$/.exec(no)?.[0]].filter(Boolean).join(' ');
  }
  terms(player) { return { no: this.barred(player) }; }
  say(id, text, kind = 'info') { this.room.players.get(id)?.send('notice', { text, kind }); }
  /** A coin on the glass: everybody in the yard who is free hears about it. */
  call(player, stake) {
    const { now } = this.room;
    if (now - (this.called.get(player.id) ?? -CALL) < CALL) return;
    this.called.set(player.id, now);
    this.arena.fight.call(this.room, player, `${player.name} waits in ${this.title}${stake ? `, ${stake} coins at stake` : ''}. YOU'VE GOT NEXT.`);
  }
  off(id, why) {
    const i = this.list.findIndex(e => e.id === id);
    if (i < 0) return false;
    this.list.splice(i, 1);
    this.go = 0;
    for (const o of this.list) { o.ready = false; o.since = Math.max(o.since, this.room.now - RULES.alone + 4000); }          // whoever is alone again hears about a machine soon
    if (why) this.say(id, why, 'warn');
    return true;
  }
  ready(player) {
    const e = this.entry(player.id) ?? this.k.fail(`Put your name down for ${this.title} first.`);
    if (this.list.length < 2) this.k.fail('Nobody else is there yet.');
    if (!this.agreed) this.k.fail('Agree on the stake first.');
    e.ready = true;
    this.tick(this.room.now);
  }
  leave(player) {
    if (this.off(player.id)) { this.show(); return; }
    if (this.running && this.match.bout.members.has(player.id)) { if (this.match.phase !== 'over') this.match.leave(player); this.show(); return; }
    this.k.fail('Your name is not on the list.');
  }
  again(player) {
    const b = this.before.get(player.id) ?? this.k.fail(`You have not fought in ${this.title} yet. Put your name down.`);
    if (b.machine) this.machine(player); else this.sign(player, b);
  }
  machine(player) {
    const e = this.entry(player.id), f = this.arena.fight.of(player);
    if (this.list.some(o => o !== e)) this.k.fail('Somebody has put their name down. A person is better than a machine.');
    if (!e && !this.before.get(player.id)?.machine) this.k.fail(`Put your name down for ${this.title} first.`);
    if (e && this.room.now - e.since < RULES.alone - 500) this.k.fail('Give the others a moment first.');
    if (this.running && !(this.match.phase === 'over' && this.match.bout.members.has(player.id))) this.k.fail('Somebody is fighting there. Wait until they are done.');
    if (f && f.bout !== this.match?.bout && f.bout.kind !== 'court') this.k.fail('Finish this fight first.');
    if (this.running) this.match.close();
    this.off(player.id);
    this.begin([player], { stake: 0, mode: 'teams', machine: true });
  }

  // ── time ────────────────────────────────────────────────────────────────
  here(e) {
    const p = this.room.players.get(e.id), m = this.room.world.marks[this.place === 'ring' ? MARK.ringCorner : MARK.lotCorner]?.[0];
    return !!p && !p._lostAt && !!m && Math.hypot(p.x - m.x, p.z - m.z) <= NEAR;
  }
  /** Ready, and there to fight: whoever said yes before the line broke has not said that one may begin without them. */
  set(e) { return e.ready && !this.lost(e); }
  lost(e) { return !!e.gone || !!this.room.players.get(e.id)?._lostAt; }
  /** The page was closed or is loading anew: the name stays as long as a match waits for a broken line. */
  left(player) { const e = this.entry(player.id); if (e) e.gone = this.room.now; this.match?.lost(player); }
  back(player) { const e = this.entry(player.id); if (e) e.gone = 0; this.match?.back(player); this.show(); }
  tick(now) {
    const { match, list, room } = this;
    if (match) {
      const over = match.phase === 'over';
      match.tick(now);
      if (!over && match.phase === 'over' && this.top) this.top = this.best();
      if (match.done && now >= match.until) this.match = null;
      else if (!match.done && match.phase !== 'over') this.clear(match);
    }
    for (const e of [...list]) {
      const f = this.arena.fight.of(room.players.get(e.id));
      if (e.gone && now - e.gone > RULES.lost) this.off(e.id);
      else if (now - e.since > WAITS) this.off(e.id, `Nobody came for ten minutes, so your name is off the list of ${this.title}.`);
      else if (f && f.bout.kind !== 'court' && f.bout !== match?.bout) this.off(e.id, `You fight elsewhere now, so your name is off the list of ${this.title}.`);
    }
    if (this.agreed && !this.running) this.gather(now); else this.go = 0;
    this.show();
  }
  gather(now) {
    if (this.place === 'ring') for (const e of this.list) e.ready ||= this.here(e);
    this.go ||= now + RULES.gather;
    if (this.list.every(e => this.set(e))) { this.start(); return; }
    if (now < this.go) return;
    const gone = this.list.filter(e => !this.set(e) && !this.here(e));
    for (const e of gone) this.off(e.id, `You were not there in time, so your name is off the list of ${this.title}. Put it down again when you are back.`);
    if (this.list.length >= 2) this.start(); else for (const e of this.list) this.say(e.id, `${gone.map(o => o.name).join(' and ')} did not come. You keep your place.`);
  }
  start() {
    const { stake, mode } = this.list[0], people = this.list.map(e => this.room.players.get(e.id)).filter(Boolean);
    this.go = 0;
    if (people.length < 2) return;
    if (this.begin(people, { stake, mode })) { this.list.length = 0; return; }
    // Somebody can no longer pay what they agreed to. They hear it, and the others keep their place.
    const { wallet } = this.k, { pots } = this.arena;
    const short = this.list.filter(e => wallet.balance(e.id) < e.stake || pots.left(e.id) < e.stake), all = short.length ? short : [...this.list];
    for (const e of all) this.off(e.id, short.length ? `You cannot put ${e.stake} coins at stake any more. Put your name down for less, or without coins.` : 'The match could not start. Your coins are untouched: put your name down again.');
    for (const e of this.list) this.say(e.id, `${all.map(o => o.name).join(' and ')} cannot put ${stake} coins at stake. You keep your place.`, 'warn');
  }
  begin(people, def) {
    try { this.match = new Match(this.arena, this.room, { place: this.place, people, ...def }); } catch (err) { if (!err.expose) this.k.log.error(`${this.title}:`, err); return false; }
    for (const p of people) this.before.set(p.id, { stake: def.stake, mode: def.mode, machine: !!def.machine });
    this.show();
    return true;
  }
  /** Whoever watches does it from outside. */
  clear(match) {
    const m = this.room.world.marks[this.place === 'ring' ? MARK.ringOut : MARK.lotOut][0], { fight } = this.arena;
    for (const p of this.room.players.values()) {
      if (match.bout.members.has(p.id) || !match.bout.has(p.x, p.y, p.z) || p._lostAt || fight.of(p) && fight.of(p).bout.kind !== 'court') continue;
      const { x, y, z } = freeSpot(this.room, m, new Set([p.id]));
      p.teleport(x, y, z, m.data?.yaw ?? 0);
      p.send('notice', { text: 'They are fighting in there. Watch from the seats.', kind: 'warn' });
    }
  }
}

export function create(arena) {
  const { k, fight } = arena;
  const ringsOf = room => room?.data.arenaRings ?? null;

  k.bus.on('room:open', ({ room }) => {
    if (!arena.inYard(room)) return;
    const rings = room.data.arenaRings = {};
    Object.defineProperty(rings, 'all', { value: [] });
    for (const place of ['ring', 'lot']) rings.all.push(rings[place] = new Place(arena, room, place));
    room.every(100, () => { for (const p of rings.all) p.tick(room.now); });
  });
  k.bus.on('room:close', ({ room }) => { for (const p of ringsOf(room)?.all ?? []) p.match?.cancel(); });
  k.bus.on('room:leave', ({ room, player, reason }) => { for (const p of ringsOf(room)?.all ?? []) if (reason === 'left' && !room.closed) p.left(player); else { p.off(player.id); p.before.delete(player.id); p.called.delete(player.id); } });
  k.bus.on('room:lost', ({ room, player }) => { for (const p of ringsOf(room)?.all ?? []) p.match?.lost(player); });
  for (const back of ['room:back', 'room:join']) k.bus.on(back, ({ room, player }) => { for (const p of ringsOf(room)?.all ?? []) p.back(player); });

  k.net.on(MSG.ring, { schema: SCHEMA.ring, rate: [10, 5], room: true }, ({ player, room }, { do: what, place, ...offer }) => {
    const at = ringsOf(room)?.[place] ?? k.fail('There is no Ring here. It stands in The Breakers.');
    return at[what](player, offer) ?? {};
  });
  // The browser opens the list itself. Whoever asks directly, for example with a wire, is told what to do.
  k.props.handle(PROP.corner, { use(room, prop) { if (!ringsOf(room)) k.fail('This post only works in The Breakers.'); return { place: prop.data.place ?? 'ring' }; } });
  // The coins of the crowd belong into the Pit: here two sides shall be equal, whoever watches.
  k.net.use((ctx, type, data) => {
    if (type !== MSG.cheer || !ctx.room) return;
    const kind = fight.target(ctx.room, data?.id)?.bout.kind;
    if (kind === 'ring' || kind === 'lot') k.fail('Nobody gets a shield from the crowd here. Keep your coins, and shout.');
  });
  /** Is this the bout of a match that is decided? Whoever still stands in it may go wherever they like. */
  const over = bout => !!ringsOf(bout.room)?.all.some(p => p.match?.bout === bout && p.match.phase === 'over');
  return { api: { of: ringsOf, over } };
}
