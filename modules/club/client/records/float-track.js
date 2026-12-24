// The track of the Float, written to PLAN in shared/drop.js: 64 bars of two seconds, the same evening again and again and never quite.
//
//   0 to 15   warm and deep       16 to 31  fuller            32 to 39  it thins out
//   40 to 47  one heartbeat, rising air, claps on the beat    the last beat of 47: nothing at all
//   48 to 61  the Drop            62 and 63 back on one's feet
//
// What stays interesting: three basses, three chord loops, tunes and rhythms are drawn anew every round (s.form), while the Drop walks through its
// four tunes and three harmonies one after the other (s.cycle), so the same Drop comes back after twelve rounds, twenty-five minutes.
import { BPM, FORM, PLAN } from '../../shared/drop.js';

const LANDING = FORM - 2;
// F minor and A flat major, the same seven notes. [bass, upper voices]
const FM9 = [29, [56, 60, 63, 67]], BBM = [34, [56, 60, 61, 65]], DB9 = [37, [56, 60, 63, 65]], EB9 = [27, [56, 58, 61, 65]], AB9 = [32, [55, 58, 60, 63]], CM7 = [36, [55, 58, 60, 63]];
const EB6 = [39, [55, 58, 60, 65]], ABC = [36, [56, 58, 60, 63]];

const LOOPS = [[FM9, BBM, DB9, EB9], [FM9, AB9, DB9, CM7], [DB9, FM9, BBM, CM7]];                    // two bars each
const CLIMB = [BBM, CM7, DB9, EB9];                                                                  // the heart: two bars each, always upwards
const DROPS = [                                                                                      // a chord for each of the fourteen bars
  [DB9, DB9, EB6, EB6, FM9, FM9, ABC, ABC, BBM, BBM, DB9, EB6, FM9, FM9],
  [DB9, DB9, FM9, FM9, BBM, BBM, EB6, EB6, DB9, EB6, ABC, DB9, BBM, BBM],
  [DB9, DB9, ABC, ABC, EB6, EB6, FM9, FM9, DB9, DB9, BBM, EB6, AB9, AB9],
];
/** The tunes of the Drop, [step, length, note] over fourteen bars. Long notes lean on whatever chord is under them. */
const TUNES = [
  [[0, 12, 84], [12, 4, 82], [16, 10, 80], [26, 6, 87], [32, 14, 82], [46, 2, 80], [48, 12, 79], [60, 4, 82], [64, 12, 80], [76, 4, 79], [80, 8, 77], [88, 8, 84], [96, 14, 79], [110, 2, 80], [112, 16, 75],
    [128, 12, 77], [140, 4, 80], [144, 12, 84], [156, 4, 85], [160, 12, 87], [172, 4, 84], [176, 10, 82], [186, 6, 79], [192, 28, 80]],
  [[0, 6, 72], [6, 6, 75], [12, 20, 80], [32, 6, 75], [38, 6, 79], [44, 20, 82], [64, 6, 77], [70, 6, 80], [76, 20, 84], [96, 6, 79], [102, 6, 84], [108, 20, 87],
    [128, 12, 85], [140, 12, 84], [152, 8, 80], [160, 16, 84], [176, 8, 82], [184, 8, 79], [192, 28, 80]],
  [[0, 20, 87], [24, 8, 84], [32, 20, 82], [56, 4, 79], [60, 4, 82], [64, 20, 84], [88, 8, 80], [96, 20, 79], [120, 8, 75], [128, 10, 80], [138, 10, 77], [148, 12, 84], [160, 16, 87], [176, 16, 82], [192, 28, 84]],
  [[0, 3, 80], [3, 3, 84], [6, 14, 87], [24, 4, 84], [28, 4, 82], [32, 3, 79], [35, 3, 82], [38, 14, 84], [56, 8, 82], [64, 3, 77], [67, 3, 80], [70, 14, 84], [88, 4, 82], [92, 4, 80], [96, 24, 79],
    [128, 3, 80], [131, 3, 82], [134, 14, 84], [152, 8, 85], [160, 16, 87], [176, 6, 82], [182, 10, 84], [192, 28, 80]],
];

/** Basses of the groove and of the Drop: [step, length, steps above the root]. */
const RIFFS = [
  [[0, 3, 0], [3, 1.5, 0], [6, 2, 12], [10, 2, 0], [14, 2, 7]],
  [[2, 2, 0], [6, 1, 0], [7, 1, 12], [10, 2, 0], [13, 1.5, 7]],
  [[0, 5, 0], [6, 3, 0], [11, 1, 10], [12, 3, 7]],
];
const ROLLS = [[[0, 3, 0], [3, 1.5, 12], [6, 2, 0], [10, 2, 0], [14, 2, 12]], [[0, 5, 0], [6, 2, 7], [8, 5, 0], [14, 2, 12]], [[0, 2, 0], [2, 1.5, 12], [4, 2, 0], [6, 1.5, 12], [8, 2, 0], [10, 1.5, 12], [12, 2, 0], [14, 1.5, 7]]];
const STABS = [[3, 10], [2, 7, 12], [6, 11], [0, 3, 10]];
const HOOKS = [[[0, 3], [3, 3], [6, 6], [16, 3], [19, 5]], [[2, 2], [6, 2], [8, 7], [22, 2], [24, 6]], [[4, 3], [7, 3], [12, 6], [20, 3], [26, 5]]];
const SHAPES = [[4, 3, 2, 3, 0], [0, 2, 3, 5, 3], [5, 4, 3, 2, 3], [2, 3, 5, 4, 2]];
const ARPS = [[0, 1, 2, 3], [0, 2, 1, 3], [3, 1, 2, 0], [0, 2, 3, 1, 2, 3]];

function groove(s, d) {
  const { n } = s, half = n % 2, [root, up] = d.loop[(n >> 1) % 4], full = n >= 16, turn = n % 8 === 7, end = n === PLAN.thin - 1;
  s.cut('pad', 520 + 500 * s.rise(0, 16) + 900 * s.rise(16, 30)); s.cut('bass', 520 + 500 * s.rise(4, 24)); s.cut('arp', 900 + 1500 * s.rise(20, 32));
  if (!half) s.chord('pad', 0, up, 31, 0.5 + 0.12 * s.rise(8, 24));
  for (const [at, steps, over] of d.riff) if (!end || at < 8) s.note('bass', at, root + over, steps, at % 4 ? 0.68 : 0.82);
  for (const at of d.stab) s.chord('keys', at + (half ? d.push : 0), up, 2.4, 0.42 + 0.1 * s.rnd(), 0.06);
  for (const at of end ? [0, 4] : [0, 4, 8, 12]) s.hit('kick', at, at ? 0.78 : 0.86);
  if (n >= 2) for (const at of [4, 12]) s.hit('clap', at, full ? 0.62 : 0.42);
  for (let i = 0; i < 16; i++) s.hit('shaker', i, i % 4 === 2 ? 0.75 : i % 2 ? 0.28 : 0.42);
  if (n >= 8) for (let i = 2; i < 16; i += 4) s.hit(full ? 'openhat' : 'hat', i, full ? 0.5 : 0.7);
  if (n >= 4) for (const at of d.knock) if (s.rnd.chance(0.8)) s.hit('rim', at, 0.45 + 0.2 * s.rnd());
  if (full) for (let i = 0; i < 16; i++) if (i % 4 !== 2) s.hit('hat', i, i % 2 ? 0.22 : 0.4);
  // The little tune: half of the time at first, later always, and an octave higher in the last eight bars.
  if (n >= 4 && (full || n % 8 >= 4) && !end) s.sing(d.voice, n % 4 >= 2 ? d.reply : d.hook, half, up, 0.55, n >= 24 ? 12 : 0);
  if (n >= 20 && !end) for (let i = 0; i < 16; i += 2) s.note('arp', i, up[d.arp[(i / 2) % d.arp.length]] + 12, 1.4, 0.3 + 0.2 * s.rise(20, 32));
  if (n >= 24 && !half) s.note('choir', 0, up[3] + 12, 30, 0.55);
  if (turn && !end) for (const [at, rate] of [[11, 1.3], [13, 1.1], [14, 0.95]]) s.hit('tom', at, 0.45, rate);
  if (n === 16) s.hit('crash', 0, 0.4);
  if (n === 30) s.hit('swell', 0.6, 0.5, 1);
  extras(s, up, full ? 0.9 : 0.7);
}

function thin(s, d) {
  const { n } = s, half = n % 2, i8 = n - PLAN.thin, [root, up] = d.loop[(n >> 1) % 4], away = s.rise(PLAN.thin, PLAN.heart);
  s.cut('pad', 1300 - 850 * away); s.cut('arp', 2300 - 1500 * away); s.cut('bass', 420);
  if (!half) { s.chord('pad', 0, up, 31, 0.6 - 0.12 * away); s.note('sub', 0, root, 28, 0.62); s.note('choir', 0, up[2] + 12, 30, 0.5 * (1 - away) + 0.2); }
  for (let i = 0; i < 16; i += 2) if (s.rnd.chance(1 - 0.55 * away)) s.note('arp', i, up[d.arp[(i / 2 + n) % d.arp.length]] + 12, 1.6, 0.46 - 0.16 * away);
  if (i8 % 4 === 1) d.hook.slice(0, 3).forEach(([at, steps, degree], i) => s.note('glass', at % 16, s.snap(s.degree(degree), up) + 12, steps + 2, 0.55 - i * 0.08));
  for (const at of d.stab.slice(0, 2)) if (i8 < 6) s.chord('keys', at, up, 2.4, 0.4 - 0.05 * i8, 0.06);
  if (i8 < 6) for (let i = 0; i < 16; i += 2) s.hit('shaker', i, (i % 4 === 2 ? 0.6 : 0.35) * (1 - i8 / 7));
  if (i8 < 4) for (const at of d.knock) s.hit('rim', at, 0.45);
  if (i8 === 0) s.hit('crash', 0, 0.3);
  if (i8 >= 4) { s.hit('heart', 0, 0.55 + 0.05 * i8); s.hit('heart', 3, 0.35 + 0.03 * i8); }
}

function heart(s) {
  const { n } = s, k = n - PLAN.heart, half = n % 2, [root, up] = CLIMB[k >> 1], last = k === 7, up1 = s.rise(PLAN.heart, PLAN.drop);
  s.cut('pad', 420 + 3400 * up1 ** 2); s.cut('rise', 260 + 5200 * up1 ** 1.6); s.cut('arp', 700 + 3600 * up1 ** 2);
  // One heartbeat for everybody; in the second half it goes twice as fast.
  for (const at of k >= 4 ? [0, 8] : [0]) { s.hit('heart', at, 0.95); s.hit('heart', at + 3, 0.6); }
  for (const at of last ? [0, 4, 8] : [0, 4, 8, 12]) s.hit('clap', at, 0.22 + 0.4 * up1 + (at ? 0 : 0.05));
  if (!half) { s.chord('pad', 0, up, last || k === 6 ? 28 : 31, 0.42 + 0.3 * up1); s.note('sub', 0, root > 34 ? root - 12 : root, k === 6 ? 27 : 28, 0.42 + 0.15 * up1); }
  if (k === 0) s.note('rise', 0, 65, 8 * 16 - 4, 0.8);
  if (k >= 2) for (let i = 0; i < (last ? 12 : 16); i += k >= 6 ? 1 : 2) s.note('arp', i, up[i % 4] + 12 + (k >= 4 && i % 8 >= 4 ? 12 : 0), 1, 0.2 + 0.35 * up1);
  if (!half) s.hit('swell', k === 6 ? 0 : 0.4, 0.35 + 0.6 * up1, k === 6 ? 1.114 : 1);
  if (k >= 6) for (let i = 0; i < (last ? 12 : 16); i++) s.hit('shaker', i, 0.2 + 0.03 * i + (last ? 0.2 : 0));
  if (last) s.hush(12, 4);
}

function drop(s, d) {
  const k = s.n - PLAN.drop, chords = d.drop, [root, up] = chords[k], first = k === 0, fresh = first || chords[k] !== chords[k - 1], last = k >= 12, high = k >= 8;
  let bars = 1;
  while (k + bars < chords.length && chords[k + bars] === chords[k]) bars++;
  const deep = root > 34 ? root - 12 : root;
  s.cut('pad', first ? 4200 : 3000 + 900 * s.rise(PLAN.drop + 4, PLAN.drop + 10)); s.cut('bass', 1500); s.cut('arp', 3000 + 1400 * s.rise(PLAN.drop, PLAN.drop + 8)); s.cut('lead', high ? 5200 : 4200);
  if (first) { s.hit('boom', 0, 1); s.hit('crash', 0, 1); s.chord('glass', 0, up.map(v => v + 24), 10, 0.6, 0.5); }
  if (k === 8) s.hit('crash', 0, 0.6);
  if (fresh) {
    s.chord('pad', 0, [...up, up[1] + 12], bars * 16 - 1, first ? 0.78 : 0.62);
    s.note('sub', 0, deep, bars * 16 - 1.5, first ? 0.95 : 0.72);
    s.chord('choir', 0, [up[2] + 12, up[3] + 12], bars * 16 - 1, high ? 0.6 : 0.42);
  }
  for (const [at, steps, over] of d.roll) s.note('bass', at, deep + 12 + over - (over === 12 ? 0 : 12), steps, first ? 0.95 : at % 4 ? 0.72 : 0.84);
  for (const at of [0, 4, 8, 12]) s.hit('kick', at, first ? 1 : at ? 0.82 : 0.9);
  for (const at of [4, 12]) s.hit('clap', at, first ? 0.9 : 0.75);
  if (d.skip && k % 2) s.hit('clap', 15, 0.35);
  for (let i = 2; i < 16; i += 4) s.hit('openhat', i, last ? 0.4 : 0.62);
  for (let i = 0; i < 16; i++) { s.hit('shaker', i, i % 4 === 2 ? 0.7 : 0.35); if (!last && i % 4 !== 2) s.hit('hat', i, i % 2 ? 0.26 : 0.45); }
  // Sparks that climb two octaves in every half bar.
  for (let i = 0; i < 16; i++) s.note('arp', i, up[d.arp[(i + k) % d.arp.length]] + (i % 8 >= 4 ? 24 : 12), 1.2, (i % 4 ? 0.34 : 0.5) + (first ? 0.1 : 0));
  for (const [at, steps, note] of d.tune) {
    if (at >> 4 !== k) continue;
    const to = steps >= 6 ? s.snap(note, up) : note, vel = 0.78 + (first ? 0.12 : 0) + (high ? 0.04 : 0);
    s.note('lead', at % 16, to, steps, vel);
    s.note('lead', at % 16, to - 12, steps, vel * 0.55);
    if (high) s.note('glass', at % 16, to + 12, Math.min(steps, 8), 0.5);
  }
  if (k === 7) for (const [at, rate] of [[12, 1.3], [13, 1.15], [14, 1], [15, 0.85]]) s.hit('tom', at, 0.6, rate);
  if (k === 6) s.hit('swell', 1, 0.45);
  extras(s, up, 1);
}

function landing(s, d) {
  const first = s.n === LANDING, [root, up] = first ? DB9 : CM7;
  s.cut('pad', first ? 1500 : 560); s.cut('arp', 1100); s.cut('bass', 520);
  s.chord('pad', 0, up, 15.5, first ? 0.55 : 0.45); s.note('sub', 0, root, 14, 0.6);
  if (first) { s.hit('kick', 0, 0.8); s.hit('crash', 0, 0.3); }
  for (let i = 0; i < 16; i += first ? 2 : 4) s.note('arp', i, up[3 - (i / 2) % 4] + 12, 1.6, first ? 0.4 : 0.28);
  for (let i = 0; i < 16; i += 2) s.hit('shaker', i, i % 4 === 2 ? 0.5 : 0.25);
  s.chord('keys', d.stab[0], up, 6, 0.42, 0.3);
  s.note('glass', first ? 4 : 2, up[2] + 24, 8, 0.45);
  if (!first) { s.hit('rim', 12, 0.45); s.hit('rim', 14, 0.55); s.note('bass', 12, 31, 3, 0.6); }
}

/** Only for a full floor: congas out of the toms, a second hat, stars. */
function extras(s, up, vel) {
  for (const [at, rate] of [[3, 1.5], [6, 1.25], [7, 1.5], [11, 1.25], [14, 1.7]]) s.hit('conga', at, vel * 0.7, rate);
  for (let i = 1; i < 16; i += 2) s.hit('ride', i, vel * (i % 4 === 3 ? 0.6 : 0.4));
  for (let i = 0; i < 16; i += 3) s.note('stars', i, up[(i / 3 + s.n) % 4] + 24, 1.5, vel * 0.5);
}

export const floatTrack = {
  id: 'club:float', title: 'Let Go', bpm: BPM, beats: 4, form: FORM, root: 65, scale: [0, 3, 5, 7, 10], volume: 1.12, wow: 0.8, dust: 0.015, pump: { depth: 0.5 },
  room: { seconds: 2.6, tone: 3600 }, echo: { steps: 3, feedback: 0.45, tone: 2700 },
  strips: {
    pad: { patch: 'wide', level: 0.44, cut: 700, chorus: 0.7, pump: true, room: 0.45 }, keys: { patch: 'keys', level: 0.62, pan: -0.18, cut: 2600, room: 0.3, echo: 0.4 },
    bass: { patch: 'deep', level: 0.38, cut: 800, pump: true }, sub: { patch: 'sub', level: 0.21, pump: true }, choir: { patch: 'choir', level: 0.34, cut: 2400, chorus: 1, pump: true, room: 0.6 },
    glass: { patch: 'glass', level: 0.6, pan: 0.3, room: 0.6, echo: 0.5 }, pluck: { patch: 'pluck', level: 0.95, pan: 0.22, cut: 2800, room: 0.35, echo: 0.45 }, bell: { patch: 'bell', level: 0.52, pan: 0.25, cut: 4500, room: 0.5, echo: 0.45 },
    arp: { patch: 'pluck', level: 0.85, pan: -0.28, cut: 1600, pump: true, room: 0.35, echo: 0.45 }, lead: { patch: 'soar', level: 0.7, cut: 4200, room: 0.45, echo: 0.35 },
    rise: { patch: 'rise', level: 0.34, cut: 300, room: 0.3 }, stars: { patch: 'glass', level: 0.42, pan: 0.45, room: 0.5, echo: 0.5 },
  },
  drums: {
    kick: { level: 0.74 }, heart: { id: 'drum:softkick', level: 0.95, room: 0.12 }, clap: { level: 1, room: 0.3 }, hat: { level: 1, pan: 0.22 }, openhat: { level: 0.95, pan: -0.12 }, shaker: { level: 0.75, pan: 0.32 },
    rim: { level: 1.2, pan: -0.32, room: 0.3, echo: 0.3 }, tom: { level: 0.6, room: 0.25 }, crash: { level: 0.8, room: 0.2 }, swell: { level: 0.6 }, boom: { level: 0.55 },
    conga: { id: 'drum:tom', level: 0.55, pan: 0.38, room: 0.25 }, ride: { id: 'drum:hat', level: 1.1, pan: -0.4 },
  },
  layers: { hat: [0.1, 0.4], shaker: [0.02, 0.3], rim: [0.05, 0.35], openhat: [0.15, 0.45], keys: [0, 0.3], glass: [0, 0.25], arp: [0, 0.35], choir: [0.1, 0.45], tom: [0.1, 0.4], conga: [0.52, 0.85], ride: [0.55, 0.9], stars: [0.55, 0.9] },
  bright: 0.6,
  bar(s) {
    // Everything of a round is drawn here, always in the same order, whichever bar it is.
    const loop = s.form.pick(LOOPS), riff = s.form.pick(RIFFS), stab = s.form.pick(STABS), push = s.form.pick([0, 0, 1]), rhythm = s.form.pick(HOOKS), shape = s.form.pick(SHAPES), arp = s.form.pick(ARPS);
    const roll = s.form.pick(ROLLS), voice = s.form.pick(['pluck', 'glass', 'bell']), knock = s.form.pick([[3, 9], [7, 10], [5, 13], [3, 6, 11]]), skip = s.form.chance(0.5);
    const hook = rhythm.map(([at, steps], i) => [at, steps, shape[i]]), reply = hook.map(([at, steps, degree], i) => [at, steps, i === hook.length - 1 ? 0 : degree]);
    const d = { loop, riff, stab, push, arp, roll, voice, knock, skip, hook, reply, drop: DROPS[s.cycle % DROPS.length], tune: TUNES[s.cycle % TUNES.length] }, { n } = s;
    if (n < PLAN.thin) groove(s, d); else if (n < PLAN.heart) thin(s, d); else if (n < PLAN.drop) heart(s); else if (n < LANDING) drop(s, d); else landing(s, d);
  },
};
