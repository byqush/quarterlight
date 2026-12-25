// The fingerpost on the terrace: seven boards that say what there is in the city, and on which side one goes down to it. Whoever uses it is led there.
// Both sides know this list: the model paints it, the panel offers it.

export const BLOCKS = [];

/** Beside the arrival pad, measured from the mark `lookout`: to the right of the view of the coin, the answering machine stands to the left. */
export const PLACE = { x: -1.3, z: -3.7, yaw: 1.0 };

/** side: which stairs lead there, seen by somebody who looks at the coin. mark: where the sign hangs that leads the way, `up` metres above it: a place one can walk to from the stairs,
 * never behind a wall. Whoever gives the city another door of the house gives the post another board. */
export const WAYS = [
  { id: 'tuppenny', name: 'The Tuppenny', line: 'Eight arcade games. Playing is free.', side: 'left', color: '#ffd27a', mark: 'arcade-front', n: 2, up: 3 },
  { id: 'breakers', name: 'The Breakers', line: 'Go down into the Pit and break machines, together.', side: 'left', color: '#ff7a3d', mark: 'arena-door', up: 4 },
  { id: 'light', name: 'First Light', line: 'A dark city, nine streets of lamps. You wake them.', side: 'left', color: '#f5ecdd', mark: 'light-door', up: 5.6 },
  { id: 'chutes', name: 'The Chutes', line: 'Take a seat in a cart and race the Unwinding Mile.', side: 'right', color: '#38d6c4', mark: 'race-display', up: 3.2 },
  { id: 'stairs', name: 'The Proving Stairs', line: 'Four flights against the clock. Glide the Drop.', side: 'right', color: '#9ff5ea', mark: 'stairs-door', up: 5.6 },
  { id: 'float', name: 'The Float', line: 'A club where gravity lets go.', side: 'right', color: '#6aa8ff', mark: 'club-door', up: 4 },
  { id: 'shop', name: 'The Repair Shop', line: 'Ida\'s workshop. One lamp is still on.', side: 'right', color: '#ff4f7b', mark: 'repair-front', up: 3 },
];

export const PROPS = [
  {
    id: 'hub:fingerpost', title: 'Fingerpost', category: 'Overglass', tags: ['sign', 'way', 'map'], size: [1.8, 3.3, 0.4], hidden: true, still: true, use: 'Where to?', range: 3,
    colliders: [{ c: [0, 1.55, 0], h: [0.09, 1.55, 0.09] }],
  },
];

export const HELP = [
  {
    id: 'hub:fingerpost', title: 'Where to go in Overglass', group: 'Overglass',
    body: 'Use the post with the boards beside the place where you arrive, and choose where to go: a mark hangs over that door until you are there. The boards point to the stairs that lead down to each part of the city.',
  },
];
