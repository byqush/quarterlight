// The coin line: throwing the coin, and the swing. No three.js and no page in here, the tests run it in Node. Owner: W03.3.
//
// Phases of a line: 'idle' in the pocket, 'out' the coin flies, 'held' it has bitten and somebody hangs from it, 'back' it comes home.
// The line is measured from the raised hand (HAND above the feet) to the coin. It is a rope: it can be slack, it can be wound in, but it never
// gets longer than it was at the start.
import { MOVE } from '../../../../shared/physics.js';
import { BODY } from '../../../../shared/constants.js';
import { MSG, ROPE } from '../../shared/ids.js';
import { HAND, holds } from '../../shared/defs/weight.js';

const COIN = 115;                        // metres per second, there and back
const TOP = MOVE.speeds.hook * 0.8;      // what a swing can reach. The check of the server counts to MOVE.speeds.hook
const SHORT = 1.5;                       // nobody winds the coin into the hand
const REEL = 9.5, OUT = 7;               // metres per second, winding in and letting out
const TUG = 0.45;                        // seconds of the gentle pull at the start
const PUMP = 10, STEER = 6;              // metres per second squared along the swing, and with a slack line
const CLEAR = 0.8;                       // metres left between the feet and the ground at the lowest point
const TIGHT = 9;                         // metres of line under which a swing calms down, or one would whirl around the coin
const GIVE = 0.8;                        // metres the line stretches when a fall ends in it
const LOST = 2;                          // metres beyond the first length at which it slips off
const CONES = [0.022, 0.05];             // radians around the crosshair in which a thin post still counts as aimed at
const NEAR_MISS = 8;                     // rays per cone
const TOOTH = 0.42;                      // metres of line per click of the winder
const CHECK = 6;                         // steps between two looks whether the block is still there

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const cent = v => Math.round(v * 100) / 100;

export function createLine(app, motion) {
  const { physics, net, audio, fx } = app, p = app.player, b = p.body;
  const line = {
    phase: 'idle', at: [0, 0, 0], normal: [0, 1, 0],
    /** Metres the coin has flown from the hand and has to fly. */
    flown: 0, far: 0,
    /** What waits at the end of the flight: 'hold', 'slip' (something that moves) or 'miss'. */
    end: 'miss',
    length: 0, first: 0, age: 0, taut: false,
    /** Metres per second at which it is being wound in, negative when it is let out. */
    reel: 0,
  };
  const quiet = { volume: 1, rate: 1 }, spot = { volume: 1, at: line.at };
  const breeze = { volume: 0, rate: 1 }, tooth = { volume: 1, rate: 1 };
  let count = 0, wind = null, windAt = 0, wound = 0, ground = -Infinity;

  // ── aiming ────────────────────────────────────────────────────────────
  /**
   * What the coin would meet. Only solid parts count, not the empty middle of a ring or a gate, which physics.ray answers with unless it is told { solid: true }. It asks here itself, because it wants to know who carries the point and how slippery it is.
   * Returns { t, at, normal, slip } or null.
   */
  function meet(o, d) {
    const block = app.voxels.world?.raycast(o, d, ROPE.reach) ?? null, solid = physics.colliders.ray(o, d, block ? block.t : ROPE.reach), h = solid ?? block;
    if (!h) return null;
    const { t } = h, at = [cent(o[0] + d[0] * t), cent(o[1] + d[1] * t), cent(o[2] + d[2] * t)];
    return { t, at, normal: [h.nx, h.ny, h.nz], slip: !!solid && (solid.mover || solid.tag?.kind !== 'prop') };
  }

  /** Where the crosshair rests, and when that is open sky, whatever stands right beside it. */
  function aim() {
    const o = p.eye(), d = p.look();
    physics.colliders.seek(net.now());
    let found = meet(o, d);
    if (found) return found;
    const level = Math.hypot(d[0], d[2]) || 1e-6, rx = -d[2] / level, rz = d[0] / level, ux = -d[1] * rz, uy = rz * d[0] - rx * d[2], uz = d[1] * rx, v = [0, 0, 0];
    for (const wide of CONES) {
      for (let i = 0; i < NEAR_MISS; i++) {
        const a = i / NEAR_MISS * Math.PI * 2, c = Math.cos(a) * wide, s = Math.sin(a) * wide;
        v[0] = d[0] + rx * c + ux * s; v[1] = d[1] + uy * s; v[2] = d[2] + rz * c + uz * s;
        const len = Math.hypot(v[0], v[1], v[2]), next = meet(o, [v[0] / len, v[1] / len, v[2] / len]);
        if (next && !next.slip && (!found || next.t < found.t)) found = next;
      }
      if (found) return found;
    }
    return null;
  }

  // ── the flight ────────────────────────────────────────────────────────
  const reachOf = at => Math.hypot(at[0] - b.x, at[1] - b.y - HAND, at[2] - b.z);
  const put = (to, from) => { to[0] = from[0]; to[1] = from[1]; to[2] = from[2]; };

  line.throw = () => {
    if (line.phase === 'held' || line.phase === 'out' || !motion.can('hook')) return false;
    const found = aim();
    if (found) { put(line.at, found.at); put(line.normal, found.normal); line.end = found.slip ? 'slip' : 'hold'; } else {
      const d = p.look();
      line.at[0] = b.x + d[0] * ROPE.reach * 0.8; line.at[1] = b.y + HAND + d[1] * ROPE.reach * 0.8; line.at[2] = b.z + d[2] * ROPE.reach * 0.8;
      line.end = 'miss';
    }
    line.phase = 'out'; line.flown = 0; line.far = Math.max(0.5, reachOf(line.at));
    audio.play('motion:coin-throw', quiet);
    return true;
  };

  function comeBack() {
    line.phase = 'back';
    line.far = Math.max(0.5, Math.min(reachOf(line.at), ROPE.reach * 1.5));
    line.flown = Math.min(line.flown, line.far);
  }

  function arrive() {
    if (line.end === 'miss') { comeBack(); return; }
    spot.at = line.at;
    if (line.end === 'slip') {
      audio.play('motion:coin-slip', spot);
      fx.burst('motion:coin-slip', line.at, { dir: line.normal });
      motion.rumble(0, 0.35, 70);
      comeBack();
      return;
    }
    if (!motion.can('hook') || !ropeable(p.mode) || reachOf(line.at) > ROPE.reach + 1 || !holds(p.space, line.at)) { comeBack(); return; }
    audio.play('motion:coin-bite', spot);
    fx.burst('motion:coin-bite', line.at, { dir: line.normal });
    motion.rumble(0.25, 0.6, 90);
    net.send(MSG.rope, { at: [line.at[0], line.at[1], line.at[2]] });
    p.setMode('hook', { at: line.at });
  }

  /** Before every step of the body. */
  line.step = dt => {
    if (line.phase === 'out') {
      line.far = Math.max(0.5, reachOf(line.at));
      if ((line.flown += COIN * dt) >= line.far) { line.flown = line.far; arrive(); }
    } else if (line.phase === 'back' && (line.flown -= COIN * dt) <= 0) {
      line.phase = 'idle'; line.flown = 0;
      audio.play('motion:coin-home', quiet);
    }
  };

  /** Lets go. leap: with a jump, which gives more height than opening the hand. */
  line.release = (leap = false) => {
    if (line.phase === 'out') { comeBack(); return; }
    if (line.phase !== 'held') return;
    if (line.age > 0.25) {                                       // tapping it again and again is no ladder
      const close = line.length < 3.5 && b.y + HAND < line.at[1] + 1;
      b.vy += leap ? (close ? 7 : 5) : 2.2;
      audio.play(leap ? 'motion:coin-leap' : 'motion:coin-go', quiet);
    }
    p.setMode('air');
  };

  /** The server says that nothing holds this line. */
  line.drop = () => { if (line.phase === 'held') p.setMode('air'); };
  line.reset = () => { line.drop(); line.phase = 'idle'; line.flown = 0; };

  // ── the swing ─────────────────────────────────────────────────────────
  const opts = { step: 0.5, snap: 0, edge: false, bounce: true };

  function hush() { wind?.stop(250); wind = null; windAt = 0; }
  function blow(speed, dt) {
    const loud = clamp((speed - 5) / 26, 0, 0.8);
    windAt += (loud - windAt) * Math.min(1, dt * 6);
    wind ??= audio.loop('move:glide', { volume: 0 }) ?? null;
    breeze.volume = windAt; breeze.rate = 0.7 + speed / 60;
    wind?.set(breeze);
  }

  line.mode = {
    enter(_, data) {
      if (!data?.at) throw new Error('The coin line needs { at: [x, y, z] }.');
      if (data.at !== line.at) put(line.at, data.at);
      line.phase = 'held'; line.age = 0; line.reel = 0; line.taut = false; count = 0;
      line.first = line.length = Math.max(SHORT, reachOf(line.at));
      p.rising = false;
      ground = b.grounded ? b.y : -Infinity;
      p.touch?.();
      if (b.grounded && line.at[1] > b.y + 3) { b.leaveGround(); b.vy = Math.max(b.vy, 3.4); }
    },

    step(_, input, dt) {
      const at = line.at, wet = p.around.level;
      if (!motion.can('hook') || wet > b.height * 0.8 || (++count % CHECK === 0 && !holds(p.space, at))) { p.setMode('air'); p.move(dt, opts); return; }
      if (input.pressed('jump')) { line.release(true); p.move(dt, opts); return; }
      if (b.height < BODY.height && p.space.fits(b.x, b.y + 0.002, b.z, b.width, BODY.height)) { b.height = BODY.height; p.crouching = false; }
      line.age += dt;

      // ── what the hands want ─────────────────────────────────────────
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw), side = input.move.x, ahead = -input.move.z, out = input.held('crouch');
      let x = b.x - at[0], y = b.y + HAND - at[1], z = b.z - at[2], d = Math.hypot(x, y, z) || 1e-6;
      winch(dt, d, ahead, out);

      // ── what pulls ──────────────────────────────────────────────────
      let speed = Math.hypot(b.vx, b.vy, b.vz);
      const ease = clamp(1.15 - speed / TOP, 0, 1), power = (line.taut ? PUMP : STEER) * ease;
      let ax = (c * side - s * ahead * 0.55) * power, ay = 0, az = (-s * side - c * ahead * 0.55) * power;
      if (line.taut) { const k = (ax * x + az * z) / (d * d); ax -= x * k; ay -= y * k; az -= z * k; }        // only along the swing
      const slow = Math.exp(-(0.045 + wet * 0.8 + (line.taut && line.length < TIGHT ? (1 - line.length / TIGHT) * 8 : 0)) * dt);
      b.vx = (b.vx + ax * dt) * slow; b.vy = (b.vy + (ay - p.here.gravity) * dt) * slow; b.vz = (b.vz + az * dt) * slow;
      if (b.grounded) scrape(c, s, side, ahead, dt);

      // ── what the line allows ────────────────────────────────────────
      const px = x + b.vx * dt, py = y + b.vy * dt, pz = z + b.vz * dt, next = Math.hypot(px, py, pz);
      if (next > line.length) {
        const away = (b.vx * x + b.vy * y + b.vz * z) / d;
        if (!line.taut && away > 2) turnFall(x / d, y / d, z / d, away);
        if (away > 4) line.length = Math.min(Math.max(line.length, line.first + GIVE), line.length + away * 0.6 * dt);       // it gives a little, so a fall does not end like at a wall
        const qx = x + b.vx * dt, qy = y + b.vy * dt, qz = z + b.vz * dt, q = Math.hypot(qx, qy, qz), k = Math.min(1, line.length / q);
        b.vx = (qx * k - x) / dt; b.vy = (qy * k - y) / dt; b.vz = (qz * k - z) / dt;
        line.taut = true;
      } else if (next < line.length - 0.12) line.taut = false;

      const most = TOP * Math.min(1, p.here.speed);
      speed = Math.hypot(b.vx, b.vy, b.vz);
      if (speed > most) { const k = most / speed; b.vx *= k; b.vy *= k; b.vz *= k; speed = most; }
      const vx = b.vx, vy = b.vy, vz = b.vz;
      p.move(dt, opts);

      // ── what came of it ─────────────────────────────────────────────
      const knock = Math.hypot(b.vx - vx, b.vy - vy, b.vz - vz);
      if (knock > 5 && (b.wall || b.ceiling)) { quiet.volume = Math.min(1, knock / 16); audio.play('motion:coin-bump', quiet); quiet.volume = 1; motion.rumble(0.5, 0.2, 90); }
      x = b.x - at[0]; y = b.y + HAND - at[1]; z = b.z - at[2]; d = Math.hypot(x, y, z);
      if (d > line.first + LOST) { p.setMode('air'); return; }
      if (d > line.length) line.length = Math.min(d, line.first + GIVE);                       // held back by a corner: it cannot be wound in there
      p.lean = line.taut ? clamp(Math.atan2(x * c - z * s, Math.max(0.5, -y)) * 0.45, -0.4, 0.4) : 0;
      blow(speed, dt);
    },

    exit() {
      if (line.phase !== 'held') return;
      net.send(MSG.rope, { at: null });
      line.flown = reachOf(line.at);
      line.taut = false;
      comeBack();
      hush();
      p.rising = false;                                          // kernel: a jump that is let go early falls faster, this was none
    },
  };

  /** Winds the line in and lets it out: forward, crouch, the pull at the start, and enough to keep the feet off the ground. */
  function winch(dt, d, ahead, out) {
    let want = 0;
    if (out) want = -OUT;
    else {
      if (ahead > 0.2) want = REEL * ahead;
      if (line.age < TUG) want = Math.max(want, 5 * (1 - line.age / TUG));
      if (b.grounded) ground = b.y;
      const hangs = line.at[1] - ground - HAND - CLEAR;                                    // longer than this, the feet drag over the ground
      if (hangs > SHORT && line.length > hangs) want = Math.max(want, REEL * 0.8);
    }
    line.reel += (want - line.reel) * Math.min(1, dt * 9);
    if (Math.abs(line.reel) < 0.05) { line.reel = 0; return; }
    const before = line.length;
    if (line.reel > 0) line.length = Math.max(Math.min(SHORT, line.length), Math.min(line.length, d + 0.02) - line.reel * dt);        // the slack goes first
    else line.length = Math.min(Math.max(line.first, line.length), line.length - line.reel * dt);
    if ((wound += Math.abs(line.length - before)) > TOOTH) { wound = 0; tooth.rate = line.reel > 0 ? 1 : 0.8; audio.play('motion:coin-tooth', tooth); }
  }

  /** A fall into the line becomes a swing: more than half of the speed that points away from the coin turns the corner. */
  function turnFall(nx, ny, nz, away) {
    const tx = b.vx - nx * away, ty = b.vy - ny * away, tz = b.vz - nz * away, t = Math.hypot(tx, ty, tz), all = Math.hypot(t, away);
    if (t < 0.8) return;
    const k = (t + (all - t) * 0.6) / t - 1;
    b.vx += tx * k; b.vy += ty * k; b.vz += tz * k;
  }

  /** With the feet on the ground one still walks. */
  function scrape(c, s, side, ahead, dt) {
    const k = 1 - Math.exp(-7 * dt), tx = (c * side - s * ahead) * BODY.walk, tz = (-s * side - c * ahead) * BODY.walk;
    b.vx += (tx - b.vx) * k; b.vz += (tz - b.vz) * k;
  }

  /** Whether there is something to hold on to where the crosshair rests. Slow enough to be asked only a few times a second. */
  line.inReach = () => { const hit = aim(); return !!hit && !hit.slip && hit.at[1] > b.y + HAND + 1; };
  return line;
}

/** From these ways of moving the coin can be thrown and caught. */
export const ropeable = mode => mode === 'walk' || mode === 'air' || mode === 'slide' || mode === 'glide' || mode === 'hook';
