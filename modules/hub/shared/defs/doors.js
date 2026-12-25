// Doors and names on houses. Owner: W12.2. The shapes of the data are agreed with the other parts: add keys, never change or remove one.

export const BLOCKS = [];

export const PROPS = [
  {
    // A name on a house. look: 'board' a lit box with bulbs, 'enamel' a painted plate with a lamp over it, 'neon' tubes on a dark plate. The front looks towards +Z, the back is the wall.
    // inside: it hangs within a house and is drawn only for whoever is near.
    id: 'hub:sign', title: 'House sign', category: 'Overglass', tags: ['sign', 'text'], size: [4.4, 1.5, 0.5], mount: 'wall', colliders: 'none', hidden: true,
    data: { text: 'OPEN LATE', look: 'board', color: '#241a38', back: '#ffd27a', frame: '#ff4f7b', inside: false },
    schema: { text: 'string:0..24', look: ['board', 'enamel', 'neon'], color: 'color', back: 'color', frame: 'color', inside: 'bool' },
  },
  {
    // A painted board on a bare side wall, nine metres each way, for a shop one can walk into. shop: its name; client/doors/mural.js knows the pictures.
    id: 'hub:mural', title: 'Painted wall', category: 'Overglass', tags: ['sign', 'picture'], size: [9, 9, 0.6], mount: 'wall', colliders: 'none', hidden: true,
    data: { shop: 'LAMPS' }, schema: { shop: 'string:1..24' },
  },
  {
    // Shows whoever looks at it their own world. Deliberately not a core:portal: the guide and the compass count those as doors that lead somewhere.
    id: 'hub:own-door', title: 'Your door', category: 'Overglass', tags: ['door', 'portal'], size: [3.8, 5.3, 1.4], hidden: true, use: 'Step through', range: 3.4,
    colliders: [{ c: [-1.5, 1.75, 0], h: [0.3, 1.75, 0.4] }, { c: [1.5, 1.75, 0], h: [0.3, 1.75, 0.4] }, { c: [0, 4.3, 0], h: [1.85, 0.8, 0.6] }],
    data: { accent: '#ff7a3d' }, schema: { accent: 'color' },
  },
];

export const HELP = [
  {
    id: 'hub:own-door', title: 'Your own door', group: 'Overglass',
    body: 'Walk through the door under the coin and you are in your own world. Everybody reads the name of their own world on it, so a friend beside you sees another one.\n\n'
      + '- With several worlds it leads to the newest one with a lit marquee. If none is lit, it leads to the newest one.\n'
      + '- Without a world, walk through it to make one.',
  },
];
