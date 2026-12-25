// The regulars of The Float: who they are, and where each of them is and what they are doing at a moment of the evening. A pure function of the shared
// clock and of the power of the Drop, like the evening itself (drop.js), so every screen shows the same and nobody has to send it.
// How a dance looks stands in client/float/moves.js. People of the house: they never fill the ring and are never counted as players.
import { BAR_MS, BEAT_MS, CYCLE_MS, PLAN, evening, floatBars } from './drop.js';
import { GLOBE, around, inwards } from './defs/float.js';

const DEG = Math.PI / 180, TAU = Math.PI * 2;
const face = (eyes, brows, mouth, more = {}) => ({ eyes, eyeColor: '#3b2417', brows, mouth, marks: 'none', beard: 'none', ...more });
const wear = (style, color, color2) => ({ style, color, color2 });

/**
 * at: metres east and south of the middle of the floor: about three metres from one to the next, and in the middle there is room for one more. own: their dances, two in the groove, one after the thin part, one after the landing.
 * swap: does everything the other way round. hat: a hat of its own, which leaves the head without gravity.
 * The order says who stays when the floor fills up with real people, and who is drawn on a weak machine.
 */
export const REGULARS = [
  { name: 'Lux Moreno', trade: 'Dance teacher', at: [0.1, -2.4], own: ['lever', 'spin', 'kick', 'spin'], recipe: { build: 'slim', height: 1.05, skin: '#a86f45', face: face('sharp', 'raised', 'smirk'), hair: wear('puffs', '#17131c'), top: wear('tank', '#ff4f7b', '#ffd27a'), bottom: wear('wide', '#f5ecdd', '#ff4f7b'), shoes: wear('platforms', '#ffd27a') } },
  { name: 'Dez Abara', trade: 'Baker, up early', at: [2.7, -0.6], own: ['bounce', 'twist', 'bounce', 'kick'], swap: true, hat: '#ff7a3d', recipe: { build: 'round', height: 1.0, skin: '#48291f', face: face('happy', 'thick', 'grin'), hair: wear('buzz', '#17131c'), top: wear('stripes', '#ffd27a', '#d9483b'), bottom: wear('dungarees', '#33466b', '#ffd27a'), shoes: wear('hightops', '#f5ecdd', '#d9483b') } },
  { name: 'Fay Winter', trade: 'Lamp fitter', at: [-6.4, 12.6], role: 'edge', own: ['tap', 'tap', 'tap', 'tap'], recipe: { build: 'medium', height: 0.96, skin: '#f6d0b1', face: face('sleepy', 'thin', 'calm', { marks: 'freckles' }), hair: wear('bob', '#a33a22'), top: wear('sweater', '#2f6f73'), bottom: wear('jeans', '#2a2838'), shoes: wear('boots', '#c98b4a'), outer: wear('denim', '#38a89a', '#ffd27a') } },
  { name: 'Ned Quist', trade: 'Piano mover', at: [2.9, 4.4], role: 'bench', own: ['step', 'step', 'step', 'reel'], recipe: { build: 'strong', height: 1.08, skin: '#dba476', face: face('dot', 'thick', 'smile', { beard: 'full' }), hair: wear('none', '#6f4326'), top: wear('tee', '#f5ecdd', '#38d6c4'), bottom: wear('cargo', '#6a4a3a', '#ffd27a'), shoes: wear('boots', '#2a2838') } },
  { at: [-2.7, -0.2], own: ['reel', 'step', 'twist', 'bounce'], recipe: { build: 'curvy', height: 0.95, skin: '#c68a5c', face: face('wide', 'soft', 'grin'), hair: wear('curls', '#dcae5e'), top: wear('tee', '#6aa8ff', '#f5ecdd'), bottom: wear('skirt', '#ff7a3d', '#ffd27a'), shoes: wear('sneakers', '#f5ecdd', '#6aa8ff') } },
  { at: [-1.5, 3.6], own: ['twist', 'kick', 'reel', 'step'], swap: true, recipe: { build: 'medium', height: 1.03, skin: '#8b5636', face: face('round', 'raised', 'gap', { beard: 'goatee' }), hair: wear('locs', '#4a2c1d'), top: wear('shirt', '#38d6c4', '#1f2a44'), bottom: wear('joggers', '#5b2a3c'), shoes: wear('sneakers', '#ffd27a', '#5b2a3c') } },
  { at: [-5.6, 3.0], role: 'pair', side: 0, own: ['pair', 'pair', 'pair', 'pair'], recipe: { build: 'medium', height: 1.0, skin: '#eab98f', face: face('lash', 'soft', 'smile', { marks: 'blush' }), hair: wear('long', '#2b1d18'), top: wear('long', '#f2efe6', '#ff4f7b'), bottom: wear('skirt', '#7a2440', '#ffd27a'), shoes: wear('loafers', '#f5ecdd') } },
  { at: [-5.6, 3.0], role: 'pair', side: 1, own: ['pair', 'pair', 'pair', 'pair'], recipe: { build: 'medium', height: 1.0, skin: '#6e412b', face: face('happy', 'soft', 'smile'), hair: wear('crop', '#17131c'), top: wear('shirt', '#e8a33d', '#5b2a3c'), bottom: wear('jeans', '#24344d', '#c98b4a'), shoes: wear('loafers', '#4a2c2a') } },
  { at: [5.3, -3.2], own: ['step', 'lever', 'step', 'twist'], hat: '#38d6c4', recipe: { build: 'slim', height: 1.08, skin: '#5e3a29', face: face('spark', 'thin', 'grin'), hair: wear('buzz', '#17131c'), top: wear('baseball', '#f5ecdd', '#38d6c4'), bottom: wear('leggings', '#2a2838'), shoes: wear('hightops', '#38d6c4') } },
  { at: [-4.3, -3.7], own: ['kick', 'bounce', 'lever', 'reel'], swap: true, recipe: { build: 'medium', height: 0.98, skin: '#fbe3d2', face: face('round', 'thick', 'oh'), hair: wear('mohawk', '#ff4f7b'), top: wear('tank', '#24344d', '#ff4f7b'), bottom: wear('shorts', '#d8c3a0', '#ff4f7b'), shoes: wear('boots', '#7a2440') } },
  { at: [5.9, 2.2], own: ['twist', 'reel', 'bounce', 'lever'], recipe: { build: 'round', height: 0.92, skin: '#f6d0b1', face: face('happy', 'thin', 'grin'), hair: wear('bun', '#9b9aa6'), top: wear('shirt', '#ff7a3d', '#f5ecdd'), bottom: wear('wide', '#2f6f73', '#ffd27a'), shoes: wear('platforms', '#ff7a3d') } },
  { at: [1.7, -5.6], own: ['bounce', 'step', 'kick', 'spin'], swap: true, recipe: { build: 'strong', height: 1.06, skin: '#c68a5c', face: face('sleepy', 'stern', 'smirk', { beard: 'stubble' }), hair: wear('quiff', '#17131c'), top: wear('long', '#8f6bd8', '#ffd27a'), bottom: wear('jeans', '#17131c', '#ffd27a'), shoes: wear('sneakers', '#8f6bd8', '#f5ecdd') } },
];
for (const r of REGULARS) r.recipe.kind = 'human';

const RINGERS = [0, 1, 3, 4, 5];                         // whoever takes hands in the air. Fay does not, she has them folded
/** How many hold hands when there are so many regulars, and the place of one of them in the ring, -1 for the others. */
export const handsIn = count => { let n = 0; for (const i of RINGERS) if (i < count) n++; return n; };
export const ringPlace = i => RINGERS.indexOf(i);
const BY_PEOPLE = [[2, 12], [4, 10], [6, 8], [9, 6], [16, 4]];      // up to so many real people in the club, so many regulars. Above that nobody needs them
/** How many regulars there are with so many real people in the room. The same on every screen. */
export function crowdOf(people) { for (const [most, n] of BY_PEOPLE) if (people <= most) return n; return 0; }
/** How many of them a machine draws, by its quality. The others are left out from behind, so whoever is there is there on every screen. */
export const DRAWN = [6, 8, 12, 12];

// ── the evening of one regular ────────────────────────────────────────────
const BAR = BAR_MS / BEAT_MS, LANDING = 2 * BAR, LAUGH = 2 * BAR;      // beats
const THIN = PLAN.thin * BAR, HEART = PLAN.heart * BAR, DROP = PLAN.drop * BAR, CYCLE = CYCLE_MS / BEAT_MS;
export const TOGETHER = [16 * BAR, 24 * BAR];            // the eight bars in which the whole floor does the same dance
const RISE = 2.2, SINK = 3;                              // seconds: how the lift wears off, how long before the landing it goes down
export const TOUCH = 3.3;                                // seconds after the landing has begun until the feet are on the floor
/** Seconds after the Drop, and before the landing begins, between which hands are held. */
export const HELD = { from: 5, until: 4 };
const HAT = { off: 1.1, away: 2.8, back: 3.2, on: 1.7 }; // the same for a hat: it leaves the head, is at its farthest, is caught, sits again

const BENCH = 150, SEAT = 28.48, WALK = 0.7;             // the bench Ned rests on, its distance from the middle, and metres in a beat: he walks in time as well
const clamp = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a + (b - a) * k;

const SEATS = [-0.55, 0.55].map(side => { const [x, z] = around(BENCH, SEAT), yaw = inwards(BENCH); return [x + side * Math.cos(yaw), z - side * Math.sin(yaw)]; });
/** Where Ned sits, and where he moves to when somebody real wants that place. */
export const seatOf = other => SEATS[other ? 1 : 0];
const HOME = REGULARS.map(({ at }) => [GLOBE.x + at[0], GLOBE.z + at[1]]);
const WAY = Math.hypot(SEATS[0][0] - HOME[3][0], SEATS[0][1] - HOME[3][1]), STEPS = WAY / WALK;            // beats Ned needs between bench and floor
const NED = { comes: THIN - STEPS, goes: 4 * BAR };      // he is there when the music thins, and stays for the first bars of the next evening

/** The beat on which the landing begins, by the power of a Drop. */
const downOf = power => DROP + floatBars(power) * BAR;
/** What somebody does on a beat of the evening: the name of a pose of moves.js. down: downOf() this Drop, late: after the longest flight of all people only laugh in the next evening. */
function actOf(who, beat, down, late) {
  if (late && beat < LAUGH) return who.role === 'pair' ? 'pair' : 'laugh';
  if (beat >= DROP && beat < down + LANDING) return 'air';
  if (beat >= down + LANDING && beat < down + LANDING + LAUGH) return who.role === 'pair' ? 'pair' : 'laugh';
  if (beat >= DROP - 1 && beat < DROP) return 'hush';
  if (who.role === 'bench' && beat < DROP) {
    if (beat >= NED.goes && beat < NED.goes + STEPS) return 'walk';
    if (beat >= NED.goes + STEPS && beat < NED.comes) return 'sit';
    if (beat >= NED.comes && beat < THIN) return 'walk';
  }
  if (beat >= HEART && beat < DROP) return beat >= DROP - 2 * BAR ? 'jump' : who.role === 'edge' ? 'tap' : 'pump';
  if (who.role === 'pair') return 'pair';
  if (who.role === 'edge') return 'tap';
  if (beat >= THIN && beat < HEART) return beat < THIN + 4 * BAR ? 'wave' : 'clap';
  if (beat >= TOGETHER[0] && beat < TOGETHER[1]) return 'reel';
  if (beat >= down) return who.own[3];
  return who.own[beat < 8 * BAR ? 0 : beat < THIN / 2 ? 1 : 2];
}
/** The beats at which anybody may begin something else. A new dance is reached from the one before it within BLEND beats. */
const EDGES = [0, NED.goes, 8 * BAR, NED.goes + STEPS, TOGETHER[0], TOGETHER[1], NED.comes, THIN, THIN + 4 * BAR, HEART, DROP - 2 * BAR, DROP - 1, DROP];
const BLEND = { hush: 0.35, air: 0.4, sit: 1.5, walk: 1 }, USUAL = 0.8;

/** Around the ring of hands: the place of a member in it. n: how many hold hands. Everything in metres from the middle of the ring. */
const NEIGHBOURS = 1.16, LEAN = 0.85;                    // metres between two shoulders, and how far the feet swing outwards, radians
export function handsOf(n) {
  const shoulders = NEIGHBOURS / 2 / Math.sin(Math.PI / n);
  return { shoulders, body: shoulders + 0.28 * Math.sin(LEAN), hands: shoulders * Math.cos(Math.PI / n) - 0.12, up: 0.28 * Math.cos(LEAN) - 0.05 };
}

export const newPlace = () => ({ x: 0, y: 0, z: 0, yaw: 0, lean: 0, roll: 0, act: '', was: '', blend: 1, beat: 0, k: 0, up: 0, held: 0, reach: 0, since: 0, left: 0, turn: 0 });
const e = {};

/**
 * The regular i at a moment. power: that of the Drop of this cycle, last: of the one before, 0 while nobody knows. count: crowdOf(people). calm: nobody tumbles and nothing turns.
 *   x y z yaw       the feet, and where the body looks. In the air x y z are where the feet would be if it hung upright
 *   lean roll       turns of the whole body around its middle, only in the air
 *   act was blend   what it does, what it did before, and how much of the new one shows. beat: beats of this evening, for the pose
 *   since left      seconds since the Drop, and until the landing begins. up: how much of the flight, 0..1
 *   held            how firmly hands are held. turn: how far the ring has turned. reach: how far a hat is from its head, 0..1
 */
export function placeOf(i, ms, power, last, count, calm, out) {
  const who = REGULARS[i], [hx, hz] = HOME[i];
  evening(ms, power, e);
  const beat = out.beat = e.beat + e.phase, down = downOf(power), ended = downOf(last), late = ended + LANDING >= CYCLE;
  out.act = actOf(who, beat, down, late);
  let from = 0;
  for (const at of EDGES) if (at <= beat) from = Math.max(from, at);
  if (beat >= down + LANDING) from = beat < down + LANDING + LAUGH ? down + LANDING : down + LANDING + LAUGH;
  if (late && beat < 8 * BAR && beat >= LAUGH) from = Math.max(from, LAUGH);
  out.was = from ? actOf(who, from - 0.01, down, late) : actOf(who, CYCLE - 0.01, ended, false);
  out.blend = out.was === out.act ? 1 : smooth(0, BLEND[out.act] ?? USUAL, beat - from);
  out.k = beat < DROP ? smooth(HEART, DROP - 1, beat) : 0;
  out.since = (ms - e.dropAt) / 1000; out.left = (e.landAt - ms) / 1000;
  if (out.was === 'air' && beat < DROP) { out.since += CYCLE_MS / 1000; out.left = -(beat + LANDING) * BEAT_MS / 1000; }      // the flight ended with the last beat of the evening before
  out.lean = out.roll = out.held = out.reach = out.up = out.turn = 0;
  out.x = hx; out.y = GLOBE.floor; out.z = hz;
  out.yaw = look(who, i, beat, calm);
  if (who.role === 'pair') { pair(who, beat, calm, out); if (out.was === 'air') out.held = 1; }
  if (who.role === 'bench') stroll(beat, out);
  if (out.act === 'air') fly(who, i, count, calm, out);
  return out;
}

/** Towards the middle, a little to one side and the other. In the bars that everybody dances together they look at the tape machine. */
function look(who, i, beat, calm) {
  const own = Math.atan2(who.at[0], who.at[1]) + (calm || who.role ? 0 : 0.35 * Math.sin(beat / 32 * TAU + i * 1.7));
  if (who.role) return own;
  const front = smooth(TOGETHER[0] - 1, TOGETHER[0] + 1, beat) * (1 - smooth(TOGETHER[1] - 1, TOGETHER[1] + 1, beat));
  return own + Math.atan2(Math.sin(-own), Math.cos(-own)) * front;
}

export const APART = 0.92;                                     // metres between the two
function pair(who, beat, calm, out) {
  const a = (who.side ? Math.PI : 0) + (calm ? 0.6 : beat / 32 * TAU);      // 256 beats are eight rounds: the next evening begins where this one ends
  out.x += Math.sin(a) * APART / 2; out.z += Math.cos(a) * APART / 2;
  out.yaw = a;
}

function stroll(beat, out) {
  const [sx, sz] = SEATS[0];
  if (beat >= DROP || beat < NED.goes) return;
  const k = beat < THIN / 2 ? clamp((beat - NED.goes) / STEPS) : 1 - clamp((beat - NED.comes) / STEPS), rests = Math.atan2(sx - GLOBE.x, sz - GLOBE.z);
  const away = Math.atan2(out.x - sx, out.z - sz), home = Math.atan2(sx - out.x, sz - out.z);
  // He walks to the bench and turns round, and walks back the same way: the turn takes two beats.
  if (out.act === 'walk') out.yaw = beat < THIN / 2 ? mix(away, away - Math.PI, smooth(STEPS - 1.5, STEPS + 0.5, beat - NED.goes)) : home;
  else if (out.act === 'sit') out.yaw = rests;
  out.x = mix(out.x, sx, k); out.z = mix(out.z, sz, k);
}

// ── without weight ────────────────────────────────────────────────────────
// How high each of them goes, where to (metres from home), and how often they go head over heels.
/** The middle of the ring of hands: how high the feet would be, and metres south of the middle of the floor. */
export const RING = { high: 5.6, south: 1.2 };
const AIR = [
  [RING.high], [RING.high], [4.4, 1.2, -2.4], [RING.high], [RING.high], [RING.high],
  [6.6, -0.6, -2.2, 0], [6.6, -0.6, -2.2, 0], [7.2, 0.4, 1.6, 1], [5.0, -1.5, 1.2, -1], [3.6, 0.9, 1.5, 2], [8.0, -2.6, -0.6, 1],
];

function fly(who, i, count, calm, out) {
  const { since, left } = out, long = since + left, end = long + TOUCH, [high, ex = 0, ez = 0, over = 0] = AIR[i], n = handsIn(count), nth = ringPlace(i), rings = nth >= 0;
  const sink = smooth(long - SINK, end, since), up = out.up = (1 - Math.exp(-since / RISE)) * (1 - sink);
  const there = smooth(1.2, HELD.from - 0.3, since) * (1 - smooth(long - HELD.until + 0.4, long + 2, since));      // home, and where it drifts to
  out.y = GLOBE.floor + high * up + (calm ? 0 : 0.18 * Math.sin(since * 0.9 + i) * up * (rings ? 1 - there : 1));  // hands are only held at one height
  if (who.hat) out.reach = hatAway(since, left);
  if (rings) {
    const turn = out.turn = calm ? 0 : TAU * 0.055 * Math.max(0, since - 3), a = nth / n * TAU + turn, { body } = handsOf(n);
    out.held = smooth(HELD.from - 0.6, HELD.from + 0.3, since) * smooth(HELD.until - 0.5, HELD.until + 0.4, left);
    out.x = mix(out.x, GLOBE.x + Math.sin(a) * body, there); out.z = mix(out.z, GLOBE.z + RING.south + Math.cos(a) * body, there);
    out.yaw += Math.atan2(Math.sin(a - out.yaw), Math.cos(a - out.yaw)) * there;
    out.lean = -LEAN * out.held;
    if (!calm) out.roll = 0.35 * Math.sin(since * 1.3 + i * 2) * up * (1 - there);
    return;
  }
  if (who.role === 'pair') {
    // The two go on turning around each other: two whole rounds, so that they are back when their feet touch.
    const [hx, hz] = HOME[i], a = out.yaw += calm ? 0 : 2 * TAU * smooth(0, end, since);
    out.held = 1;
    out.x = hx + ex * there + Math.sin(a) * APART / 2; out.z = hz + ez * there + Math.cos(a) * APART / 2;
    return;
  }
  out.x += ex * there; out.z += ez * there;
  if (calm) return;
  if (who.role === 'edge') { out.lean = Math.PI * there; return; }      // the wrong way up, and still not impressed
  out.lean = over * TAU * smooth(0.6, long * 0.62, since) + 0.3 * Math.sin(since * 0.6 + i) * up;
  out.roll = 0.4 * Math.sin(since * 0.47 + i * 1.9) * up;
  out.yaw += 0.8 * Math.sin(since * 0.31 + i) * up;
}
/** How far a hat is from its head, 0..1. */
export const hatAway = (since, left) => smooth(HAT.off, HAT.away, since) * smooth(HAT.on, HAT.back, left);

/** Can one dance along with this one now? Not while they walk, sit, fly or catch their breath. */
export const ALONG = new Set(['step', 'reel', 'kick', 'twist', 'lever', 'spin', 'bounce', 'tap', 'pair', 'wave', 'clap', 'pump', 'jump', 'laugh']);
export const REACH = 3.4;                                // metres from which one may dance along
const BEFORE = 1.45, ASIDE = 0.85;                       // where a regular comes to for somebody who dances along: so far in front of them, and so far to their right, metres
/** That place, for somebody at x, z who looked that way when the dance began: beside the back over which one looks, not behind it. */
export function besideOf(x, z, way, out) {
  const dx = -Math.sin(way), dz = -Math.cos(way);
  out.x = x + dx * BEFORE - dz * ASIDE; out.z = z + dz * BEFORE + dx * ASIDE;
  return out;
}
