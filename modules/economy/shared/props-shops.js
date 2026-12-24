// W11.2: the stalls of the market and the counter for any world. What lies on them is written by the server.
//   economy:stall    data = { stall, goods: [{ item, price, gone }] }   stands only in Overglass and is never saved
//   economy:counter  data = { name, color }; its goods are in the state of the room under counterKey(id): [{ id, item, qty, price, meta }]

export const STALL = 'economy:stall';
export const COUNTER = 'economy:counter';
/** Metres somebody may have moved since opening a shop and still buy. */
export const SHOP_REACH = 8;
/** Counters in one world. */
export const COUNTERS = 12;

export const placeOf = propId => `prop:${propId}`;
export const counterKey = propId => `economy.counter:${propId}`;

/** What the four stalls are called and how they are painted. The keys are names of STALLS in rules.js. */
export const STALL_LOOKS = {
  parts: { shop: 'economy:parts', title: 'Bits & Bulbs', blurb: 'Loose parts, all of them working. The mending bench turns them into something.', paint: '#17786d', light: '#ffd27a' },
  fireworks: { shop: 'economy:fireworks', title: 'Small Fireworks', blurb: 'Stand it up, step back, look up. What you keep in your pocket is always at hand.', paint: '#a43f3a', light: '#ff9a5c' },
  hatstand: { shop: 'economy:hatstand', title: 'The Hatstand', blurb: 'Eight things to wear, and eight others tomorrow.', paint: '#3b2c5e', light: '#ffd9a0' },
  lost: { shop: 'economy:lost', title: 'Lost & Found', blurb: 'One of Ida\'s own things turns up every day. One, for the whole city.', paint: '#24344d', light: '#ffc27a' },
};

export const PROPS = [
  {
    id: STALL, title: 'Market stall', category: 'Economy', hidden: true,
    size: [6, 3, 3], colliders: [{ c: [0, 0.5, 0.82], h: [2.2, 0.5, 0.42] }],
    light: { rgb: [13, 10, 6], at: [0, 2.2, 0.6] },
    use: 'See what is for sale', range: 2.6,
    data: { stall: 'parts', goods: [] },
  },
  {
    id: COUNTER, title: 'Shop counter', category: 'Furniture', tags: ['shop', 'sell', 'stall', 'market', 'counter', 'coins', 'trade'],
    size: [2.6, 2.7, 1.3],
    colliders: [{ c: [0, 0.5, -0.02], h: [1.15, 0.5, 0.42] }, { c: [-1.16, 1.2, -0.34], h: [0.05, 1.2, 0.05] }, { c: [1.16, 1.2, -0.34], h: [0.05, 1.2, 0.05] }],
    light: { rgb: [12, 9, 5], at: [0, 1.9, 0.3] },
    use: 'See what is for sale', range: 2.6,
    data: { name: 'For sale', color: '#17786d' }, schema: { name: 'string:1..24', color: 'color' },
    fields: [{ key: 'name', label: 'Name on the sign', type: 'text', max: 24 }, { key: 'color', label: 'Paint', type: 'color' }],
  },
];
