// All marks of Overglass outside the big houses. Frozen: other squads build on these places at the same moment, nothing here moves any more.
// A mark carries { w, h, d, yaw }: the space that stays free, and the yaw of a prop that faces the visitor. The marks inside the halls are set in halls.js,
// those on the terrace here; test/marks.test.js knows every number.
import { C, G } from './ground.js';

const M = C + 0.5, WEST = -Math.PI / 2, TERRACE = G + 16;

/** Position on the ring, and the yaw of something there that looks at the coin. 0 degrees is the terrace in the east, 90 the south. */
export const spot = (deg, r) => { const a = deg * Math.PI / 180; return [M + Math.cos(a) * r, G, M + Math.sin(a) * r, Math.atan2(-Math.cos(a), -Math.sin(a))]; };

export const DOORS = 12;                                   // worlds around the Glass, the first at 15 degrees
export const DOOR_RING = 41;                               // metres from the middle

// The names are the places where somebody stands, not the people: those are invented by the squad that brings them.
const FOLK = [
  ['lamplighter', 27, 36], ['flower-seller', 60, 36.5], ['map-seller', 94, 47], ['ferryman', 167, 59.5], ['clockmaker', 158, 61], ['night-nurse', 172, 38], ['pigeon-keeper', 205, 32],
  ['tailor', 232, 61], ['noodle-cook', 247, 61], ['old-champion', 268, 36], ['newspaper-boy', 296, 61], ['violin-maker', 318, 61], ['signwriter', 333, 36], ['mechanic', 344, 62],
];

export function marks(w) {
  const mark = (name, deg, r, data) => { const [x, y, z, yaw] = spot(deg, r); w.mark(name, x, y, z, { yaw, ...data }); };
  for (let i = 0; i < DOORS; i++) mark('portal', 15 + i * 30, DOOR_RING, { w: 5, h: 6, d: 3 });
  mark('own-door', 0, DOOR_RING, { w: 6, h: 7, d: 4 });                       // the visitor's own world, in the middle of the view from the terrace
  for (const [name, deg, r] of FOLK) mark(`folk-${name}`, deg, r);
  mark('busker', 352, 33);
  mark('notice', 9, 42.6); mark('notice', 189, 42.6);
  for (const deg of [22, 112, 202, 292]) mark('tram-stop', deg, 44.3, { w: 8, h: 4, d: 2 });
  w.mark('coin-plaque', M + 6, G, M, { yaw: Math.PI / 2, w: 3, h: 2, d: 1 });
  w.mark('glass', M, G, M, { w: 60, h: 40, d: 60 });

  // the foot of the terrace: two niches left and right of the High Board, where everybody passes who comes down the stairs
  w.mark('stairs-door', 279.4, G, 174.5, { w: 6, h: 6, d: 4, yaw: WEST });
  w.mark('light-door', 279.4, G, 209.5, { w: 6, h: 6, d: 4, yaw: WEST });
  w.mark('board', 281, G + 3, M, { w: 24, h: 10, d: 0, yaw: WEST });

  // the terrace
  w.mark('lookout', 285, TERRACE, M, { yaw: Math.PI / 2 });
  w.mark('create-door', 306, TERRACE, M - 13, { w: 6, h: 6, d: 4, yaw: WEST });
  w.mark('mirror', 306, TERRACE, M + 13, { w: 5, h: 4, d: 3, yaw: WEST });
  w.mark('notice', 292, TERRACE, M - 12, { yaw: WEST + 0.5 });
}
