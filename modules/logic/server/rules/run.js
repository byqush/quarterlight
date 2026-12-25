// A run: everybody on their own clock, as often as they like. It begins under the start line, or with a countdown where there is none.
// States of a runner: ready (on the way to the start line), count (3, 2, 1), run, done (reads the result).
import { Game, RESULT_MS } from './game.js';
import { again } from './sparks.js';

const READY_MS = 90000;                  // so long we wait for somebody to reach the start line
const COUNT_MS = 3200;
const LONGEST = 3600000;
const CARRY = 30;                        // metres to the start line from which on we bring people there
const HOLDS_MS = 600000;                 // whoever has passed the start so long ago has forgotten the run

export class Run extends Game {
  get lines() { return this.hall.partsOf(this, 'logic:start').length; }
  holds(id) { const P = this.players.get(id); return P?.state === 'count' || (P?.state === 'run' && this.now - P.t0 < HOLDS_MS); }

  /** E at the cabinet, or "again" in the middle of a run. */
  join(player) {
    const again = this.players.has(player.id), P = this.players.get(player.id) ?? this.enter(player, 'ready'), { now } = this;
    if (!again) { if (!this.ring.size) this.ring.asked.clear(); this.ring.look(player); }
    this.clear(P);
    P.lives = this.data.lives;
    if (this.lines) {
      const at = this.lineUp();
      P.state = 'ready';
      P.until = now + READY_MS;
      if (again || Math.hypot(at.x - player.x, at.y - player.y, at.z - player.z) > CARRY) this.hall.put(player, at, 'again');
    } else {
      P.state = 'count';
      P.t0 = Math.round(now + COUNT_MS);
    }
    this.phase = 'on';
    this.dirty = true;
    return {};
  }
  clear(P) {
    const was = P.state === 'run';
    P.passed.clear(); P.splits.length = 0; P.points = 0; P.save = null; P.ms = 0; P.t0 = 0; P.missAt = 0;
    this.refill(P);
    if (was) this.halted();
  }
  /** Sparks belong to every runner alone, and lie there again for the next try. */
  refill(P) { for (const g of this.hall.partsOf(this, 'logic:pickup')) again(g, P.id); }

  /** Somebody passes under the start line. False when that means nothing right now. */
  start(player, time) {
    const mine = this.hall.gameOf(player);
    if (mine && mine !== this && mine.kind !== 'run') return false;                 // busy with something else
    if (this.cheats(player)) return false;
    const P = this.players.get(player.id) ?? this.enter(player, 'ready');
    if (P.state === 'run' && this.course.length && !this.missing(P)) return false;   // the last bit of a lap leads through here
    this.clear(P);
    P.lives = this.data.lives;
    this.begin(player, P, time);
    return true;
  }
  begin(player, P, time) {
    P.state = 'run';
    P.t0 = Math.round(time);
    const own = this.unit === 'time' ? this.hall.best.own(this.board, P.id) : null, splits = own?.meta?.splits;
    P.pace = Array.isArray(splits) && splits.length === this.course.length ? splits : null;       // the course may have changed since
    this.phase = 'on';
    this.dirty = true;
    this.say(player, 'go', { at: P.t0, ...(own && { best: own.score }) });
    this.g.out('started', 1, player);
    this.g.out('running', true, player);
  }

  finish(player, time) {
    const P = this.players.get(player.id), { goal } = this.data;
    if (P?.state !== 'run') return false;
    if (this.missing(P)) { this.miss(player, P, 'gates'); return false; }
    if (goal > 0 && P.points < goal) { this.miss(player, P, 'points', { points: goal - P.points }); return false; }
    this.home(player, P, Math.max(1, Math.round(time - P.t0)));
    return true;
  }
  home(player, P, ms) {
    this.stop(P, ms);
    const score = this.score(P, ms, { splits: [...P.splits] });
    this.say(player, 'result', { title: this.data.title, mode: 'run', won: true, ms, ...(P.points && { points: P.points }), ...score, rows: this.hall.best.top(this.board) });
    this.won(P);
    this.ended(player);
  }
  lose(player, P, why) {
    this.stop(P, Math.round(this.now - P.t0));
    this.say(player, 'result', { title: this.data.title, mode: 'run', won: false, why, ms: P.ms, unit: this.unit, rows: this.hall.best.top(this.board) });
    this.ended(player);
  }
  stop(P, ms) { P.state = 'done'; P.ms = ms; P.until = this.now + RESULT_MS; this.dirty = true; }
  out(player, P) { this.lose(player, P, 'lives'); }

  /** The clocks that still run decide whether the game is on. */
  halted() { let any = false; for (const P of this.players.values()) if (P.state === 'run') any = true; this.g.out('running', any); }
  ended(player) { this.halted(); this.g.out('ended', 1, player); }
  departed(P) {
    this.refill(P);
    if (!this.players.size) this.phase = 'idle';
    if (P.state === 'run' && !this.shut) this.ended(this.live(P));
  }

  turn(now) {
    this.ring.step(now);
    const limit = this.data.seconds > 0 ? this.data.seconds * 1000 : LONGEST;
    for (const P of [...this.players.values()]) {
      const player = this.live(P);
      if (!player) continue;
      if (P.state === 'count' && now >= P.t0) this.begin(player, P, P.t0);
      else if (P.state === 'run') { if (this.cheats(player)) this.leave(player, 'fly'); else if (now - P.t0 > limit) this.lose(player, P, 'time'); }
      else if (P.state === 'done' && now > P.until) this.leave(player, 'done');
      else if (P.state === 'ready' && now > P.until && P.until) this.leave(player, 'done');
    }
  }

  // ── wires ───────────────────────────────────────────────────────────────
  input(port, player) {
    if (port === 'start') { if (player && !this.players.has(player.id)) this.join(player); return; }
    if (port === 'stop') { for (const P of [...this.players.values()]) { const p = this.live(P); if (p && P.state === 'run') this.lose(p, P, 'stop'); } return; }
    if (!player) return;
    if (port === 'point') this.point(player, 1); else if (port === 'win' || port === 'home') this.finish(player, this.now);
  }
  point(player, n, from = null) {
    const P = this.players.get(player.id);
    if (P?.state !== 'run' || this.cheats(player)) return false;
    P.points += n;
    this.dirty = true;
    this.say(player, 'point', { n, total: P.points, ...(from && { from }) });
    return true;
  }
  pad() { return false; }
}
