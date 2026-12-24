// The coin line and weightlessness as the server believes them. Owner: W03.3.
// The browser says where its coin has caught. Whether something is there, near enough and allowed is decided here, and only then others see the line.
import { MSG, ROPE } from '../shared/ids.js';
import { HAND, holds } from '../shared/defs/weight.js';

const ON_FEET = new Set(['walk', 'slide', 'climb', 'swim', 'seat']);
const IDLE = 0.7;                        // seconds a line may hang without anybody swinging on it: the first report comes a moment after the coin
const LOOK = 10;                         // ticks between two looks whether the block is still there
const FAST = 33;                         // metres per second a swing gives at most, a little under MOVE.speeds.hook
const CENTI = 100;

export function weight(k, motion) {
  /** at: where the coin holds, len: how long the line was at first, low: the lowest place since this body last stood somewhere. */
  const lineOf = p => (p.data.motionLine ??= { at: null, len: 0, idle: 0, ticks: 0, low: p.y });
  const farFrom = (p, at) => Math.hypot(at[0] - p.x, at[1] - p.y - HAND, at[2] - p.z);

  /** The kernel measures rises from the last ground. Whoever swings from roof to roof left that far below, so the height is announced to it. */
  function lift(p, metres) {
    const g = Math.max(0.5, p.room.zoneAt(p.x, p.y + 0.9, p.z).gravity ?? p.room.world.rules.gravity), v = Math.min(FAST, Math.max(14, Math.hypot(p.vx, p.vy, p.vz) + 4));
    p.allowSpeed(v, Math.max(0, metres - v * v / (2 * g)) / v * 1000);
  }

  function letGo(p, tell) {
    const s = lineOf(p);
    if (!s.at) return;
    s.at = null;
    const up = Math.abs(p.vy) + 8, g = Math.max(4, p.room.world.rules.gravity);
    lift(p, p.y - s.low + up * up / (2 * g) + 4);
    p.extra({ rope: null });
    if (tell) p.send(MSG.rope, { at: null });
  }

  k.net.on(MSG.rope, { schema: { at: 'vec3?' }, rate: [24, 3], room: true }, ({ player: p }, { at }) => {
    if (!p) return;
    if (!at) { letGo(p, false); return; }
    const s = lineOf(p), far = farFrom(p, at);
    if (!motion.may(p, 'hook') || far > ROPE.reach + ROPE.slack || !holds(p.room.space, at)) { letGo(p, false); p.send(MSG.rope, { at: null }); return; }
    s.at = at.map(v => Math.round(v * CENTI) / CENTI);
    s.len = Math.min(far, ROPE.reach); s.idle = 0; s.ticks = 0;
    lift(p, Math.max(0, at[1] + 8 - s.low - 40));
    p.extra({ rope: s.at });
  });

  function follow(room, dt) {
    for (const p of room.players.values()) {
      const s = lineOf(p);
      s.low = ON_FEET.has(p.mode) ? p.y : Math.min(s.low, p.y);
      if (!s.at) continue;
      s.idle = p.mode === 'hook' ? 0 : s.idle + dt;
      if (s.idle > IDLE) letGo(p, false);                                  // carried off, or a line that broke in the middle of a swing
      else if (++s.ticks % LOOK === 0 && !holds(room.space, s.at)) letGo(p, true);
    }
  }
  k.bus.on('room:open', ({ room }) => { room.onTick(dt => follow(room, dt)); });
  k.bus.on('player:respawn', ({ player }) => letGo(player, false));

  motion.claim('hook', (room, p) => {
    const s = lineOf(p);
    if (!s.at || !motion.may(p, 'hook') || farFrom(p, s.at) > s.len + ROPE.slack) return false;
    // Close to a facade the kernel takes a swing for somebody who runs along the wall.
    const speed = Math.hypot(p.vx, p.vz);
    if (speed > 7) p.allowSpeed(Math.min(FAST, speed + 5), 60);
    return true;
  });
  motion.claim('zero', (room, p) => {
    const zone = room.zoneAt(p.x, p.y + 0.9, p.z);
    return zone.mode === 'zero' || (zone.gravity ?? room.world.rules.gravity) < 1;
  });
}
