// A comparison that fails must not take the computer with it. Node writes out both sides in full and then looks for the shortest difference, line by
// line: two thousand small things cost 2.6 GB, four thousand 10 GB. A player hangs together with the whole server, and one failed
// `assert.equal(player, null)` took 95 GB. So whatever is too large for that is told in a
// few lines: where the two sides part, and what each of them begins with. Everything else fails as always.
//
// Loaded into every test process by tools/test.mjs, and by testkit.mjs for whoever runs a single file with "node --test".
import assert from 'node:assert/strict';
import { inspect, isDeepStrictEqual } from 'node:util';

const MOST = 2000;                       // lines on both sides together: some 40 MB for Node
const STEPS = 200000;                    // looks for the place where two large things part
const LETTERS = 1500;                    // of one side in the message

/** Would Node need more than so many lines to write these down? Stops counting as soon as it knows. */
export function large(...values) {
  const seen = new Set(), todo = [...values];
  let lines = 0;
  while (todo.length) {
    const v = todo.pop();
    if (++lines > MOST) return true;
    if (typeof v === 'string') { if (v.length > MOST) lines += v.split('\n').length; continue; }
    if (v === null || (typeof v !== 'object' && typeof v !== 'function') || seen.has(v)) continue;
    seen.add(v);
    if (ArrayBuffer.isView(v)) { lines += v.length ?? v.byteLength; continue; }
    if (v instanceof Map || v instanceof Set) { lines += v.size; if (lines > MOST) return true; for (const e of v instanceof Map ? [...v.keys(), ...v.values()] : v) todo.push(e); }
    const keys = Object.keys(v);
    if (lines + todo.length + keys.length > MOST) return true;
    for (const key of keys) { try { todo.push(v[key]); } catch { /* a getter that throws has nothing to show */ } }
  }
  return false;
}

const brief = v => {
  const text = inspect(v, { depth: 1, maxArrayLength: 12, maxStringLength: 400, breakLength: 150, customInspect: false });
  return text.length > LETTERS ? `${text.slice(0, LETTERS)} ...` : text;
};

/** The first place where two things that should be the same are not: [path, there, here], or null when it was not found in time. */
function parting(a, b) {
  const seen = new Set(), todo = [['', a, b]];
  for (let step = 0; todo.length && step < STEPS; step++) {
    const [path, x, y] = todo.pop();
    if (Object.is(x, y)) continue;
    const both = x !== null && y !== null && typeof x === 'object' && typeof y === 'object';
    if (!both || Object.getPrototypeOf(x) !== Object.getPrototypeOf(y)) return [path, x, y];
    if (seen.has(x)) continue;
    seen.add(x);
    if (x instanceof Map && y instanceof Map) for (const [key, v] of [...x].reverse()) { if (!y.has(key)) return [`${path}.get(${brief(key)})`, v, undefined]; todo.push([`${path}.get(${brief(key)})`, v, y.get(key)]); }
    const keys = Object.keys(x), more = Object.keys(y).find(key => !Object.hasOwn(x, key));
    if (more !== undefined) return [`${path}.${more}`, undefined, y[more]];
    for (const key of keys.reverse()) { if (!Object.hasOwn(y, key)) return [`${path}.${key}`, x[key], undefined]; todo.push([`${path}.${key}`, x[key], y[key]]); }
  }
  return null;
}

function guard(name, same) {
  const real = assert[name];
  assert[name] = function (actual, expected, message) {
    if (arguments.length >= 2 && same(actual, expected)) return;
    if (arguments.length < 2 || !large(actual, expected)) { real.apply(this, arguments); return; }
    if (message instanceof Error) throw message;
    const at = same === isDeepStrictEqual ? parting(actual, expected) : null;
    throw new assert.AssertionError({
      message: `${message ?? 'Two things that should be the same are not'} (too large to be shown in full)\n${at?.[0] ? `They part at ${at[0]}:\n  is         ${brief(at[1])}\n  should be  ${brief(at[2])}\n` : ''}is\n${brief(actual)}\nshould be\n${brief(expected)}`,
      actual: brief(actual), expected: brief(expected), operator: name, stackStartFn: assert[name],
    });
  };
}
if (!assert._guarded) {
  for (const name of ['equal', 'strictEqual']) guard(name, Object.is);
  for (const name of ['deepEqual', 'deepStrictEqual']) guard(name, isDeepStrictEqual);
  Object.defineProperty(assert, '_guarded', { value: true });
}
