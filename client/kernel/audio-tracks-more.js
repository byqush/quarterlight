// Two more tracks: one for walking into the unknown, one for the arcade hall. How a track is written: audio-tracks.js.

// ── exploring ─────────────────────────────────────────────────────────────
// Three rooms of sixteen bars, each in another key. The last bars of a room stand on a chord that belongs to the next one, somebody knocks twice, and
// one is through. The scale has a raised fourth: it always sounds as if there were more to see. Three beats, and a figure of five notes that never
// begins at the same place of a bar twice in a row.
const LYDIAN = [0, 2, 4, 6, 7, 9, 11];
const GM = [31, [59, 62, 66, 69]], AG = [31, [57, 61, 64, 69]], E9 = [28, [59, 62, 66, 67]], DF = [30, [57, 62, 64, 69]], B7 = [35, [57, 62, 66, 69]], AS = [33, [57, 62, 64, 67]];
const ROOMS = [[GM, AG, E9, DF], [GM, DF, B7, AG], [E9, B7, GM, AS]];
const STEPS = [
  [[0, 4], [4, 2], [6, 6], [14, 2], [16, 8]],
  [[2, 2], [4, 4], [8, 4], [12, 6], [18, 6]],
  [[0, 2], [2, 2], [4, 8], [14, 4], [18, 6]],
];
const PATHS = [[0, 1, 3, 4, 6], [4, 3, 1, 2, 0], [2, 3, 4, 6, 4], [7, 6, 4, 3, 4], [4, 6, 7, 8, 6]];
/** Moves a bass note into the octave where it can be felt but small loudspeakers still have it. */
const low = n => { while (n > 38) n -= 12; while (n < 27) n += 12; return n; };

const wander = {
  id: 'music:wander', title: 'Door After Door', bpm: 104, beats: 3, form: 48, root: 67, scale: LYDIAN, volume: 1.15, wow: 1.2, dust: 0.03,
  room: { seconds: 2.6, tone: 3400 }, echo: { steps: 3, feedback: 0.46, tone: 2300 },
  strips: {
    pizz: { patch: 'pizz', level: 0.72, pan: -0.32, cut: 4200, room: 0.35, echo: 0.28 }, bass: { patch: 'deep', level: 0.25, cut: 900 },
    pad: { patch: 'strings', level: 0.26, cut: 900, chorus: 1, room: 0.5 }, reed: { patch: 'reed', level: 0.95, pan: 0.15, cut: 2600, room: 0.4, echo: 0.3 },
    glass: { patch: 'glass', level: 0.42, pan: 0.4, room: 0.6, echo: 0.55 }, answer: { patch: 'felt', level: 0.7, pan: -0.4, cut: 2600, room: 0.45, echo: 0.35 },
    run: { patch: 'pluck', level: 0.5, pan: 0.32, cut: 2800, room: 0.3, echo: 0.4 },
  },
  drums: {
    softkick: { level: 0.8 }, brush: { level: 1.1, pan: 0.12, room: 0.3 }, shaker: { level: 0.75, pan: -0.3 }, tick: { level: 0.5, pan: 0.4, room: 0.35, echo: 0.25 },
    rim: { level: 1.15, pan: -0.1, room: 0.55, echo: 0.2 }, swell: { level: 0.32, room: 0.4 }, clap: { level: 0.45, room: 0.4 },
  },
  layers: { softkick: [0.02, 0.35], brush: [0.05, 0.4], shaker: [0.1, 0.45], tick: [0.1, 0.4], reed: [0, 0.3], answer: [0.05, 0.4], swell: [0.1, 0.4], run: [0.52, 0.85], clap: [0.58, 0.9] }, bright: 0.8,
  bar(s) {
    const keys = [0, ...s.form.pick([[3, -2], [5, 2], [-4, 3], [2, -3]])], turns = s.form.shuffle([0, 1, 2]), order = s.form.pick([[0, 2, 1, 3, 2], [3, 1, 2, 0, 1], [0, 1, 3, 2, 3]]);
    const rhythm = s.form.shuffle(STEPS), path = s.form.shuffle(PATHS), { n } = s, room = Math.floor(n / 16), at = n % 16, half = n % 2, leaving = at >= 14;
    const key = leaving ? keys[(room + 1) % 3] : keys[room], [r, u] = leaving ? DF : ROOMS[turns[room]][(at >> 1) % 4], up = u.map(v => v + key), root = low(r + key);
    const light = s.rise(0, 24) * (1 - s.rise(42, 48)), full = room > 0 || at >= 8, end = n >= 44;
    s.cut('pad', 650 + 1100 * light); s.cut('run', 1600 + 1800 * light);
    if (!half) s.chord('pad', 0, up, 25, 0.35 + 0.3 * light);
    // The figure: an eighth each, five long, so it meets the bar somewhere else every time.
    for (let i = 0; i < 6; i++) {
      const k = (n * 6 + i) % 5;
      if (s.rnd.chance(at < 2 ? 0.75 : 0.94)) s.note('pizz', i * 2, up[order[k]] + (k === 3 ? 12 : 0), 2, (i === 0 ? 0.72 : 0.5) + 0.1 * s.rnd());
    }
    if (n >= 2) { s.note('bass', 0, root, half ? 6 : 8, 0.8); if (half) s.note('bass', 8, leaving ? root + 12 : root + 7, 3, 0.55); }
    if (full && !end) {
      s.hit('softkick', 0, 0.85); if (half) s.hit('softkick', 7, 0.5);
      s.hit('brush', 4, 0.55); s.hit('brush', 8, 0.75);
      for (let i = 0; i < 12; i += 2) s.hit('shaker', i, i % 4 ? 0.4 : 0.7);
      s.hit('clap', 8, 0.7); if (half) s.hit('clap', 10.5, 0.4);
    }
    const pip = s.rnd.pick([3, 5, 7, 9, 11]);
    if (n >= 4 && s.rnd.chance(0.55)) s.hit('tick', pip, 0.65, s.rnd.pick([1, 1.12, 0.89]));
    for (let i = 0; i < 12; i++) s.note('run', i, up[(i * 3 + n) % 4] + (i % 8 < 4 ? 12 : 24), 1, i % 4 ? 0.32 : 0.5);
    // Four bars of melody, four bars in which something at the other side of the room thinks about it.
    if (!leaving && (room > 0 || at >= 4)) {
      const phrase = (at >> 1) % 4, tune = rhythm[room].map(([step, steps], i) => [step, steps, path[room][i] - (phrase === 1 ? 1 : 0)]);
      if (phrase < 2) s.sing('reed', tune, half, up, 0.62 + 0.12 * light, key);
      else if (phrase === 2 || room === 2) s.sing('answer', rhythm[(room + 1) % 3].map(([step, steps], i) => [step, steps, path[room][4 - i]]), half, up, 0.6, key);
    }
    if (at === 15) { s.hit('rim', 4, 0.75); s.hit('rim', 6, 0.9, 1.04); }
    if (at === 13) s.hit('swell', 1.5, 0.6, 0.98);
    if (at === 0 && n) for (const [i, v] of [0, 1, 2, 3].entries()) s.note('glass', i * 1.5, up[v] + 12, 8, 0.6 - i * 0.07);
    else if (at % 4 === 3 && !leaving) s.note('glass', s.rnd.pick([4, 6, 8]), up[s.rnd.int(1, 3)] + 24, 5, 0.42);
  },
};

// ── the arcade hall ───────────────────────────────────────────────────────
// A tune made of three notes, like the three letters on a score board: every cycle somebody else has signed.
const C1 = [36, [55, 60, 64, 67]], CB = [35, [55, 59, 62, 67]], A1 = [33, [57, 60, 64, 69]], F1 = [29, [57, 60, 65, 69]], G1 = [31, [55, 59, 62, 67]], E1 = [28, [55, 59, 64, 67]], FM = [29, [56, 60, 62, 65]];
const D1 = [38, [57, 60, 65, 69]], D7 = [38, [54, 60, 62, 66]], AB = [32, [56, 60, 63, 67]], BB = [34, [58, 62, 65, 69]];
const LETTERS = [[0, 2, 4], [4, 2, 5], [4, 6, 7], [2, 4, 7], [7, 4, 5], [0, 4, 7]];
const PENS = [[[0, 2], [3, 2], [6, 3]], [[0, 1.6], [2, 1.6], [4, 5]], [[2, 1.6], [4, 2], [7, 4]]];

const arcade = {
  id: 'music:arcade', title: 'Three Letters', bpm: 136, form: 48, root: 72, scale: [0, 2, 4, 5, 7, 9, 11], volume: 1.2, wow: 0.7, pump: { depth: 0.3 },
  room: { seconds: 1.3, tone: 3600 }, echo: { steps: 3, feedback: 0.36, tone: 2600 },
  strips: {
    lead: { patch: 'chip', level: 0.92, pan: -0.08, cut: 4200, room: 0.18, echo: 0.28 }, second: { patch: 'chip', level: 0.5, pan: 0.45, cut: 3000, room: 0.2, echo: 0.2 },
    arp: { patch: 'blip', level: 0.72, pan: 0.4, cut: 3400, room: 0.15, echo: 0.22 }, bass: { patch: 'toy', level: 0.36, cut: 1100, pump: true },
    pad: { patch: 'wide', level: 0.36, cut: 1300, chorus: 0.6, pump: true, room: 0.35 }, bell: { patch: 'bell', level: 0.6, pan: 0.35, cut: 5200, room: 0.4, echo: 0.4 },
    top: { patch: 'blip', level: 0.55, pan: -0.45, cut: 4400, echo: 0.35, room: 0.2 },
  },
  drums: {
    kick: { level: 0.62 }, snare: { level: 0.85, room: 0.15 }, hat: { level: 1, pan: 0.2 }, openhat: { level: 0.55, pan: -0.2 }, tick: { level: 0.6, pan: -0.35, echo: 0.2 }, clap: { level: 0.6, room: 0.2 },
    tom: { level: 0.55, room: 0.15 }, crash: { level: 0.5 }, coin: { id: 'coin:insert', level: 0.75, room: 0.25 },
  },
  layers: { kick: [0, 0.25], snare: [0.05, 0.35], hat: [0.1, 0.4], openhat: [0.2, 0.5], tick: [0.1, 0.4], tom: [0.2, 0.45], lead: [0, 0.2], second: [0.1, 0.45], top: [0.52, 0.85], clap: [0.55, 0.85] }, bright: 0.7,
  bar(s) {
    const verse = s.form.pick([[C1, CB, A1, F1], [C1, E1, F1, FM], [F1, G1, E1, A1]]), bridge = s.form.pick([[A1, D7, F1, G1], [D1, G1, C1, A1], [F1, FM, C1, D7]]), lift = s.form.pick([[AB, BB, C1, C1], [F1, G1, A1, G1], [D1, E1, F1, G1]]);
    const letters = s.form.shuffle(LETTERS), pen = s.form.shuffle(PENS), walk = s.form.pick([[0, 1, -1], [0, -1, 1], [0, 2, 1]]), { n } = s, part = n >> 3, q = n % 4;
    const calm = part === 4, last = part === 5, [root, up] = (part === 2 ? bridge : last ? lift : verse)[q], word = part === 2 ? 1 : 0, on = !calm && n >= 2;
    s.cut('pad', calm ? 900 + 1800 * s.rise(34, 40) : last ? 2200 : 1200); s.cut('arp', calm ? 1300 + 2400 * s.rise(32, 40) : 3200); s.cut('bass', calm ? 700 : 1200);
    if (part > 0) s.chord('pad', 0, up, 15.5, calm ? 0.7 : 0.55);
    for (let i = 0; i < 16; i += 2) if (!calm || i % 8 === 0) s.note('bass', i, root + (i % 4 === 2 ? 12 : i === 12 ? 7 : 0), calm ? 6 : 1.6, i % 4 ? 0.62 : 0.8);
    // Chords the way old machines had to play them: one voice that is faster than the ear.
    for (let i = 0; i < 16; i++) if (part % 2 || calm || i % 4 !== 3) s.note('arp', i, up[(i * (last ? 3 : 1) + n) % 4] + 12, 0.8, i % 4 ? 0.36 : 0.52);
    if (!calm) {
      const long = q === 3, step = q < 3 ? walk[q] : 0;
      pen[word].forEach(([at, steps], i) => {
        const d = letters[word][long ? 2 - i : i] + step, note = s.degree(d), to = (at % 8 === 0 || i === 2 ? s.snap(note, up) : note), dur = long && i === 2 ? 8 : steps;
        s.note('lead', at, to, dur, i ? 0.62 : 0.72);
        if (part === 1 || part === 3 || last) s.note('second', at, s.snap(to - 4, up), dur, 0.6);
        if (!long && q !== 1) s.note('lead', at + 8, s.snap(note + (part === 3 ? 5 : 0), up), steps * 0.8, 0.5);
      });
    } else if (q % 2 === 0) letters[0].forEach((d, i) => s.note('bell', i * 4, s.degree(d + (q ? 1 : 0)), 5, 0.6 - i * 0.05));
    for (let i = 0; i < 16; i += 2) s.note('top', i + (i % 4 ? 0 : 1), up[3 - (i / 2 + n) % 4] + 24, 0.7, 0.42);
    if (on) {
      for (const i of q === 3 ? [0, 6, 8, 11] : [0, 8, 10]) s.hit('kick', i, i ? 0.75 : 0.95);
      s.hit('snare', 4, 0.8); s.hit('snare', 12, 0.85); s.hit('clap', 4, 0.7); s.hit('clap', 12, 0.8);
      for (let i = 0; i < 16; i += part === 0 ? 2 : 1) s.hit('hat', i, i % 4 === 0 ? 0.7 : i % 2 ? 0.28 : 0.5);
      if (part > 0) for (let i = 2; i < 16; i += 4) s.hit('openhat', i, 0.55);
    } else if (calm) {
      for (const i of [0, 3, 6, 10, 12]) s.hit('tick', i, i ? 0.55 : 0.8, i === 6 ? 1.3 : 1);
      if (n >= 36) for (let i = 0; i < 16; i += n === 39 ? 1 : 2) s.hit('snare', i, 0.18 + 0.45 * s.rise(36, 40) + i * 0.01);
    }
    if (n % 8 === 7 && !calm) for (const [i, r] of [[12, 1.4], [13, 1.2], [14, 1], [15, 0.85]]) s.hit('tom', i, 0.65, r);
    if (n === 8 || n === 24 || n === 40) s.hit('crash', 0, 0.6);
    if (n === 47) s.hit('coin', 8, 0.8);                          // the next one has put it on the glass
  },
};

export default [wander, arcade];
