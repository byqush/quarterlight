// An Answer: the world that comes out of the last cabinet. A round island of terrazzo in the last quarter of dusk, her cabinet in the middle and switched on,
// a stone with two names, and nothing else: the rest is for whoever answered. Owner: W13.5. Not served to browsers.
import { THING } from '../../shared/defs/traces.js';

const SIZE = [4, 2, 4], M = 64, FLOOR = 24;            // the middle, and the topmost block one stands on
const R = 46, SQUARE = 15;                             // radius of the island, and of the paved middle
const UNDER = 17;                                      // blocks the island is deep in its middle

export const answer = {
  id: 'hunt:answer', title: 'An Answer', version: 2, size: SIZE, hidden: true,
  blurb: 'Somebody was asked what they would build. This is where it begins.',
  env: { time: 18.3 }, rules: { build: 'owner' },
  generate(w) {
    const pave = w.block('core:terrazzo'), brass = w.block('core:brass'), lamp = w.block('core:lamp-warm'), grass = w.block('core:grass-dusk'), soil = w.block('core:dirt'), rock = w.block('core:slate');

    // The island hangs in the dusk: wide on top, and drawn together below like a drop.
    for (let d = 0; d <= UNDER; d++) {
      const t = d / UNDER, r = R * Math.sqrt(1 - t) * (1 - t * 0.25);
      for (let z = Math.floor(M - r - 2); z <= M + r + 2; z++) {
        for (let x = Math.floor(M - r - 2); x <= M + r + 2; x++) {
          const a = Math.atan2(z - M, x - M), ragged = d ? Math.sin(a * 7 + d) * 1.1 + Math.sin(a * 13 - d * 0.7) * 0.7 : 0;
          if (Math.hypot(x - M, z - M) > r + ragged) continue;
          w.set(x, FLOOR - d, z, d === 0 ? grass : d < 4 ? soil : rock);
        }
      }
    }
    // The rim, with a lamp at every twelfth of it, as on the coin.
    w.cylinder(M, FLOOR, M, R, 1, pave, { hollow: 2 });
    for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * Math.PI * 2; w.set(Math.round(M + Math.cos(a) * (R - 1)), FLOOR, Math.round(M + Math.sin(a) * (R - 1)), lamp); }

    // The middle: terrazzo in a ring of brass, and the bars of the window laid into it. Its four panes are the ground one stands on.
    w.cylinder(M, FLOOR, M, SQUARE, 1, brass);
    w.cylinder(M, FLOOR, M, SQUARE - 1, 1, pave);
    w.box(M - 9, FLOOR, M - 9, M + 9, FLOOR, M + 9, brass);
    for (const [x, z] of [[M - 8, M - 8], [M + 1, M - 8], [M - 8, M + 1], [M + 1, M + 1]]) w.box(x, FLOOR, z, x + 7, FLOOR, z + 7, pave);
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2; w.set(Math.round(M + Math.cos(a) * 13), FLOOR, Math.round(M + Math.sin(a) * 13), lamp); }

    w.prop(THING.asked, M + 0.5, FLOOR + 1, M - 1.5, { yaw: 0 });
    w.prop(THING.stone, M - 3.6, FLOOR + 1, M + 1.6, { yaw: 0.5 });
    w.spawn(M + 0.5, FLOOR + 1, M + 7.5, 0);
    w.mark('question', M + 0.5, FLOOR + 1, M + 0.8, { yaw: 0 });
  },
};
