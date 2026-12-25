// One present a day: a small parcel that is of no use to whoever has it, and the twelve things that can be in it. None of them has a price, none
// can be sold, traded or given on, so ten invented names win nothing with them.
//   data.gift   'parcel' | 'wear' | 'use' | 'put'       what one can do with it
//   data.for    what it is good for, said to whoever has just been given it          data.verb, data.move   the words on its button
//   data.after  { title, blurb } once it has been used: it is over, but it stays, because it says from whom it came
//   data.prop   what stands in a world when it has been put up
import { POCKET } from './rules.js';

export const PARCEL = 'economy:present';
/** reach: metres to hold it out, slack: metres until the answer, seconds: for the answer, pause: ms before the same person is asked again, scene: ms of the unwrapping. */
export const GIVE = { reach: 6, slack: 10, seconds: 45, pause: 60000, scene: 6600 };
/** The field everybody sees of somebody who holds a present out, with the id of the one it is for. */
export const HELD_OUT = 'economy.present';
/** What two people did together, as it stands in "You and Bob ... together". */
export const DEEDS = { friends: 'are friends now', built: 'built something together', raised: 'raised something together', raced: 'raced each other', freed: 'freed a door together', mended: 'mended a machine together', greeted: 'have met properly now' };
/** ms from the seed in the ground to the open flower. */
export const GROWS = 600000;

const thing = (id, kind, title, color, blurb, data, more = {}) => ({ id: `economy:${id}`, title, blurb, kind, rarity: 'common', stack: 1, tradable: false, icon: 'gift', color, data, ...more });
const wear = (id, slot, title, colors, blurb, good) => thing(id, 'wearable', title, colors[0], blurb, { gift: 'wear', for: good, colors }, { slot });
const use = (id, title, color, blurb, data) => thing(id, 'keepsake', title, color, blurb, { gift: 'use', wait: 1500, spend: false, ...data }, { slot: POCKET });
const put = (id, title, color, blurb, data) => thing(id, 'keepsake', title, color, blurb, { gift: 'put', wait: 1500, spend: false, prop: `economy:put-${id}`, verb: 'Put up', move: 'Put up here', ...data });

export const THINGS = [
  wear('paper-star', 'neck', 'Paper star', ['#ffd27a', '#ff7a3d'], 'For the lapel. It was a tram timetable before.', 'It goes on your lapel.'),
  wear('moon-badge', 'neck', 'Moon badge', ['#24406e', '#ffe2a0', '#b9c3cc'], 'Painted tin with half a moon on it. The other half is on the back.', 'It goes on your lapel.'),
  wear('paper-crown', 'hat', 'Paper crown', ['#ff4f7b', '#ffd27a'], 'It fits everybody, and nobody has to rule anything.', 'It goes on your head.'),
  wear('wrist-ribbon', 'hands', 'Ribbon for the wrist', ['#38d6c4', '#f5ecdd'], 'Tied with a knot that has never come undone by itself.', 'It goes around your wrist.'),
  use('last-sparkler', 'The last sparkler', '#ffd27a', 'It can be lit once. Pick a good evening.', { verb: 'Light', for: 'It can be lit once. Pick a good evening.', once: true, after: { title: 'Burnt-out sparkler', blurb: 'Only the wire is left. It was a good evening.' } }),
  use('confetti-fist', 'A fistful of confetti', '#ff4f7b', 'Thrown once, found for weeks.', { verb: 'Throw', for: 'It can be thrown once.', once: true, after: { title: 'One piece of confetti', blurb: 'It was in your sleeve. The others are out there somewhere.' } }),
  use('paper-bird', 'Paper bird', '#f5ecdd', 'Throw it. It flies a round and comes back, a little creased.', { verb: 'Throw', wait: 7000, for: 'Throw it, and it comes back.' }),
  use('music-box', 'Small music box', '#a43f5f', 'Eight notes, made from the name of whoever gave it. It knows no others.', { verb: 'Wind up', wait: 5500, for: 'It plays the name of whoever gave it.' }),
  put('seed', 'A seed', '#8a5636', 'It needs a world where you may build, and ten minutes. It has not said what it will be.', { verb: 'Plant', move: 'Plant it here', for: 'Plant it in a world of yours. It takes ten minutes to open.' }),
  put('postcard', 'Postcard', '#6aa8ff', 'A picture of where you stood when it was given to you.', { for: 'It shows where you two stood. Put it up in a world of yours.' }),
  put('evening-jar', 'Jar of evening', '#ffb27a', 'A spoonful of dusk with the lid on. It keeps.', { for: 'It shines. Put it up in a world of yours.' }),
  put('pinwheel', 'Pinwheel', '#ff7a3d', 'It turns with the wind, and a little without it.', { for: 'It turns by itself. Put it up in a world of yours.' }),
];

export const PRESENTS = [
  thing('present', 'keepsake', 'A present', '#a43f5f', 'For somebody else. You cannot open it, and nobody knows what is in it.', { gift: 'parcel' }),
  ...THINGS,
];

const stands = (id, title, size, more = {}) => ({ id: `economy:put-${id}`, title, category: 'Decoration', size, hidden: true, colliders: 'none', range: 2.6, use: p => `From ${p.data?.from ?? 'somebody'}`, data: {}, ...more });
/** What stands in a world. Nobody can place them by hand: they come out of the bag, and go back into it when they are taken down. */
export const PROPS = [
  stands('seed', 'Flower from a seed', [0.5, 1.1, 0.5]),
  stands('postcard', 'Postcard on a stand', [0.82, 1.05, 0.34]),
  stands('evening-jar', 'Jar of evening', [0.34, 0.5, 0.34], { light: { rgb: [11, 6, 5], at: [0, 0.3, 0] } }),
  stands('pinwheel', 'Pinwheel', [0.7, 1.35, 0.4]),
];

/** The name and the story of a thing as it is now: something that can be used once has others afterwards. */
export const storyOf = (def, meta) => (meta?.used && def?.data?.after ? def.data.after : { title: def?.title, blurb: def?.blurb });

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
/** Eight notes out of a name, in half tones above the lowest. The same name is always the same tune, and it always ends at home. */
export function tuneOf(name) {
  const letters = [...String(name || 'somebody').toLowerCase()].map(c => c.codePointAt(0));
  let at = letters[0] % 4 + 2;
  return Array.from({ length: 8 }, (_, i) => {
    if (i === 7) return SCALE[0];
    const n = SCALE[at];
    at = Math.abs(at + letters[(i + 1) % letters.length] % 5 - 2) % SCALE.length;
    return n;
  });
}

/** How far a flower is, 0 a seed in the ground .. 1 open. */
export const grown = (at, now) => Math.min(1, Math.max(0, (now - at) / GROWS));
