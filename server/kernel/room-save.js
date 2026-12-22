// What belongs to the saved world and when it is written. One keeper per open world: all its rooms (a second instance, a private
// round) share the saved truth, while changes made with save: false stay in their own room and never reach the disk.
import { CHUNK_CELLS } from '../../shared/constants.js';

const WAIT_MS = 1000;                    // after the first change, so a stroke of the brush is written once
const SLICE_MS = 3;                      // per tick
const BATCH = 8;                         // chunks per transaction

export class Keeper {
  constructor(kernel, worldId) {
    this.kernel = kernel; this.worldId = worldId;
    this.rooms = new Set();
    this.chunks = new Set();             // changed chunks that are not written yet
    this.props = false;                  // the same for props
    this.since = 0;                      // time of the oldest unwritten change
    this.gone = false;                   // the world was deleted or replaced: write nothing any more
  }
  touch(i) { this.chunks.add(i); this.since ||= this.kernel.now(); }
  touchProps() { this.props = true; this.since ||= this.kernel.now(); }

  /** Rooms of the same world, without the given one. */
  others(room) { return [...this.rooms].filter(r => r !== room); }

  step() {
    if (!this.since || this.kernel.now() - this.since < WAIT_MS) return;
    try { this.write(performance.now() + SLICE_MS); } catch (err) {
      this.kernel.log.error(`world ${this.worldId} could not be saved, trying again:`, err);
      this.since = this.kernel.now();
    }
  }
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
    });
  }
  forget() { this.chunks.clear(); this.props = false; this.since = 0; }
}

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
