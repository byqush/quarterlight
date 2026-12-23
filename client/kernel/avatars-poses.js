// How a body stands, runs, falls, swims... Each function writes one pose into a cleared array (layout in avatars-rig.js).
// Feet are placed on the ground first and the legs bend to reach them, so soles stick to the floor at every speed.
import { B, DY, DX, DZ, SHUT, BROW, OPEN, LEG, ARM, HIP_Y, ANKLE, reach, trunkTurn, limbTurn, limbAngles, times, under } from './avatars-rig.js';
import { clamp, mix, ramp } from './avatars-mesh.js';

const PI2 = Math.PI * 2, sin = Math.sin, cos = Math.cos;
const ARMS = [B.armR, B.armL], FORES = [B.foreR, B.foreL], HANDS = [B.handR, B.handL], LEGS = [B.legR, B.legL], SHINS = [B.shinR, B.shinL], FEET = [B.footR, B.footL];
const which = side => side > 0 ? 0 : 1;

export function set(p, bone, x, y = 0, z = 0) { p[bone * 3] = x; p[bone * 3 + 1] = y; p[bone * 3 + 2] = z; }
export function add(p, bone, x, y = 0, z = 0) { p[bone * 3] += x; p[bone * 3 + 1] += y; p[bone * 3 + 2] += z; }

/** One arm: forward, outward and twist are the same for both sides; elbow bends the forearm up. */
export function arm(p, side, forward, out, elbow, twist = 0, foreOut = 0) {
  const i = which(side);
  set(p, ARMS[i], forward, twist * side, out * side);
  set(p, FORES[i], elbow, 0, foreOut * side);
}
export function leg(p, side, forward, out, knee, toe = 0) {
  const i = which(side);
  set(p, LEGS[i], forward, 0, out * side);
  set(p, SHINS[i], -knee);
  set(p, FEET[i], toe);
}
/** Moves an arm towards given angles by a weight, used by things held in the hand. */
export function pull(p, side, w, forward, out, elbow, twist = 0) {
  const a = ARMS[which(side)] * 3, f = FORES[which(side)] * 3;
  p[a] = mix(p[a], forward, w); p[a + 1] = mix(p[a + 1], twist * side, w); p[a + 2] = mix(p[a + 2], out * side, w);
  p[f] = mix(p[f], elbow, w); p[f + 1] *= 1 - w; p[f + 2] *= 1 - w;
}

/** Wrist to a point given in bind-pose coordinates of the chest; x counts outward. The elbow points (outward, up, back). */
export function handTo(p, s, side, x, y, z, out = 0.5, up = -0.6, behind = 0.6) {
  reach(p, ARMS[which(side)], ARM, 1, side * x - side * s.shoulder, y - 1.232, z, side * out, up, behind);
}

const PALM = 0.07;                                                         // wrist to the middle of the palm, where the anchor of the hand is
const hips = new Float64Array(9), chest = new Float64Array(9), upper = new Float64Array(9), lower = new Float64Array(9), hand = new Float64Array(9), work = new Float64Array(9);
/**
 * The middle of the palm to a point between the feet and the sky, whatever hips and chest do: x to the right, y above the ground, z forward is negative,
 * in sizes of this body. Metres of the room are divided by s.scale. (fx, fy, fz) is where the fingers point, (nx, ny, nz) where the palm looks,
 * the elbow points (outward, up, back). Call after hips and chest are set.
 */
export function palmTo(p, s, side, x, y, z, fx, fy, fz, nx, ny, nz, out = 0.6, up = -0.7, behind = 0.4) {
  const i = which(side), a = ARMS[i];
  trunkTurn(p[0], p[1], p[2], hips);
  times(hips, trunkTurn(p[3], p[4], p[5], work), chest);
  let l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l;
  const lean = nx * fx + ny * fy + nz * fz; nx -= lean * fx; ny -= lean * fy; nz -= lean * fz;
  l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  // from the shoulder joint to the wrist, then the same as the chest sees it
  const sx = side * s.shoulder, dx = x - PALM * fx - p[DX] - hips[1] * 0.09 - chest[0] * sx - chest[1] * 0.282;
  const dy = y - PALM * fy - 0.86 - p[DY] - hips[4] * 0.09 - chest[3] * sx - chest[4] * 0.282, dz = z - PALM * fz - p[DZ] - hips[7] * 0.09 - chest[6] * sx - chest[7] * 0.282;
  reach(p, a, ARM, 1, chest[0] * dx + chest[3] * dy + chest[6] * dz, chest[1] * dx + chest[4] * dy + chest[7] * dz, chest[2] * dx + chest[5] * dy + chest[8] * dz, side * out, up, behind);
  limbTurn(p[a * 3], p[a * 3 + 1], p[a * 3 + 2], upper);
  limbTurn(p[FORES[i] * 3], 0, 0, lower);
  times(times(chest, upper, work), lower, upper);
  // the hand hangs along -Y in the bind pose and its palm looks towards the body
  const ax = -side * nx, ay = -side * ny, az = -side * nz;
  hand[0] = ax; hand[1] = -fx; hand[2] = az * fy - ay * fz;
  hand[3] = ay; hand[4] = -fy; hand[5] = ax * fz - az * fx;
  hand[6] = az; hand[7] = -fz; hand[8] = ay * fx - ax * fy;
  limbAngles(p, HANDS[i], under(upper, hand, work));
}

/** Turns the finished pose, feet and all, around an upright axis at (x, z). For people who dance around each other. Call last. */
export function orbit(p, angle, x = 0, z = 0) {
  const c = cos(angle), k = sin(angle), dx = p[DX] - x, dz = p[DZ] - z;
  p[DX] = x + c * dx + k * dz; p[DZ] = z - k * dx + c * dz;
  p[1] += angle;
}

/** Ankle to a point above the ground in front of the body; x counts outward, z forward is negative. Call after the hips are set. */
export function footTo(p, s, side, x, y, z, pitch = 0, knee = 0.12, lift = 0.1) {
  const i = which(side), hx = p[0], hy = p[1], hz = p[2], cx = cos(hx), sx = sin(hx), cy = cos(hy), sy = sin(hy), cz = cos(hz), sz = sin(hz);
  const dx = side * x - p[DX], dy = y - (0.86 + p[DY]), dz = z - p[DX + 2];
  // transpose of Ry Rx Rz
  const ax = cy * dx - sy * dz, az = sy * dx + cy * dz, by = cx * dy + sx * az, bz = -sx * dy + cx * az;
  reach(p, LEGS[i], LEG, -1, cz * ax + sz * by - side * s.hip, -sz * ax + cz * by - (HIP_Y - 0.86), bz, side * knee, lift, -1);
  set(p, FEET[i], pitch - hx - p[LEGS[i] * 3] - p[SHINS[i] * 3], 0, -p[LEGS[i] * 3 + 2] - hz);
}

/** The head looks where the player looks; the chest follows a little. Call last. */
function look(p, s, share = 1) {
  const lean = p[0] + p[3], y = s.lookYaw * share;
  p[4] += y * 0.26;
  p[7] += y * 0.7 - (p[1] + p[4] - y * 0.26) * 0.85;
  p[6] += clamp(s.lookPitch * 0.82 * share - lean, -0.9, 1.25);
}

// ── on the ground ─────────────────────────────────────────────────────────
// speed, metres a foot stays on the ground, share of the step it does so
const GAIT = [[0, 0.3, 0.66], [1.2, 0.42, 0.62], [2.4, 0.58, 0.52], [5.2, 0.66, 0.31], [8.6, 0.76, 0.225], [14, 0.86, 0.17]];
const gaitNow = [0, 0];
function gait(v) {
  let i = 1;
  while (i < GAIT.length - 1 && v > GAIT[i][0]) i++;
  const a = GAIT[i - 1], b = GAIT[i], t = clamp((v - a[0]) / (b[0] - a[0]), 0, 1);
  gaitNow[0] = mix(a[1], b[1], t); gaitNow[1] = mix(a[2], b[2], t);
  return gaitNow;
}
/** Steps per second (full cycles) at which planted feet do not slide. */
export const cadence = v => { const [reachM, share] = gait(v); return v * share / reachM; };

const AHEAD = 0.36, BALL = 0.115;                                          // part of the stance in front of the hips; ankle to ball of the foot
const step = { along: 0, up: 0, pitch: 0 };
function stepAt(phase, v, run) {
  const [length, share] = gait(v), front = length * AHEAD, rear = front - length, f = phase - Math.floor(phase), lift = mix(0.62, 1.05, run);
  let along, up = 0, heel;
  if (f < share) {
    const u = f / share;
    along = front - length * u;
    heel = ramp(0.5, 1, u) * lift - (1 - ramp(0, 0.25, u)) * 0.22 * (1 - run);
  } else {
    const u = (f - share) / (1 - share), slope = -length / share * (1 - share) * 0.55, u2 = u * u, u3 = u2 * u;
    along = rear * (2 * u3 - 3 * u2 + 1) + slope * (u3 - 2 * u2 + u) + front * (3 * u2 - 2 * u3) + slope * (u3 - u2);
    up = sin(Math.PI * Math.pow(u, 0.8)) * mix(0.07, 0.24 + v * 0.008, run);
    heel = mix(lift * (1 + 0.35 * sin(Math.PI * Math.min(1, u * 1.6))), -0.22 * (1 - run), ramp(0.1, 0.95, u));
  }
  const c = cos(heel), k = sin(heel), high = Math.max(heel, 0);
  step.along = along + BALL - (BALL * c - ANKLE * (high > 0 ? k : 0));
  step.up = up + (high > 0 ? BALL * k + ANKLE * c : ANKLE - 0.065 * k);            // rolls over the ball, lands on the heel
  step.pitch = -heel;
}

export function ground(p, s) {
  const { t, v, phase, crouch, dirX, dirZ } = s, m = ramp(0, 0.9, v), run = ramp(2.4, 5, v), dash = ramp(5.6, 8.4, v), side0 = s.turn * (1 - m);
  const wave = cos(PI2 * phase), share = gait(v)[1], bounce = cos(2 * PI2 * (phase - share / 2)), breath = sin(t * 1.9);
  const forward = -dirZ, shift = sin(t * 0.55) * (1 - m) * (1 - crouch);
  p[DY] = -crouch * 0.3 - m * mix(0.022, 0.066, run) + bounce * m * mix(0.014, -0.042, run) - s.land * 0.36 + breath * 0.003 * (1 - m);
  p[DX] = shift * 0.018;
  set(p, B.hips, -crouch * 0.32 - run * 0.05 - dash * 0.07 - s.land * 0.3, wave * 0.2 * m * forward, shift * 0.025 + sin(PI2 * phase) * 0.045 * m);
  set(p, B.chest, -crouch * 0.3 - m * 0.03 - run * 0.1 - dash * 0.17 - s.land * 0.32 + breath * 0.014, -wave * mix(0.2, 0.42, run) * m * forward, -shift * 0.03);
  for (let i = 0; i < 2; i++) {
    const side = i ? -1 : 1, wide = mix(s.hip * 1.12 + 0.012, s.hip * mix(0.8, 0.45, run), m) + crouch * 0.05;
    stepAt(phase + i * 0.5, v, run);
    const lift = side0 * Math.max(0, sin(PI2 * (phase + i * 0.5))) * 0.07, pitch = step.pitch * m * clamp(forward * 1.4, 0, 1);
    footTo(p, s, side, wide + side * dirX * step.along * m, mix(ANKLE, step.up, m) + lift, dirZ * step.along * m + (1 - m) * side * -0.018, pitch, 0.1 + crouch * 0.35 + (1 - m) * 0.12);
    const swing = side * -wave, hang = 1 - m;
    arm(p, side, swing * mix(0.42, 0.95 + dash * 0.25, run) * m * mix(0.6, 1, Math.abs(forward)) + run * 0.02 + crouch * 0.45 + hang * 0.05 - run * 0.12, mix(0.13, 0.17, run) + breath * 0.012 * hang + s.land * 0.6 + crouch * 0.08,
      mix(0.22, 1.55, run) * m + hang * 0.24 + swing * 0.28 * run + crouch * 0.5 + s.land * 0.4, mix(0.1, 0.42, run) * m);
  }
  if (m < 1) p[7] += s.glance * (1 - m) * 0.9;
  look(p, s);
}

export function air(p, s) {
  const up = ramp(-3, 5, s.vy), fall = ramp(-4, -16, s.vy), flap = sin(s.t * 13) * fall;
  p[DY] = 0.02;
  set(p, B.hips, mix(-0.08, -0.16, up), 0.12);
  set(p, B.chest, mix(0.04, -0.12, up) - fall * 0.12, -0.2);
  leg(p, 1, mix(0.42, 1.12, up), 0.06 + fall * 0.16, mix(0.72, 1.45, up), -0.35);
  leg(p, -1, mix(-0.08, -0.3, up) + fall * 0.3, 0.05 + fall * 0.16, mix(0.5, 0.55, up) + fall * 0.3, -0.55);
  arm(p, 1, mix(0.35, -0.5, up), mix(1.15, 0.5, up) + fall * 0.65 + flap * 0.12, mix(0.55, 0.9, up));
  arm(p, -1, mix(0.35, 1.5, up), mix(1.15, 0.4, up) + fall * 0.65 - flap * 0.12, mix(0.55, 1.0, up));
  if (fall > 0.5) { p[OPEN] = fall * 0.6; p[BROW] = 1; }
  look(p, s);
}

export function fly(p, s) {
  const fast = ramp(2, 13, s.v), t = s.t, climb = clamp(s.vy * 0.035, -0.5, 0.5);
  p[DY] = 0.03 + sin(t * 1.7) * 0.03 * (1 - fast) + fast * 0.12;
  set(p, B.hips, -0.1 - fast * 1.08 + climb * fast, 0, s.bank * 0.7);
  set(p, B.chest, 0.06 + fast * 0.1);
  leg(p, 1, 0.02 + sin(t * 1.7) * 0.05, 0.05, mix(0.3, 0.1, fast), -0.65);
  leg(p, -1, mix(0.42, -0.02, fast) + sin(t * 1.7 + 1) * 0.05, 0.06, mix(0.95, 0.3, fast), -0.65);
  for (const side of [1, -1]) arm(p, side, mix(0.16, -0.32, fast), mix(0.55, 0.36, fast) + sin(t * 1.7 + 0.5) * 0.06, mix(0.42, 0.12, fast), 0.2);
  look(p, s);
}

/** Treading water, upright. */
export function swim(p, s) {
  const { t } = s;
  p[DY] = sin(t * 2.1) * 0.035;
  set(p, B.hips, -0.16 - Math.min(s.v, 1.2) * 0.2);
  set(p, B.chest, -0.02);
  for (const side of [1, -1]) {
    const tread = sin(t * 2.6 + side);
    arm(p, side, 0.55 + tread * 0.12, 1.0 + tread * 0.22, 0.6, 0.4 * tread);
    leg(p, side, 0.75 + sin(t * 3.4 + side * 1.6) * 0.3, 0.3, 1.05 + cos(t * 3.4 + side * 1.6) * 0.4, -0.5);
  }
  look(p, s);
}

/** Front crawl: one arm pulls under water while the other comes over. */
export function crawl(p, s) {
  const a = s.stroke;
  p[DY] = 0.18 + sin(a * 2) * 0.02;
  set(p, B.hips, -1.28 + clamp(s.vy * 0.08, -0.35, 0.35), 0, sin(a) * 0.12);
  set(p, B.chest, -0.02, sin(a) * 0.35);
  for (const side of [1, -1]) {
    const turn = (a + (side > 0 ? 0 : Math.PI)) % PI2, over = Math.max(0, -sin(turn));
    arm(p, side, Math.PI - turn, 0.22 + over * 0.3, 0.2 + over * 0.9);
    leg(p, side, sin(a * 2 + side * 1.57) * 0.3, 0.05, 0.24, -0.5);
  }
  look(p, s);
}

export function glide(p, s) {
  const { t } = s, wind = sin(t * 9) * 0.02;
  p[DY] = 0.12 + sin(t * 1.4) * 0.02;
  set(p, B.hips, -1.02 + clamp(s.vy * 0.03, -0.3, 0.2), 0, s.bank);
  set(p, B.chest, 0.16);
  for (const side of [1, -1]) {
    arm(p, side, -0.16 + wind, 1.46 + side * s.bank * 0.35 + wind, 0.16, 0);
    leg(p, side, -0.06 + side * 0.05 + wind, 0.09, 0.16 + side * 0.06, -0.7);
  }
  look(p, s);
}

export function climb(p, s) {
  const a = s.climb, hang = sin(a);
  p[DY] = 0.02 + Math.abs(cos(a)) * 0.03;
  set(p, B.hips, -0.05, hang * 0.1, hang * 0.05);
  set(p, B.chest, 0.02, -hang * 0.12);
  for (const side of [1, -1]) {
    const w = hang * side;
    handTo(p, s, side, 0.17, 1.44 + w * 0.17, -0.3, 0.8, -0.7, 0.2);
    footTo(p, s, side, 0.13, 0.32 - w * 0.16, -0.2, 0.25, 0.7, 0.3);
  }
  look(p, s, 0.8);
}

export function seat(p, s) {
  const { t } = s, drive = ramp(1, 3, s.v);
  p[DY] = -0.35;
  set(p, B.hips, 0.06);
  set(p, B.chest, -0.05 + sin(t * 1.8) * 0.014, 0, s.bank * 0.4);
  for (const side of [1, -1]) {
    footTo(p, s, side, 0.12, ANKLE, -0.375, 0, 0.12, 1);
    handTo(p, s, side, mix(0.115, 0.15, drive), mix(0.945, 1.06 + side * s.bank * 0.2, drive), mix(-0.25, -0.37, drive), 0.7, -0.5, 0.5);
    set(p, HANDS[which(side)], mix(0.35, 0, drive));
  }
  look(p, s);
}

export function zero(p, s) {
  const { t } = s, go = ramp(0.5, 6, s.v);
  p[DY] = 0.05 + sin(t * 0.9) * 0.05;
  p[DX] = sin(t * 0.6) * 0.03;
  set(p, B.hips, -0.12 + sin(t * 0.5) * 0.12 - go * 0.7, 0, sin(t * 0.43) * 0.14 + s.bank * 0.5);
  set(p, B.chest, -0.06, sin(t * 0.6) * 0.1);
  for (const side of [1, -1]) {
    const w = sin(t * 0.8 + side);
    arm(p, side, 0.45 + w * 0.15 - go * 0.4, 0.75 + w * 0.12, 0.7 + w * 0.14, 0.2);
    leg(p, side, 0.42 + side * 0.24 + w * 0.08 - go * 0.4, 0.14, 0.85 + side * 0.2 - go * 0.4, -0.45);
  }
  look(p, s);
}

export function down(p, s) {
  p[DY] = -0.715;
  set(p, B.hips, 1.52, 0.12);
  set(p, B.chest, 0.02 + sin(s.t * 1.4) * 0.015);
  set(p, B.head, -0.05, 0.45, 0.1);
  arm(p, 1, 0.05, 1.15, 0.2); arm(p, -1, 0.12, 0.65, 0.5, 0.4);
  leg(p, 1, 0.02, 0.16, 0.04, -0.4); leg(p, -1, 0.5, 0.3, 0.95, -0.2);
  p[SHUT] = 1;
}

export function slide(p, s) {
  p[DY] = -0.5;
  set(p, B.hips, 0.62, 0.25, s.bank * 0.4);
  set(p, B.chest, -0.25, -0.1);
  footTo(p, s, 1, 0.1, 0.1, -0.62, 0.35, 0.05, 1);
  footTo(p, s, -1, 0.13, ANKLE, -0.22, 0, 0.35, 1);
  arm(p, 1, -0.75, 0.5, 0.25); arm(p, -1, 1.0, 0.55, 0.8);
  look(p, s);
}

export function grind(p, s) {
  const w = sin(s.t * 5.2) * 0.1 + s.bank * 0.5;
  p[DY] = -0.17 + sin(s.t * 7) * 0.012;
  set(p, B.hips, -0.12, -1.15, w * 0.4);
  set(p, B.chest, -0.2, 0.25, w * 0.5);
  footTo(p, s, 1, 0.03, ANKLE, 0.24, 0, 0.8, 0.3);
  footTo(p, s, -1, 0.03, ANKLE, -0.26, 0, 0.8, 0.3);
  arm(p, 1, -0.05, 1.25 - w, 0.35); arm(p, -1, 0.15, 1.2 + w, 0.45);
  p[7] += 0.85;
  p[6] += s.lookPitch * 0.7 + 0.25;
}

export function hook(p, s) {
  const w = sin(s.t * 3.1) * 0.12;
  p[DY] = 0.04;
  set(p, B.hips, -0.32 + clamp(s.vy * 0.02, -0.4, 0.3), 0, w * 0.4 + s.bank * 0.4);
  set(p, B.chest, 0.05, 0.3, 0.1);
  handTo(p, s, 1, 0.12, 1.655, -0.14, 0.9, -0.4, 0.2);
  arm(p, -1, -0.15 + w, 0.75, 0.55);
  leg(p, 1, 0.05 - w, 0.05, 0.35, -0.6); leg(p, -1, 0.55 + w, 0.08, 1.15, -0.5);
  look(p, s);
}
