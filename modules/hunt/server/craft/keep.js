// What people built in the frames, small enough for a note in the store: who, and five bytes for every block. Owner: W13.4.
import { GAPS } from './plan.js';

export const MOST_BLOCKS = 300;            // in all three frames together. The coin needs far fewer, and the note stays under 3 kB

const sizeOf = ({ min, max }) => max.map((v, i) => v - min[i] + 1);
/** The number of a place within the three frames, and back. */
const START = []; { let n = 0; for (const g of GAPS) { START.push(n); const [a, b, c] = sizeOf(g); n += a * b * c; } }
function indexOf(x, y, z) {
  const i = GAPS.findIndex(({ min, max }) => x >= min[0] && x <= max[0] && y >= min[1] && y <= max[1] && z >= min[2] && z <= max[2]);
  if (i < 0) return -1;
  const { min } = GAPS[i], [a, b] = sizeOf(GAPS[i]);
  return START[i] + (x - min[0]) + a * ((y - min[1]) + b * (z - min[2]));
}
function placeOf(n) {
  for (let i = GAPS.length - 1; i >= 0; i--) {
    if (n < START[i]) continue;
    const { min } = GAPS[i], [a, b, c] = sizeOf(GAPS[i]), k = n - START[i];
    return k < a * b * c ? [min[0] + k % a, min[1] + Math.floor(k / a) % b, min[2] + Math.floor(k / (a * b))] : null;
  }
  return null;
}

/** blocks: Map 'x,y,z' -> { cell, by }. by: a user id or null. */
export function pack(blocks) {
  const who = [], bytes = [];
  for (const [key, { cell, by }] of blocks) {
    const n = indexOf(...key.split(',').map(Number));
    if (n < 0 || bytes.length >= MOST_BLOCKS * 5) continue;
    let w = by ? who.indexOf(by) : 254;
    if (w < 0) w = who.length < 254 ? who.push(by) - 1 : 254;
    bytes.push(n & 255, n >> 8, cell & 255, cell >> 8, w);
  }
  return { who, cells: Buffer.from(bytes).toString('base64') };
}

/** The reverse. Whatever does not make sense any more is left out. known(cell) -> is this block on the server? */
export function unpack(note, known = () => true) {
  const blocks = new Map(), bytes = typeof note?.cells === 'string' ? Buffer.from(note.cells, 'base64') : [];
  for (let i = 0; i + 4 < bytes.length; i += 5) {
    const place = placeOf(bytes[i] | bytes[i + 1] << 8), cell = bytes[i + 2] | bytes[i + 3] << 8;
    if (place && cell && known(cell)) blocks.set(place.join(), { cell, by: note.who?.[bytes[i + 4]] ?? null });
  }
  return blocks;
}
