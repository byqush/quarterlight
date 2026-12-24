// The songs of the lanes and their notes. Pure, the same on both sides: the browser draws and plays what the server counts. Owner: W17.4.
// Agreed with the others: CHART.songs and CHART.levels (lists of ids, used by the schema in ids.js) and chart(song, level).
//
// A song is written once, as music: sections of bars with a chord each and a tune. The tune is what the player plays. Easier levels ask for fewer
// notes, and every note one hits also carries the small ones that were left out after it, so the tune is whole on every level.
import { hash, rng } from '../../../shared/rng.js';
import { GRADES, MISS, grade } from './beat.js';

const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10];
export const STEPS = 4;                       // steps in a beat: sixteenths

/**
 * tune: one text per bar, one letter per sixteenth. '.' is silence, '-' holds the note before, everything else is a degree of the scale:
 * 0 is the root, 7 the octave, a = 10, b = 11, z = -1, y = -2. chords: [bass note, upper notes] as MIDI numbers, one per bar.
 */
const DEGREES = { a: 10, b: 11, c: 12, z: -1, y: -2, x: -3 };

const F = [41, [57, 60, 65, 67]], DM = [38, [57, 60, 62, 65]], BB = [34, [58, 62, 65, 69]], C7 = [36, [55, 58, 60, 64]], GM = [43, [58, 62, 65, 67]];
const Am = [33, [57, 60, 64, 67]], FM = [41, [57, 60, 64, 65]], CM = [36, [55, 60, 64, 67]], GG = [43, [55, 59, 62, 67]], Dm = [38, [57, 62, 65, 69]], E7 = [40, [56, 59, 62, 64]];
const Em = [40, [55, 59, 64, 66]], Cj = [36, [55, 59, 64, 67]], Gj = [43, [55, 59, 62, 67]], D9 = [38, [57, 62, 64, 66]], A9 = [45, [55, 60, 64, 71]], B7 = [35, [57, 59, 63, 66]];
const G = [43, [55, 59, 62, 67]], C = [36, [55, 60, 64, 67]], D = [38, [54, 57, 62, 66]], EM = [40, [55, 59, 64, 67]], AM = [33, [57, 60, 64, 67]], HM = [35, [54, 59, 62, 66]];

export const SONGS = [
  {
    id: 'first-coin', title: 'First Coin', mood: 'Warm and easy', color: '#ffd27a', bpm: 100, beats: 4, root: 65, scale: MAJOR, voice: 'tine', hook: 2,
    form: ['in', 'a', 'a2', 'b', 'a2', 'c', 'c2', 'a2', 'out'],
    parts: {
      in: { chords: [F, C7], tune: ['................', '........0-2-3---'] },
      a: { chords: [F, DM, C7, F], tune: ['4---2-0-2---4---', '5---4-2-4-------', '3---1-z-1---3---', '4-3-2-1-2-------'] },
      a2: { chords: [F, DM, GM, F], tune: ['4---2-0-2---4---', '5---4-2-5---7---', '8-7-5---3-2-1---', '0-------0-4-7---'] },
      b: { chords: [BB, C7, GM, C7], tune: ['9-----7-5-------', '8-----6-4-------', '7-----5-3-------', '4-5-6-7-8---6---'] },
      c: { chords: [DM, BB, C7, C7], tune: ['7--7--5-4-------', '7--7--5-9---8---', '6--6--4-3-------', '6--6--4-8---6---'] },
      c2: { chords: [DM, BB, GM, C7], tune: ['7--7--5-4-------', '7--7--5-9---8---', '9-8-7-6-5-4-3-2-', '1---2-3-4-------'] },
      out: { chords: [F, F], tune: ['0---2---4---6---', '7-------........'] },
    },
  },
  {
    id: 'rain', title: 'Rain on the Marquee', mood: 'Late and wet', color: '#6aa8ff', bpm: 76, beats: 4, root: 69, scale: MINOR, voice: 'felt', hook: 6,
    form: ['in', 'a', 'a2', 'b', 'a2', 'c', 'out'],
    parts: {
      in: { chords: [Am, E7], tune: ['................', '........1-2-3---'] },
      a: { chords: [Am, FM, CM, GG], tune: ['4---2-4-7-----6-', '5---4-2-0-------', '2---1-2-4-----3-', '1-------..1-2-3-'] },
      a2: { chords: [Am, FM, Dm, E7], tune: ['4---2-4-7-----6-', '5---4-5-7---9---', '8-7-5---3-5-7---', '8-----7-8-------'] },
      b: { chords: [FM, GG, Am, Am], tune: ['0-2-5---4-2-----', '1-3-6---5-3-----', '2-4-7---6-4-----', '9---8-7-6-4-2---'] },
      c: { chords: [Dm, Am, FM, E7], tune: ['3-5-7-5-9---7---', '2-4-7-4-9---7---', '5-7-9-7-b---9---', '8-7-8---4-------'] },
      out: { chords: [Am, Am], tune: ['4---2-4-7-----4-', '0-------........'] },
    },
  },
  {
    id: 'last-tram', title: 'Last Tram Home', mood: 'Quick, running for it', color: '#ff4f7b', bpm: 126, beats: 4, root: 64, scale: MINOR, voice: 'reed', hook: 10,
    form: ['in', 'a', 'a2', 'b', 'b2', 'c', 'a', 'a2', 'b', 'b2', 'out'],
    parts: {
      in: { chords: [Em, D9], tune: ['................', '........3-4-6---'] },
      a: { chords: [Em, Cj, Gj, D9], tune: ['7--7--7-6-4-----', '7--7--7-9-7-----', '6--6--6-4-2-----', '3-4-6---8---6---'] },
      a2: { chords: [Em, Cj, Gj, D9], tune: ['7--7--7-6-4-----', '7--7--7-9-7-----', 'b--b--9-8-7-6---', '8--8--6-4---3---'] },
      b: { chords: [Cj, D9, Em, Gj], tune: ['9-------7---9---', 'a-------8---6---', 'b-----9-7-------', '6---7---9---8---'] },
      b2: { chords: [Cj, D9, Em, Em], tune: ['9-------7---9---', 'a-------8---6---', 'b--b--a-9-8-7---', '7-------....4-6-'] },
      c: { chords: [A9, Cj, D9, B7], tune: ['3-5-7-5-3-5-7---', '5-7-9-7-5-7-9---', '6-8-a-8-6-8-a---', 'b-------..b-a-8-'] },
      out: { chords: [Em, Em], tune: ['7--7--7-9-b-----', '7---............'] },
    },
  },
  {
    id: 'two-left-feet', title: 'Two Left Feet', mood: 'A waltz, more or less', color: '#38d6c4', bpm: 150, beats: 3, root: 67, scale: MAJOR, voice: 'bell', hook: 12,
    form: ['in', 'a', 'a2', 'b', 'a2', 'c', 'c2', 'a2', 'out'],
    parts: {
      in: { chords: [G, D, G, D], tune: ['............', '............', '............', '1---2---3---'] },
      a: { chords: [G, G, C, D, G, EM, AM, D], tune: ['4-------2---', '4---7---4---', '5-------3---', '4-----------', '2-------0---', '2---5---4---', '3---2---1---', '1-----------'] },
      a2: { chords: [G, G, C, D, EM, G, D, G], tune: ['4-------2---', '4---7---4---', '5-------3---', '4-----------', '7---6---5---', '5---4---2---', '1---2---3---', '0-----------'] },
      b: { chords: [EM, EM, HM, HM, C, G, AM, D], tune: ['5-4-5---7---', '9-------7---', '6-5-6---8---', '6-----------', '5-4-5---7---', '9---7---4---', '8---7---5---', '6-------8---'] },
      c: { chords: [C, G, D, G, C, G, AM, D], tune: ['7-9-a-9-7-5-', '4-------2---', '6-8-9-8-6-4-', '2-------4---', '7-9-a-9-7-5-', '4-7-9---b---', 'a-9-8-7-6-5-', '4-------3---'] },
      c2: { chords: [C, G, D, G, C, G, D, G], tune: ['7-9-a-9-7-5-', '4-------2---', '6-8-9-8-6-4-', '2-------4---', '7-9-a-9-7-5-', 'b---9---7---', '8---6---4---', '7-----------'] },
      out: { chords: [G, D, G, G], tune: ['4---7---4---', '6---8---6---', '7-----------', '............'] },
    },
  },
];
for (const s of SONGS) {
  s.bars = s.form.reduce((n, name) => n + s.parts[name].chords.length, 0);
  s.beatMs = 60000 / s.bpm;
  s.ms = Math.round(s.bars * s.beats * s.beatMs);
}

/** gap: ms between two notes at least. strong: only on whole beats. top: what a perfect run is worth. ahead: ms a note is on its way over the table. */
export const LEVELS = {
  easy: { id: 'easy', title: 'Easy', about: 'On the beat', gap: 550, strong: true, top: 60000, coins: 6, ahead: 2300 },
  steady: { id: 'steady', title: 'Steady', about: 'The whole tune', gap: 215, strong: false, top: 80000, coins: 9, ahead: 1850 },
  fierce: { id: 'fierce', title: 'Fierce', about: 'The tune and all its trimmings', gap: 110, strong: false, top: 100000, coins: 12, ahead: 1500 },
};
export const CHART = { songs: SONGS.map(s => s.id), levels: Object.keys(LEVELS) };
export const songOf = id => SONGS.find(s => s.id === id) ?? null;
export const boardOf = (song, level) => `club:${song}-${level}`;
export const noteOf = (song, degree) => { const n = song.scale.length, o = Math.floor(degree / n); return song.root + song.scale[degree - o * n] + o * 12; };

// ── reading the music ─────────────────────────────────────────────────────
/** Every bar of the song in order: { name, bar (inside its section), chord }. For the accompaniment. */
export function barsOf(song) {
  return song.barList ??= song.form.flatMap((name, turn) => song.parts[name].chords.map((chord, bar) => ({ name, turn, bar, of: song.parts[name].chords.length, chord })));
}

/** The whole tune: [{ at, len (steps), degree, name, bar, chord }]. */
export function tuneOf(song) {
  if (song.tuneList) return song.tuneList;
  const out = [], width = song.beats * STEPS;
  barsOf(song).forEach((b, i) => {
    const text = song.parts[b.name].tune[b.bar];
    if (text.length !== width) throw new Error(`${song.id}: bar ${b.bar} of "${b.name}" has ${text.length} steps, not ${width}`);
    for (let s = 0; s < width; s++) {
      const c = text[s];
      if (c === '.') continue;
      if (c === '-') { out.at(-1).len++; continue; }
      out.push({ at: i * width + s, len: 1, degree: DEGREES[c] ?? Number(c), name: b.name, turn: b.turn, bar: b.bar, chord: b.chord });
    }
  });
  return song.tuneList = out;
}

// ── from the tune to the notes one plays ──────────────────────────────────
const HOLD_MS = 700;                          // a note this long is held down
const LET_GO = 1;                             // steps between the end of a held note and the next one, at least
const LANE_MS = 150;                          // never two in one lane closer than this

/** Leaves out what comes too fast for the level. What is left out hangs on the note before it. */
function thin(song, tune, level) {
  const ms = song.beatMs / STEPS, out = [];
  tune.forEach((n, i) => {
    // Where a section begins on the beat, its first note counts more than the last one of the section before.
    if (n.bar === 0 && out.length > 1 && out.at(-1).from.turn !== n.turn && n.at % STEPS === 0 && (n.at - out.at(-1).at) * ms < level.gap - 0.5) { const lost = out.pop(); out.at(-1).tune.push(...lost.tune); }
    const last = out.at(-1), since = last ? (n.at - last.at) * ms : Infinity, off = level.strong && n.at % STEPS !== 0;
    const soon = off && tune[i + 1] && tune[i + 1].at % STEPS === 0 && (tune[i + 1].at - n.at) * ms < level.gap;
    if (since >= level.gap - 0.5 && !(off && (soon || since < level.gap * 2))) out.push({ at: n.at, len: n.len, degree: n.degree, from: n, tune: [n], extra: false });
    else if (last) last.tune.push(n);
    else out.push({ at: n.at, len: n.len, degree: n.degree, from: n, tune: [n], extra: false });
  });
  return out;
}

const inChord = (song, degree, chord) => { const pc = noteOf(song, degree) % 12; return chord[1].some(n => n % 12 === pc); };
/** Notes of the chord around a degree, nearest first in the wished direction. */
function neighbour(song, degree, chord, dir, skip = 1) {
  for (let d = degree + dir * skip, i = 0; i < 7; i++, d += dir) if (inChord(song, d, chord)) return d;
  return degree + dir * 2;
}

/** The trimmings of the hardest level: broken chords where the tune rests, and seconds beneath the first beat of a phrase. The same section is trimmed the same way every time. */
function trim(song, list) {
  const out = [], ms = song.beatMs / STEPS;
  list.forEach((n, i) => {
    const next = list[i + 1], room = Math.min(n.len, (next?.at ?? n.at + n.len) - n.at), r = rng(hash('club:trim', song.id, n.from.name, n.from.bar, n.at % (song.beats * STEPS)));
    out.push(n);
    if (n.from.name === 'out' && !next) return;
    const { chord } = n.from, way = next && next.degree < n.degree ? -1 : 1;
    if (n.at % (song.beats * STEPS) === 0 && n.from.bar % 2 === 0 && room >= 4) out.push(extra(n, n.at, 2, neighbour(song, n.degree, chord, -1, 2), true));
    if (room < 4 || (room >= 8 && r.chance(0.45))) return;                 // some of the long ones stay long
    const every = ms >= 180 && r.chance(0.5) ? 1 : 2;                       // slow songs have time for sixteenths
    let degree = n.degree, dir = room >= 8 ? -way : way;
    for (let s = every; s <= room - every; s += every) {
      if (s > every && s % STEPS === 0 && r.chance(0.3)) continue;
      degree = neighbour(song, degree, chord, dir);
      if (degree > 11 || degree < -2) { dir = -dir; degree = neighbour(song, n.degree, chord, dir); }
      if (s >= room / 2) dir = way;
      out.push(extra(n, n.at + s, every, degree));
      n.short = true;
    }
  });
  return out.sort((a, b) => a.at - b.at || Number(a.extra) - Number(b.extra));
}
const extra = (n, at, len, degree, double = false) => ({ at, len, degree, from: n.from, tune: [{ at, len, degree }], extra: true, double });

/** High notes to the right, low ones to the left, within every two bars afresh; the same note stays in its lane, another one always leaves it. */
function lay(song, list) {
  const groups = new Map();
  for (const n of list) { const key = n.from.turn * 100 + (n.from.bar >> 1); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(n); }
  const free = [-1e9, -1e9, -1e9, -1e9], ms = song.beatMs / STEPS;         // when each lane is free again, in steps
  let last = null;
  for (const group of groups.values()) {
    const ranks = [...new Set(group.map(n => n.degree))].sort((a, b) => a - b), spread = Math.max(4, ranks.length), shift = (group[0].from.bar >> 1) % 2 ? spread - ranks.length : 0;       // few different notes: to the left first, then to the right
    if (last && last.from.turn !== group[0].from.turn) last = null;          // so that a section that comes back lies in the same lanes
    for (const n of group) {
      let lane = Math.min(3, Math.floor((ranks.indexOf(n.degree) + shift) * 4 / spread));
      if (last && n.at !== last.at) {
        if (n.degree === last.degree) lane = last.lane;
        else if (lane === last.lane) { const dir = Math.sign(n.degree - last.degree); lane = lane + dir < 0 || lane + dir > 3 ? lane - dir : lane + dir; }
      }
      const open = l => (n.at - free[l]) * ms >= LANE_MS && !(last && last.at === n.at && last.lane === l);
      if (!open(lane)) lane = [1, -1, 2, -2, 3, -3].map(d => lane + d).find(l => l >= 0 && l < 4 && open(l)) ?? -1;
      n.lane = lane;
      if (lane < 0) continue;                                              // no finger is free for it: only a trimming can come to this
      free[lane] = n.at + (n.hold ? n.hold : 0);
      last = n;
    }
  }
  return list.filter(n => n.lane >= 0);
}

const made = new Map();
/**
 * { song, level, notes, max }. notes: [{ beat, lane 0..3, len in beats (0 = a tap), degree, ms (since the start), hold (ms, 0 = a tap),
 * tune: [[beats after the note, length in beats, MIDI note, loudness 0..1]] }], in the order of their beats.
 */
export function chart(songId, level) {
  const key = `${songId}|${level}`, old = made.get(key);
  if (old) return old;
  const song = songOf(songId), l = LEVELS[level], step = 1 / STEPS;
  let list = thin(song, tuneOf(song), l);
  if (level === 'fierce') list = trim(song, list);
  list.forEach((n, i) => {
    const next = list.slice(i + 1).find(o => o.at > n.at), end = Math.max(...n.tune.map(t => t.at + t.len)) - n.at, room = Math.min(end, (next?.at ?? Infinity) - n.at) - LET_GO;
    n.hold = !n.short && !n.extra && n.tune.length === 1 && !list.some(o => o.double && o.at === n.at) && room * song.beatMs / STEPS >= HOLD_MS ? room : 0;
  });
  const notes = lay(song, list).map(n => ({
    beat: n.at * step, lane: n.lane, len: n.hold * step, degree: n.degree, ms: n.at * step * song.beatMs, hold: n.hold * step * song.beatMs, extra: n.extra,
    tune: n.tune.map(t => [(t.at - n.at) * step, t.len * step, noteOf(song, t.degree), n.extra ? 0.55 : 0.8]),
  }));
  const out = { song, level: l, notes, max: 0 };
  out.max = count(out, () => 0, () => 1, Infinity).raw;
  made.set(key, out);
  return out;
}

// ── counting ──────────────────────────────────────────────────────────────
export const LEAD_MS = 4000;                  // from the moment everybody is ready to the first bar
export const CLOSE_MS = GRADES.at(-1).within; // farther away from a note than this is no hit
export const EARLY_MS = 150;                  // a hit may be this far ahead of the server's clock: clocks agree only roughly
export const LATE_MS = 1300;                  // and be this late on its way
export const SLACK_MS = 140;                  // letting go of a held note this much too early is still on time
const LONGEST = 50;                           // a streak of this many notes counts double

/** Of a held note 0..1 was held. off: when it was let go, ms from its end, negative = early. */
export const heldPart = (note, off) => (off >= -SLACK_MS ? 1 : Math.max(0, 1 + off / note.hold));

/** offOf(i): how far off note i was hit in ms, NaN = not hit so far. heldOf(i): 0..1. until: ms since the start; notes that ended before are missed when not hit. */
function count(c, offOf, heldOf, until) {
  const counts = { perfect: 0, good: 0, close: 0, miss: 0 };
  let raw = 0, streak = 0, longest = 0, worth = 0, units = 0;
  for (let i = 0; i < c.notes.length; i++) {
    const n = c.notes[i], off = offOf(i), hit = off === off;                 // NaN is not equal to itself
    if (!hit && n.ms + CLOSE_MS >= until) { if (n.ms - CLOSE_MS > until) break; continue; }
    const g = hit ? grade(off) : MISS, held = hit && n.hold ? heldOf(i) : 0;
    counts[g.id]++;
    units += n.hold ? 2 : 1;
    if (!hit) { streak = 0; continue; }
    streak++;
    if (streak > longest) longest = streak;
    const got = g.worth * (1 + held);
    worth += got;
    raw += got * (1 + Math.min(streak, LONGEST) / LONGEST);
  }
  return { raw, counts, streak, longest, part: units ? worth / units : 0 };
}

/**
 * The one way to count a run, for the server that decides and for the browser that shows it while playing.
 * offs and held are arrays with a place for every note. Returns { score, streak, longest, counts, part (0..1 of what was possible so far) }.
 */
export function tally(c, offs, held, until) {
  const t = count(c, i => offs[i], i => held[i], until);
  return { score: Math.round(t.raw / c.max * c.level.top), streak: t.streak, longest: t.longest, counts: t.counts, part: t.part };
}

/** What Ida would write on the tape afterwards. */
export const STAMPS = [
  { from: 0.985, id: 'spotless', title: 'SPOTLESS', words: 'Nothing to repair here.' },
  { from: 0.88, id: 'tight', title: 'TIGHT', words: 'Runs like a new belt.' },
  { from: 0.72, id: 'warm', title: 'WARM', words: 'It hums. It holds.' },
  { from: 0.5, id: 'loose', title: 'LOOSE', words: 'A few screws to go.' },
  { from: 0, id: 'rough', title: 'ROUGH', words: 'Every machine rattles at first.' },
];
export const stampOf = part => STAMPS.find(s => part >= s.from) ?? STAMPS.at(-1);
