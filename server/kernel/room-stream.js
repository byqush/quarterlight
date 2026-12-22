// Sends the world to people who have just arrived: nearest chunks first, only as fast as their line takes them.
import { CHUNK } from '../../shared/constants.js';
import { encodeChunk, rleEncode } from '../../shared/protocol.js';

const NEAR = 72;                         // metres around the person that have to be there before world.ready
const RESORT = 20;                       // metres somebody moves before "nearest" is worked out again
const BACKLOG = 384 * 1024;              // bytes waiting in the socket at most, positions still have to get through
const PER_TICK = 256 * 1024;             // bytes to one person per tick, 5 MB a second
export const STREAM_MS = 3;              // time all streams of a room may take per tick

/** Encoded chunks, kept until the chunk changes, so ten people who arrive together cost as much as one. */
export class ChunkFrames {
  constructor(voxels) { this.voxels = voxels; this.frames = new Map(); }
  get(i) {
    const { voxels } = this, cells = voxels.data[i], version = voxels.versions[i];
    if (cells === null) { this.frames.delete(i); return null; }
    let f = this.frames.get(i);
    if (f?.version !== version) {
      const [cx, cy, cz] = voxels.chunkCoords(i);
      this.frames.set(i, f = { version, bytes: encodeChunk(cx, cy, cz, version, rleEncode(cells)) });
    }
    return f.bytes;
  }
}

export class Stream {
  constructor(room, player) {
    this.room = room; this.player = player;
    this.left = [];                      // chunk indices, the nearest at the end
    this.ready = false;
    room.voxels.data.forEach((cells, i) => { if (cells !== null) this.left.push(i); });
    this.count = this.left.length;
    this.sort();
  }

  sort() {
    const { voxels } = this.room, { x, y, z } = this.player, half = CHUNK / 2;
    this.x = x; this.y = y; this.z = z;
    const far = new Float64Array(voxels.count);
    for (const i of this.left) {
      const [cx, cy, cz] = voxels.chunkCoords(i);
      far[i] = (cx * CHUNK + half - x) ** 2 + (cy * CHUNK + half - y) ** 2 + (cz * CHUNK + half - z) ** 2;
    }
    this.left.sort((a, b) => far[b] - far[a]);
    this.far = far;
  }

  /** Sends until the line or the time is used up. Returns true when everything has been sent. */
  step(until) {
    const { room, player, left } = this, { net } = room.kernel;
    if (Math.abs(player.x - this.x) + Math.abs(player.y - this.y) + Math.abs(player.z - this.z) > RESORT) this.sort();
    let sent = 0;
    while (left.length && sent < PER_TICK) {
      if (!this.ready && this.far[left.at(-1)] > NEAR * NEAR) this.announce();
      if (net._backlog(player.id) > BACKLOG || performance.now() > until) return false;
      const bytes = room.frames.get(left.pop());
      if (bytes === null) continue;                          // emptied meanwhile, and the edits have already told so
      net._sendRaw(player, bytes);
      sent += bytes.byteLength;
    }
    if (left.length) return false;
    this.announce();
    return true;
  }
  announce() {
    if (this.ready) return;
    this.ready = true;
    this.player.send('world.ready', {});
  }
}
