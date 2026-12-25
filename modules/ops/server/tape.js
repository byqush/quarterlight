// The tape of a world: it records by itself while people build, and it can run back. Owner: W20.2.
//
// A tape is a row of moments. The first one holds the whole world as it was before anybody built, every later one only the chunks and
// things that are different from the moment before. The world at a moment is therefore, for every chunk, what was written last up to then.
// Chunks are written first and the moment itself last: a moment without its row does not exist, so a power cut can never leave half of one.
//
// A moment ends after some minutes of building, when the last person leaves, and before the first stroke of somebody who had no part in it:
// whatever the newcomer does then, one step back on the tape stands everything the others had built.
import path from 'node:path';
import { promisify } from 'node:util';
import { deflate, gunzip, inflate } from 'node:zlib';
import { MSG, TAPE, TAPE_MAP } from '../shared/ids.js';
import { DATABASE } from './copies.js';
import { hold, unsaved } from './still.js';

const LOOK_MS = 10000;
const FRESH = 6;                         // the newest ones are never merged away
const SLICE_MS = 1.2;                    // work of the tape before others have their turn
const ROWS = 64;                         // chunks that are read or written at once
const STEP_MS = 1.6;                     // of one tick while the tape runs back
const CELLS = [64, 6000];                // blocks per tick, at least and at most
const SHOW_TICKS = 50;                   // even a small change takes this long, so that people can see it
const SAVED_WITHIN = 15000;              // the kernel writes what was built within about a second
const TICK = 50;
export const CROWD = 4;                  // so many newcomers in a row get a moment each. After them, while more keep coming,
const SOON = 60000;                      // whoever begins this shortly after the last such moment shares it
const DEAR = 3;                          // a moment before somebody new is missed this much more than another one

const STEPS = [
  `CREATE TABLE ops_moments (id TEXT PRIMARY KEY, world TEXT NOT NULL, seq INTEGER NOT NULL, at INTEGER NOT NULL, kind TEXT NOT NULL, builders TEXT NOT NULL,
    cells INTEGER NOT NULL, things INTEGER NOT NULL, props BLOB) STRICT`,
  'CREATE UNIQUE INDEX ops_moments_world ON ops_moments (world, seq)',
  'CREATE TABLE ops_moment_chunks (moment TEXT NOT NULL, cx INTEGER NOT NULL, cy INTEGER NOT NULL, cz INTEGER NOT NULL, data BLOB, PRIMARY KEY (moment, cx, cy, cz)) STRICT',
  'ALTER TABLE ops_moments ADD COLUMN guests TEXT',          // who began to build right after it
];
const RUNNING = 'The tape of this world is running back. One moment.';
const TOLD = ['prop.place', 'prop.update', 'prop.remove'];   // the kernel tells of these when they have happened
const UNTOLD = ['logic.kit', 'logic.unkit', 'logic.wire', 'logic.unwire', 'build.raise', 'build.pour'];      // and of these nobody does
const HANDIWORK = new Set([...TOLD, ...UNTOLD]);

const pack = promisify(deflate), unpack = promisify(inflate);
const breathe = () => new Promise(done => setImmediate(done));
const keyOf = c => `${c.cx},${c.cy},${c.cz}`;
const same = (a, b) => a === b || (!!a && !!b && a.length === b.length && Buffer.compare(a, b) === 0);

/** Which moment is missed least when there are too many? The one that is close to its neighbours, compared with how long ago it was. The first and the newest stay, and the one that is wanted right now. */
export function leastMissed(moments, now, fresh = FRESH, wanted = null) {
  let best = -1, least = Infinity;
  for (let i = 1; i < moments.length - fresh; i++) {
    if (moments[i].id === wanted) continue;
    const gap = (moments[i + 1].at - moments[i - 1].at) / Math.max(1000, now - moments[i].at) * (moments[i].guests ? DEAR : 1);
    if (gap < least) { least = gap; best = i; }
  }
  return best;
}

export function createTape(o, hand, { every = TAPE.everyMs, most = TAPE.most } = {}) {
  const { k } = o, { db, worlds, bus, log } = k, file = path.join(k.config.dataDir, DATABASE);
  db.migrate(STEPS);

  const sessions = new Map();            // world id -> what was noted since its rooms opened
  const running = new Map();             // world id -> the job that runs its tape back
  const runs = new Map();                // world id -> how its last run went, for a page whose connection broke before it heard the answer
  const away = every * 2;                // whoever has not built for this long is new again
  let own = false;                       // the edits of this moment are ours
  let brink = null;                      // { room, userId, fresh }: what stood here right before the stroke of somebody new that is being asked for now

  /** Runs small pieces of work and lets the others have their turn in between. */
  async function sliced(items, fn) {
    let since = performance.now();
    for (let i = 0; i < items.length; i++) {
      fn(items[i], i);
      if (performance.now() - since > SLICE_MS) { await breathe(); since = performance.now(); }
    }
  }
  const momentsOf = world => db.all('SELECT id, seq, at, kind, builders, cells, things, guests FROM ops_moments WHERE world = ? ORDER BY seq', world);
  const alive = world => worlds.get(world) !== null;

  // ── noting ──────────────────────────────────────────────────────────────
  function sessionOf(world) {
    let s = sessions.get(world);
    if (!s) sessions.set(world, s = { world, since: 0, by: new Set(), cells: 0, seen: new Map(), came: [], chunks: null, things: null, begin: null, work: Promise.resolve() });
    return s;
  }
  /** Everything about one world happens one after the other. */
  function queue(s, fn) {
    const job = s.work.then(fn);
    s.work = job.catch(() => {});
    return job;
  }
  /** Something in this world was changed, or may have been. */
  function touch(world, userId, count) {
    const s = sessionOf(world);
    s.cells += count;
    if (userId) s.by.add(userId);
    if (s.since) return;
    s.since = k.now();
    if (bare(s)) start(s, null);
  }
  const bare = s => !s.starting && !s.begin && !db.get('SELECT 1 FROM ops_moments WHERE world = ? LIMIT 1', s.world);
  /** The very first stroke in this world. It is on the screens but not on the disk yet, so what is saved there is how it all began. */
  function start(s, fresh) {
    let still;
    try { still = hold(file, s.world, fresh); } catch (err) { log.error('the tape could not begin:', err); return; }
    const at = k.now();
    s.starting = true;
    queue(s, async () => { s.begin = { kind: 'start', at, ...await still.read(), by: [], cells: 0 }; await begin(s); }).catch(err => log.error('the tape could not begin:', err)).finally(() => { s.starting = false; });
  }

  // ── somebody new ────────────────────────────────────────────────────────
  const isNew = (world, userId) => !(k.now() - (sessions.get(world)?.seen.get(userId) ?? -Infinity) < away);
  /** Somebody asks whether they may build, and does it in the same breath when they may. The others' last second of work is not saved yet, and one stroke later nobody could tell it apart. */
  function lookBefore(room, userId) {
    if (room.world.system || !isNew(room.world.id, userId)) return;
    brink = { room, userId, fresh: unsaved(room) };
    queueMicrotask(() => { brink = null; });                 // what does not happen before that was refused
  }
  /** A stroke by the hand of this person. */
  function stroke(room, userId, count) {
    const { id } = room.world, s = sessionOf(id);
    if (brink?.room === room && brink.userId === userId) { arrive(s, userId, brink.fresh); brink = null; }
    if (s.seen.has(userId)) s.seen.set(userId, k.now());
    touch(id, userId, count);
  }
  function arrive(s, userId, fresh) {
    const t = k.now(), owner = worlds.get(s.world)?.ownerId === userId;
    s.seen.set(userId, t);
    if (bare(s)) { start(s, fresh); return; }
    if (owner && ![...s.by].some(id => id !== userId)) return;                       // nobody's work but their own is in danger
    s.came = s.came.filter(at => t - at < every);
    const crowded = s.came.length >= CROWD && t - s.came.at(-1) < SOON;
    if (!crowded) s.came.push(t);
    const job = crowded ? queue(s, () => greet(s.world, userId)) : record(s.world, 'built', { guest: userId, fresh });
    job.catch(err => { if (alive(s.world)) log.error('the moment before somebody new could not be recorded:', err); });
  }
  /** The newest moment is the one before this person, too. */
  function greet(world, userId) {
    const last = momentsOf(world).at(-1), guests = JSON.parse(last?.guests ?? '[]');
    if (last && last.kind !== 'start' && !guests.includes(userId)) db.run('UPDATE ops_moments SET guests = ? WHERE id = ?', JSON.stringify([...guests, userId]), last.id);
  }

  bus.on('edit', ({ room, userId, count }) => {
    if (own || room.world.system) return;
    if (userId) stroke(room, userId, count); else touch(room.world.id, null, count);
  });
  for (const news of ['prop:place', 'prop:update', 'prop:remove']) bus.on(news, ({ room, player }) => {
    if (room.world.system) return;
    if (player) stroke(room, player.id, 0); else touch(room.world.id, null, 0);
  });
  k.net.use((ctx, type) => {
    if (!HANDIWORK.has(type)) return;
    const { room, user } = ctx, world = room?.world;
    if (!world || world.system) return;
    if (running.has(world.id)) k.fail(RUNNING);
    if (UNTOLD.includes(type) && worlds.can(user, world, 'build', { room })) { lookBefore(room, user.id); stroke(room, user.id, 0); }
  });
  worlds.guard(({ user, world, action, detail }) => {
    if (action !== 'build' || (detail?.room && Object.keys(detail).length === 1)) return undefined;      // flying is asked for with nothing but the room, and must go on
    if (running.has(world.id)) return RUNNING;
    if (user && detail?.room) lookBefore(detail.room, user.id);
    return undefined;
  });

  /** Writes the first moment. When that fails it is kept: nobody could ever find out again how it all began. */
  async function begin(s) {
    if (!s.begin) return;
    await write(s, s.begin);
    s.begin = null;
  }

  // ── writing a moment ────────────────────────────────────────────────────
  /** What the tape says at its end: chunk -> data, thing -> its text. Read in small pieces and kept while the world is open. */
  async function lastOf(s) {
    if (s.chunks) return;
    const chunks = new Map(), things = new Map();
    let props = null;
    for (const { id } of momentsOf(s.world).reverse()) {
      props ??= db.get('SELECT props FROM ops_moments WHERE id = ?', id)?.props;
      for (let at = [-1, -1, -1]; at;) {
        const rows = db.all('SELECT cx, cy, cz, data FROM ops_moment_chunks WHERE moment = ? AND (cx, cy, cz) > (?, ?, ?) ORDER BY cx, cy, cz LIMIT ?', id, ...at, ROWS);
        for (const c of rows) if (!chunks.has(keyOf(c))) chunks.set(keyOf(c), c.data);
        const end = rows.at(-1);
        at = rows.length === ROWS ? [end.cx, end.cy, end.cz] : null;
        await breathe();
      }
    }
    if (props) await sliced(JSON.parse((await unpack(props)).toString('utf8')), p => things.set(p.id, JSON.stringify(p)));
    s.chunks = chunks;
    s.things = things;
  }

  /** Puts a moment on the tape. Returns it, or null when nothing is different from the moment before (unless it is wanted all the same). */
  async function write(s, { kind, at, chunks, props, by, cells, guest = null, anyway = false }) {
    await lastOf(s);
    const { world } = s, id = k.uid('mo'), now = new Map(), rows = [], things = new Map();
    for (const c of chunks) {
      const key = keyOf(c);
      now.set(key, c.data);
      if (!same(s.chunks.get(key) ?? null, c.data)) rows.push(c);
    }
    for (const [key, data] of s.chunks) {
      if (!data || now.has(key)) continue;                   // a chunk that is all air now
      const [cx, cy, cz] = key.split(',').map(Number);
      rows.push({ cx, cy, cz, data: null });
      now.set(key, null);
    }
    let moved = 0;
    await sliced(props, p => {
      const text = JSON.stringify(p);
      things.set(p.id, text);
      if (s.things.get(p.id) !== text) moved++;
    });
    for (const key of s.things.keys()) if (!things.has(key)) moved++;
    if (!rows.length && !moved && !anyway && kind !== 'start') return null;

    const first = kind === 'start', blob = moved || first ? await pack(`[${[...things.values()].join(',')}]`) : null, parts = [];
    for (let i = 0; i < rows.length; i += ROWS / 4) parts.push(rows.slice(i, i + ROWS / 4));
    await sliced(parts, part => db.tx(() => { for (const c of part) db.run('INSERT INTO ops_moment_chunks VALUES (?, ?, ?, ?, ?)', id, c.cx, c.cy, c.cz, c.data); }));
    if (!alive(world)) { await forgetChunks(id); return null; }
    const seq = (db.get('SELECT max(seq) AS n FROM ops_moments WHERE world = ?', world)?.n ?? 0) + 1;
    db.run('INSERT INTO ops_moments VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', id, world, seq, at, kind, JSON.stringify(by), rows.length || first ? cells : 0, first ? 0 : moved, blob, guest && JSON.stringify([guest]));
    s.chunks = now;
    s.things = things;
    return { id, seq, at, kind };
  }

  /** Records how the world is saved right now, with fresh also what is not saved yet. guest: who is about to begin. What happens from here on belongs to the next moment. */
  async function record(world, kind, { anyway = false, guest = null, fresh = null } = {}) {
    if (!alive(world)) return null;
    const s = sessionOf(world), at = k.now(), still = hold(file, world, fresh), by = [...s.by], { cells, since } = s;
    s.by.clear(); s.cells = 0; s.since = 0;
    return queue(s, async () => {
      try {
        if (!alive(world)) return null;
        await begin(s);
        const moment = await write(s, { kind, at, ...await still.read(), by, cells, guest, anyway });
        if (moment) await thin(world); else if (guest) greet(world, guest);
        return moment;
      } catch (err) {                                        // nothing noted may get lost, the next look tries again
        for (const id of by) s.by.add(id);
        s.cells += cells; s.since ||= since; s.chunks = null;
        throw err;
      } finally { still.close(); }
    });
  }
  const quietly = (world, kind) => record(world, kind).catch(err => { if (alive(world)) log.error('a moment could not be recorded:', err); });

  async function forgetChunks(moment) {
    while (db.run('DELETE FROM ops_moment_chunks WHERE rowid IN (SELECT rowid FROM ops_moment_chunks WHERE moment = ? LIMIT ?)', moment, ROWS).changes) await breathe();
  }

  /** Too many moments: one of them is folded into the next, which then tells of both. */
  async function thin(world) {
    for (let list = momentsOf(world); list.length > most; list = momentsOf(world)) {
      const i = leastMissed(list, k.now(), Math.min(FRESH, most - 2), running.get(world)?.wanted), old = list[i], next = list[i + 1];
      if (!old) return;
      // Copies first. They say nothing new while the old moment is still there, so it can stop at any point.
      for (let at = [-1, -1, -1]; at;) {
        const rows = db.all('SELECT cx, cy, cz FROM ops_moment_chunks WHERE moment = ? AND (cx, cy, cz) > (?, ?, ?) ORDER BY cx, cy, cz LIMIT ?', old.id, ...at, ROWS / 4);
        db.tx(() => { for (const c of rows) db.run('INSERT OR IGNORE INTO ops_moment_chunks SELECT ?, cx, cy, cz, data FROM ops_moment_chunks WHERE moment = ? AND cx = ? AND cy = ? AND cz = ?', next.id, old.id, c.cx, c.cy, c.cz); });
        const end = rows.at(-1);
        at = rows.length === ROWS / 4 ? [end.cx, end.cy, end.cz] : null;
        await breathe();
      }
      if (!alive(world)) return;
      const by = JSON.stringify([...new Set([...JSON.parse(old.builders), ...JSON.parse(next.builders)])]);
      db.tx(() => {
        db.run('UPDATE ops_moments SET builders = ?, cells = cells + ?, things = things + ?, props = coalesce(props, (SELECT props FROM ops_moments WHERE id = ?)) WHERE id = ?', by, old.cells, old.things, old.id, next.id);
        db.run('DELETE FROM ops_moments WHERE id = ?', old.id);
      });
      await forgetChunks(old.id);
    }
  }

  /** Takes the newest moment away again. */
  async function unwrite(s, moment) {
    db.run('DELETE FROM ops_moments WHERE id = ?', moment.id);
    s.chunks = s.things = null;
    await forgetChunks(moment.id);
  }

  // ── when ────────────────────────────────────────────────────────────────
  function look() {
    for (const s of sessions.values()) if (s.since && k.now() - s.since >= every && !running.has(s.world)) { s.since = k.now(); quietly(s.world, 'built'); }
  }
  bus.on('room:close', ({ room }) => {
    const { id } = room.world;
    running.get(id)?.closed(room);
    if (!sessions.has(id)) return;
    // The kernel writes the world down right after telling us, so we come back in a moment.
    setImmediate(async () => {
      const s = sessions.get(id);
      if (!s || k.rooms.byWorld(id).length) return;
      if (s.since) await quietly(id, 'built'); else await s.work;
      if (sessions.get(id) === s && !s.since && !k.rooms.byWorld(id).length && !running.has(id)) sessions.delete(id);
    });
  });
  async function remove(world) {
    sessions.delete(world);
    runs.delete(world);
    const list = momentsOf(world);
    db.run('DELETE FROM ops_moments WHERE world = ?', world);
    for (const { id } of list) await forgetChunks(id);
  }
  bus.on('world:remove', ({ world }) => {
    running.get(world.id)?.stop('This world was taken down.');
    remove(world.id).catch(err => log.error('a tape could not be deleted:', err));
  });

  // ── running back ────────────────────────────────────────────────────────
  /** Waits until everything that was built is on the disk. False when that takes too long. */
  async function settled(room, check = () => {}) {
    const begun = k.now(), until = begun + SAVED_WITHIN;
    while (!room.saved(begun)) {
      check();
      if (k.now() > until) return false;
      await new Promise(done => k.after(TICK, done));
    }
    return true;
  }

  function createJob(world, by, { id: wanted, at }) {
    const job = {
      wanted, room: null, error: null, fail: null, off: null, ends: 0,
      told: on => ({ on, by, at, ms: on ? Math.max(0, job.ends - k.now()) : 0 }),
      stop(text) { job.error ??= Object.assign(new Error(text), { expose: true, status: 400 }); job.fail?.(job.error); },
      closed(room) { if (room === job.room) job.stop('The world was closed while its tape ran. How it was before stands on the tape.'); },
      check() { if (job.error) throw job.error; },
    };
    running.set(world, job);
    return job;
  }

  /** Carries the difference out, a little in every tick. */
  function play(room, job, plan, next) {
    const { remove: gone, add, change } = plan.things, most = Math.min(CELLS[1], Math.max(CELLS[0], Math.ceil(plan.cells / SHOW_TICKS)));
    let part = null, at = 0, coming = null, over = plan.cells === 0, quota = Math.min(1000, most), g = 0, c = 0, a = 0, cells = 0, things = 0, lost = 0;
    const fetch = () => { coming ??= next().then(p => { coming = null; if (p) { part = p; at = 0; } else over = true; }, err => job.fail(err)); };
    const thing = (what, fn) => { try { if (fn()) things++; } catch (err) { if (!lost++) log.warn(`a thing could not be ${what} by the tape:`, err.message); } };

    return new Promise((done, fail) => {
      job.fail = fail;
      job.off = room.onTick(() => {
        const t0 = performance.now(), left = () => performance.now() - t0 < STEP_MS;
        own = true;
        try {
          while (g < gone.length && left()) { const id = gone[g++]; thing('taken away', () => room.props.remove(id)); }
          if (g < gone.length) return;
          if (!left()) return;
          if (!over) {
            if (!part) { fetch(); return; }
            const end = Math.min(part.length, at + quota * 4), before = performance.now();
            cells += room.edit(part.subarray(at, end), { save: true });
            const ms = performance.now() - before;
            quota = Math.round(Math.min(most, Math.max(CELLS[0], quota * Math.min(1.3, Math.max(0.4, STEP_MS * 0.8 / Math.max(ms, 0.05))))));
            at = end;
            if (at === part.length) { part = null; fetch(); }
            return;
          }
          while (c < change.length && left()) { const { id, patch } = change[c++]; thing('put back', () => room.props.update(id, patch)); }
          while (a < add.length && left()) { const p = add[a++]; thing('set down', () => k.reg.props.has(p.type) && !room.props.get(p.id) && room.props.add(p, { save: true })); }
          if (c === change.length && a === add.length) done({ cells, things });
        } catch (err) { fail(err); } finally {
          own = false;
          k.metrics.gauge('ops.rewind.ms', performance.now() - t0);
        }
      });
    });
  }

  /** Nobody stays inside a wall that came back. */
  function free(room) {
    const { voxels } = room;
    for (const p of room.players.values()) {
      const open = y => !voxels.solid(p.x, y + 0.2, p.z) && !voxels.solid(p.x, y + 1.6, p.z);
      if (open(p.y)) continue;
      let y = Math.floor(p.y) + 1;
      while (y < voxels.size[1] && !open(y)) y++;
      p.teleport(p.x, y, p.z, p.yaw, 'rewind');
    }
  }

  async function rewind(user, world, momentId) {
    const { id } = world, wanted = db.get('SELECT id, at FROM ops_moments WHERE id = ? AND world = ?', momentId, id);
    if (!wanted) k.fail('That moment is no longer on the tape.');
    if (running.has(id)) k.fail('The tape of this world is running already. One moment.');
    const job = createJob(id, user.name, wanted), run = { moment: wanted.id, at: k.now(), state: 'running' };
    runs.set(id, run);
    try {
      const done = await carryOut(user, world, wanted, job);
      Object.assign(run, done, { state: 'done' });
      return done;
    } catch (err) {
      Object.assign(run, { state: 'failed', why: err.expose ? err.message : '' });
      throw err;
    }
  }
  async function carryOut(user, world, wanted, job) {
    const { id } = world;
    let room = null, done = null;
    try {
      const there = k.rooms.byWorld(id);
      room = job.room = there.find(r => r.instance === 'main') ?? there[0] ?? await k.rooms.open(id);
      job.check();
      if (!await settled(room, job.check)) k.fail('What was just built could not be saved, so the tape was not started. Try again in a moment.');
      const before = await record(id, 'before', { anyway: true });
      job.check();
      if (!before) k.fail('This world is no longer here.');
      const me = k.rooms.playerOf(user.id), near = me?.room.world.id === id ? [me.x, me.y, me.z] : room.world.spawn.slice(0, 3);
      const plan = await hand.ask('diff', { db: file, world: id, from: before.id, to: wanted.id, near }), { things } = plan;
      job.check();
      if (!plan.cells && !things.remove.length && !things.add.length && !things.change.length) {
        await queue(sessionOf(id), () => unwrite(sessionOf(id), before));
        k.fail('The world already stands exactly like that.');
      }
      job.ends = k.now() + Math.max(plan.cells / CELLS[1], Math.min(plan.cells / CELLS[0], SHOW_TICKS)) * TICK + 300;
      const everyone = () => k.rooms.byWorld(id);
      for (const r of everyone()) r.send(MSG.rewinding, job.told(true));
      done = await play(room, job, plan, () => hand.ask('more', { world: id }));
      const { seen } = sessionOf(id);                        // from here on everybody else is new: whoever spoilt it once may do it again
      for (const other of [...seen.keys()]) if (other !== user.id) seen.delete(other);
      for (const r of everyone()) free(r);
      try { worlds.update(id, { spawn: world.spawn }); } catch (err) { log.warn('the picture of a world stays old:', err); }      // pictures of this world are old now, and only this says so
      log.info(`${user.name} ran the tape of ${world.name} back: ${done.cells} blocks, ${done.things} things`);
      bus.emit('ops:rewound', { world, userId: user.id, moment: wanted.id });
    } finally {
      job.off?.();
      running.delete(id);
      hand.ask('enough', { world: id }).catch(() => {});
      if (job.ends) for (const r of k.rooms.byWorld(id)) r.send(MSG.rewinding, job.told(false));
    }
    // Everybody builds again, but it is only true for good when it is on the disk: a power cut now would bring the old state back.
    if (!await settled(room)) return { ...done, unsaved: true };
    await hand.ask('sync', { db: file }).catch(err => log.warn('the tape could not wait for the disk:', err.message));
    return done;
  }
  bus.on('room:join', ({ room, player }) => { const job = running.get(room.world.id); if (job?.ends) player.send(MSG.rewinding, job.told(true)); });

  // ── what browsers may ask ───────────────────────────────────────────────
  function mine(user, id) {
    const world = worlds.get(id);
    if (!world || !worlds.can(user, world, 'manage')) k.fail('Only the owner of a world can see its tape.', 403);
    if (world.system) k.fail('This world belongs to the house. It always begins as it was built, so it has no tape.');
    return world;
  }
  o.on('tape', { role: 'guest', rate: [40, 10] }, (ctx, { world: ref }) => {
    const world = mine(ctx.user, ref), s = sessions.get(world.id), names = ids => JSON.parse(ids).map(id => k.users.get(id)?.name).filter(Boolean);
    return {
      world: { id: world.id, name: world.name, size: world.size.map(n => n * 32) },
      moments: momentsOf(world.id).reverse().map(m => ({ id: m.id, at: m.at, kind: m.kind, by: names(m.builders), left: m.builders !== '[]' && !names(m.builders).length, guests: names(m.guests ?? '[]'), cells: m.cells, things: m.things })),
      run: runs.get(world.id) ?? null, recording: !!s?.since, since: { cells: s?.cells ?? 0, by: names(JSON.stringify([...s?.by ?? []])) },
    };
  });
  o.on('rewind', { role: 'guest', rate: [6, 60] }, (ctx, { world: ref, moment }) => rewind(ctx.user, mine(ctx.user, ref), moment));

  // "now" instead of a moment: as the world is saved at present.
  k.http.route('GET', `${TAPE_MAP}/:world/:moment`, { role: 'guest', rate: [240, 60] }, async ({ user, params, req, res }) => {
    const world = mine(user, params.world), size = world.size.map(n => n * 32);
    const job = params.moment === 'now' ? { chunks: worlds.chunks(world.id), size } : { db: file, world: world.id, moment: params.moment, size };
    const packed = Buffer.from(await hand.ask('map', job)), plain = !/\bgzip\b/.test(req.headers['accept-encoding'] ?? 'gzip');
    const body = plain ? await promisify(gunzip)(packed) : packed;
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', ...(!plain && { 'Content-Encoding': 'gzip' }), 'Content-Length': body.length, 'Cache-Control': 'no-store' });
    res.end(body);
  });

  return {
    record, look, sessions, running, rewind,
    start() {
      k.every(LOOK_MS, look);
      // What a power cut or an absent module left behind.
      db.run('DELETE FROM ops_moment_chunks WHERE moment NOT IN (SELECT id FROM ops_moments)');
      for (const { world } of db.all('SELECT DISTINCT world FROM ops_moments')) if (!alive(world)) remove(world).catch(err => log.error('a tape could not be deleted:', err));
    },
    /** Every room is closed and saved by now. */
    async stop() {
      for (const s of [...sessions.values()]) { if (s.since) await quietly(s.world, 'built'); await s.work; }
    },
  };
}
