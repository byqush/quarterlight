// Entities: everything that moves by itself, such as vehicles, balls and creatures. The server moves them, or the one player who owns them.
import { Reach } from './room-move.js';

const MOST = 1500;                       // in one room
const DEFAULT_SPEED = 40;                // m/s an owner may move an entity whose type names no maxSpeed
const SETTLE_MS = 1200;                  // after the server has moved an entity, older reports of its owner are ignored for at most this long
const SHOW_EVERY = 1000;                 // ms between two corrections of the owner's own picture

const OUTSIDE = 256;                     // metres beyond the borders of the world, as for people

const finite = (...v) => v.every(Number.isFinite);

export class Ent {
  constructor(room, set, netId, { type, x, y, z, yaw = 0, state = {}, owner = null, ttl }) {
    if (!finite(x, y, z, yaw)) throw new Error(`entity "${type}" needs a position, got ${x}, ${y}, ${z}`);
    this.id = set.kernel.uid('e'); this.netId = netId; this.type = type; this.room = room; this.owner = owner;
    this.state = { ...state };
    this.data = {};
    this.x = x; this.y = y; this.z = z;
    this.qx = 0; this.qy = Math.sin(yaw / 2); this.qz = 0; this.qw = Math.cos(yaw / 2);
    this.vx = 0; this.vy = 0; this.vz = 0;
    this._set = set;
    this._at = room.now;                 // server time of its position
    this._changed = room.tick + 1;       // the first snapshot that has to show it
    this._ends = ttl > 0 ? room.now + ttl : Infinity;
    this._reach = new Reach(room.now);
    this._moved = 0;                     // when the server itself last moved it while it had an owner
    this._show = false; this._shown = 0;
    this._view = { netId, x, y, z, qx: 0, qy: 0, qz: 0, qw: 1, vx: 0, vy: 0, vz: 0 };
  }
  get gone() { return this._set.byId.get(this.id) !== this; }

  move({ x = this.x, y = this.y, z = this.z, yaw, q, vx = this.vx, vy = this.vy, vz = this.vz }) {
    if (!finite(x, y, z, vx, vy, vz) || (yaw !== undefined && !finite(yaw)) || (q && !finite(...q))) throw new Error(`entity "${this.type}" was moved to ${x}, ${y}, ${z} with speed ${vx}, ${vy}, ${vz}`);
    if (this.owner && Math.hypot(x - this.x, y - this.y, z - this.z) > 0.5) { this._moved = this.room.now; this._show = true; }
    this.x = x; this.y = y; this.z = z; this.vx = vx; this.vy = vy; this.vz = vz;
    if (q) [this.qx, this.qy, this.qz, this.qw] = q;
    else if (yaw !== undefined) { this.qx = 0; this.qy = Math.sin(yaw / 2); this.qz = 0; this.qw = Math.cos(yaw / 2); }
    this._at = this.room.now;
    this._changed = this.room.tick + 1;
  }
  /** Merges into the state everybody sees. null deletes a key. */
  set(patch) {
    if (this.gone) return;
    for (const [k, v] of Object.entries(patch)) if (v === null || v === undefined) delete this.state[k]; else this.state[k] = v;
    this.room.send('ent.state', { id: this.id, patch });
  }
  setOwner(userId) {
    const next = userId ?? null;
    if (this.gone || next === this.owner) return;
    this.owner = next;
    this._reach.reset(this.room.now);
    if (next === null) { this.vx = this.vy = this.vz = 0; this._changed = this.room.tick + 1; }
    this.room.send('ent.owner', { id: this.id, owner: next });
  }
  remove() { this._set.remove(this); }

  /** As it travels in world.enter and ent.add. */
  wire() {
    const { id, netId, type, owner, state, x, y, z, qx, qy, qz, qw, vx, vy, vz } = this;
    return { id, netId, type, owner, state, x, y, z, qx, qy, qz, qw, vx, vy, vz };
  }
}

/** The entities of one room. */
class RoomEnts {
  constructor(kernel, types, room) { this.kernel = kernel; this.types = types; this.room = room; this.byId = new Map(); this.byNet = new Map(); this.list = []; }

  spawn(e) {
    if (typeof e?.type !== 'string') throw new Error('an entity needs a type');
    if (this.list.length >= MOST) throw new Error(`there are already ${MOST} entities in this room`);
    const ent = new Ent(this.room, this, this.room.nextNetId(), e);
    this.byId.set(ent.id, ent);
    this.byNet.set(ent.netId, ent);
    this.list.push(ent);
    this.room.send('ent.add', { ent: ent.wire() });
    return ent;
  }
  get(id) { return this.byId.get(id) ?? null; }
  all(type) { return type === undefined ? this.list.slice() : this.list.filter(e => e.type === type); }

  remove(ent) {
    if (ent.gone) return;
    const t = this.types.get(ent.type);
    if (t?.onRemove) { try { t.onRemove(ent); } catch (err) { this.kernel.modules._fail(t.owner, err, `${ent.type}.onRemove`); } }
    this.byId.delete(ent.id);
    this.byNet.delete(ent.netId);
    this.list.splice(this.list.indexOf(ent), 1);
    this.room.send('ent.remove', { id: ent.id });
  }

  speedOf(ent) { return this.types.get(ent.type)?.maxSpeed ?? DEFAULT_SPEED; }

  /** A transform reported by a player. Only the owner counts, and only within the speed of its type. */
  ownerMove(player, next) {
    const { room } = this, ent = this.byNet.get(next.netId), now = room.now;
    if (!ent || ent.owner !== player.id) return;             // it changed hands a moment ago
    if (!finite(next.x, next.y, next.z, next.vx, next.vy, next.vz)) { this.kernel.fail('broken transform'); }
    const far = Math.hypot(next.x - ent.x, next.y - ent.y, next.z - ent.z), max = this.speedOf(ent);
    if (ent._moved && now - ent._moved < SETTLE_MS && far > 6) return;
    ent._moved = 0;
    if (this.outside(next) || !ent._reach.allow(now, max, far)) { this.correct(ent); return; }
    const t = this.types.get(ent.type), clean = this.cleanMove(ent, next, max);
    if (t?.onOwnerMove) {
      let ok = true;
      try { ok = t.onOwnerMove(ent, clean) !== false; } catch (err) { this.kernel.modules._fail(t.owner, err, `${ent.type}.onOwnerMove`); }
      if (!ok || ent.gone || ent.owner !== player.id) { if (!ok) this.correct(ent); return; }
    }
    if (ent._moved === now) return;                          // the handler put it somewhere else
    Object.assign(ent, clean);
    ent._at = now;
    ent._changed = room.tick + 1;
  }
  outside({ x, y, z }) {
    const [sx, sy, sz] = this.room.voxels.size;
    return x < -OUTSIDE || z < -OUTSIDE || x > sx + OUTSIDE || z > sz + OUTSIDE || y < -1024 || y > sy + 1024;
  }
  cleanMove(ent, n, max) {
    const len = Math.hypot(n.qx, n.qy, n.qz, n.qw), speed = Math.hypot(n.vx, n.vy, n.vz), k = speed > max * 1.5 ? max * 1.5 / speed : 1;
    const q = len > 0.5 ? [n.qx / len, n.qy / len, n.qz / len, n.qw / len] : [ent.qx, ent.qy, ent.qz, ent.qw];
    return { x: n.x, y: n.y, z: n.z, qx: q[0], qy: q[1], qz: q[2], qw: q[3], vx: n.vx * k, vy: n.vy * k, vz: n.vz * k };
  }
  correct(ent) {
    this.kernel.metrics.count('move.refusedEnts');
    ent._show = true;
  }

  /** Every tick: ends what has lived long enough, and shows owners the truth when their picture of their own entity is wrong. */
  step(now) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const ent = this.list[i];
      if (!ent) continue;                                    // an onRemove handler took others along
      if (now >= ent._ends) { this.remove(ent); continue; }
      if (!ent._show || now - ent._shown < SHOW_EVERY) continue;
      ent._show = false;
      if (!ent.owner) continue;
      ent._shown = now;
      this.room.players.get(ent.owner)?.send('ent.add', { ent: ent.wire() });     // browsers do not listen to snapshots of what they drive
    }
  }
  /** Somebody left: what they drove stops and belongs to nobody. */
  release(userId) { for (const ent of this.all()) if (ent.owner === userId) ent.setOwner(null); }
}

export function createEnts(kernel) {
  const types = new Map();
  return {
    define(type, { maxSpeed, onOwnerMove, onRemove } = {}) {
      if (types.has(type)) throw new Error(`the entity type "${type}" is already defined`);
      if (maxSpeed !== undefined && !(maxSpeed >= 0)) throw new Error(`entity type "${type}": maxSpeed must be a number`);
      types.set(type, { maxSpeed, onOwnerMove, onRemove, owner: kernel.owner });
    },
    _room: room => new RoomEnts(kernel, types, room),
  };
}
