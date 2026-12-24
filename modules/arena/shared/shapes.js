// The shapes of a fight, the same on both sides: where a blow lands, where a thing in the air is, who stands in the way. Frozen: ask the lead.
//
// Sign: { id, shape, x, y, z, yaw, r, w, len, from, until, tone }  what lies on the floor before a blow lands. from, until: server time. tone: 'foe' (default), 'boss', 'gift'
//   circle  r                     everything within r of x, z
//   ring    r, w                  a band between r - w and r: stand close or far
//   cone    r, w                  r metres ahead in the direction of yaw, w = half the angle in degrees
//   line    len, w                len metres ahead from x, z, w = half its width
// Shot: { id, kind, x, y, z, dx, dy, dz, at, by, side }  dx, dy, dz: the velocity it starts with, at: server time of the start
const DEG = Math.PI / 180;

/** Things that fly. gravity m/s², r metres a body may miss by, life ms, splash: metres of the burst, glow: its colour. Speeds are chosen so that a machine's shot can be walked away from. */
export const KINDS = {
  coin: { speed: 62, gravity: 0, r: 0.35, life: 900, glow: '#ffd27a' },                       // slinger
  bulb: { speed: 19, gravity: 20, r: 0.3, life: 4000, splash: 3.2, glow: '#fff0c8' },         // bulb thrower
  token: { speed: 15, gravity: 0, r: 0.4, life: 2600, glow: '#ff4f7b' },                      // spat out by machines
  scrap: { speed: 17, gravity: 16, r: 0.7, life: 5000, splash: 3, glow: '#ff7a3d' },          // thrown by a boss
};

/** Which way a yaw looks: [x, z]. */
export const ahead = yaw => [-Math.sin(yaw), -Math.cos(yaw)];
/** The yaw that looks from one place to another. */
export const towards = (from, to) => Math.atan2(from.x - to.x, from.z - to.z);
/** Smallest difference between two angles, -PI..PI. */
export const turn = (a, b) => { const d = (b - a) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };

/** Is a body with radius `body` at x, z inside a sign? Its feet may be up to `high` metres over the floor of the sign: a jump over a low blow is no way out unless the sign says so. */
export function inside(s, x, y, z, body = 0.3, high = s.high ?? 2.6) {
  if (y < s.y - 1.6 || y > s.y + high) return false;
  const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz);
  if (s.shape === 'circle') return d <= s.r + body;
  if (s.shape === 'ring') return d <= s.r + body && d >= s.r - s.w - body;
  const [ax, az] = ahead(s.yaw ?? 0), along = dx * ax + dz * az, beside = Math.abs(dx * az - dz * ax);
  if (s.shape === 'line') return along >= -body && along <= s.len + body && beside <= s.w + body;
  if (d <= body + 0.4) return true;                                        // standing on its toes
  return d <= s.r + body && Math.abs(Math.atan2(beside, along)) <= s.w * DEG + Math.asin(Math.min(1, body / d));
}

/** Where a shot is at server time t: [x, y, z] in out. */
export function shotAt(s, t, out) {
  const dt = Math.max(0, t - s.at) / 1000;
  out[0] = s.x + s.dx * dt; out[1] = s.y + s.dy * dt - KINDS[s.kind].gravity * dt * dt / 2; out[2] = s.z + s.dz * dt;
  return out;
}

/** The velocity that lets a thing with this gravity and flat speed come down at a place. */
export function lob(from, to, gravity, speed) {
  const dx = to[0] - from[0], dz = to[2] - from[2], time = Math.max(0.45, Math.hypot(dx, dz) / speed);
  return [dx / time, (to[1] - from[1]) / time + gravity * time / 2, dz / time];
}

/** Metres from a point to an upright body: feet at x, y, z, radius r, height h. */
export function gapTo(px, py, pz, x, y, z, r, h) {
  const up = Math.max(y + r - py, 0, py - (y + h - r));
  return Math.max(0, Math.hypot(px - x, up, pz - z) - r);
}
