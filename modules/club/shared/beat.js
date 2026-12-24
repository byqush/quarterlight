// Musical time. Every track without a start of its own counts from EPOCH on the server clock, so the beat is the same in every browser
// and nobody has to send it. Pure functions; times are server milliseconds. Frozen: ask the lead.

export const EPOCH = Date.UTC(2026, 0, 1);     // the same moment as in client/kernel/audio-music.js

export const beatMs = bpm => 60000 / bpm;
/** Beats since the start, with fraction. */
export const beatAt = (ms, bpm, start = EPOCH) => (ms - start) * bpm / 60000;
/** When a beat falls. */
export const timeOf = (beat, bpm, start = EPOCH) => start + beat * 60000 / bpm;
/** The nearest beat to a moment and how far off it is: { beat, off } with off in ms, negative = early. Pass out to reuse it. */
export function nearestBeat(ms, bpm, start = EPOCH, out = {}) {
  out.beat = Math.round(beatAt(ms, bpm, start));
  out.off = ms - timeOf(out.beat, bpm, start);
  return out;
}

/** How well something was timed. The one scale for the dance floor and the lanes. off in ms. worth 0..1. */
export const GRADES = [
  { id: 'perfect', title: 'PERFECT', within: 45, worth: 1 },
  { id: 'good', title: 'GOOD', within: 90, worth: 0.7 },
  { id: 'close', title: 'CLOSE', within: 140, worth: 0.35 },
];
export const MISS = { id: 'miss', title: 'MISS', within: Infinity, worth: 0 };
export function grade(off) {
  const a = Math.abs(off);
  for (const g of GRADES) if (a <= g.within) return g;
  return MISS;
}
