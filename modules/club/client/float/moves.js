// How the regulars of The Float dance, float, land and laugh: poses as pure functions of the beat. Nothing here knows a clock or a page, so the tests can
// lay every dance beside the metronome. kit: app.avatars.pose, the tools of client/kernel/avatars-emotes.js. Lengths are in sizes of a body.
//
// What makes it dancing and not exercise: the weight arrives ON the beat and rests there (`hit`), knees give way with it (`dip`), shoulders and hips
// go against each other, and every dance has one accent that comes only once in four or eight beats.
import { ALONG, TOUCH } from '../../shared/crowd.js';

const { sin, cos, abs, floor, max, exp, PI } = Math, TAU = PI * 2;
const frac = b => b - floor(b);
/** Lowest on the beat, highest between two. */
export const dip = b => 0.5 + 0.5 * cos(b * TAU);

export function createMoves(kit) {
  const { B, DX, DY, DZ, SMILE, OPEN, BROW, SHUT, ANKLE, clamp, mix, ramp, set, add, arm, leg, handTo, palmTo, footTo } = kit;
  /** How high the ankle is when somebody stands on the ball of the foot, the heel up by an angle. */
  const toes = heel => 0.115 * sin(heel) + ANKLE * cos(heel);
  const LIMBS = [[B.armR, B.armL], [B.foreR, B.foreL], [B.handR, B.handL], [B.legR, B.legL], [B.shinR, B.shinL], [B.footR, B.footL]];
  const LEGS = [[B.legR, B.shinR, B.footR], [B.legL, B.shinL, B.footL]], ARMS = [[B.armR, B.foreR, B.handR], [B.armL, B.foreL, B.handL]];
  const kept = new Float32Array(9);
  const both = fn => { fn(1); fn(-1); };

  /** Which entry of a list shows at a beat: it is reached exactly on its beat, on the way during the half beat before. */
  const hit = b => floor(b) + ramp(0.45, 1, frac(b));
  const at = (list, b) => { const v = hit(b), i = floor(v), n = list.length; return mix(list[((i % n) + n) % n], list[(((i + 1) % n) + n) % n], v - i); };
  /** One foot: how far to its side it stands on each beat. It is lifted while it is on its way there, or on the beats marked in `lifts`. */
  function foot(p, s, side, b, out, lifts = null) {
    const n = out.length, i = ((floor(b) % n) + n) % n, goes = lifts ? lifts[i % lifts.length] : out[i] !== out[(i + 1) % n];
    footTo(p, s, side, at(out, b), ANKLE + (goes ? sin(PI * ramp(0.45, 1, frac(b))) * 0.07 : 0), side * -0.015, 0, 0.3);
  }
  /** Draws a limb from how it is towards what fn writes, by w. */
  function toward(p, bones, w, fn) {
    if (w <= 0) return;
    for (let b = 0; b < 3; b++) for (let k = 0; k < 3; k++) kept[b * 3 + k] = p[bones[b] * 3 + k];
    fn();
    for (let b = 0; b < 3; b++) for (let k = 0; k < 3; k++) p[bones[b] * 3 + k] = mix(kept[b * 3 + k], p[bones[b] * 3 + k], w);
  }
  const limb = (list, side) => list[side > 0 ? 0 : 1];

  const LEVER = { R: [1, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0], L: [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 1, 0, 1, 0], side: [1, 1, 1, 1, 1, 1, 1, 1, -1, -1, -1, -1, -1, -1, -1, -1] };
  const MOVES = {
    // ── dances ──
    step(p, b, s) {
      // Step, touch, step, touch. The shoulders roll against the hips, the fingers snap on two and four.
      const d = dip(b), x = at([0.09, 0.11, -0.09, -0.11], b), snap = at([0, 1, 0, 1], b), way = at([1, 1, -1, -1], b);
      p[DX] = x; p[DY] = -0.05 - d * 0.05;
      set(p, B.hips, -0.05, way * 0.14, -way * 0.09); set(p, B.chest, -0.02 - d * 0.05, -way * 0.32, way * 0.13); set(p, B.head, 0.03 + d * 0.13, way * 0.18, -way * 0.1);
      foot(p, s, 1, b, [0.22, 0.22, 0.22, -0.02]); foot(p, s, -1, b, [0.22, -0.02, 0.22, 0.22]);
      both(side => arm(p, side, 0.45 + side * way * 0.28, 0.3 + snap * 0.42, 1.65 - snap * 0.5, 0.25));
      p[SMILE] = 0.8;
    },
    reel(p, b, s) {
      // The forearms wind around each other like the tape on its reels: down on one side for three beats, up on the other, and the fourth is let go.
      const d = dip(b), low = at([0.3, 0.7, 1, 0, 0.3, 0.7, 1, 0], b), way = at([1, 1, 1, 0.6, -1, -1, -1, -0.6], b), open = at([0, 0, 0, 1, 0, 0, 0, 1], b), turn = b * TAU * (Math.floor(b / 4) % 2 ? -1 : 1);
      p[DY] = -0.03 - d * 0.055 - low * 0.07; p[DX] = way * 0.07;
      set(p, B.hips, -0.08 - low * 0.12, way * 0.1, -way * 0.1); set(p, B.chest, -0.05 - low * 0.12 + open * 0.2, way * 0.26, way * 0.06); set(p, B.head, 0.05 + d * 0.1 + open * 0.12, -way * 0.12, way * 0.08);
      foot(p, s, 1, b, [0.18], [false, true]); foot(p, s, -1, b, [0.18], [true, false]);
      both(side => {
        const a = turn + (side > 0 ? 0 : PI);
        handTo(p, s, side, 0.01, 1.08 + sin(a) * 0.085, -0.27 + cos(a) * 0.085, 1, -0.1, 0.15);
        toward(p, limb(ARMS, side), open, () => arm(p, side, 0.25, 2.1 + side * way * 0.35, 0.3));
      });
      p[SMILE] = 0.7 + open * 0.3; p[OPEN] = open * 0.6;
    },
    kick(p, b, s) {
      // One leg flies up on the beat and is back under the body on the next, with the arms against it.
      const d = dip(b), c = ((b % 4) + 4) % 4, up = v => ramp(-0.5, 0, v) * (1 - ramp(0.12, 0.62, v)), right = max(up(c), up(c - 4)), left = up(c - 2), k = right - left, any = max(right, left);
      p[DY] = -0.045 - d * 0.055; p[DX] = -k * 0.06;
      set(p, B.hips, 0.02 + any * 0.12, k * 0.18, k * 0.06); set(p, B.chest, -0.03 - any * 0.05, -k * 0.5, 0); set(p, B.head, 0.05 + d * 0.06, k * 0.2, 0);
      both(side => {
        const w = side > 0 ? right : left;
        footTo(p, s, side, 0.12, toes(any * (1 - w) * 0.25), 0, any * (1 - w) * -0.25, 0.25);
        toward(p, limb(LEGS, side), ramp(0, 0.5, w), () => leg(p, side, 0.5 + 0.75 * w, 0.08, 1.05 * (1 - w) + 0.08, -0.15 - 0.35 * w));
        arm(p, side, 0.55 - side * k * 0.85, 0.35, 1.35 - side * k * 0.3, 0.2);
      });
      p[SMILE] = 1; p[OPEN] = any * 0.25;
    },
    twist(p, b, s) {
      // Feet together, heels one way and shoulders the other, down for four beats and up for four.
      const way = cos(b * PI), low = 0.5 - 0.5 * cos(b / 8 * TAU), d = dip(b);
      p[DY] = -0.06 - low * 0.17 - d * 0.02; p[DX] = way * 0.02;
      set(p, B.hips, -0.1 - low * 0.16, way * 0.62, 0); set(p, B.chest, 0.02, -way * 1.05, way * 0.05); set(p, B.head, 0.08 + low * 0.1, way * 0.4, way * 0.1);
      both(side => { footTo(p, s, side, 0.075, toes(0.22 * max(0, side * way)), -0.02, -0.22 * max(0, side * way), 0.6); arm(p, side, 0.55 + side * way * 0.35, 0.42 + low * 0.15, 1.5, 0.15); });
      p[SMILE] = 1; p[OPEN] = low > 0.8 ? 0.35 : 0.1; p[BROW] = low * 0.6;
    },
    lever(p, b, s) {
      // Like the lever on the tape machine: from the hip up to the stars, four times on one side, then on the other. The free hand rests on the hip.
      const [upR, upL] = [LEVER.R, LEVER.L].map(l => at(l, b)), up = max(upR, upL), side = at(LEVER.side, b), hip = at([1, -1], b) * side, d = dip(b);
      p[DY] = -0.045 - d * 0.045; p[DX] = hip * 0.05;
      set(p, B.hips, -0.04, side * mix(0.25, -0.15, up), -hip * 0.13); set(p, B.chest, 0.06 * up, side * mix(0.4, -0.18, up), hip * 0.14); set(p, B.head, 0.05 + up * 0.22, side * mix(0.1, -0.5, up), 0);
      both(k => {
        const high = k > 0 ? upR : upL;
        footTo(p, s, k, 0.17, toes(0.2 * max(0, -k * hip)), k * -0.015, -0.2 * max(0, -k * hip), 0.3);
        arm(p, k, mix(0.75, 0.25, high), mix(-0.28, 2.5, high), mix(0.35, 0.04, high));
        toward(p, limb(ARMS, k), ramp(0, 1, 0.5 - side * k * 0.5), () => { handTo(p, s, k, 0.225, 0.93, -0.06, 1, 0.1, 0.5); set(p, k > 0 ? B.handR : B.handL, 0); });
      });
      p[SMILE] = 0.6; p[BROW] = up * 0.6;
    },
    spin(p, b, s) {
      // Three slow steps across the floor, a whole turn on one foot, and a stop that everybody sees.
      const c = ((b % 8) + 8) % 8, d = dip(b), turn = ramp(3.6, 6, c), whirl = sin(PI * turn), pose = ramp(5.5, 6, c) * (1 - ramp(7.4, 8, c)), way = at([1, -1, 1, 0, 0, 0, 0, 0], b);
      p[DY] = -0.04 - d * 0.06 + whirl * 0.02 - pose * 0.03; p[DX] = way * 0.1 + pose * 0.05;
      set(p, B.hips, -0.03, way * 0.2 + turn * TAU, -way * 0.12 - pose * 0.12); set(p, B.chest, 0.05 + pose * 0.1, -way * 0.45 * (1 - whirl), way * 0.12 + pose * 0.16); set(p, B.head, 0.06 + d * 0.06 + pose * 0.1, way * 0.25 + pose * 0.45, 0);
      footTo(p, s, 1, 0.1 + max(0, way) * 0.12, toes(whirl * 0.45), 0, -whirl * 0.45, 0.3); footTo(p, s, -1, 0.1 + max(0, -way) * 0.12 + pose * 0.1, toes(whirl * 0.35 + pose * 0.3) + whirl * 0.05, whirl * -0.05, -whirl * 0.35 - pose * 0.3, 0.3);
      both(side => arm(p, side, 0.4 + side * way * 0.35 + whirl * 0.5, mix(0.55, 0.1, whirl) + pose * (side > 0 ? 1.95 : 0.8), mix(0.9, 1.7, whirl) * (1 - pose * 0.85), 0.2));
      p[SMILE] = 0.8; p[OPEN] = pose * 0.35; p[BROW] = pose;
    },
    bounce(p, b, s) {
      // Off the floor between the beats, back on it with the beat, and both arms say so.
      const f = frac(b), up = sin(PI * f), d = dip(b), wave = at([1, 0.2, 1, 0.2, -1, -0.2, -1, -0.2], b);
      p[DY] = up * 0.1 - d * 0.085;
      set(p, B.hips, -0.05 - d * 0.08, 0, wave * 0.05); set(p, B.chest, 0.03 - d * 0.08, wave * 0.2, -wave * 0.06); set(p, B.head, 0.12 - d * 0.1, -wave * 0.1, wave * 0.14);
      both(side => { footTo(p, s, side, 0.13, ANKLE + up * 0.1, 0, -up * 0.45, 0.4); const high = clamp(0.62 + side * wave * 0.42, 0, 1); arm(p, side, 0.3, mix(0.7, 2.55, high), 0.35 + d * 0.5); });
      p[SMILE] = 1; p[OPEN] = 0.4 + 0.3 * up;
    },
    tap(p, b, s) {
      // Arms folded, weight on one leg, and a foot that has decided for itself.
      const d = dip(b), lift = 1 - ramp(0.62, 1, frac(b)) * 1, toe = frac(b) < 0.25 ? ramp(0.02, 0.25, frac(b)) : lift, nod = at([0, 1, 0, 1], b), sway = sin(b / 16 * TAU);
      p[DX] = -0.045 + sway * 0.012; p[DY] = -0.012 - d * 0.008;
      set(p, B.hips, 0, 0.06, 0.07); set(p, B.chest, 0.03, sway * 0.07, -0.07); set(p, B.head, 0.02 - nod * 0.1, sway * 0.22, 0.05);
      footTo(p, s, 1, 0.17, ANKLE, -0.09, 0.42 * toe, 0.2); footTo(p, s, -1, 0.09, ANKLE, 0.03, 0, 0.1);
      handTo(p, s, 1, -0.05, 1.03, -0.215, 1, -0.7, 0.2); handTo(p, s, -1, -0.03, 1.085, -0.24, 1, -0.7, 0.2);
      p[SMILE] = nod * 0.35;
    },
    pair(p, b, s, me) {
      // Both hands in both hands, from one foot to the other. Once in four bars the arms go up, and nobody looks at anything else.
      const sway = cos(b * PI / 2) * (me.side ? -1 : 1), d = dip(b), c = ((b % 16) + 16) % 16, high = ramp(10.8, 12, c) * (1 - ramp(14.8, 16, c)), z = -me.apart / 2 / s.scale;
      p[DX] = sway * 0.07; p[DY] = -0.03 - d * 0.03;
      set(p, B.hips, -0.03, 0, -sway * 0.07); set(p, B.chest, 0.02, 0, sway * 0.06); set(p, B.head, 0.02 + d * 0.03, 0, sway * 0.12);
      both(side => { footTo(p, s, side, 0.11, ANKLE + max(0, -side * sway) * 0.035, 0, 0, 0.2); palmTo(p, s, side, side * mix(0.27, 0.16, high) + sway * 0.05, mix(1.0, 1.62, high), z, 0, 0.2 + high, -1, side * 0.2, -1, -0.2, 0.8, -0.6, 0.1); });
      p[SMILE] = 1; p[SHUT] = 0.12; p[OPEN] = high * 0.3;
    },

    // ── the way to the Drop ──
    wave(p, b, s) {
      // The music thins: arms over the head, slowly from side to side, everybody the same way.
      const way = -cos(b * PI / 2), d = dip(b);
      p[DX] = way * 0.08; p[DY] = -0.02 - d * 0.02;
      set(p, B.hips, -0.02, 0, -way * 0.08); set(p, B.chest, 0.08, 0, -way * 0.12); set(p, B.head, 0.24, 0, -way * 0.06);
      both(side => { footTo(p, s, side, 0.16, toes(0.15 * max(0, -side * way)), 0, -0.15 * max(0, -side * way), 0.25); arm(p, side, 0.2, 2.72 + side * way * 0.36, 0.22, 0); });
      p[SMILE] = 0.6;
    },
    clap(p, b, s) {
      // On two and on four.
      const open = abs(cos(b * PI / 2)), way = at([1, 1, -1, -1], b), d = dip(b);
      p[DX] = way * 0.08; p[DY] = -0.045 - d * 0.035;
      set(p, B.hips, -0.03, 0, -way * 0.06); set(p, B.chest, 0, way * 0.12, way * 0.05); set(p, B.head, 0.1 + (1 - open) * 0.08, 0, -way * 0.06);
      foot(p, s, 1, b, [0.2, 0.2, 0.2, 0.02]); foot(p, s, -1, b, [0.2, 0.02, 0.2, 0.2]);
      both(side => { handTo(p, s, side, 0.075 + open * 0.2, 1.27 + open * 0.03, -0.29 + open * 0.05, 1, -0.6, 0.2); set(p, side > 0 ? B.handR : B.handL, 0.35, side * 0.1, side * -0.12); });
      p[SMILE] = 0.9; p[OPEN] = (1 - open) * 0.2;
    },
    pump(p, b, s, me) {
      // The heartbeat: low in the knees, fists that count along, and the arms climb with every bar.
      const c = ((b % 2) + 2) % 2, beat = exp(-c * 3.4) + 0.5 * (c > 0.36 ? exp(-(c - 0.36) * 4) : 0) + ramp(1.6, 2, c), d = dip(b), k = me.k;
      p[DY] = -0.09 - beat * 0.07 - d * 0.025;
      set(p, B.hips, -0.16 - beat * 0.07, 0, 0); set(p, B.chest, -0.06 + k * 0.14 - beat * 0.05, 0, 0); set(p, B.head, 0.1 + k * 0.25 - beat * 0.1, 0, 0);
      both(side => { footTo(p, s, side, 0.19, ANKLE, 0, 0, 0.5); arm(p, side, mix(0.75, 0.35, k) - beat * 0.12, mix(0.35, 2.15, k), mix(1.6, 0.75, k) - beat * 0.35, 0.1); });
      p[SMILE] = 0.5 + k * 0.5; p[OPEN] = k * 0.45 * beat; p[BROW] = k;
    },
    jump(p, b, s) {
      // The last bars: everybody, on every beat, with both hands where the ring is.
      const f = frac(b), up = sin(PI * ramp(0.06, 0.94, f)), d = dip(b);
      p[DY] = up * 0.21 - d * 0.1;
      set(p, B.hips, -0.05 - d * 0.1, 0, 0); set(p, B.chest, 0.08 - d * 0.1, 0, 0); set(p, B.head, 0.28 - d * 0.12, 0, 0);
      both(side => { footTo(p, s, side, 0.13, ANKLE + up * 0.21, up * 0.05, -up * 0.6, 0.4); arm(p, side, 0.15, 2.72 - d * 0.22, 0.12 + d * 0.5); });
      p[SMILE] = 1; p[OPEN] = 0.35 + up * 0.45; p[BROW] = 1;
    },
    hush(p, b, s) {
      // One beat of nothing. Nobody breathes.
      p[DY] = -0.24; p[DZ] = 0.05;
      set(p, B.hips, -0.42); set(p, B.chest, -0.12); set(p, B.head, 0.62);
      both(side => { footTo(p, s, side, 0.15, ANKLE, 0, 0, 0.4); arm(p, side, -0.75, 0.42, 0.4); });
      p[BROW] = 1; p[OPEN] = 0.25;
    },

    // ── and after it ──
    laugh(p, b, s, me) {
      // On their feet again. One holds his belly, one shakes it out of her arms, one has to applaud.
      const kind = me.i % 3, shake = 0.5 + 0.5 * cos(b * TAU * 2), d = dip(b), sway = sin(b * PI / 4);
      p[DY] = -0.04 - shake * 0.02 - d * 0.02; p[DX] = sway * 0.03;
      both(side => footTo(p, s, side, 0.13, ANKLE, 0, 0, 0.25));
      set(p, B.hips, -0.04, 0, sway * 0.03);
      if (kind === 0) { set(p, B.chest, -0.28 + shake * 0.08, sway * 0.1); set(p, B.head, 0.02 + shake * 0.06, sway * 0.2); both(side => handTo(p, s, side, 0.07, 1.0 + shake * 0.012, -0.21, 1, -0.4, 0.3)); }
      else if (kind === 1) { set(p, B.chest, 0.18 + shake * 0.05, sway * 0.25); set(p, B.head, 0.26 + shake * 0.05, sway * 0.4); both(side => arm(p, side, 0.25 + shake * 0.12, 0.75 + side * sway * 0.2, 0.7 + shake * 0.35, -0.5)); }
      else { const open = abs(sin(b * PI)); set(p, B.chest, 0.08, sway * 0.2); set(p, B.head, 0.14, sway * 0.35); both(side => handTo(p, s, side, 0.075 + open * 0.13, 1.2, -0.29, 1, -0.6, 0.2)); }
      p[SMILE] = 1; p[OPEN] = 0.55 + shake * 0.35; p[SHUT] = kind === 1 ? 0.2 : 1;
    },
    air(p, b, s, me) {
      const { since, left, i, held } = me, burst = 1 - ramp(0.7, 2.4, since), t = since, down = ramp(1.6, -1.2, left), low = -left - TOUCH, stands = ramp(-0.22, 0.02, low);
      float(p, s, i, t);
      if (held > 0) (me.role === 'pair' ? hold : ring)(p, s, me, held);
      // The moment itself: arms and legs fly apart, and everybody shouts.
      if (burst > 0) both(side => {
        toward(p, limb(ARMS, side), me.role === 'pair' || me.role === 'edge' ? 0 : burst, () => arm(p, side, 0.1, 2.55 + 0.1 * sin(t * 9 + side), 0.12));
        toward(p, limb(LEGS, side), burst, () => leg(p, side, side * 0.3, 0.2, 0.35 + side * 0.15, -0.6));
      });
      // Down again: feet first, arms out, a little careful. low: seconds since the soles touched.
      if (down > 0) {
        for (const o of [0, 1, 2, 3, 5, 6, 8]) p[o] *= 1 - down;
        p[DY] *= 1 - down; add(p, B.head, -0.3 * down);
        both(side => {
          toward(p, limb(ARMS, side), me.role === 'pair' || me.role === 'edge' ? 0 : down, () => arm(p, side, 0.2, 1.05 + side * 0.12 * sin(t * 2.2), 0.35));
          toward(p, limb(LEGS, side), down, () => leg(p, side, 0.18 + side * 0.08, 0.08, 0.34, -0.3));
        });
        if (stands > 0) {
          const give = low > 0 ? sin(PI * clamp(low / 0.7, 0, 1)) * 0.15 : 0;
          p[DY] = mix(p[DY], -0.03 - give, stands); p[0] = mix(p[0], -give * 1.4, stands);
          both(side => toward(p, limb(LEGS, side), stands, () => footTo(p, s, side, 0.13, ANKLE, side * -0.03, 0, 0.35)));
        }
      }
      if (me.hat) toward(p, ARMS[0], me.grab, () => palmTo(p, s, 1, me.hat[0], me.hat[1] - 0.02, me.hat[2], 0, 1, 0, -1, 0, 0, 0.8, 0.1, 0.1));
      p[SMILE] = 1; p[OPEN] = max(burst * 0.95, 0.15 + 0.2 * down); p[BROW] = burst; p[SHUT] = 0;
    },
    walk(p, b, s) {
      // Two steps a second, like everything here.
      const c = ((b % 2) + 2) % 2, half = 0.35 / s.scale;
      p[DY] = -0.045 - dip(b) * 0.02;
      set(p, B.hips, -0.03, cos(c * PI) * 0.12, 0); set(p, B.chest, -0.02, -cos(c * PI) * 0.22, 0); set(p, B.head, 0.04 + dip(b) * 0.05, cos(c * PI) * 0.1, 0);
      both(side => {
        const u = (c + (side > 0 ? 0 : 1)) % 2, stance = u < 1, k = ramp(0, 1, u - 1), pitch = stance ? 0.25 * (1 - ramp(0, 0.2, u)) - 0.45 * ramp(0.7, 1, u) : mix(-0.45, 0.25, k);
        footTo(p, s, side, 0.075, (pitch < 0 ? toes(-pitch) : ANKLE + 0.065 * sin(pitch)) + (stance ? 0 : sin(PI * k) * 0.07), stance ? mix(-half, half, u) : mix(half, -half, k), pitch, 0.1);
        arm(p, side, -side * cos(c * PI) * 0.4, 0.14, 0.35);
      });
      p[SMILE] = 0.5;
    },
    sit(p, b, s) {
      // On the bench, with a foot that is still on the floor.
      const d = dip(b), nod = at([0, 1, 0, 1], b), sway = sin(b / 16 * TAU);
      p[DY] = -0.35;
      set(p, B.hips, 0.12); set(p, B.chest, -0.04, sway * 0.12); set(p, B.head, 0.02 - nod * 0.1, sway * 0.3, 0.04);
      footTo(p, s, 1, 0.13, ANKLE, -0.38, 0.3 * (1 - ramp(0.55, 1, frac(b))) * ramp(0, 0.2, frac(b)), 0.12, 1); footTo(p, s, -1, 0.12, ANKLE, -0.34, 0, 0.12, 1);
      handTo(p, s, 1, 0.13, 0.955 + d * 0.012, -0.24, 0.7, -0.5, 0.5); handTo(p, s, -1, 0.34, 1.12, 0.1, 0.6, -0.2, 0.7);
      p[SMILE] = 0.5;
    },
    sway(p, b, s, me) {
      // For whoever wants less movement on the screen: everybody only shifts their weight, once in four beats.
      const way = sin(b * PI / 2);
      p[DX] = way * 0.035; p[DY] = -0.012;
      set(p, B.hips, 0, 0, -way * 0.03); set(p, B.chest, 0, way * 0.05, way * 0.02); set(p, B.head, 0.02, 0, -way * 0.03);
      both(side => { footTo(p, s, side, 0.11, ANKLE, 0, 0, 0.15); arm(p, side, 0.1 + side * way * 0.05, 0.16, 0.35 + me.k * 0.6); });
      p[SMILE] = 0.7;
    },
  };

  // ── ways to weigh nothing ──
  const AIRS = {
    2(p, s, t) {                                                           // arms folded, and the foot goes on
      set(p, B.hips, 0.04); set(p, B.chest, 0.02); set(p, B.head, 0.1 + 0.05 * sin(t * 0.8), 0.25 * sin(t * 0.5));
      handTo(p, s, 1, -0.05, 1.03, -0.215, 1, -0.7, 0.2); handTo(p, s, -1, -0.03, 1.085, -0.24, 1, -0.7, 0.2);
      leg(p, 1, 0.14, 0.06, 0.2, 0.25 * cos(t * TAU * 2)); leg(p, -1, 0.02, -0.02, 0.1, -0.3);
    },
    8(p, s, t) {                                                           // swims, because nobody has told him that it does not help
      const c = 0.5 - 0.5 * cos(t * 1.9);
      set(p, B.hips, -0.55); set(p, B.chest, -0.1); set(p, B.head, 0.6);
      both(side => { arm(p, side, mix(2.6, 0.9, c), 0.25 + sin(c * PI) * 0.9, 0.25 + sin(c * PI) * 0.5); leg(p, side, 0.15 + (1 - c) * 0.7, 0.12 + (1 - c) * 0.35, 0.15 + (1 - c) * 1.3, -0.6); });
    },
    9(p, s, t) {                                                           // lies back with both hands behind the head
      set(p, B.hips, 0.75 + sin(t * 0.7) * 0.06); set(p, B.chest, -0.1); set(p, B.head, -0.25);
      both(side => { arm(p, side, 2.25, 0.75, 2.1, 0.2); leg(p, side, 0.12 + side * 0.03, side > 0 ? -0.12 : -0.02, 0.18, -0.4); });
    },
    10(p, s, t) {                                                          // makes herself small, to turn faster
      const open = 0.5 + 0.5 * sin(t * 0.8);
      set(p, B.hips, -0.35 * (1 - open)); set(p, B.chest, -0.35 * (1 - open)); set(p, B.head, -0.2 + open * 0.3);
      both(side => { arm(p, side, 0.9, 0.35 + open * 0.8, 1.1 - open * 0.5); leg(p, side, 1.5 - open * 0.9, 0.12, 2.0 - open * 1.1, -0.4); });
    },
  };
  function float(p, s, i, t) {
    if (AIRS[i]) { AIRS[i](p, s, t); return; }
    const w = sin(t * 0.8 + i);
    p[DY] = 0.04;
    set(p, B.hips, -0.12 + sin(t * 0.5 + i) * 0.14, 0, sin(t * 0.43 + i) * 0.12); set(p, B.chest, -0.04, sin(t * 0.6 + i) * 0.2, 0); set(p, B.head, 0.12, sin(t * 0.37 + i * 2) * 0.5, 0);
    both(side => { arm(p, side, 0.4 + side * w * 0.2, 1.05 + w * 0.2, 0.6 - side * w * 0.2, 0.2); leg(p, side, 0.4 + side * (0.24 + w * 0.12), 0.14, 0.85 + side * 0.25, -0.5); });
  }
  /** The ring of hands. me.hands: where the two hands are in the room, as this body sees it: right x y z, left x y z. */
  function ring(p, s, me, w) {
    const t = me.since;
    for (let o = 0; o < 9; o++) p[o] *= 1 - w;
    p[B.head * 3] += w * (0.35 + sin(t * 0.5 + me.i) * 0.08); p[B.head * 3 + 1] += w * sin(t * 0.7 + me.i * 1.3) * 0.5;
    p[B.chest * 3] += w * 0.12;
    both(side => {
      const o = side > 0 ? 0 : 3;
      toward(p, limb(ARMS, side), w, () => palmTo(p, s, side, me.hands[o], me.hands[o + 1], me.hands[o + 2], side, 0.1, -0.35, 0, side, 0.1, 0.5, -0.8, 0.3));
      toward(p, limb(LEGS, side), w, () => leg(p, side, -0.05 + side * 0.22 * sin(t * 1.7 + me.i), 0.1, 0.3 + 0.2 * sin(t * 1.7 + me.i + side), -0.6));
    });
  }
  /** The two: both hands, legs that trail behind. */
  function hold(p, s, me) {
    const z = -me.apart / 2 / s.scale;
    for (let o = 0; o < 9; o++) p[o] = 0;
    p[B.head * 3] = 0.06; p[B.head * 3 + 2] = 0.12 * sin(me.since * 0.8) * (me.side ? -1 : 1);
    both(side => palmTo(p, s, side, side * 0.29, 1.12, z, 0, 0.2, -1, side * 0.2, -1, -0.2, 0.8, -0.6, 0.1));
  }

  /** Right becomes left. */
  function mirror(p) {
    for (const [r, l] of LIMBS) for (let k = 0; k < 3; k++) { const v = p[r * 3 + k]; p[r * 3 + k] = k ? -p[l * 3 + k] : p[l * 3 + k]; p[l * 3 + k] = k ? -v : v; }
    for (const b of [B.hips, B.chest, B.head]) { p[b * 3 + 1] = -p[b * 3 + 1]; p[b * 3 + 2] = -p[b * 3 + 2]; }
    p[DX] = -p[DX];
  }

  /** Somebody jumped beside them: the same jump, off the floor exactly on the beat u = 0. */
  function hop(p, u, s) {
    const f = clamp(u / 0.86, 0, 1), up = 4 * f * (1 - f), crouch = u < 0 ? ramp(-0.3, -0.04, u) * (1 - ramp(-0.04, 0.02, u)) : ramp(0.8, 0.9, u) * (1 - ramp(0.9, 1.25, u));
    p[DY] = up * 0.42 - crouch * 0.17;
    set(p, B.hips, -0.08 - crouch * 0.2); set(p, B.chest, 0.05 - crouch * 0.12); set(p, B.head, 0.12);
    both(side => { footTo(p, s, side, 0.13, ANKLE + up * 0.46, side * -0.05, -up * 0.6, 0.35); arm(p, side, 0.2 - crouch * 0.6, 0.45 + up * 1.35, 0.6); });
    p[SMILE] = 1; p[OPEN] = 0.3 + up * 0.5; p[BROW] = 1;
  }

  const other = new Float32Array(80), TURNS = [B.hips * 3 + 1];
  function write(act, p, me, s, swap) {
    p.fill(0);
    (me.calm && act !== 'air' && act !== 'walk' && act !== 'sit' ? MOVES.sway : MOVES[act])(p, me.beat, s, me);
    if (swap && ALONG.has(act) && act !== 'pair') mirror(p);
  }
  function blend(p, from, w) {
    for (const o of TURNS) from[o] -= Math.round((from[o] - p[o]) / TAU) * TAU;                    // after a whole turn one looks the same way again
    for (let o = 0; o < p.length; o++) p[o] = mix(from[o], p[o], w);
  }

  return {
    names: Object.keys(MOVES),
    /**
     * The pose of a moment into p. me: what placeOf() says, and i, side, role, apart, calm, hands, hat, grab, and what happens around it:
     * hop (the beat of an answering jump, -1 for none), full (0..1, the ring is nearly full), look and nod (where the head turns, radians), swap (the other way round).
     */
    pose(p, me, s) {
      const from = other.subarray(0, p.length);
      write(me.act, p, me, s, me.swap);
      if (me.blend < 1) { write(me.was, from, me, s, me.swap); blend(p, from, me.blend); }
      if (me.act === 'air' || me.calm) { p[B.head * 3 + 1] += me.look * 0.7; p[B.head * 3] += me.nod * 0.8; return; }
      const cheers = me.full * (ALONG.has(me.act) && me.role !== 'pair' && me.role !== 'edge' ? ramp(-0.4, 0, ((me.beat + 0.4) % 4) - 0.4) * (1 - ramp(1.6, 2.2, me.beat % 4)) : 0);
      if (cheers > 0) { both(side => toward(p, limb(ARMS, side), cheers, () => arm(p, side, 0.15, 2.62, 0.18 + dip(me.beat) * 0.3))); p[OPEN] = max(p[OPEN], cheers * 0.6); }
      const u = me.beat - me.hop;
      if (me.hop >= 0 && u > -0.4 && u < 1.4) { from.fill(0); hop(from, u, s); blend(from, p, ramp(-0.4, -0.15, u) * (1 - ramp(1, 1.4, u))); p.set(from); }
      p[B.chest * 3 + 1] += me.look * 0.22; p[B.head * 3 + 1] = clamp(p[B.head * 3 + 1] * (1 - Math.min(1, abs(me.look) * 2) * 0.6) + me.look * 0.75, -1.5, 1.5); p[B.head * 3] += me.nod * 0.7;
    },
    mirror,
  };
}
