// How a cart moves: one fixed step at a time, without three.js and without the page, so that the tests drive it in Node. Owner: W14.1.
//
// The idea: a cart has a way it looks and a way it slides. The wheel turns the first, the grip turns the second after it. With good grip the two are nearly
// one, in a drift the back hangs out by half a right angle, and nothing of the speed is lost on the way. On a road everything happens in the plane of the
// surface, so bends, banks and loops are the same thing.
import { DRIVE, FEEL } from './defs/drive.js';
import { axesOf, quatOf } from './ribbon.js';

const WIDE = DRIVE.size.w / 2 + 0.05;        // the middle of a cart keeps this far from a wall
const CATCH = 0.12;                          // metres above the surface at which wheels touch
const HOLD = 0.9;                            // a road that bends away from the wheels by no more than this in one step keeps them
const RAISE = 24;                            // a cart that comes in below the edge of a road is lifted onto it this quickly, per second
const RIM_LOW = -2.1;                        // for somebody on the ground outside: where a bend rises, its rim stands this far above the yard, and nobody slips in below it
const WALL_HIGH = 2.4;                       // so far above the road its walls still keep somebody in
const LEAN = 0.14;                           // seconds: a cart that slides along a wall leaves it by a finger every few steps, and still leans on it
const GROUND = { x: 0, y: 0, z: 0, width: 0.6, height: 0.5 };
const FRONT = 0.85, SIDE = 0.5;              // metres from the middle to where the ground is felt

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const ease = (k, dt) => 1 - Math.exp(-k * dt);

/** The state of a cart. Everybody else only reads it. */
export function createCart() {
  return {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, q: [0, 0, 0, 1],                        // the point under its middle
    speed: 0,                                // metres per second forward, negative in reverse
    steer: 0,                                // -1 left .. 1 right, as the front wheels stand
    gas: 0,                                  // -1 .. 1, what the foot does
    slip: 0,                                 // 0 .. 1 how much the wheels slide sideways
    drift: 0,                                // -1 | 0 | 1 the side of a drift that is held
    charge: 0,                               // 0 .. 1 what the drift has saved up
    boost: 0,                                // seconds of push left
    draft: 0,                                // 0 .. 1 slipstream of somebody in front
    air: 0,                                  // seconds without ground
    on: 'air',                               // 'road' | 'world' | 'air'
    s: -1, u: 0, ribbon: null,               // place on the road, when on one
    landed: 0, bump: 0,                      // hardness of a landing or a hit in this very step, metres per second
    rub: 0, rubs: 0, lean: 0,                // 0 .. 1 how hard it grinds along a wall; the side it does that on, -1 left, 1 right; seconds since a touch that still count as one
    worn: 0,                                 // 0 .. 1 how long it has been leaning there: a touch is forgiven, a bend taken along the wall is not
    spun: 0,                                 // seconds of a spin-out left: no steering, no gas
    spot: { ribbon: null, i: 0 },            // the last answer of Road.near
    gave: '',                                // what began to push in this very step: 'drift' | 'pad' | 'tow' | 'start'
    turn: 0,                                 // radians per second it turns, positive to the left
    n: [0, 1, 0],                            // the way out of the ground under it
    loose: 0,                                // seconds in which a road does not catch it again
    look: 0,                                 // on open ground: steps until it looks for a road again
  };
}

/** Puts it somewhere, at rest. pose: see track.js. */
export function placeCart(c, pose) {
  Object.assign(c, { ...createCart(), x: pose.x, y: pose.y, z: pose.z, q: pose.q.slice(), spot: c.spot ?? {} });
  c.spot.ribbon = null;
  axesOf(c.q, axes);
  c.n[0] = axes.ux; c.n[1] = axes.uy; c.n[2] = axes.uz;
  return c;
}

/** Something pushes for this many seconds: a pad, a drift let go, a perfect start. */
export function pushCart(c, seconds, why) {
  if (seconds > c.boost) { c.boost = seconds; c.gave = why; }
}

/** Knocks it: push [x, y, z] in metres per second is added, spin: seconds without steering. */
export function knockCart(c, { push = NONE, spin = 0 } = {}) {
  c.vx += push[0]; c.vy += push[1]; c.vz += push[2];
  if (spin > 0) { c.spun = Math.max(c.spun, spin); c.vx *= 0.55; c.vy *= 0.55; c.vz *= 0.55; drop(c); c.boost = 0; }
}
const NONE = [0, 0, 0];

const axes = {};
// The cart in the middle of a step: forward and up. Kept here, so that no step makes new objects.
let fx = 0, fy = 0, fz = 0, ux = 0, uy = 1, uz = 0;

/** It leans on a wall that lies towards (x, y, z). */
function lean(c, x, y, z) {
  c.rubs = (fy * uz - fz * uy) * x + (fz * ux - fx * uz) * y + (fx * uy - fy * ux) * z < 0 ? -1 : 1;
  c.lean = LEAN;
}
/** The wall takes speed for as long as somebody leans on it, and more the longer they do. What it takes is a part of the speed, so whoever is slow already always gets away. */
function grind(c, dt) {
  c.worn = clamp(c.worn + (c.lean ? dt / FEEL.wear.full : -dt / FEEL.wear.back), 0, 1);
  if (!c.lean && !c.rub) return;
  c.rub += ((c.lean ? Math.min(1, Math.hypot(c.vx, c.vy, c.vz) / 14) : 0) - c.rub) * ease(14, dt);
  c.lean = Math.max(0, c.lean - dt);
  if (c.rub < 0.01) { c.rub = 0; return; }
  const k = 1 - (FEEL.wall + FEEL.wear.more * c.worn ** 2) * c.rub * dt;
  c.vx *= k; c.vy *= k; c.vz *= k;
}

/** Ends a drift without paying for it. */
function drop(c) { c.drift = 0; c.charge = 0; }

/** Turns forward about the normal of the ground; a > 0 is to the left. */
function yaw(a, nx, ny, nz) {
  const cos = Math.cos(a), sin = Math.sin(a), rx = fy * nz - fz * ny, ry = fz * nx - fx * nz, rz = fx * ny - fy * nx;
  fx = fx * cos - rx * sin; fy = fy * cos - ry * sin; fz = fz * cos - rz * sin;
}
/** Lays forward into the plane that stands on n. */
function level(nx, ny, nz) {
  const k = fx * nx + fy * ny + fz * nz;
  fx -= k * nx; fy -= k * ny; fz -= k * nz;
  let d = Math.hypot(fx, fy, fz);
  if (d < 1e-4) { fx = ny; fy = -nx; fz = 0; d = Math.hypot(fx, fy); if (d < 1e-4) { fx = 0; fy = 0; fz = -1; d = 1; } }        // it stood on its nose
  fx /= d; fy /= d; fz /= d;
}

/**
 * One step of dt seconds. input: { gas: -1..1, steer: -1..1, drift: bool, tow: bool (somebody drives close in front) }. road: Road of the world, or null.
 * space: Space of shared/physics.js (blocks and solid boxes), or null.
 */
export function stepCart(c, input, road, space, dt) {
  c.landed = c.bump = 0; c.gave = '';
  axesOf(c.q, axes);
  fx = axes.tx; fy = axes.ty; fz = axes.tz; ux = axes.ux; uy = axes.uy; uz = axes.uz;
  c.spun = Math.max(0, c.spun - dt); c.loose = Math.max(0, c.loose - dt);
  c.gas = c.spun ? 0 : clamp(input.gas || 0, -1, 1);
  const want = c.spun ? 0 : clamp(input.steer || 0, -1, 1), rate = (Math.abs(want) < Math.abs(c.steer) || want * c.steer < 0 ? FEEL.back : FEEL.wheel) * dt;
  c.steer += clamp(want - c.steer, -rate, rate);

  if (c.on === 'air' && c.air === 0) find(c, road, space, dt);        // just put here: is there ground?
  if (c.on === 'air') fly(c, dt); else roll(c, input, want, dt);

  let dx = c.vx * dt, dy = c.vy * dt, dz = c.vz * dt;
  if (space && c.n[1] > 0.5) { const k = blocks(c, space, dx, dy, dz); dx *= k.x; dy *= k.y; dz *= k.z; }
  c.x += dx; c.y += dy; c.z += dz;
  find(c, road, space, dt);
  grind(c, dt);

  c.speed = c.vx * fx + c.vy * fy + c.vz * fz;
  const [nx, ny, nz] = c.n, k = ease(c.on === 'air' ? 3.2 : 15, dt);
  // The body leans over to the ground quickly, but not at once: a landing should be seen.
  ux += (nx - ux) * k; uy += (ny - uy) * k; uz += (nz - uz) * k;
  let d = Math.hypot(ux, uy, uz);
  if (d < 1e-3) { ux = nx; uy = ny; uz = nz; d = 1; }
  ux /= d; uy /= d; uz /= d;
  level(ux, uy, uz);
  c.q = quatOf(fx, fy, fz, ux, uy, uz);
  return c;
}

// ── with wheels on something ────────────────────────────────────────────────
function roll(c, input, want, dt) {
  const [nx, ny, nz] = c.n;
  level(nx, ny, nz);
  let ahead = c.vx * fx + c.vy * fy + c.vz * fz;
  const pace = Math.abs(ahead);

  // ── what pushes
  if (c.on === 'road' && c.spot.pad) pushCart(c, FEEL.pad, 'pad');
  c.draft = clamp(c.draft + (input.tow && ahead > FEEL.towFrom && !c.boost ? dt / FEEL.towIn : -dt * 1.6), 0, 1);
  if (c.draft >= 1) { c.draft = 0; pushCart(c, FEEL.tow, 'tow'); }

  // ── the drift
  const held = !!input.drift && !c.spun;
  if (!c.drift && held && Math.abs(want) > 0.25 && ahead > FEEL.drift.from) { c.drift = Math.sign(want); c.charge = 0; c.turn = -c.drift * 3; }
  else if (c.drift && ahead < FEEL.drift.least) drop(c);
  else if (c.drift && !held) {
    const { short, long, pays } = FEEL.drift, all = c.charge;
    drop(c);
    if (all >= pays) pushCart(c, short + (long - short) * (all - pays) / (1 - pays), 'drift');
  }
  if (c.drift) c.charge = Math.min(1, c.charge + dt / FEEL.drift.full * (0.62 + 0.4 * c.slip + 0.14 * Math.max(0, want * c.drift)));

  // ── along the way it looks
  c.boost = Math.max(0, c.boost - dt);
  const top = c.boost ? DRIVE.boost : DRIVE.top;
  let a = 0;
  if (c.boost && !c.spun && ahead < top) a = FEEL.push * Math.min(1, (top - ahead) / 4);
  if (c.gas > 0) a += ahead < 0 ? c.gas * FEEL.brake : ahead < top ? c.gas * FEEL.engine * (1 - (ahead / (DRIVE.top + 0.6)) ** 4 * (c.boost ? 0 : 1)) : 0;
  else if (c.gas < 0 && !c.boost) a += ahead > 0.4 ? c.gas * FEEL.brake : ahead > -FEEL.reverse ? c.gas * 13 * (1 - (ahead / FEEL.reverse) ** 2) : 0;
  if (Math.abs(c.gas) < 0.05 && !c.boost) a -= Math.sign(ahead) * Math.min(pace / dt, FEEL.roll + pace * FEEL.drag);
  if (pace > top) a -= Math.sign(ahead) * Math.min(FEEL.fade, (pace - top) * 2.5);
  c.vx += fx * a * dt; c.vy += fy * a * dt; c.vz += fz * a * dt;

  // ── the slope under it; somebody who stands still on a gentle one stays there
  const gx = nx * ny * FEEL.slope, gy = (ny * ny - 1) * FEEL.slope, gz = nz * ny * FEEL.slope;
  if (Math.abs(c.gas) < 0.05 && !c.boost && Math.hypot(c.vx, c.vy, c.vz) < 0.6 && Math.hypot(gx, gy, gz) < 4.6) { c.vx = c.vy = c.vz = 0; }
  else { c.vx += gx * dt; c.vy += gy * dt; c.vz += gz * dt; }

  // ── the wheel
  const { slow, fast, at } = FEEL.turn, bite = Math.min(1, pace / at) * (ahead < -0.2 ? -1 : 1);
  let goal = -c.steer * (slow + (fast - slow) * Math.min(1, pace / DRIVE.top)) * bite;
  if (c.drift) goal = -c.drift * (FEEL.drift.turn + FEEL.drift.lean * c.steer * c.drift);
  else if (c.on === 'road' && Math.abs(want) < 0.12 && ahead > 5 && !c.spun) goal += along(c.spot, nx, ny, nz) * FEEL.assist;
  if (c.spun) goal = 0;
  c.turn += (goal - c.turn) * ease(13, dt);
  yaw(c.turn * dt, nx, ny, nz);

  // ── the way it slides turns after the way it looks, and hardly loses speed by that
  const speed = Math.hypot(c.vx, c.vy, c.vz);
  if (speed < 0.05) { c.slip = 0; return; }
  const way = c.vx * fx + c.vy * fy + c.vz * fz < 0 ? -1 : 1, wx = c.vx / speed, wy = c.vy / speed, wz = c.vz / speed, tx = fx * way, ty = fy * way, tz = fz * way;
  const cross = (wy * tz - wz * ty) * nx + (wz * tx - wx * tz) * ny + (wx * ty - wy * tx) * nz, off = Math.atan2(cross, wx * tx + wy * ty + wz * tz);
  const grip = c.spun ? 1.1 : c.drift ? FEEL.drift.grip : FEEL.grip + 9 * Math.max(0, 1 - speed / 8), t = off * ease(grip, dt), keep = 1 - Math.abs(Math.sin(off)) * (c.drift ? 0.34 : 0.55) * dt - (c.spun ? 0.75 * dt : 0);
  const cos = Math.cos(t) * keep, sin = Math.sin(t) * keep, sx = wy * nz - wz * ny, sy = wz * nx - wx * nz, sz = wx * ny - wy * nx;
  c.vx = (wx * cos - sx * sin) * speed; c.vy = (wy * cos - sy * sin) * speed; c.vz = (wz * cos - sz * sin) * speed;
  c.slip = Math.min(1, Math.abs(off) / 0.6);
  const most = Math.hypot(c.vx, c.vy, c.vz);
  if (most > DRIVE.most) { const m = DRIVE.most / most; c.vx *= m; c.vy *= m; c.vz *= m; }

  // ── too slow for the ceiling
  if (ny < -0.15 && speed < FEEL.hang && c.on === 'road') { c.on = 'air'; c.air = 1e-6; c.loose = 0.45; c.vx += nx * 1.5; c.vy += ny * 1.5; c.vz += nz * 1.5; drop(c); }
}

/** The angle from where the cart looks to where the road goes, positive to the left; 0 when it stands across. */
function along(spot, nx, ny, nz) {
  const way = fx * spot.tx + fy * spot.ty + fz * spot.tz;
  if (Math.abs(way) < 0.8) return 0;
  const k = Math.sign(way), tx = spot.tx * k, ty = spot.ty * k, tz = spot.tz * k;
  return Math.asin(clamp((fy * tz - fz * ty) * nx + (fz * tx - fx * tz) * ny + (fx * ty - fy * tx) * nz, -1, 1));
}

// ── without ─────────────────────────────────────────────────────────────────
function fly(c, dt) {
  c.air += dt;
  c.vy -= FEEL.gravity * dt;
  c.slip = 0; c.draft = 0;
  c.boost = Math.max(0, c.boost - dt);
  if (c.air > 0.7) drop(c);
  c.turn += (-c.steer * 1.1 - c.turn) * ease(5, dt);
  yaw(c.turn * dt, ux, uy, uz);
  // Over a gap it leans the way the road goes on, elsewhere it finds back onto its wheels.
  const s = c.spot, over = s.ribbon && s.h > -2 && s.h < 6 && s.ny > -0.2;
  c.n[0] = over ? s.nx : 0; c.n[1] = over ? s.ny : 1; c.n[2] = over ? s.nz : 0;
}

// ── blocks and solid boxes ──────────────────────────────────────────────────
const way = { x: 1, y: 1, z: 1 };
/** How much of a movement the blocks allow on each axis; what is stopped bounces back a little. */
function blocks(c, space, dx, dy, dz) {
  way.x = way.y = way.z = 1;
  const y = c.y + 0.5 + FEEL.step + 0.05, half = 0.5;
  if ((!dx && !dz) || space.cast(c.x, y, c.z, half, dx, dy, dz) === 1) return way;
  const kx = dx ? space.cast(c.x, y, c.z, half, dx, 0, 0) : 1, kz = dz ? space.cast(c.x + dx * kx, y, c.z, half, 0, 0, dz) : 1;
  if (kx === 0 && kz === 0 && !space.fits(c.x, y - half, c.z, half * 2 - 0.2, half * 2 - 0.2)) return way;      // it was built around it: let it out
  way.x = kx; way.z = kz;
  let hard = 0;
  if (kx < 1) { hard = Math.abs(c.vx); c.vx *= -0.22; }
  if (kz < 1) { hard = Math.hypot(hard, c.vz); c.vz *= -0.22; }
  if (hard > c.bump) c.bump = hard;
  if (hard > 7) drop(c);
  if (hard > 1) {                                                                  // the nose comes round to where it can still go
    const free = Math.hypot(kx < 1 ? 0 : c.vx, kz < 1 ? 0 : c.vz);
    if (free > 3) { lean(c, kx < 1 ? dx : 0, 0, kz < 1 ? dz : 0); fx += (kx < 1 ? 0 : c.vx) / free * 0.12; fz += (kz < 1 ? 0 : c.vz) / free * 0.12; level(c.n[0], c.n[1], c.n[2]); }
  }
  return way;
}

/** Height of the ground at a place, looked for from `from` down to `to`; -Infinity when there is none. */
function heightAt(space, x, z, from, to) {
  GROUND.x = x; GROUND.y = from; GROUND.z = z;
  const reach = from - to, fall = space.drop(GROUND, reach);
  return fall < reach ? from - fall : -Infinity;
}

// ── what is under it now ────────────────────────────────────────────────────
function find(c, road, space, dt) {
  const was = c.on;
  if (road && !c.loose && onRoad(c, road, was, dt)) return;
  if (space && onGround(c, space, was, dt)) return;
  if (was !== 'air') c.air = 1e-6;
  c.on = 'air'; c.s = -1; c.u = 0; c.ribbon = null;
}

function onRoad(c, road, was, dt) {
  const s = c.spot;
  // Rolling over open ground, looking for a road all around costs the most of all, so it does that every second step. Less often, and a fast cart jumps through a wall.
  if (!s.ribbon && c.on === 'world' && (c.look = (c.look + 1) % 2)) return false;
  if (!road.near(c.x, c.y, c.z, s)) return false;
  let { u, h } = s;
  const side = Math.sign(u) || 1, edge = s.half - WIDE, far = Math.abs(u) - edge;
  // The wall at the edge. Whoever comes over the ground from outside meets it from the other side.
  if (far > 0 && h < WALL_HIGH && h > (was === 'world' ? RIM_LOW : -1.2) && !s.gap && road.walled(s)) {
    const outside = was === 'world', to = outside ? s.half + WIDE : edge, out = (c.vx * s.rx + c.vy * s.ry + c.vz * s.rz) * side * (outside ? -1 : 1), du = side * to - u;
    if (outside && far > 2 * WIDE) return false;
    c.x += s.rx * du; c.y += s.ry * du; c.z += s.rz * du;
    if (out > 0) {
      const k = out * 1.22 * side * (outside ? -1 : 1), soft = 1 - Math.min(0.16, out * 0.013);
      c.vx = (c.vx - s.rx * k) * soft; c.vy = (c.vy - s.ry * k) * soft; c.vz = (c.vz - s.rz * k) * soft;
      if (out > c.bump) c.bump = out;
      if (out > 7) drop(c);
      const nose = (fx * s.rx + fy * s.ry + fz * s.rz) * side * (outside ? -1 : 1);
      lean(c, s.rx * side * (outside ? -1 : 1), s.ry * side * (outside ? -1 : 1), s.rz * side * (outside ? -1 : 1));
      if (nose > 0) { const m = nose * 0.45 * side * (outside ? -1 : 1); fx -= s.rx * m; fy -= s.ry * m; fz -= s.rz * m; level(s.nx, s.ny, s.nz); }
    }
    if (outside) return false;
    h += s.ribbon.rise(u, s.half, s.curl) - s.ribbon.rise(u + du, s.half, s.curl);
    u += du;
  }
  if (s.gap || Math.abs(u) > s.half + 0.25) return false;
  const into = c.vx * s.nx + c.vy * s.ny + c.vz * s.nz;
  if (was === 'road' ? h > HOLD : was === 'world' ? h > 0.35 || h < -FEEL.step : h > CATCH || into > 0.6) return false;
  if (was === 'air' && c.air > 0.1) c.landed = Math.max(0, -into);
  const lift = h > -0.3 ? h : h * ease(RAISE, dt);
  c.x -= s.ux * lift; c.y -= s.uy * lift; c.z -= s.uz * lift;
  hold(c, s.nx, s.ny, s.nz, was !== 'air');
  c.on = 'road'; c.s = s.s; c.u = u; c.ribbon = s.ribbon;
  return true;
}

function onGround(c, space, was, dt) {
  const down = was === 'air' ? CATCH : 0.42, y = heightAt(space, c.x, c.z, c.y + FEEL.step + 0.05, c.y - down);
  if (y === -Infinity || (was === 'air' && c.vy > 0.6)) return false;
  // Four more feelers say how the ground leans. What is much higher or lower than the middle is a wall or a hole, not a slope.
  const d = Math.hypot(fx, fz) || 1, ax = fx / d, az = fz / d, hi = y + 0.62, lo = y - 0.62, feel = (x, z) => { const v = heightAt(space, x, z, hi, lo); return v === -Infinity || v > hi - 0.02 ? y : v; };
  const front = feel(c.x + ax * FRONT, c.z + az * FRONT), rear = feel(c.x - ax * FRONT, c.z - az * FRONT), right = feel(c.x - az * SIDE, c.z + ax * SIDE), left = feel(c.x + az * SIDE, c.z - ax * SIDE);
  const a = (front - rear) / (2 * FRONT), b = (right - left) / (2 * SIDE), len = Math.hypot(1, a, b);
  const nx = (-a * ax + b * az) / len, ny = 1 / len, nz = (-a * az - b * ax) / len, into = c.vx * nx + c.vy * ny + c.vz * nz;
  if (was === 'air' && c.air > 0.1) c.landed = Math.max(0, -into);
  const goal = Math.max(y, (front + rear) / 2);
  c.y += goal > c.y || was === 'air' ? (goal - c.y) * (was === 'air' ? 1 : ease(26, dt)) : (goal - c.y) * ease(30, dt);
  hold(c, nx, ny, nz, was !== 'air');
  c.on = 'world'; c.s = -1; c.u = 0; c.ribbon = null;
  return true;
}

/** The ground is under it: speed and nose go along it. Who was on the ground already keeps the speed, who lands loses what went into it. */
function hold(c, nx, ny, nz, keep) {
  const before = Math.hypot(c.vx, c.vy, c.vz), into = c.vx * nx + c.vy * ny + c.vz * nz;
  c.vx -= nx * into; c.vy -= ny * into; c.vz -= nz * into;
  if (keep && before > 0.01) { const k = before / (Math.hypot(c.vx, c.vy, c.vz) || 1); if (k < 1.3) { c.vx *= k; c.vy *= k; c.vz *= k; } }
  // The body turns with the ground: only what a landing adds is softened in stepCart.
  if (keep) { ux += nx - c.n[0]; uy += ny - c.n[1]; uz += nz - c.n[2]; const d = Math.hypot(ux, uy, uz) || 1; ux /= d; uy /= d; uz /= d; }
  c.n[0] = nx; c.n[1] = ny; c.n[2] = nz;
  c.air = 0;
  level(nx, ny, nz);
}

// ── others ──────────────────────────────────────────────────────────────────
const ROOM = 1.75;                           // metres between the middles of two carts that touch
/**
 * My cart among others: { x, y, z, vx, vy, vz } each. Pushes c away from those it touches and returns how hard it hit one in this moment (metres per second), 0 for none.
 * Everybody works out only their own half. out.tow tells whether somebody drives close in front.
 */
export function meetCarts(c, others, count, dt, out) {
  axesOf(c.q, axes);
  const { tx, ty, tz, ux: px, uy: py, uz: pz } = axes;
  let hard = 0;
  out.tow = false;
  for (let i = 0; i < count; i++) {
    const o = others[i], dx = o.x - c.x, dy = o.y - c.y, dz = o.z - c.z, up = dx * px + dy * py + dz * pz;
    if (up > 1.5 || up < -1.5) continue;
    const ahead = dx * tx + dy * ty + dz * tz, sx = dx - ahead * tx - up * px, sy = dy - ahead * ty - up * py, sz = dz - ahead * tz - up * pz, aside = Math.hypot(sx, sy, sz);
    if (ahead > 2.2 && ahead < FEEL.towLong && aside < FEEL.towWide && o.vx * tx + o.vy * ty + o.vz * tz > FEEL.towFrom) out.tow = true;
    const d = Math.hypot(ahead, aside), deep = ROOM - d;
    if (deep <= 0) continue;
    const nx = d > 0.05 ? (dx - up * px) / d : tx, ny = d > 0.05 ? (dy - up * py) / d : ty, nz = d > 0.05 ? (dz - up * pz) / d : tz;
    const closing = (c.vx - o.vx) * nx + (c.vy - o.vy) * ny + (c.vz - o.vz) * nz, push = (closing > 0 ? closing * 0.62 : 0) + deep * 9 * dt, apart = deep * ease(9, dt);
    c.vx -= nx * push; c.vy -= ny * push; c.vz -= nz * push;
    c.x -= nx * apart; c.y -= ny * apart; c.z -= nz * apart;
    if (closing > hard) hard = closing;
  }
  return hard;
}
