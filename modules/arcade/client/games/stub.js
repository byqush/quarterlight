// The picture of the stand-in. It goes when all eight games are there. Owner: L16.
import { C, disc, box, glow, head } from '../paint.js';

export const SOUNDS = { good: { notes: [[660, 50], [990, 80]] }, miss: { notes: [[180, 160]], wave: 'triangle' }, end: { notes: [[330, 120], [220, 120], [165, 260]] } };

export function draw(g, s) {
  box(g, 0, 0, 320, 240, C.well);
  box(g, 0, 222, 320, 18, C.dusk);
  glow(g, s.bulb.x, s.bulb.y, 20, C.bulb); disc(g, s.bulb.x, s.bulb.y, 5, C.hot);
  box(g, s.x - 18, 212, 36, 8, C.teal, 3);
  head(g, { score: s.score, lamps: 3 - s.lost, of: 3 });
}
