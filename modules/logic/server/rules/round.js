// Games that begin and end for everybody at once. "round": the most points win. "together": all win or nobody does.
// Phases: idle, lobby (t0 is the moment of GO, everybody counts down to it; 0 while people are missing), on, over (the result is read), and idle again.
// A game for two waits until the second one is there. Whoever does not want to wait says so and plays alone, unless the wright has ruled that out.
// States of a player: ready, run, home (together: has reached the finish), out (no lives left, looks on).
import { TEAMS } from '../../shared/ports.js';
import { Game, RESULT_MS } from './game.js';
import { again, spent } from './sparks.js';

const COUNT_MS = 3200;                   // the shortest way from "everybody is ready" to GO
const LONGEST = 3600000;
const TWICE_MS = 700;                    // a second press this soon after joining is a finger that bounced, not the wish to play alone
const CROWD = 30;                        // metres around the cabinet: who stands there plays when a clock or a machine starts the game

const TIMED = new Set(['goal', 'finish', 'win']);       // ends that somebody has reached. Whoever is left over, or ahead when the clock runs out, has points and no time

const sideOf = P => P.team ?? P.id;

export class Round extends Game {
  constructor(hall, g) {
    super(hall, g);
    this.next = new Set();               // came too late, play in the next round
    this.total = { a: 0, b: 0, all: 0 };
    this.versus = false;                 // did it begin with somebody to play against?
    this.wins = null;                    // { ids, team, tie, why } while the result is shown
    this.since = 0;                      // when the lobby opened
    this.due = 0;                        // when a lobby with enough people would start by itself
    this.solo = false;                   // those who are here have decided not to wait
    this.sides = null;                   // with teams or without: settled at GO, whatever is built or taken away while it runs
  }
  /** How many it takes. Without a number of its own: two where people need each other. Seconds to wait 0 means that nobody is waited for. */
  get needs() { const { people, lobby } = this.data; return people || (lobby > 0 && (this.kind === 'together' || this.teams) ? 2 : 1); }
  /** How many are still missing before it can begin. */
  get waits() { return this.phase === 'lobby' && !this.solo ? Math.max(0, this.needs - this.players.size) : 0; }
  /** The points of both teams, for screens. They stay on the wall until the next round begins. */
  tally() { this.g.out('ember', this.total.a); this.g.out('teal', this.total.b); }
  get teams() { return this.sides ?? (this.kind === 'round' && (this.data.teams || this.hall.partsOf(this, 'logic:team-pad').length > 0)); }

  // ── the lobby ───────────────────────────────────────────────────────────
  join(player, team = null) {
    const P = this.players.get(player.id);
    if (!P && this.late) { this.enter(player, 'run').t0 = this.t0; this.say(player, 'go', { at: this.t0 }); return {}; }
    if (this.phase === 'on' || this.phase === 'over') {
      if (P && this.phase === 'on' && P.state !== 'out') return {};
      this.next.add(player.id);
      if (!P) { this.hall.gameOf(player)?.leave(player, 'other'); this.watch.add(player.id); }
      this.say(player, 'wait', { over: this.phase === 'over' });
      this.dirty = true;
      return {};
    }
    const first = this.phase === 'idle';
    if (first) this.open();
    if (P) { if (!team) this.ready(P, player); return {}; }
    const fresh = this.enter(player, 'ready');
    if (this.teams) this.side(player, fresh, team ?? this.lighter());
    if (first) this.call(player);
    this.plan();
    return {};
  }
  /** One more pair of hands is welcome where all win together, until the first has arrived: nobody at the finish waits for a stranger. In a round it would not be fair. */
  get late() { return this.kind === 'together' && this.phase === 'on' && ![...this.players.values()].some(P => P.state === 'home'); }
  open() {
    this.phase = 'lobby';
    this.t0 = this.due = 0;
    this.since = Math.round(this.now);
    this.solo = false;
    this.wins = null;
    this.dirty = true;
  }
  /** Whoever stands near is asked to come along. */
  call(player) { this.ring.look(player, this.waits || this.data.lobby > 0 ? undefined : COUNT_MS); }
  /** Sets the moment of GO after somebody came, went, got ready or answered. Once it is set it only comes closer, unless people are missing again. */
  plan() {
    if (this.phase !== 'lobby') return;
    this.dirty = true;
    if (this.waits) { this.t0 = this.due = 0; return; }
    this.due ||= this.now + this.data.lobby * 1000;
    const ready = [...this.players.values()].every(P => P.set);
    let at = this.due;
    if (this.ring.size && !this.solo) at = Math.max(at, ready ? this.ring.soon : this.ring.until);      // whoever is ready waits less long for an answer
    else if (ready) at = 0;                                                  // nobody has to wait when everybody is ready
    at = Math.round(Math.max(at, this.now + COUNT_MS));
    this.t0 = this.t0 ? Math.min(this.t0, at) : at;
  }
  /** E once more: ready, or, while somebody is missing, "I play without them". */
  ready(P, player) {
    if (this.waits) {
      if (this.now - P.came < TWICE_MS) return;
      if (this.data.alone === false) { this.miss(player, P, 'people', { left: this.waits }); return; }
      P.set = true;
      if ([...this.players.values()].every(x => x.set)) { this.solo = true; this.ring.end('begun'); }
    } else P.set = true;
    this.plan();
  }
  /** Somebody who was asked says "not now". */
  declined(player) {
    if (!this.ring.no(player.id)) return;
    this.sayAll('declined', { name: player.name });
    this.plan();
  }
  /** The goal was reached while the game still waited for company. That counts: the clock runs from the moment the lobby opened. */
  early() {
    const { since } = this;
    this.solo = true;
    this.t0 = since;
    this.go();
  }
  start(player) { if (!this.hall.gameOf(player) && (this.phase === 'idle' || this.phase === 'lobby' || this.late) && !this.watch.has(player.id)) this.join(player); }

  size(team) { let n = 0; for (const P of this.players.values()) if (P.team === team) n++; return n; }
  /** The team that needs somebody. */
  lighter() { const a = this.size('a'), b = this.size('b'); return a <= b ? 'a' : 'b'; }
  side(player, P, team) {
    if (P.team === team) return;
    P.team = team;
    this.belong(player, P);
    this.say(player, 'team', { team });
    this.dirty = true;
  }
  /** Everybody has a side where there are teams, and nobody where there are none: a pad may have come or gone since they joined. */
  sort() {
    const { teams } = this;
    for (const P of this.players.values()) {
      const player = this.live(P);
      if (!player || !!P.team === teams) continue;
      if (teams) { this.side(player, P, this.lighter()); continue; }
      P.team = null;
      this.belong(player, P);
      this.dirty = true;
    }
  }
  /** Somebody steps on a team pad. True when they are in that team now. */
  pad(player, team) {
    if (!this.teams) return false;
    const P = this.players.get(player.id);
    if (P && this.phase === 'lobby') { this.side(player, P, team); return true; }
    if (P && this.phase === 'on') { if (P.team !== team) this.miss(player, P, 'team'); return P.team === team; }
    if (P || this.watch.has(player.id)) return false;
    this.join(player, team);
    return this.players.has(player.id);
  }
  /** Two people in one team are not a match: the last who came change over until the sides differ by one at most. */
  balance() {
    const list = [...this.players.values()].reverse();
    for (;;) {
      const a = this.size('a'), b = this.size('b');
      if (Math.abs(a - b) < 2) return;
      const from = a > b ? 'a' : 'b', P = list.find(x => x.team === from);
      this.side(this.live(P), P, from === 'a' ? 'b' : 'a');
    }
  }

  // ── it runs ─────────────────────────────────────────────────────────────
  go() {
    for (const P of [...this.players.values()]) if (!this.live(P)) this.players.delete(P.id);
    if (!this.players.size) { this.rest(); return; }
    this.sort();
    this.sides = this.teams;
    if (this.sides) this.balance();
    this.ring.end('begun');
    this.phase = 'on';
    this.endsAt = this.data.seconds > 0 ? this.t0 + this.data.seconds * 1000 : 0;
    this.total = { a: 0, b: 0, all: 0 };
    this.versus = this.kind === 'round' && this.players.size > 1;
    for (const P of this.players.values()) Object.assign(P, { state: 'run', t0: this.t0, points: 0, lives: this.data.lives, set: false });
    this.reset();
    this.dirty = true;
    this.sayAll('go', { at: this.t0 });
    this.tally();
    this.g.out('started', 1, this.live(this.players.values().next().value));
    this.g.out('running', true);
  }
  /** Sparks lie there again. */
  reset() { for (const g of this.hall.partsOf(this, 'logic:pickup')) again(g); }

  turn(now) {
    if (this.phase === 'lobby') { this.gather(now); return; }
    if (this.phase === 'over') { if (now >= this.endsAt) this.rest(); return; }
    if (this.phase !== 'on') return;
    const end = this.data.seconds > 0 ? this.t0 + this.data.seconds * 1000 : 0;
    if (end !== this.endsAt) { this.endsAt = end; this.dirty = true; }               // the wright changed the limit in the middle
    if (now >= (end || this.t0 + LONGEST)) this.judge('time');
  }

  /** The lobby, once per tick. While somebody is missing, whoever comes near is asked too. */
  gather(now) {
    if (!this.players.size) { this.rest(); return; }
    this.sort();
    if (this.ring.step(now) || !!this.waits === !!this.t0) this.plan();      // the second half: the wright has just changed how many it takes
    if (this.waits && now >= this.ring.lookAt) this.call(this.players.values().next().value);
    if (this.t0 && now >= this.t0) this.go();
  }

  point(player, n, from = null) {
    const P = player && this.players.get(player.id), shared = this.kind === 'together';
    if (this.phase !== 'on' || (P ? P.state !== 'run' && P.state !== 'home' : !shared) || (P && this.cheats(player))) return false;
    if (P) P.points += n;
    this.total.all += n;
    if (P?.team) { this.total[P.team] += n; this.tally(); }
    this.dirty = true;
    if (P) this.say(player, 'point', { n, total: P.points, ...(P.team && { team: this.total[P.team] }), ...(shared && { all: this.total.all }), ...(from && { from }) });
    const reached = shared ? this.total.all : P.team ? this.total[P.team] : P.points;
    if (this.data.goal > 0 && reached >= this.data.goal) this.judge('goal', P);
    return true;
  }
  /** A spark was taken: with nothing left to find there is nothing left to do. */
  emptied() {
    if (this.phase !== 'on' || this.data.goal > 0) return;
    const sparks = this.hall.partsOf(this, 'logic:pickup').filter(g => g.data.points > 0 && !g.data.back);
    if (sparks.length && sparks.every(g => spent(g, this))) this.judge('all');
  }
  finish(player, time) {
    const P = this.players.get(player.id);
    if (P && this.waits && !this.cheats(player)) { if (this.course.length) this.miss(player, P, 'start'); else this.early(); }
    if (this.phase !== 'on' || P?.state !== 'run' || this.cheats(player)) return false;
    if (this.missing(P)) { this.miss(player, P, 'gates'); return false; }
    if (this.kind === 'round') { this.judge('finish', P, time); return true; }
    P.state = 'home';
    P.ms = Math.max(1, Math.round(time - this.t0));
    this.dirty = true;
    this.sayAll('home', { name: P.name, left: this.running() });
    if (!this.running()) this.judge('finish', null, time);
    return true;
  }
  /** Whoever has reached the finish waits for the others and for what they share. Whoever is out only looks on. */
  holds(id) { return this.phase === 'on' && ['run', 'home'].includes(this.players.get(id)?.state); }
  running() { let n = 0; for (const P of this.players.values()) if (P.state === 'run') n++; return n; }

  out(player, P) {
    P.state = 'out';
    this.dirty = true;
    this.say(player, 'out');
    if (!this.running()) { this.judge(this.kind === 'together' && [...this.players.values()].some(x => x.state === 'home') ? 'finish' : 'lives'); return; }
    if (this.kind !== 'round' || !this.versus) return;
    const sides = new Set();
    for (const x of this.players.values()) if (x.state === 'run') sides.add(sideOf(x));
    if (sides.size === 1) this.judge('last', [...this.players.values()].find(x => x.state === 'run'));
  }
  departed(P) {
    this.next.delete(P.id);
    if (this.shut || this.phase === 'over') return;
    if (!this.players.size) { const was = this.phase === 'on'; this.rest(); if (was) this.g.out('ended'); return; }
    this.plan();
    if (this.phase !== 'on') return;
    if (this.kind === 'together') { if (!this.running()) this.judge([...this.players.values()].some(x => x.state === 'home') ? 'finish' : 'lives'); return; }
    const sides = new Set([...this.players.values()].filter(x => x.state === 'run').map(sideOf));
    if (this.versus && sides.size === 1) this.judge('alone', [...this.players.values()].find(x => x.state === 'run'));
    else if (!sides.size) this.judge('lives');
  }

  // ── who has won ─────────────────────────────────────────────────────────
  /** why: goal, finish, win (a wire), all (every spark is found), last (nobody else has lives), alone (the others left), time, stop, lives. by: who decided it. */
  judge(why, by = null, at = this.now) {
    if (this.phase !== 'on') return;
    const all = [...this.players.values()], ms = Math.max(1, Math.round(Math.min(at, this.endsAt || Infinity) - this.t0));
    const points = P => (P.team ? this.total[P.team] : P.points);
    let winners = [], tie = false;
    if (this.kind === 'together') winners = ['goal', 'finish', 'win', 'all'].includes(why) ? all.filter(P => why !== 'finish' || P.state === 'home') : [];
    else if (by) winners = all.filter(P => sideOf(P) === sideOf(by));
    else if (why !== 'lives' && (this.versus || why === 'all')) {
      const top = Math.max(...all.map(points));
      winners = top > 0 ? all.filter(P => points(P) === top) : [];
      tie = new Set(winners.map(sideOf)).size > 1;
    }
    this.phase = 'over';
    this.endsAt = Math.round(this.now + RESULT_MS);
    this.wins = { ids: winners.map(P => P.id), team: !tie && winners[0]?.team ? winners[0].team : null, tie, why };
    this.dirty = true;
    this.results(all, winners, { why, ms, tie, points });
    for (const P of winners) this.won(P);
    this.g.out('running', false);
    this.g.out('ended', 1, by && this.live(by));
  }
  results(all, winners, { why, ms, tie, points }) {
    const together = this.kind === 'together', goal = !together && this.data.goal, reached = together || TIMED.has(why);
    const scores = new Map(), order = [...all].sort((a, b) => points(b) - points(a)), meta = together ? { run: this.k.uid('r'), ids: winners.map(P => P.id) } : null;     // one line for all of them, see best.js
    for (const P of [...winners, ...order.filter(x => !winners.includes(x))]) {       // the best first: everybody's place counts those above them
      if (this.unit === 'points') { if (P.points > 0) scores.set(P.id, this.score(P, P.points)); } else if (reached && winners.includes(P)) scores.set(P.id, this.score(P, ms, meta));
      else if (goal) scores.set(P.id, this.short(P));
    }
    const rows = this.hall.best.top(this.board), of = this.hall.best.count(this.board);
    for (const r of scores.values()) if (r.rank) r.of = of;
    const table = order.slice(0, 6).map(P => ({ id: P.id, name: P.name, points: P.points, ...(P.team && { team: P.team }) }));
    const common = { title: this.data.title, mode: this.kind, why, ms, tie, unit: goal && !reached ? 'points' : this.unit, ...(goal && { goal }), alone: this.kind === 'round' && !this.versus, table, rows, ...(this.teams && { teams: { a: this.total.a, b: this.total.b } }), ...(this.kind === 'together' && { all: this.total.all }) };
    const names = winners.map(P => P.name), team = this.teams && winners.length && !tie ? TEAMS[winners[0].team].name : null;
    for (const P of all) {
      const player = this.live(P);
      if (player) this.say(player, 'result', { ...common, won: winners.includes(P), names, winner: team, points: P.points, place: 1 + all.filter(x => points(x) > points(P)).length, ...(P.team && { team: P.team }), ...scores.get(P.id) });
    }
    for (const id of this.watch) { const player = this.room.players.get(id); if (player) this.say(player, 'result', { ...common, watching: true, won: false, names, winner: team, points: Math.max(0, ...all.map(points)) }); }
  }
  /** Back to sleep, or straight into the lobby with those who are waiting. */
  rest() {
    for (const P of [...this.players.values()]) { const p = this.live(P); this.players.delete(P.id); if (p?.data.logicGame?.cabinet === this.id) p.data.logicGame = null; }
    const waiting = [...this.next].map(id => this.room.players.get(id)).filter(p => p && !this.hall.gameOf(p)), here = waiting.filter(p => this.beside(p));
    for (const p of waiting) if (!here.includes(p)) this.say(p, 'left', { why: 'away' });
    this.next.clear();
    this.watch.clear();
    this.ring.close();
    this.phase = 'idle';
    this.solo = false;
    this.sides = null;
    this.t0 = this.endsAt = this.due = 0;
    this.wins = null;
    this.dirty = true;
    this.g.out('running', false);
    this.all(here);
  }

  /** Several people at once. They are in already, so the first of them asks none of the others. */
  all(people) { for (const p of people) this.ring.came(p.id); for (const p of people) this.join(p); }

  // ── wires ───────────────────────────────────────────────────────────────
  input(port, player) {
    if (port === 'start') {
      if (this.phase !== 'idle') { if (player && (this.phase === 'lobby' || this.late) && !this.players.has(player.id)) this.join(player); return; }
      const c = this.g.prop;
      const crowd = player ? [player] : [...this.room.players.values()].filter(p => !this.hall.gameOf(p) && Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) < CROWD);
      this.all(crowd);
      return;
    }
    if (port === 'stop') { if (this.phase === 'lobby') { this.sayAll('left', { why: 'stop' }); this.rest(); } else this.judge('stop'); return; }
    if (port === 'point') { this.point(player, 1); return; }
    if (port === 'home') { if (player) this.finish(player, this.now); return; }          // like a finish line: together, all of them have to arrive
    if (port === 'win' && player && this.waits && this.players.has(player.id) && !this.cheats(player)) this.early();
    if (port !== 'win' || this.phase !== 'on') return;
    const P = player && this.players.get(player.id);
    if (this.kind === 'together') this.judge('win'); else if (P?.state === 'run' && this.strict && this.missing(P)) this.miss(player, P, 'gates'); else if (P?.state === 'run') this.judge('win', P); else if (!player) this.judge('time');
  }

  /** Equal sides stand in every light there is: the score stands still, and the panel says why. */
  get contested() { const holds = this.phase === 'on' ? this.hall.partsOf(this, 'logic:hold') : []; return holds.length > 0 && holds.every(g => g.pub.fight); }

  describe() {
    const d = super.describe();
    if (this.contested) d.contested = true;
    if (this.teams) d.teams = { a: this.total.a, b: this.total.b };
    if (this.kind === 'together') d.total = this.total.all;
    if (this.wins) d.wins = this.wins;
    if (this.waits) Object.assign(d, { waits: this.waits, alone: this.data.alone !== false });
    if (this.phase === 'lobby' && this.ring.size) d.asked = this.ring.names;
    if (this.next.size) d.waiting = [...this.next];
    return d;
  }
}
