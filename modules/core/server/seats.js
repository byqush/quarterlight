// Sitting. The server picks the nearest free seat, so two people never share one.
// Nobody has to report standing up: a seat counts as taken only while its sitter is really there.

const SETTLE_MS = 1500;     // time to slide into the seat before the distance counts
const TAKEN_RANGE = 1;

/** A point of a prop in world space, using the same rotation as three.js rotation.y. */
export function propPoint(prop, x, y, z) {
  const c = Math.cos(prop.yaw), s = Math.sin(prop.yaw), k = prop.scale || 1;
  return [prop.x + (x * c + z * s) * k, prop.y + y * k, prop.z + (z * c - x * s) * k];
}

const seatsOf = room => ((room.data.core ??= {}).seats ??= new Map());

function isTaken(room, key, at, now, me) {
  const seat = seatsOf(room).get(key);
  if (!seat || seat.user === me) return false;
  const sitter = room.players.get(seat.user);
  if (sitter && (now - seat.since < SETTLE_MS || Math.hypot(sitter.x - at[0], sitter.y - at[1], sitter.z - at[2]) < TAKEN_RANGE)) return true;
  seatsOf(room).delete(key);
  return false;
}

export function sit(k, room, prop, player) {
  const seats = k.reg.props.get(prop.type).seats, now = k.now();
  let best = null;
  seats.forEach(([x, y, z, yaw], i) => {
    const key = `${prop.id}:${i}`, at = propPoint(prop, x, y, z);
    if (isTaken(room, key, at, now, player.id)) return;
    const d = Math.hypot(player.x - at[0], player.z - at[2]);
    if (!best || d < best.d) best = { key, at, yaw: prop.yaw + yaw, d };
  });
  if (!best) k.fail(seats.length > 1 ? 'Every place here is taken.' : 'Somebody is sitting here.');
  const taken = seatsOf(room);
  for (const [key, seat] of taken) if (seat.user === player.id) taken.delete(key);
  taken.set(best.key, { user: player.id, since: now });
  player.allowSpeed(40, 600);
  return { x: best.at[0], y: best.at[1], z: best.at[2], yaw: best.yaw };
}
