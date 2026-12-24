// Binary frames. Everything else travels as JSON text: { t: type, d: payload, r?: request id } and { r, d } | { r, e } as reply.
// All numbers are little-endian. The first byte is the operation.
import { CHUNK_CELLS, MODES } from './constants.js';

export const OP = {
  CHUNK: 1,    // server -> client: one chunk of the world
  EDITS: 2,    // both ways: block edits
  PSTATE: 3,   // client -> server: my own body
  SNAP: 4,     // server -> client: bodies of players and entities
  ESTATE: 5,   // client -> server: an entity this client drives
  MODULE: 32,  // 32..255 are free for modules, one number each, listed in docs/CONTRACT.md
};

const TAU = Math.PI * 2;
const packAngle = a => { let r = a % TAU; if (r > Math.PI) r -= TAU; if (r < -Math.PI) r += TAU; return Math.round(r / Math.PI * 32767); };
const unpackAngle = v => v / 32767 * Math.PI;
const i16 = v => Math.max(-32768, Math.min(32767, Math.round(v)));

/** Accepts ArrayBuffer, Uint8Array or Node Buffer and returns a DataView over exactly those bytes. */
export const view = b => b instanceof ArrayBuffer ? new DataView(b) : new DataView(b.buffer, b.byteOffset, b.byteLength);
export const opOf = b => view(b).getUint8(0);

// ── chunks ────────────────────────────────────────────────────────────────
// Cell order inside a chunk: index = x | z << 5 | y << 10.

/** Run-length pairs [cell, run, cell, run, ...] of a full chunk array. */
export function rleEncode(cells) {
  const out = [];
  let v = cells[0], n = 1;
  for (let i = 1; i < cells.length; i++) { if (cells[i] === v) n++; else { out.push(v, n); v = cells[i]; n = 1; } }
  out.push(v, n);
  return Uint16Array.from(out);
}
export function rleDecode(pairs, out = new Uint16Array(CHUNK_CELLS)) {
  let p = 0;
  for (let i = 0; i + 1 < pairs.length; i += 2) { const n = pairs[i + 1]; out.fill(pairs[i], p, p + n); p += n; }
  if (p !== CHUNK_CELLS) throw new Error(`chunk has ${p} cells instead of ${CHUNK_CELLS}`);
  return out;
}

/** A 32-bit sum of the cells of a chunk, never 0: that stands for a chunk of air. After a broken line both sides compare what they hold with it. About 20 microseconds. */
export function sumOf(cells) {
  const words = cells.byteOffset % 4 ? new Uint32Array(cells.slice().buffer) : new Uint32Array(cells.buffer, cells.byteOffset, cells.length >> 1);
  let h = 0x9747b28c;
  for (let i = 0; i < words.length; i++) {
    let k = Math.imul(words[i], 0xcc9e2d51);
    k = Math.imul((k << 15) | (k >>> 17), 0x1b873593);
    h ^= k;
    h = Math.imul((h << 13) | (h >>> 19), 5) + 0xe6546b64 | 0;
  }
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0 || 1;
}

/** [op u8, flags u8, cx u16, cy u16, cz u16, version u32, pairs u16...] */
export function encodeChunk(cx, cy, cz, version, pairs) {
  const buf = new ArrayBuffer(12 + pairs.length * 2), d = new DataView(buf);
  d.setUint8(0, OP.CHUNK); d.setUint16(2, cx, true); d.setUint16(4, cy, true); d.setUint16(6, cz, true); d.setUint32(8, version >>> 0, true);
  new Uint16Array(buf, 12).set(pairs);
  return buf;
}
export function decodeChunk(b) {
  const d = view(b), n = (d.byteLength - 12) >> 1, pairs = new Uint16Array(n);
  for (let i = 0; i < n; i++) pairs[i] = d.getUint16(12 + i * 2, true);
  return { cx: d.getUint16(2, true), cy: d.getUint16(4, true), cz: d.getUint16(6, true), version: d.getUint32(8, true), pairs };
}

// ── edits ─────────────────────────────────────────────────────────────────
// cells is a flat array [x, y, z, cell, x, y, z, cell, ...]. by = netId of the author (0 = the world itself).

/**
 * [op u8, flags u8, by u16, opId u32, count u32, (x u16, y u16, z u16, cell u16)...]
 * A browser may put two more bytes per cell behind it, what stood there before: flags 1 says sent after a break, 2 sent for the first time, then with
 * the low 16 bits of the server time in by. The server still takes and sends the short form.
 */
export function encodeEdits(opId, by, cells) {
  const n = cells.length >> 2, buf = new ArrayBuffer(12 + n * 8), d = new DataView(buf);
  d.setUint8(0, OP.EDITS); d.setUint16(2, by, true); d.setUint32(4, opId >>> 0, true); d.setUint32(8, n, true);
  for (let i = 0; i < n * 4; i++) d.setUint16(12 + i * 2, cells[i], true);
  return buf;
}
export function decodeEdits(b) {
  const d = view(b), n = Math.min(d.getUint32(8, true), (d.byteLength - 12) >> 3), cells = new Uint16Array(n * 4);
  for (let i = 0; i < n * 4; i++) cells[i] = d.getUint16(12 + i * 2, true);
  return { by: d.getUint16(2, true), opId: d.getUint32(4, true), cells };
}

// ── bodies ────────────────────────────────────────────────────────────────
// Body: { x, y, z (feet), yaw, pitch, vx, vy, vz, mode: name from MODES, flags: FLAGS bits }
const BODY_BYTES = 26;
function putBody(d, o, id, s) {
  d.setUint16(o, id, true);
  d.setFloat32(o + 2, s.x, true); d.setFloat32(o + 6, s.y, true); d.setFloat32(o + 10, s.z, true);
  d.setInt16(o + 14, packAngle(s.yaw ?? 0), true); d.setInt16(o + 16, packAngle(s.pitch ?? 0), true);
  d.setInt16(o + 18, i16((s.vx ?? 0) * 100), true); d.setInt16(o + 20, i16((s.vy ?? 0) * 100), true); d.setInt16(o + 22, i16((s.vz ?? 0) * 100), true);
  d.setUint8(o + 24, Math.max(0, MODES.indexOf(s.mode ?? 'walk'))); d.setUint8(o + 25, s.flags ?? 0);
}
function getBody(d, o) {
  return {
    netId: d.getUint16(o, true),
    x: d.getFloat32(o + 2, true), y: d.getFloat32(o + 6, true), z: d.getFloat32(o + 10, true),
    yaw: unpackAngle(d.getInt16(o + 14, true)), pitch: unpackAngle(d.getInt16(o + 16, true)),
    vx: d.getInt16(o + 18, true) / 100, vy: d.getInt16(o + 20, true) / 100, vz: d.getInt16(o + 22, true) / 100,
    mode: MODES[d.getUint8(o + 24)] ?? 'walk', flags: d.getUint8(o + 25),
  };
}

/** Client report of its own body. seq grows by one per report; warp = last teleport number the client has obeyed. */
export function encodePState(seq, warp, body) {
  const buf = new ArrayBuffer(8 + BODY_BYTES), d = new DataView(buf);
  d.setUint8(0, OP.PSTATE); d.setUint16(2, warp & 0xffff, true); d.setUint32(4, seq >>> 0, true);
  putBody(d, 8, 0, body);
  return buf;
}
export function decodePState(b) {
  const d = view(b);
  if (d.byteLength < 8 + BODY_BYTES) throw new Error('short PSTATE');
  return { warp: d.getUint16(2, true), seq: d.getUint32(4, true), ...getBody(d, 8) };
}

// Entity transform: { netId, x, y, z, qx, qy, qz, qw, vx, vy, vz }
const ENT_BYTES = 28;
function putEnt(d, o, e) {
  d.setUint16(o, e.netId, true);
  d.setFloat32(o + 2, e.x, true); d.setFloat32(o + 6, e.y, true); d.setFloat32(o + 10, e.z, true);
  d.setInt16(o + 14, i16((e.qx ?? 0) * 32767), true); d.setInt16(o + 16, i16((e.qy ?? 0) * 32767), true);
  d.setInt16(o + 18, i16((e.qz ?? 0) * 32767), true); d.setInt16(o + 20, i16((e.qw ?? 1) * 32767), true);
  d.setInt16(o + 22, i16((e.vx ?? 0) * 100), true); d.setInt16(o + 24, i16((e.vy ?? 0) * 100), true); d.setInt16(o + 26, i16((e.vz ?? 0) * 100), true);
}
function getEnt(d, o) {
  return {
    netId: d.getUint16(o, true),
    x: d.getFloat32(o + 2, true), y: d.getFloat32(o + 6, true), z: d.getFloat32(o + 10, true),
    qx: d.getInt16(o + 14, true) / 32767, qy: d.getInt16(o + 16, true) / 32767, qz: d.getInt16(o + 18, true) / 32767, qw: d.getInt16(o + 20, true) / 32767,
    vx: d.getInt16(o + 22, true) / 100, vy: d.getInt16(o + 24, true) / 100, vz: d.getInt16(o + 26, true) / 100,
  };
}

/** [op u8, flags u8, players u16, entities u16, pad u16, serverTime f64, players..., entities...]. players: [{ netId, ...body }] */
export function encodeSnap(serverTime, players, ents) {
  const buf = new ArrayBuffer(16 + players.length * BODY_BYTES + ents.length * ENT_BYTES), d = new DataView(buf);
  d.setUint8(0, OP.SNAP); d.setUint16(2, players.length, true); d.setUint16(4, ents.length, true); d.setFloat64(8, serverTime, true);
  let o = 16;
  for (const p of players) { putBody(d, o, p.netId, p); o += BODY_BYTES; }
  for (const e of ents) { putEnt(d, o, e); o += ENT_BYTES; }
  return buf;
}
export function decodeSnap(b) {
  const d = view(b), np = d.getUint16(2, true), ne = d.getUint16(4, true), players = [], ents = [];
  let o = 16;
  for (let i = 0; i < np; i++, o += BODY_BYTES) players.push(getBody(d, o));
  for (let i = 0; i < ne; i++, o += ENT_BYTES) ents.push(getEnt(d, o));
  return { serverTime: d.getFloat64(8, true), players, ents };
}

/** A client that owns an entity (a vehicle it drives) reports its transform. */
export function encodeEState(e) {
  const buf = new ArrayBuffer(4 + ENT_BYTES), d = new DataView(buf);
  d.setUint8(0, OP.ESTATE); putEnt(d, 4, e);
  return buf;
}
export const decodeEState = b => { const d = view(b); if (d.byteLength < 4 + ENT_BYTES) throw new Error('short ESTATE'); return getEnt(d, 4); };
