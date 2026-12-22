// Ida's coin, forty metres tall, standing on its edge in the middle of the Glass.
// Both faces show the same thing: a rim, a ring of bulbs, and an arched window of four panes. One pane is lit.
import { C, G } from './ground.js';

const R = 20;                          // half the height
const X0 = 189, X1 = 194;              // six blocks thick, the outer layer on both sides carries the relief

/** What the outer layer shows at (u to the reader's right, v up from the middle): null for the sunken field. */
function face(u, v, ids) {
  const r = Math.hypot(u, v), a = Math.atan2(v, u);
  if (r > 17.4) return ids.rim;
  if (r > 14.4) {
    const step = Math.PI / 8, k = Math.round(a / step) * step;
    const d = Math.hypot(u - Math.cos(k) * 15.8, v - Math.sin(k) * 15.8);
    return d < 1.05 ? ids.bulb : null;
  }
  // the window: two rows of panes and a round top, the bars between them are the field showing through
  const au = Math.abs(u);
  if (au < 6.5 && au > 0.9) {
    if (v > -8 && v < -0.5) return u > 0 ? ids.lit : ids.relief;
    if (v > 0.7 && v < 6) return ids.relief;
  }
  if (v > 7 && Math.hypot(u, v - 6.6) < 6.6) return ids.relief;
  if (au < 8.6 && v > -10.6 && v < -9) return ids.relief;
  return null;
}

export function coin(w) {
  const field = w.block('hub:coin-field'), rim = w.block('hub:coin-rim');
  const ids = { rim, relief: w.block('hub:coin-relief'), lit: w.block('hub:coin-light'), bulb: w.block('core:lamp-warm') };
  const cy = G - 0.5 + R;
  for (let y = G; y < G + R * 2; y++) for (let z = Math.floor(C - R); z <= C + R + 1; z++) {
    const dz = z - C, dy = y - cy, r = Math.hypot(dz, dy);
    if (r > R + 0.05) continue;
    const milled = r > R - 1.1 && Math.floor((Math.atan2(dy, dz) + Math.PI) * R / 1.5) % 2 ? field : rim;
    w.box(X0 + 1, y, z, X1 - 1, y, z, r > 17.4 ? milled : field);
    const front = face(-dz, dy, ids), back = face(dz, dy, ids);
    if (front) w.set(X1, y, z, front === rim ? milled : front);
    if (back) w.set(X0, y, z, back === rim ? milled : back);
  }
}
