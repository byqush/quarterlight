// One person in one room: where the body is, where it was during the last second, and how the server moves it.
import { BODY, FLAGS } from '../../shared/constants.js';
import { MoveCheck } from './room-move.js';

const DROP = 96;                         // metres down to the ground for somebody who hangs in the air; without any, back to the spawn
const PAST = 64;                         // remembered places, enough for a second even when delayed reports arrive at once
const STEP = 5;                          // numbers per place: time, x, y, z, yaw
const TURN = Math.PI * 2;

export class RoomPlayer {
  constructor(kernel, room, user, netId, at) {
    this._kernel = kernel;
    this._known = user;
    this.id = user.id; this.netId = netId; this.room = room;
    [this.x, this.y, this.z, this.yaw] = at;
    this.pitch = 0; this.vx = 0; this.vy = 0; this.vz = 0; this.mode = 'walk'; this.flags = 0;
    this.data = {};
    this._extra = {};
    this._joined = false;                // true once its world.enter was sent and the others know it
    this._lostAt = 0;                    // when the connection broke, 0 while it is there
    this._warp = 0;                      // number of the last teleport, reports made before it are ignored
    this._seq = -1;
    this._at = room.now;                 // server time of its position
    this._changed = room.tick + 1;
    this._stream = null;                 // chunks still to be sent, see room-stream.js
    this._eye = null;                    // the player whose surroundings it watches instead of its own, see modules/net/server/watch.js
    this._edits = new Set();             // the last edits that were accepted, so that one sent again after a break is not carried out twice
    this._volume = null;                 // blocks it may still change this minute, see room-edits.js
    this._view = { netId, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0, mode: 'walk', flags: 0 };
    this._past = new Float64Array(PAST * STEP);
    this._count = 0;
    this._move = new MoveCheck(room, this);
    this._remember();
    this._move.reset();
  }
  get user() { return this._kernel.users.get(this.id) ?? this._known; }
  get name() { return this.user.name; }

  // ── what modules use ────────────────────────────────────────────────────
  send(type, data) { this._kernel.net.toUser(this.id, type, data); }

  teleport(x, y, z, yaw = this.yaw, reason = 'teleport') {
    if (![x, y, z, yaw].every(Number.isFinite)) throw new Error(`teleport needs a place, got ${x}, ${y}, ${z}, ${yaw}`);
    this.x = x; this.y = y; this.z = z; this.yaw = yaw;
    this.vx = this.vy = this.vz = 0;
    this._place();
    this._pushed('teleport', 300, reason);
    if (this._joined) this.send('you.warp', { x, y, z, yaw, reason, warp: this._warp });
  }
  impulse(x, y, z) {
    if (![x, y, z].every(Number.isFinite)) throw new Error(`impulse needs a direction, got ${x}, ${y}, ${z}`);
    this._move.impulse(x, y, z);
    this._pushed('impulse', 1500);
    this.send('you.impulse', { x, y, z });
  }
  allowSpeed(metresPerSecond, ms) {
    this._move.allowSpeed(metresPerSecond, ms);
    this._pushed('speed', ms + 600);
  }
  /** Whoever keeps an account of how people move has to know when the server itself throws them around. ms: how long it counts. why: the reason of a teleport. */
  _pushed(how, ms, why) { this._kernel.bus.emit('player:pushed', { room: this.room, player: this, how, ms, why }); }
  /** It hangs on to something the check does not know, such as a rail or a rope: heights are counted from here, as if it stood on the ground. */
  holds() { this._move.holds(); }
  /** Goes up with every teleport, so a module can tell a throw from a step. */
  get warp() { return this._warp; }

  respawn(reason = 'respawn') {
    const [x, y, z, yaw] = this.room.arrival();
    this.teleport(x, y, z, yaw, reason);
    this._kernel.bus.emit('player:respawn', { room: this.room, player: this, reason });
  }

  /** Where it was msAgo milliseconds before now, at most one second back. */
  at(msAgo) {
    const t = this.room.now - Math.max(0, Math.min(1000, msAgo)), p = this._past;
    const last = this._count - 1, first = Math.max(0, this._count - PAST), slot = i => (i % PAST) * STEP;
    let i = last;
    while (i > first && p[slot(i)] > t) i--;
    const a = slot(i);
    if (i === last || p[a] > t) return { x: p[a + 1], y: p[a + 2], z: p[a + 3], yaw: p[a + 4] };
    const b = slot(i + 1), span = p[b] - p[a], k = span > 0 ? (t - p[a]) / span : 1;
    if (Math.hypot(p[b + 1] - p[a + 1], p[b + 2] - p[a + 2], p[b + 3] - p[a + 3]) > 12) return { x: p[a + 1], y: p[a + 2], z: p[a + 3], yaw: p[a + 4] };     // a teleport has no way between
    let turn = (p[b + 4] - p[a + 4]) % TURN;
    if (turn > Math.PI) turn -= TURN; else if (turn < -Math.PI) turn += TURN;
    return { x: p[a + 1] + (p[b + 1] - p[a + 1]) * k, y: p[a + 2] + (p[b + 2] - p[a + 2]) * k, z: p[a + 3] + (p[b + 3] - p[a + 3]) * k, yaw: p[a + 4] + turn * k };
  }

  /** Small public facts everybody's browser sees in players.get(id).extra. null deletes a key. */
  extra(patch) {
    let changed = false;
    for (const [k, v] of Object.entries(patch)) {
      const old = this._extra[k];
      if (v === null || v === undefined) { if (old === undefined) continue; delete this._extra[k]; }
      else { if (old === v && typeof v !== 'object') continue; this._extra[k] = v; }
      changed = true;
    }
    if (changed && this._joined) this.room.send('player.update', { id: this.id, patch: { extra: patch } });
  }

  // ── for the room ────────────────────────────────────────────────────────
  /** A new place chosen by the server: reports from before are void from here on. */
  _place() {
    this._warp = this.room.nextWarp(this.id);
    this._remember();
    this._move.reset();
    this._touch();
  }
  _touch() { this._at = this.room.now; this._changed = this.room.tick + 1; }
  _remember() {
    const { now } = this.room, p = this._past, last = ((this._count - 1) % PAST) * STEP;
    if (this._count && now - p[last] > 150) this._write(now - 50, p[last + 1], p[last + 2], p[last + 3], p[last + 4]);     // it stood there until just now
    this._write(now, this.x, this.y, this.z, this.yaw);
  }
  _write(t, x, y, z, yaw) {
    const i = (this._count++ % PAST) * STEP, p = this._past;
    p[i] = t; p[i + 1] = x; p[i + 2] = y; p[i + 3] = z; p[i + 4] = yaw;
  }

  /** A report of the browser about its own body. */
  _report(s) {
    if (!Number.isFinite(s.x + s.y + s.z)) this._kernel.fail('broken position');
    if (s.warp !== this._warp || s.seq === this._seq || !this._joined) return;
    const step = this._seq < 0 ? 1 : (s.seq - this._seq) >>> 0;
    if (step > 0x7fffffff) return;                           // older than what is already known
    const { room, _move: move } = this;
    this._seq = s.seq;
    if (s.y < room.world.rules.voidY) { this.respawn('void'); return; }
    const still = s.x === this.x && s.y === this.y && s.z === this.z;
    const wrong = move.check(s, Math.min(100, step));
    if (wrong) { this._refuse(wrong, s.yaw); return; }
    const top = move.fast * 1.3 + 10, speed = Math.hypot(s.vx, s.vz), k = speed > top ? top / speed : 1;      // others draw us ahead by this speed
    if (still && s.yaw === this.yaw && s.pitch === this.pitch && s.mode === this.mode && s.flags === this.flags && s.vx === this.vx && s.vy === this.vy && s.vz === this.vz) return;
    this.x = s.x; this.y = s.y; this.z = s.z; this.yaw = s.yaw; this.pitch = s.pitch;
    this.vx = s.vx * k; this.vy = s.vy; this.vz = s.vz * k; this.mode = s.mode; this.flags = s.flags;
    this._remember();
    this._touch();
  }

  /** Back to the last place that was fine. The budgets of the check are kept, so trying again and again gains nothing. */
  _refuse(why, yaw) {
    const shut = this._move.shut(), built = shut?.built === true;
    this._kernel.metrics.count(`move.refused.${why}`);
    this._kernel.bus.emit('player:refused', { room: this.room, player: this, why, built });
    this._kernel.log.debug(`${this.name}: step refused (${why})${shut ? ', let out' : ''}`);
    if (shut) { this._letOut(shut, yaw); return; }
    if (why === 'hover') {                                   // back into the air would never end: down to the ground
      const down = this.room.space.drop({ x: this.x, y: this.y, z: this.z, width: BODY.width, height: BODY.height }, DROP);
      if (down >= DROP) { this.respawn('void'); return; }
      this.teleport(this.x, this.y - down, this.z, yaw, 'refused');
      return;
    }
    this._sendBack(yaw);
  }
  _sendBack(yaw) {
    this.vx = this.vy = this.vz = 0;
    this._warp = this.room.nextWarp(this.id);
    this._touch();
    this.send('you.warp', { x: this.x, y: this.y, z: this.z, yaw, reason: 'refused', warp: this._warp });
  }

  /** Blocks or a thing were put where it stands: to the nearest room, because back into the rock would never end. The way there is paid for, so nobody climbs or races like this. */
  _letOut({ at, built }, yaw) {
    if (at) {
      this._move.letOut(at);
      [this.x, this.y, this.z] = at;
      this._remember();
      if (built) this._pushed('teleport', 300);              // height that came from the server, not from a wing
      this._sendBack(yaw);
    } else this.respawn();
    if (built || !at) this.send('notice', { text: at ? 'Something was built where you stood. This is the nearest free spot.' : 'You were walled in with no way out, so you are back at the start.', kind: 'info' });
  }

  /** The line broke. The body stays where it is, so friends see that somebody will be back. */
  _lose() {
    this._lostAt = this.room.now;
    this._stream = null;
    this.vx = this.vy = this.vz = 0;
    this.flags |= FLAGS.AWAY;
    this._touch();
    for (const ent of this.room.ents.list) if (ent.owner === this.id) ent.move({ vx: 0, vy: 0, vz: 0 });      // nobody steers it now
  }

  /** As others see it, for world.enter and player.join. */
  wire() {
    const { id, name, color, initials, role, avatar } = this.user, { netId, x, y, z, yaw, pitch, mode, flags } = this;
    return { id, netId, name, color, initials, role, avatar, equipped: this._kernel.inventory.equipped(id), extra: this._extra, x, y, z, yaw, pitch, mode, flags };
  }
}
