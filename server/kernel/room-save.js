// What belongs to the saved world and when it is written. One keeper per open world: all its rooms (a second instance, a private
// round) share the saved truth, while changes made with save: false stay in their own room and never reach the disk.
import { CHUNK_CELLS } from '../../shared/constants.js';
import { whyNot } from './db.js';

const WAIT_MS = 1000;                    // after the first change, so a stroke of the brush is written once, and after a try that failed
const TELL_MS = 3000;                    // a write that fails for this long is no hiccup any more: people hear of it
const LOG_MS = 60000;                    // between two lines in the log about the same trouble
const STEADY_MS = 5000;                  // writing has to work for this long before people hear that it does: a program that comes and goes would tell them twice a minute
const NEWS_MS = 600000;                  // whoever was gone for longer need not hear that it works again
const SLICE_MS = 3;                      // per tick
const BATCH = 8;                         // chunks per transaction

export class Keeper {
  constructor(kernel, worldId, watch) {
    this.kernel = kernel; this.worldId = worldId; this.watch = watch;
    this.rooms = new Set();
    this.chunks = new Set();             // changed chunks that are not written yet
    this.props = false;                  // the same for props
    this.since = 0;                      // time of the oldest unwritten change. A failed write leaves it as it is: whoever asks saved() must not be told that all is well
    this.due = 0;                        // when it is written, or tried again
    this.failed = 0;                     // time of the first of the tries in a row that failed
    this.logged = 0;
    this.gone = false;                   // the world was deleted or replaced: write nothing any more
  }
  touch(i) { this.chunks.add(i); this.mark(); }
  touchProps() { this.props = true; this.mark(); }
  mark() { if (!this.since) { this.since = this.kernel.now(); this.due = this.since + WAIT_MS; } }

  /** Rooms of the same world, without the given one. */
  others(room) { return [...this.rooms].filter(r => r !== room); }

  step() {
    if (!this.since || this.kernel.now() < this.due) return;
    // Without waiting for another program that holds the file: the next try is a second away, and nobody has to stand still for it.
    try { this.kernel.db._brief(() => this.write(performance.now() + SLICE_MS)); } catch (err) { this.fail(err); }
  }
  /** A write did not work. Everything stays marked and is tried again. */
  fail(err) {
    const { kernel } = this, t = kernel.now();
    this.due = t + WAIT_MS;
    this.failed ||= t;
    this.watch.failing.add(this);
    if (t - this.logged >= LOG_MS) { this.logged = t; kernel.log.error(`${this.name} could not be saved, trying again every second:`, err); }
    if (t - this.failed >= TELL_MS) this.watch.failed(this, err);
  }
  get name() { return this.kernel.worlds.get(this.worldId)?.name ?? this.worldId; }
  /** Writes everything, or as much as fits until the given moment. */
  write(until = Infinity) {
    const [room] = this.rooms, { worlds, metrics } = this.kernel;
    if (!room || this.gone) { this.forget(); return; }
    metrics.time('world.save', () => {
      while (this.chunks.size) {
        const list = [];
        for (const i of this.chunks) { list.push(i); if (list.length === BATCH) break; }
        worlds._saveChunks(this.worldId, list.map(i => { const [cx, cy, cz] = room.voxels.chunkCoords(i); return { cx, cy, cz, cells: room.savedCells(i) }; }));
        for (const i of list) this.chunks.delete(i);         // only now: a failed write is tried again
        if (performance.now() > until) return;
      }
      if (this.props) { worlds._saveProps(this.worldId, room.props.saved()); this.props = false; }
      this.since = 0;
      if (!this.failed) return;
      this.kernel.log.warn(`${this.name} is saved again, after ${Math.round((this.kernel.now() - this.failed) / 1000)} s`);
      this.failed = this.logged = 0;
      this.watch.saved(this);
    });
  }
  forget() { this.chunks.clear(); this.props = false; this.since = this.failed = this.logged = 0; this.watch.drop(this); }
}

// ── who hears of it ─────────────────────────────────────────────────────────
const BUILDER = 'The server cannot save right now and keeps trying. Leave this page open: it remembers your blocks until they are saved. Better wait with anything big.';
const HOST = {
  full: 'The worlds cannot be saved: the disk is full. Make room on it.',
  locked: 'The worlds cannot be saved: another program holds their file. Close that program, a backup perhaps.',
  other: 'The worlds cannot be saved. The control room says why, under Trouble.',
};
const HOLD_ON = 'Leave the server running until it saves again: what was built since is only in its memory.';
const AGAIN = 'The server saves again. Everything that was built is kept.';

/**
 * Tells people when worlds cannot be saved, each of them once, and once more when it works again: whoever is in such a world, and the admins wherever they are.
 * rooms.js asks it to look around once a second, so whoever arrives in between, or was gone for a moment, hears it as well.
 * Event on the bus: 'server:saving' { ok, why }, why: see whyNot in db.js.
 *
 * Their pages hear of it at the first write that fails, long before people do, and without a word on the screen: 'world.saving' { world, ok }.
 * From then on client/kernel/net.js remembers every block of its player in this world until ok is true, and builds them once more should the server stop before that.
 */
export class SaveWatch {
  constructor(kernel) {
    this.kernel = kernel;
    this.worlds = new Set();             // keepers that cannot write, and it is no hiccup any more
    this.failing = new Set();            // keepers whose last write failed
    this.pages = new Map();              // user and world -> { id, world, ok, line, at }: what a page was told and on which line; at: when the world was last in trouble
    this.why = '';
    this.heard = new Map();              // user id -> the reasons they were told, '' for the sentence without one
    this.steady = 0;                     // when it counts as working again
    this.owed = new Map();               // user id -> until when the good news is still news
  }
  /** What the control room shows: { why, worlds } or null when all is well. */
  get trouble() { return this.worlds.size ? { why: this.why, worlds: this.worlds.size } : null; }

  failed(keeper, err) {
    const first = !this.worlds.size, why = whyNot(err);
    this.worlds.add(keeper);
    this.why = why;
    if (!first) return;
    this.steady = 0;
    this.kernel.metrics.count('errors');
    this.kernel.bus.emit('server:saving', { ok: false, why });
  }
  saved(keeper) {
    this.failing.delete(keeper);
    if (!this.worlds.delete(keeper) || this.worlds.size) return;
    this.steady = this.kernel.now() + STEADY_MS;
    this.kernel.bus.emit('server:saving', { ok: true, why: '' });
  }
  /** This world is not to be saved any more: it was taken down or exchanged. That was a write, so writing works. */
  drop(keeper) { this.saved(keeper); }

  look() {
    const { rooms, users } = this.kernel, t = this.kernel.now();
    this.tellPages(t);
    if (this.worlds.size) {
      for (const user of users.online()) if (user.role === 'admin') this.tell(rooms.playerOf(user.id), `${HOST[this.why]} ${HOLD_ON}`, this.why);
      for (const keeper of this.worlds) for (const room of keeper.rooms) for (const p of room.list) this.tell(p, BUILDER);
    }
    if (this.steady && t >= this.steady) {
      this.steady = 0;
      for (const id of this.heard.keys()) this.owed.set(id, t + NEWS_MS);
      this.heard.clear();
    }
    for (const [id, until] of this.owed) {
      const p = rooms.playerOf(id);
      if (t > until || this.heard.has(id)) this.owed.delete(id);
      else if (here(p)) { this.owed.delete(id); p.send('notice', { text: AGAIN, kind: 'good' }); }
    }
  }
  /** Once per line, because what was said on a broken one may never have arrived. The good news goes to wherever somebody is by now. */
  tellPages(t) {
    const { net } = this.kernel, { pages } = this, bad = new Set();
    for (const { worldId: world, rooms } of this.failing) {
      bad.add(world);
      for (const room of rooms) for (const { id } of room.list) if (!pages.has(`${id} ${world}`)) pages.set(`${id} ${world}`, { id, world, ok: null, line: null, at: t });
    }
    for (const [key, page] of pages) {
      const ok = !bad.has(page.world), [line] = net._userSockets(page.id);
      if (!ok) page.at = t;
      if (line && (page.ok !== ok || page.line !== line)) { net.toUser(page.id, 'world.saving', { world: page.world, ok }); Object.assign(page, { ok, line }); }
      else if (ok && t - page.at > NEWS_MS) pages.delete(key);
    }
  }
  /** why: the reason in the sentence. Another reason needs another remedy, so each is told once. */
  tell(p, text, why = '') {
    const before = this.heard.get(p?.id);
    if (!here(p) || before?.includes(why)) return;
    this.heard.set(p.id, `${before ?? ''} ${why}`);
    p.send('notice', { text, kind: 'warn' });
  }
}
/** Somebody who can read: the line stands and the world has arrived on the screen. */
const here = p => !!p && !p._lostAt && !p._stream;

/** Cells of one room that differ from the saved world, by chunk: index in the chunk -> the saved cell. */
export class Overlay {
  constructor() { this.chunks = new Map(); }
  get empty() { return this.chunks.size === 0; }
  /** A temporary change from `old` to `cell`. */
  put(chunk, index, old, cell) {
    let map = this.chunks.get(chunk);
    if (!map) this.chunks.set(chunk, map = new Map());
    if (!map.has(index)) map.set(index, old);
    else if (map.get(index) === cell) this.drop(chunk, index);
  }
  drop(chunk, index) {
    const map = this.chunks.get(chunk);
    if (map?.delete(index) && !map.size) this.chunks.delete(chunk);
  }
  /** The cells of a chunk as they are saved. */
  apply(chunk, cells) {
    const map = this.chunks.get(chunk);
    if (!map) return cells;
    const out = cells ? cells.slice() : new Uint16Array(CHUNK_CELLS);
    for (const [index, cell] of map) out[index] = cell;
    return out;
  }
}
