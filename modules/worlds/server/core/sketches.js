// Miniatures of worlds. A thread of our own shrinks a world to at most 96 blocks across, so neither the room clock nor the queue in which
// new worlds are built ever waits for a picture. Miniatures of real worlds are kept in the database and drawn again when the world has changed.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';

const JOB_LIMIT_MS = 20000;
const IDLE_MS = 45000;
const FRESH_MS = 180000;                 // a world somebody is building in is not drawn again for every visitor
const KEEP = 60;                         // miniatures of worlds that do not exist yet, in memory
const VERSION = 1;                       // raise it when the format or the drawing changes

export function createSketches(k, w) {
  const { db, log } = k;
  db.migrate(['CREATE TABLE worlds_sketches (world_id TEXT PRIMARY KEY, version INTEGER NOT NULL, made INTEGER NOT NULL, data BLOB NOT NULL) STRICT']);
  const queue = [], drafts = new Map(), running = new Map();
  let worker = null, busy = null, timer = 0, closed = false, nextId = 1;

  // ── the thread ──────────────────────────────────────────────────────────
  /** The files of all running modules: what a template may use. */
  function files() {
    const dir = k.config.modulesDir;
    return k.modules.list().filter(m => m.on).map(m => {
      const file = (...p) => { const f = join(dir, m.id, ...p); return existsSync(f) ? pathToFileURL(f).href : null; };
      return { id: m.id, shared: m.shared ? file('shared', 'index.js') : null, worlds: file('server', 'worlds.js') };
    });
  }
  function start() {
    const line = worker = new Worker(new URL('./sketch-worker.js', import.meta.url), {
      workerData: { modules: files(), builder: pathToFileURL(join(k.config.root, 'server', 'kernel', 'builder.js')).href }, execArgv: ['--disable-warning=ExperimentalWarning'],
    });
    line.on('message', m => { if (line === worker && busy?.id === m.id) done(m); });
    line.on('error', err => { if (line === worker) broke(err); });
    line.on('exit', () => { if (line === worker) broke(new Error('the sketch thread ended')); });
  }
  function stop() {
    const line = worker;
    worker = null;
    clearTimeout(timer);
    return line?.terminate();
  }
  function next() {
    clearTimeout(timer);
    if (busy || closed) return;
    busy = queue.shift() ?? null;
    if (!busy) {
      worker?.unref();
      timer = setTimeout(stop, IDLE_MS);
      timer.unref();
      return;
    }
    if (!worker) start();
    worker.ref();
    timer = setTimeout(() => broke(new Error('drawing took too long')), JOB_LIMIT_MS);
    worker.postMessage({ id: busy.id, job: busy.job });
  }
  function done(m) {
    const { resolve, reject } = busy;
    busy = null;
    if (m.error) reject(new Error(m.error)); else resolve(Buffer.from(m.data));
    next();
  }
  function broke(err) {
    stop();
    busy?.reject(err);
    busy = null;
    next();
  }
  const draw = job => new Promise((resolve, reject) => {
    if (closed) { reject(new Error('the server is stopping')); return; }
    queue.push({ id: nextId++, job, resolve, reject });
    next();
  }).catch(err => { log.warn('a miniature could not be drawn:', err.message); return k.fail('There is no picture of this world right now.', 503); });

  // ── what others ask for ─────────────────────────────────────────────────
  /** Runs one job per key at a time; everybody who asks meanwhile gets the same answer. */
  function once(key, fn) {
    if (!running.has(key)) running.set(key, fn().finally(() => running.delete(key)));
    return running.get(key);
  }

  function world(target) {
    const { id } = target, old = db.get('SELECT version, made, data FROM worlds_sketches WHERE world_id = ?', id);
    const good = old && old.version === VERSION && (target.updated <= old.made || k.now() - old.made < FRESH_MS);
    if (good) return Promise.resolve({ data: Buffer.from(old.data), made: old.made });
    return once(id, async () => {
      const made = k.now();
      // The kernel has no public way to read a closed world, see docs/requests/L07.md. Reading never disturbs it.
      const chunks = db.all('SELECT cx, cy, cz, data FROM world_chunks WHERE world_id = ?', id).map(c => ({ ...c }));
      const props = db.get('SELECT props FROM world_props WHERE world_id = ?', id)?.props ?? '[]';
      const data = await draw({ size: target.size, chunks, props, spawn: target.spawn });
      if (k.worlds.get(id)) db.run('INSERT INTO worlds_sketches VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET version = excluded.version, made = excluded.made, data = excluded.data', id, VERSION, made, data);
      return { data, made };
    });
  }

  function template(def, seed) {
    const key = `${def.id}:${seed}`, known = drafts.get(key);
    if (known) { drafts.delete(key); drafts.set(key, known); return Promise.resolve(known); }
    return once(key, async () => {
      const made = { data: await draw({ template: def.id, size: def.size, seed }), made: `${key}:${def.version}:${VERSION}` };
      drafts.set(key, made);
      if (drafts.size > KEEP) drafts.delete(drafts.keys().next().value);
      return made;
    });
  }

  k.bus.on('world:remove', ({ world: gone }) => db.run('DELETE FROM worlds_sketches WHERE world_id = ?', gone.id));

  return {
    /** -> { data: gzipped Buffer, made } */
    world, template,
    close() {
      closed = true;
      const line = stop();
      for (const job of [busy, ...queue.splice(0)]) job?.reject(new Error('the server is stopping'));
      busy = null;
      return line;
    },
  };
}
