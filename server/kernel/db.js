// The one SQLite file. Everything is synchronous, so a transaction can never be interleaved with another request.
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const MAX_STATEMENTS = 600;
const NEW_TABLE = /\bcreate\s+(?:virtual\s+)?table\s+(?:if\s+not\s+exists\s+)?["'`[]?([\w-]+)/gi;

const bind = v => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : v);

export function createDb(kernel) {
  mkdirSync(kernel.config.dataDir, { recursive: true });
  const raw = new DatabaseSync(join(kernel.config.dataDir, 'quarterlight.db'));
  raw.exec('PRAGMA busy_timeout = 4000; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA temp_store = MEMORY;');
  raw.exec('CREATE TABLE IF NOT EXISTS migrations (module TEXT NOT NULL, step TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (module, step)) STRICT');

  let closed = false;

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
    raw.exec(level ? `SAVEPOINT t${level}` : 'BEGIN IMMEDIATE');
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
    get: (sql, ...args) => prepare(sql).get(...args.map(bind)),
    all: (sql, ...args) => prepare(sql).all(...args.map(bind)),
    run: (sql, ...args) => prepare(sql).run(...args.map(bind)),
    tx,
    migrate: steps => migrate('kernel', steps),
    _migrate: migrate,
    _after: after,
    _close() {
      if (closed) return;
      closed = true;
      statements.clear();
      raw.exec('PRAGMA optimize');
      raw.close();
    },
  };
}
