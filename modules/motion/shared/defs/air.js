// Things of the air: the updraft and the boost ring, and what a wing can do. Owner: W03.1. Ids and data keys are frozen (worlds are saved with them); sizes, looks and words may change.
const num = (key, label, min, max) => ({ key, label, type: 'number', min, max });

export const AIR = [
  {
    id: 'motion:updraft', title: 'Updraft', category: 'Movement', tags: ['wind', 'fan', 'fly', 'glide', 'air', 'up'], size: [3, 0.5, 3], colliders: [{ c: [0, 0.2, 0], h: [1.4, 0.2, 1.4] }],
    data: { height: 24, power: 1, color: '#6aa8ff' }, schema: { height: 'num:4..96', power: 'num:0.3..2', color: 'color' },
    fields: [num('height', 'Height of the wind, metres', 4, 96), num('power', 'Strength (from 0.8 on it lifts people without a wing)', 0.3, 2), { key: 'color', label: 'Light', type: 'color' }],
  },
  {
    id: 'motion:ring', title: 'Boost ring', category: 'Movement', tags: ['speed', 'fly', 'glide', 'hoop', 'boost'], size: [4.4, 4.4, 0.6], colliders: 'none',
    data: { tilt: 0, color: '#ffd27a' }, schema: { tilt: 'num:-90..90', color: 'color' },
    fields: [num('tilt', 'Points upwards, degrees (minus: down)', -90, 90), { key: 'color', label: 'Bulbs', type: 'color' }],
  },
];

// ── the column of wind ────────────────────────────────────────────────────
/** The wind widens as it rises: [from this height, half the width], metres at scale 1. The model draws the same shape. */
export const COLUMN = [[0, 1.8], [4, 2.8], [10, 4]];
export const PUSH = 34;                          // m/s² upwards at strength 1; gravity is 24

/** What the updraft does to the space around it, see shared/fields.js. The ring does nothing until somebody flies through it. */
export const airFields = {
  'motion:updraft': prop => {
    const { height, power } = prop.data, zones = [];
    COLUMN.forEach(([from, half], i) => {
      const to = Math.min(height, COLUMN[i + 1]?.[0] ?? height), h = (to - from) / 2;
      if (h > 0) zones.push({ c: [prop.x, prop.y + from + h, prop.z], h: [half * prop.scale, h, half * prop.scale], props: { push: [0, PUSH * power, 0], drag: 0.9 } });
    });
    return { zones };
  },
};

// ── the ring ──────────────────────────────────────────────────────────────
export const HOOP = { y: 2.2, r: 1.9 };          // middle above the foot, and radius of the bulbs, metres at scale 1
/** Middle and direction of a ring in the world: { x, y, z, r, dx, dy, dz } in out. */
export function hoopOf(prop, out) {
  const tilt = prop.data.tilt * Math.PI / 180, c = Math.cos(tilt);
  out.x = prop.x; out.y = prop.y + HOOP.y * prop.scale; out.z = prop.z; out.r = HOOP.r * prop.scale;
  out.dx = -Math.sin(prop.yaw) * c; out.dy = Math.sin(tilt); out.dz = -Math.cos(prop.yaw) * c;
  return out;
}

// ── the wing ──────────────────────────────────────────────────────────────
/** Metres a wing may climb above where its flight began, with nothing but its own speed. Clearly below MOVE.rises.glide. */
export const CLIMB = 24;
/** Drag as a share of gravity: rest + grow * (speed / cruise)², and much more above the top speed. */
export const DRAG = { rest: 0.13, grow: 0.045, over: 2 };

/** How fast a wing is under this gravity (m/s²) and rules.speed: { cruise, top } in m/s, sink: the least height it loses per second. Less weight means slower and softer. */
export function wingOf(gravity, speed, out = {}) {
  const k = speed * Math.min(1, Math.max(0.35, (gravity / 24) ** 0.35));
  out.cruise = 12.5 * k; out.top = 26 * k; out.sink = 1.1 * k;
  return out;
}

export const AIR_HELP = [
  {
    id: 'motion:air', title: 'The awning', group: 'Moving',
    body: 'Step off something high and hold [[jump]]. A striped shop awning snaps open over your back, and you fly. Let go and it folds. Nobody has to earn it.\n\n'
      + '- Look down and you race. Look up, and the speed becomes height again. You never get back quite as much as you spent.\n'
      + '- Look to the side to turn. The keys for left and right lean you further into the curve.\n'
      + '- The key for walking backwards is the brake.\n'
      + '- Before you land, look up a little: the wing slows down and sets you on your feet.\n\n'
      + 'A column of wind carries you up and holds you while you do nothing. Walk forwards to leave it, or ride it to the top. A ring of bulbs throws you on, whichever side you come from.\n\n'
      + 'In a world where you may build, both stand on the shelf under Movement. The updraft has a height and a strength, the ring can point up or down.',
  },
];
