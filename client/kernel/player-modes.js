// The ways a body moves. Each mode is a small object with enter, step and exit; step runs exactly 60 times a second.
// They read p (the player), its body p.body, what surrounds it p.around, the numbers that hold here p.here, and the input.
import { BODY } from '../../shared/constants.js';

const COYOTE = 0.1;              // seconds after a ledge in which a jump still counts
const BUFFER = 0.13;             // seconds a jump pressed too early is remembered
const FALL_LIMIT = 55;
const FLOAT = 1.36;              // how deep the feet hang while the head is above water
const TAP = 0.3;                 // seconds between the two taps that start and end flying
const NO_STEP = { step: 0, snap: 0, edge: false, bounce: true };

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const ease = (k, dt) => 1 - Math.exp(-k * dt);

export function createModes(p) {
  const { body: b, around, here, wish } = p, timer = { jump: -9, ground: -9, slide: -9, climb: -9, swim: -9, tap: -9, seat: 0 };
  const opts = { step: BODY.step, snap: BODY.step, edge: false, bounce: true };
  let tossed = false;            // thrown up by a trampoline: plain gravity, or every bounce would be higher than the last

  // ── shared pieces ─────────────────────────────────────────────────────
  /** The wished direction on the ground, from the stick and the way the player looks. */
  function aim(input) {
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw), { x, z } = input.move;
    wish.x = c * x + s * z; wish.z = c * z - s * x;
    wish.length = Math.hypot(wish.x, wish.z);
    wish.ahead = -z;
  }

  /** Bends down or, when there is room, stands up. */
  function stance(low) {
    if (low) b.height = BODY.crouch;
    else if (b.height < BODY.height && p.space.fits(b.x, b.y + 0.002, b.z, b.width, BODY.height)) b.height = BODY.height;
    p.crouching = b.height < BODY.height;
  }

  function fall(dt, k = 1) { b.vy = Math.max(-FALL_LIMIT, b.vy - here.gravity * k * dt); }

  function leap(speed) {
    b.leaveGround();
    b.vy = Math.max(b.vy, 0) + speed;
    timer.jump = timer.ground = -9;
    p.rising = true;
  }

  function drift(tx, ty, tz, k) { b.vx += (tx - b.vx) * k; b.vy += (ty - b.vy) * k; b.vz += (tz - b.vz) * k; }

  /** Jumps when it was wished for and there is, or just was, something to jump from. */
  function tryJump(input) {
    if (input.pressed('jump')) timer.jump = p.clock;
    if (p.clock - timer.jump > BUFFER || p.clock - timer.ground > COYOTE || here.jump <= 0) return false;
    if (p.crouching) { stance(false); if (p.crouching) return false; }
    leap(BODY.jump * here.jump);
    p.feel.jump();
    return true;
  }

  function mayClimb() {
    if (!around.climb || p.clock - timer.climb < 0.35 || wish.length < 0.2) return false;
    return (wish.x * around.climbX + wish.z * around.climbZ) / wish.length > 0.35;
  }

  // ── on foot and in the air ────────────────────────────────────────────
  const foot = {
    step(_, input, dt) {
      aim(input);
      if (around.level > b.height * 0.62 && p.clock - timer.swim > 0.35) { p.setMode('swim'); modes.swim.step(p, input, dt); return; }
      if (mayClimb()) { p.setMode('climb'); return; }
      const speed = Math.hypot(b.vx, b.vz);
      if (b.grounded && input.pressed('crouch') && speed > BODY.walk * 1.2 * here.speed && p.clock - timer.slide > 0.45) { p.setMode('slide'); modes.slide.step(p, input, dt); return; }
      if (!b.grounded && wantsGlide(input)) { p.setMode('glide'); return; }

      const low = input.held('crouch');
      stance(low);
      p.sprinting = input.held('sprint') && wish.ahead > 0.3 && !p.crouching;
      let top = (p.crouching ? BODY.sneak : p.sprinting ? BODY.sprint : BODY.walk) * here.speed;
      if (wish.ahead < -0.3) top *= 0.82;
      if (around.level > 0.35) top *= 0.72;
      const tx = wish.x * top, tz = wish.z * top;

      const jumped = tryJump(input);
      if (b.grounded) {
        const grip = 1 - 0.95 * p.slip, k = ease((wish.length > 0.05 ? 13 : 11.5) * grip, dt);
        b.vx += (tx - b.vx) * k; b.vz += (tz - b.vz) * k;
        fall(dt);
      } else {
        steerInAir(tx, tz, dt);
        // A jump is as high as Space is held: letting go early pulls down harder. At the top gravity eases off for a moment.
        if (b.vy <= 0) p.rising = false;
        const held = input.held('jump');
        fall(dt, tossed ? 1 : p.rising && !held ? 2.3 : Math.abs(b.vy) < 1.4 && held ? 0.72 : b.vy < 0 ? 1.12 : 1);
      }
      opts.edge = low && !jumped; opts.bounce = !low;
      p.move(dt, opts);
      if (b.bounced) { timer.ground = -9; p.rising = false; tossed = true; }
      if (b.grounded) { timer.ground = p.clock; tossed = false; }
      p.mode = b.grounded || p.clock - timer.ground < 0.06 ? 'walk' : 'air';
    },
  };

  /** In the air one can steer, but speed that is already there is only lost slowly. */
  function steerInAir(tx, tz, dt) {
    if (wish.length < 0.05) { const k = ease(0.35, dt); b.vx -= b.vx * k; b.vz -= b.vz * k; return; }
    const before = Math.hypot(b.vx, b.vz), dx = tx - b.vx, dz = tz - b.vz, far = Math.hypot(dx, dz), a = Math.min(1, 24 * dt / Math.max(far, 1e-6));
    b.vx += dx * a; b.vz += dz * a;
    const now = Math.hypot(b.vx, b.vz), keep = before - 1.6 * dt;
    if (before > Math.hypot(tx, tz) && now < keep && b.vx * tx + b.vz * tz > 0) { const k = keep / Math.max(now, 1e-6); b.vx *= k; b.vz *= k; }
  }

  // ── sliding ───────────────────────────────────────────────────────────
  const slide = {
    enter() {
      stance(true);
      const s = Math.hypot(b.vx, b.vz), k = clamp(s + 2.4, s, 11.5 * here.speed) / Math.max(s, 0.01);
      if (k > 1) { b.vx *= k; b.vz *= k; }
      p.feel.slide();
    },
    step(_, input, dt) {
      aim(input);
      if (tryJump(input)) { p.setMode('air'); p.move(dt, opts); return; }
      let s = Math.hypot(b.vx, b.vz);
      // Downhill gives speed, uphill takes it. The rest is friction, less of it on ice.
      s = Math.sqrt(Math.max(0, s * s - 2 * here.gravity * 0.55 * b.stepped)) - (4.6 * (1 - 0.9 * p.slip)) * dt;
      s = Math.min(s, 16 * here.speed);
      const now = Math.atan2(b.vx, b.vz);
      let turn = wish.length > 0.1 ? Math.atan2(wish.x, wish.z) - now : 0;
      if (turn > Math.PI) turn -= 2 * Math.PI; else if (turn < -Math.PI) turn += 2 * Math.PI;
      const to = Math.abs(turn) < 2 ? now + clamp(turn, -1.5 * dt, 1.5 * dt) : now;
      s = Math.max(0, s);
      b.vx = Math.sin(to) * s; b.vz = Math.cos(to) * s;
      fall(dt);
      opts.edge = false; opts.bounce = true;
      p.move(dt, opts);
      if (b.grounded) timer.ground = p.clock;
      if (around.level > b.height * 0.62) p.setMode('swim');
      else if (p.clock - timer.ground > 0.12 || b.bounced) p.setMode('air');
      else if (!input.held('crouch') || Math.hypot(b.vx, b.vz) < BODY.sneak * 1.2 * here.speed) p.setMode('walk');
    },
    exit() { timer.slide = p.clock; },
  };

  // ── gliding ───────────────────────────────────────────────────────────
  function wantsGlide(input) {
    if (!p.can('glide') || !input.held('jump') || here.gravity < 1 || around.level > 0) return false;
    if (input.pressed('jump') && b.vy < 2 && p.clock - timer.ground > COYOTE) return p.space.drop(b, 1.8) >= 1.8;
    return b.vy < -4.2 && p.space.drop(b, 2.6) >= 2.6;          // holding on after a normal jump never opens the glider
  }

  const glide = {
    enter() { stance(false); p.feel.glide(true); },
    step(_, input, dt) {
      aim(input);
      if (!input.held('jump') || input.held('crouch')) { p.setMode('air'); foot.step(p, input, dt); return; }
      // Height becomes speed when looking down, speed becomes height again when looking up.
      let s = Math.hypot(b.vx, b.vz);
      const dive = clamp(-p.pitch - 0.08, 0, 1.15), flare = clamp(p.pitch, 0, 0.9), light = here.gravity / 24;
      const goal = clamp(9.5 + dive * 24 - flare * 4, 6, 30) * Math.max(0.6, here.speed);
      let sink = -(2.1 + dive * 15) * Math.sqrt(light);
      if (flare > 0.05 && s > 10) { sink += (s - 9) * flare * 1.5; s -= (s - 9) * flare * 1.1 * dt; }
      s += (goal - s) * ease(s < goal ? 0.55 + dive * 1.3 : 0.32, dt);
      const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), k = ease(2.9, dt), side = input.move.x * 4;
      let hx = b.vx + (fx * s - fz * side - b.vx) * k, hz = b.vz + (fz * s + fx * side - b.vz) * k;
      const len = Math.hypot(hx, hz);
      if (len > 0.01) { hx *= s / len; hz *= s / len; }
      b.vx = hx; b.vz = hz;
      b.vy += (sink - b.vy) * ease(3.4, dt);
      p.move(dt, NO_STEP);
      if (b.grounded) p.setMode('walk');
      else if (around.level > 0.3) p.setMode('air');
    },
    exit() { p.feel.glide(false); },
  };

  // ── swimming ──────────────────────────────────────────────────────────
  const swim = {
    enter() { stance(false); p.feel.splash(-b.vy); b.vy *= 0.4; },
    step(_, input, dt) {
      aim(input);
      stance(false);
      const deep = around.level - FLOAT, up = input.held('jump'), down = input.held('crouch'), atTop = deep < 0.25;
      p.sprinting = input.held('sprint') && wish.length > 0.2;
      const speed = BODY.swim * (p.sprinting ? 1.5 : 1) * here.speed;
      // Under water one swims where one looks; at the surface a glance at the waves does not make one dive.
      const tilt = clamp(wish.ahead * (atTop ? Math.min(0, p.pitch + 0.45) * 1.4 : p.pitch), -1.4, 1.4), level = Math.cos(tilt);
      let ty = Math.sin(tilt) * speed + ((up ? 1 : 0) - (down ? 1 : 0)) * speed * 0.8;
      if (Math.abs(ty) < 0.2) ty = atTop ? (deep + Math.sin(p.clock * 1.9) * 0.045) * 4.5 : 0.45;      // bobbing, or slowly drifting up
      else if (ty > 0 && atTop) ty = Math.min(ty, Math.max(0, deep * 6));
      drift(wish.x * speed * level, ty, wish.z * speed * level, ease(4.2, dt));
      const out = atTop && ((up && input.pressed('jump')) || (b.wall && wish.x * b.wallX + wish.z * b.wallZ < -0.3));
      if (out && !down) { b.vy = Math.sqrt(2 * here.gravity * (b.wall ? 1.5 : 0.7)); timer.swim = p.clock; p.setMode('air'); p.feel.splash(4); }
      opts.edge = false; opts.bounce = false;
      p.move(dt, b.grounded ? opts : NO_STEP);
      if (p.mode === 'swim' && around.level < b.height * 0.5) p.setMode(b.grounded ? 'walk' : 'air');
    },
  };

  // ── climbing ──────────────────────────────────────────────────────────
  const climb = {
    enter() { stance(false); },
    step(_, input, dt) {
      aim(input);
      const { climbX: cx, climbZ: cz } = around;
      if (!around.climb) {                                       // over the top, or past the side
        if (b.vy > 0.5) { b.vy = 3.4; b.vx = p.climbX * 2.6; b.vz = p.climbZ * 2.6; }
        p.setMode('air');
        foot.step(p, input, dt);
        return;
      }
      p.climbX = cx; p.climbZ = cz;
      const away = wish.length > 0.2 && (wish.x * cx + wish.z * cz) / wish.length < -0.5, looksAway = -Math.sin(p.yaw) * cx - Math.cos(p.yaw) * cz < -0.3;
      if (input.pressed('jump')) { timer.climb = p.clock; b.vx = -cx * 4.6; b.vz = -cz * 4.6; b.vy = 5.6; p.rising = true; p.feel.jump(); p.setMode('air'); p.move(dt, NO_STEP); return; }
      if (away && looksAway) { timer.climb = p.clock; p.setMode('air'); return; }
      const speed = BODY.climb * (input.held('sprint') ? 1.45 : 1) * here.speed, along = (wish.x * -cz + wish.z * cx) * speed * 0.7;
      let vy = wish.ahead * (p.pitch < -0.75 ? -1 : 1) * speed;
      if (input.held('crouch')) vy = -7;                          // sliding down the poles
      drift(cx * 1.2 - cz * along, vy, cz * 1.2 + cx * along, ease(16, dt));
      p.move(dt, NO_STEP);
      if (b.grounded && vy <= 0) { timer.climb = p.clock; p.setMode('walk'); }
    },
  };

  // ── flying ────────────────────────────────────────────────────────────
  const fly = {
    enter() { stance(false); b.leaveGround(); b.vy = Math.max(b.vy, 0); p.feel.whoosh(); },
    step(_, input, dt) {
      aim(input);
      if (!p.can('fly')) { p.setMode('air'); return; }
      const fast = input.held('sprint'), speed = (fast ? BODY.flyFast : BODY.fly) * Math.max(1, here.speed);
      p.sprinting = fast && wish.length > 0.2;
      // Level flight for building; at full speed one flies where one looks.
      const tilt = p.sprinting ? wish.ahead * p.pitch : 0, flat = Math.cos(tilt);
      const rise = (input.held('jump') ? 1 : 0) - (input.held('crouch') ? 1 : 0), moving = wish.length > 0.05 || rise !== 0;
      drift(wish.x * speed * flat, Math.sin(tilt) * speed * wish.length + rise * speed * 0.72, wish.z * speed * flat, ease(moving ? 5 : 6.5, dt));
      p.move(dt, NO_STEP);
      if (b.grounded && rise < 0) p.setMode('walk');
    },
  };

  // ── weightless ────────────────────────────────────────────────────────
  const zero = {
    enter() { stance(false); b.leaveGround(); b.vy = Math.max(b.vy, 1.1); },
    step(_, input, dt) {
      aim(input);
      const rise = (input.held('jump') ? 1 : 0) - (input.held('crouch') ? 1 : 0), power = (input.held('sprint') ? 13 : 8.5) * dt, tilt = wish.ahead * p.pitch * 0.8;
      if (input.pressed('jump') && (b.grounded || b.wall)) { b.vy += 3.2; b.vx += b.wallX * 3; b.vz += b.wallZ * 3; p.feel.jump(); }
      b.vx += wish.x * Math.cos(tilt) * power; b.vz += wish.z * Math.cos(tilt) * power; b.vy += (rise + Math.sin(tilt) * wish.length) * power;
      const k = ease(0.42, dt), { vx, vy, vz } = b, s = Math.hypot(vx, vy, vz), over = s > 9 ? 9 / s : 1;
      b.vx = (vx - vx * k) * over; b.vy = (vy - vy * k) * over; b.vz = (vz - vz * k) * over;
      const ix = b.vx, iy = b.vy, iz = b.vz;
      p.move(dt, NO_STEP);
      // Bumping into something turns one around gently.
      if (b.wall && ix * b.wallX + iz * b.wallZ < -0.4) { const n = (ix * b.wallX + iz * b.wallZ) * 0.55; b.vx -= b.wallX * n; b.vz -= b.wallZ * n; }
      if ((b.grounded && iy < -0.4) || (b.ceiling && iy > 0.4)) { b.leaveGround(); b.vy = -iy * 0.5; }
    },
  };

  // ── sitting and lying ─────────────────────────────────────────────────
  // setMode('seat', { at: [x, y, z] or a function returning it, yaw }). Moving, jumping or crouching gets up again.
  const seat = {
    enter(_, data) {
      timer.seat = p.clock;
      p.seat = data?.at ? { at: data.at, x: b.x, y: b.y, z: b.z } : null;
      if (!p.seat) throw new Error('The mode "seat" needs { at: [x, y, z] }.');
      if (Number.isFinite(data.yaw)) p.yaw = data.yaw;
      b.leaveGround();
    },
    step(_, input) {
      const at = typeof p.seat.at === 'function' ? p.seat.at() : p.seat.at;
      aim(input);
      if (!at || (p.clock - timer.seat > 0.35 && (input.pressed('jump') || input.pressed('crouch') || wish.length > 0.6))) { p.setMode('air'); return; }
      b.x = at[0]; b.y = at[1]; b.z = at[2]; b.vx = b.vy = b.vz = 0;
    },
    exit() {
      const from = p.seat;
      p.seat = null;
      if (!from) return;
      b.height = BODY.height;
      const beside = Math.hypot(from.x - b.x, from.z - b.z) < 4 && Math.abs(from.y - b.y) < 3 && p.space.fits(from.x, from.y + 0.01, from.z);
      if (beside) { b.x = from.x; b.y = from.y; b.z = from.z; } else b.y += 0.4;
    },
  };
  const lying = {
    enter() { b.height = 0.7; },
    step(_, input, dt) {
      if (b.grounded) { const k = ease(5, dt); b.vx -= b.vx * k; b.vz -= b.vz * k; }
      fall(dt);
      opts.edge = false; opts.bounce = true;
      p.move(dt, opts);
    },
    exit() { stance(true); },
  };

  const modes = { walk: foot, air: foot, slide, glide, swim, climb, fly, zero, seat, down: lying };
  return {
    modes,
    /** Before every step: two quick taps on Space start and stop flying. */
    taps(input) {
      if (!input.pressed('jump')) return;
      const twice = p.clock - timer.tap < TAP;
      timer.tap = twice ? -9 : p.clock;
      if (twice) p.toggleFly();
    },
    /** After a teleport nothing old may count: no jump from before, no ground from before. */
    reset() { for (const key of Object.keys(timer)) timer[key] = -9; b.height = BODY.height; p.crouching = p.sprinting = p.rising = tossed = false; },
  };
}
