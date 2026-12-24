// The one SQLite file. Everything is synchronous, so a transaction can never be interleaved with another request.
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const MAX_STATEMENTS = 600;
// Another program (a backup, a database viewer) may hold the file. How long one write waits for it, in ms:
const START_WAIT = 4000;                 // while nobody plays yet, and once more when the server stops
const RUN_WAIT = 1500;                   // while people play. Everybody stands still meanwhile, and a page gives up a line that is silent for 4 s
const LEAST_WAIT = 100, BRIEF = 20;      // Windows sleeps in steps of 16 ms, so 20 become up to 80
const NEW_TABLE = /\bcreate\s+(?:virtual\s+)?table\s+(?:if\s+not\s+exists\s+)?["'`[]?([\w-]+)/gi;

const bind = v => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : v);

const BUSY = 5, FULL = 13;               // result codes of SQLite, in the lowest byte
/** Why a write failed: 'locked' (another program holds the file) and 'full' pass by themselves, 'other' may not. */
export const whyNot = err => ({ [BUSY]: 'locked', [FULL]: 'full' })[err?.errcode & 0xff] ?? 'other';

export function createDb(kernel) {
  mkdirSync(kernel.config.dataDir, { recursive: true });
  const raw = new DatabaseSync(join(kernel.config.dataDir, 'quarterlight.db'));
  raw.exec(`PRAGMA busy_timeout = ${START_WAIT}; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA temp_store = MEMORY;`);
  raw.exec('CREATE TABLE IF NOT EXISTS migrations (module TEXT NOT NULL, step TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (module, step)) STRICT');

  let closed = false;

  // ── patience ────────────────────────────────────────────────────────────
  // A short lock costs a pause and nothing else. A long one must not freeze the game: once a wait was in vain, nothing waits again in the same
  // turn of the event loop, so the lines get a breath, and the next waits are shorter and shorter, in the end none at all, until a write works.
  let most = START_WAIT, wait = START_WAIT, set = START_WAIT, inVain = false, hasty = false, held = false;      // held: a hasty write has just met the lock
  function patience(ms) { if (ms !== set && !closed) { raw.exec(`PRAGMA busy_timeout = ${ms}`); set = ms; } }
  function refused(err) {
    if (whyNot(err) !== 'locked') return;
    if (hasty) held = true;
    if (hasty || inVain) return;
    inVain = true;
    wait = wait / 2 < LEAST_WAIT ? 0 : Math.floor(wait / 2);
    patience(0);
    setImmediate(() => { inVain = false; patience(wait); });
  }
  function written() {
    held = false;
    if (!inVain && wait === most) return;
    inVain = false;
    wait = most;
    if (!hasty) patience(wait);
  }
  /** For writes that are tried again anyway, or that nobody misses: fn hardly waits for another program, and not at all when the last such write waited in vain: twenty worlds may want to be saved at once. */
  function brief(fn) {
    if (hasty || depth) return fn();
    hasty = true;
    patience(held ? 0 : Math.min(set, BRIEF));
    try { return fn(); } finally { hasty = false; patience(inVain ? 0 : wait); }
  }
  /** Runs one statement. */
  function ask(how, sql, args) {
    try {
      const result = prepare(sql)[how](...args.map(bind));
      if (how === 'run') written();
      return result;
    } catch (err) { refused(err); throw err; }
  }

  // ── statements ──────────────────────────────────────────────────────────
  const statements = new Map();          // sql -> prepared statement, least recently used first
  function prepare(sql) {
    let st = statements.get(sql);
    if (st) statements.delete(sql);
    else {
      st = raw.prepare(sql);
      if (statements.size >= MAX_STATEMENTS) statements.delete(statements.keys().next().value);
    }
    statements.set(sql, st);
    return st;
  }

  // ── transactions ────────────────────────────────────────────────────────
  let depth = 0;
  let waiting = [];                      // what to tell the world once the outermost transaction is safe: { key, fn }

  function tx(fn) {
    const level = depth, mark = waiting.length;
    try { raw.exec(level ? `SAVEPOINT t${level}` : 'BEGIN IMMEDIATE'); } catch (err) { refused(err); throw err; }
    if (!level) written();
    depth++;
    let result;
    try {
      result = fn();
      if (typeof result?.then === 'function') {
        result.then(null, () => {});     // its own failure is not the news here
        throw new Error('db.tx needs a synchronous function: do the waiting before the transaction');
      }
      raw.exec(level ? `RELEASE t${level}` : 'COMMIT');
    } catch (err) {
      waiting.length = mark;             // nothing happened, so nobody hears of it
      try { raw.exec(level ? `ROLLBACK TO t${level}; RELEASE t${level}` : 'ROLLBACK'); }
      catch { /* SQLite has already rolled back by itself, for example when the disk is full */ }
      throw err;
    } finally { depth--; }
    if (!level && waiting.length) {
      const jobs = latest(waiting);
      waiting = [];
      for (const job of jobs) {
        try { job.fn(); } catch (err) { kernel.log.error('after a transaction:', err); }   // the data is saved either way
      }
    }
    return result;
  }

  /** Runs fn now, or after the outermost commit when a transaction is open. Of several jobs with the same key only the last one runs. */
  function after(fn, key = null) {
    if (depth) waiting.push({ key, fn }); else fn();
  }
  // Decided at the very end: a later job with the same key may have been dropped together with its savepoint.
  const latest = list => {
    const seen = new Set();
    return list.reduceRight((out, job) => {
      if (job.key === null || !seen.has(job.key)) { seen.add(job.key); out.unshift(job); }
      return out;
    }, []);
  };

  // ── migrations ──────────────────────────────────────────────────────────
  // A step is known by its text, not by its position, so several files of one module can each bring their own steps.
  const known = (module, step) => prepare('SELECT 1 FROM migrations WHERE module = ? AND step = ?').get(module, step);

  function migrate(module, steps) {
    const prefix = module === 'kernel' ? '' : `${module.replaceAll('-', '_')}_`;
    const repeats = new Map();
    for (const sql of steps) {
      const text = sql.replace(/\s+/g, ' ').trim(), nth = repeats.get(text) ?? 0;
      repeats.set(text, nth + 1);
      const step = createHash('sha256').update(`${nth}:${text}`).digest('hex').slice(0, 24);
      if (known(module, step)) continue;
      for (const [, table] of sql.matchAll(NEW_TABLE)) {
        if (!table.replaceAll('-', '_').startsWith(prefix)) throw new Error(`table "${table}" must be named "${prefix}..."`);
      }
      try {
        tx(() => {
          raw.exec(sql);
          prepare('INSERT INTO migrations VALUES (?, ?, ?)').run(module, step, kernel.now());
        });
      } catch (err) {
        throw new Error(`migration of "${module}" failed: ${err.message}. The step begins with "${text.slice(0, 70)}". Steps that already ran must never be edited, add a new one instead.`);
      }
    }
  }

  return {
    raw,
    get: (sql, ...args) => ask('get', sql, args),
    all: (sql, ...args) => ask('all', sql, args),
    run: (sql, ...args) => ask('run', sql, args),
    tx,
    migrate: steps => migrate('kernel', steps),
    _migrate: migrate,
    _after: after,
    _brief: brief,
    /** People are here now, or they are leaving and everything has to be written. */
    _playing(on) { most = wait = on ? RUN_WAIT : START_WAIT; if (!inVain) patience(wait); },
    _close() {
      if (closed) return;
      statements.clear();
      try { raw.exec('PRAGMA optimize'); } catch { /* it only makes the next start quicker, and a held or full file must not keep us from closing it */ }
      closed = true;
      raw.close();
    },
  };
}
