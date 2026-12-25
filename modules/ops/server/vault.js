// Copies of everything and the tape of every world. This file makes the copies while people play; tape.js records single worlds.
// Owner: W20.2.
import fs from 'node:fs';
import path from 'node:path';
import { backup } from 'node:sqlite';
import { Worker } from 'node:worker_threads';
import { bytes } from '../shared/words.js';
import { DATABASE, RESERVE, dropCopy, freeBytes, listCopies, liveBytes, markDamaged, newName, prune, spoken, writeNote } from './copies.js';
import { COPY_NAME, deskOf, launcherOf, readJson } from './files.js';
import { createTape } from './tape.js';

const HOUR = 3600000;
const FIRST_MS = 5 * 60000;              // a server that has no copy at all makes one this long after its start
const LOOK_MS = 30000;                   // how often we ask whether a copy is due
const AGAIN_MS = 10 * 60000;             // after a copy that did not work
const PAGES = 16;                        // of 4 kB in one step of a copy: between two steps the game goes on
const SAVED_WITHIN = 15000;              // the kernel writes what was built within about a second
const IDLE_MS = 30000;                   // the thread goes away when nobody needs it

/** The thread of vault-worker.js. It starts with the first question and leaves when it has been idle. */
export function createHand(log) {
  const waiting = new Map();             // id -> { done, fail }
  let worker = null, nextId = 1, timer = null, closed = false;

  function broke(line, err) {
    if (line !== worker) return;
    worker = null;
    for (const { fail } of waiting.values()) fail(err);
    waiting.clear();
  }
  function start() {
    const line = worker = new Worker(new URL('./vault-worker.js', import.meta.url), { execArgv: ['--disable-warning=ExperimentalWarning'] });
    line.unref();
    line.on('message', ({ id, result, error }) => {
      const w = waiting.get(id);
      waiting.delete(id);
      if (!waiting.size) { line.unref(); rest(); }
      if (error) w?.fail(Object.assign(new Error(error.message), error.expose && { expose: true, status: 400 })); else w?.done(result);
    });
    line.on('error', err => { log.error('the thread for copies and tapes broke:', err); broke(line, err); });
    line.on('exit', () => broke(line, new Error('the thread for copies and tapes has ended')));
  }
  function rest() {
    clearTimeout(timer);
    timer = setTimeout(() => { if (!waiting.size) { const line = worker; worker = null; line?.terminate(); } }, IDLE_MS);
    timer.unref();
  }
  return {
    ask(name, job) {
      if (closed) return Promise.reject(new Error('the server is stopping'));
      clearTimeout(timer);
      if (!worker) start();
      worker.ref();
      return new Promise((done, fail) => { const id = nextId++; waiting.set(id, { done, fail }); worker.postMessage({ id, name, job }); });
    },
    async close() {
      closed = true;
      clearTimeout(timer);
      const line = worker;
      broke(line, new Error('the server is stopping'));
      await line?.terminate();
    },
  };
}

/** Makes and keeps the copies. free: bytes on the disk, given by tests. */
export function createCopier(k, hand, { free = () => freeBytes(k.config.dataDir) } = {}) {
  const { dataDir } = k.config, dir = deskOf(dataDir).copies, began = Date.now();
  const writes = () => k.db.get('SELECT total_changes() AS n').n;
  let busy = null, last = null, seen = null, notBefore = 0;

  /** Did anything change since the newest copy? Before the first copy of this run the clock of the file has to answer. */
  function changed(newest) {
    if (seen !== null) return writes() !== seen;
    const touched = Math.max(...['', '-wal'].map(side => { try { return fs.statSync(path.join(dataDir, DATABASE + side)).mtimeMs; } catch { return 0; } }));
    return !newest || touched > newest.at;
  }
  const automatic = () => listCopies(dataDir).filter(c => !c.damaged && (c.kind === 'hourly' || c.kind === 'daily'));
  /** When the next copy is made by itself, provided that something changes until then. */
  function due() {
    const [newest] = automatic();
    return Math.max(notBefore, newest ? Math.min(newest.at, Date.now()) + HOUR : began + FIRST_MS);
  }

  async function make(kind, label) {
    fs.mkdirSync(dir, { recursive: true });
    const need = liveBytes(dataDir), room = free();
    if (room !== null && room - need < RESERVE) {
      throw Object.assign(new Error(`No copy was made: it needs ${bytes(need)}, only ${bytes(room)} are free, and ${bytes(RESERVE)} should stay free. Make room on the disk.`), { expose: true, status: 400 });
    }
    const at = Date.now(), file = newName(dataDir, kind, at), full = path.join(dir, file), half = `${full}.part`, mark = writes();
    try {
      await backup(k.db.raw, half, { rate: PAGES });
      const made = await hand.ask('finish', { file: half });
      if (!made.ok) throw new Error(made.text);
      writeNote(dataDir, file, { at, label, worlds: made.worlds, people: made.people });
      await calmly(() => fs.renameSync(half, full));
      seen = mark;
      prune(dataDir, [file]);
      k.bus.emit('ops:copied', { file, bytes: made.bytes, kind });
      k.log.info(`copied everything to ${file} (${bytes(made.bytes)}) in ${Date.now() - at} ms`);
      return file;
    } catch (err) {
      for (const f of [half, `${half}-wal`, `${half}-shm`, `${half}-journal`, `${full.slice(0, -3)}.json`]) try { fs.rmSync(f, { force: true }); } catch { /* swept at the next start */ }
      throw err;
    }
  }
  /** Virus scanners like to look at a new file for a moment. */
  async function calmly(fn) {
    for (let i = 0; ; i++) {
      try { return fn(); } catch (err) { if (i === 40 || !['EPERM', 'EBUSY', 'EACCES'].includes(err.code)) throw err; }
      await new Promise(done => setTimeout(done, 50));
    }
  }

  /** One copy at a time. Rejects with a sentence for people. */
  function copy(kind, label = '') {
    if (busy) return Promise.reject(Object.assign(new Error('A copy is being made right now. One moment.'), { expose: true, status: 400 }));
    const job = busy = make(kind, label).then(file => {
      last = { ok: true, text: 'The last copy is whole.', at: Date.now() };
      return file;
    }, err => {
      const text = err.expose ? err.message : err.code === 'ENOSPC' || /disk is full/i.test(err.message) ? 'No copy was made: the disk is full.' : 'No copy was made. The log of the server says why.';
      last = { ok: false, text, at: Date.now() };
      notBefore = Date.now() + AGAIN_MS;
      if (err.expose) k.log.error(text); else k.log.error('a copy could not be made:', err);
      throw Object.assign(new Error(text), { expose: true, status: 400 });
    }).finally(() => { busy = null; });
    return job;
  }

  /** Makes the copy that is due, if any. The first one of a day is kept for a week. */
  async function look() {
    if (busy || Date.now() < due()) return null;
    const all = automatic();
    if (!changed(all[0])) return null;
    const today = new Date().toDateString(), kind = all.some(c => c.kind === 'daily' && new Date(c.at).toDateString() === today) ? 'hourly' : 'daily';
    try { return await copy(kind); } catch { return null; }      // said and noted already
  }

  /** What a power cut left behind. */
  function sweep() {
    try { for (const f of fs.readdirSync(dir)) if (/\.db\.part(-\w+)?$/.test(f)) fs.rmSync(path.join(dir, f), { force: true }); } catch { /* there is no folder yet */ }
  }
  /** How the last thing went: a copy of this run, or going back, which only the launcher can tell. */
  function outcome() {
    const o = readJson(deskOf(dataDir).outcome), back = o?.do === 'restore' && Number.isFinite(o.at) ? { ok: o.ok === true, text: String(o.text ?? '').slice(0, 300), at: o.at } : null;
    return back && (!last || back.at > last.at) ? back : last;
  }
  return {
    copy, look, sweep, idle: () => busy?.catch(() => {}),
    get busy() { return busy !== null; },
    state: () => ({ copies: listCopies(dataDir), next: Math.max(0, due() - Date.now()), busy: busy !== null, folder: dir, free: free(), launcher: launcherOf(dataDir) !== null, last: outcome() }),
  };
}

/** create(o) -> { start?, stop? }. o: see index.js. */
export function create(o) {
  const { k } = o, { dataDir } = k.config;
  k.users.past(() => { const p = readJson(deskOf(dataDir).past); return Number.isFinite(p?.to) && Number.isFinite(p.at) ? { to: spoken(p.to), at: p.at } : null; });
  const hand = createHand(k.log), copier = createCopier(k, hand), tape = createTape(o, hand);
  const need = file => {
    const copy = COPY_NAME.test(file) ? listCopies(dataDir).find(c => c.file === file) : null;
    return copy ?? k.fail('That copy is not there any more.');
  };

  /** What was built a moment ago is only in the memory of the rooms, and a copy "as it is now" has to have it. */
  async function written() {
    const begun = k.now();
    while (!k.rooms.all().every(room => room.saved(begun))) {
      if (k.now() - begun > SAVED_WITHIN) k.fail('No copy was made: the worlds cannot be saved right now, so what was just built would be missing in it. The page Now says what to do.');
      await new Promise(done => k.after(50, done));
    }
  }

  o.on('vault', { rate: [60, 10] }, () => copier.state());
  o.on('keep', { rate: [6, 60] }, async (ctx, { label }) => {
    await written();
    await copier.copy('hand', label);
    k.log.info(`${ctx.user.name} made a copy of everything`);
    return copier.state();
  });
  o.on('drop', { rate: [30, 60] }, (ctx, { file }) => {
    need(file);
    if (copier.busy) k.fail('A copy is being made right now. One moment.');
    try { dropCopy(dataDir, file); } catch (err) { k.log.warn(`${file} could not be deleted:`, err.message); k.fail('That copy could not be deleted. Another program may be holding on to it.'); }
    k.log.info(`${ctx.user.name} deleted the copy ${file}`);
    return copier.state();
  });
  o.on('back', { rate: [10, 60] }, async (ctx, { file, seconds }) => {
    const { at } = need(file);
    if (!o.closing.launcher()) k.fail('Quarterlight was not started with START.bat, so it cannot do this by itself. Close it and start it with START.bat.');
    if (copier.busy) k.fail('A copy is being made right now. One moment.');
    const whole = await hand.ask('check', { file: path.join(deskOf(dataDir).copies, file) });
    if (!whole.ok) {
      if (whole.damaged) try { markDamaged(dataDir, file); } catch (err) { k.log.warn(`the note beside ${file} could not be written:`, err.message); }
      k.fail(`${whole.text} Nothing was changed.`);
    }
    return { at: o.closing.ask({ do: 'restore', file }, { by: ctx.user, why: `Everything here goes back to ${spoken(at)}.`, to: spoken(at), seconds }) };
  });

  return {
    start() {
      copier.sweep();
      k.every(LOOK_MS, () => copier.look());
      tape.start();
    },
    async stop() {
      await tape.stop();
      await copier.idle();
      await hand.close();
    },
  };
}
