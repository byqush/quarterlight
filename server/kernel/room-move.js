// Is this movement possible? Browsers move their own body, so the server checks every report: kind to bad lines, firm with cheats.
//
// Distance is paid from a budget that refills with time. After a silence it holds what the person could have walked meanwhile, so a
// burst of delayed reports passes, while the sum of all steps can never be faster than the speed that is allowed.
import { BODY } from '../../shared/constants.js';
import { MOVE, isWall } from '../../shared/physics.js';

export { isWall };

const SLACK = 1.15;                      // clocks and rounding never agree completely
const FREE = 1.5;                        // metres that are always there
const SILENCE = 0.25;                    // a pause longer than this many seconds was the line, not the person
const LONGEST = 6;                       // seconds of silence that are paid back at most

const FALL = 130;                        // m/s
const WANT = 1.25;                       // ground this close under the feet still holds
const TOUCH = 1.4;                       // width of the box that looks for something to hold on to
const UNDER = 0.58;                      // width of the box that looks for ground under the feet, a hair less than the body: a wall beside it is no ground
const KICKS = 3;                         // jumps off walls before the feet need ground again, see client/kernel/player-modes.js
const BURIED_MS = 3000;                  // time to work oneself out of blocks that appeared around the body
const HOVER_MS = 2500;                   // nobody hangs in the air longer than this without falling
const FAST_MS = 1500;                    // speed from a jump, a hook or a vehicle fades over this time
const EDIT_GRACE_MS = 1000;              // blocks that appear around somebody do not count against them for this long
const SHUT_MS = 5000;                    // whoever is stuck this soon after blocks have changed was built in, and did not creep there
const RIDE = 6;                          // metres between a seated person and the vehicle at most, and
const RIDE_LAG = 0.35;                   // seconds of its speed on top: passengers see it a little in the past
const UPDRAFT = 60;                      // metres a rising wind may carry somebody at least; to its top in any case
const BOUNCE = 42;                       // metres the bounciest block throws somebody up
const OUTSIDE = 256;                     // metres beyond the borders of the world

// Metres per second at rules.speed 1, and metres somebody may rise without touching anything. What a mode allows beyond walking is generous: it depends on
// slopes, ropes and rails, and whether there is one is asked by modules/motion/server/guard.js.
const SPEEDS = MOVE.speeds, RISES = MOVE.rises;

/** A distance budget. allow() pays for one step and says whether there was enough. */
export class Reach {
  constructor(now) { this.reset(now); }
  reset(now) { this.at = now; this.left = FREE; this.cap = FREE; }
  allow(now, speed, metres) {
    const dt = Math.min(LONGEST, Math.max(0, (now - this.at) / 1000)), normal = speed * 0.6 + FREE;
    this.at = now;
    this.cap = Math.max(normal, this.cap - speed * 0.5 * dt, dt > SILENCE ? speed * SLACK * dt + FREE : 0);
    this.left = Math.min(this.cap, this.left + speed * SLACK * dt);
    if (metres > this.left) return false;
    this.left -= metres;
    return true;
  }
  /** A way the server chose costs as much as one's own. It never leaves a debt that would hold up honest steps. */
  pay(metres) { this.left = Math.max(0, this.left - metres); }
}

export class MoveCheck {
  constructor(room, player) {
    this.room = room; this.player = player;
    this.reach = new Reach(room.now);
    this.climb = new Reach(room.now);    // the same for the way up
    this.buriedAt = 0;                   // since when the body has been inside blocks
    this.heard = room.now;               // when the last report came
    this.held = room.now;                // when the body last touched something
    this.touchAt = 0;                    // since when it has been touching without a break, 0 in the air
    this.ride = null;                    // the entity it sits on
    this.topY = 0; this.rise = 0;        // height since then: where it started, how much more is allowed
    this.airY = 0; this.airAt = 0;
    this.fast = 0; this.fastAt = 0;      // the highest recent speed limit, fading
    this.boost = 0; this.boostUntil = 0;
    this.lift = 0;
    this.pull = 0;                       // the gravity these heights were worked out with
    this.graceUntil = 0;
    this.builtAt = -1e9;                 // when blocks changed around it
    this.shutAt = this.shutFrom = -1e9;  // when it was last refused inside a thing without a way out, and since when that goes on
    this.free = false; this.freeAt = -1e9;
  }

  /** Starts afresh at a place the server chose. */
  reset() {
    const { now } = this.room;
    this.reach.reset(now);
    this.climb.reset(now);
    this.heard = this.held = this.airAt = now;
    this.topY = this.airY = this.player.y;
    this.rise = this.jump(); this.pull = this.gravity();
    this.fast = 0; this.touchAt = 0;
  }

  /** The server puts the body into the nearest room, see shut(). Budgets and heights stay as they are: whoever gets refused on purpose gains nothing. */
  letOut([x, y, z]) {
    const p = this.player;
    this.reach.pay(Math.hypot(x - p.x, z - p.z));
    this.climb.pay(Math.max(0, y - p.y));
    this.held = this.airAt = this.room.now;
    this.airY = y;
    this.buriedAt = 0;
  }

  /** Something on the server throws this player around. */
  allowSpeed(speed, ms) {
    const { now } = this.room;
    this.boost = now < this.boostUntil ? Math.max(this.boost, speed) : speed;
    this.boostUntil = Math.max(this.boostUntil, now + ms + 600);
    this.lift = Math.max(this.lift, speed * (ms / 1000) + speed * speed / (2 * this.gravity()));
  }
  impulse(x, y, z) {
    const side = Math.hypot(x, z), { now } = this.room;
    this.boost = Math.min(FALL, (now < this.boostUntil ? this.boost : BODY.sprint) + side);
    this.boostUntil = now + 3000;
    if (y > 0) this.lift += y * y / (2 * this.gravity()) * 1.5 + 2;
  }

  gravity() {
    const p = this.player, zone = this.room.zoneAt(p.x, p.y + 0.9, p.z);
    return Math.max(0.5, zone.gravity ?? this.room.world.rules.gravity);
  }
  leap() { return BODY.jump * Math.max(0.5, this.room.world.rules.jump); }
  jump() { const v = this.leap(); return v * v / (2 * this.gravity()) * 1.5 + 2.4; }
  /** Metres that jumps from wall to wall and a pull over an edge add to a jump. */
  kicks() { const v = this.leap(); return KICKS * v * v / (2 * this.gravity()) + 1.5; }

  /** Flying is open to everybody by rule, to those who may build here, and to moderators. Asked again once a second. */
  mayFly() {
    const { now } = this.room;
    if (now - this.freeAt > 1000) { this.freeAt = now; this.free = this.room.mayFly(this.player.user); }
    return this.free;
  }

  /** Returns null when the step to s is fine, otherwise the reason. s: { x, y, z, mode, seq }. */
  check(s, seqStep) {
    const { room, player: p } = this, { now } = room, { rules } = room.world, free = this.mayFly();
    const gap = Math.min(LONGEST, (now - this.heard) / 1000);
    this.heard = now;
    const dx = s.x - p.x, dy = s.y - p.y, dz = s.z - p.z, side = Math.hypot(dx, dz);
    if (s.mode === 'fly' && !free) return 'fly';
    const [sx, sy, sz] = room.voxels.size;
    if (s.x < -OUTSIDE || s.z < -OUTSIDE || s.x > sx + OUTSIDE || s.z > sz + OUTSIDE || s.y > sy + 1024) return 'outside';
    if (s.mode !== 'seat') this.ride = null;
    else if (this.riding(s)) return null;

    const touching = free || this.touches(s), airy = s.mode === 'glide' || s.mode === 'hook';
    let limit = SPEEDS[s.mode] * rules.speed;
    if ((s.mode === 'glide' && !rules.glide) || (airy && touching && this.touchAt && now - this.touchAt > 1000)) limit = BODY.sprint * rules.speed;     // nobody glides along the ground
    if (free) limit = Math.max(limit, BODY.flyFast * Math.max(1, rules.speed));
    limit = this.withHelp(limit, s);

    // One step on its own: as far as the time between two reports allows, so a jump across the map is refused at once.
    const time = Math.max(seqStep * 0.05, Math.min(1, gap)), far = free ? Math.hypot(side, dy) : side;
    if (far > limit * 1.4 * time + FREE) return 'jump';
    if (dy < -(FALL * Math.max(seqStep * 0.05, gap) + 3)) return 'jump';
    if (!this.reach.allow(now, limit, far)) return 'speed';
    if (free) { this.land(s); return null; }
    // Upwards nobody is faster than a jump, a throw or the way they move: without this, a roof far above would be ground to stand on after a single step.
    const up = Math.max(limit, this.leap() * 1.25, Math.min(FALL, Math.sqrt(2 * this.gravity() * this.lift)));
    if (dy > up * 1.4 * time + FREE + BODY.step) return 'rise';
    if (!this.climb.allow(now, up, Math.max(0, dy))) return 'rise';
    if (now > this.graceUntil && this.throughWall(p, s)) return 'wall';
    return this.airborne(s, dy, touching);
  }

  /** Speed that comes from elsewhere: pushes, moving platforms, conveyor belts, wind, and what is left of an earlier swing. */
  withHelp(limit, s) {
    const { room } = this, { now } = room;
    if (now < this.boostUntil) limit = Math.max(limit, this.boost + 1);
    limit += room.carrySpeed(s);
    const since = now - this.fastAt, flies = s.mode === 'air' && this.touchAt === 0;      // whoever folds the wing at speed flies on like a stone, and loses little of it
    const left = flies ? Math.max(0, this.fast - MOVE.airFade * since / 1000) : this.fast * Math.max(0, 1 - since / FAST_MS);
    if (limit >= left) { this.fast = limit; this.fastAt = now; }
    return Math.max(limit, left);
  }

  touches(s) {
    return !this.room.space.fits(s.x, s.y - WANT, s.z, TOUCH, WANT + 1.7) || this.room.inLiquid(s.x, s.y, s.z);
  }
  /** Ground under the feet, water, or something made for climbing. A bare wall at one's side is none of them. */
  carried(s) {
    const { room } = this, { voxels, space } = room;
    // Whoever says they are partly inside a wall does not stand on it: then only what is below the middle counts.
    const width = space.fits(s.x, s.y + 0.3, s.z, UNDER, 0.8) ? UNDER : 0.1;
    if (!space.fits(s.x, s.y - WANT, s.z, width, WANT - 0.02) || room.inLiquid(s.x, s.y, s.z)) return true;
    const { climb } = voxels.info;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) if (climb[voxels.get(s.x + (i & 1 ? 0.7 : -0.7), s.y + j * 0.9, s.z + (i & 2 ? 0.7 : -0.7)) & 1023]) return true;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) if (climb[voxels.get(s.x + (i === 0 ? 0.7 : i === 1 ? -0.7 : 0), s.y + j * 0.9, s.z + (i === 2 ? 0.7 : i === 3 ? -0.7 : 0)) & 1023]) return true;
    return false;
  }
  /** Something this check does not know carries the body: heights are counted from here on. */
  holds() {
    this.held = this.airAt = this.room.now;
    this.topY = this.airY = this.player.y;
    this.rise = this.jump(); this.pull = this.gravity();
  }
  land(s) {
    const { room } = this, { now } = room;
    this.held = this.airAt = now;
    this.touchAt ||= now;
    this.topY = this.airY = s.y;
    this.rise = this.jump(); this.pull = this.gravity();
    if (now > this.boostUntil) this.lift = 0;
    const { push, bounce } = room.footing(s);
    if (bounce) this.lift = Math.max(this.lift, BOUNCE);
    if (push) {                                                // a launch pad or a belt under the feet
      this.boost = Math.max(now < this.boostUntil ? this.boost : 0, push + BODY.sprint);
      this.boostUntil = now + 2500;
      this.lift = Math.max(this.lift, push * push / (2 * this.gravity()) * 1.5 + 2);
    }
  }

  /** Nobody climbs through the air or hangs in it. */
  airborne(s, dy, touching) {
    const { now } = this.room, special = RISES[s.mode];
    if (touching && this.carried(s)) { this.land(s); return null; }
    if (special > this.rise) this.rise = special;            // stays until the next ground: the way up goes on for a moment when the mode ends
    if (touching) {                                          // a wall: it stops a fall and throws one a little higher, but nobody walks up a tower
      this.held = this.airAt = now;
      this.airY = s.y;
      this.touchAt ||= now;
      return dy > 0 && s.y - this.topY > this.rise + this.lift + this.kicks() ? 'rise' : null;
    }
    this.touchAt = 0;
    if (this.room.zoneAt(s.x, s.y + 0.9, s.z).y > 0) this.lift = Math.max(this.lift, UPDRAFT, this.windTop(s) - this.topY);
    // Whoever jumps into a place with less gravity keeps the speed of the heavy jump and rises much higher with it. Paid once per flight and gravity.
    const pull = this.gravity();
    if (pull < this.pull) {
      this.rise = Math.max(this.rise, s.y - this.topY + this.jump());
      this.lift = Math.min(Math.max(this.lift, 2 * UPDRAFT), this.lift * this.pull / pull);
      this.pull = pull;
    }
    if (dy > 0 && s.y - this.topY > this.rise + this.lift) return 'rise';
    if (special !== undefined || this.lift > 0 || this.gravity() < 6) {
      this.airAt = now; this.airY = s.y;
      if (special !== undefined) this.held = now;
      return null;
    }
    if (now - this.held > HOVER_MS && now - this.airAt > 1000) {
      if (s.y > this.airY - 1.5) return 'hover';
      this.airAt = now; this.airY = s.y;
    }
    return null;
  }

  /** The upper end of the rising winds around a body. */
  windTop({ x, y, z }) {
    let top = -Infinity;
    for (const q of this.room.colliders.zones.values()) {
      if (q.push?.[1] > 0 && Math.abs(x - q.x) <= q.hx && Math.abs(y + 0.9 - q.y) <= q.hy && Math.abs(z - q.z) <= q.hz) top = Math.max(top, q.y + q.hy);
    }
    return top;
  }

  /** The middle of a body is never inside a full solid block, unless it was built around it. */
  throughWall(a, b) {
    const { room } = this, ya = a.y + 0.9, yb = b.y + 0.9;
    if (room.walled(a.x, ya, a.z)) {
      if (!room.walled(b.x, yb, b.z)) { this.buriedAt = 0; return false; }
      this.buriedAt ||= room.now;
      return room.now - this.buriedAt > BURIED_MS && (a.x !== b.x || a.y !== b.y || a.z !== b.z);      // rock is no way to travel
    }
    this.buriedAt = 0;
    const dx = b.x - a.x, dy = yb - ya, dz = b.z - a.z, n = Math.ceil(Math.hypot(dx, dy, dz) / 0.25);
    if (n === 0) return false;
    if (room.walled(b.x, yb, b.z)) return true;
    let inside = 0;
    for (let i = 1; i < n; i++) if (room.walled(a.x + dx * i / n, ya + dy * i / n, a.z + dz * i / n)) inside++;
    return inside >= 4;                                      // a corner cut between two reports is shorter than a metre
  }

  /** Seated people move with their vehicle, which has its own check. To get on, one has to stand beside it. */
  riding(s) {
    const beside = (e, at) => Math.hypot(e.x - at.x, e.y - at.y, e.z - at.z) < RIDE + Math.hypot(e.vx, e.vy, e.vz) * RIDE_LAG;
    if (this.ride?.gone || (this.ride && !beside(this.ride, s))) this.ride = null;
    if (!this.ride) {                                        // getting on: through the door of the vehicle, not through a wall
      if (this.throughWall(this.player, s)) return false;
      this.ride = this.room.ents.list.find(e => beside(e, s) && beside(e, this.player)) ?? null;
    }
    if (!this.ride || this.throughWall(this.ride, s)) return false;       // nor does anybody sit on the other side of a wall from it
    this.reset();
    this.fast = Math.hypot(this.ride.vx, this.ride.vy, this.ride.vz) + BODY.sprint;       // jumping off keeps the speed for a moment
    this.fastAt = this.room.now;
    return true;
  }

  /** Blocks have just changed around this player. */
  excuse() { this.builtAt = this.room.now; this.graceUntil = this.builtAt + EDIT_GRACE_MS; }

  /**
   * Somebody inside something solid cannot be put back there: their browser looks for the way out again and again. null for everybody else, otherwise
   * { at, built }. at: the nearest room, null when there is none far and wide. built: blocks were put around them, so it is not their doing.
   * Through a wall only those are let out who were built in; whoever stands in a thing finds a way around walls.
   */
  shut() {
    const { room, player: p } = this, { space } = room, rock = space.buried(p.x, p.y, p.z);
    if (!rock && (p.mode === 'seat' || space.fits(p.x, p.y + 0.02, p.z, BODY.width - 0.04, BODY.crouch - 0.04))) return null;
    const built = rock || room.now - this.builtAt < SHUT_MS;
    const at = space.wayOut(p.x, p.y, p.z, BODY.width, BODY.height, built ? null : (x, y, z) => !this.throughWall(p, { x, y, z }));
    if (at || rock) return { at, built };
    if (room.now - this.shutAt > 1000) this.shutFrom = room.now;      // a thing between walls: it may be a door or a platform on its way, so it gets a moment
    this.shutAt = room.now;
    return room.now - this.shutFrom > BURIED_MS ? { at, built } : null;
  }
}
