// Doors and names on houses. Owner: W12.2. The shapes of the data are agreed with the other parts: add keys, never change or remove one.

export const BLOCKS = [];

export const PROPS = [
  {
    // A name on a house. look: 'board' a lit box with bulbs, 'enamel' a painted plate with a lamp over it, 'neon' tubes on a dark plate. The front looks towards +Z, the back is the wall.
    id: 'hub:sign', title: 'House sign', category: 'Overglass', tags: ['sign', 'text'], size: [4.4, 1.5, 0.5], mount: 'wall', colliders: 'none', hidden: true,
    data: { text: 'OPEN LATE', look: 'board', color: '#241a38', back: '#ffd27a', frame: '#ff4f7b' },
    schema: { text: 'string:0..24', look: ['board', 'enamel', 'neon'], color: 'color', back: 'color', frame: 'color' },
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
    body: 'One door on the Glass shows everybody something else: you read the name of your own world on it, a friend beside you reads theirs. Walk through and you are home.\n\n'
      + '- With several worlds it leads to the newest one whose marquee is lit, and to the newest one while none is.\n'
      + '- Without a world it says that yours goes here. Walk through it to make one.',
  },
];
