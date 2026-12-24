// Measuring time on a computer that others use at the same moment. testkit.mjs exports both.
//
//   timed('a tick of 500 gadgets stays below 2 ms', async () => {
//     const ms = await calm(() => { const t = performance.now(); room.tick(); return performance.now() - t; }, { samples: 9 });
//     assert.ok(ms < 2, `${ms.toFixed(2)} ms`);
//   });
//
// Noise only ever adds time. So the smallest of several samples says most about the code and least about the neighbours.
import { sleep } from './lib-args.mjs';

/** How the runner recognises a test that waits for its turn at the end. */
export const TIMED_LATER = 'waits until everything else has finished';
const later = () => process.env.QL_TIMED === 'later';

/**
 * Runs fn several times, one after the other, and gives the calmest sample: what fn returned when it was smallest.
 * fn(i) returns a number, or anything together with `by` (sample => number). When it returns nothing, its own duration in ms is the sample.
 * enough: stop as soon as a sample is this small. pause: ms between two samples, so that a burst of noise can pass.
 */
export async function calm(fn, { samples = 5, by = v => v, enough = -Infinity, pause = 0 } = {}) {
  if (!(samples >= 1)) throw new Error('calm() needs at least one sample');
  let best, least = Infinity;
  for (let i = 0; i < samples && least > enough; i++) {
    if (i && pause) await sleep(pause);
    const from = performance.now(), got = await fn(i), sample = got === undefined ? performance.now() - from : got, n = by(sample);
    if (typeof n !== 'number' || Number.isNaN(n)) throw new Error(`calm() needs a number to compare, got ${String(n)}`);
    if (i === 0 || n < least) { best = sample; least = n; }
  }
  return best;
}

/**
 * A test that measures time. Used like test(name, options?, fn). Under tools/test.mjs it runs alone, after all other tests;
 * with plain `node --test` it runs in its place like any other.
 */
export function timed(name, ...rest) {
  const fn = rest.pop(), options = rest[0] ?? {}, { test } = process.getBuiltinModule('node:test');
  return test(name, later() ? { ...options, skip: TIMED_LATER } : options, fn);
}
