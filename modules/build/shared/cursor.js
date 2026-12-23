// What a builder points at, as one small binary frame. The browser sends it, the server checks it, writes the sender into it and passes it on.
//
//   0  u8   operation (OP.CURSOR)          4  u8      face the crosshair rests on, see FACES
//   1  u8   HAS bits                       5  u8      length of the tool id
//   2  u16  netId, written by the server   6  u16 x3  cell the crosshair rests on
//                                         12  u16 x6  lowest and highest corner of the box, both included
//                                         24  ascii   tool id
// Parts that are not there are zero, so the same picture is always the same bytes.
import { view } from '../../../shared/protocol.js';
import { OP } from './ids.js';

export const HAS = { AIM: 1, WORK: 2, SELECTION: 4 };
const ALL = HAS.AIM | HAS.WORK | HAS.SELECTION, BOX = HAS.WORK | HAS.SELECTION;
export const HEAD = 24, TOOL_MAX = 24, FRAME_MAX = HEAD + TOOL_MAX;
export const FACES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

const faceOf = n => { for (let i = 0; i < 6; i++) if (FACES[i][0] === n[0] && FACES[i][1] === n[1] && FACES[i][2] === n[2]) return i; return 2; };
/** Letters, digits and - _ . : make a tool id. */
const plain = c => (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || (c >= 48 && c <= 58) || c === 45 || c === 46 || c === 95;

/**
 * Writes a cursor into `out` (FRAME_MAX bytes, may be used again) and returns how many of them count.
 * cursor: { tool, cell, normal, work, selection }; cell, work and selection may be null. The box somebody works on goes before a selection.
 */
export function encodeCursor({ tool = '', cell = null, normal = null, work = null, selection = null }, out = new Uint8Array(FRAME_MAX)) {
  const d = view(out), box = work ?? selection, n = Math.min(TOOL_MAX, tool.length);
  out.fill(0, 0, HEAD);
  out[0] = OP.CURSOR;
  out[1] = (cell ? HAS.AIM : 0) | (work ? HAS.WORK : box ? HAS.SELECTION : 0);
  out[4] = cell && normal ? faceOf(normal) : 0;
  out[5] = n;
  if (cell) for (let i = 0; i < 3; i++) d.setUint16(6 + i * 2, cell[i], true);
  if (box) for (let i = 0; i < 3; i++) { d.setUint16(12 + i * 2, box.min[i], true); d.setUint16(18 + i * 2, box.max[i], true); }
  for (let i = 0; i < n; i++) out[HEAD + i] = tool.charCodeAt(i);
  return HEAD + n;
}

/** The cursor in a frame, or null when anything about it is wrong. size: of the world, in cells. */
export function decodeCursor(bytes, size) {
  const d = view(bytes), length = d.byteLength;
  if (length < HEAD || length > FRAME_MAX || d.getUint8(0) !== OP.CURSOR) return null;
  const has = d.getUint8(1), face = d.getUint8(4), n = d.getUint8(5);
  if ((has & ~ALL) !== 0 || (has & BOX) === BOX || face > 5 || length !== HEAD + n) return null;
  const read = at => [d.getUint16(at, true), d.getUint16(at + 2, true), d.getUint16(at + 4, true)], inside = p => p[0] < size[0] && p[1] < size[1] && p[2] < size[2];
  const cell = read(6), min = read(12), max = read(18);
  if (has & HAS.AIM ? !inside(cell) : cell[0] || cell[1] || cell[2] || face) return null;
  if (has & BOX ? !inside(max) || min.some((v, i) => v > max[i]) : min.some(v => v) || max.some(v => v)) return null;
  let tool = '';
  for (let i = 0; i < n; i++) { const c = d.getUint8(HEAD + i); if (!plain(c)) return null; tool += String.fromCharCode(c); }
  return { netId: d.getUint16(2, true), tool, cell: has & HAS.AIM ? cell : null, normal: has & HAS.AIM ? FACES[face] : null, box: has & BOX ? { min, max } : null, working: (has & HAS.WORK) !== 0 };
}
