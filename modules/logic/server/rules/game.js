// What every kind of game has in common: who plays, which gate is next, falling, leaving, and what the browsers are told.
// Run (run.js) and Round (round.js) add when it starts, what counts and who has won.
import { unitOf } from './best.js';
import { Ring } from './ring.js';

export const RESULT_MS = 9000;           // how long a result stays
const TELL_MS = 100;                     // the state of a game is sent at most this often
const MISS_MS = 2500;                    // "that was the wrong gate" at most this often
export const JOIN_RANGE = 40;            // metres from the cabinet within which one can join
const BESIDE = 12;                       // metres from a part of the game: whoever waits there for the next round has not walked off
const FAR = 70;                          // metres from everything that belongs to the game
const FAR_MS = 6000;                     // so long somebody may be that far away
const LOOK_MS = 1000;
const NEXT = 6;                          // gates that are marked at the same time, at most

const byOrder = (a, b) => a.prop.data.n - b.prop.data.n || (a.id < b.id ? -1 : 1);

export class Game {
  constructor(hall, g) {
    this.hall = hall; this.k = hall.k; this.g = g; this.room = g.room; this.id = g.id;
    this.kind = g.data.kind;
    this.unit = unitOf(g.data);
    this.board = hall.best.board(g.room, g.id, g.data);
    this.players = new Map();            // user id -> entry
    this.watch = new Set();              // user ids of those who look on
    this.phase = 'idle'; this.t0 = 0; this.endsAt = 0;
    this.course = [];                    // checkpoints in their order
    this.ring = new Ring(this);          // who has been asked to come along
    this.dirty = false; this.toldAt = 0; this.lookAt = 0; this.shut = false;
  }
  get data() { return this.g.data; }
  get now() { return this.room.now; }
  live(P) { return this.room.players.get(P.id) ?? null; }
  /** Is somebody in the middle of it, so that nobody takes them along to another place? run.js and round.js know. */
  holds() { return false; }

  // ── coming and going ────────────────────────────────────────────────────
  enter(player, state) {
    this.hall.gameOf(player)?.leave(player, 'other');
    this.watch.delete(player.id);
    const P = { id: player.id, name: player.name, team: null, points: 0, state, t0: 0, ms: 0, until: 0, passed: new Set(), splits: [], lives: this.data.lives, save: null, farSince: 0, missAt: 0, pace: null, came: this.now };
    this.players.set(player.id, P);
    this.ring.came(player.id);
    this.belong(player, P);
    this.dirty = true;
    return P;
  }
  /** What the other gadgets ask for: server/who.js. */
  belong(player, P) { player.data.logicGame = { cabinet: this.id, team: P.team }; }

  /** why: 'quit' by choice, 'far' walked away, 'fly', 'other' game, 'gone' from the room, 'done' the result has been read, 'closed', 'changed'. */
  leave(player, why) {
    this.watch.delete(player.id);
    const P = this.players.get(player.id);
    if (P) {
      this.players.delete(player.id);
      if (player.data.logicGame?.cabinet === this.id) player.data.logicGame = null;
      if (why !== 'done' && why !== 'gone') this.say(player, 'left', { why });
      this.departed(P);
    }
    this.dirty = true;
    return P;
  }
  departed() {}
  /** The cabinet was taken away, or it is another game now. */
  close(why) {
    this.shut = true;
    this.ring.close();
    for (const P of [...this.players.values()]) { const player = this.live(P); if (player) this.leave(player, why); }
    this.players.clear(); this.watch.clear();
    this.room.state.del(`logic.game.${this.id}`);
  }

  // ── gates ───────────────────────────────────────────────────────────────
  /** The course was rebuilt, perhaps while somebody is on it. */
  changed() {
    this.course = [...this.hall.partsOf(this, 'logic:checkpoint')].sort(byOrder);
    if (this.players.size) this.dirty = true;
  }
  /** Checkpoints that are still missing. */
  missing(P) { let n = 0; for (const g of this.course) if (!P.passed.has(g.id)) n++; return n; }
  /** Is it the turn of this checkpoint? Those with the number 0 may be passed at any time, equal numbers in any order. */
  due(P, g) {
    if (g.prop.data.n === 0) return true;
    for (const c of this.course) if (c.prop.data.n > 0 && !P.passed.has(c.id)) return c.prop.data.n === g.prop.data.n;
    return false;
  }
  /** Ids of the gates somebody has to pass now. */
  ahead(P) {
    if (P.state === 'ready') return this.kind === 'run' ? this.ids('logic:start') : [];
    if (P.state !== 'run') return [];
    const open = this.course.filter(g => !P.passed.has(g.id) && this.due(P, g)).map(g => g.id);
    return open.length ? open.slice(0, NEXT) : this.ids('logic:finish');
  }
  ids(type) { return this.hall.partsOf(this, type).slice(0, NEXT).map(g => g.id); }
  get strict() { return this.kind === 'run' || this.hall.partsOf(this, 'logic:finish').length > 0; }

  /** Somebody passes a checkpoint. True when it counts. save: where to come back to. */
  reach(player, g, time, save) {
    const P = this.players.get(player.id);
    if (P?.state !== 'run') return false;
    if (P.passed.has(g.id)) return false;
    if (this.strict && !this.due(P, g)) { this.miss(player, P, 'order'); return false; }
    P.passed.add(g.id);
    P.save = save;
    P.splits.push(Math.max(0, Math.round(time - P.t0)));
    const i = P.splits.length - 1, before = P.pace?.[i];
    this.say(player, 'split', { gate: g.id, step: P.passed.size, of: this.course.length, ms: P.splits[i], ...(Number.isFinite(before) && { gap: P.splits[i] - before }) });
    this.dirty = true;
    return true;
  }
  miss(player, P, why, more) {
    if (this.now - P.missAt < MISS_MS) return;
    P.missAt = this.now;
    this.say(player, 'missed', { why, left: this.missing(P), ...more });
  }

  // ── falling ─────────────────────────────────────────────────────────────
  /** Where somebody goes on after a fall: the last checkpoint, else before the start line. */
  back(P) { return P.save ?? (this.kind === 'run' ? this.lineUp() : null); }
  /** In front of the cabinet, for somebody who comes from far away. */
  atCabinet() {
    const { x, y, z, yaw, scale } = this.g.prop, far = 1.7 * (scale || 1), at = { x: x + Math.sin(yaw) * far, y: y + 0.05, z: z + Math.cos(yaw) * far, yaw }, free = this.room.roomAt(at.x, at.y, at.z);
    return free ? { ...at, y: free[1] } : at;
  }
  /** A place in front of the start line, on the side of the cabinet, looking through it. */
  lineUp() {
    const g = this.hall.partsOf(this, 'logic:start')[0];
    if (!g) return null;
    const p = g.prop, sin = Math.sin(p.yaw), cos = Math.cos(p.yaw), c = this.g.prop, side = (c.x - p.x) * sin + (c.z - p.z) * cos >= 0 ? 1 : -1;
    return { x: p.x + sin * 2.6 * side, y: p.y + 0.05, z: p.z + cos * 2.6 * side, yaw: side > 0 ? p.yaw : p.yaw + Math.PI };
  }
  /** atSpawn: the kernel has already brought the body to the arrival point. False when there is no better place to go. */
  fell(player, atSpawn = false) {
    const P = this.players.get(player.id);
    if (P?.state !== 'run') return false;
    const place = this.back(P);
    if (!place && !atSpawn) return false;
    if (place) this.hall.put(player, place, 'checkpoint');
    if (this.data.lives > 0) P.lives = Math.max(0, P.lives - 1);
    this.dirty = true;
    this.say(player, 'fall', { ...(this.data.lives > 0 && { lives: P.lives }) });
    if (this.data.lives > 0 && P.lives === 0) this.out(player, P);
    return true;
  }
  out() {}

  // ── time ────────────────────────────────────────────────────────────────
  step(now) {
    this.turn(now);
    if (this.shut) return;
    if (this.players.size && now >= this.lookAt) { this.lookAt = now + LOOK_MS; this.lookAround(now); }
    if (this.dirty && now - this.toldAt >= TELL_MS) this.tell(now);
  }
  turn() {}
  lookAround(now) {
    for (const P of [...this.players.values()]) {
      const player = this.live(P);
      if (!player) continue;
      if (this.near(player)) P.farSince = 0; else if (!P.farSince) P.farSince = now; else if (now - P.farSince > FAR_MS) this.leave(player, 'far');
    }
  }
  near(player, far = FAR, cabinet = far) {
    const close = ({ prop: p }, d = far) => (p.x - player.x) ** 2 + (p.y - player.y) ** 2 + (p.z - player.z) ** 2 < d * d;
    if (close(this.g, cabinet)) return true;
    for (const list of Object.values(this.hall.lists.get(this) ?? {})) if (list.some(g => close(g))) return true;
    return false;
  }
  /** Is somebody who waits for the next round still there? */
  beside(player) { return this.near(player, BESIDE, JOIN_RANGE); }
  /** Those who may build here can fly anywhere. In a game that is no way to win, unless everybody may fly in this world. */
  cheats(player) { return player.mode === 'fly' && !this.room.world.rules.fly; }

  // ── telling ─────────────────────────────────────────────────────────────
  say(player, kind, more = {}) { player.send('logic.moment', { kind, game: this.id, ...more }); }
  /** To everybody who plays or looks on. */
  sayAll(kind, more) { for (const set of [this.players.keys(), this.watch]) for (const id of set) { const p = this.room.players.get(id); if (p) this.say(p, kind, more); } }

  entry(P) {
    const e = { id: P.id, name: P.name, state: P.state, next: this.ahead(P), step: this.course.length - this.missing(P) };
    if (P.team) e.team = P.team;
    if (P.points) e.points = P.points;
    if (P.t0) e.t0 = P.t0;
    if (P.ms) e.ms = P.ms;
    if (this.data.lives > 0) e.lives = P.lives;
    if (P.set) e.set = true;
    return e;
  }
  describe() {
    const { title, color, goal, seconds } = this.data;
    return { phase: this.phase, t0: this.t0, endsAt: this.endsAt, title, kind: this.kind, color, goal, seconds, of: this.course.length, players: [...this.players.values()].map(P => this.entry(P)), watch: [...this.watch], teams: null };
  }
  tell(now) {
    this.dirty = false;
    this.toldAt = now;
    const quiet = this.phase === 'idle' && !this.players.size && !this.watch.size;
    this.room.state.set(`logic.game.${this.id}`, quiet ? null : this.describe());
  }

  // ── results ─────────────────────────────────────────────────────────────
  /** Writes a result down and says what it was worth. */
  score(P, value, meta = null) {
    const { best } = this.hall, before = best.own(this.board, P.id), r = best.submit(this.board, P.id, value, meta);
    return { best: r.best, rank: r.rank, of: best.count(this.board), unit: this.unit, value, ...(before && { before: before.score }) };
  }
  /** The same for somebody who has not reached the goal: their points count, not the time. */
  short(P) {
    if (!(P.points > 0)) return { unit: 'points' };
    const { best } = this.hall, { was, ...r } = best.short(this.board, P.id, P.points);
    return { ...r, of: best.count(this.board), unit: 'points', value: P.points, ...(was && { before: was.score, beforeUnit: was.u }) };
  }
  /** Exactly one call for every winner of a game. */
  won(P) {
    this.k.bus.emit('logic:win', { room: this.room, userId: P.id, worldId: this.room.world.id });
    this.g.out('won', 1, this.live(P));
  }
}
