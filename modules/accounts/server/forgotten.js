// A new password for somebody who has forgotten everything: the last way back, for whoever sits at the computer the place runs on.
// It works on the files alone, while the server is stopped. Nothing in the running game leads here, and no browser can reach it.
//
//   accountsOf(dataDir)                      [{ name, role, seen }], whoever looks after the place first. Empty when there is no database
//   newPassword(dataDir, name, password, users)     -> { ok, text, name }. Never throws. text is a sentence for the window
//
// A module does not import the kernel, so whoever calls it hands over how the kernel reads names and passwords: import * as users from server/kernel/users.js.
//
// Like every new password it signs out all browsers of that name and ends a printed recovery code. The person is told at the next visit, and the log
// of the Front desk keeps a line: whoever can do this for a friend must not be able to do it behind their back.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATABASE = 'quarterlight.db';
const WAIT_MS = 2500;                     // a server that is just stopping lets go of the file in this time
const RANK = { admin: 0, mod: 1, user: 2 };
const NOTE = 'You have a new password, set on the computer this place runs on.';
const SAY = { admin: 'If it was not you, somebody else has used this computer.', other: 'If you did not ask for it, talk to whoever runs it.' };

const refuse = message => { throw Object.assign(new Error(message), { expose: true }); };

function open(dataDir) {
  const file = path.join(dataDir, DATABASE);
  if (!fs.existsSync(file)) refuse('There is no Quarterlight here yet: nobody has played on this computer.');
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout = ${WAIT_MS}`);
  return db;
}
const has = (db, table) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table);
const people = db => (has(db, 'users') ? db.prepare('SELECT * FROM users').all() : refuse('This is not a Quarterlight database.')).filter(r => !r.gone);

export function accountsOf(dataDir) {
  let db = null;
  try {
    db = open(dataDir);
    return people(db).filter(r => r.role !== 'guest').sort((a, b) => RANK[a.role] - RANK[b.role] || b.seen - a.seen).map(({ name, role, seen }) => ({ name, role, seen }));
  } catch { return []; } finally { db?.close(); }
}

/** SQLite gives the file up as a single one only when nobody else has it open. The server asks for its own way of writing again at its next start. */
function alone(db) {
  let mode;
  try { ({ journal_mode: mode } = db.prepare('PRAGMA journal_mode = DELETE').get()); } catch (err) { if (!/locked|busy/i.test(err.message)) throw err; }
  if (mode !== 'delete') refuse('Quarterlight is still running. Close its window first, then try again.');
}

function write(db, user, pass) {
  const at = Date.now(), columns = new Set(db.prepare('PRAGMA table_info(users)').all().map(c => c.name));
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`UPDATE users SET pass = ?${columns.has('recovery') ? ', recovery = NULL, recovery_at = NULL' : ''} WHERE id = ?`).run(pass, user.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
    if (has(db, 'kv')) {
      const place = ['accounts', `user:${user.id}`], old = db.prepare("SELECT value FROM kv WHERE module = ? AND scope = ? AND key = 'notes'").get(...place);      // read out in the city, see later() in safety.js
      const put = (key, value) => db.prepare('INSERT INTO kv VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET value = excluded.value').run(...place, key, JSON.stringify(value));
      put('notes', [...(old ? JSON.parse(old.value) : []), { kind: 'warn', text: `${NOTE} ${SAY[user.role] ?? SAY.other}` }]);
      put('reset', 1);                                                          // way.js offers to choose one of one's own
    }
    if (has(db, 'accounts_log')) {
      db.prepare('INSERT INTO accounts_log (at, by_id, by_name, action, target_id, target_name, detail) VALUES (?, NULL, ?, ?, ?, ?, ?)')
        .run(at, 'The house', 'password', user.id, user.name, 'On the computer this place runs on, while the server was stopped');
    }
    db.exec('COMMIT');
  } catch (err) { db.exec('ROLLBACK'); throw err; }
}

export async function newPassword(dataDir, name, password, { meantBy, readPassword, hashPassword }) {
  let db = null;
  try {
    const secret = readPassword(password, refuse), pass = await hashPassword(secret);
    db = open(dataDir);
    const user = meantBy(people(db), String(name ?? ''));
    if (!user) refuse(`Nobody here is called ${String(name ?? '').trim() || 'that'}.`);
    if (user.role === 'guest') refuse(`${user.name} is a guest and has no password. Guests come back in the browser they played in.`);
    alone(db);
    write(db, user, pass);
    return { ok: true, text: `${user.name} has a new password. All browsers are signed out, and a recovery code printed before does not work any more.`, name: user.name };
  } catch (err) {
    const text = err.expose ? err.message : /locked|busy/i.test(err.message) ? 'Another program is using the file with the worlds. Close it, then try again.' : `That did not work: ${err.message}.`;
    return { ok: false, text: `${text} Nothing was changed.`, name: null };
  } finally { db?.close(); }
}
