// How people without a name hold themselves: every function writes angles in radians into a POSE and allocates nothing. t is always the clock of the server in
// seconds plus something of their own, so the same person does the same on every screen. Forward is positive for hips, arms and elbows; knees bend back.
export const createPose = () => ({ hipR: 0, hipL: 0, kneeR: 0, kneeL: 0, armR: 0, armL: 0, outR: 0, outL: 0, elbowR: 0, elbowL: 0, head: 0, nod: 0, lean: 0, low: 0, air: false });

const { sin, cos, abs, min, max } = Math;
export const smooth = k => { const t = k < 0 ? 0 : k > 1 ? 1 : k; return t * t * (3 - 2 * t); };
/** 1 between a and b, with soft ends of s seconds. */
export const during = (t, a, b, s = 0.35) => smooth((t - a) / s) * smooth((b - t) / s);
const STRIDE = 4.1;                           // radians of the step for every metre

/** From one pose into the next: k of what is in p, the rest of what it was before. */
export function mix(p, was, k) {
  for (const key in was) if (key !== 'air') p[key] = was[key] + (p[key] - was[key]) * k;
}

/** Standing with nothing to do: breathing, the weight from one leg to the other, a look around. */
export function stand(p, t) {
  const sway = sin(t * 0.55) * 0.5 + sin(t * 0.23 + 1.3) * 0.5;
  p.hipR = 0.03 + sway * 0.04; p.hipL = 0.03 - sway * 0.04; p.kneeR = max(0, sway) * 0.14; p.kneeL = max(0, -sway) * 0.14;
  p.armR = 0.06 + sin(t * 0.8) * 0.03; p.armL = 0.06 + sin(t * 0.8 + 1) * 0.03; p.outR = p.outL = 0.1;
  p.elbowR = 0.22; p.elbowL = 0.22;
  p.head = sin(t * 0.31) * 0.45 * smooth(sin(t * 0.17 + 2) * 2); p.nod = sin(t * 0.43) * 0.06;
  p.lean = sin(t * 1.5) * 0.008; p.low = 0; p.air = false;
}

/** s: metres walked so far, v: metres per second. From 2.2 on it is running. */
export function walk(p, s, v, tall = 1) {
  const a = s * STRIDE / tall * (v > 2.2 ? 0.62 : 1), run = smooth((v - 1.7) / 0.9), k = min(1, v / 1.1) * (0.37 + run * 0.34), step = sin(a);
  p.hipR = step * k + run * 0.12; p.hipL = -step * k + run * 0.12;
  p.kneeR = (0.12 + max(0, cos(a)) * (0.75 + run * 0.75)) * min(1, v); p.kneeL = (0.12 + max(0, -cos(a)) * (0.75 + run * 0.75)) * min(1, v);
  p.armR = -step * k * (0.85 + run * 0.3); p.armL = step * k * (0.85 + run * 0.3); p.outR = p.outL = 0.09 + run * 0.08;
  p.elbowR = p.elbowL = 0.25 + run * 1.15;
  p.head = 0; p.nod = 0.02 - run * 0.06; p.lean = 0.03 + run * 0.17;
  p.low = (1 - abs(cos(a))) * (0.07 * k + run * 0.15) - run * 0.02; p.air = false;
}

/** Forearms on a railing, looking down into the city. */
export function lean(p, t) {
  stand(p, t);
  const more = sin(t * 0.19) * 0.04;
  p.lean = 0.34 + more; p.armR = p.armL = 0.82 - more; p.elbowR = p.elbowL = 0.95; p.outR = p.outL = -0.06;
  p.hipR = -0.1; p.hipL = 0.12; p.kneeL = 0.3; p.nod = 0.06 + sin(t * 0.37) * 0.1;
}

/** The right arm goes up and points; k: how far it is up. down: radians below straight ahead. */
export function point(p, k, down = 0.2, side = 0) {
  p.armR += (1.52 - down - p.armR) * k; p.elbowR += (0.04 - p.elbowR) * k; p.outR += (side - p.outR) * k;
  p.nod += (down * 0.7 - p.nod) * k; p.head += (-side * 0.8 - p.head) * k; p.lean += 0.06 * k;
}

/** Clapping, k: how much. */
export function clap(p, t, k) {
  const beat = abs(sin(t * 9.5));
  p.armR += (0.85 - p.armR) * k; p.armL += (0.85 - p.armL) * k; p.elbowR += (1.25 - p.elbowR) * k; p.elbowL += (1.25 - p.elbowL) * k;
  p.outR += (-0.52 + beat * 0.3 - p.outR) * k; p.outL += (-0.52 + beat * 0.3 - p.outL) * k;
}

/** One arm up in the air, and it waves. */
export function wave(p, t, k) { p.armR += (0.2 - p.armR) * k; p.outR += (2.55 + sin(t * 9) * 0.28 - p.outR) * k; p.elbowR += (0.15 - p.elbowR) * k; }

/** On something 0.42 m high. */
export function sit(p, t, high = 0.42) {
  stand(p, t);
  p.hipR = 1.5; p.hipL = 1.46; p.kneeR = 1.5; p.kneeL = 1.4; p.low = 0.8 - high; p.armR = 0.55; p.armL = 0.5; p.elbowR = p.elbowL = 0.7; p.outR = p.outL = 0.05; p.lean = 0.06;
}

/** Sitting over a board, thinking; turn: 0 to 1 while the hand is out to move a piece. */
export function play(p, t, turn) {
  sit(p, t);
  p.lean = 0.3; p.nod = 0.42; p.armL = 0.55; p.elbowL = 1.75; p.outL = -0.1;
  p.armR += (1.15 - p.armR) * turn; p.elbowR += (0.35 - p.elbowR) * turn; p.lean += 0.1 * turn; p.head = 0;
}

/** Both hands on the bar of a cart. */
export function push(p) { p.armR = p.armL = 0.72; p.elbowR = p.elbowL = 0.62; p.outR = p.outL = 0; p.lean += 0.12; }

/** At a machine: the left hand on the stick, the right one on the button, and all of it goes with the game. */
export function gamble(p, t) {
  const pull = sin(t * 2.3) * 0.5 + sin(t * 3.7 + 1) * 0.5, tap = max(0, sin(t * 11)) * (sin(t * 0.9) > -0.2 ? 1 : 0);
  stand(p, t);
  p.armL = 0.6 + pull * 0.05; p.elbowL = 1.05 - pull * 0.05; p.outL = -0.1 + pull * 0.07; p.armR = 0.6 - tap * 0.05; p.elbowR = 1.0 + tap * 0.12; p.outR = -0.08;
  p.head = pull * 0.06; p.nod = 0.24 + sin(t * 0.7) * 0.03; p.lean = 0.13 + sin(t * 0.6) * 0.03; p.hipR = 0.12; p.hipL = -0.1; p.kneeR = 0.16;
}

/** Both arms up in the air, k: how much. */
export function hurray(p, t, k) {
  const shake = sin(t * 13) * 0.1;
  p.armR += (0.25 - p.armR) * k; p.armL += (0.25 - p.armL) * k; p.outR += (2.65 + shake - p.outR) * k; p.outL += (2.65 - shake - p.outL) * k;
  p.elbowR += (0.2 - p.elbowR) * k; p.elbowL += (0.2 - p.elbowL) * k; p.nod += (-0.2 - p.nod) * k; p.lean += (-0.03 - p.lean) * k;
}

/** Arms folded before the chest. */
export function fold(p) { p.armR = 0.42; p.armL = 0.36; p.elbowR = 1.42; p.elbowL = 1.48; p.outR = p.outL = -0.62; }

/** An umbrella in the right hand. */
export function shelter(p) { p.armR = 0.3; p.elbowR = 1.75; p.outR = -0.02; }

/** Eating noodles from a bowl in the left hand. */
export function eat(p, t) {
  const bite = smooth(sin(t * 2.1) * 1.6);
  p.armL = 0.55; p.elbowL = 1.6; p.outL = -0.25; p.armR = 0.6 + bite * 0.28; p.elbowR = 1.65 + bite * 0.35; p.outR = -0.3; p.nod = 0.3 - bite * 0.1; p.lean = 0.06;
}

/** On a ladder, one hand at the lamp. */
export function mend(p, t) {
  stand(p, t);
  p.head = 0; p.nod = -0.35; p.lean = 0.1; p.hipR = 0.35; p.kneeR = 0.7; p.hipL = 0; p.armL = 1.2; p.elbowL = 0.5; p.armR = 2.35 + sin(t * 5) * 0.07; p.outR = 0.05 + sin(t * 2.5) * 0.08; p.elbowR = 0.3 + sin(t * 5) * 0.15; p.air = true;
}

/** Holding a ladder for somebody and looking up. */
export function steady(p, t) { stand(p, t); p.armR = p.armL = 1.5; p.elbowR = p.elbowL = 0.4; p.outR = p.outL = -0.05; p.lean = 0.12; p.nod = -0.55 + sin(t * 0.4) * 0.2; }

/** Hanging under an open wing, legs behind. */
export function glide(p, t) {
  p.lean = 0; p.low = 0; p.air = true; p.armR = p.armL = 0.5; p.outR = p.outL = 2.1; p.elbowR = p.elbowL = 0.3; p.hipR = -0.16 + sin(t * 2.2) * 0.07; p.hipL = -0.1 - sin(t * 2.2) * 0.07; p.kneeR = 0.3; p.kneeL = 0.22; p.head = sin(t * 0.7) * 0.3; p.nod = -0.45;
}

/** Looks towards a point in the direction dx, dz with as much neck as there is. k: how much of it. */
export function lookAt(p, yaw, dx, dz, k) {
  let a = Math.atan2(-dx, -dz) - yaw;
  a -= Math.round(a / (Math.PI * 2)) * Math.PI * 2;
  if (abs(a) > 2.1) return;                                      // nobody is an owl
  p.head += (max(-1.25, min(1.25, a)) - p.head) * k;
}
