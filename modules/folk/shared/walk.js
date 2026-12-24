// How people of the city move: nobody sends positions. The server says once "from here along these points, since then, this fast", and everybody
// computes the same place from the shared clock. A person who stands costs nothing at all. Used for townsfolk and for Collectors. Frozen: ask the lead.
//
// LEG = { p: [[x, y, z], ...], t0, v, yaw, act }
//   p    the way, one point when somebody stands. y is the height of the feet      t0   server time in ms at which the way begins
//   v    metres per second                                                          yaw  where the body looks when it stands (or has arrived); 0 looks towards -Z
//   act  what somebody does there: an emote id, or '' for nothing

export const STROLL = 1.35;                   // m/s, a townsperson with time
export const HURRY = 2.6;                     // m/s, a Collector with a form to deliver

const lengths = new WeakMap();                // leg -> running length at every point

function measure(leg) {
  let l = lengths.get(leg);
  if (l) return l;
  l = [0];
  for (let i = 1; i < leg.p.length; i++) l.push(l[i - 1] + Math.hypot(leg.p[i][0] - leg.p[i - 1][0], leg.p[i][1] - leg.p[i - 1][1], leg.p[i][2] - leg.p[i - 1][2]));
  lengths.set(leg, l);
  return l;
}

/** The yaw of a body that looks from a towards b. */
export const yawTo = (ax, az, bx, bz) => Math.atan2(ax - bx, az - bz);
/** Marks and props face a visitor with their +Z side; a body looks along -Z. */
export const bodyYaw = propYaw => propYaw + Math.PI;

export const stand = (x, y, z, yaw = 0, act = '') => ({ p: [[x, y, z]], t0: 0, v: 0, yaw, act });
export const walk = (points, t0, { v = STROLL, yaw = null, act = '' } = {}) => {
  const a = points.at(-2) ?? points[0], b = points.at(-1);
  return { p: points, t0, v, yaw: yaw ?? (points.length > 1 ? yawTo(a[0], a[2], b[0], b[2]) : 0), act };
};

/** Ms the whole way takes. */
export const lasts = leg => (leg.v > 0 && leg.p.length > 1 ? measure(leg).at(-1) / leg.v * 1000 : 0);

/** Where somebody is at server time `now`: fills out with x, y, z, yaw, speed (0 when standing) and there (true once arrived). Allocates nothing. */
export function poseAt(leg, now, out) {
  const { p } = leg, last = p.length - 1;
  if (last > 0 && leg.v > 0) {
    const l = measure(leg), s = Math.max(0, (now - leg.t0) / 1000 * leg.v);
    if (s < l[last]) {
      let i = 1;
      while (l[i] < s) i++;
      const a = p[i - 1], b = p[i], k = (s - l[i - 1]) / (l[i] - l[i - 1] || 1);
      out.x = a[0] + (b[0] - a[0]) * k; out.y = a[1] + (b[1] - a[1]) * k; out.z = a[2] + (b[2] - a[2]) * k;
      out.yaw = yawTo(a[0], a[2], b[0], b[2]); out.speed = now < leg.t0 ? 0 : leg.v; out.there = false;
      return out;
    }
  }
  out.x = p[last][0]; out.y = p[last][1]; out.z = p[last][2];
  out.yaw = leg.yaw; out.speed = 0; out.there = true;
  return out;
}
