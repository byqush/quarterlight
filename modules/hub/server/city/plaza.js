// The twelve doorways on the promenade. ring.js says which worlds stand behind them.
import { DOORS, DOOR_RING, spot } from './marks.js';

export const VERSION = 1;

const ACCENTS = ['#ff7a3d', '#38d6c4', '#ff4f7b', '#6aa8ff'];

export function plaza(w) {
  for (let i = 0; i < DOORS; i++) {
    const [x, y, z, yaw] = spot(15 + i * 30, DOOR_RING);
    w.prop('core:portal', x, y, z, { yaw, data: { accent: ACCENTS[i % 4] } });
  }
}
