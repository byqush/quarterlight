// The ring line: three cars go round the Glass, stop at the four tram-stop marks and hang on a cable that lifts them over the roofs in the west.
// Where a car is follows from the clock of the server alone. The feet of the players, the check on the server and the picture all ask pose(), so they never disagree.
// In the eyes of a car -Z is ahead, +X is its right hand and the side of the Glass, y 0 the top of the rails.

const M = 192, RAD = Math.PI / 180;             // the middle of the city
export const RING = 51;                          // metres from the middle to the rails
export const RAIL_Y = 39.5;                      // the carriageway is half a block deep
export const CARS = 3;
export const LIFT = 10.5;                        // metres the cable carries a car above the street
export const CABLE = 5.35;                       // height of the cable above the rails of a car, below the G + 5 that the street leaves free

export const STOPS = [
  { deg: 22, name: 'MARKET' }, { deg: 112, name: 'BREAKERS ROAD' }, { deg: 202, name: 'CANAL' }, { deg: 292, name: 'CHUTES ROAD' },
];
export const DWELL = 8;                          // seconds at a stop
const DRIVE = 18, RAMP = 5, LEG = DWELL + DRIVE; // seconds between two stops, and to get going
export const ROUND = LEG * STOPS.length;         // seconds for the whole ring
const QUARTER = RING * Math.PI / 2, TOP = QUARTER / (DRIVE - RAMP);      // metres between two stops, metres per second in between
export const SPEED = TOP;
const EPOCH = 1767225600000;                     // 1 January 2026: keeps the count of rounds small, so that an angle keeps all its digits

/** Where the cable leaves the street and comes back, in degrees. Never outside of 112 to 292. */
const CLIMBS = [[114.5, 147, 167, 199.5], [204.5, 237, 257, 289.5]];
const ease = k => (1 - Math.cos(Math.PI * k)) / 2;

/** Metres above the street at an angle of 0 to 360 degrees. */
export function liftAt(deg) {
  for (const [a, b, c, d] of CLIMBS) if (deg > a && deg < d) return LIFT * (deg < b ? ease((deg - a) / (b - a)) : deg <= c ? 1 : ease((d - deg) / (d - c)));
  return 0;
}

/** Metres since the last stop, t seconds after leaving it. Speed grows and fades softly, so that nobody stumbles. */
function way(t) {
  if (t > DRIVE / 2) return QUARTER - way(DRIVE - t);
  if (t >= RAMP) return TOP * (t - RAMP / 2);
  const u = Math.max(0, t) / RAMP;
  return TOP * RAMP * (u * u * u - u * u * u * u / 2);
}

const clock = (car, ms) => (ms - EPOCH) / 1000 + car * ROUND / CARS;

/** Position of the middle of a car, its rails, and its yaw. The yaw goes on growing round after round: a jump by a full turn would spin everybody aboard. */
export function pose(car, ms, out = {}) {
  const t = clock(car, ms), round = Math.floor(t / ROUND), left = t - round * ROUND, leg = Math.min(STOPS.length - 1, Math.floor(left / LEG));
  const a = STOPS[0].deg * RAD + leg * Math.PI / 2 + way(left - leg * LEG - DWELL) / RING;
  out.x = M + Math.cos(a) * RING; out.z = M + Math.sin(a) * RING;
  out.y = RAIL_Y + liftAt((a / RAD) % 360);
  out.yaw = Math.PI - a - round * 2 * Math.PI;
  return out;
}

/** What a car is doing: { stop, standing, left }. stop is where it stands or where it goes next, left the seconds until it leaves or arrives. */
export function plan(car, ms, out = {}) {
  const t = clock(car, ms), left = t - Math.floor(t / ROUND) * ROUND, leg = Math.min(STOPS.length - 1, Math.floor(left / LEG)), at = left - leg * LEG;
  out.standing = at < DWELL;
  out.stop = out.standing ? leg : (leg + 1) % STOPS.length;
  out.left = (out.standing ? DWELL : LEG) - at;
  return out;
}

const seen = {};
/** Seconds until the next car opens its sides at a stop. 0 while one stands there. */
export function nextCar(stop, ms) {
  let best = ROUND;
  for (let car = 0; car < CARS; car++) {
    const p = plan(car, ms, seen);
    if (p.standing && p.stop === stop) return 0;
    const legs = (stop - p.stop + STOPS.length) % STOPS.length;
    best = Math.min(best, p.left + (p.standing ? DRIVE + ((legs + STOPS.length - 1) % STOPS.length) * LEG : legs * LEG));
  }
  return best;
}

// ── what is solid ─────────────────────────────────────────────────────────
export const DECK = 0.5, HALF = 3.3, WIDE = 1.2, DOOR = 0.8, ROOF = 2.85, PROW = 1.2;

/**
 * Boxes that carry people: floor and roof. They are narrower than what one sees. Everything else a car does to a body is said by meet(): the step of the physics
 * pushes a body the way a box drives, and beside a car in a curve that would mean to be thrown metres ahead (docs/requests/W12.4.md).
 */
export const BOXES = [
  { c: [0, DECK / 2 + 0.05, 0], h: [0.9, DECK / 2 - 0.05, HALF - 0.1] },
  { c: [0, ROOF + 0.12, 0], h: [1.1, 0.12, HALF - 0.2] },
];

/** Places to sit: x, y, z of the feet in the car, the yaw one looks to, and x of the place to stand when getting up. */
export const SEATS = [];
for (const x of [-1, 1]) for (const z of [-2.55, -1.5, 1.5, 2.55]) SEATS.push({ x: x * 0.78, y: DECK, z, yaw: x * Math.PI / 2, stand: x * 0.3 });

/** A point of a car in the world. q: a pose. */
export function inWorld(q, x, y, z, out = {}) {
  const c = Math.cos(q.yaw), s = Math.sin(q.yaw);
  out.x = q.x + x * c + z * s; out.y = q.y + y; out.z = q.z - x * s + z * c;
  return out;
}
/** A point of the world as seen from a car. */
export function inCar(q, x, y, z, out = {}) {
  const dx = x - q.x, dz = z - q.z, c = Math.cos(q.yaw), s = Math.sin(q.yaw);
  out.x = dx * c - dz * s; out.y = y - q.y; out.z = dx * s + dz * c;
  return out;
}
/** Is a point of a car inside of it? */
export const aboard = p => Math.abs(p.x) < WIDE + 0.1 && Math.abs(p.z) < HALF && p.y > DECK - 0.12 && p.y < ROOF - 0.3;

const BODY = 0.34, ELBOW = 0.5, DESK = 2.55, GAP = DOOR - 0.28, HASTE = 0.25;       // half a body, room beside the benches, room before the driver's desk, half a doorway, metres per step
const CHAIN = 0.85, HOP = 0.35;                                                      // where the chains hang while a car is moving, and how high one jumps over them
const q = {}, p = {}, before = {}, to = {}, doing = {};

/**
 * Is there a chain across an open side? side: 1 is the one of the Glass, where the stops are, -1 the outer one. From the bell of one stop to the brakes of the next both are
 * closed. The outer one always is: whoever comes in from the platform and keeps walking would otherwise walk straight out again on the other side.
 */
export const chained = (car, ms, side) => side < 0 || !plan(car, ms, doing).standing;

/**
 * What a car does to somebody, called after every step of a body { x, y, z, vx, vy, vz }: benches, railings and the driver's desk hold those who ride, whoever walks up to an
 * open side is taken aboard, and whoever stands in the way is pushed to the side, never faster than they could walk away. True when the body was moved.
 */
export function meet(body, ms) {
  for (let car = 0; car < CARS; car++) {
    pose(car, ms, q);
    if (Math.abs(body.x - q.x) > 6 || Math.abs(body.z - q.z) > 6 || body.y > q.y + ROOF || body.y < q.y - 1.8) continue;
    inCar(q, body.x, body.y, body.z, p);
    const ax = Math.abs(p.x), az = Math.abs(p.z), sx = p.x < 0 ? -1 : 1, sz = p.z < 0 ? -1 : 1;
    let { x, y, z } = p;
    if (aboard(p) && ax < WIDE) {
      if (az > DESK) z = sz * DESK;
      // On the street one may hop off over the chain, above the roofs nobody can.
      if (az <= GAP && ax > CHAIN && chained(car, ms, sx) && (q.y > RAIL_Y + 0.3 || p.y < DECK + HOP)) x = sx * CHAIN;
      if (ax > ELBOW && az > GAP) { if (ax > 0.85 && az < DOOR + 0.1) z = sz * GAP; else x = sx * ELBOW; }
    } else {
      const wide = BODY + (az < HALF ? WIDE : WIDE * Math.sqrt(Math.max(0, 1 - ((az - HALF) / PROW) ** 2)));             // the nose is round
      if (az > HALF + PROW || ax >= wide) continue;
      pose(car, ms - 50, before);
      const vx = (q.x - before.x) * 20, vz = (q.z - before.z) * 20, c = Math.cos(q.yaw), s = Math.sin(q.yaw);
      const towards = -sx * ((body.vx - vx) * c - (body.vz - vz) * s);
      if (az < DOOR + 0.2 && p.y > -0.7 && towards > 0.4) {                           // the open side; whoever comes a little beside it is led in
        x = sx * 0.8; y = DECK + 0.02; z = sz * Math.min(az, GAP);
        body.vx = vx; body.vz = vz; body.vy = (q.y - before.y) * 20;
      } else {
        x = sx * Math.min(wide, ax + HASTE);
        if (towards > 0) { body.vx += sx * towards * c; body.vz -= sx * towards * s; }
      }
    }
    if (x === p.x && y === p.y && z === p.z) continue;
    inWorld(q, x, y, z, to);
    body.x = to.x; body.y = to.y; body.z = to.z;
    return true;
  }
  return false;
}

/** The masts that carry the cable: { deg, x, z, top }. They stand on the outer kerb. */
export const MAST_RING = 57.4;
export const MASTS = [];
for (let deg = 0; deg < 360; deg += 7.5) {
  const off = deg % 90;
  if (deg % 15 ? off !== 7.5 && off !== 82.5 : off === 0) continue;                 // none in the middle of an avenue, two at its corners
  MASTS.push({ deg, x: M + Math.cos(deg * RAD) * MAST_RING, z: M + Math.sin(deg * RAD) * MAST_RING, top: RAIL_Y + liftAt(deg) + CABLE + 0.5 });
}

/** The shelters at the stops, on the side of the Glass: { stop, x, z, yaw }. +Z of a shelter looks to the rails. */
export const SHELTER = { r: 44.3, wide: 3.4, high: 3.3, deep: 1.3 };
export const SHELTERS = STOPS.map(({ deg }, stop) => ({ stop, x: M + Math.cos(deg * RAD) * SHELTER.r, z: M + Math.sin(deg * RAD) * SHELTER.r, yaw: Math.atan2(Math.cos(deg * RAD), Math.sin(deg * RAD)) }));

/** Makes cars, masts and shelters solid in a room or a browser. Returns what takes them away again. */
export function mount(colliders) {
  const ids = [];
  for (let car = 0; car < CARS; car++) {
    const q = { x: 0, y: 0, z: 0, yaw: 0 };
    let last = NaN;                                                                  // all boxes of a car ask for the same moment, one after the other
    BOXES.forEach(({ c: [x, y, z], h, yaw = 0 }, i) => {
      const id = `hub:tram:${car}:${i}`, p = { x: 0, y: 0, z: 0, yaw: 0 };
      ids.push(id);
      colliders.mover(id, { h }, ms => {
        if (ms !== last) { pose(car, ms, q); last = ms; }
        inWorld(q, x, y, z, p);
        p.yaw = q.yaw + yaw;
        return p;
      }, { kind: 'tram', car });
    });
  }
  ids.push('hub:tram:masts');
  colliders.set('hub:tram:masts', MASTS.map(m => ({ c: [m.x, (m.top + 40) / 2, m.z], h: [0.14, (m.top - 40) / 2, 0.14] })), { kind: 'tram' });
  ids.push('hub:tram:shelters');
  colliders.set('hub:tram:shelters', SHELTERS.flatMap(({ x, z, yaw }) => [-1, 1].map(s => {
    const u = s * (SHELTER.wide / 2 - 0.15);
    return { c: [x + Math.cos(yaw) * u, 40 + SHELTER.high / 2, z - Math.sin(yaw) * u], h: [0.07, SHELTER.high / 2, 0.07] };
  })), { kind: 'tram' });
  return () => { for (const id of ids) colliders.remove(id); };
}
