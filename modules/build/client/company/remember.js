// The last steps outlive F5: they are written down when the page closes, for this tab, this world and this person, and read once by the page that comes next.
// What is kept is small: rows of blocks as runs, and no more than BUDGET. A step that does not fit ends the list, for the ones before it cannot be taken back without it.
// Whether the blocks are still what I left is not asked here. history.js asks that for every step it turns over, and so a friend's work of the meantime stays.
import { condense } from './history.js';

export const KEY = 'ql.build.steps';
const BUDGET = 900_000, STEPS = 40;      // characters and steps; a browser keeps about five million characters for a page
const ROWS = 400_000;                    // cells looked at while the page closes: nobody waits for that
const RUN = 7;                           // numbers of one run: x, y, z, which way it goes, how many, before, after
const LOST = 2;                          // the server refused this row, see `out` in history.js

/** Which way a run goes from one cell to the next: 0 to 5, or -1 when they are no neighbours along an axis. */
function wayOf(at, i, k) {
  const x = at[k * 3] - at[i * 3], y = at[k * 3 + 1] - at[i * 3 + 1], z = at[k * 3 + 2] - at[i * 3 + 2];
  if (Math.abs(x) + Math.abs(y) + Math.abs(z) !== 1) return -1;
  return x ? (x > 0 ? 0 : 1) : y ? (y > 0 ? 2 : 3) : z > 0 ? 4 : 5;
}

/** Rows in their order, which counts when something was carried. sum: see condense(). */
export function packRows({ n, at, from, to, out }) {
  const runs = [];
  let i = 0;
  while (i < n) {
    if (out[i] === LOST) { i++; continue; }
    let way = 0, k = i + 1;
    if (k < n && from[k] === from[i] && to[k] === to[i] && out[k] !== LOST) {
      way = wayOf(at, i, k);
      if (way >= 0) do k++; while (k < n && from[k] === from[i] && to[k] === to[i] && out[k] !== LOST && wayOf(at, k - 1, k) === way); else way = 0;
    }
    runs.push(at[i * 3], at[i * 3 + 1], at[i * 3 + 2], way, k - i, from[i], to[i]);
    i = k;
  }
  return runs;
}

/** And back. done: 1 for a step that has been taken back. */
export function unpackRows(runs, done) {
  let n = 0;
  for (let i = 0; i < runs.length; i += RUN) n += runs[i + 4];
  if (!(n >= 0 && n <= ROWS)) throw new Error('These are no rows');
  const sum = { n, at: new Uint16Array(n * 3), from: new Uint16Array(n), to: new Uint16Array(n), out: new Uint8Array(n).fill(done) };
  for (let i = 0, r = 0; i < runs.length; i += RUN) for (let k = 0, axis = runs[i + 3] >> 1, sign = runs[i + 3] & 1 ? -1 : 1; k < runs[i + 4]; k++, r++) {
    for (let a = 0; a < 3; a++) sum.at[r * 3 + a] = runs[i + a] + (a === axis ? k * sign : 0);
    sum.from[r] = runs[i + 5]; sum.to[r] = runs[i + 6];
  }
  return sum;
}

/** One step of the history as plain data. fresh: gives things the names they have now. */
function packStep({ entry, sum, things }, fresh) {
  const rows = sum ?? condense(entry.cells), whats = things ?? entry.things.map(what => ({ what, out: false, dead: false }));
  return { label: entry.label, at: entry.at, careful: entry.careful === true, ...(entry.own && { own: entry.own }), rows: packRows(rows), things: whats.filter(t => !t.dead).map(t => ({ what: fresh(t.what), out: t.out })) };
}
function unpackStep({ label, at, careful, own, rows, things }, done) {
  const entry = { id: 0, label: String(label), at, cells: [], things: things.map(t => t.what), ops: [], done: Promise.resolve() };
  if (careful) entry.careful = true;
  if (own) entry.own = own;
  return { entry, n: 0, sum: unpackRows(rows, done), things: things.map(({ what, out }) => ({ what, out: out === true, dead: false })) };
}

/** Both stacks as text, the newest steps first in line for the room there is. Null when there is nothing to keep. */
export function pack({ me, world, undos, redos }, fresh = what => what, budget = BUDGET) {
  let left = budget, cells = 0;
  const some = stack => {
    const out = [];
    for (let i = stack.length - 1; i >= 0 && out.length < STEPS; i--) {
      cells += stack[i].sum?.n ?? stack[i].entry.cells.length / 5;
      if (cells > ROWS) break;
      const text = JSON.stringify(packStep(stack[i], fresh));
      if ((left -= text.length) < 0) break;
      out.unshift(text);
    }
    return out;
  };
  const u = some(undos), r = some(redos);
  return u.length || r.length ? `{"me":${JSON.stringify(me)},"world":${JSON.stringify(world)},"undos":[${u}],"redos":[${r}]}` : null;
}

/** { undos, redos } for exactly this person in this world, otherwise null. Whatever cannot be read is as good as nothing. */
export function unpack(text, { me, world }) {
  try {
    const was = JSON.parse(text);
    return was && was.me === me && was.world === world ? { undos: was.undos.map(s => unpackStep(s, 0)), redos: was.redos.map(s => unpackStep(s, 1)) } : null;
  } catch { return null; }
}

/** What the page before this one left, once: a second page of the same tab must not begin with steps that the first one has taken back since. */
export function leftBehind() {
  try { const text = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); return text; } catch { return null; }
}
export function leave(state, fresh) {
  try { const text = pack(state, fresh); if (text) sessionStorage.setItem(KEY, text); else sessionStorage.removeItem(KEY); } catch { /* a private window, or no room: then they end with the page as they always did */ }
}
