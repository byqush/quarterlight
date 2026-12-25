// The thread behind vault.js and tape.js. Whatever would hold up the game happens here: looking through a whole copy, drawing a world from
// above, and finding every difference between two moments of a tape. It reads the live database through a line of its own that cannot write,
// and there only the tables of the tape. Only sync opens it otherwise, and changes nothing in it either. Owner: W20.2.
//
//   finish { file }                    a fresh copy becomes one single file and is checked   -> { ok, text, worlds, people, bytes }
//   check  { file }                                                                           -> { ok, text }
//   map    { db, world, moment, size } or { chunks, size }                                    -> gzip, see TAPE_MAP in shared/ids.js
//   diff   { db, world, from, to, near }  what turns "from" into "to"                         -> { cells, things: { remove, add, change } }
//   more   { world }                   the next cells of that difference, or null at the end   -> Uint16Array [x, y, z, cell, ...]
//   enough { world }                   nobody wants the rest
//   sync   { db }                      what was written lies on the disk itself, and not only with Windows: a power cut takes nothing of it
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { parentPort } from 'node:worker_threads';
import { gzipSync, inflateRawSync, inflateSync } from 'node:zlib';
import { CHUNK_CELLS } from '../../../shared/constants.js';
import { rleDecode } from '../../../shared/protocol.js';
import { checkDatabase, fold } from './copies.js';

const PIECE = 32768;                     // cells in one answer of "more"
const EMPTY = new Uint16Array(CHUNK_CELLS);

function unpack(data) {
  if (!data) return EMPTY;
  const raw = inflateRawSync(data, { maxOutputLength: CHUNK_CELLS * 4 });
  return rleDecode(new Uint16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)));
}

// ── moments ─────────────────────────────────────────────────────────────────
function open(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  db.exec('PRAGMA busy_timeout = 3000');
  return db;
}
const same = (a, b) => a === b || (!!a && !!b && a.length === b.length && Buffer.compare(a, b) === 0);

/** The world at a moment: every chunk as it was last written up to then. Map 'cx,cy,cz' -> { cx, cy, cz, data }, and the props. */
function stateAt(db, world, moment) {
  const wanted = db.prepare('SELECT seq FROM ops_moments WHERE id = ? AND world = ?').get(moment, world);
  if (!wanted) throw Object.assign(new Error('That moment is no longer on the tape.'), { expose: true });
  const chunks = new Map(), rows = db.prepare('SELECT cx, cy, cz, data FROM ops_moment_chunks WHERE moment = ?');
  let props = null;
  for (const m of db.prepare('SELECT id, props FROM ops_moments WHERE world = ? AND seq <= ? ORDER BY seq DESC').all(world, wanted.seq)) {
    props ??= m.props;
    for (const c of rows.iterate(m.id)) {
      const key = `${c.cx},${c.cy},${c.cz}`;
      if (!chunks.has(key)) chunks.set(key, c);
    }
  }
  return { chunks, props: props ? JSON.parse(inflateSync(props).toString('utf8')) : [] };
}
/** Both states out of one and the same view of the database. */
function read(file, fn) {
  const db = open(file);
  try { db.exec('BEGIN'); return fn(db); } finally { db.close(); }
}

// ── the world from above ────────────────────────────────────────────────────
function mapOf(list, [nx, , nz]) {
  const out = new Uint16Array(nx * nz * 2), layers = list.filter(c => c.data).sort((a, b) => b.cy - a.cy);
  for (const { cx, cy, cz, data } of layers) {
    const cells = unpack(data);
    for (let z = 0; z < 32; z++) for (let x = 0; x < 32; x++) {
      const at = ((cz * 32 + z) * nx + cx * 32 + x) * 2;
      if (cx * 32 + x >= nx || cz * 32 + z >= nz || out[at]) continue;           // something higher is seen first
      for (let y = 31, i = x | z << 5 | 31 << 10; y >= 0; y--, i -= 1024) if (cells[i]) { out[at] = cells[i] & 1023; out[at + 1] = cy * 32 + y; break; }
    }
  }
  return gzipSync(Buffer.from(out.buffer));
}

// ── the way from one moment to another ──────────────────────────────────────
const paths = new Map();                 // world -> generator of the difference that is being fetched

function* cellsOf(pairs) {
  let out = new Uint16Array(PIECE * 4), n = 0;
  for (const { cx, cy, cz, a, b } of pairs) {
    const old = unpack(a), now = unpack(b);
    // From the top down, so a tower is taken away before the ground under it changes.
    for (let i = CHUNK_CELLS - 1; i >= 0; i--) {
      if (old[i] === now[i]) continue;
      out[n++] = cx * 32 + (i & 31); out[n++] = cy * 32 + (i >> 10); out[n++] = cz * 32 + (i >> 5 & 31); out[n++] = now[i];
      if (n === out.length) { yield out; out = new Uint16Array(PIECE * 4); n = 0; }
    }
  }
  if (n) yield out.slice(0, n);
}

function thingsBetween(before, after) {
  const old = new Map(before.map(p => [p.id, p])), remove = [], add = [], change = [];
  for (const p of after) {
    const was = old.get(p.id);
    old.delete(p.id);
    if (!was) { add.push(p); continue; }
    const patch = {};
    for (const key of ['x', 'y', 'z', 'yaw', 'scale']) if (was[key] !== p[key]) patch[key] = p[key];
    if (JSON.stringify(was.data) !== JSON.stringify(p.data)) patch.data = p.data;
    // An update only ever adds settings. When one has to disappear, or it is another thing altogether, it is set down anew under its old id.
    const plain = was.type === p.type && was.by === p.by && Object.keys(was.data ?? {}).every(key => key in (p.data ?? {}));
    if (!plain) { remove.push(p.id); add.push(p); } else if (Object.keys(patch).length) change.push({ id: p.id, patch });
  }
  remove.push(...old.keys());
  return { remove, add, change };
}

function diff({ db: file, world, from, to, near }) {
  const [a, b] = read(file, db => [stateAt(db, world, from), stateAt(db, world, to)]), pairs = [];
  let cells = 0;
  for (const key of new Set([...a.chunks.keys(), ...b.chunks.keys()])) {
    const was = a.chunks.get(key), then = b.chunks.get(key), { cx, cy, cz } = was ?? then;
    if (same(was?.data ?? null, then?.data ?? null)) continue;
    const old = unpack(was?.data), now = unpack(then?.data);
    let n = 0;
    for (let i = 0; i < CHUNK_CELLS; i++) if (old[i] !== now[i]) n++;
    if (!n) continue;
    cells += n;
    pairs.push({ cx, cy, cz, a: was?.data, b: then?.data, far: near ? (cx * 32 + 16 - near[0]) ** 2 + (cz * 32 + 16 - near[2]) ** 2 : 0 });
  }
  pairs.sort((p, q) => p.far - q.far || q.cy - p.cy);      // it begins where the person who asked can see it
  paths.set(world, cellsOf(pairs));
  return { cells, things: thingsBetween(a.props, b.props) };
}

// ── copies ──────────────────────────────────────────────────────────────────
function finish({ file }) {
  fold(file);
  const seen = checkDatabase(file);
  if (!seen.ok) return seen;
  const db = open(file), count = sql => { try { return db.prepare(sql).get().n; } catch { return null; } };
  try {
    return { ...seen, bytes: fs.statSync(file).size, worlds: count('SELECT count(*) AS n FROM worlds WHERE system = 0'), people: count('SELECT count(*) AS n FROM users') };
  } finally { db.close(); }
}

const JOBS = {
  finish, check: ({ file }) => checkDatabase(file), diff,
  map: job => mapOf(job.chunks ?? read(job.db, db => [...stateAt(db, job.world, job.moment).chunks.values()]), job.size),
  more({ world }) {
    const { value, done } = paths.get(world)?.next() ?? { done: true };
    if (done) paths.delete(world);
    return done ? null : value;
  },
  enough({ world }) { paths.delete(world); },
  sync({ db: file }) {
    const db = new DatabaseSync(file);
    try { db.exec('PRAGMA busy_timeout = 2000; PRAGMA synchronous = FULL'); db.prepare('PRAGMA wal_checkpoint(PASSIVE)').all(); } finally { db.close(); }
  },
};

parentPort.on('message', ({ id, name, job }) => {
  try {
    const result = JOBS[name](job ?? {});
    parentPort.postMessage({ id, result }, result instanceof Uint16Array ? [result.buffer] : []);
  } catch (err) { parentPort.postMessage({ id, error: { message: err.message, expose: err.expose === true } }); }
});
