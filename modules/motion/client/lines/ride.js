// How a body rides a rail or hangs from a wire. Numbers only: neither three.js nor the page, so that test/bench.js can run it. Owner: W03.2.
//
//   player.setMode('grind', { line, s, dir })     stand on a rail; s metres from its start, dir 1 or -1, 0 lets speed and view decide
//   player.setMode('hook', { line, s, dir })      hang from a wire, feet RIDE.hang below it
//
// Whoever falls or jumps onto a rail is caught by it, whoever jumps close under a wire takes hold. Speed comes from how one arrives and from the
// slope, and it is taken along: by a jump, by the next line, by the fall behind the end.
import { BODY, ORDER } from '../../../../shared/constants.js';
import { RIDE } from '../../shared/ids.js';

const TOP = 25;                                    // m/s, clearly inside MOVE.speeds.grind and hook
const KIND = {
  rail: { hang: 0, least: 5, slope: 0.85, rub: 0.12, air: 0.0022, pop: 2.4, jump: 0.96, blockedY: 0.55 },
  wire: { hang: RIDE.hang, least: 5, slope: 0.7, rub: 0.15, air: 0.003, pop: 1.6, jump: 0.72, blockedY: 0.85 },
};
const PUSH = { to: 7, power: 3.5, brake: 5 };      // leaning forward helps up to this speed, leaning back brakes
const LAND = { side: 0.5, below: 0.35, above: 0.45, rising: 1 };       // where feet have to be for a rail to catch them, and how fast they may still rise
const GRASP = { reach: 0.95, ms: 0.8 };            // hands to wire, metres; seconds after a jump in which they take hold
const JOIN = 0.6;                                  // the next line begins this close to the end of the last one
const AGAIN = { jump: 0.3, drop: 0.8, end: 1.2 };  // seconds until the line just left may catch again
const TURN = { most: 1.2, part: 0.6 };             // radians: a view that is off by less than this turns towards the line when one gets on
const BEND = 2.2;                                  // metres ahead and behind from which a bend is felt
const BLOCKED = 0.45;                              // metres a wall may push one off the line before one falls off
const SOFT = { step: 0.5, snap: 0, edge: false, bounce: false };
const SILENT = { caught() {}, left() {}, bumped() {} };

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const ease = (k, dt) => 1 - Math.exp(-k * dt);
const turnTo = a => (a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a);

/** say: { caught(kind, hard), left(kind, how), bumped(kind) }, told when something can be seen or heard. */
export function createRide(app, motion, say = SILENT) {
  const { player: p, input } = app, { colliders } = app.physics, b = p.body;
  const at = {}, side = {}, found = {}, data = { line: null, s: 0, dir: 0 }, before = { x: 0, y: 0, z: 0 };
  const ride = { on: false, kind: 'rail', line: null, s: 0, v: 0 };
  let ox = 0, oy = 0, oz = 0, heading = 0, owed = 0, left = null, freeAt = -9, leftAt = -9, jumpAt = -9;

  const alive = line => colliders.lines.get(line.id) === line;
  const yawOf = (line, s, dir) => { line.at(s, side); return Math.atan2(-side.tx * dir, -side.tz * dir); };
  /** Heading around s, a little ahead and behind, so that the corners of the path are not felt. */
  function headingAt(line, s, dir) {
    const a = yawOf(line, s - 1.2, dir), c = yawOf(line, s + 1.2, dir);
    return a + turnTo(c - a) / 2;
  }

  // ── getting on ────────────────────────────────────────────────────────
  function take(kind, line, s, dir) {
    ride.on = true; ride.kind = kind; ride.line = line; ride.s = s;
    line.at(s, at);
    p.lean *= 0.5;
    ox = b.x - at.x; oy = b.y - (at.y - KIND[kind].hang); oz = b.z - at.z;
    heading = headingAt(line, s, dir);
  }

  function enter(kind, d) {
    const { least } = KIND[kind];
    if (!d?.line) throw new Error(`Riding a ${kind} needs { line, s, dir }.`);
    d.line.at(d.s, at);
    const flat = Math.hypot(b.vx, b.vz), along = b.vx * at.tx + b.vy * at.ty * 0.6 + b.vz * at.tz, hard = Math.min(1, Math.hypot(b.vx, b.vy, b.vz) / 18);
    // Without a clear direction one goes where one looks.
    const looks = -Math.sin(p.yaw) * at.tx - Math.cos(p.yaw) * at.tz, dir = d.dir || (Math.abs(along) > 1.5 ? Math.sign(along) : looks < 0 ? -1 : 1);
    const straight = flat > 0.1 ? Math.min(1, Math.abs(b.vx * at.tx + b.vz * at.tz) / flat) : 0;
    ride.v = dir * Math.min(TOP * p.here.speed, Math.max(least, along * dir, flat * (0.6 + 0.4 * straight)));
    b.leaveGround();
    if (b.height < BODY.height && p.space.fits(b.x, b.y + 0.002, b.z)) { b.height = BODY.height; p.crouching = false; }
    p.sprinting = p.rising = false;
    p.touch();
    take(kind, d.line, d.s, dir);
    const off = turnTo(heading - p.yaw);
    owed = Math.abs(off) < TURN.most && !motion.calm() ? off * TURN.part : 0;       // who comes from the side gets to see where it goes
    say.caught(kind, hard);
  }

  /** The thing with this line was moved, turned or edited under us: stay on when it is still there, fall when it is not. */
  function follow() {
    const { kind, line } = ride, { hang } = KIND[kind];
    line.at(ride.s, at);
    const dir = Math.sign(ride.v) || 1, tx = at.tx * dir, ty = at.ty * dir, tz = at.tz * dir;
    if (!colliders.lineNear(b.x, b.y + hang, b.z, RIDE.near * 0.9, found, kind)) return false;
    found.line.at(found.s, at);
    const next = at.tx * tx + at.ty * ty + at.tz * tz < 0 ? -1 : 1;
    ride.v = Math.abs(ride.v) * next;
    take(kind, found.line, found.s, next);
    return true;
  }

  // ── getting off ───────────────────────────────────────────────────────
  function leave(how) {
    const { kind, line, v } = ride, k = KIND[kind];
    line.at(clamp(ride.s, 0, line.length), at);
    b.vx = at.tx * v; b.vy = at.ty * v; b.vz = at.tz * v;
    if (how === 'jump') {
      b.vy = Math.max(0, b.vy) + BODY.jump * k.jump * p.here.jump;
      b.vx += p.wish.x * 2.2; b.vz += p.wish.z * 2.2;
      const s = Math.hypot(b.vx, b.vz), most = Math.max(TOP * p.here.speed, Math.abs(v));
      if (s > most) { b.vx *= most / s; b.vz *= most / s; }
      p.feel.jump();
    } else if (how === 'end') b.vy = Math.max(b.vy, 0) + k.pop;
    else if (how === 'ground') b.vy = 0;                          // the feet touch down: running on
    else if (how === 'blocked') { b.vx *= -0.15; b.vz *= -0.15; b.vy = Math.max(b.vy, 1.5); }
    freeAt = p.clock + (AGAIN[how] ?? AGAIN.end);
    p.setMode('air');
    if (how === 'jump') p.rising = true;
    if (how === 'blocked') say.bumped(kind); else say.left(kind, how === 'ground' ? 'end' : how);
  }
  function exit() {
    left = ride.line; leftAt = p.clock;
    if (freeAt < p.clock) freeAt = p.clock + AGAIN.drop;
    ride.on = false; ride.line = null;
  }

  /** Past the end: over to a line that begins there. False when there is none. */
  function join() {
    const { kind, line } = ride, over = ride.v > 0 ? ride.s - line.length : -ride.s;
    line.at(ride.v > 0 ? line.length : 0, at);
    if (!colliders.lineNear(at.x, at.y, at.z, JOIN, found, kind, line)) return false;
    const next = found.line, first = found.s < JOIN, last = found.s > next.length - JOIN;
    if (!first && !last && !next.closed) return false;
    const { tx, ty, tz } = at, way = ride.v > 0 ? 1 : -1;
    next.at(found.s, side);
    const dir = next.closed || (first && last) ? Math.sign((side.tx * tx + side.ty * ty + side.tz * tz) * way) || 1 : first ? 1 : -1;
    const speed = Math.abs(ride.v), was = heading;
    ride.v = speed * dir;
    take(kind, next, next.closed ? found.s : clamp(found.s + over * dir, 0, next.length), dir);
    owed += turnTo(heading - was);
    say.caught(kind, 0.25);
    return true;
  }

  // ── riding ────────────────────────────────────────────────────────────
  function wished() {
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw), { x, z } = input.move, { wish } = p;
    wish.x = c * x + s * z; wish.z = c * z - s * x; wish.length = Math.hypot(wish.x, wish.z); wish.ahead = -z;
  }

  function pace(k, dt) {
    const { gravity, speed } = p.here, pushed = p.wish.x * at.tx + p.wish.z * at.tz, most = TOP * speed;
    let { v } = ride;
    v -= gravity * k.slope * at.ty * dt;
    if (Math.abs(pushed) > 0.3) {
      if (pushed * v < 0) v += pushed * PUSH.brake * dt;
      else if (Math.abs(v) < PUSH.to * speed) v += pushed * PUSH.power * dt;
    }
    const rub = (k.rub + k.air * v * v + 0.6 / (1 + v * v)) * dt;       // the last term lets one come to rest in a valley
    ride.v = clamp(Math.abs(v) <= rub ? 0 : v - Math.sign(v) * rub, -most, most);
  }

  function step(dt) {
    if (!alive(ride.line) && !follow()) { leave('end'); return; }
    const k = KIND[ride.kind];
    wished();
    if (input.pressed('jump')) { jumpAt = p.clock; leave('jump'); p.move(dt, SOFT); return; }
    if (input.pressed('crouch')) { leave('drop'); p.move(dt, SOFT); return; }
    ride.line.at(ride.s, at);
    pace(k, dt);
    ride.s += ride.v * dt;
    if (ride.line.closed) ride.s = ((ride.s % ride.line.length) + ride.line.length) % ride.line.length;
    else if ((ride.s < 0 || ride.s > ride.line.length) && !join()) { leave('end'); p.move(dt, SOFT); return; }

    const { line, v } = ride, dir = v < 0 ? -1 : 1, soft = Math.exp(-9 * dt);
    line.at(ride.s, at);
    ox *= soft; oy *= soft; oz *= soft;
    const x = at.x + ox, y = at.y - k.hang + oy, z = at.z + oz;
    b.vx = (x - b.x) / dt; b.vy = (y - b.y) / dt; b.vz = (z - b.z) / dt;
    p.move(dt, SOFT);
    if (b.grounded) b.leaveGround();
    if (Math.hypot(b.x - x, b.z - z) > BLOCKED || y - b.y > k.blockedY) { leave('blocked'); return; }
    if (b.y - y > k.blockedY) { leave('ground'); return; }
    b.vx = at.tx * v; b.vy = at.ty * v; b.vz = at.tz * v;

    const now = headingAt(line, ride.s, dir), turned = turnTo(now - heading);
    heading = now;
    owed += Math.abs(turned) < 1 ? turned : 0;                    // more than that is a way back, not a bend
    const bend = turnTo(yawOf(line, ride.s + BEND * dir, dir) - yawOf(line, ride.s - BEND * dir, dir)) / (2 * BEND);      // radians per metre
    const lean = clamp(bend * v * v / Math.max(p.here.gravity, 6) * 0.75, -0.36, 0.36);
    p.lean += (lean - p.lean) * ease(5, dt);
  }

  const handler = kind => ({ enter(_, d) { enter(kind, d); }, step(_, __, dt) { step(dt); }, exit });
  motion.modes.set('grind', handler('rail'));
  motion.modes.set('hang', handler('wire'));

  // ── being caught ──────────────────────────────────────────────────────
  const skipped = () => (p.clock < freeAt ? left : null);
  function start(mode, line, s, dir) { data.line = line; data.s = s; data.dir = dir; p.setMode(mode, data); }

  function onRail() {
    if (b.vy > LAND.rising) return false;
    const dx = b.x - before.x, dy = b.y - before.y, dz = b.z - before.z, n = Math.min(12, Math.ceil(Math.hypot(dx, dy, dz) / 0.3) || 1);
    for (let i = 1; i <= n; i++) {
      const x = before.x + dx * i / n, y = before.y + dy * i / n, z = before.z + dz * i / n;
      if (!colliders.lineNear(x, y, z, 0.7, found, 'rail', skipped())) continue;
      const high = y - found.y;
      if (Math.hypot(x - found.x, z - found.z) > LAND.side || high > LAND.above || high < -LAND.below) continue;
      const { line, s } = found;
      line.at(s, at);
      const along = b.vx * at.tx + b.vz * at.tz;
      if (!line.closed && ((s < 0.3 && along < -0.5) || (s > line.length - 0.3 && along > 0.5))) continue;      // on its way out over the end
      start('grind', line, s, 0);
      return true;
    }
    return false;
  }
  function onWire() {
    if (p.clock - jumpAt > GRASP.ms || jumpAt <= leftAt || !colliders.lineNear(b.x, b.y + RIDE.hang, b.z, GRASP.reach, found, 'wire', skipped())) return false;
    start('hook', found.line, found.s, 0);
    return true;
  }

  /** Before every step of the body, while its keys are still fresh. */
  app.engine.onFixed(() => {
    if (input.pressed('jump') && !ride.on) jumpAt = p.clock;
    const falls = p.mode === 'air' && !b.grounded && p.alive && colliders.lines.size > 0;
    if (falls && Math.abs(b.x - before.x) + Math.abs(b.y - before.y) + Math.abs(b.z - before.z) < 6 && !p.building) onWire() || onRail();
    before.x = b.x; before.y = b.y; before.z = b.z;
  }, ORDER.PLAYER - 1);

  /** The view goes along with the bends, softly, and stays free to look around. */
  app.engine.onUpdate(dt => {
    if (Math.abs(owed) < 1e-5) return;
    const now = ride.on ? owed * ease(10, dt) : owed;
    owed = ride.on ? owed - now : 0;
    if (ride.on) p.yaw += now;
  }, ORDER.PLAYER - 2);

  return {
    /** What is ridden right now: on, kind 'rail' or 'wire', line, s, v (metres per second, negative towards the start). Do not change it. */
    state: ride,
    /** Takes hold of a wire by hand, from s in the direction dir. */
    grab(line, s, dir) { if (!ride.on && line.kind === 'wire' && p.alive) start('hook', line, s, dir); },
  };
}
