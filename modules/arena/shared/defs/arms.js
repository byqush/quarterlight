// The rack, the dummies, and what the handbook says about arms. Owner: W15.2. Ids and data keys are frozen (builders save them in their worlds).
import { PROP } from '../ids.js';

export const PROPS = [
  {
    id: PROP.rack, title: 'Arms rack', category: 'Arena', tags: ['arena', 'arms', 'rack', 'fight'], size: [3.2, 2.3, 0.8], colliders: [{ c: [0, 1.1, 0], h: [1.6, 1.1, 0.35] }], use: 'Choose your arms', data: {}, schema: {},
  },
  {
    id: PROP.dummy, title: 'Practice dummy', category: 'Arena', tags: ['arena', 'dummy', 'practice', 'fight'], size: [1, 2, 1], colliders: [{ c: [0, 0.2, 0], h: [0.4, 0.2, 0.4] }],
    data: { hits: 'stands' }, schema: { hits: ['stands', 'strikes'] },
    fields: [{ key: 'hits', label: 'What it does', type: 'choice', options: [{ value: 'stands', label: 'Stands still' }, { value: 'strikes', label: 'Strikes back, slowly' }] }],
  },
];
export const HELP = [
  {
    id: 'arena:arms', title: 'Arms and shields', group: 'Playing',
    body: 'You carry one arm to strike with, one to throw with, and a shield. They hang in the rack in the shed and in the court. They cost nothing, everybody has the same ones, and what you choose stays yours.\n\n'
      + '- [[arena.strike]] is the light blow. Hold it until it clicks and glows, let go, and it is the heavy one.\n'
      + '- [[arena.swap]] changes between striking and throwing.\n'
      + '- [[arena.guard]] holds up the shield. It helps only against what comes from the front, and you walk slower.\n'
      + '- Without a mouse, [[arena.bare.strike]] strikes and [[arena.bare.guard]] holds up the shield.\n'
      + '- Raise the shield in the last moment before a blow and you turn it back: you take nothing, and whoever struck is thrown and cannot strike for a moment. A coin or a token flies back to its owner. The shield has to be down for half a second before; holding it up early only softens the blow.\n\n'
      + 'The cabinet lever counts more with every third quick blow. The heavy blow of the sign goes all the way round you. The plunger goes through everybody in line. Bulbs fly in an arc and burst, also behind a shield.\n\n'
      + 'In the court east of the terrace you can practise alone. The dummies show what your last blow did and how much you do per second, and they get up again. Those in an orange square strike back: a light runs over the floor first. Nobody\'s light goes out there.\n\n'
      + 'Builders find the rack and the dummies on the shelf, under Arena. Dummies work in every world.',
  },
];
