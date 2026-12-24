// What Amalgam brings along: the meter over a marquee, the bell of the office, the letters beside it, and the brass bolts one keeps. Owner: W19.5.
import { BOLT, PROP } from '../ids.js';

export const ITEMS = [
  { id: BOLT, title: 'Brass bolt', blurb: 'Held a meter onto somebody\'s door. Holds nothing now.', kind: 'material', rarity: 'uncommon', stack: 99, tradable: true, icon: 'bolt', color: '#c98b4a' },
];

export const PROPS = [
  {
    // Stands exactly where its core:portal stands: the hood lies over the marquee, the meter hangs on the right post, and the way through stays free.
    id: PROP.meter, title: 'Amalgam meter', category: 'Overglass', tags: ['door', 'amalgam'], size: [4.2, 5.6, 1.9], colliders: 'none', hidden: true,
    data: { left: 4, no: 1 }, schema: { left: 'int:0..4', no: 'int:1..99' },
  },
  {
    // stand: true gives it a foot of its own, for an office whose counter has moved.
    id: PROP.bell, title: 'Office bell', category: 'Overglass', tags: ['bell', 'amalgam'], size: [1.1, 0.65, 0.5], colliders: 'none', hidden: true, use: 'Ring for service', range: 3.2,
    data: { stand: false }, schema: { stand: 'bool' },
  },
  {
    // news: one word for what has just happened in the city. When it changes, the lamp burns again for everybody (server/raid/tray.js).
    id: PROP.tray, title: 'Letter tray', category: 'Overglass', tags: ['letter', 'amalgam'], size: [0.8, 0.65, 0.6], colliders: 'none', hidden: true, use: 'Read the letter', range: 3,
    data: { stand: false, news: 'rest' }, schema: { stand: 'bool', news: 'string:1..40' },
  },
];

export const HELP = [
  {
    id: 'folk:raid', title: 'Collectors', group: 'The city',
    body: `Amalgamated Amusements wants a meter on every door. Now and then its Collectors walk out of the office and hang one on a lit doorway, with a grey hood over the marquee. The doorway keeps working.

If you do not want to wait, go to the Amalgam office and ring the bell on the counter. The compass leads you there. After a visit the office is closed for ten minutes. Beside the bell lies a letter. It is not always the same one.

- The bag: every Collector carries one. Go up to him from behind and press [[interact.use]] to pull the cord. Without his bag he goes home.
- His eyes: from the front he only stamps your card, and that takes two seconds. When he works on the meter he turns his back to the street.
- With a friend: one stands before him and talks, the other pulls.
- The meter: four bolts. Press [[interact.use]] while the needle is in the lit part of the dial, and one jumps out. A Collector who is left alone screws them back in.

All meters off and all bags empty: the doors burn again, and everybody who helped is paid. If time runs out, the meters stay on the doors. You can still take them off then. After twenty minutes Odile Wick does it.

Keep the brass bolts. Wren Tully, the mechanic, likes them.`,
  },
];
