// What the suitcase band plays, in the order of TUNES in shared/defs/make.js. Written for this city. Pure data and one pure function.
//
// A tune is sixteen bars: a chord and a line of the melody each, "note:length" with sixteenths as the measure and r for a rest. How the machine
// accompanies it is a matter of its gears: one of five cams. After the last bar the sticks count one empty bar, then everything begins again.
import { TUNES } from '../../shared/defs/make.js';

const SHEETS = [
  {
    cam: 'march', lead: 'pipe', bars: [
      ['C', 'c5:4 e5:4 g5:6 e5:2'], ['C', 'c5:4 e5:4 g5:8'], ['G', 'f5:4 d5:4 b4:6 d5:2'], ['C', 'e5:4 g5:4 e5:8'],
      ['F', 'a5:4 f5:4 c6:6 a5:2'], ['C', 'g5:4 e5:4 c5:8'], ['G', 'd5:4 e5:2 f5:2 g5:4 b4:4'], ['C', 'c5:8 r:4 g4:4'],
      ['Am', 'a5:6 g5:2 e5:4 c5:4'], ['Am', 'a5:6 b5:2 c6:8'], ['F', 'a5:4 g5:4 f5:4 e5:4'], ['G', 'd5:6 e5:2 d5:8'],
      ['C', 'c5:4 e5:4 g5:6 e5:2'], ['F', 'a5:4 c6:4 a5:8'], ['G', 'g5:4 f5:2 e5:2 d5:4 b4:4'], ['C', 'c5:4 g4:4 c5:4 r:4'],
    ],
  },
  {
    cam: 'waltz', lead: 'pipe', bars: [
      ['Am', 'e5:8 a5:4'], ['Am', 'c6:8 b5:4'], ['E', 'b5:4 g#5:4 e5:4'], ['Am', 'a5:12'], ['Dm', 'f5:8 a5:4'], ['Am', 'e5:8 c5:4'], ['E', 'd5:4 b4:4 g#4:4'], ['Am', 'a4:8 r:4'],
      ['C', 'g5:8 e5:4'], ['C', 'c6:8 g5:4'], ['G', 'f5:4 d5:4 b4:4'], ['C', 'e5:12'], ['F', 'a5:8 c6:4'], ['Am', 'e5:4 a5:4 c6:4'], ['E', 'b5:6 a5:2 g#5:4'], ['Am', 'a5:8 r:4'],
    ],
  },
  {
    cam: 'polka', lead: 'pipe', bars: [
      ['F', 'c5:2 f5:2 a5:2 f5:2 c6:4 a5:4'], ['F', 'c5:2 f5:2 a5:2 f5:2 g5:8'], ['C', 'c5:2 e5:2 g5:2 e5:2 a#5:4 g5:4'], ['F', 'a5:2 g5:2 f5:2 e5:2 f5:8'],
      ['F', 'c5:2 f5:2 a5:2 f5:2 c6:4 a5:4'], ['A#', 'd6:4 a#5:4 f5:8'], ['C', 'e5:2 g5:2 a#5:2 g5:2 e5:4 c5:4'], ['F', 'f5:4 a5:4 f5:4 r:4'],
      ['Dm', 'd5:2 f5:2 a5:4 a5:2 g5:2 f5:4'], ['Dm', 'd5:2 f5:2 a5:4 d6:8'], ['A#', 'a#5:2 a5:2 g5:4 f5:2 d5:2 f5:4'], ['C', 'g5:4 e5:4 c5:8'],
      ['F', 'c5:2 f5:2 a5:2 f5:2 c6:4 a5:4'], ['A#', 'd6:4 a#5:4 d6:8'], ['C', 'c6:2 a#5:2 g5:2 e5:2 d5:4 e5:4'], ['F', 'f5:4 c5:4 f5:4 r:4'],
    ],
  },
  {
    cam: 'rain', lead: 'bell', bars: [
      ['Dm', 'a5:6 f5:2 d5:8'], ['A#', 'a#5:6 f5:2 d5:8'], ['F', 'a5:4 c6:4 a5:4 f5:4'], ['C', 'g5:12 e5:4'], ['Dm', 'f5:6 a5:2 d6:8'], ['Gm', 'a#5:4 a5:4 g5:8'], ['A', 'e5:4 g5:4 a5:4 c#6:4'], ['Dm', 'd6:12 r:4'],
      ['A#', 'd6:6 c6:2 a#5:8'], ['F', 'c6:6 a5:2 f5:8'], ['Gm', 'a#5:4 g5:4 d5:4 g5:4'], ['A', 'a5:8 e5:8'], ['Dm', 'a5:6 f5:2 d5:8'], ['A#', 'f5:4 a#5:4 d6:8'], ['A', 'c#6:4 a5:4 g5:4 e5:4'], ['Dm', 'd5:12 r:4'],
    ],
  },
  {
    cam: 'shoes', lead: 'pipe', bars: [
      ['G', 'd5:3 d5:1 g5:4 b5:6 a5:2'], ['G', 'g5:3 f#5:1 g5:4 d5:8'], ['D', 'c5:3 d5:1 f#5:4 a5:6 g5:2'], ['G', 'b5:4 g5:4 d5:8'],
      ['Em', 'e5:3 e5:1 g5:4 b5:6 a5:2'], ['C', 'g5:3 e5:1 c5:4 e5:8'], ['D', 'f#5:3 g5:1 a5:4 c6:4 a5:4'], ['G', 'g5:6 d5:2 g5:4 r:4'],
      ['Em', 'b5:6 g5:2 e5:4 g5:4'], ['Bm', 'f#5:6 d5:2 b4:8'], ['C', 'e5:3 g5:1 c6:4 g5:8'], ['D', 'a5:3 f#5:1 d5:4 f#5:4 a5:4'],
      ['G', 'd5:3 d5:1 g5:4 b5:6 a5:2'], ['C', 'c6:4 g5:4 e5:4 g5:4'], ['D', 'a5:3 g5:1 f#5:4 e5:4 f#5:4'], ['G', 'g5:4 d5:4 g5:4 r:4'],
    ],
  },
];

const PITCH = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
/** 'c#5' -> 73 */
export function midiOf(name) {
  const m = /^([a-g])(#?)(\d)$/.exec(name);
  if (!m) throw new Error(`"${name}" is not a note`);
  return PITCH[m[1]] + (m[2] ? 1 : 0) + 12 * (Number(m[3]) + 1);
}
/** 'Dm' -> { root: 2, notes: [2, 5, 9] } as pitch classes */
export function chordOf(name) {
  const m = /^([A-G])(#?)(m?)$/.exec(name);
  if (!m) throw new Error(`"${name}" is not a chord`);
  const root = (PITCH[m[1].toLowerCase()] + (m[2] ? 1 : 0)) % 12;
  return { root, notes: [root, (root + (m[3] ? 3 : 4)) % 12, (root + 7) % 12] };
}
/** The highest note of a pitch class that is not above `top`. */
const under = (pitch, top) => top - ((top - pitch) % 12 + 12) % 12;

// Each cam knows where in a bar (in sixteenths) the horn blows, the chord pipes answer and the drums fall. 5 = the fifth of the chord.
const CAMS = {
  march: { horn: [[0, 1], [8, 5]], chord: [4, 12], drums: { kick: [0, 8], rim: [4, 12], hat: [2, 6, 10, 14] } },
  waltz: { horn: [[0, 1]], chord: [4, 8], drums: { kick: [0], hat: [4, 8] } },
  polka: { horn: [[0, 1], [4, 5], [8, 1], [12, 5]], chord: [2, 6, 10, 14], drums: { kick: [0, 8], snare: [4, 12], hat: [2, 6, 10, 14] } },
  rain: { horn: [[0, 1]], chord: [6, 14], drums: { shaker: [0, 4, 8, 12], rim: [10] } },
  shoes: { horn: [[0, 1], [6, 5], [8, 1], [12, 5]], chord: [4, 12], drums: { kick: [0, 8], rim: [6, 12], shaker: [2, 4, 10, 14] } },
};
const LOUD = { kick: 0.8, snare: 0.45, rim: 0.55, hat: 0.5, shaker: 0.7 };

/**
 * Turns a sheet into what each tooth of the drum strikes: { steps, bar, stepMs, teeth: [step] -> null or list of { part, midi, drum, loud } }.
 * part is the piece of the machine that moves: lead, bell, chord, horn, kick, tick.
 */
export function score(tune) {
  const { cam: camName, lead, bars } = SHEETS[tune], { bpm, beats } = TUNES[tune], cam = CAMS[camName], bar = beats * 4, steps = (bars.length + 1) * bar;
  const teeth = Array(steps).fill(null), put = (step, e) => { (teeth[step] ??= []).push(e); };
  bars.forEach(([name, line], n) => {
    const { root, notes } = chordOf(name), from = n * bar;
    let at = 0;
    for (const token of line.split(' ')) {
      const [note, length] = token.split(':'), long = Number(length);
      if (note !== 'r') {
        const midi = midiOf(note);
        put(from + at, { part: 'lead', instrument: lead === 'bell' ? 'bell' : long > 3 ? 'held' : 'pipe', midi: lead === 'bell' ? midi + 12 : midi, drum: null, loud: 1 });
        if (lead !== 'bell' && n >= bars.length / 2 && long > 1) put(from + at, { part: 'bell', instrument: 'bell', midi: midi + 12, drum: null, loud: 0.35 });      // the second half gets the little bells
      }
      at += long;
    }
    if (at !== bar) throw new Error(`"${TUNES[tune].title}", bar ${n + 1}: ${at} sixteenths instead of ${bar}`);
    const last = n === bars.length - 1;
    for (const [step, which] of cam.horn) if (!last || step < bar - 4) put(from + step, { part: 'horn', instrument: 'horn', midi: under(which === 5 ? root + 7 : root, 46), drum: null, loud: 0.9 });
    for (const step of cam.chord) if (!last || step < bar - 4) for (const pitch of notes.slice(camName === 'polka' ? 1 : 0)) put(from + step, { part: 'chord', instrument: 'pipe', midi: under(pitch, 67), drum: null, loud: 0.34 });
    for (const [drum, places] of Object.entries(cam.drums)) for (const step of places) if (!last || step < bar - 4) put(from + step, { part: drum === 'kick' ? 'kick' : 'tick', instrument: 'drums', midi: null, drum, loud: LOUD[drum] });
    if (last) put(from + bar - 4, { part: 'kick', instrument: 'drums', midi: null, drum: 'kick', loud: 0.9 });
  });
  for (let step = 0; step < bar; step += 4) put(bars.length * bar + step, { part: 'tick', instrument: 'drums', midi: null, drum: 'rim', loud: 0.7 });
  return { steps, bar, stepMs: 15000 / bpm, teeth };
}

export const SHEET_COUNT = SHEETS.length;
