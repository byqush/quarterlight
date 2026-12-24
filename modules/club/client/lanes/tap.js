// How late somebody hears and presses, worked out from taps along a beat. Pure, tested in Node.

export const PERIOD = 600;                  // ms between two ticks of the timing page
const LEAST = 8;                            // taps that are needed before there is an answer
const WOBBLE = 45;                          // ms; more than this around the middle and the taps say nothing

const middle = list => { const a = [...list].sort((x, y) => x - y), h = a.length >> 1; return a.length % 2 ? a[h] : (a[h - 1] + a[h]) / 2; };

/** ms from the nearest tick, negative = early. since: ms since the first tick. */
export const offBeat = since => since - Math.round(since / PERIOD) * PERIOD;

/**
 * offs: how far each tap was from its tick. Returns { ms, wobble, steady } or null while there are too few. Slips far from the middle do not count,
 * the rest is averaged: that is finer than the middle alone.
 */
export function measure(offs) {
  if (offs.length < LEAST) return null;
  const m = middle(offs), wobble = middle(offs.map(v => Math.abs(v - m))), near = offs.filter(v => Math.abs(v - m) <= Math.max(25, wobble * 2.5));
  return { ms: Math.round(near.reduce((a, b) => a + b, 0) / near.length), wobble: Math.round(wobble), steady: wobble <= WOBBLE };
}
export const NEEDED = LEAST;
