// Snapshots: 20 times a second everybody is told which bodies moved.
//
// A hundred people who see each other are ten thousand pairs in every tick. Three things keep that cheap: every body is written into bytes once per tick,
// however many people hear about it; people who stand close together get the very same frame; and in a crowd distant bodies are told about less often.
// What everybody can rely on: a person closer than SURE comes with every tick in which they moved, a change arrives within half a second at any distance,
// and every body comes once a second even when it stands still.
import { TICK_HZ } from '../../shared/constants.js';
import { encodeSnap } from '../../shared/protocol.js';

const CROWD = 24;                        // people, from here on distance counts and neighbours share a frame
const SWARM = 60;                        // or this many entities: then distance counts too
const AHEAD_MS = 80;                     // a report is at most this old when its tick comes
const SETTLED = 10;                      // ticks after its last change in which a body has been told to everybody
const CELL = 8;                          // metres: whoever stands in the same cube shares a frame

const RINGS = [12, 20, 32, 64, 128, Infinity].map(r => r * r);     // squared metres
const PACES = [1, 1, 1, 2, 4, 10];       // every how many ticks a moving body in that ring is sent. Each value divides TICK_HZ
const SLOWER = { 1: 2, 2: 4, 4: 10, 10: 10 };
const ROOM_FOR = 64;                     // moving bodies per tick and person. When more are near, the outer rings become slower first
export const SURE = Math.sqrt(RINGS[0]);

// The layout belongs to shared/protocol.js: how long its parts are is asked. Only where the two counts stand in the head (bytes 2 and 4) is known here too.
const HEAD = encodeSnap(0, [], []).byteLength;
const BODY_BYTES = encodeSnap(0, [{ netId: 0, x: 0, y: 0, z: 0 }], []).byteLength - HEAD;
const ENT_BYTES = encodeSnap(0, [], [{ netId: 0, x: 0, y: 0, z: 0 }]).byteLength - HEAD;

/**
 * Brings a body to the time of the snapshot. Reports arrive between two ticks, sometimes two or none in one of them;
 * without this, steady movement would look like stumbling to everyone else.
 */
function aim(o, now) {
  const v = o._view, late = Math.min(AHEAD_MS, now - o._at) / 1000;
  v.x = o.x + o.vx * late; v.y = o.y + o.vy * late; v.z = o.z + o.vz * late;
  v.vx = o.vx; v.vy = o.vy; v.vz = o.vz;
}

const MOVES = 1;                         // bit of a body that has moved lately; the bits of the paces follow, 1 << pace

/**
 * In which ticks a body is due, as bits: for every pace the answer is the same for everybody who hears of it at that pace, so it is worked out once.
 * The second line is for bodies whose pace changes just when they come to rest: their last word must not get lost between two turns.
 */
function dueBits(o, tick) {
  const turn = tick + o.netId, lately = o._changed > tick - SETTLED;
  if (turn % TICK_HZ === 0 || (lately && turn % SETTLED === 0)) return EVERY | (lately ? MOVES : 0);
  let bits = lately ? MOVES : 0;
  for (const every of [1, 2, 4, 10]) if (turn % every === 0 && o._changed > tick - every) bits |= 1 << every;
  return bits;
}
const EVERY = 1 << 1 | 1 << 2 | 1 << 4 | 1 << 10;

/** The bodies of one kind that somebody may have to hear about in this tick, and their bytes. */
class Batch {
  constructor(size) {
    this.size = size;
    this.list = []; this.views = [];
    this.near = new Uint16Array(RINGS.length);
    this.paces = PACES.slice();
    this.count = 0;
    this.reserve(64);
  }
  /** Plain numbers in a row: with a hundred groups and a hundred bodies this is read ten thousand times per tick. */
  reserve(n) {
    this.at = new Float64Array(n * 3);
    this.due = new Uint16Array(n);
    this.rings = new Uint8Array(n);      // of each body, as seen from the group that is being served
    this.picked = new Uint16Array(n);    // the first `count` of these go into the frame
  }
  gather(all, tick, now) {
    const { list, views } = this;
    list.length = views.length = 0;
    if (this.due.length < all.length) this.reserve(all.length * 2);
    const { at, due } = this;
    for (const o of all) {
      const bits = dueBits(o, tick);
      if (!bits) continue;
      const v = o._view, n = list.length;
      aim(o, now);
      if (this.size === BODY_BYTES) { v.yaw = o.yaw; v.pitch = o.pitch; v.mode = o.mode; v.flags = o.flags; } else { v.qx = o.qx; v.qy = o.qy; v.qz = o.qz; v.qw = o.qw; }
      at[n * 3] = o.x; at[n * 3 + 1] = o.y; at[n * 3 + 2] = o.z;
      due[n] = bits;
      list.push(o);
      views.push(v);
    }
  }
  /** In which ring around the group each body is, and how many moving ones there are in each. */
  measure({ x0, x1, y0, y1, z0, z1 }) {
    const { at, due, rings, near } = this, n = this.list.length;
    near.fill(0);
    for (let i = 0, p = 0; i < n; i++, p += 3) {
      const x = at[p], y = at[p + 1], z = at[p + 2];
      const dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0, dy = y < y0 ? y0 - y : y > y1 ? y - y1 : 0, dz = z < z0 ? z0 - z : z > z1 ? z - z1 : 0;
      const d2 = dx * dx + dy * dy + dz * dz;
      let r = 0;
      while (d2 >= RINGS[r]) r++;
      rings[i] = r;
      near[r] += due[i] & MOVES;
    }
  }
  pick(crowd, skip) {
    const { list, due, rings, paces, picked } = this, n = list.length;
    let count = 0;
    for (let i = 0; i < n; i++) {
      if ((due[i] & 1 << (crowd ? paces[rings[i]] : 1)) === 0) continue;
      if (skip !== null && (list[i] === skip || list[i].owner === skip.id)) continue;
      picked[count++] = i;
    }
    this.count = count;
  }
  /** Copies the picked bodies from the bytes of this tick into a frame. */
  copy(from, start, to, at) {
    const { size, picked, count } = this;
    for (let n = 0; n < count;) {
      const first = picked[n++];
      let last = first;
      while (n < count && picked[n] === last + 1) { last++; n++; }       // neighbours in one piece
      const a = start + first * size, b = start + (last + 1) * size;
      from.copy(to, at, a, b);
      at += b - a;
    }
    return at;
  }
}

const bodies = new Batch(BODY_BYTES), movers = new Batch(ENT_BYTES);

/**
 * How often each ring is told. People come before things in every ring, and those within SURE always come with every tick;
 * further out the pace falls as soon as there is no room left. Nothing outside is ever faster than something inside.
 */
function spread() {
  let spent = 0, least = 1, leastThings = 1;
  for (let r = 0; r < RINGS.length; r++) {
    let pace = Math.max(least, PACES[r]);
    if (r > 0) while (pace < SETTLED && spent + bodies.near[r] / pace > ROOM_FOR) pace = SLOWER[pace];
    bodies.paces[r] = least = pace;
    spent += bodies.near[r] / pace;
    pace = Math.max(leastThings, PACES[r]);
    while (pace < SETTLED && spent + movers.near[r] / pace > ROOM_FOR) pace = SLOWER[pace];
    movers.paces[r] = leastThings = pace;
    spent += movers.near[r] / pace;
  }
}

const cells = new Map();                 // reused for every snapshot
const cellOf = v => Math.floor(v / CELL) + 0x8000;

/** Who gets the same frame, and the box around the points they look from: distances are measured from its edge, so nobody hears too little. */
function groupsOf(players, shared) {
  const groups = [];
  cells.clear();
  for (const me of players) {
    if (me._lostAt || !me._joined) continue;
    const { x, y, z } = me._eye ?? me, key = shared ? (cellOf(x) * 0x10000 + cellOf(z)) * 64 + (cellOf(y) & 63) : 0;
    const g = shared ? cells.get(key) : undefined;
    if (g) {
      g.people.push(me);
      g.x0 = Math.min(g.x0, x); g.x1 = Math.max(g.x1, x); g.y0 = Math.min(g.y0, y); g.y1 = Math.max(g.y1, y); g.z0 = Math.min(g.z0, z); g.z1 = Math.max(g.z1, z);
      continue;
    }
    const fresh = { people: [me], own: shared ? null : me, x0: x, x1: x, y0: y, y1: y, z0: z, z1: z };
    groups.push(fresh);
    if (shared) cells.set(key, fresh);
  }
  return groups;
}

export function sendSnapshots(room, now) {
  const { tick } = room, { net } = room.kernel, players = room.list, ents = room.ents.list;
  bodies.gather(players, tick, now);
  movers.gather(ents, tick, now);
  if (!bodies.list.length && !movers.list.length) return;
  // In a shared frame everybody finds the own body and the things they drive as well; browsers leave these out. Few people get a frame of their own without them.
  const shared = players.length > CROWD, crowd = shared || ents.length > SWARM;
  const all = Buffer.from(encodeSnap(now, bodies.views, movers.views)), things = HEAD + bodies.list.length * BODY_BYTES;
  for (const group of groupsOf(players, shared)) {
    if (crowd) { bodies.measure(group); movers.measure(group); spread(); }
    bodies.pick(crowd, group.own);
    movers.pick(crowd, group.own);
    if (!bodies.count && !movers.count) continue;
    const frame = Buffer.allocUnsafe(HEAD + bodies.count * BODY_BYTES + movers.count * ENT_BYTES);
    all.copy(frame, 0, 0, HEAD);
    frame.writeUInt16LE(bodies.count, 2);
    frame.writeUInt16LE(movers.count, 4);
    movers.copy(all, things, frame, bodies.copy(all, HEAD, frame, HEAD));
    for (const me of group.people) net._sendRaw(me, frame, { drop: true });
  }
}
