// Props of this squad. Owner: W02.4. Their models are registered in client/spectacle/, their behaviour in server/spectacle.js.
import { COUNT, SHAPES } from './shows.js';

export const BATTERY = 'atmos:battery';

export const PROPS = [
  {
    id: BATTERY, title: 'Rocket battery', category: 'Street', tags: ['fireworks', 'rockets', 'party', 'light', 'show', 'celebration'],
    size: [1.1, 0.86, 0.8], still: true,
    colliders: [{ c: [0, 0.36, 0], h: [0.5, 0.36, 0.36] }],
    use: 'Light the fuse', range: 3.2,
    data: { color: '#ffd27a', shape: 'mix', count: 7 },
    schema: { color: 'color', shape: SHAPES, count: `int:${COUNT[0]}..${COUNT[1]}` },
    fields: [
      { key: 'color', label: 'Colour of the stars', type: 'color' },
      {
        key: 'shape', label: 'They open into', type: 'choice',
        options: [{ value: 'mix', label: 'A bit of everything' }, { value: 'shell', label: 'Flowers' }, { value: 'willow', label: 'Willows' }, { value: 'ring', label: 'Rings' }, { value: 'coin', label: 'Coins' }],
      },
      { key: 'count', label: 'Rockets', type: 'number', min: COUNT[0], max: COUNT[1] },
    ],
  },
];

/** The battery as a gadget, so that a wire can light it. Only the logic squad reads this; without it the battery is lit by hand. */
export const GADGET = {
  id: BATTERY, title: 'Rocket battery', group: 'Answers', icon: 'rocket', blurb: 'Fireworks over your world. Needs the open sky, and a pause between two shows.',
  ins: [{ id: 'light', label: 'Light', kind: 'pulse' }], outs: [],
};
