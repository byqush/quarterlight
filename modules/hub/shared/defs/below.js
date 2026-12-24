// The machine below the Glass, the way into Underglass and the lever. Wheels and pistons move by the server clock, so everybody sees the same tooth in the same place,
// and whoever stands on one is carried by the same numbers on both sides. Owner: W12.5.

export const BLOCKS = [];                 // numbers 838 to 845

/** A gear of 24 teeth has a pitch circle of 3.72 m at scale 1; the city scales by teeth / 10, so a tooth is the same size on every wheel and they really mesh. */
export const PITCH = 3.72;
export const PISTON = { rest: 1.15, stroke: 1.05, low: 3.44, high: 3.94, r: 0.6 };      // where the rod hangs in the middle of its stroke, and its head as seen from the rod

/** Radians a gear has turned at t seconds. Never wrapped: a platform that jumps back by a whole turn would throw its riders. */
export const gearAngle = (data, t) => (data.offset ?? 0) + t * data.speed;
/** Metres the rod stands above the foot of the piston, at scale 1. */
export const pistonRise = (data, t) => PISTON.rest + Math.sin((t / data.beat + (data.offset ?? 0)) * Math.PI * 2) * PISTON.stroke;

const SPOKES = 4, HALF = Math.PI / 8;       // four crossed boards fill a disc up to its pitch circle, corner to corner

/**
 * What carries people: [{ h, pose(t in ms) }] for colliders.mover, the same on both sides. Only lying gears and pistons with `carry` do.
 */
export function ridesOf({ type, x, y, z, yaw = 0, scale: k = 1, data }) {
  if (!data.carry) return [];
  if (type === 'hub:piston') {
    const h = [PISTON.r * k, (PISTON.high - PISTON.low) / 2 * k, PISTON.r * k], mid = (PISTON.high + PISTON.low) / 2;
    return [{ h, pose: t => ({ x, y: y + (pistonRise(data, t / 1000) + mid) * k, z, yaw }) }];
  }
  if (type !== 'hub:gear' || data.upright) return [];
  const r = PITCH * k, h = [r * Math.cos(HALF), 0.25 * k, r * Math.sin(HALF)];
  return Array.from({ length: SPOKES }, (_, i) => ({ h, pose: t => ({ x, y, z, yaw: yaw + gearAngle(data, t / 1000) + i * Math.PI / SPOKES }) }));
}

const MOUTH = 2, SPREAD = 0.55;             // points of a chute that belong to its mouth, and how far to the side somebody may step off
/**
 * The rails of a chute: [{ id, points }], laid in this order on both sides. A rail catches only feet that come down right on it, but people step off a belt that is
 * two metres wide. So three short ones lead from the mouth into the real one. The real one comes first: where they meet, the first one laid takes over the rider.
 */
export function railsOf({ id, points }) {
  const a = points[0], b = points[MOUTH], x = b[0] - a[0], z = b[2] - a[2], len = Math.hypot(x, z) || 1;
  return [{ id: `hub:coinway:${id}`, points: points.slice(MOUTH) },
    ...[0, -SPREAD, SPREAD].map((o, i) => ({ id: `hub:coinway:${id}:${i}`, points: [[a[0] - z / len * o, a[1], a[2] + x / len * o], b] }))];
}

const carries = { key: 'carry', label: 'Carries people', type: 'toggle' };

export const PROPS = [
  {
    id: 'hub:gear', title: 'Great gear', category: 'Machine', tags: ['gear', 'machine', 'wheel', 'platform'],
    size: [8, 0.8, 8], colliders: 'none',
    data: { teeth: 24, speed: 0.12, color: '#b98a45', upright: false, offset: 0, carry: false },
    schema: { teeth: 'int:8..40', speed: 'num:-2..2', color: 'color', upright: 'bool', offset: 'num:-7..7', carry: 'bool?' },
    fields: [
      { key: 'teeth', label: 'Teeth', type: 'number', min: 8, max: 40 },
      { key: 'speed', label: 'Speed, below 0 turns right', type: 'number', min: -2, max: 2 },
      { key: 'color', label: 'Metal', type: 'color' },
      { key: 'upright', label: 'Standing', type: 'toggle' }, carries,
    ],
  },
  {
    id: 'hub:piston', title: 'Piston', category: 'Machine', tags: ['machine', 'pump', 'lift'],
    size: [1.8, 7, 1.8], colliders: [{ c: [0, 1.6, 0], h: [0.85, 1.6, 0.85] }],
    data: { beat: 2.4, offset: 0, color: '#8a5a3a', carry: false }, schema: { beat: 'num:0.5..20', offset: 'num:0..1', color: 'color', carry: 'bool?' },
    fields: [{ key: 'beat', label: 'Seconds per stroke', type: 'number', min: 0.5, max: 20 }, { key: 'color', label: 'Metal', type: 'color' }, carries],
  },
  {
    id: 'hub:hatch', title: 'Hatch', category: 'Machine', tags: ['door', 'machine'], size: [2.4, 0.9, 2.4], hidden: true, use: 'Climb down', range: 3,
    colliders: [{ c: [0, 0.1, 0], h: [1.2, 0.1, 1.2] }],
  },
  { id: 'hub:lever', title: 'Lever', category: 'Machine', tags: ['machine'], size: [1.2, 2, 1.2], hidden: true, use: 'Pull the lever', range: 3, colliders: [{ c: [0, 0.6, 0], h: [0.4, 0.6, 0.4] }] },
  {
    // A slate with twelve round slots: how many coins of the loose change the one who looks has found. Using it repeats the next hint.
    id: 'hub:tally', title: 'Slate of the loose change', category: 'Overglass', tags: ['board'], size: [2.6, 1.9, 0.3], mount: 'wall', hidden: true, use: 'Read the slate', range: 3, colliders: 'none',
  },
];

/** Given by server/below.js through the service of accounts. */
export const ALL_TWELVE = 'hub:all-twelve';
export const BADGES = [{ id: ALL_TWELVE, title: 'Exact Change', blurb: 'Find all 12 coins that fell out of the machine below the city.', icon: 'piggy-bank', tone: 'bulb', shape: 0, group: 'city', order: 40, needs: 'hub' }];

export const HELP = [
  {
    id: 'hub:above', title: 'Roofs and the coinway', group: 'Overglass',
    body: 'Ride over the city on the coinway: brass chutes that carry people as well as coins. One begins on the arrival terrace, at the southern end of the railing: go up the step and walk straight off its edge.\n\n'
      + '- You can leave a chute at any point: [[jump]] jumps off, [[crouch]] lets you drop.\n'
      + '- The house THE WAY UP stands on the corner of the south avenue. Its stair is open day and night, and from its top you can walk on from roof to roof.\n'
      + '- Twelve coins once fell out of the machine and were never swept up. They only show themselves to somebody who comes close. The slate beside the stair keeps count for you and repeats the last hint.',
  },
  {
    id: 'hub:below', title: 'Below the Glass', group: 'Overglass',
    body: 'You can go down to the machine under the plaza. A service door behind the arrival terrace leads there.\n\n'
      + '- Lying gears and pistons marked with a bright ring carry whoever stands on them, there and in your own worlds. Under Things, Machine, the switch is called "Carries people".\n'
      + '- There is a lever down there. Pull it to find out what it does. It moves once every three minutes.',
  },
];
