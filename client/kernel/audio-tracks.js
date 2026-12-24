// The music of the platform. A track is data (tempo, key, mixer) and one function that writes a bar.
//
//   reg.tracks.add({ id: 'club:drop', title, bpm, beats: 4, swing: 0..0.5 steps, form: bars per cycle, root: MIDI note, scale: [0, 2, 4, ...], volume,
//     wow: tape drift, dust: record crackle, pump: { depth, on: 'kick' }, room: { seconds, tone }, echo: { steps, feedback, tone },
//     strips: { name: { patch: name in PATCHES or an object like one, level, cut, q, chorus, pan, pump, room, echo } },
//     drums: { name: { level, pan, room, echo, cut, id: any sound id, 'drum:<name>' when left out } },
//     layers: { name: [from, to] },         a strip or drum that comes in while the intensity climbs from one to the other. 0.5 is the usual intensity,
//                                           so [0.1, 0.4] is something the calm version leaves out and [0.6, 0.9] something only a full one has
//     bright: octaves the filters open at full intensity and close at none, 0.6 when left out
//     bar(s) { ... } })                      s is described in audio-deck.js
//
// A chord is [bass note, upper notes]. Voices are placed by hand so that they move by small steps. Two more tracks: audio-tracks-more.js.
import more from './audio-tracks-more.js';

const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10];

/** Phrases of two bars as [step, length]; contours give them their notes. Together they make the tunes of a cycle. */
const RHYTHMS = [
  [[0, 5], [6, 2], [8, 6], [18, 3], [22, 2], [24, 7]],
  [[2, 2], [4, 6], [12, 3], [16, 5], [22, 8]],
  [[0, 3], [3, 3], [6, 8], [16, 3], [19, 3], [22, 9]],
  [[4, 4], [8, 7], [18, 4], [22, 3], [26, 6]],
];
const CONTOURS = [[4, 2, 1, 2, 4, 0], [0, 1, 4, 5, 2, 1], [7, 6, 4, 2, 4, 1], [2, 4, 7, 6, 4, 2], [1, 2, 4, 1, 0, -1]];
function motif(s) {
  const rhythm = s.form.pick(RHYTHMS), contour = s.form.pick(CONTOURS);
  return rhythm.map(([at, steps], i) => [at, steps, contour[i]]);
}
/** The same motif with a different last note, for the answer to a question. */
const answer = m => m.map(([at, steps, d], i) => (i === m.length - 1 ? [at, steps, d > 2 ? 4 : 0] : [at, steps, d]));

// ── the city at dusk ──────────────────────────────────────────────────────
const DUSK = {
  a: [
    [[35, [57, 61, 62, 66]], [31, [57, 59, 62, 66]], [30, [57, 62, 64, 66]], [33, [55, 59, 62, 66]]],
    [[28, [55, 59, 62, 66]], [33, [55, 59, 62, 64]], [38, [54, 57, 61, 64]], [35, [57, 61, 62, 66]]],
  ],
  b: [
    [[31, [57, 59, 62, 66]], [33, [57, 61, 64, 69]], [30, [57, 61, 64, 69]], [35, [57, 61, 62, 66]]],
    [[31, [57, 59, 62, 66]], [31, [58, 62, 64, 69]], [30, [57, 61, 62, 66]], [33, [55, 59, 62, 66]]],
  ],
};
const dusk = {
  id: 'music:dusk', title: 'Last Quarter of Daylight', bpm: 84, swing: 0.18, form: 32, root: 62, scale: MAJOR, volume: 1.15, wow: 1.4, dust: 0.05,
  room: { seconds: 2.8, tone: 2800 }, echo: { steps: 6, feedback: 0.42, tone: 1900 },
  strips: {
    pad: { patch: 'strings', level: 0.22, cut: 700, chorus: 1, room: 0.5 }, keys: { patch: 'keys', level: 0.5, pan: -0.15, room: 0.25, echo: 0.22 },
    bass: { patch: 'bass', level: 0.32, cut: 900 }, lead: { patch: 'lead', level: 0.75, pan: 0.12, cut: 2400, room: 0.4, echo: 0.4 }, bell: { patch: 'glass', level: 0.38, pan: 0.4, room: 0.6, echo: 0.5 },
    lights: { patch: 'pluck', level: 0.6, pan: 0.3, cut: 2600, room: 0.35, echo: 0.45 },
  },
  drums: { softkick: { level: 1.1 }, brush: { level: 1, pan: 0.1, room: 0.25 }, rim: { level: 1, pan: -0.25, room: 0.35 }, hat: { level: 0.56, pan: 0.3 }, shaker: { level: 0.38, pan: -0.35 }, clap: { level: 0.7, room: 0.35 }, openhat: { level: 0.5, pan: -0.2 } },
  layers: { softkick: [0.02, 0.35], brush: [0.05, 0.4], shaker: [0.1, 0.45], hat: [0.1, 0.45], rim: [0.2, 0.45], lead: [0, 0.3], lights: [0.52, 0.85], clap: [0.55, 0.9], openhat: [0.6, 0.95] }, bright: 0.8,
  bar(s) {
    const first = s.form.pick(DUSK.a), second = s.form.pick(DUSK.b), tune = motif(s), figure = s.form.pick([[0, 3, 6, 10, 12], [0, 4, 7, 10, 14], [2, 6, 8, 11, 14]]), climb = s.form.chance(0.5);
    const { n } = s, late = n >= 16, [root, up] = (late ? second : first)[(n >> 1) % 4], half = n % 2, full = n >= 8 && n < 30;
    s.cut('pad', 520 + 900 * s.rise(0, 16) + 500 * s.rise(16, 22) - 1100 * s.rise(26, 32));
    if (!half) s.chord('pad', 0, up, 33, 0.6);
    figure.forEach((step, i) => {
      if (s.rnd.chance(half ? 0.7 : 0.92)) s.note('keys', step, up[(climb ? i : 3 - (i % 4)) % 4] + (i === 4 ? 12 : 0), 3, 0.42 + 0.2 * s.rnd());
    });
    if (n >= 4) {
      s.note('bass', 0, root, 6, 0.75);
      if (full) { s.note('bass', 8 + (half ? 2 : 0), half ? root + 7 : root, 3, 0.55); if (half) s.note('bass', 14, root + (s.rnd.chance(0.5) ? 12 : 7), 2, 0.5); }
    }
    if (full) {
      s.hit('softkick', 0, 0.9); s.hit('softkick', half ? 7 : 10, 0.6);
      s.hit('brush', 4, 0.7); s.hit('brush', 12, 0.8);
      for (let i = 0; i < 16; i += 2) s.hit(late ? 'hat' : 'shaker', i, i % 4 === 2 ? 0.75 : 0.35);
      if (late && s.rnd.chance(0.6)) s.hit('rim', s.rnd.pick([3, 7, 11, 15]), 0.6);
    }
    if (full) {
      s.hit('clap', 4, 0.7); s.hit('clap', 12, 0.8);
      for (let i = 2; i < 16; i += 4) s.hit('openhat', i, 0.6);
    }
    if (n >= 4 && n < 30) for (let i = 0; i < 16; i += 2) s.note('lights', i, up[(i / 2 + n) % 4] + (i % 6 === 0 ? 24 : 12), 1.5, i % 4 ? 0.4 : 0.55);
    if (late && n < 30) s.sing('lead', n % 8 >= 4 ? answer(tune) : tune, half, up, 0.62);
    else if (n >= 8 && n % 4 === 3) for (let i = 0; i < 3; i++) s.note('bell', 6 + i * 3, up[3 - i] + 24, 3, 0.5);
  },
};

// ── building ──────────────────────────────────────────────────────────────
const F9 = [29, [57, 60, 64, 67]], E7 = [28, [55, 59, 62, 69]], DM9 = [38, [53, 57, 60, 64]], C9 = [36, [55, 59, 62, 64]], AM11 = [33, [55, 60, 62, 64]], G6 = [31, [57, 59, 62, 64]], BB = [34, [57, 62, 64, 65]];
const build = {
  id: 'music:build', title: 'Good Light to Work By', bpm: 72, swing: 0.1, form: 32, root: 72, scale: MAJOR, volume: 1.4, wow: 1.6, dust: 0.03,
  room: { seconds: 3.2, tone: 3200 }, echo: { steps: 6, feedback: 0.48, tone: 2400 },
  strips: {
    pad: { patch: 'choir', level: 0.17, cut: 900, chorus: 1, room: 0.6 }, felt: { patch: 'felt', level: 0.8, pan: -0.2, room: 0.35, echo: 0.18 },
    bell: { patch: 'bell', level: 0.4, pan: 0.3, cut: 4200, room: 0.5, echo: 0.55 }, sub: { patch: 'sub', level: 0.17 },
    string: { patch: 'pluck', level: 0.5, pan: 0.35, cut: 1900, room: 0.35, echo: 0.4 }, walk: { patch: 'bass', level: 0.26, cut: 700 },
  },
  drums: { softkick: { level: 0.75 }, shaker: { level: 0.28, pan: 0.3 }, tick: { level: 0.63, pan: -0.4, room: 0.4, echo: 0.3 }, brush: { level: 0.8, room: 0.3 } },
  layers: { softkick: [0.05, 0.4], shaker: [0.1, 0.45], tick: [0, 0.3], bell: [0, 0.35], string: [0.52, 0.9], walk: [0.55, 0.85], brush: [0.55, 0.9] }, bright: 1,
  bar(s) {
    const chords = s.form.pick([[F9, E7, DM9, C9], [F9, G6, AM11, C9], [BB, F9, C9, G6], [DM9, G6, C9, F9]]), other = s.form.pick([[AM11, F9, C9, G6], [BB, C9, AM11, F9]]);
    const loop = s.form.shuffle([0, 1, 2, 3, 1]), gap = s.form.pick([3, 5]), { n } = s, [root, up] = (n >= 16 && n < 24 ? other : chords)[(n >> 1) % 4], half = n % 2, awake = s.rise(2, 10) * (1 - s.rise(26, 32));
    s.cut('pad', 600 + 900 * awake);
    if (!half) { s.chord('pad', 0, up, 34, 0.6); s.note('sub', 0, root, 26, 0.7); }
    // The figure is three or five steps long, never four: it always meets the chord somewhere else.
    for (let step = (gap - (n * 16) % gap) % gap; step < 16; step += gap) {
      const i = Math.floor((n * 16 + step) / gap);
      if (s.rnd.chance(0.35 + 0.5 * awake)) s.note('felt', step, up[loop[i % 5]] + (i % 7 === 0 ? 12 : 0), 3, 0.35 + 0.25 * s.rnd());
    }
    for (let i = 0; i < 16; i += 2) if ((i / 2 + n) % 4 !== 3) s.note('string', i, up[(i / 2 * 3 + n) % 4] + 12, 1.5, 0.38 + (i % 8 ? 0 : 0.15));
    s.note('walk', 0, root + 12, 5, 0.7); s.note('walk', 6, root + 12, 2, 0.5); s.note('walk', 10, root + (half ? 19 : 12), 3, 0.6);
    if (n >= 2) { s.hit('brush', 4, 0.6); s.hit('brush', 12, 0.75); }
    if (n >= 4 && s.rnd.chance(0.4 + 0.3 * awake)) {
      const at = s.rnd.pick([2, 4, 6, 10]), note = s.snap(s.degree(s.rnd.int(0, 6)), up);
      s.note('bell', at, note, 4, 0.55);
      if (s.rnd.chance(0.5)) s.note('bell', at + 3, s.degree(s.rnd.int(3, 8)), 4, 0.35);
    }
    if (n >= 8 && n < 28) {
      s.hit('softkick', 0, 0.7);
      if (half) s.hit('softkick', 10, 0.4);
      for (let i = 0; i < 16; i += 2) s.hit('shaker', i, i % 8 === 4 ? 0.8 : 0.35);
    }
    if (n >= 12 && s.rnd.chance(0.5)) s.hit('tick', s.rnd.pick([3, 6, 11, 14]), 0.7);
  },
};

// ── racing ────────────────────────────────────────────────────────────────
const EM = [28, [55, 59, 62, 66]], CM = [36, [55, 59, 60, 64]], GB = [35, [55, 59, 62, 67]], DD = [38, [54, 57, 62, 64]], AM = [33, [55, 59, 60, 64]], BM = [35, [54, 57, 59, 62]];
const race = {
  id: 'music:race', title: 'The Unwinding Mile', bpm: 138, form: 64, root: 64, scale: MINOR, volume: 1.12, wow: 0.6, pump: { depth: 0.55 },
  room: { seconds: 1.6, tone: 3800 }, echo: { steps: 3, feedback: 0.4, tone: 2800 },
  strips: {
    pad: { patch: 'strings', level: 0.3, cut: 1200, chorus: 0.8, pump: true, room: 0.3 }, bass: { patch: 'drive', level: 0.42, cut: 900, q: 1.2, pump: true },
    arp: { patch: 'pluck', level: 0.8, pan: 0.2, cut: 3000, pump: true, room: 0.2, echo: 0.35 }, hook: { patch: 'brass', level: 0.65, room: 0.3, echo: 0.28 }, sub: { patch: 'sub', level: 0.2, pump: true },
    sky: { patch: 'soar', level: 0.34, cut: 3600, room: 0.45, echo: 0.35 },
  },
  layers: { kick: [0, 0.18], snare: [0.08, 0.35], clap: [0.2, 0.45], hat: [0.1, 0.4], openhat: [0.2, 0.5], tom: [0.2, 0.45], hook: [0.05, 0.35], sky: [0.54, 0.9], shaker: [0.52, 0.85] },
  drums: { shaker: { level: 0.6, pan: -0.3 }, kick: { level: 1.0 }, snare: { level: 0.7, room: 0.2 }, clap: { level: 0.7, room: 0.25 }, hat: { level: 0.85, pan: 0.2 }, openhat: { level: 0.7, pan: -0.15 }, tom: { level: 0.67, room: 0.2 }, crash: { level: 0.75 }, swell: { level: 0.45 } },
  bar(s) {
    const verse = s.form.pick([[EM, CM, GB, DD], [EM, EM, CM, DD], [AM, CM, EM, DD]]), chorus = s.form.pick([[CM, DD, EM, BM], [CM, GB, DD, EM]]), tune = motif(s), order = s.form.pick([[0, 1, 2, 3, 2, 1], [0, 2, 1, 3], [3, 2, 1, 0, 1]]);
    const { n } = s, part = n >> 3, high = part === 3 || part === 6 || part === 7, calm = part === 5, [root, up] = (high ? chorus : verse)[(n >> 1) % 4], last = n % 8 === 7, low = root > 33 ? root - 12 : root;
    s.cut('bass', calm ? 400 : 500 + 700 * s.rise(0, 24) + (high ? 900 : 0)); s.cut('arp', calm ? 900 + 3000 * s.rise(40, 48) : 1100 + 1900 * s.rise(4, 28)); s.cut('pad', calm ? 1900 : high ? 2300 : 900);
    if (n % 2 === 0 && (part > 1 || calm)) s.chord('pad', 0, up, 31, 0.6);
    if (calm) { if (n % 2 === 0) s.note('sub', 0, low + 12, 30, 0.7); } else {
      for (let i = 0; i < 16; i++) if (i % 4 || part < 1) s.note('bass', i, low + 12 + (i % 8 === 6 ? 12 : i % 16 === 11 ? 7 : 0), 0.85, i % 4 === 2 ? 0.8 : 0.55);
    }
    if (part > 0) for (let i = 0; i < 16; i++) if ((i + n) % 5 !== 4) s.note('arp', i, up[order[(n * 16 + i) % order.length]] + (high ? 12 : 0), 1, 0.4 + (i % 4 === 0 ? 0.25 : 0) + 0.1 * s.rnd());
    if (high) s.sing('hook', n % 8 >= 4 ? answer(tune) : tune, n % 2, up, 0.7);
    s.note('sky', 0, up[n % 2 ? (n >> 1) % 2 + 1 : 3] + 12, 14, n % 2 ? 0.55 : 0.6);
    for (let i = 0; i < 16; i++) s.hit('shaker', i, i % 4 === 0 ? 0.8 : i % 2 ? 0.35 : 0.55);
    if (!calm && (part > 0 || n >= 4)) for (let i = 0; i < 16; i += 4) s.hit('kick', i, i ? 0.85 : 0.95);
    if (part > 0 && !calm) { for (const i of [4, 12]) { s.hit('snare', i, 0.8); if (high) s.hit('clap', i, 0.7); } for (let i = 0; i < 16; i++) if (i % 4 !== 2) s.hit('hat', i, i % 2 ? 0.35 : 0.6); }
    if (part > 1 && !calm) for (let i = 2; i < 16; i += 4) s.hit('openhat', i, 0.7);
    if (calm && n >= 44) for (let i = 0; i < 16; i += n === 47 ? 1 : 2) s.hit('snare', i, 0.2 + 0.5 * s.rise(44, 48) + i * 0.012);
    if (last && !calm && part > 0) for (const [i, r] of [[12, 1.2], [13, 1.1], [14, 0.95], [15, 0.8]]) s.hit('tom', i, 0.7, r);
    if (n % 16 === 8 || n === 48) s.hit('crash', 0, 0.7);
    if (n === 45) s.hit('swell', 3.2, 0.7);
  },
};

// ── the quiet one ─────────────────────────────────────────────────────────
const MEMORY = [
  [[37, [56, 59, 63, 64]], [33, [56, 61, 63, 64]], [30, [57, 61, 64, 68]], [32, [57, 61, 63, 66]]],
  [[37, [56, 59, 63, 64]], [38, [57, 61, 64, 68]], [33, [56, 59, 61, 64]], [32, [56, 60, 63, 66]]],
  [[30, [57, 61, 64, 68]], [37, [56, 61, 63, 64]], [38, [57, 61, 64, 66]], [32, [56, 60, 63, 66]]],
];
const memory = {
  id: 'music:memory', title: 'Everything Had a Label', bpm: 58, form: 24, root: 61, scale: MINOR, volume: 2.2, wow: 2.4, dust: 0.07,
  room: { seconds: 4, tone: 2400 }, echo: { steps: 6, feedback: 0.55, tone: 1500 },
  strips: {
    pad: { patch: 'choir', level: 0.11, cut: 500, chorus: 1.3, room: 0.7 }, bell: { patch: 'bell', level: 0.4, pan: -0.25, cut: 3200, room: 0.6, echo: 0.6 },
    felt: { patch: 'felt', level: 0.7, pan: 0.2, cut: 1800, room: 0.6, echo: 0.25 }, sub: { patch: 'sub', level: 0.17 },
    warm: { patch: 'strings', level: 0.19, cut: 1300, chorus: 1, room: 0.6 }, high: { patch: 'glass', level: 0.34, pan: 0.45, room: 0.7, echo: 0.6 },
  },
  drums: { tick: { level: 0.75, pan: 0.35, room: 0.3 }, swell: { level: 0.35, cut: 1800, room: 0.4 }, softkick: { level: 0.6 } },
  layers: { tick: [0.1, 0.45], swell: [0.1, 0.4], felt: [0, 0.35], bell: [-0.25, 0.35], warm: [0.52, 0.9], high: [0.55, 0.9], softkick: [0.6, 0.9] }, bright: 1.1,
  bar(s) {
    const chords = s.form.pick(MEMORY), tune = motif(s), sparse = s.form.int(0, 2), { n } = s, [root, up] = chords[(n >> 1) % 4], half = n % 2, open = s.rise(4, 16) * (1 - s.rise(20, 24));
    s.cut('pad', 380 + 700 * open);
    if (!half) { s.chord('pad', 0, up, 35, 0.55); s.note('sub', 0, root, 28, 0.6); } else if (n % 4 === 3) s.hit('swell', 1, 0.5, 1.02);
    if (n % 8 < 4 && n >= 4) s.sing('bell', n % 8 >= 2 ? answer(tune) : tune, half, up, 0.5, 12);
    else if (n % 3 !== sparse) for (const [i, step] of [0, 6, 11].entries()) if (s.rnd.chance(0.75)) s.note('felt', step, up[(i + n) % 4] - (i === 0 ? 12 : 0), 5, 0.3 + 0.2 * s.rnd());
    if (!half) s.chord('warm', 0, up.map(v => v + 12), 33, 0.6);
    s.note('high', 4, up[half ? 1 : 3] + 24, 6, half ? 0.4 : 0.5);
    s.hit('softkick', 0, 0.8); s.hit('softkick', 2.5, 0.5);
    if (n >= 2) for (let i = 0; i < 16; i += 4) s.hit('tick', i, i % 8 ? 0.35 : 0.55, i % 8 ? 0.88 : 1);
  },
};

// ── the breaker yard ──────────────────────────────────────────────────────
const D5 = [26, [57, 60, 62, 65]], BB7 = [34, [57, 58, 62, 65]], GM9 = [31, [58, 62, 65, 69]], A7 = [33, [55, 58, 61, 64]], EB = [27, [55, 58, 62, 67]];
const arena = {
  id: 'music:arena', title: 'Breaker Yard', bpm: 104, swing: 0.12, form: 32, root: 62, scale: [0, 1, 3, 5, 7, 8, 10], volume: 1.05, wow: 0.8, pump: { depth: 0.4 },
  room: { seconds: 1.8, tone: 2600 }, echo: { steps: 3, feedback: 0.38, tone: 2000 },
  strips: {
    bass: { patch: 'drive', level: 0.47, cut: 800, q: 2 }, stab: { patch: 'brass', level: 0.56, cut: 2200, pump: true, room: 0.35, echo: 0.25 },
    pad: { patch: 'strings', level: 0.2, cut: 800, chorus: 1, pump: true, room: 0.4 }, pluck: { patch: 'pluck', level: 0.9, pan: 0.25, cut: 2600, room: 0.25, echo: 0.4 },
    horn: { patch: 'brass', level: 0.42, pan: -0.15, cut: 1800, room: 0.45, echo: 0.2 },
  },
  layers: { kick: [0, 0.2], snare: [0.05, 0.35], hat: [0.1, 0.4], clap: [0.2, 0.45], tom: [0.1, 0.4], rim: [0.15, 0.45], stab: [0.15, 0.45], pluck: [0, 0.35], horn: [0.52, 0.85], shaker: [0.55, 0.85] }, bright: 0.8,
  drums: { shaker: { level: 0.7, pan: 0.35 }, kick: { level: 1.0 }, snare: { level: 1.2, room: 0.3 }, clap: { level: 0.75, room: 0.3 }, hat: { level: 0.7, pan: 0.25 }, tom: { level: 0.75, room: 0.25 }, rim: { level: 1.1, pan: -0.3 }, crash: { level: 0.7 } },
  bar(s) {
    const chords = s.form.pick([[D5, BB7, GM9, A7], [D5, EB, D5, A7], [GM9, D5, EB, A7]]), riff = s.form.pick([[0, 3, 6, 10, 11], [0, 2, 3, 8, 11, 14], [0, 3, 7, 8, 10, 14]]), turns = s.form.shuffle([0, 0, 12, 7, 10, 12]), beat = s.form.pick([[0, 6, 10], [0, 3, 10], [0, 7, 10, 13]]);
    const { n } = s, [root, up] = chords[(n >> 1) % 4], hot = n >= 16 && n < 28, on = n >= 4 && n < 30;
    s.cut('bass', 450 + 600 * s.rise(4, 16) + (hot ? 700 : 0)); s.cut('pad', hot ? 1600 : 700);
    if (n % 2 === 0) s.chord('pad', 0, up, 31, 0.6);
    riff.forEach((step, i) => s.note('bass', step, root + (i && s.rnd.chance(0.8) ? turns[i] : 0), i % 2 ? 1.4 : 2.2, 0.75));
    if (on) { for (const i of beat) s.hit('kick', i, i ? 0.8 : 0.95); s.hit('snare', 8, 0.9); for (let i = 0; i < 16; i += hot ? 1 : 2) s.hit('hat', i, i % 4 === 2 ? 0.7 : 0.35); }
    if (hot) { s.hit('clap', 8, 0.7); for (const i of n % 2 ? [3, 6, 12] : [6, 14]) s.chord('stab', i, up, 1.5, 0.6); }
    if (n >= 8 && s.rnd.chance(0.6)) { const at = s.rnd.pick([2, 5, 10]); for (let i = 0; i < 3; i++) s.note('pluck', at + i * 1.5, up[(i * 2 + n) % 4] + 12, 1, 0.55 - i * 0.1); }
    if (n % 4 === 3) for (const [i, r] of [[12, 1.25], [13.5, 1], [15, 0.8]]) s.hit('tom', i, 0.65, r); else if (s.rnd.chance(0.5)) s.hit('rim', s.rnd.pick([3, 7, 13]), 0.6);
    if (n === 4 || n === 16) s.hit('crash', 0, 0.7);
    if (n % 2 === 0) { s.note('horn', 0, root + 24, 7, 0.75); s.note('horn', 8, up[2], 3, 0.6); s.note('horn', 12, up[1], 12, 0.7); }
    for (let i = 0; i < 16; i++) s.hit('shaker', i, i % 4 === 0 ? 0.8 : i % 2 ? 0.35 : 0.55);
  },
};

export default [dusk, build, race, memory, arena, ...more].map(t => ({ ...t, module: 'kernel' }));
