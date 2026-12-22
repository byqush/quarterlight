// What stands on the promenade: twelve doorways, the coin's plaque, and the marks where the people of the city live.
import { C, G } from './ground.js';

export const DOORS = 12;

const M = C + 0.5;
/** Position on the ring, and the yaw of something there that looks at the coin. */
const spot = (deg, r) => { const a = deg * Math.PI / 180; return [M + Math.cos(a) * r, G, M + Math.sin(a) * r, Math.atan2(-Math.cos(a), -Math.sin(a))]; };

// The names are the places where somebody stands, not the people: those are invented by the squad that brings them.
const FOLK = [
  ['lamplighter', 27, 36], ['flower-seller', 60, 36.5], ['map-seller', 94, 47], ['ferryman', 118, 61], ['clockmaker', 158, 61], ['night-nurse', 172, 38], ['pigeon-keeper', 205, 32],
  ['tailor', 232, 61], ['noodle-cook', 247, 61], ['old-champion', 268, 36], ['newspaper-boy', 296, 61], ['violin-maker', 318, 61], ['signwriter', 333, 36], ['mechanic', 344, 62],
];

export function plaza(w) {
  const accents = ['#ff7a3d', '#38d6c4', '#ff4f7b', '#6aa8ff'];
  for (let i = 0; i < DOORS; i++) {
    const [x, y, z, yaw] = spot(15 + i * 30, 41);
    w.prop('core:portal', x, y, z, { yaw, data: { accent: accents[i % 4] } });
    w.mark('portal', x, y, z, { yaw, w: 5, h: 6, d: 3 });
  }
  const mark = (name, deg, r, data) => { const [x, y, z, yaw] = spot(deg, r); w.mark(name, x, y, z, { yaw, ...data }); };
  for (const [name, deg, r] of FOLK) mark(`folk-${name}`, deg, r);
  mark('busker', 352, 33);
  mark('notice', 9, 42.6); mark('notice', 189, 42.6);
  for (const deg of [22, 112, 202, 292]) mark('tram-stop', deg, 44.3, { w: 8, h: 4, d: 2 });
  w.mark('coin-plaque', M + 6, G, M, { yaw: Math.PI / 2, w: 3, h: 2, d: 1 });
  w.mark('glass', M, G, M, { w: 60, h: 40, d: 60 });
}
