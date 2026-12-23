// When did a body pass through a gate? The browser reports 20 places a second and may not be asked for a time, so the server draws the
// line between two places and works out the moment itself. It looks a little into the past, where both places are already known.

export const LAG_MS = 75;                // how far behind the present we look
const BLIND_MS = 170;                    // after a jump the past still shows the old place
const JUMP = 12;                         // metres between two looks that nobody runs
const MARGIN = 0.25;                     // a shoulder beyond the post still counts
const DEEP = 0.4;                        // whoever is put down right inside a gate has reached it too

const OPENING = { 'logic:start': [5.2, 4], 'logic:finish': [5.2, 4] };
const HIGH = 3.6;                        // of a checkpoint: a jump over it counts

/** Width and height of the opening of a gate. */
export const opening = prop => OPENING[prop.type] ?? [prop.data.w ?? 3, HIGH];

/**
 * The way from a to b against a gate: null, or { f: 0..1 how far along, way: 1 when it went towards the back of the gate (-Z), -1 the other way }.
 * a and b are feet: { x, y, z }.
 */
export function crossing(prop, a, b) {
  const [w, h] = opening(prop), k = prop.scale || 1, c = Math.cos(prop.yaw), s = Math.sin(prop.yaw);
  const ax = a.x - prop.x, az = a.z - prop.z, bx = b.x - prop.x, bz = b.z - prop.z;
  const da = ax * s + az * c, db = bx * s + bz * c, through = (da > 0) !== (db > 0);
  if (!through && Math.abs(db) > DEEP * k) return null;
  const f = through ? da / (da - db) : 1, side = (ax + (bx - ax) * f) * c - (az + (bz - az) * f) * s, y = a.y + (b.y - a.y) * f - prop.y;
  if (Math.abs(side) > w * k / 2 + MARGIN || y < -0.6 || y > h * k) return null;
  return { f, way: db <= da ? 1 : -1 };
}

/** Which way one looks after passing a gate. */
export const onward = (prop, way) => (way > 0 ? prop.yaw : prop.yaw + Math.PI);

/** The last two places of one body. */
export class Track {
  constructor(now) { this.a = { x: 0, y: 0, z: 0, t: 0 }; this.b = { x: 0, y: 0, z: 0, t: 0 }; this.known = false; this.blindUntil = now; }
  /** The body was put somewhere else: what lies between is no way. */
  forget(now) { this.known = false; this.blindUntil = now + BLIND_MS; }
  /** Takes the next look. True when a and b are a way that was really walked. */
  step(player, now) {
    if (now < this.blindUntil) return false;
    const at = player.at(LAG_MS), next = this.a;
    this.a = this.b;
    next.x = at.x; next.y = at.y; next.z = at.z; next.t = now - LAG_MS;
    this.b = next;
    const { a, b } = this, was = this.known;
    this.known = true;
    return was && (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2 < JUMP * JUMP;
  }
}
