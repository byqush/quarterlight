// How the awning flies. No three.js and no page in here: the tests run it in Node. Owner: W03.1.
//
// The wing moves through the air, and the air may move too. So the velocity of the body is split into the flight (through the air) and the wind.
// The flight only ever changes its direction and pays drag; gravity works along the path. That is why height + v²/2g falls all the time
// without anybody having to check it: looking down buys speed with height, looking up buys height with speed, and every trade costs a little.
import { MSG, RINGS } from '../../shared/ids.js';
import { ORDER } from '../../../../shared/constants.js';
import { CLIMB, DRAG, hoopOf, wingOf } from '../../shared/defs/air.js';

const NO_STEP = { step: 0, snap: 0, edge: false, bounce: true };
const WIND = 0.34;               // a push of 34 m/s² is a wind of 11.6 m/s
const STEEP = 1.1;               // steepest path, radians
const TURN = 2.5;                // fastest turn, radians per second
const LEAN = 0.72;               // deepest bank
const CARVE = 0.62;              // radians that a key for left or right points aside of the look
const RUSH = 1.4;                // seconds after a ring in which the air hardly brakes
const REST = 3;                  // seconds after a column of wind until the next one may hold the wing
const NEAR = 1.25, WIDE = 1.4;   // the server takes whoever is this close to something for a walker after a second, see room-move.js

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const ease = (k, dt) => 1 - Math.exp(-k * dt);
const ramp = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrap = a => (a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a);

export function glideMode(app, motion) {
  const { player: p, physics } = app, { colliders } = physics;
  const wind = { x: 0, y: 0, z: 0 }, zone = { gravity: null, mode: null, drag: 0, x: 0, y: 0, z: 0 }, wing = {}, column = { x: 0, z: 0, r: 0 };
  let age = 0, low = 0, ground = 0, held = 0, free = 9, beside = 0, look = 0, spin = 0, dim = 9, lastY = 0;

  /** Where the feet last had a hold: from there the server counts how high somebody has risen. */
  app.engine.onFixed(dt => {
    const { body: b } = p;
    dim += dt;
    if (b.grounded || p.mode === 'swim' || p.mode === 'climb' || Math.abs(b.y - lastY) > 4) ground = b.y;     // the last one: sent somewhere else
    lastY = b.y;
  }, ORDER.PLAYER + 1);

  /** The kernel has already pushed the body like a stone. A wing takes wind as wind: undo that, and let the air around it speed up. */
  function blow(dt) {
    const { body: b, around } = p;
    colliders.zoneAt(b.x, b.y + b.height / 2, b.z, zone);
    const x = zone.x + around.x, y = zone.y + around.y, z = zone.z + around.z, k = zone.drag > 0 ? Math.exp(zone.drag * dt) : 1;
    b.vx = b.vx * k - x * dt; b.vy = b.vy * k - y * dt; b.vz = b.vz * k - z * dt;
    const to = ease(2.6, dt);
    const fx = b.vx - wind.x, fy = b.vy - wind.y, fz = b.vz - wind.z;
    wind.x += (x * WIND - wind.x) * to; wind.y += (y * WIND - wind.y) * to; wind.z += (z * WIND - wind.z) * to;
    b.vx = fx; b.vy = fy; b.vz = fz;                             // from here to the end of the step: the flight without the wind
    return y > 1 ? y : 0;
  }

  /** The middle of the column of wind around the body. Asked once when the wind takes hold. */
  function findColumn() {
    const { body: b } = p;
    column.x = b.x; column.z = b.z; column.r = 1.5;
    for (const q of colliders.zones.values()) {
      if (!q.push || q.push[1] <= 0 || Math.abs(b.x - q.x) > q.hx || Math.abs(b.y + 0.9 - q.y) > q.hy || Math.abs(b.z - q.z) > q.hz) continue;
      column.x = q.x; column.z = q.z; column.r = clamp(Math.min(q.hx, q.hz) * 0.5, 0.6, 3);
    }
  }

  /** Who does nothing is carried up in a slow spiral. */
  function circle(dt) {
    const { body: b } = p, x = b.x - column.x, z = b.z - column.z, d = Math.hypot(x, z) || 1, k = ease(3.2, dt), v = 3.6;
    const inward = clamp((column.r - d) * 2, -4, 3), tx = (x * inward + z * v) / d, tz = (z * inward - x * v) / d;
    b.vx += (tx - b.vx) * k; b.vz += (tz - b.vz) * k; b.vy += (-1.2 - b.vy) * k;
    p.lean += (0.34 - p.lean) * ease(3, dt);
  }

  /** Flies one step through still air. */
  function fly(input, dt, g) {
    const { body: b } = p, { cruise, top } = wing;
    let s = Math.hypot(b.vx, b.vy, b.vz);
    const flat = Math.hypot(b.vx, b.vz), brake = clamp(input.move.z, 0, 1), side = clamp(input.move.x, -1, 1);
    let path = Math.atan2(b.vy, flat), way = flat > 0.4 ? Math.atan2(-b.vx, -b.vz) : p.yaw;

    // how steep: where one looks, as far as the speed carries it. A slow wing sinks until it is fast enough again
    const goal = clamp((p.pitch < 0 ? Math.min(0, p.pitch + 0.06) : p.pitch * 1.1) + brake * 0.3, -STEEP, STEEP), carry = ramp(cruise * 0.62, cruise * 1.25, s);
    let most = -0.35 + (STEEP + 0.35) * carry;
    most = Math.min(most, Math.max(-0.2, (CLIMB - (b.y - low)) * 0.3));
    if (beside > 0.5) most = Math.min(most, -0.16);
    const to = Math.min(goal, most);
    const bend = 1.3 + 3 * ramp(0, 0.3, age);                    // the cloth fills, it does not hit a wall
    path += clamp((to - path) * ease(4.6, dt), -bend * dt, bend * dt);

    // which way: towards the look, leaning into it
    const off = wrap(wrap(p.yaw - side * CARVE - way)), swing = clamp(off * 3.4, -TURN, TURN);
    spin += (swing - spin) * ease(9, dt);
    way += Math.abs(spin * dt) > Math.abs(off) && spin * off > 0 ? off : spin * dt;
    p.lean += (clamp(Math.atan(spin * Math.max(s, cruise * 0.6) / g) * 0.95, -LEAN, LEAN) - p.lean) * ease(7, dt);

    // what it costs. Climbing costs at least as much as the highest climb allows, however light one is
    const x = s / cruise, curve = spin / TURN, over = Math.max(0, s - top) / cruise;
    let drag = DRAG.rest + DRAG.grow * x * x * (1 + 0.7 * curve * curve) + DRAG.over * over + brake * 0.4 * Math.min(1, x);
    if (dim < RUSH) drag *= 0.35;
    const pull = path > 0 ? Math.max(g, s * s / (2 * CLIMB)) : g;
    s -= (drag * g + pull * Math.sin(path)) * dt;
    if (s < 0.5) { s = 0.5; path = Math.min(path, -0.35); }     // out of speed, for example at a wall: there it only goes down
    if (beside > 0.5 && s > 7.4 * p.here.speed) s -= (s - 7.4 * p.here.speed) * 1.7 * dt;       // the cushion of air between the wing and a wall or the ground
    const c = Math.cos(path) * s;
    b.vx = -Math.sin(way) * c; b.vy = Math.sin(path) * s; b.vz = -Math.cos(way) * c;
  }

  /** Every third step: is there something close enough to touch? */
  function feelAround(dt) {
    if (++look % 3) return;
    const { body: b } = p;
    beside = p.space.fits(b.x, b.y - NEAR, b.z, WIDE, NEAR + 1.7) ? 0 : beside + dt * 3;
  }

  function fall(dt, g) { p.body.vy -= g * dt; p.move(dt, NO_STEP); }

  return {
    enter() {
      const { body: b } = p;
      b.height = Math.max(b.height, 1.8); p.crouching = false; p.sprinting = false;
      wind.x = wind.y = wind.z = 0;
      age = 0; spin = 0; held = 0; free = 9; beside = 0;
      low = Math.min(b.y, ground);
      p.feel.glide(true);
      motion.hint('glide', 'Look down and you race. Look up, and the speed becomes height again.', { once: true });
    },
    step(_, input, dt) {
      const { body: b } = p, g = Math.max(1, p.here.gravity);
      if (!input.held('jump') || input.held('crouch') || !p.can('glide')) { p.setMode('air'); fall(dt, g); return; }
      age += dt;
      const rules = app.store.get('world')?.rules?.speed ?? p.here.speed;
      wingOf(g, Math.min(p.here.speed, rules * 1.05), wing);      // things that make one faster count on foot, the server does not know them in the air
      const up = blow(dt), ahead = input.move.z < -0.3;
      if (up && !ahead && (held > 0 || free > REST)) { if (!held) findColumn(); held += dt; free = 0; } else { held = 0; free += dt; }
      if (up || dim < RUSH) low = b.y;                            // carried by something: from here on the climb counts anew
      low = Math.min(low, b.y);
      feelAround(dt);
      if (held > 0) circle(dt); else fly(input, dt, g);
      b.vx += wind.x; b.vy += wind.y; b.vz += wind.z;
      p.move(dt, NO_STEP);
      if (b.grounded) p.setMode('walk');
      else if (p.around.level > 0.3) p.setMode('air');
    },
    exit() { p.feel.glide(false); },
    /** A ring has thrown the body on: for a moment the speed stays. */
    boosted() { dim = 0; },
  };
}

// ── rings ─────────────────────────────────────────────────────────────────
const AGAIN = 1.7;               // seconds until the same ring throws again; the server waits a little less
const LOOK = 0.4;                // seconds between two looks at which rings stand here
const IDLE = new Set(['seat', 'down']);

/**
 * Watches the own body pass through rings. mode: what glideMode returned. thrown(prop, side) is told about every throw; side is 1 along the arrow, -1 against it.
 * The question goes to the server before the speed is there, both use one line, so the check of the server knows already.
 */
export function ringWatch(app, mode, thrown = () => {}) {
  const { player: p } = app, hoop = {}, last = new Map(), was = { x: 0, y: 0, z: 0, ok: false };
  let rings = [], wait = 0, clock = 0;

  /** 1 or -1 when the way from `was` to (x, y, z) goes through the opening, along the arrow or against it. */
  function passes(x, y, z) {
    const { dx, dy, dz } = hoop, a = (was.x - hoop.x) * dx + (was.y - hoop.y) * dy + (was.z - hoop.z) * dz, b = (x - hoop.x) * dx + (y - hoop.y) * dy + (z - hoop.z) * dz;
    if (a * b > 0 || a === b) return 0;
    const k = a / (a - b), ox = was.x + (x - was.x) * k - hoop.x, oy = was.y + (y - was.y) * k - hoop.y, oz = was.z + (z - was.z) * k - hoop.z;
    return Math.hypot(ox, oy, oz) > hoop.r ? 0 : b > a ? 1 : -1;
  }

  function throwOn(ring, side) {
    const { body: b } = p, up = b.grounded ? 4 : 0;
    app.net.send(MSG.ring, { id: ring.id });
    if (b.grounded) p.impulse(0, up, 0);                          // on foot the ground would eat the speed at once
    b.vx += hoop.dx * side * RINGS.extra; b.vy += hoop.dy * side * RINGS.extra; b.vz += hoop.dz * side * RINGS.extra;
    mode.boosted();
    thrown(ring, side);
  }

  app.engine.onFixed(dt => {
    clock += dt;
    if ((wait -= dt) <= 0) { wait = LOOK; rings = app.props.all('motion:ring'); }
    const { body: b } = p, x = b.x, y = b.y + 0.9, z = b.z;
    if (rings.length && was.ok && !IDLE.has(p.mode) && Math.hypot(x - was.x, y - was.y, z - was.z) < 3) {
      for (let i = 0; i < rings.length; i++) {
        const r = rings[i];
        if (Math.abs(r.x - x) > 8 * r.scale || Math.abs(r.z - z) > 8 * r.scale || clock - (last.get(r.id) ?? -9) < AGAIN) continue;
        hoopOf(r, hoop);
        const side = passes(x, y, z);
        if (!side) continue;
        last.set(r.id, clock);
        throwOn(r, side);
      }
    }
    was.x = x; was.y = y; was.z = z; was.ok = true;
  }, ORDER.PLAYER + 2);

  return { clear() { last.clear(); rings = []; wait = 0; was.ok = false; } };
}
