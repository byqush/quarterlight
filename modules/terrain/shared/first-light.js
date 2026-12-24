// What First Light brings along on both sides: its streets, its blocks (numbers 600 to 619) and props.
// Where the lamps stand is known to the server only. A browser learns it by walking there.

/** The nine streets. The place in this list is their number everywhere: in marks, messages and block numbers. light: 0..15 per channel. */
export const STREETS = [
  { name: 'Latch Street', color: '#ff9d42', light: [15, 9, 3] },
  { name: 'Thimble Lane', color: '#ff7f8f', light: [15, 6, 7] },
  { name: 'Bellfounder Row', color: '#ffd9a0', light: [15, 12, 7] },
  { name: 'Telescope Hill', color: '#9cc4ff', light: [8, 11, 15] },
  { name: 'Winter Stairs', color: '#dcebff', light: [12, 14, 15] },
  { name: 'Moth Alley', color: '#b48cff', light: [10, 6, 15] },
  { name: 'Ferryman\'s Walk', color: '#4fe0cf', light: [4, 14, 13] },
  { name: 'Baker\'s Bend', color: '#ffb04a', light: [15, 10, 4] },
  { name: 'The Overhead', color: '#e6f2a6', light: [13, 14, 8] },
];

const FIRST = 600;
/** Block numbers. awake: the lamp of street n has the number awake + n. */
export const NUM = {
  asleep: FIRST, awake: FIRST + 1, spark: FIRST + 10, window: FIRST + 11, windowRose: FIRST + 12, windowCool: FIRST + 13, dial: FIRST + 14, dialAwake: FIRST + 15,
};

const block = (num, id, title, color, color2, extra) => ({ num, id: `terrain:${id}`, title, category: 'Lamps', color, color2, pattern: 'lamp', rough: 0.4, sound: 'glass', hidden: true, ...extra });
const pane = { pattern: 'window', rough: 0.3, glow: 1.1 };

export const BLOCKS = [
  // A sleeping lamp still breathes a little: enough to be found in the dark, too little to light anything.
  block(NUM.asleep, 'lamp-asleep', 'Sleeping lamp', '#5a4a3c', '#2a2730', { glow: 0.5, anim: 'pulse' }),
  ...STREETS.map((s, i) => block(NUM.awake + i, `lamp-${i + 1}`, `Lamp of ${s.name}`, s.color, '#5b4636', { glow: 2.1, light: s.light })),
  // Only its light: the spark itself is drawn by client/first-light.js, so that it can float.
  block(NUM.spark, 'spark', 'Spark', '#ffd9a0', '#ffb347', { pattern: 'plain', opacity: 0, light: [15, 11, 5], solid: false }),
  block(NUM.window, 'window-lit', 'Woken window', '#39303a', '#ffbd6b', { ...pane, light: [6, 4, 2] }),
  block(NUM.windowRose, 'window-lit-rose', 'Woken window, rose', '#39303a', '#ff9a86', { ...pane, light: [6, 3, 2] }),
  block(NUM.windowCool, 'window-lit-cool', 'Woken window, late', '#2f323f', '#a5cdec', { ...pane, light: [3, 4, 6] }),
  block(NUM.dial, 'dial', 'Clock face, asleep', '#4a4651', '#37343f', { pattern: 'plaster', rough: 0.35, glow: 0.16 }),
  block(NUM.dialAwake, 'dial-lit', 'Clock face', '#ffe9c2', '#ffd27a', { pattern: 'plaster', rough: 0.35, glow: 1.7, light: [15, 12, 7] }),
];

/** The post is drawn, the light in its cage is a block. at: metres from the ground to the middle of that block. */
export const PROPS = [
  {
    id: 'terrain:lamp-post', title: 'Old lamp post', category: 'Lamps', tags: ['lamp', 'street', 'old'], size: [0.9, 6, 0.9], still: true, hidden: true,
    colliders: [{ c: [0, 1.5, 0], h: [0.12, 1.5, 0.12] }], data: { up: 4 }, schema: { up: 'int:2..6' },
  },
  {
    id: 'terrain:street-sign', title: 'Enamel street sign', category: 'Signs', tags: ['sign', 'street', 'name'], size: [2.6, 3, 0.3], still: true, hidden: true,
    colliders: [{ c: [0, 1.3, 0], h: [0.06, 1.3, 0.06] }], data: { text: '' }, schema: { text: 'string:0..24' },
  },
];

/** Room state and messages of this world beyond the ones in ids.js. */
export const LAMPS = 'terrain.lamps';            // state: [lamps awake, lamps] of every street
export const SPARKS = 'terrain.sparks';          // state: where sparks stand, flat [x, y, z, ...]
export const HELD = 'terrainSparks';             // public field of a player: how many sparks are carried
export const GLINT = 'terrain.light.glint';      // server to one person: { x, y, z }: nobody has found anything for a while, a sleeping lamp ticks
export const HOLD = 'terrain.light.hold';        // server to one person: { x, y, z, street }: the line of lamps is broken here
/** How near one stands to the clock to put the city to sleep, and how long after the finale it can be asked. */
export const CLOCK = { range: 7, wait: 20000 };

/** The first cell of the ground under or in which a spark can stand, seen from both sides the same: free, and something solid beside it. */
export const SIDES = [[0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]];
