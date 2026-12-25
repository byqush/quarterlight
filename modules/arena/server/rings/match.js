// One match in the Ring or the Lot, from the first countdown to the last coin. Owner: W15.4.
//
//   new Match(arena, room, { place, people: [RoomPlayer], stake, mode, machine })      throws a sentence when somebody cannot pay; then nothing has happened
//   tick(now), show() -> what the browsers see, see the top of server/rings.js, lost(player), back(player), leave(player), cancel()
//   phase: count, play, round (a duel only: how it ended), over. done: everybody is out, the next match may begin.
import { MARK, SIDE, TELL, TIME, BOARD, EXTRA, FULL } from '../../shared/ids.js';
import { RULES } from '../../shared/defs/rings.js';
import { G, airOf } from '../../shared/plan.js';
import { FOES } from '../../shared/foes.js';
import { LOT_FIELD } from '../world/rings.js';
import { freeSpot } from '../spot.js';
import { Lamps } from './lamps.js';

const SIDES = [SIDE.ember, SIDE.teal], other = side => (side === SIDE.ember ? SIDE.teal : SIDE.ember);
const SPARRING = [['meter', 2], ['till', 1.5], ['clamp', 1.3]];           // who stands in the other corner in which round, and how much more it can take than in the Pit
const LIE = 1300;                          // ms somebody lies there after a round before they stand up by themselves: less than it takes a light to go out
const PLAYED = 20000;                      // ms from which a match in the Lot counts as played, even without a point
const ASTRAY = 1.5;                        // metres one may stand away from the own spot at GO

/** Two sides whose sizes differ by one at most. groups: lists of ids that would like to stay together, everybody in exactly one. */
export function split(groups) {
  const n = groups.reduce((a, g) => a + g.length, 0), room = [Math.ceil(n / 2), Math.ceil(n / 2)], out = [[], []];
  const roomier = () => (room[1] > room[0] ? 1 : 0);
  for (const g of [...groups].sort((a, b) => b.length - a.length)) {
    const home = room[roomier()] >= g.length ? roomier() : -1;             // -1: too many to stay together
    for (const id of g) { const s = home < 0 ? roomier() : home; out[s].push(id); room[s]--; }
  }
  return out;
}
/** What the smaller side gets at every start, so that both are equally strong. */
export const extraShield = (mine, theirs) => (mine > 0 && mine < theirs ? Math.min(FULL, Math.round(FULL * (theirs - mine) / mine)) : 0);

export class Match {
  constructor(arena, room, { place, people, stake = 0, mode = 'teams', machine = false }) {
    const { k, fight, pots } = arena, { now } = room;
    Object.assign(this, { arena, room, place, machine, k });
    this.id = k.uid('m'); this.stake = machine ? 0 : stake; this.duel = place === 'ring'; this.kind = this.duel ? 'duel' : machine ? 'teams' : mode;
    this.ids = people.map(p => p.id);
    this.names = new Map(people.map(p => [p.id, p.name]));
    this.score = [0, 0]; this.round = 1; this.played = 0; this.phase = 'count'; this.until = now + RULES.count; this.last = null; this.winner = null; this.why = null; this.extra = false; this.done = false;
    this.fell = 0; this.raised = true; this.away = new Map(); this.returns = new Map(); this.seen = now; this.began = 0; this.paid = false; this.point = null;
    this.to = this.duel ? RULES.best : machine ? RULES.to.machine : RULES.to[this.kind];
    this.lamps = this.kind === 'lamp' ? new Lamps(this.marks(MARK.lotLamp)) : null;
    this.sides = machine ? [this.ids, []] : split(this.duel ? this.ids.map(id => [id]) : this.groups());
    if (this.stake) pots.open(this.id, this.ids, this.stake);               // refuses with a sentence: before anything else has happened
    try {
      const c = this.marks(MARK.ring)[0];
      this.bout = fight.open(room, {
        kind: place, most: RULES.size[place], mend: false, hold: true, area: this.duel ? { x: c.x, y: c.y, z: c.z, w: 14, h: 9, d: 14 } : airOf(LOT_FIELD, G, 12),
        on: { down: f => this.down(f), out: f => this.out(f), leave: (f, why) => this.left(f, why), outside: f => this.outside(f), broken: t => this.broken(t) },
      });
      this.sides.forEach((ids, s) => ids.forEach((id, i) => {
        const spots = this.spots(SIDES[s]), m = spots[i % spots.length], f = this.bout.join(room.players.get(id), { side: SIDES[s], at: [m.x, m.y, m.z, m.data?.yaw ?? 0] });
        f.spot = m;
        this.guard(f, this.until);
      }));
      for (const f of this.members) this.even(f);                              // only now is it known who is on which side
      for (const f of this.members) arena.news.begins(f.id, this.asNews(f.side));
    } catch (err) { this.cancel(); throw err; }
  }

  marks(name) { return this.room.world.marks[name] ?? []; }
  spots(side) { const all = this.marks(this.duel ? MARK.ringSpot : MARK.lotSpot); return this.duel ? [all[side === SIDE.ember ? 0 : 1]] : all.filter(m => m.data?.side === side); }
  /** Whoever is in a party would like to stay with it. */
  groups() {
    const by = new Map(), social = this.k.tryUse('social');
    for (const id of this.ids) { const key = social?.party?.(id)?.id ?? id; if (!by.has(key)) by.set(key, []); by.get(key).push(id); }
    return [...by.values()];
  }
  get members() { return [...this.bout.members.values()]; }
  on(side) { return this.members.filter(f => f.side === side); }
  tell(text, kind = 'info') { for (const f of this.members) f.player.send('notice', { text, kind }); }
  /** Nobody is hurt before GO, nor after the end. */
  guard(f, until) { f.safeUntil = Math.max(f.safeUntil, until); }
  even(f) { const n = extraShield(this.on(f.side).length, this.on(other(f.side)).length); f.sh = 0; if (n && !this.machine) this.arena.fight.shield(f, n); else this.arena.fight.tell(f, true); }
  /** Somebody has gone: who now needs a shield gets one, and nobody keeps more than the numbers ask for. */
  level() { for (const f of this.members) if (f.state === 'up' && (f.sh === 0 || f.sh > extraShield(this.on(f.side).length, this.on(other(f.side)).length))) this.even(f); }
  put(f, m) { f.put(m.x, m.y, m.z, m.data?.yaw ?? 0); }
  /** What has to be known about this match when it cannot be finished. */
  asNews(side) { return { kind: this.place, other: this.duel ? this.nameOf(other(side)) : null, stake: this.stake }; }

  // ── time ────────────────────────────────────────────────────────────────
  tick(now) {
    const dt = Math.min(1000, now - this.seen);
    this.seen = now;
    if (this.phase === 'over') { if (!this.done && now >= this.leaveAt) this.close(); return; }
    for (const [id, since] of [...this.away]) if (now - since > RULES.lost) { const f = this.bout.members.get(id); this.away.delete(id); if (f) this.bout.leave(f.player, 'line'); }
    if (this.phase === 'over') return;
    if (this.phase === 'count') { if (now >= this.until) this.go(now); return; }
    if (this.phase === 'round') { this.pause(now); return; }
    if (this.duel) this.boxing(now, dt); else this.yard(now, dt);
  }
  go(now) {
    this.phase = 'play';
    this.began ||= now;
    this.fell = 0;
    this.until = now + (this.duel ? RULES.round : RULES.match);
    for (const f of this.members) { f.safeUntil = now; if (Math.hypot(f.x - f.spot.x, f.z - f.spot.z) > ASTRAY) this.put(f, f.spot); }
    if (this.machine) this.machines();
  }

  // ── the Ring ────────────────────────────────────────────────────────────
  boxing(now, dt) {
    if (this.fell) { if (now >= this.fell + RULES.together) this.judge('down', now); return; }
    if (this.away.size) { this.until += dt; return; }                       // the clock waits for a broken line
    if (now >= this.until) this.judge('time', now);
  }
  /** Who has this round: whoever stands, or after a minute whoever has more left. */
  judge(why, now) {
    const left = SIDES.map(side => {
      const own = [...this.on(side), ...(this.machine && side === SIDE.teal ? this.bout.foes : [])];
      return own.reduce((a, t) => a + (t.state === 'up' ? Math.max(0.001, t.hp / t.max) : 0), 0);
    });
    const s = why === 'down' ? (left[0] && !left[1] ? 0 : left[1] && !left[0] ? 1 : -1) : Math.abs(left[0] - left[1]) < 0.01 ? -1 : left[0] > left[1] ? 0 : 1;
    if (s >= 0) this.score[s]++;
    this.last = { side: s < 0 ? null : SIDES[s], why };
    this.played++;
    this.phase = 'round'; this.until = now + RULES.between; this.raised = false; this.roundAt = this.fell || now;
    for (const f of this.members) this.guard(f, this.until + RULES.countNext);
    if (why === 'down' && s >= 0 && !this.machine) for (const f of this.on(SIDES[1 - s])) this.kill(f);
    this.sweep();
  }
  /** One light put out by another person, told to the badges exactly once: fight.js tells it itself when somebody lay there to the end. */
  kill(f) {
    const by = f.last?.by;
    if (f.state === 'down' && by?.player) this.k.bus.emit('combat:kill', { room: this.room, by: by.id, target: f.id, kind: 'player' });
  }
  pause(now) {
    if (!this.raised && now >= this.roundAt + LIE) { this.raised = true; for (const f of this.members) this.raise(f); }
    if (now < this.until || this.away.size) return;
    const best = this.score[0] >= RULES.best ? 0 : this.score[1] >= RULES.best ? 1 : -1;
    if (best >= 0) { this.finish(SIDES[best], 'score'); return; }
    if (this.round >= RULES.rounds) { this.finish(this.ahead(), 'rounds'); return; }
    this.round++;
    this.phase = 'count'; this.until = now + RULES.countNext; this.last = null;
    for (const f of this.members) { this.raise(f); this.put(f, f.spot); this.guard(f, this.until); }
  }
  ahead() { return this.score[0] === this.score[1] ? null : SIDES[this.score[0] > this.score[1] ? 0 : 1]; }
  raise(f) { if (f.state !== 'up') this.arena.fight.up(f, FULL); else this.arena.fight.heal(f, FULL); if (!this.duel) this.even(f); }

  // ── the Lot ─────────────────────────────────────────────────────────────
  yard(now, dt) {
    for (const f of this.members) {
      if (f.state === 'down' && !f.lift && f.until < f.fellAt + RULES.back) this.lieUntil(f, f.fellAt + RULES.back);       // nobody left to lift them: the way back is not shorter for that
      if (f.state === 'out' && now >= f.fellAt + RULES.back) this.comeBack(f);
    }
    if (this.machine) for (const [i, at] of [...this.returns]) if (now >= at) { this.returns.delete(i); this.machines(i); }
    if (this.lamps) {
      const [a, b] = this.lamps.step(dt / 1000, this.members.filter(f => f.state === 'up' && !this.away.has(f.id)), (i, side) => this.room.send(TELL.ring, { do: 'lamp', n: i, side }));
      this.score[0] += a; this.score[1] += b;
    }
    this.won(now);
  }
  won(now) {
    const top = Math.max(...this.score);
    if (top >= this.to || this.extra) { const side = this.ahead(); if (side) { this.finish(side, this.extra ? 'extra' : 'score'); return; } }
    if (now < this.until) return;
    if (this.ahead()) { this.finish(this.ahead(), 'time'); return; }
    if (this.extra) { this.finish(null, 'time'); return; }
    this.extra = true;
    this.until = now + RULES.extra;
    this.tell('Nobody is ahead. The next point wins.');
  }
  lieUntil(f, at) { f.until = at; f.player.extra({ [EXTRA.until]: at }); }
  /** Back at the own end of the yard, on the spot farthest from everybody who is waiting for that, and not on the feet of a friend. */
  comeBack(f) {
    const foes = [...this.on(other(f.side)), ...this.bout.foes];
    let best = null, far = -1;
    for (const m of this.spots(f.side)) { let d = 1e6; for (const o of foes) d = Math.min(d, Math.hypot(o.x - m.x, o.z - m.z)); if (this.on(f.side).some(o => o !== f && o.state === 'up' && Math.hypot(o.x - m.x, o.z - m.z) < 1)) d /= 100; if (d > far) { far = d; best = m; } }
    this.arena.fight.up(f, FULL);
    this.put(f, best);
    this.even(f);
  }
  /** A point for the other side. */
  light(f, blow) {
    const s = SIDES.indexOf(other(f.side)), by = blow?.by;
    if (this.kind !== 'lamp') this.score[s]++;
    this.room.send(TELL.ring, { do: 'out', side: SIDES[s], name: f.name, by: by && by !== f ? by.name : null });
  }

  // ── what the fight reports ──────────────────────────────────────────────
  down(f) {
    f.fellAt = this.room.now;
    if (this.phase !== 'play') return;
    if (this.duel) { this.fell ||= this.room.now; return; }
    this.lieUntil(f, f.fellAt + RULES.back);
  }
  out(f) { if (this.phase === 'play' && !this.duel) this.light(f, f.last); }
  broken(t) {
    if (this.phase !== 'play') return;
    if (this.duel) { this.fell ||= this.room.now; return; }
    this.score[0]++;
    this.room.send(TELL.ring, { do: 'out', side: SIDE.ember, name: t.name, by: t.last?.by?.name ?? null });
    this.returns.set(t.corner ?? 0, this.room.now + RULES.back);
  }
  outside(f) {
    if (this.phase === 'over' || f.state !== 'up') { if (f.spot && this.phase !== 'over') this.put(f, f.spot); return; }
    this.put(f, this.duel ? f.spot : this.spots(f.side)[0]);
    if (this.phase !== 'play') return;
    if (this.duel) this.arena.fight.hurt(f, RULES.ropes, { kind: 'ropes', name: 'The ropes', word: 'Stay between the ropes.' });
    f.player.send('notice', { text: this.duel ? `Over the ropes costs ${RULES.ropes} health.` : 'The Lot ends at the fence.', kind: 'warn' });
  }
  left(f, why) {
    this.away.delete(f.id);
    if (this.phase === 'over') return;
    if (this.room.closed || why === 'over') { this.cut(f); this.cancel(); return; }
    const { name, side } = f, { news } = this.arena, stays = this.stake ? ` Your ${this.stake} coins stay in it.` : '';
    news.ends(f.id);
    news.tell(f.id, why === 'line' ? `You were offline for more than ${RULES.lost / 1000} seconds, ${this.machine ? 'so the match was stopped' : this.on(side).length ? 'so the match went on without you' : this.on(other(side)).length ? `so ${this.nameOf(other(side))} has won the match` : 'so the match is over'}.${stays}` : `You are out of the match.${stays}`, 'warn');
    if (this.machine) { this.finish(null, 'left'); return; }
    if (this.on(side).length) { this.tell(why === 'line' ? `${name} did not come back online. The match goes on.` : `${name} has left. The match goes on.`); this.level(); return; }
    this.gone = name;
    this.finish(this.on(other(side)).length ? other(side) : null, why === 'line' ? 'line' : 'left');
  }
  lost(player) { if (this.phase !== 'over' && this.bout.members.has(player.id)) this.away.set(player.id, this.room.now); }
  back(player) { this.away.delete(player.id); }
  leave(player) { this.bout.leave(player, 'left'); }

  // ── machines ────────────────────────────────────────────────────────────
  machines(only = null) {
    const spots = this.spots(SIDE.teal);
    for (const i of only === null ? (this.duel ? [0] : [0, 1]) : [only]) {
      const m = spots[i % spots.length], [kind, hp] = this.duel ? SPARRING[(this.round - 1) % SPARRING.length] : ['meter', 1];
      this.arena.foes.spawn(this.bout, kind, [m.x, m.y, m.z], { yaw: m.data?.yaw ?? 0, hp }).corner = i;
    }
  }
  sweep() {
    for (const e of [...this.bout.blows]) e.cancel();
    for (const t of [...this.bout.foes]) { this.bout.drop(t); if (!t.ent.gone) t.ent.remove(); }
  }
  get opponent() { return this.duel ? FOES[SPARRING[(this.round - 1) % SPARRING.length][0]].title : 'Machines'; }

  // ── the end ─────────────────────────────────────────────────────────────
  finish(side, why) {
    if (this.phase === 'over') return;
    const { now } = this.room, { pots, fight } = this.arena, winners = side && !this.machine ? this.on(side).map(f => f.id) : [];
    const played = this.duel ? this.played > 0 : now - this.began >= PLAYED && this.began > 0 || this.score[0] + this.score[1] > 0;
    this.phase = 'over'; this.winner = side; this.why = why; this.until = now + RULES.result; this.leaveAt = now + RULES.after;
    this.sweep();
    let each = 0;
    if (this.stake) { this.paid = true; if (winners.length) ({ each } = pots.pay(this.id, winners)); else pots.refund(this.id); }
    const left = this.machine || !played ? -1 : this.pairs(), counted = left >= 0;
    for (const f of this.members) {
      const won = side ? f.side === side : null, mine = SIDES.indexOf(f.side);
      if (f.state !== 'up') fight.up(f, FULL);
      this.guard(f, this.leaveAt + TIME.safe);
      const pay = counted ? this.k.tryUse('economy')?.reward?.(f.id, { coins: won ? RULES.coins.win : RULES.coins.other }, won ? 'A win in The Breakers' : 'A good fight in The Breakers', `arena:${this.id}:${f.id}`) : null;
      const total = this.duel && won && counted ? this.win(f.id) : null;
      this.arena.news.ends(f.id);
      const told = this.k.net.toUser(f.id, TELL.ring, {
        do: 'result', place: this.place, kind: this.kind, won, why, gone: this.gone ?? null, score: [this.score[mine], this.score[1 - mine]], stake: this.stake, each: won ? each : 0,
        coins: pay?.coins ?? 0, counted, played, left: Math.max(0, left), total, machine: this.machine, other: this.nameOf(other(f.side)),
      });
      if (!told) this.arena.news.later(f.id, this.inWords(f, won, each));
    }
  }
  /** The result for somebody who is not there to see it. */
  inWords(f, won, each) {
    const who = this.nameOf(other(f.side)), end = won ? `You have won the match against ${who}` : won === null ? `Your match against ${who} is over, and nobody has won` : `${who} won the match`;
    return `${end} while you were offline.${!this.stake ? '' : won ? ` The stakes are yours: ${each} coins.` : won === null ? ` Your ${this.stake} coins came back.` : ` Your ${this.stake} coins are gone.`}`;
  }
  /** One more on the board: only people count, and only while the pair still earns from each other. */
  win(id) {
    const { store, scores } = this.k, n = store.get(`user:${id}`, 'wins', 0) + 1;
    store.set(`user:${id}`, 'wins', n);
    scores.submit(BOARD.duel, id, n);
    return n;
  }
  /** How often these people may still earn from each other today after this time, -1 when it was enough before. */
  pairs() {
    const { store } = this.k, d = new Date(this.k.now()), day = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`, key = [...this.ids].sort().join('+');
    let e = store.get('global', 'pairs', null);
    if (e?.day !== day) e = { day, n: {} };
    const n = (e.n[key] ?? 0) + 1;
    if (n > RULES.pairs) return -1;
    store.set('global', 'pairs', { day, n: { ...e.n, [key]: n } });
    return RULES.pairs - n;
  }
  nameOf(side) {
    const ids = this.sides[SIDES.indexOf(side)];
    if (this.machine && side === SIDE.teal) return this.opponent;
    return ids.length === 1 ? this.names.get(ids[0]) : side === SIDE.ember ? 'Ember' : 'Teal';
  }
  /** Everybody goes back to the post, one beside the other. */
  close() {
    this.done = true;
    const people = this.members.filter(f => !f.absent).map(f => f.player), m = this.marks(this.duel ? MARK.ringOut : MARK.lotOut)[0];
    this.bout.close();
    const waiting = new Set(people.map(p => p.id));                          // they still stand where they fought
    for (const p of people) { const { x, y, z } = freeSpot(this.room, m, waiting); waiting.delete(p.id); p.teleport(x, y, z, m.data?.yaw ?? 0); }
  }
  /** The server stops in the middle of it: they read it when they are back. */
  cut(f) { const { news } = this.arena; news.ends(f.id); if (this.room.closed) news.later(f.id, news.stopped(this.asNews(f.side))); }
  /** It cannot be finished: everybody gets back what they put in. Nobody has won. */
  cancel() {
    if (this.phase !== 'over') for (const f of this.bout?.members.values() ?? []) this.cut(f);
    this.phase = 'over'; this.winner = null; this.why = 'cancelled'; this.done = true; this.until = 0;
    if (this.stake && !this.paid) { this.paid = true; this.arena.pots.refund(this.id); }
    this.bout?.close();
  }

  // ── for the browsers ────────────────────────────────────────────────────
  show() {
    const lost = this.away.size && this.phase === 'play' ? [...this.away][0] : null, held = lost && this.duel;
    return {
      id: this.id, bout: this.bout.id, phase: this.phase, kind: this.kind, machine: this.machine, stake: this.stake, round: this.round, to: this.to, extra: this.extra,
      until: held ? 0 : this.until, left: held ? Math.round((this.until - this.room.now) / 1000) * 1000 : 0, waits: lost ? { name: this.names.get(lost[0]), until: lost[1] + RULES.lost } : null,
      sides: SIDES.map((side, s) => ({ name: this.nameOf(side), score: this.score[s], people: this.sides[s].map(id => ({ id, name: this.names.get(id), in: this.bout.members.has(id) })) })),
      last: this.last, winner: this.winner, why: this.why, lamps: this.lamps?.show() ?? null,
    };
  }
}
