// What Amalgam brings along: the meter over a marquee, the bell of the office, the letters beside it, and the brass bolts one keeps. Owner: W19.5.
import { GREAT } from '../great.js';
import { BOLT, PROP } from '../ids.js';

export const ITEMS = [
  { id: BOLT, title: 'Brass bolt', blurb: 'Held a meter onto somebody\'s door. Holds nothing now.', kind: 'material', rarity: 'uncommon', stack: 99, tradable: true, icon: 'bolt', color: '#c98b4a' },
  {
    // Given once in a lifetime to everybody who had a hand in a great evening (server/great/book.js), never sold.
    id: GREAT.lamp, kind: 'wearable', slot: 'neck', title: 'One small lamp', blurb: 'It burned for one minute with all the others. Nobody has blown it out yet.', rarity: 'epic', price: 0, tradable: false, stack: 1, icon: 'lamp', color: '#ffd27a',
    data: { colors: ['#c98b4a', '#ffe2a0', '#4b3a2a'] },
  },
];

export const PROPS = [
  {
    // Stands exactly where its core:portal stands: the hood lies over the marquee, the meter stands beside the right post, and the way through stays free.
    // Solid is the meter alone, up to the post: whoever walks up to it is stopped there and does not squeeze in between.
    id: PROP.meter, title: 'Amalgam meter', category: 'Overglass', tags: ['door', 'amalgam'], size: [5.4, 5.6, 1.9], colliders: [{ c: [2.24, 0.86, 0.48], h: [0.44, 0.86, 0.18] }], hidden: true,
    // of: the bolts it came with. first: the player it was hung for, on a first visit. post: it stands at a cable of the great evening, without door and hood.
    data: { left: 4, no: 1, of: 4, first: '', post: false }, schema: { left: 'int:0..4', no: 'int:1..99', of: 'int:1..4', first: 'string:0..64', post: 'bool' },
  },
  {
    // At the foot of Ida's coin: the names of everybody who helped to light every lamp at once. Before the first evening nothing stands on it but what is missing.
    id: GREAT.plaque, title: 'Plaque at the coin', category: 'Overglass', tags: ['names', 'lamps'], size: [1.7, 1.5, 0.5], colliders: [{ c: [0, 0.6, 0], h: [0.8, 0.6, 0.12] }], hidden: true, use: 'Read the plaque', range: 3.4,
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
    body: `Amalgamated Amusements wants a meter on every door. Now and then its Collectors walk out of the office and hang one on a lit doorway, with a grey hood over the marquee. Around it the street turns to ash. You can still walk in, but the key at that door belongs to the meter.

Whoever has just lit their first marquee gets a small visit of their own, once: one Collector, one meter, two bolts and no hurry. Friends may help.

If you do not want to wait, go to the Amalgam office and ring the bell on the counter. The compass leads you there. After a visit the office is closed for ten minutes. Beside the bell lies a letter. It is not always the same one.

- The bag: every Collector carries one. Go up to him from behind and press [[interact.use]] to pull the cord. Without his bag he goes home.
- His eyes: from the front he only stamps your card, and that takes two seconds. When he works on the meter he turns his back to the street.
- With a friend: one stands before him and talks, the other pulls.
- The meter: it stands beside the door, to the right of the frame, and has four bolts. Press [[interact.use]] while the needle is in the lit part of the dial, and one jumps out. With the last one the colour comes back to the street. A Collector who is left alone screws them back in.

All meters off and all bags empty: the doors burn again, and everybody who helped is paid. If time runs out, the meters stay on the doors. You can still take them off then. After twenty minutes Odile Wick does it.

Keep the brass bolts. Wren Tully, the mechanic, likes them. And every door you free is counted, see "Every lamp at once".`,
  },
  {
    id: 'folk:great', title: 'Every lamp at once', group: 'The city',
    body: `Odile Wick, the lamplighter, wants every lamp in the city lit at once, for one minute. It takes everybody, and one can also win it alone.

- Before: every door that players free from a meter is counted for the whole server. After eight doors Amalgam loses its patience, later after twelve. Whoever rings the bell of the Amalgam office then begins the evening. If nobody does, it begins by itself after a few minutes with people in the city.
- The dark: the lamps go out, street by street. The Great Meter comes down over the coin.
- Three cables hold it. Each ends at a post with small meters, as on the doors. Loosen the bolts with [[interact.use]] while the needle is in the light. With the last bolt of a post its cable falls, and one third of the city burns again.
- People of the city who know you well come out and keep the Collectors talking. Then you can pull the cords from behind.
- All together: the Great Meter has one needle for everybody. Stand near the coin and press [[interact.use]] while it is in the light. The more people play, the more have to press in the same round. Alone, one press is enough.

Whoever loosens a bolt, empties a bag or keeps a Collector busy has their name on the plaque at the coin, for good, also when they have to leave early. They get a few coins, once a day, and one small lamp to wear, once.

If time runs out, nobody loses anything. The lamps come back, the office rests for five minutes, and then the bell works again.`,
  },
];
