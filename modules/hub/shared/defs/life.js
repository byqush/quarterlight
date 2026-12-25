// The tram and what stands in shops and houses. Owner: W12.4. The shapes of the data are agreed with the other parts: add keys, never change or remove one.

export const BLOCKS = [];                 // numbers 830 to 837

export const PROPS = [
  {
    // A front door of 1.1 by 2.2 m with frame, handle, step and a lit fanlight, for the middle of a dark reveal two blocks wide. open: two leaves that stand open and leave a way of two blocks.
    // card: a card in the pane that says SHUT, for shops nobody can enter tonight.
    id: 'hub:door', title: 'Front door', category: 'Overglass', tags: ['door', 'house'], size: [1.6, 2.95, 0.5], still: true, mount: 'wall', colliders: 'none', hidden: true,
    data: { color: '#a5322f', open: false, card: false }, schema: { color: 'color', open: 'bool', card: 'bool' },
  },
  {
    // What lies in a shop window or stands in a room; client/life/goods.js and fittings.js know the kinds. In the city all of them are drawn together (client/life/street.js).
    id: 'hub:goods', title: 'Goods', category: 'Overglass', tags: ['shop'], size: [1.2, 1.4, 0.8], still: true, colliders: 'none', hidden: true,
    data: { kind: 'loaves' }, schema: { kind: 'string:1..24' },
  },
];

export const HELP = [
  {
    id: 'hub:tram', title: 'The ring line', group: 'Overglass',
    body: 'Ride round the Glass on one of three trams. It costs nothing, day and night. They stop at **Market**, **Breakers Road**, **Canal** and **Chutes Road**; the lamps at the stop count the seconds to the next one.\n\n'
      + 'Walk in through an open side, also while it is moving. At a stop the side towards the Glass is open, everywhere else a chain keeps you aboard; where the car runs on the street you may hop off over it. On a bench, [[interact.use]] sits you down; any step gets you up again. In the west the cable lifts the car over the roofs. A round takes a minute and three quarters, and a friend who stands beside you rides beside you.',
  },
];
