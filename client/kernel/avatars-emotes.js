// Gestures and dances. Each one starts from the pose the body already has and writes over it, so people can wave while walking.
// `full` emotes move the whole body and end when their owner walks off. ms: length of one round; loop: goes on until stopped.
import { B, DX, DY, DZ, SMILE, OPEN, BROW, SHUT, ANKLE } from './avatars-rig.js';
import { clamp, mix, ramp } from './avatars-mesh.js';
import { set, add, arm, leg, handTo, palmTo, footTo, orbit } from './avatars-poses.js';

const { sin, cos, abs, PI } = Math;
/** 0 to 1 at the start, back to 0 at the end. */
const swell = (t, len, edge) => ramp(0, edge, t) * (1 - ramp(len - edge, len, t));
const stand = (p, s, wide = 1.15) => { for (const side of [1, -1]) footTo(p, s, side, s.hip * wide + 0.01, ANKLE, 0); };
const clear = p => p.fill(0);

/** Quick move into a pose on every beat, then rest: 0 to 1 within the first third. */
const snap = phase => ramp(0, 0.32, phase);

const MOVES = {
  wave: { title: 'Wave', ms: 2300, run(p, t, s) {
    arm(p, 1, 0.12, 2.25, 0.25, 0, 0.42 + sin(t * 11) * 0.42);
    set(p, B.handR, 0, -1.1, sin(t * 11 - 0.6) * 0.25);
    add(p, B.head, 0.04, 0, 0.1); add(p, B.chest, 0, 0, 0.05);
    p[SMILE] = 1; p[BROW] = 0.7; p[OPEN] = 0.3;
  } },
  clap: { title: 'Clap', ms: 2600, loop: true, run(p, t, s) {
    const open = abs(sin(t * 9.7));
    for (const side of [1, -1]) { handTo(p, s, side, 0.042 + open * 0.13, 1.13 + open * 0.02, -0.31, 0.9, -0.7, 0.2); set(p, side > 0 ? B.handR : B.handL, 0.35, side * 0.1, side * -0.12); }
    add(p, B.head, 0.05 + (1 - open) * 0.03); p[SMILE] = 1; p[OPEN] = 0.22;
  } },
  cheer: { title: 'Cheer', ms: 2700, full: true, run(p, t, s) {
    const hop = abs(sin(t * 5.8)), up = hop * 0.2, soft = 1 - ramp(0, 0.35, hop);
    clear(p);
    p[DY] = up - soft * 0.09;
    set(p, B.hips, -0.04 - soft * 0.1); set(p, B.chest, 0.1 - soft * 0.12);
    for (const side of [1, -1]) {
      footTo(p, s, side, 0.13, ANKLE + up + ramp(0.3, 1, hop) * 0.05, ramp(0.3, 1, hop) * 0.08, -hop * 0.7);
      arm(p, side, 0.15 + sin(t * 11.6 + side) * 0.14, 2.62 + sin(t * 11.6) * 0.16, 0.35 - hop * 0.2);
    }
    set(p, B.head, 0.22); p[SMILE] = 1; p[OPEN] = 0.85; p[BROW] = 1;
  } },
  point: { title: 'Point', ms: 2000, run(p, t, s) {
    arm(p, 1, 1.5 + s.lookPitch * 0.8 - p[B.chest * 3] - p[0], 0.02, 0.06 + (1 - ramp(0, 0.25, t)) * 0.9, 0);
    set(p, B.handR, 0, 1.2, 0); add(p, B.chest, 0, 0.22); add(p, B.head, 0, -0.2);
    arm(p, -1, -0.12, 0.5, 1.5, 0.9); p[BROW] = 0.6;
  } },
  bow: { title: 'Bow', ms: 2600, full: true, run(p, t, s) {
    const w = swell(t, 2.5, 0.65);
    clear(p);
    p[DY] = -0.035 * w; p[DX + 2] = 0.1 * w;
    set(p, B.hips, -0.5 * w); set(p, B.chest, -0.5 * w); set(p, B.head, -0.25 * w);
    footTo(p, s, 1, s.hip + 0.01, ANKLE, 0); footTo(p, s, -1, s.hip + 0.01, ANKLE + 0.02 * w, 0.14 * w, -0.25 * w);
    handTo(p, s, 1, mix(0.24, -0.03, w), mix(0.82, 1.0, w), mix(-0.05, -0.23, w), 1, -0.3, 0.1);
    arm(p, -1, -0.45 * w, 0.16 + 0.75 * w, 0.25 + 0.3 * w); p[SMILE] = 1; p[SHUT] = ramp(0.5, 1, w);
  } },
  shrug: { title: 'Shrug', ms: 1900, run(p, t, s) {
    const w = swell(t, 1.9, 0.35);
    for (const side of [1, -1]) { arm(p, side, 0.12, mix(0.13, 0.42, w), mix(0.25, 1.35, w), mix(0, -0.95, w)); set(p, side > 0 ? B.handR : B.handL, -0.35 * w, side * -1.0 * w, 0); }
    add(p, B.head, -0.03 * w, 0, 0.2 * w); add(p, B.chest, 0.06 * w); p[DY] += 0.012 * w; p[BROW] = w * 1.3;
  } },
  laugh: { title: 'Laugh', ms: 2900, run(p, t, s) {
    const shake = sin(t * 21) * 0.5 + 0.5, back = ramp(0, 0.4, t) * (0.75 + 0.25 * sin(t * 2.4));
    add(p, B.chest, 0.2 * back + shake * 0.05); add(p, B.head, 0.26 * back + shake * 0.03); p[DY] -= shake * 0.012;
    for (const side of [1, -1]) handTo(p, s, side, 0.07, 1.0 + shake * 0.012, -0.2, 1, -0.4, 0.3);
    p[SMILE] = 1; p[OPEN] = 0.6 + shake * 0.35; p[SHUT] = 1;
  } },
  sit: { title: 'Sit down', ms: 4000, loop: true, full: true, run(p, t, s) {
    const breath = sin(t * 1.8);
    clear(p);
    p[DY] = -0.705; p[DX + 2] = 0.06;
    set(p, B.hips, 0.1); set(p, B.chest, -0.16 + breath * 0.016, s.lookYaw * 0.2); set(p, B.head, 0.02 + s.lookPitch * 0.7, s.lookYaw * 0.6 + s.glance * 0.7);
    footTo(p, s, 1, -0.1, 0.085, -0.24, 0, 2.2, 0.55); footTo(p, s, -1, -0.12, 0.075, -0.34, 0, 2.2, 0.55);
    for (const side of [1, -1]) handTo(p, s, side, 0.27, 0.975, -0.2, 0.9, -0.2, 0.7);
  } },
  flex: { title: 'Flex', ms: 2800, run(p, t, s) {
    const w = ramp(0, 0.35, t), pump = sin(t * 6.6) * 0.5 + 0.5, turn = mix(-1, 1, ramp(1.25, 1.65, t));
    for (const side of [1, -1]) { arm(p, side, 0.05, 1.5 * w, 0.15, 0, (1.75 + pump * 0.3) * w); set(p, side > 0 ? B.handR : B.handL, 0, 0, side * 0.5 * w); }
    add(p, B.chest, 0.1, turn * 0.24, 0); add(p, B.head, 0, turn * 0.5, 0); p[SMILE] = 1; p[BROW] = pump;
  } },
  dance: { title: 'Two-step', ms: 4000, loop: true, full: true, dance: true, run(p, t, s) {
    // Step to one side, touch, step back. Shoulders and arms roll against the hips.
    const b = s.beat, at = b % 2, right = at < 1, move = right ? ramp(0.05, 0.6, at) : 1 - ramp(0.05, 0.6, at - 1), x = (move - 0.5) * 0.3, down1 = 0.5 + 0.5 * cos(b * PI * 2), sway = sin(b * PI);
    const swing = up => up * sin(PI * clamp((at % 1) / 0.6, 0, 1)) * 0.09;
    clear(p);
    p[DX] = x; p[DY] = -0.035 - down1 * 0.055;
    set(p, B.hips, -0.05, sway * 0.22, -sway * 0.08); set(p, B.chest, -0.03 - down1 * 0.05, -sway * 0.35, sway * 0.14); set(p, B.head, 0.04 + down1 * 0.13, sway * 0.12, -sway * 0.12);
    const lead = right ? 1 : -1, lateR = right ? move : ramp(0.0, 0.35, move), lateL = right ? 1 - ramp(0.0, 0.35, 1 - move) : move;
    footTo(p, s, 1, 0.13 + (lateR - 0.5) * 0.3, ANKLE + (lead > 0 ? swing(1) : 0), -0.02, 0, 0.35);
    footTo(p, s, -1, 0.13 - (lateL - 0.5) * 0.3, ANKLE + (lead < 0 ? swing(1) : 0), 0.02, 0, 0.35);
    for (const side of [1, -1]) arm(p, side, 0.55 + side * sway * 0.5, 0.36 + down1 * 0.12, 1.45 + side * sway * 0.35, 0.3);
    p[SMILE] = 1; p[OPEN] = b % 8 > 6.5 ? 0.4 : 0;
  } },
  dance2: { title: 'Marquee', ms: 8000, loop: true, full: true, dance: true, run(p, t, s) {
    // Arms sweep like a sign being switched on, one side after the other; a full spin at the end of every second bar.
    const b = s.beat, half = Math.floor(b / 2) % 2 ? -1 : 1, k = ramp(0, 0.45, (b % 2) / 2), pulse = 0.5 + 0.5 * cos(b * PI * 2), bar = b % 8, spin = bar > 6 ? ramp(6, 7.7, bar) : 0, whirl = sin(spin * PI);
    const up = half * mix(-1, 1, k), hop = whirl * 0.1;
    clear(p);
    p[DY] = -0.045 - pulse * 0.05 + hop; p[DX] = up * 0.045;
    set(p, B.hips, -0.03, 0, -up * 0.13); set(p, B.chest, 0.05, -up * 0.2, up * 0.2); set(p, B.head, 0.14, -up * 0.5 * (1 - whirl), up * 0.1);
    for (const side of [1, -1]) {
      const tap = side === -half ? 1 : 0;
      footTo(p, s, side, mix(0.17, 0.1, whirl), ANKLE + tap * pulse * 0.02 + hop * 1.2, side * whirl * -0.05, tap * -0.3 * (1 - pulse) - whirl * 0.4, 0.4);
    }
    p[B.hips * 3 + 1] = spin * PI * 2;                                     // the legs turn with the hips
    for (const side of [1, -1]) {
      const high = clamp(side * up * 0.5 + 0.5, 0, 1) * (1 - whirl) + whirl * 0.45;
      arm(p, side, mix(0.5, 0.1, high), mix(0.35, 2.45, high), mix(1.5, 0.12, high) + pulse * 0.15, mix(0.6, 0, high));
    }
    p[SMILE] = 1; p[OPEN] = 0.15 + whirl * 0.55; p[BROW] = 0.6;
  } },
  dance3: { title: 'Relay', ms: 8000, loop: true, full: true, dance: true, run(p, t, s) {
    // A machine being tested: every beat clicks into the next position with a tiny shudder.
    const b = s.beat, i = Math.floor(b) % 8, j = (i + 7) % 8, f = b % 1, k = snap(f), shake = sin(f * 38) * Math.exp(-f * 9) * 0.06;
    const at = (list) => mix(list[j], list[i], k) + shake;
    clear(p);
    p[DY] = -0.03 - at([0, 1, 0, 1, 0, 0, 1.6, 0]) * 0.055; p[DX] = at([0, 0.5, 0, -0.5, 0, 0.4, 0, -0.4]) * 0.08;
    set(p, B.hips, -0.03, at([0, 0.35, 0, -0.35, 0, 0.5, 0, -0.5]), 0); set(p, B.chest, 0.02, at([0, -0.55, 0, 0.55, 0.3, -0.3, 0, 0]), at([0, 0, 0.14, 0, -0.14, 0, 0, 0]));
    set(p, B.head, at([0, 0.1, 0, 0.1, 0.25, -0.2, -0.3, 0.1]), at([0.6, 0, -0.6, 0, 0, 0.5, 0, -0.5]), 0);
    stand(p, s, 1.6);
    arm(p, 1, at([0.1, 0.1, 1.45, 0.1, 0.1, 1.45, 0.4, 0.1]), at([1.45, 1.45, 0.1, 0.3, 1.45, 0.1, 0.5, 1.45]), at([0, 0, 0.1, 1.5, 0, 1.45, 1.5, 0]), 0, at([1.5, -1.5, 0, 0, 1.5, 0, 0, -1.5]));
    arm(p, -1, at([0.1, 1.45, 0.1, 0.1, 0.1, 1.45, 0.4, 0.1]), at([1.45, 0.1, 1.45, 0.3, 1.45, 0.1, 0.5, 1.45]), at([0, 1.45, 0, 1.5, 0, 0.1, 1.5, 0]), 0, at([-1.5, 0, 1.5, 0, 1.5, 0, 0, 1.5]));
    p[BROW] = i % 4 === 3 ? 1 : 0;
  } },
};

/** What the kernel can play, for emote wheels and docs: id, title, length, whether it loops, whether it needs the whole body. */
export const EMOTES = Object.entries(MOVES).map(([id, m]) => ({ id, title: m.title, ms: m.ms, loop: !!m.loop, full: !!m.full, dance: !!m.dance }));
export const emoteOf = name => { const id = typeof name === 'string' ? name.slice(name.indexOf(':') + 1) : ''; return added.get(name) ?? added.get(id) ?? (Object.hasOwn(MOVES, id) ? MOVES[id] : null); };

// Moves of modules. run(pose, seconds, s) writes angles into the pose; s.beat counts beats for dances. When two people move together s.role is 0 or 1,
// s.scale the size of this body and s.mate the size of the other one, so that both can work out the same place in the room for their hands.
const added = new Map();
export function defineEmote(id, move) {
  if (typeof move?.run !== 'function' || !(move.ms > 0)) throw new Error(`The emote "${id}" needs ms and a run function.`);
  added.set(id, { title: id, ...move });
  return () => { added.delete(id); };
}
/** The tools those moves are written with. */
export const POSE_KIT = { B, DX, DY, DZ, SMILE, OPEN, BROW, SHUT, ANKLE, clamp, mix, ramp, set, add, arm, leg, handTo, palmTo, footTo, orbit, swell, snap, stand, clear };
