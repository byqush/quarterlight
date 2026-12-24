// Is there a way out of the room in which somebody stands? The page asks before it builds, the server after others have built.
const AROUND = 3, WIDE = 2 * AROUND + 1;           // a way out is a way that leads farther than this, in blocks

/**
 * from: the cell of the feet. open(x, y, z) -> can one pass through this cell?
 * Null when a way leads out, else the closed room: { has(x, y, z), beside(x, y, z), top }, beside: is this cell a part of its walls? top: its highest layer.
 */
export function hollowAt([x0, y0, z0], open) {
  const seen = new Uint8Array(WIDE ** 3), next = [0, 0, 0], at = (a, b, c) => a + AROUND + WIDE * (c + AROUND + WIDE * (b + AROUND));
  const inside = (a, b, c) => Math.abs(a) <= AROUND && Math.abs(b) <= AROUND && Math.abs(c) <= AROUND && seen[at(a, b, c)] === 1;
  let top = 0;
  seen[at(0, 0, 0)] = 1;
  for (let i = 0; i < next.length; i += 3) for (let k = 0; k < 6; k++) {
    const step = k & 1 ? 1 : -1, a = next[i] + (k < 2 ? step : 0), b = next[i + 1] + (k >> 1 === 1 ? step : 0), c = next[i + 2] + (k > 3 ? step : 0);
    if (inside(a, b, c) || y0 + b < 0 || !open(x0 + a, y0 + b, z0 + c)) continue;
    if (Math.abs(a) > AROUND || Math.abs(b) > AROUND || Math.abs(c) > AROUND) return null;
    seen[at(a, b, c)] = 1;
    if (b > top) top = b;
    next.push(a, b, c);
  }
  const has = (x, y, z) => inside(x - x0, y - y0, z - z0);
  return { has, top: y0 + top, beside: (x, y, z) => !has(x, y, z) && (has(x - 1, y, z) || has(x + 1, y, z) || has(x, y - 1, z) || has(x, y + 1, z) || has(x, y, z - 1) || has(x, y, z + 1)) };
}
/** How far from the feet a block can matter to hollowAt. */
export const HOLLOW_REACH = AROUND + 1;
