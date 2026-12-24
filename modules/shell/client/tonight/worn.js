// The full card, to be worn: stiff paper on a string, nine holes, and a light behind every one of them. client/kernel/avatars-pieces.js explains the pen.
import { FULL } from '../../shared/tonight.js';

const LOW = 1.085;                     // metres: where the middle of the card hangs
const WIDE = 0.2, HIGH = 0.15, THICK = 0.012;
const lit = { rough: 0.4, glow: 1 };

export const PIECE = {
  slot: 'neck',
  build(m, { c }, { B, chest, darker }) {
    const z = chest(0, LOW, 0.018)[2], top = LOW + HIGH / 2 - 0.012;
    m.bone(B.chest).paint(c[2], { rough: 0.75 }).both(() => m.tube([[0, 1.322, 0.104], [0.084, 1.33, 0.05], [0.106, 1.322, -0.03], chest(0.092, 1.27, 0.012), chest(0.076, 1.21, 0.01), [0.055, top, z]], Array(6).fill([0.008, 0.006]), { seg: 4, out: [0, 1.15, 0.02], cap: 'none' }));
    m.place([0, LOW, z - 0.004], [0.04, 0, -0.05], 1, () => {
      const front = -THICK / 2, strip = (y0, y1, x, off) => m.sheet([[[-x, y0, front - off], [x, y0, front - off]], [[-x, y1, front - off], [x, y1, front - off]]]);
      m.paint(c[0], { rough: 0.85 }).block([0, -HIGH / 2, 0], [WIDE, HIGH, THICK], 0.003);
      m.paint(c[2], { rough: 0.8 }); strip(0.053, 0.068, 0.088, 0.001);
      for (let i = 0; i < 9; i++) {
        const x = (i % 3 - 1) * 0.058, y = 0.029 - Math.floor(i / 3) * 0.041;
        m.paint(darker(c[0], 0.45), { rough: 0.8 }).disc([x, y, front - 0.001], 0.0175, 0.003, { seg: 10 });
        m.paint(c[1], lit).disc([x, y, front - 0.003], 0.0135, 0.003, { seg: 10 });
      }
    });
  },
};

export function defineWorn(app) {
  if (typeof app.avatars?.piece === 'function') app.avatars.piece(FULL.item, PIECE);
}
