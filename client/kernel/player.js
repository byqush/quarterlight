// Your own body. It moves in fixed steps of 1/60 s; what is drawn is blended between the last two steps, so it is smooth on any screen.
// x, y, z read outside of a step give the drawn position (steps smoothed, glued to the platform one stands on). Inside a step, and in
// the reports to the server, they are the exact position of the feet.
import { BODY, DEFAULT_RULES, FLAGS, MODES, ORDER, PHYS_HZ, PSTATE_HZ, roleAtLeast } from '../../shared/constants.js';
import { SHAPE, cellBoxes, cellFlip, cellRot, cellShape } from '../../shared/cells.js';
import { encodePState } from '../../shared/protocol.js';
import { Body } from '../../shared/physics.js';
import { createModes } from './player-modes.js';
import { createFeel } from './player-feel.js';

const DT = 1 / PHYS_HZ, REPORT = 1 / PSTATE_HZ;
const AWAY_MS = 180000;
const LOCKED_S = 1.5;            // seconds somebody tries in vain to walk out of something solid before they are taken back to the start
const LOST_MS = 3000;            // when no answer to a respawn comes, we help ourselves
const EYES = { slide: 0.95, seat: 1.15, down: 0.35, glide: 1.5, grind: 1.5, swim: BODY.eye };
const STAIR = 0.62;              // steps up to this height are taken by the feet, higher ones only by the whole body
const PITCH = Math.PI / 2 - 0.01;
const FALLING = ['walk', 'air', 'slide'], DOWN = [0, -1, 0], LAND = 4, DROP = 30;        // who is held within LAND metres of the ground lands on it, at most DROP m/s fast

export function createPlayer(app) {
  const { input, physics, net, bus } = app;
  const body = new Body(), before = { x: 0, y: 0, z: 0 }, space = physics._space;
  const around = { level: 0, liquid: 0, climb: 0, climbX: 0, climbZ: 0, hurt: 0, x: 0, y: 0, z: 0 }, zone = { gravity: null, mode: null, drag: 0, x: 0, y: 0, z: 0 };
  const here = { gravity: 24, speed: 1, jump: 1 }, tuning = new Map(), denials = new Map(), holds = new Set(), handlers = new Map();
  const drawn = { x: 0, y: 0, z: 0 }, local = { x: 0, y: 0, z: 0, ox: 0, oy: 0, oz: 0, ride: null, yaw: 0 };
  let world = null, role = 'visitor', inside = false, stepping = false, time = 0, driver = null, zoned = false;
  let lift = 0, sink = 0, ramp = false, wasLift = 0, eye = BODY.eye, wasMode = 'walk';
  let seq = 0, warp = 0, since = 0, active = performance.now(), lostAt = 0, why = '', moved = false, locked = 0;

  const p = {
    yaw: 0, pitch: 0, mode: 'walk', flags: 0, alive: true, avatar: null,
    // what movement modes work with
    body, space, around, here, wish: { x: 0, z: 0, length: 0, ahead: 0 },
    clock: 0, slip: 0, crouching: false, sprinting: false, rising: false, climbX: 0, climbZ: 0, seat: null, feel: null,
    /** How far a movement mode leans to the side, radians, positive to the left. The camera follows it softly. Zero again with every new mode. */
    lean: 0,

    get grounded() { return body.grounded; },
    /** Building with the tools in hand: the body then does nothing one did not ask for. */
    get building() { return app.store.get('mode') === 'build' && p.can('build'); },
    /** For movement modes that hold on to something solid, like a rail: wall jumps are counted afresh, as after standing on the ground. */
    touch() { core.touch(); },
    eye() { const s = stepping ? body : drawn; return [s.x, s.y + eye, s.z]; },
    look() {
      const to = p._aim;
      if (to) {
        const s = stepping ? body : drawn, x = to.x - s.x, y = to.y - s.y - eye, z = to.z - s.z, d = Math.hypot(x, y, z);
        if (d > 0.4) return [x / d, y / d, z / d];
      }
      const c = Math.cos(p.pitch);
      return [-Math.sin(p.yaw) * c, Math.sin(p.pitch), -Math.cos(p.yaw) * c];
    },

    teleport(x, y, z, yaw) { settle(x, y, z); if (Number.isFinite(yaw)) p.yaw = yaw; },
    impulse(x, y, z) {
      if (!inside || driver || p.mode === 'seat') return;
      if (y > 0) { body.leaveGround(); p.rising = false; if (p.mode === 'walk') p.mode = 'air'; }
      body.vx += x; body.vy += y; body.vz += z;
    },

    /** Moves the body by its velocity and collides. For movement modes. opts as in Space.move. */
    move(dt, opts) {
      moveOpts.step = opts?.step ?? BODY.step; moveOpts.snap = opts?.snap ?? BODY.step;
      moveOpts.edge = !!opts?.edge; moveOpts.bounce = opts?.bounce !== false; moveOpts.t = time;
      space.move(body, dt, moveOpts);
      moved = true;
    },

    mode_(id, handler) {
      if (!MODES.includes(id)) throw new Error(`"${id}" is not in MODES of shared/constants.js, so others could not see it.`);
      if (typeof handler?.step !== 'function') throw new Error(`The movement mode "${id}" needs a step function.`);
      handlers.set(id, { h: handler, owner: app.owner });
    },
    setMode(id, data) {
      const next = handlers.get(id);
      if (!next) throw new Error(`There is no movement mode "${id}".`);
      const old = p.mode, was = handlers.get(old);
      if (id === old && data === undefined) return;
      const same = was?.h === next.h && data === undefined;       // walking and falling are two names for one mode
      if (!same) guard(was, 'exit', () => was?.h.exit?.(p));
      if (!same) p.lean = 0;
      p.mode = id;
      if (!same && !guard(next, 'enter', () => next.h.enter?.(p, data))) p.mode = 'air';
    },
    toggleFly() {
      if (p.mode === 'fly') p.setMode('air');
      else if (p.can('fly') && !driver && !p.seat && p.mode !== 'down') p.setMode('fly');
    },
    hold(id, on) { if (on) holds.add(id); else holds.delete(id); },

    control(owner, c) {
      if (typeof c?.step !== 'function') throw new Error('player.control needs a step function.');
      dismiss();
      if (handlers.has(p.mode)) p.setMode('air');
      p.feel.reset();
      const mine = driver = { owner, c, id: app.owner };
      p.mode = 'seat';
      body.leaveGround();
      return () => { if (driver === mine) dismiss(); };
    },

    can(what) {
      if (!world) return false;
      const { rules } = world, me = app.store.get('me'), mine = app.store.get('role') ?? role;
      if (what === 'glide' || what === 'hook') {                  // the coin line belongs to the same rule: a world without wings has no ropes either
        for (const list of denials.values()) if (list.includes(what)) return false;
        return !!rules.glide;
      }
      if (mine === 'banned') return false;
      const staff = roleAtLeast(me?.role ?? 'guest', world.system ? 'admin' : 'mod');
      const build = rules.build !== 'none' && (staff || rules.build === 'everyone' || mine === 'owner' || (mine === 'editor' && rules.build === 'editors'));
      if (what === 'build') return build;
      if (what === 'fly') return !!rules.fly || build || staff;
      return false;
    },
    /** Takes away 'glide' or 'hook' while a reason exists: deny('race', ['hook']), deny('race', null). */
    deny(id, list) { if (list?.length) denials.set(id, list); else denials.delete(id); },
    tune(id, mult) { if (mult) tuning.set(id, mult); else tuning.delete(id); },

    /** Back to the spawn. The server moves us; if the line is down we go there on our own. */
    respawn(reason = 'asked') {
      if (!p.alive || !inside) return;
      p.alive = false;
      lostAt = performance.now();
      why = reason;
      Promise.resolve(app.ui?.fade(1, 160)).catch(() => {});
      net.request('respawn', {}).catch(() => { lostAt = 1; });
    },

    /** World point the crosshair rests on in third person, set by the camera. */
    _aim: null,
    /** Counts teleports, so that the camera knows when to cut instead of glide. */
    _cuts: 0,
    get _eyeHeight() { return eye; },
    _enter(you, w, r) {
      world = w; role = r; inside = true; p.alive = true;
      if (Number.isFinite(you.warp)) warp = you.warp;
      settle(you.x, you.y, you.z);
      p.yaw = you.yaw ?? 0; p.pitch = 0;
      time = net.now();
    },
    _warp(d) {
      warp = d.warp ?? warp;
      dismiss();
      settle(d.x, d.y, d.z);
      if (Number.isFinite(d.yaw) && d.reason !== 'refused') p.yaw = d.yaw;       // a correction of the place must not turn the head
      if (!p.alive || d.reason === 'respawn' || d.reason === 'void') rise(p.alive ? d.reason : why);
      since = REPORT;                                             // answer at once, so that the server hears us again
    },
    _leave() {
      dismiss();
      if (inside) settle(body.x, body.y, body.z);
      inside = false; world = null; zoned = false;
      p.alive = true;
      p.feel.reset();
    },
  };
  const moveOpts = { t: 0, step: BODY.step, snap: BODY.step, edge: false, bounce: true };

  // Positions and velocities are the body's; outside of a step reading gives what is drawn.
  for (const k of ['x', 'y', 'z']) {
    Object.defineProperty(p, k, {
      enumerable: true, get: () => (stepping || !inside ? body[k] : drawn[k]),
      set(v) { body[k] = v; if (!stepping) { before[k] = drawn[k] = v; lift = wasLift = 0; local.ride = null; } },
    });
    Object.defineProperty(p, `v${k}`, { enumerable: true, get: () => body[`v${k}`], set(v) { body[`v${k}`] = v; } });
  }

  p.feel = createFeel(app, p);
  const core = createModes(p);
  for (const [id, h] of Object.entries(core.modes)) handlers.set(id, { h, owner: 'kernel' });

  function guard(rec, step, fn) {
    try { fn(); return true; } catch (err) { app._report(rec?.owner ?? 'kernel', err, `movement mode ${step}`); return false; }
  }
  function dismiss() {
    if (!driver) return;
    const { c, id } = driver;
    driver = null;
    p.mode = 'air';
    guard({ owner: id }, 'exit', () => c.exit?.());
  }
  function rise(reason) {
    p.alive = true;
    p.feel.reset();
    app.audio?.play('fight:respawn', { volume: 0.5 });
    Promise.resolve(app.ui?.fade(0, 380)).catch(() => {});
    bus.emit('respawn', { reason });
  }

  /** Puts the body somewhere without any trace of where it was. */
  function settle(x, y, z) {
    if (handlers.get(p.mode)?.h !== core.modes.walk) p.setMode('air'); else p.mode = 'air';
    body.place(x, y, z);
    core.reset();
    zoned = false;
    lift = wasLift = sink = 0; ramp = false; local.ride = null;
    before.x = drawn.x = x; before.y = drawn.y = y; before.z = drawn.z = z;
    p._aim = null;
    p._cuts++;
  }

  // ── what holds at this place ──────────────────────────────────────────
  function survey() {
    space.voxels = app.voxels.world;
    const { rules } = world, info = space.voxels?.info;
    let speed = rules.speed ?? 1, jump = rules.jump ?? 1, gravity = 1;
    for (const m of tuning.values()) { speed *= m.speed ?? 1; jump *= m.jump ?? 1; gravity *= m.gravity ?? 1; }
    physics.colliders.zoneAt(body.x, body.y + body.height / 2, body.z, zone);
    here.speed = speed; here.jump = jump;
    here.gravity = (zone.gravity ?? rules.gravity ?? DEFAULT_RULES.gravity) * gravity;
    space.sense(body, around);
    p.slip = body.grounded && info ? info.slip[body.cell & 1023] : 0;
  }

  /** Wind, currents and zones that change how one moves. */
  function sway(dt) {
    const px = zone.x + around.x, py = zone.y + around.y, pz = zone.z + around.z;
    if (py > here.gravity * 0.2 && body.grounded) body.leaveGround();
    body.vx += px * dt; body.vy += py * dt; body.vz += pz * dt;
    if (zone.drag > 0) { const k = Math.exp(-zone.drag * dt); body.vx *= k; body.vy *= k; body.vz *= k; }
    if (zone.mode && zone.mode !== p.mode && handlers.has(zone.mode) && !p.seat && p.mode !== 'fly' && p.mode !== 'down') { p.setMode(zone.mode); zoned = zone.mode; }
    else if (!zone.mode && zoned) { if (p.mode === zoned) p.setMode('air'); zoned = false; }
  }

  // ── the fixed step ────────────────────────────────────────────────────
  function step(dt) {
    if (!inside) return;
    // Our own steady clock follows the server's, so platforms never stutter when the estimate of the line changes.
    const late = net.now() - time - 1000 / PHYS_HZ;
    time += 1000 / PHYS_HZ + (Math.abs(late) > 200 ? late : late * 0.03);
    p.clock += dt;
    before.x = body.x; before.y = body.y; before.z = body.z; wasLift = lift + sink;
    stepping = true;
    moved = false;
    try {
      if (holds.size || !p.alive) freeze(dt);
      else if (driver) { if (!guard({ owner: driver.id }, 'control', () => driver.c.step(dt, input))) dismiss(); }
      else {
        survey();
        sway(dt);
        core.taps(input);
        const rec = handlers.get(p.mode) ?? handlers.get('air');
        if (!guard(rec, p.mode, () => rec.h.step(p, input, dt)) && rec.owner !== 'kernel') p.setMode('air');
        if (moved && body.stuck) tryOut(dt); else locked = 0;
        if (moved) smooth(dt); else { lift *= Math.exp(-16 * dt); sink = 0; ramp = false; }
        p.feel.step(dt);
      }
      if (p.alive && !holds.size && body.y < (world.rules.voidY ?? DEFAULT_RULES.voidY)) p.respawn('void');
    } finally { stepping = false; input._stepped(); }
    remember();
  }

  /** Nothing free around a body that is inside something solid: whoever wants to walk and cannot move at all is taken back to the start. */
  function tryOut(dt) {
    if (!(input.move.x || input.move.z) || Math.hypot(body.x - before.x, body.z - before.z) > 0.01) { locked = 0; return; }
    if ((locked += dt) < LOCKED_S) return;
    locked = 0;
    app.ui?.toast('You were walled in with no way out, so you are back at the start.', { kind: 'info' });
    p.respawn('walled');
  }

  /** Held in the middle of a jump, or right after the server has put us somewhere: down to the ground that is close, instead of hanging there in the pose of falling. */
  function land(dt) {
    if (body.grounded || !p.alive || driver || p.seat || !FALLING.includes(p.mode) || holds.has('travel') || holds.has('line') || !physics.ray([body.x, body.y + 0.1, body.z], DOWN, LAND, { solid: true })) return false;
    body.vx = body.vz = 0;
    body.vy = Math.max(-DROP, body.vy - here.gravity * dt);
    p.move(dt);
    if (body.grounded) p.setMode('walk');
    return true;
  }
  function freeze(dt) {
    if (land(dt)) return;
    body.vx = body.vy = body.vz = 0;
    if (body.ride?.pose && p.alive) p.move(dt);                  // still carried along while waiting
    if (!p.alive && performance.now() - lostAt > LOST_MS && world) {
      const [x, y, z, yaw] = world.spawn;
      dismiss();
      settle(x, y, z);
      p.yaw = yaw ?? 0;
      rise(why);
    }
  }

  /** Height of the ground right under the middle of the feet, or null when it is more than a small step below. Slopes count as the plane they are drawn as. */
  function footing() {
    const cx = Math.floor(body.x), cz = Math.floor(body.z), fx = body.x - cx, fz = body.z - cz;
    for (let cy = Math.floor(body.y + 0.02), end = Math.floor(body.y - STAIR); cy >= end; cy--) {
      const cell = space.voxels.get(cx, cy, cz);
      if (cell === 0 || !space.voxels.info.solid[cell & 1023]) continue;
      let top = -1;
      ramp = cellShape(cell) === SHAPE.SLOPE && !cellFlip(cell);
      if (ramp) { const rot = cellRot(cell); top = rot === 0 ? fz : rot === 1 ? fx : rot === 2 ? 1 - fz : 1 - fx; }
      else for (const q of cellBoxes(cell)) if (fx >= q[0] && fx <= q[3] && fz >= q[2] && fz <= q[5] && cy + q[4] <= body.y + 0.02) top = Math.max(top, q[4]);
      if (top >= 0 && cy + top <= body.y + 0.02) return body.y - cy - top < STAIR ? cy + top : null;
    }
    return null;
  }

  /**
   * The body is a box: at a step its edge is lifted long before its middle is there. Feet are drawn on the ground under the middle, and
   * what is left of a step is followed softly by the eye. On slopes nothing is left to soften.
   */
  function smooth(dt) {
    const wasSink = sink, wasRamp = ramp;
    sink = 0; ramp = false;
    if (body.grounded && !body.ride && space.voxels) {
      const h = footing();
      if (h === null) ramp = false; else sink = h - body.y;
    }
    if (!(ramp && wasRamp)) lift -= body.stepped + sink - wasSink;
    lift = Math.max(-1.05, Math.min(1.05, lift));
    const back = Math.abs(lift) * (1 - Math.exp(-(body.grounded ? 15 : 9) * dt)), most = (5 + Math.hypot(body.vx, body.vz) * 0.6) * dt;
    lift -= Math.sign(lift) * Math.min(back, most);              // a whole block is taken at an even pace, not with a jerk
  }

  /** Keeps where the body is on its platform, so that both can be drawn at the same moment. */
  function remember() {
    const ride = body.ride?.pose ? body.ride : null;
    if (!ride) { local.ride = null; return; }
    physics.colliders.seek(time);                                // a ray in between may have looked at another moment
    const q = ride.boxes[0], dx = body.x - q.x, dz = body.z - q.z, x = dx * q.cos - dz * q.sin, z = dx * q.sin + dz * q.cos, y = body.y - q.y + lift + sink;
    const same = local.ride === ride;
    local.ox = same ? local.x : x; local.oy = same ? local.y : y; local.oz = same ? local.z : z;
    local.x = x; local.y = y; local.z = z;
    if (!same) { local.ride = ride; local.yaw = q.yaw; }
  }

  // ── every frame ───────────────────────────────────────────────────────
  function turn() {
    const { look, move } = input;
    if (look.x || look.y || move.x || move.z) active = performance.now();
    if (!inside || !p.alive || holds.has('travel')) return;
    p.yaw -= look.x;
    p.pitch = Math.max(-PITCH, Math.min(PITCH, p.pitch - look.y));
    if (Math.abs(p.yaw) > Math.PI) p.yaw -= Math.sign(p.yaw) * 2 * Math.PI;
  }

  function draw(dt) {
    if (!inside) return;
    const a = app.engine.alpha ?? 1, ride = local.ride;
    if (ride) {
      const q = ride.pose(net.now()), yaw = q.yaw ?? 0, c = Math.cos(yaw), s = Math.sin(yaw);
      const x = local.ox + (local.x - local.ox) * a, y = local.oy + (local.y - local.oy) * a, z = local.oz + (local.z - local.oz) * a;
      drawn.x = q.x + x * c + z * s; drawn.y = q.y + y; drawn.z = q.z - x * s + z * c;
      p.yaw += yaw - local.yaw;
      local.yaw = yaw;
    } else {
      drawn.x = before.x + (body.x - before.x) * a; drawn.z = before.z + (body.z - before.z) * a;
      drawn.y = before.y + wasLift + (body.y + lift + sink - before.y - wasLift) * a;
    }
    const goal = EYES[p.mode] ?? (p.crouching ? BODY.eyeCrouch : BODY.eye);
    eye += (goal - eye) * (1 - Math.exp(-13 * dt));
    if (p.mode !== wasMode) {
      const old = wasMode;
      wasMode = p.mode;
      bus.emit('player:mode', { mode: p.mode, old });
    }
    signal();
    since += dt;
    if (since >= REPORT) { since = since > REPORT * 2 ? 0 : since - REPORT; report(); }
  }

  /** Other parts may add bits of their own (TALKING); these here are ours. */
  function signal() {
    const speed = Math.hypot(body.vx, body.vz);
    p.flags = (p.flags & FLAGS.TALKING) | (body.grounded ? FLAGS.GROUND : 0) | (p.crouching ? FLAGS.CROUCH : 0) | (p.sprinting && speed > 5 ? FLAGS.SPRINT : 0) | (speed > 0.4 ? FLAGS.MOVING : 0)
      | (app.store.get('mode') === 'build' ? FLAGS.BUILDING : 0) | (input._typing() ? FLAGS.TYPING : 0) | (document.hidden || performance.now() - active > AWAY_MS ? FLAGS.AWAY : 0);
  }

  const frame = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0, mode: 'walk', flags: 0 };
  function report() {
    if (!net.online || holds.has('travel') || !p.alive) return;
    frame.x = body.x; frame.y = body.y; frame.z = body.z; frame.yaw = p.yaw; frame.pitch = p.pitch;
    frame.vx = body.vx; frame.vy = body.vy; frame.vz = body.vz; frame.mode = p.mode; frame.flags = p.flags;
    net.sendBinary(encodePState(++seq, warp, frame));
  }
  document.addEventListener('visibilitychange', () => { if (inside) { signal(); report(); } });
  for (const type of ['keydown', 'pointerdown']) window.addEventListener(type, () => { active = performance.now(); }, { capture: true, passive: true });

  input.action('fly', { label: 'Fly', group: 'Moving', keys: ['KeyF'], pad: 'Up', when: () => p.can('fly') && !driver }, { down: () => p.toggleFly() });
  app.engine.onUpdate(turn, ORDER.INPUT + 1);
  app.engine.onFixed(step, ORDER.PLAYER);
  app.engine.onUpdate(draw, ORDER.PLAYER);
  return p;
}
