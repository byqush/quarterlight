// A clip: a piece of a world that can be carried around. The clipboard, blueprints and Raisings all use it.
//   { size: [w, h, d], cells: Uint16Array, props: [{ type, x, y, z, yaw, scale, data }] }
// Cell order: x + w * (z + d * y). Positions of props are metres from the lowest corner. Turning and mirroring give a new clip.
import { rleEncode } from '../../../shared/protocol.js';
import { mirrorCell, turnCell } from './orient.js';
import { LIMIT } from './ids.js';

export const emptyClip = size => ({ size: [...size], cells: new Uint16Array(size[0] * size[1] * size[2]), props: [] });
const at = ([w, , d], x, y, z) => x + w * (z + d * y);

/** Reads a box out of a VoxelWorld. props: the live props of the world; those whose foot stands in the box come along. */
export function cutClip(world, box, props = []) {
  const [x0, y0, z0] = box.min, size = [box.max[0] - x0 + 1, box.max[1] - y0 + 1, box.max[2] - z0 + 1], clip = emptyClip(size);
  let i = 0;
  for (let y = 0; y < size[1]; y++) for (let z = 0; z < size[2]; z++) for (let x = 0; x < size[0]; x++) clip.cells[i++] = world.get(x0 + x, y0 + y, z0 + z);
  for (const p of propsIn(props, box)) clip.props.push({ type: p.type, x: p.x - x0, y: p.y - y0, z: p.z - z0, yaw: p.yaw, scale: p.scale, data: structuredClone(p.data ?? {}) });
  return clip;
}

/** The props whose foot stands inside a box. A little below the floor still counts, because feet rest exactly on it. */
export const propsIn = (props, { min, max }) => props.filter(p => p.x >= min[0] && p.x < max[0] + 1 && p.z >= min[2] && p.z < max[2] + 1 && p.y >= min[1] - 0.01 && p.y < max[1] + 0.99);

/** Flat edit list of a clip with its lowest corner at a place. air: empty cells clear what is there instead of leaving it alone. */
export function clipCells(clip, [x0, y0, z0], { air = false } = {}) {
  const [w, h, d] = clip.size, out = [];
  let i = 0;
  for (let y = 0; y < h; y++) for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) { const c = clip.cells[i++]; if (c || air) out.push(x0 + x, y0 + y, z0 + z, c); }
  return out;
}
/** The props of a clip as they stand in the world. */
export const clipProps = (clip, [x0, y0, z0]) => clip.props.map(p => ({ ...p, x: p.x + x0, y: p.y + y0, z: p.z + z0, data: structuredClone(p.data) }));

export const countCells = clip => { let n = 0; for (const c of clip.cells) if (c) n++; return n; };

function remade(clip, size, place, cellOf, propOf) {
  const [w, h, d] = clip.size, out = emptyClip(size);
  let i = 0;
  for (let y = 0; y < h; y++) for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) { const c = clip.cells[i++]; if (c) out.cells[place(x, y, z)] = cellOf(c); }
  out.props = clip.props.map(p => ({ ...p, ...propOf(p), data: structuredClone(p.data) }));
  return out;
}

/** Quarter turns in the sense of cells.js: what pointed to +Z points to +X afterwards. Four turns give the same clip again. */
export function turnClip(clip, turns = 1) {
  let out = clip;
  for (let n = turns & 3; n > 0; n--) {
    const [w, h, d] = out.size, size = [d, h, w];
    out = remade(out, size, (x, y, z) => at(size, z, y, w - 1 - x), c => turnCell(c, 1), p => ({ x: p.z, z: w - p.x, yaw: wrap(p.yaw + Math.PI / 2) }));
  }
  return out;
}

/** axis 'x', 'z' or 'y'. Things keep standing upright: in a 'y' mirror they are left out, because a bench on its head is no bench. */
export function mirrorClip(clip, axis) {
  const { size } = clip, [w, h, d] = size;
  const out = remade(clip, size, (x, y, z) => at(size, axis === 'x' ? w - 1 - x : x, axis === 'y' ? h - 1 - y : y, axis === 'z' ? d - 1 - z : z), c => mirrorCell(c, axis),
    p => (axis === 'x' ? { x: w - p.x, yaw: wrap(-p.yaw) } : { z: d - p.z, yaw: wrap(Math.PI - p.yaw) }));
  if (axis === 'y') out.props = [];
  return out;
}
/** An angle between minus and plus half a turn. */
export const wrap = a => { let r = a % (Math.PI * 2); if (r > Math.PI) r -= Math.PI * 2; else if (r <= -Math.PI) r += Math.PI * 2; return Math.abs(r) < 1e-9 ? 0 : r; };

// ── as text, for messages and the database ────────────────────────────────

function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}

/** { v: 1, size, cells: base64 of [cell, run] pairs, props } */
export function packClip(clip) {
  const runs = [];
  for (let i = 0; i < clip.cells.length; i += 32768) runs.push(...rleEncode(clip.cells.subarray(i, i + 32768)));      // runs are 16 bits long
  const bytes = new Uint8Array(runs.length * 2);
  runs.forEach((v, i) => { bytes[i * 2] = v & 255; bytes[i * 2 + 1] = v >> 8; });
  return { v: 1, size: [...clip.size], cells: toBase64(bytes), props: clip.props };
}

/** The opposite of packClip. Throws an Error with a readable sentence when the data is not a clip: it may come from a stranger. */
export function unpackClip(data) {
  const bad = why => { throw Object.assign(new Error(`This blueprint cannot be read: ${why}.`), { expose: true }); };
  const { v, size, cells, props = [] } = data ?? {};
  if (v !== 1 || typeof cells !== 'string') bad('it is in an unknown form');
  if (!Array.isArray(size) || size.length !== 3 || !size.every(n => Number.isInteger(n) && n >= 1 && n <= LIMIT.side) || size[0] * size[1] * size[2] > LIMIT.volume) bad('it is too large');
  if (cells.length > LIMIT.clipText) bad('it has too many details');
  if (!Array.isArray(props) || props.length > LIMIT.clipProps) bad('too many things stand in it');
  let raw;
  try { raw = atob(cells); } catch { bad('it is damaged'); }
  if (raw.length % 4) bad('it is damaged');
  const clip = emptyClip(size);
  let p = 0;
  for (let i = 0; i < raw.length; i += 4) {
    const cell = raw.charCodeAt(i) | raw.charCodeAt(i + 1) << 8, run = raw.charCodeAt(i + 2) | raw.charCodeAt(i + 3) << 8;
    if (p + run > clip.cells.length) bad('it is damaged');
    clip.cells.fill(cell, p, p += run);
  }
  if (p !== clip.cells.length) bad('it is damaged');
  const near = (n, max) => typeof n === 'number' && Number.isFinite(n) && n >= -1 && n <= max + 1;
  for (const q of props) {
    if (!q || typeof q.type !== 'string' || !near(q.x, size[0]) || !near(q.y, size[1]) || !near(q.z, size[2])) bad('something in it stands nowhere');
    clip.props.push({
      type: q.type, x: q.x, y: q.y, z: q.z, yaw: Number.isFinite(q.yaw) ? wrap(q.yaw) : 0, scale: Number.isFinite(q.scale) ? Math.min(10, Math.max(0.1, q.scale)) : 1,
      data: q.data && typeof q.data === 'object' && !Array.isArray(q.data) ? q.data : {},
    });
  }
  return clip;
}
