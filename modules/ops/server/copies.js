// Copies of the database as files, without a kernel: the launcher uses this too. Owner: W20.2.
// A copy is one database file in <data>/backups with a small .json of the same name beside it (when, why, how much is in it).
// Everything here is synchronous. listCopies, checkDatabase and swapIn never throw.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { KEEP } from '../shared/ids.js';
import { bytes } from '../shared/words.js';
import { COPY_NAME, deskOf, readJson, writeJson } from './files.js';

export const DATABASE = 'quarterlight.db';
/** This much stays free on the disk, whatever happens. */
export const RESERVE = 200 * 1024 * 1024;

const KINDS = Object.keys(KEEP);
const SIDES = ['-wal', '-shm', '-journal'];                // what SQLite keeps beside a database that is in use
const HEAD = 'SQLite format 3\0';
const NEEDED = ['migrations', 'users', 'worlds'];          // without these it is some other database
const RUBBLE = 'Was damaged, kept all the same';           // the name of a damaged database that was put aside
const PATIENCE_MS = 3000;                                  // Windows holds on to a file for a moment after its program has ended

const sleep = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const two = n => String(n).padStart(2, '0');
const sizeOf = file => { try { return fs.statSync(file).size; } catch { return 0; } };

/** "23 December, 21:40" */
export const spoken = at => {
  const d = new Date(at);
  return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}, ${two(d.getHours())}:${two(d.getMinutes())}`;
};

/** Tries again while Windows, a virus scanner or a program that is just ending still holds the file. */
function patient(fn) {
  const until = Date.now() + PATIENCE_MS;
  for (;;) {
    try { return fn(); } catch (err) {
      if (!['EPERM', 'EBUSY', 'EACCES'].includes(err.code) || Date.now() > until) throw err;
      sleep(40);
    }
  }
}

// ── names and lists ─────────────────────────────────────────────────────────

/** A free name for a new copy: hourly-20261223-214005.db */
export function newName(dataDir, kind, at = Date.now()) {
  const d = new Date(at), { copies } = deskOf(dataDir);
  const base = `${kind}-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
  for (let n = 1; ; n++) {
    const name = n === 1 ? `${base}.db` : `${base}-${n}.db`;
    if (!fs.existsSync(path.join(copies, name))) return name;
  }
}

const noteOf = file => `${file.slice(0, -3)}.json`;
/** Writes the note beside a copy: { at, label, worlds, people, damaged? }. */
export const writeNote = (dataDir, file, note) => writeJson(noteOf(path.join(deskOf(dataDir).copies, file)), { v: 1, ...note });

function describe(dir, file) {
  const stat = fs.statSync(path.join(dir, file));
  if (!stat.isFile()) return null;
  const note = readJson(noteOf(path.join(dir, file))) ?? {}, kind = KINDS.find(k => file.startsWith(`${k}-`)) ?? 'hand';
  const count = v => (Number.isInteger(v) && v >= 0 ? v : null);
  // Somebody may have put a file here by hand: then its own date is all we know.
  return { file, at: Number.isFinite(note.at) ? note.at : Math.round(stat.mtimeMs), bytes: stat.size, kind, label: typeof note.label === 'string' ? note.label.slice(0, 60) : '', worlds: count(note.worlds), people: count(note.people),
    damaged: note.damaged === true || (kind === 'before' && note.label === RUBBLE) };
}
/** Remembers that somebody looked into this copy and found it damaged. */
export function markDamaged(dataDir, file) {
  const { at, label, worlds, people } = describe(deskOf(dataDir).copies, file);
  writeNote(dataDir, file, { at, label, worlds, people, damaged: true });
}

/** The copies in <data>/backups, newest first: [{ file, at, bytes, kind, label, worlds, people, damaged }]. worlds and people are null when nobody counted. damaged: as far as anybody has looked. */
export function listCopies(dataDir) {
  try {
    const dir = deskOf(dataDir).copies, out = [];
    for (const file of fs.readdirSync(dir)) {
      if (!COPY_NAME.test(file)) continue;
      try { const copy = describe(dir, file); if (copy) out.push(copy); } catch { /* it was deleted while we looked */ }
    }
    return out.sort((a, b) => b.at - a.at || (a.file < b.file ? 1 : -1));
  } catch { return []; }
}

/** A copy that somebody has laid into the folder of the worlds goes in among the others, whatever it is called there. Returns its name. Throws when another program holds it. */
export function takeIn(dataDir, file) {
  const from = path.join(dataDir, file), { copies: dir } = deskOf(dataDir), own = file.toLowerCase();
  const name = COPY_NAME.test(own) && !fs.existsSync(path.join(dir, own)) ? own : newName(dataDir, 'hand', fs.statSync(from).mtimeMs);
  fs.mkdirSync(dir, { recursive: true });
  for (const side of ['-wal', '']) if (fs.existsSync(from + side)) patient(() => fs.renameSync(from + side, path.join(dir, name + side)));
  return name;
}

/** Deletes a copy and everything that belongs to it. False when there was none. */
export function dropCopy(dataDir, file) {
  if (!COPY_NAME.test(file)) return false;
  const full = path.join(deskOf(dataDir).copies, file);
  if (!fs.existsSync(full)) return false;
  patient(() => fs.rmSync(full));
  for (const extra of [noteOf(full), ...SIDES.map(s => full + s)]) try { fs.rmSync(extra, { force: true }); } catch { /* a leftover harms nobody */ }
  return true;
}

/** Lets go of the oldest copies of each kind. Damaged ones are counted apart, so they never push out a good one. spare: names that must stay. Returns what was deleted. */
export function prune(dataDir, spare = []) {
  const all = listCopies(dataDir), gone = [];
  for (const kind of KINDS) for (const damaged of [false, true]) {
    for (const { file } of all.filter(c => c.kind === kind && c.damaged === damaged).slice(KEEP[kind])) {
      if (spare.includes(file)) continue;
      try { if (dropCopy(dataDir, file)) gone.push(file); } catch { /* the next time */ }
    }
  }
  return gone;
}

/** Free bytes on the disk of a folder, or null when the system does not say. */
export function freeBytes(dir) {
  try { const s = fs.statfsSync(dir); return s.bavail * s.bsize; } catch { return null; }
}
/** The size of the live database with everything beside it. */
export const liveBytes = dataDir => ['', ...SIDES].reduce((n, side) => n + sizeOf(path.join(dataDir, DATABASE + side)), 0);

// ── is it whole? ────────────────────────────────────────────────────────────

/** Is this database file whole? Never throws and changes nothing. -> { ok, text }, with damaged: true when it is beyond help and not only out of reach */
export function checkDatabase(file) {
  const no = text => ({ ok: false, text }), damaged = text => ({ ok: false, text, damaged: true });
  let db = null, sides = [];
  try {
    if (typeof file !== 'string' || !fs.existsSync(file)) return no('This copy is not there any more.');
    const fd = fs.openSync(file, 'r'), head = Buffer.alloc(16);
    try { fs.readSync(fd, head, 0, 16, 0); } finally { fs.closeSync(fd); }
    if (head.toString('latin1') !== HEAD) return damaged('This copy is damaged: it does not begin like a database.');
    // Reading a database that was in use makes two helper files. Beside a copy they are litter; beside the live database they are not ours.
    if (path.basename(path.dirname(file)) === 'backups') sides = SIDES.map(s => file + s).filter(f => !fs.existsSync(f));
    // Nobody has it open when nothing stands beside it: read like that, it leaves no traces either.
    const at = pathToFileURL(file);
    if (!SIDES.some(s => fs.existsSync(file + s))) at.search = '?immutable=1';
    db = new DatabaseSync(at, { readOnly: true });
    db.exec('PRAGMA busy_timeout = 2000');
    const [first] = db.prepare('PRAGMA integrity_check(1)').all().map(r => r.integrity_check);
    if (first !== 'ok') return damaged('This copy is damaged: parts of it cannot be read.');
    const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(r => r.name));
    if (!NEEDED.every(t => tables.has(t))) return no('This is not a Quarterlight database.');
    return { ok: true, text: 'This copy is whole.' };
  } catch (err) {
    return /malformed|not a database|corrupt/i.test(err.message) ? damaged('This copy is damaged and cannot be read.') : no(`This copy cannot be opened: ${err.message}.`);
  } finally {
    try { db?.close(); } catch { /* it never opened */ }
    for (const f of sides) try { fs.rmSync(f, { force: true }); } catch { /* nothing depends on it */ }
  }
}

/** Puts what still stands in the -wal file into the database itself, so that it is one single file. Throws when it is damaged or in use. */
export function fold(file) {
  const db = new DatabaseSync(file);
  try {
    db.exec('PRAGMA busy_timeout = 2500');
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    const { journal_mode: mode } = db.prepare('PRAGMA journal_mode = DELETE').get();
    if (mode !== 'delete') throw new Error('database is locked');
  } finally { db.close(); }
}

// ── going back ──────────────────────────────────────────────────────────────

const removeWith = file => { for (const side of ['', ...SIDES]) patient(() => fs.rmSync(file + side, { force: true })); };

/**
 * A copy brings worlds back, never a lock: whoever has a password now keeps it, with their recovery code and exactly the browsers that are signed in now.
 * Otherwise a stolen account would go back to the thief. ready: the prepared copy, live: the database that is being left.
 * Left alone: guests, who have no other way in than the browser the copy knows, and people only one side knows. False when nothing was carried over: it could not be,
 * or the copy knows newer locks than what is being left, because somebody had laid an older copy in by hand.
 */
function carryLocks(ready, live) {
  let db = null;
  try {
    db = new DatabaseSync(ready);
    db.exec('PRAGMA busy_timeout = 2500');
    db.prepare('ATTACH ? AS was').run(live);
    // An older Quarterlight has fewer columns, and the server adds them only at its next start.
    const columns = (side, table) => db.prepare(`PRAGMA ${side}.table_info(${table})`).all().map(c => c.name);
    const [users, wasUsers, sessions, wasSessions] = ['users', 'sessions'].flatMap(t => [columns('main', t), columns('was', t)]);
    if (![users, wasUsers].every(c => c.includes('pass')) || !sessions.length || !wasSessions.length) return false;
    const both = `FROM was.users AS w JOIN main.users AS m ON m.id = w.id WHERE w.pass IS NOT NULL${users.includes('gone') ? ' AND m.gone IS NULL' : ''}`;
    const kv = columns('main', 'kv').length > 0 && columns('was', 'kv').length > 0;
    if (kv) {
      // How far the locks of a side reach, on the clock of modules/accounts/server/turned.js. lost: the stretch of it whose locks the present state has never known.
      const age = side => db.prepare(`SELECT max(CAST(value AS INTEGER)) AS n FROM ${side}.kv WHERE module = 'accounts' AND scope = 'global' AND key IN ('accounts-clock', 'accounts-locks')`).get().n ?? 0;
      const [after, until] = JSON.parse(db.prepare("SELECT value FROM was.kv WHERE module = 'accounts' AND scope = 'global' AND key = 'accounts-lost'").get()?.value ?? '[0, 0]'), here = age('main');
      if (here > age('was') || (here > after && here <= until)) return false;
    }

    db.exec('BEGIN');
    // Somebody whose password was set at this computer (tools/password.mjs) is promised to hear of it, also when that visit comes only after this.
    if (kv) db.exec(`INSERT OR REPLACE INTO main.kv (module, scope, key, value) SELECT module, scope, key, value FROM was.kv
      WHERE module = 'accounts' AND key = 'notes' AND scope IN (SELECT 'user:' || w.id ${both} AND m.pass IS NOT w.pass)`);
    // A guest of that time who has a password today keeps it too, and with it the role an account has.
    const codes = ['recovery', 'recovery_at'].filter(c => users.includes(c)).map(c => `, ${c} = ${wasUsers.includes(c) ? `w.${c}` : 'NULL'}`).join('');
    db.exec(`UPDATE main.users AS u SET pass = w.pass, role = CASE WHEN u.role = 'guest' THEN w.role ELSE u.role END${codes} FROM was.users AS w WHERE w.id = u.id AND u.id IN (SELECT w.id ${both})`);
    db.exec(`DELETE FROM main.sessions WHERE user_id IN (SELECT w.id ${both})`);
    const from = { id: 'lower(hex(randomblob(10)))' }, taken = sessions.filter(c => wasSessions.includes(c) || from[c]);
    db.exec(`INSERT INTO main.sessions (${taken.join(', ')}) SELECT ${taken.map(c => (wasSessions.includes(c) ? c : from[c])).join(', ')} FROM was.sessions WHERE user_id IN (SELECT w.id ${both})`);
    // For modules/accounts/server/turned.js, which tells the log what counts: this went well when the clock of the log stood here. A copy laid in by hand has no such note, or an old one.
    if (kv) db.exec(`INSERT OR REPLACE INTO main.kv (module, scope, key, value) SELECT 'accounts', 'global', 'accounts-locks', CAST(max(CAST(value AS INTEGER)) AS TEXT) FROM was.kv
      WHERE module = 'accounts' AND scope = 'global' AND key IN ('accounts-clock', 'accounts-locks') HAVING count(*) > 0`);
    if (kv) db.exec(`DELETE FROM main.kv WHERE module = 'accounts' AND scope = 'global' AND key = 'accounts-lost';
      INSERT INTO main.kv (module, scope, key, value) SELECT module, scope, key, value FROM was.kv WHERE module = 'accounts' AND scope = 'global' AND key = 'accounts-lost'`);
    db.exec('COMMIT');
    return true;
  } catch { return false; } finally { try { db?.close(); } catch { /* what was not committed is not in it */ } }      // going back must not fail for this: the answer says it
}

/** Keeps the present database as a copy of kind "before", whole or not. Returns its name. */
function keepPresent(dataDir, live, whole) {
  const dir = deskOf(dataDir).copies, at = Date.now(), name = newName(dataDir, 'before', at), to = path.join(dir, name);
  // The helper files first and the database last: only its name makes it a copy, so half of one never shows up in the list.
  for (const side of [...SIDES, '']) {
    if (!fs.existsSync(live + side)) continue;
    if (side) { patient(() => fs.copyFileSync(live + side, to + side)); continue; }
    patient(() => fs.copyFileSync(live, `${to}.part`));
    if (sizeOf(`${to}.part`) !== sizeOf(live)) throw new Error('the present state could not be copied completely');
    patient(() => fs.renameSync(`${to}.part`, to));
  }
  try { writeNote(dataDir, name, { at, label: whole ? 'Before going back' : RUBBLE, worlds: null, people: null, damaged: !whole }); } catch { /* the name says enough */ }
  return name;
}

/**
 * Puts a copy in the place of the live database. The server must be stopped. The present state is kept as a copy of kind "before".
 * Passwords and sign-ins stay as they are now, see carryLocks. text says so when they could not.
 * Never throws and never leaves the folder without a database: -> { ok, text, kept: file name | null }
 */
export function swapIn(dataDir, file) {
  let kept = null, ready = null, locked = false;
  const no = text => ({ ok: false, text: `${text} Nothing was changed.`, kept });
  try {
    if (typeof dataDir !== 'string' || typeof file !== 'string' || !COPY_NAME.test(file)) return no('That is not the name of a copy.');
    const dir = deskOf(dataDir).copies, from = path.join(dir, file), live = path.join(dataDir, DATABASE), about = listCopies(dataDir).find(c => c.file === file);
    const good = checkDatabase(from);
    if (!good.ok) return no(good.text);

    const free = freeBytes(dataDir), need = sizeOf(from) + sizeOf(`${from}-wal`) + liveBytes(dataDir) + 16 * 1024 * 1024;
    if (free !== null && free < need) return no(`There is too little room on the disk: ${bytes(need)} are needed and ${bytes(free)} are free.`);

    // The new one is laid ready beside the old one and looked at once more, so that the exchange itself is a single step.
    ready = `${live}.new`;
    removeWith(ready);
    for (const side of ['', '-wal']) if (fs.existsSync(from + side)) fs.copyFileSync(from + side, ready + side);
    fold(ready);
    const again = checkDatabase(ready);
    if (!again.ok) { removeWith(ready); return no('The copy could not be prepared. Try another one.'); }

    if (fs.existsSync(live)) {
      let whole = true;
      try { fold(live); } catch (err) {
        if (/locked|busy/i.test(err.message)) { removeWith(ready); return no('The database is still in use. Is the server still running?'); }
        whole = false;                                     // that may be the very reason for going back
      }
      whole &&= !checkDatabase(live).damaged;                    // a hole in the middle does not show before somebody reads there
      locked = whole && carryLocks(ready, live);
      kept = keepPresent(dataDir, live, whole);
    }
    // Old helper files beside a new database would be read into it.
    for (const side of SIDES) patient(() => fs.rmSync(live + side, { force: true }));
    patient(() => fs.renameSync(ready, live));
    prune(dataDir, [file, kept]);
    try { writeJson(deskOf(dataDir).past, { to: about?.at ?? Date.now(), at: Date.now() }); } catch { /* then they only read that they are signed out */ }
    return { ok: true, text: `Quarterlight is back at the copy of ${spoken(about?.at ?? Date.now())}.${kept ? ' How it was before is kept among the copies.' : ''}${locked ? '' : ' The passwords and sign-ins of that time count again.'}`, kept };
  } catch (err) {
    if (ready) try { removeWith(ready); } catch { /* the next attempt clears it away */ }
    const why = err.code === 'ENOSPC' ? 'The disk is full.' : `Going back did not work: ${err.message}.`;
    return { ok: false, text: `${why} Everything is still as it was before.`, kept };
  }
}
