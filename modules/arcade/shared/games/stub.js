// A tiny game that stands in for one that is not written yet: catch the bulbs. It goes when all eight are there. Owner: L16.
import { HZ, KEY, axisX, begin, between, curve, tell } from '../sim.js';

export const stub = def => ({
  longest: 300, ida: 900, controls: { move: 'x' }, players: 1, ...def,
  start(seed) { const s = begin(seed, { x: 160, bulb: { x: 160, y: 0 }, lost: 0, n: 0 }); s.bulb.x = between(s, 20, 300); return s; },
  step(s, keys) {
    s.t++;
    s.x = Math.max(14, Math.min(306, s.x + axisX(keys) * 3));
    s.bulb.y += curve(s.n, 1.5, 5, 20);
    if (s.bulb.y < 214) return;
    if (Math.abs(s.bulb.x - s.x) < 20) { s.n++; s.score += 100; tell(s, 'good', s.bulb.x, 214); } else { s.lost++; tell(s, 'miss', s.bulb.x, 214); if (s.lost >= 3) { s.over = true; tell(s, 'end'); } }
    s.bulb.y = 0; s.bulb.x = between(s, 20, 300);
  },
  demo(s) { return Math.abs(s.bulb.x - s.x) < 5 || s.t % (7 * HZ) < 40 ? 0 : s.bulb.x > s.x ? KEY.RIGHT : KEY.LEFT; },
});
