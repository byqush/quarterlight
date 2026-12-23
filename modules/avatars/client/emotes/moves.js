// Twelve moves beside those of the kernel: eight for one person, four for two. Each writes one pose for one moment, see defineEmote in the kernel.
// Lengths are in sizes of a body 1.8 m tall. Two people do share one room though: their hands are placed in metres, divided by s.scale.
import { EMOTES, GAP } from '../../shared/emotes.js';

const { sin, cos, abs, min, max, floor, exp, PI } = Math;
const TAU = PI * 2;

/** Seconds at which hands touch, for the sounds. The kernel's clap meets every PI / 9.7 seconds. */
export const CLAP_EVERY = PI / 9.7;
export const FIVE_AT = 0.86;
/** The coin: when it leaves the thumb, when it is caught, when the hand slaps it down, and how high it flies above the hand. */
export const COIN = { up: 0.62, down: 1.52, slap: 1.95, show: 2.3, high: 1.15 };

export function registerMoves(app) {
  const { B, DX, DY, DZ, SMILE, OPEN, BROW, SHUT, ANKLE, clamp, mix, ramp, set, add, arm, leg, palmTo, footTo, orbit, swell, clear } = app.avatars.pose;
  const LEGS = [[B.legR, B.shinR, B.footR], [B.legL, B.shinL, B.footL]], kept = new Float32Array(9), from = new Float32Array(9);
  /** A smooth hill between a and b, 0 outside. */
  const hill = (a, b, v) => (v <= a || v >= b ? 0 : sin(PI * (v - a) / (b - a)) ** 2);
  const both = fn => { fn(1); fn(-1); };

  /** Draws one leg from where footTo put it towards given angles: for legs that leave the ground. */
  function liftLeg(p, side, w, forward, out, knee, toe) {
    if (w <= 0) return;
    const bones = LEGS[side > 0 ? 0 : 1];
    for (let b = 0; b < 3; b++) for (let k = 0; k < 3; k++) kept[b * 3 + k] = p[bones[b] * 3 + k];
    leg(p, side, forward, out, knee, toe);
    for (let b = 0; b < 3; b++) for (let k = 0; k < 3; k++) p[bones[b] * 3 + k] = mix(kept[b * 3 + k], p[bones[b] * 3 + k], w);
  }
  /** Remembers how an arm hangs right now; easeArm then comes from there to what was written since. */
  const ARMS = [[B.armR, B.foreR, B.handR], [B.armL, B.foreL, B.handL]];
  function keepArm(p, side) { const bones = ARMS[side > 0 ? 0 : 1]; for (let b = 0; b < 3; b++) for (let k = 0; k < 3; k++) from[b * 3 + k] = p[bones[b] * 3 + k]; }
  function easeArm(p, side, w) { const bones = ARMS[side > 0 ? 0 : 1]; for (let b = 0; b < 3; b++) for (let k = 0; k < 3; k++) p[bones[b] * 3 + k] = mix(from[b * 3 + k], p[bones[b] * 3 + k], w); }

  const moves = {
    // ── say it ──
    come: { run(p, t, s) {
      // The forearm scoops the air three times, palm up, and the head helps.
      const w = swell(t, 2.6, 0.35), scoop = (0.5 - 0.5 * cos(max(0, t - 0.3) * TAU / 0.66)) * w, a = scoop * 1.75;
      keepArm(p, 1);
      palmTo(p, s, 1, mix(0.27, 0.2, scoop), mix(1.12, 1.3, scoop), mix(-0.47, -0.27, scoop), -0.12, sin(a) - 0.1, -cos(a), 0, cos(a), sin(a), 0.75, -0.6, 0.3);
      easeArm(p, 1, w);
      add(p, B.chest, 0.05 * scoop, 0.1 * w); add(p, B.head, 0.1 * scoop - 0.03, -0.1 * w, -0.1 * w);
      p[SMILE] = 1; p[BROW] = scoop * 0.9; p[OPEN] = scoop * 0.25;
    } },
    think: { run(p, t, s) {
      // One arm across the belly carries the other, whose finger taps the chin. Now and then the eyes go up for an answer.
      const w = ramp(0, 0.4, t), slow = sin(t * TAU / 4), up = ramp(0.1, 0.7, slow), tap = max(0, sin(t * TAU / 0.5)) * (1 - up);
      add(p, B.chest, 0.02, 0.05 * slow, 0.03); add(p, B.head, mix(-0.08, 0.2, up) * w, mix(-0.12, 0.22, up) * w, mix(0.06, -0.1, up) * w);
      keepArm(p, -1);
      palmTo(p, s, -1, 0.1, 1.045, -0.215, 1, 0.12, 0.05, 0, 0.1, 1, 0.7, -0.7, -0.1);
      easeArm(p, -1, w);
      keepArm(p, 1);
      palmTo(p, s, 1, 0.055, 1.325 + tap * 0.012, -0.235, -0.5, 0.86, -0.02 + tap * 0.12, -0.3, 0.1, 1, 0.5, -1, -0.3);
      easeArm(p, 1, w);
      p[BROW] = mix(0.2, 1.1, up); p[SMILE] = 0.15;
    } },

    // ── act ──
    coin: { run(p, t, s) {
      // Thumb, sky, catch, slap, look. The coin itself is drawn by index.js.
      const w = ramp(0, 0.3, t) * (1 - ramp(2.85, 3.15, t)), dip = hill(0.38, 0.72, t), flick = ramp(0.55, 0.66, t) * (1 - ramp(0.75, 1.05, t)), air = ramp(0.6, 0.8, t) * (1 - ramp(1.32, 1.55, t));
      const grab = hill(1.44, 1.72, t), over = ramp(1.66, COIN.slap, t), slap = hill(COIN.slap - 0.06, COIN.slap + 0.2, t), show = ramp(COIN.slap + 0.12, COIN.show, t);
      add(p, B.chest, -0.02 - 0.05 * grab - 0.05 * slap, 0.1 * (1 - over)); add(p, B.head, air * 0.5 - (over * 0.32 + 0.02) * w, -0.08 * w, 0);
      keepArm(p, -1);
      palmTo(p, s, -1, mix(-0.24, -0.02, over), 1.05 - slap * 0.03, mix(-0.24, -0.29, over), 0.93, 0.05, -0.25, 0, -1, 0.1, 0.8, -0.5, 0.3);
      easeArm(p, -1, ramp(1.45, 1.85, t) * w);
      keepArm(p, 1);
      const x = mix(0.23, mix(0.0, 0.17, show), over), y = 1.13 - dip * 0.07 + flick * 0.1 - grab * 0.07 + over * (hill(1.66, COIN.slap, t) * 0.12 - 0.02) + show * 0.05;
      palmTo(p, s, 1, x, y - slap * 0.03, mix(-0.36, -0.29, over), mix(-0.15, -0.9, over), mix(0.1, 0.1, over), mix(-0.95, -0.35, over), mix(-0.15, 0, over), mix(1, mix(-1, -0.1, show), over), mix(0, mix(0, 0.9, show), over), 0.7, -0.7, 0.4);
      easeArm(p, 1, w);
      p[SMILE] = 0.35 + show * 0.65; p[BROW] = max(air * 0.8, show * 1.2); p[OPEN] = show * 0.35;
    } },
    flip: { full: true, run(p, t, s) {
      const load = hill(-0.1, 0.62, t), fly = clamp((t - 0.42) / 0.68, 0, 1), up = 4 * fly * (1 - fly), turn = ramp(0.46, 1.06, t), tuck = hill(0.46, 1.06, t), land = hill(1.0, 1.52, t), proud = ramp(1.2, 1.42, t) * (1 - ramp(1.65, 1.88, t));
      clear(p);
      p[DY] = -load * 0.24 + up * 0.78 - land * 0.24; p[DZ] = -load * 0.02;
      const lean = -load * 0.34 * (1 - fly) - land * 0.36 + proud * 0.06;
      set(p, B.hips, fly > 0 && fly < 1 ? lean + turn * TAU : lean); set(p, B.chest, lean * 0.7 - tuck * 0.3 + proud * 0.12); set(p, B.head, 0.1 * up + proud * 0.12 - tuck * 0.3);
      both(side => { footTo(p, s, side, s.hip * 1.25 + 0.012, ANKLE + up * 0.78, 0, 0, 0.35); liftLeg(p, side, ramp(0, 0.14, fly) * (1 - ramp(0.86, 1, fly)), 0.2 + tuck * 1.75, 0.08, 0.25 + tuck * 1.75, -0.5); });
      const swing = ramp(0.28, 0.5, t), hug = tuck;
      both(side => arm(p, side, mix(mix(-0.95 * load, 2.7, swing), 1.15, max(hug, ramp(0.95, 1.1, t))) * (1 - proud) + proud * 0.15, mix(0.18, 0.25, swing) + proud * 2.2 + land * 0.35, mix(0.3, 0.9, hug) * (1 - proud) + 0.15));
      p[SMILE] = proud; p[OPEN] = max(proud * 0.6, tuck * 0.3); p[BROW] = up; p[SHUT] = 0;
    } },
    pushups: { full: true, run(p, t, s) {
      const low = 0.5 - 0.5 * cos(t * TAU / 1.5), a = mix(0.36, 0.115, low), body = PI / 2 - a, heel = 0.62;
      clear(p);
      const hy = 0.115 + sin(a) * 0.71, hz = heel - cos(a) * 0.71;                 // the hip joints on a straight line from the ankles
      set(p, B.hips, -body); set(p, B.chest, 0.02); set(p, B.head, 0.62 + low * 0.1 + s.lookPitch * 0.3, s.lookYaw * 0.3);
      p[DY] = hy + 0.06 * cos(body) - 0.86; p[DZ] = hz - 0.06 * sin(body);
      both(side => footTo(p, s, side, s.hip + 0.015, 0.115, heel, -1.12, 0.05, 0.1));
      both(side => palmTo(p, s, side, side * (s.shoulder + 0.07), 0.045, -0.41, side * -0.12, 0, -1, 0, -1, 0, 0.8, 0.3, 0.7));
      p[SHUT] = low > 0.75 ? 0.8 : 0; p[BROW] = -0.3 + low * 0.3; p[OPEN] = (1 - low) * 0.35; p[SMILE] = 0.2;
    } },

    // ── dances, all on the beat ──
    kickline: { full: true, dance: true, run(p, t, s) {
      // Knee, touch, kick, touch, on one leg and then on the other, arms out as if there were a friend on each side.
      const b = s.beat % 8, side = floor(b / 4) ? -1 : 1, i = floor(b % 4), f = b % 1, up = i % 2 ? 0 : sin(PI * f) ** 2, kick = i === 2, hop = abs(sin(PI * b)), sway = sin(b * PI / 4 + PI / 4);
      clear(p);
      p[DY] = -0.045 + hop * 0.075; p[DX] = -side * 0.03 * up;
      set(p, B.hips, up * (kick ? 0.12 : 0.03), 0, side * up * 0.06); set(p, B.chest, up * (kick ? 0.02 : -0.03), side * up * -0.12, -side * up * 0.05); set(p, B.head, 0.05 - hop * 0.05, sway * 0.22, sway * 0.07);
      both(q => {
        footTo(p, s, q, s.hip * 1.15 + 0.01, ANKLE + (q === side ? up * 0.05 : 0) + hop * 0.05, 0, -hop * 0.35, 0.2);
        if (q === side) liftLeg(p, q, up, kick ? 1.62 : 1.45, kick ? 0.02 : 0.1, kick ? 0.06 : 1.7, kick ? -0.55 : -0.6);
        arm(p, q, 0.12, 1.38 + hop * 0.1 + q * sway * 0.07, 0.34, 0.2, 0.22);
      });
      p[SMILE] = 1; p[OPEN] = kick ? up * 0.7 : 0.15; p[BROW] = kick ? up : 0.2;
    } },
    conveyor: { full: true, dance: true, run(p, t, s) {
      // Something small and heavy rides from one hand over both shoulders into the other hand, and back again.
      const b = s.beat % 8, back = b >= 4, k = ramp(0.1, 3.7, b % 4) * 0.55 + clamp((b % 4) / 4, 0, 1) * 0.45, u = (back ? 1 - k : k) * 2.5 - 1.25, pulse = 0.5 + 0.5 * cos(b * TAU);
      const at = x => exp(-(((u - x) / 0.34) ** 2));
      clear(p);
      p[DX] = u * 0.075; p[DY] = -0.055 - pulse * 0.035 - at(0) * 0.03;
      set(p, B.hips, -0.03, 0, u * 0.05); set(p, B.chest, 0.02 - at(0) * 0.16, -u * 0.14, u * 0.09); set(p, B.head, 0.02 - at(0) * 0.12, -u * 0.55, -u * 0.06);
      both(q => {
        footTo(p, s, q, 0.17, ANKLE + (q * u < -0.3 ? pulse * 0.02 : 0), q * 0.02, q * u < -0.3 ? -0.25 * pulse : 0, 0.4);
        // the joint under the load sinks, the one before it rises
        const shoulder = at(q * 0.3), elbow = at(q * 0.65), wrist = at(q * 1.0);
        arm(p, q, 0.08, 1.42 + shoulder * 0.32 + elbow * 0.26 - wrist * 0.22, 0.05, 0, -0.1 - elbow * 0.95 + wrist * 0.75 + shoulder * 0.25);
        set(p, q > 0 ? B.handR : B.handL, 0, 0, q * (0.1 - wrist * 0.95 + at(q * 1.3) * 0.9 + elbow * 0.35));
      });
      p[SMILE] = 0.7; p[BROW] = 0.35 + at(0) * 0.6; p[OPEN] = at(0) * 0.2;
    } },
    lamplighter: { full: true, dance: true, run(p, t, s) {
      // Four beats up the ladder, one to turn the tap, one for the light, two to slide back down.
      const b = s.beat % 8, i = floor(b), f = b % 1, climb = b < 4 ? 1 : 0, go = ramp(0, 0.55, f), side = i % 2 ? -1 : 1;
      const rise = b < 4 ? (i + go) / 4 : 1 - ramp(6, 7.6, b), reachUp = ramp(3.7, 4.2, b) * (1 - ramp(5.9, 6.5, b)), light = ramp(4.95, 5.12, b) * (1 - ramp(5.8, 6.3, b)), slide = hill(5.9, 8, b), twist = b > 4 && b < 5 ? sin(f * TAU) : 0, shimmy = slide * sin(b * TAU);
      clear(p);
      p[DY] = mix(-0.2, 0.0, rise) - light * 0.03 + hill(4.9, 5.5, b) * 0.09; p[DX] = climb * side * -0.03 * hill(0, 1, f) + shimmy * 0.03;
      set(p, B.hips, mix(-0.2, 0, rise), shimmy * 0.12, 0); set(p, B.chest, mix(-0.1, 0.08, rise) + light * 0.05, climb * side * 0.12 * hill(0, 1, f) + shimmy * 0.25, climb * side * 0.07 * hill(0, 1, f)); set(p, B.head, mix(0.32, 0.3, rise) * (1 - slide * 0.7), 0, twist * 0.08);
      both(q => {
        const hopping = hill(4.9, 5.5, b) * 0.09, step = climb && q === -side ? hill(0, 0.9, f) : 0;
        footTo(p, s, q, 0.13 + light * 0.05 + slide * 0.05, ANKLE + step * 0.2 + hopping, -step * 0.16, -step * 0.2 - rise * (1 - rise) * 0.4, 0.4 + slide * 0.4);
        // each hand moves up a rung on its own beat and pulls down on the other
        const own = (q > 0 ? b : b + 1) % 2, grip = own < 0.55 ? ramp(0, 0.55, own) : 1 - (own - 0.55) / 1.45, hx = q * mix(0.13, 0.24, light), hy = mix(1.32, 1.68, grip);
        const up = mix(hy, 1.66 + (q > 0 ? 0.03 : -0.02) + twist * q * 0.03, reachUp), low = slide;
        palmTo(p, s, q, mix(hx + q * light * 0.22, q * (0.3 + shimmy * q * 0.04), low), mix(up, 1.0 + shimmy * q * 0.08, low) + p[DY] * 0.6, mix(-0.24 + light * 0.1, -0.24, low),
          q * (light * 0.6 - twist * 0.4 + low * 0.3), 1 - low * 0.8, -low * 0.8 - 0.05, -q * low * 0.1, low * -1, -1 + low, 0.9, -0.6, 0.1);
      });
      p[SMILE] = max(0.4, light, slide); p[OPEN] = light * 0.8; p[BROW] = max(reachUp * 0.7, light * 1.3);
    } },

    // ── for two. Each stands GAP metres in front of the other; what one places at (x, z) lies for the other at (-x, -GAP - z). ──
    highfive: { full: true, run(p, t, s) {
      const k = 1 / s.scale, wind = ramp(0, 0.5, t) * (1 - ramp(0.62, FIVE_AT, t)), hit = ramp(0.62, FIVE_AT, t), hold = 1 - ramp(1.0, 1.3, t), touch = hit * hold, joy = ramp(1.0, 1.3, t) * (1 - ramp(1.7, 2.05, t));
      clear(p);
      // Both also lean to their own left: the hands meet beside the heads, not in a face.
      const near = touch * 0.2 + wind * -0.03;
      p[DZ] = -near * k; p[DY] = -0.02 - wind * 0.05 + touch * 0.035 - joy * 0.02; p[DX] = -0.11 * touch * k;
      set(p, B.hips, touch * -0.05 + wind * 0.05, touch * 0.12 - wind * 0.2); set(p, B.chest, wind * 0.1 - touch * 0.06, touch * 0.28 - wind * 0.35); set(p, B.head, 0.08 * (wind + touch) * (s.mate > s.scale ? 1.6 : 0.6), wind * 0.45 - touch * 0.34);
      footTo(p, s, 1, s.hip * 1.1 + 0.01 - 0.09 * touch * k, ANKLE + hill(0.55, 0.95, t) * 0.05 + hill(1.05, 1.45, t) * 0.03, -near * k * 1.25, 0, 0.1);
      footTo(p, s, -1, s.hip * 1.1 + 0.03, ANKLE + touch * 0.03, near * k * 0.15, -touch * 0.4, 0.2);
      arm(p, -1, -0.1 - touch * 0.25, 0.2 + touch * 0.15 + joy * 0.2, 0.35 + joy * 1.2);
      // up beside the head, forward until the palms meet in the middle, then the hand flies off
      arm(p, 1, 0.12 + joy * 0.35, 0.18 + joy * 0.35, 0.3 + joy * 1.5);
      keepArm(p, 1);
      const high = 1.66 * min(s.scale, s.mate) * k, wz = -0.02, cz = -(GAP / 2 - 0.021) * k;
      palmTo(p, s, 1, mix(0.32, 0, hit), mix(1.55, high, hit), mix(wz, cz, hit), mix(0.2, 0, hit), 1, mix(0.25, -0.02, hit), 0, 0, -1, 1, -0.5, 0.35);
      easeArm(p, 1, max(ramp(0.05, 0.5, t) * hold, 0));
      p[SMILE] = 1; p[OPEN] = max(touch, joy) * 0.6; p[BROW] = wind + joy * 0.8;
    } },
    handshake: { full: true, run(p, t, s) {
      const k = 1 / s.scale, w = ramp(0.1, 0.62, t) * (1 - ramp(2.35, 2.8, t)), pump = sin(clamp((t - 0.75) / 1.5, 0, 1) * TAU * 3) * hill(0.6, 2.4, t) ** 0.5, nod = hill(0.7, 1.4, t);
      clear(p);
      p[DZ] = -0.13 * w * k; p[DY] = -0.012 - 0.015 * w;
      set(p, B.hips, -0.07 * w, 0.08 * w); set(p, B.chest, -0.06 * w - nod * 0.05, 0.16 * w); set(p, B.head, 0.06 - nod * 0.22 + (s.mate - s.scale) * 0.9, -0.2 * w);
      footTo(p, s, 1, s.hip * 1.1 + 0.01, ANKLE + (hill(0.1, 0.5, t) + hill(2.4, 2.8, t)) * 0.04, -0.2 * w * k); footTo(p, s, -1, s.hip * 1.1 + 0.02, ANKLE, 0.02, 0, 0.2);
      arm(p, -1, 0.03, 0.16, 0.28); arm(p, 1, 0.05, 0.15, 0.28);
      keepArm(p, 1);
      // Right hand in right hand: the palms lie against each other, a little to each side of the middle.
      palmTo(p, s, 1, 0.019 * k, (0.98 * (s.scale + s.mate) / 2 + pump * 0.045) * k, -GAP / 2 * k, 0, 0.1 + pump * 0.12, -1, -1, 0, 0, 0.7, -0.8, 0.5);
      easeArm(p, 1, w);
      p[SMILE] = 1; p[OPEN] = nod * 0.3; p[BROW] = 0.4 + nod * 0.4;
    } },
    hug: { full: true, run(p, t, s) {
      const k = 1 / s.scale, w = ramp(0.35, 1.05, t) * (1 - ramp(2.75, 3.3, t)), open = ramp(0, 0.42, t) * (1 - ramp(0.68, 1.15, t)), sway = sin((t - 1.1) * 2.6) * hill(0.9, 2.9, t), pat = max(0, sin((t - 1.4) * 11)) * hill(1.4, 2.6, t), size = s.mate * k;
      clear(p);
      // Both go to their own left, so heads and shoulders pass each other.
      p[DZ] = -0.335 * w * k; p[DX] = (-0.085 * w) * k; p[DY] = -0.015 - 0.02 * w - max(0, s.scale - s.mate) * 0.35 * w;
      set(p, B.hips, -0.05 * w, 0, 0.03 * w + sway * 0.03); set(p, B.chest, -0.06 * w + open * 0.09, 0, 0.09 * w + sway * 0.03); set(p, B.head, 0.02 - max(0, s.scale - s.mate) * 0.8 * w + max(0, s.mate - s.scale) * 0.8 * w, -0.12 * w, 0.2 * w);
      const step = (hill(0.4, 0.75, t) + hill(2.8, 3.1, t)) * 0.05, late = (hill(0.7, 1.05, t) + hill(3.05, 3.35, t)) * 0.05;
      const first = (ramp(0.4, 0.75, t) * (1 - ramp(2.8, 3.1, t))), second = (ramp(0.7, 1.05, t) * (1 - ramp(3.05, 3.35, t)));
      footTo(p, s, -1, s.hip + 0.02 + 0.09 * k * first, ANKLE + step, -0.31 * k * first); footTo(p, s, 1, s.hip + 0.02 - 0.05 * k * second, ANKLE + late, -0.24 * k * second, 0, 0.2);
      both(q => { arm(p, q, 0.05 + open * 0.42, 0.14 + open * 1.24, 0.22 + open * 0.2, open * 0.5); });
      // The right arm goes over the other's shoulder, the left one under the arm and around the back.
      keepArm(p, 1);
      palmTo(p, s, 1, 0.1 * k, (1.2 + pat * 0.012) * size, (-GAP + 0.335 - 0.15 * s.mate - pat * 0.025) * k, -0.75, -0.45, 0.1, 0.1, 0, 1, 0.9, 0.55, 0);
      easeArm(p, 1, w);
      keepArm(p, -1);
      palmTo(p, s, -1, 0.02 * k, 1.0 * size, (-GAP + 0.335 - 0.14 * s.mate) * k, 0.9, 0.2, 0.1, 0, 0, 1, 0.9, -0.5, 0);
      easeArm(p, -1, w);
      p[SMILE] = 1; p[SHUT] = ramp(0.6, 0.95, w); p[OPEN] = open * 0.35; p[BROW] = open;
    } },
    swing: { full: true, dance: true, run(p, t, s) {
      // Sixteen beats: rock, half a circle, open out to one side, the second one spins home, half a circle back.
      const k = 1 / s.scale, b = s.beat % 16, first = s.role === 0, f = b % 1, i = floor(b), bounce = 0.5 + 0.5 * cos(b * TAU), start = ramp(0, 0.4, t);
      const circle = ramp(4, 7.8, b) * PI + ramp(12, 15.8, b) * PI, rock = hill(-0.3, 1.3, b) + hill(1.7, 3.3, b) + hill(15.7, 17.3, b);
      const out = ramp(7.8, 8.7, b) * (1 - ramp(10, 10.8, b)), whirl = ramp(10.1, 11.9, b), alone = first ? 0 : ramp(9.9, 10.25, b) * (1 - ramp(11.5, 11.95, b)), clapping = first ? ramp(10.1, 10.45, b) * (1 - ramp(11.4, 11.9, b)) : 0;
      const step = i % 2 ? -1 : 1, lift = sin(PI * clamp(f / 0.6, 0, 1)) * 0.055, mirror = first ? 1 : -1, busy = max(clapping, alone);
      clear(p);
      const near = 0.225 - rock * 0.075;
      p[DZ] = -near * k; p[DY] = -0.03 - bounce * 0.045 - out * 0.03;
      const turned = mirror * out * -0.75;                                         // both open towards the same side of the room
      set(p, B.hips, rock * 0.09, turned * 0.75, step * 0.035 * (1 - out)); set(p, B.chest, rock * 0.07 - 0.04, turned * 0.45, -step * 0.06 * (1 - out) - mirror * out * 0.1); set(p, B.head, 0.06 + bounce * 0.05, -turned * 0.35, step * 0.05);
      both(q => {
        const kicks = out * hill(8.6, 9.6, b) * (q === mirror ? 1 : 0);
        footTo(p, s, q, s.hip * 1.1 + 0.02 + out * 0.03, ANKLE + (q === step ? lift : 0) + kicks * 0.1, (-near * 0.8 * k) + (q === step ? 1 : -1) * 0.025 + rock * (q > 0 ? 0.1 : -0.02) - kicks * 0.2, q === step ? -0.2 * sin(PI * f) : 0, 0.3);
      });
      // Hands: my right in your left and the other way round. When they open out, only the pair on the closed side stays together.
      both(q => {
        const x = q * mix(0.21, 0.1, out), y = (1.0 + bounce * 0.025 - out * 0.05) * (s.scale + s.mate) / 2, open = q === mirror ? out : 0;
        palmTo(p, s, q, x * k, (y + (first ? 0.017 : -0.017)) * k, -GAP / 2 * k, -q * 0.12, 0.12, -1, 0, first ? -1 : 1, 0, 0.85, -0.7, 0.35);
        if (open > 0) { keepArm(p, q); arm(p, q, 0.25, 1.5 + bounce * 0.12, 0.25, 0, 0.3); easeArm(p, q, open); }
        if (busy > 0) {
          keepArm(p, q);
          if (first) palmTo(p, s, q, q * (0.03 + 0.12 * abs(sin(PI * b))), 1.18, -near * k - 0.33, 0, 0.75, -0.65, -q, 0, 0, 0.9, -0.7, 0.2);
          else arm(p, q, 0.75, 0.2, 1.75, 0.5);
          easeArm(p, q, busy);
        }
      });
      if (!first) p[B.hips * 3 + 1] += whirl * TAU * (whirl < 1 ? 1 : 0);
      orbit(p, circle, 0, -GAP / 2 * k);
      p[SMILE] = 1; p[OPEN] = max(out, busy) * 0.5 * start; p[BROW] = out * 0.8 + 0.2;
    } },
  };

  for (const def of EMOTES) { const move = moves[def.id.slice(8)]; if (move) app.avatars.emote(def.id, { title: def.title, ms: def.ms, loop: def.loop, ...move }); }
}
