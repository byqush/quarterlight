// Snapshots: 20 times a second everybody is told which bodies moved. In a crowd, people far away are told about less often.
import { TICK_HZ } from '../../shared/constants.js';
import { encodeSnap } from '../../shared/protocol.js';

const CROWD = 24;                        // people, from here on distance counts
const SWARM = 60;                        // or this many entities
const AHEAD_MS = 80;                     // a report is at most this old when its tick comes

/** Every how many ticks a body this far away (squared metres) is sent in a crowd. Each value divides TICK_HZ. */
const pace = d2 => (d2 < 32 * 32 ? 1 : d2 < 64 * 64 ? 2 : d2 < 128 * 128 ? 4 : 10);

/**
 * Brings a body to the time of the snapshot. Reports arrive between two ticks, sometimes two or none in one of them;
 * without this, steady movement would look like stumbling to everyone else.
 */
function aim(o, now) {
  const v = o._view, late = Math.min(AHEAD_MS, now - o._at) / 1000;
  v.x = o.x + o.vx * late; v.y = o.y + o.vy * late; v.z = o.z + o.vz * late;
  v.vx = o.vx; v.vy = o.vy; v.vz = o.vz;
}

const bodies = [], movers = [];          // reused for every snapshot

export function sendSnapshots(room, now) {
  const { tick } = room, { net } = room.kernel, ents = room.ents.list, players = room.list;
  const crowd = players.length > CROWD || ents.length > SWARM;
  // Something may be due for somebody when it changed within the slowest pace; the rest waits for its turn of the full second.
  for (const p of players) {
    if (p._changed <= tick - 10 && (tick + p.netId) % TICK_HZ !== 0) continue;
    const v = p._view;
    aim(p, now);
    v.yaw = p.yaw; v.pitch = p.pitch; v.mode = p.mode; v.flags = p.flags;
  }
  for (const e of ents) {
    if (e._changed <= tick - 10 && (tick + e.netId) % TICK_HZ !== 0) continue;
    const v = e._view;
    aim(e, now);
    v.qx = e.qx; v.qy = e.qy; v.qz = e.qz; v.qw = e.qw;
  }
  const due = (o, me) => {
    const turn = tick + o.netId;
    if (turn % TICK_HZ === 0) return true;                   // everything once a second
    if (o._changed <= tick - 10) return false;
    const every = crowd ? pace((o.x - me.x) ** 2 + (o.y - me.y) ** 2 + (o.z - me.z) ** 2) : 1;
    return turn % every === 0 && o._changed > tick - every;
  };
  for (const me of players) {
    if (me._lostAt || !me._joined) continue;
    bodies.length = movers.length = 0;
    for (const p of players) if (p !== me && due(p, me)) bodies.push(p._view);
    for (const e of ents) if (e.owner !== me.id && due(e, me)) movers.push(e._view);
    if (bodies.length || movers.length) net._sendRaw(me, encodeSnap(now, bodies, movers), { drop: true });
  }
}
