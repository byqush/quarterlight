// Where the things that move across the Mile are, and what a cart gets from them. The browser asks for its own cart (client/mile/obstacles.js), the server for the drivers of the
// house (server/control/drivers.js): the same clock, the same coin, the same knock. Owner: W14.2.

export const COIN = { r: 1.7, thick: 0.34, reach: 3.9 };
export const BOB = { rope: 7.6, high: 9, swing: 0.7, r: 1.05 };
export const PUNCH = { high: 3.7, wide: 5.2, long: 1.9, warn: 0.17, down: 0.5, up: 0.7 };                 // parts of a round: the lamp goes on, it lies on the road, it rises again
const CART = { half: 0.75, high: 1.2, front: 1.1 };
export const AGAIN = 1400;                          // ms in which the same person is not hit twice

const part = (o, now, more = 0) => { const p = ((now + o.shift) % o.every) / o.every + more; return p >= 1 ? p - 1 : p; };
const smooth = t => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };

/** Where an obstacle is at a time of the server. coin: { u }. bob: { a (radians), u, h (metres of its middle above the road) }. punch: { left, right (metres above the road), warnLeft, warnRight }. */
export function at(o, now, out = {}) {
  if (o.kind === 'coin') { out.u = Math.sin(part(o, now) * Math.PI * 2) * COIN.reach; return out; }
  if (o.kind === 'bob') { out.a = Math.sin(part(o, now) * Math.PI * 2) * BOB.swing; out.u = Math.sin(out.a) * BOB.rope; out.h = BOB.high - Math.cos(out.a) * BOB.rope; return out; }
  const l = part(o, now), r = part(o, now, 0.5);
  out.left = head(l); out.right = head(r);
  out.warnLeft = l > PUNCH.warn && l < PUNCH.up; out.warnRight = r > PUNCH.warn && r < PUNCH.up;
  return out;
}
/** Height of a punch: it waits, trembles, falls in 90 ms, lies there and climbs. */
function head(p) {
  if (p < PUNCH.down - 0.03) return PUNCH.high + (p > PUNCH.warn ? 0.25 * smooth((p - PUNCH.warn) / 0.2) : 0);
  if (p < PUNCH.down) return (PUNCH.high + 0.25) * (1 - ((p - PUNCH.down + 0.03) / 0.03) ** 2);
  return p < PUNCH.up ? 0 : PUNCH.high * smooth((p - PUNCH.up) / (0.95 - PUNCH.up));
}

/** What a cart at u metres across, h above the road and ds metres past the obstacle gets from it, or null: { side: -1 | 1 (to the right), push, up, spin }. */
export function touch(o, state, ds, u, h) {
  if (o.kind === 'coin') {
    if (Math.abs(ds) > CART.front + COIN.thick / 2 || h > COIN.r * 2 || Math.abs(u - state.u) > COIN.r * 0.9 + CART.half) return null;
    return { side: Math.sign(u - state.u) || 1, push: 9, up: 2, spin: 0.45 };
  }
  if (o.kind === 'bob') {
    if (Math.abs(ds) > CART.front + BOB.r * 0.8 || state.h - BOB.r * 1.2 > h + CART.high || Math.abs(u - state.u) > BOB.r * 0.9 + CART.half) return null;
    return { side: Math.sign(u - state.u) || 1, push: 10, up: 3, spin: 0.45 };
  }
  const high = u < 0 ? state.left : state.right;
  if (Math.abs(ds) > CART.front + PUNCH.long / 2 || high > h + CART.high || Math.abs(u) > PUNCH.wide + CART.half) return null;
  return { side: u < 0 ? 1 : -1, push: 7, up: 1, spin: 0.7 };
}
