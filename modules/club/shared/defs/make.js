// Instruments for builders and the busker of the city. Owner: W17.5. The keys and values in data are agreed: worlds are saved with them.
// Below the definitions: the few rules of music both sides share. Pure functions, no page and no Node.
import { PROP } from '../ids.js';
import { beatAt, timeOf } from '../beat.js';

export const INSTRUMENTS = [
  { value: 'felt', label: 'Felt piano' }, { value: 'bell', label: 'Bell' }, { value: 'pluck', label: 'Plucked string' }, { value: 'bass', label: 'Bass' }, { value: 'drums', label: 'Drums' },
];
export const CHANNELS = [{ value: 'ember', label: 'Ember' }, { value: 'teal', label: 'Teal' }, { value: 'rose', label: 'Rose' }, { value: 'sky', label: 'Sky' }];
export const CHANNEL_COLOR = { ember: '#ff7a3d', teal: '#38d6c4', rose: '#ff4f7b', sky: '#6aa8ff' };

export const ROWS = 8, STEPS = 16, PER_BEAT = 4;
/** Metres a speaker may stand away from the sequencer it plays. */
export const WIRELESS = 48;
/** What a visitor hears who may not change the steps, from the server and in the grid. */
export const REFUSED = 'Only builders of this world can change the steps.';

/** Wires of the no-code logic live in the thing they leave (docs/squads/L06.md). Named here so that a copied machine keeps them. */
const WIRES = { opt: { list: { o: 'id', to: 'id', i: 'id', at: 'vec3' }, max: 24 } };
const COMMON = { category: 'Music', tags: ['music', 'sound', 'instrument'] };

/** Measures the server and the models share, metres. */
export const NOTE = { size: [1, 0.24, 1], cap: 0.82 };
export const CONSOLE = { size: [2.2, 1.75, 0.8] };
export const CABINET = { size: [0.95, 2.05, 0.75] };

export const PROPS = [
  {
    id: PROP.note, title: 'Note block', ...COMMON, tags: [...COMMON.tags, 'melody', 'key', 'step', 'logic'], size: NOTE.size, colliders: 'box', use: 'Strike', range: 3,
    data: { note: 12, instrument: 'felt', wires: [] }, schema: { note: 'int:0..36', instrument: INSTRUMENTS.map(i => i.value), wires: WIRES },
    fields: [{ key: 'note', label: 'Note', type: 'number', min: 0, max: 36 }, { key: 'instrument', label: 'Instrument', type: 'choice', options: INSTRUMENTS }],
  },
  {
    // rows: eight texts of 16 characters, '1' = this step sounds, the first is the lowest. open: everybody may change the steps, otherwise only builders.
    id: PROP.sequencer, title: 'Step sequencer', ...COMMON, tags: [...COMMON.tags, 'beat', 'loop', 'machine', 'logic'], size: CONSOLE.size,
    colliders: [{ c: [0, 0.875, 0], h: [1.1, 0.875, 0.32] }], use: 'Open the grid', range: 3.2,
    data: { rows: Array(ROWS).fill('0'.repeat(STEPS)), instrument: 'felt', bpm: 90, channel: 'ember', on: true, open: false, wires: [] },
    schema: { rows: { list: 'string:16..16', min: ROWS, max: ROWS }, instrument: INSTRUMENTS.map(i => i.value), bpm: 'int:50..180', channel: CHANNELS.map(c => c.value), on: 'bool', open: 'bool', wires: WIRES },
    fields: [
      { key: 'instrument', label: 'Instrument', type: 'choice', options: INSTRUMENTS }, { key: 'bpm', label: 'Beats a minute', type: 'number', min: 50, max: 180 },
      { key: 'channel', label: 'Speakers', type: 'choice', options: CHANNELS }, { key: 'on', label: 'Running', type: 'toggle' }, { key: 'open', label: 'Everybody may play', type: 'toggle' },
    ],
  },
  {
    id: PROP.speaker, title: 'Speaker', ...COMMON, tags: [...COMMON.tags, 'loud', 'box'], size: CABINET.size, colliders: 'box',
    data: { channel: 'ember', volume: 7 }, schema: { channel: CHANNELS.map(c => c.value), volume: 'int:1..10' },
    fields: [{ key: 'channel', label: 'Plays', type: 'choice', options: CHANNELS }, { key: 'volume', label: 'Loudness', type: 'number', min: 1, max: 10 }],
  },
  {
    id: PROP.busker, title: 'Suitcase band', ...COMMON, size: [1.7, 2.1, 1.1], colliders: [{ c: [0, 0.95, 0], h: [0.62, 0.95, 0.42] }], use: 'Another tune', range: 3.4,
    data: { tune: 0 }, schema: { tune: 'int:0..9' }, hidden: true,
  },
];

const port = (id, label, kind = 'pulse') => ({ id, label, kind });
/** Ports for the no-code logic: { id: prop type, title, group, icon, blurb, ins, outs }, see docs/squads/L06.md. Behaviour: server/make/wired.js. */
export const GADGETS = [
  {
    id: PROP.note, title: 'Note block', group: 'Music', icon: 'music', blurb: 'Sounds when a signal arrives, and says so when somebody steps on it. A clock and a few delays make a melody that plays itself.',
    ins: [port('strike', 'Strike it')], outs: [port('struck', 'Struck')],
  },
  {
    id: PROP.sequencer, title: 'Step sequencer', group: 'Music', icon: 'grid-3x3', blurb: 'A lever starts and stops it. Its beat can open doors, blink lamps and move lifts.',
    ins: [port('run', 'Run', 'level')], outs: [port('beat', 'Every beat')],
  },
];

export const HELP = [
  {
    id: 'club:make', title: 'Make music in your world', group: 'Building',
    body: 'Make music with three things from the shelf, under Music. Everybody in the world hears the same note at the same moment.\n\n'
      + 'Note blocks sound when somebody steps on them. Put them in a row and the row is a melody: run over it. Stand in front of one and press [[interact.use]] to strike it, [[club.tune]] to tune it a step up and [[club.tuneDown]] to go down again.\n\n'
      + 'The step sequencer plays sixteen steps again and again. Press [[interact.use]] and tap lights into the grid, alone or together with a friend. Every row is a note of the same scale, so nothing you tap sounds wrong, and two sequencers with the same tempo always fit together.\n\n'
      + 'Speakers play the nearest running sequencer that has their colour, up to 48 metres away. Without a speaker the sequencer sounds by itself.\n\n'
      + '- Only builders can change the steps. Switch on "Everybody may play" and your visitors can join in.\n'
      + '- With wires a button strikes a note, a lever starts a sequencer, and its beat moves whatever you like.',
  },
];

// ── the rules of music ──────────────────────────────────────────────────────
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
/** Drums from the lowest row to the highest; a note block goes round through the same eight. */
export const DRUMS = [
  { id: 'kick', label: 'Kick' }, { id: 'snare', label: 'Snare' }, { id: 'clap', label: 'Clap' }, { id: 'tom', label: 'Tom' },
  { id: 'rim', label: 'Rim' }, { id: 'shaker', label: 'Shaker' }, { id: 'hat', label: 'Hat' }, { id: 'openhat', label: 'Open hat' },
];
/** Five notes of A minor (or C major, as you like): every one of them goes with every other, in every sequencer of every world. */
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17];
const LOWEST = { felt: 57, bell: 69, pluck: 57, bass: 33 };                 // of a sequencer, as MIDI notes
const BLOCK = { felt: 48, bell: 60, pluck: 48, bass: 24 };                  // note 0 of a note block

export const noteName = midi => `${NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
/** What a row of a sequencer plays: { drum } or { midi }, and how it is called. */
export function rowOf(instrument, row) {
  if (instrument === 'drums') return { drum: DRUMS[row % DRUMS.length].id, midi: null, label: DRUMS[row % DRUMS.length].label };
  const midi = (LOWEST[instrument] ?? LOWEST.felt) + SCALE[row % SCALE.length];
  return { drum: null, midi, label: noteName(midi) };
}
/** The same for a note block. */
export function blockOf(instrument, note) {
  if (instrument === 'drums') return { drum: DRUMS[note % DRUMS.length].id, midi: null, label: DRUMS[note % DRUMS.length].label };
  const midi = (BLOCK[instrument] ?? BLOCK.felt) + note;
  return { drum: null, midi, label: noteName(midi) };
}
/** Notes of a note block that differ: drums come round after eight. */
export const notesOf = instrument => (instrument === 'drums' ? DRUMS.length : 37);

/** The step that sounds at a server time, counted from the beginning of all music, with fraction. % STEPS is the column. */
export const stepAt = (ms, bpm) => beatAt(ms, bpm) * PER_BEAT;
/** Server time at which a step sounds. */
export const timeOfStep = (step, bpm) => timeOf(step / PER_BEAT, bpm);

export const lit = (rows, row, step) => rows?.[row]?.[step] === '1';
/** The same rows with one cell changed; the old ones when nothing changes. */
export function withStep(rows, row, step, on) {
  if (lit(rows, row, step) === on) return rows;
  return rows.map((text, i) => (i === row ? `${text.slice(0, step)}${on ? '1' : '0'}${text.slice(step + 1)}` : text));
}

/** What the suitcase band can play. The notes are in client/make/tunes.js, in the same order. */
export const TUNES = [
  { title: 'A Penny for the Slot', bpm: 112, beats: 4 },
  { title: 'The Lamplighter\'s Waltz', bpm: 138, beats: 3 },
  { title: 'Tram Number Nine', bpm: 132, beats: 4 },
  { title: 'Rain on Enamel', bpm: 84, beats: 4 },
  { title: 'Left Shoe, Right Shoe', bpm: 104, beats: 4 },
];
