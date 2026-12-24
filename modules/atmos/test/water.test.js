// The arithmetic behind the water: distance to the shore, the boxes of the sheet, rings, and what an eye is in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { VoxelWorld } from '../../../shared/voxel.js';
import { SHAPE, makeCell } from '../../../shared/cells.js';
import { BYTES, GAP, OPEN, PIECE, SHORE, SIDE, buildPiece, footprint, modeOf, paintWater, shoreField } from '../client/water/sheet.js';
import { MOST, createRings, lifeOf, radiusOf, wades } from '../client/water/rings.js';
import { depthsOf, liquidAt } from '../client/water/below.js';

const WIDE = PIECE + 2 * SHORE, CORNERS = PIECE + 1, WET = 5 | 460 << 8;

/** Reads a finished piece back: one record per box. */
function boxes(bytes) {
  const out = [];
  for (let o = 0; o < (bytes?.length ?? 0); o += BYTES) {
    out.push({ x: bytes[o] + bytes[o + 1] * 256, z: bytes[o + 2] + bytes[o + 3] * 256, y: bytes[o + 4], w: bytes[o + 5], d: bytes[o + 6], look: bytes[o + 7], sides: bytes[o + 8], far: [...bytes.subarray(o + 12, o + 16)].map(v => v / 255 * SHORE) });
  }
  return out;
}
const covers = (b, x, z) => x >= b.x && x < b.x + b.w && z >= b.z && z < b.z + b.d;

/** The slow way to the same answer: looks at every dry cell. */
function nearest(keyOf, key, x, z) {
  let best = SHORE;
  for (let cz = z - 5; cz <= z + 5; cz++) for (let cx = x - 5; cx <= x + 5; cx++) {
    const k = keyOf(cx, cz);
    if (k === key || k === OPEN) continue;
    best = Math.min(best, Math.hypot(Math.max(cx - x, x - cx - 1, 0), Math.max(cz - z, z - cz - 1, 0)));
  }
  return best;
}

test('the distance to the shore is exact at every corner', () => {
  let seed = 3;
  const dry = new Set();
  for (let i = 0; i < 45; i++) { seed = seed * 16807 % 2147483647; dry.add(seed % 48 - 8 + (Math.floor(seed / 48) % 48 - 8) * 1000); }
  const keyOf = (x, z) => (dry.has(x + z * 1000) ? 0 : WET), keys = new Int32Array(WIDE * WIDE), out = new Float32Array(CORNERS * CORNERS);
  for (let z = 0; z < WIDE; z++) for (let x = 0; x < WIDE; x++) keys[z * WIDE + x] = keyOf(x - SHORE, z - SHORE);
  shoreField(keys, WET, out);
  for (let z = 0; z <= PIECE; z++) for (let x = 0; x <= PIECE; x++) assert.ok(Math.abs(out[z * CORNERS + x] - nearest(keyOf, WET, x, z)) < 1e-5, `corner ${x}, ${z}`);
});

test('unknown columns and the end of the world are no shore, other water and other heights are', () => {
  const at = other => { const keyOf = x => (x < 0 ? other : WET); return boxes(buildPiece(keyOf, () => 0, 0, 0)).find(b => covers(b, 0, 10)); };
  assert.equal(at(OPEN).far[0], SHORE);
  assert.equal(at(0).far[0], 0);
  assert.equal(at(4 | 460 << 8).far[0], 0);
  assert.equal(at(5 | 462 << 8).far[0], 0);
});

test('the boxes cover all water once and nothing else', () => {
  const keyOf = (x, z) => (Math.hypot(x - 50, z - 14) < 11 && !(x > 47 && x < 50 && z > 10 && z < 13) ? WET : 0), list = boxes(buildPiece(keyOf, () => 2, 32, 0));
  for (let z = 0; z < 32; z++) for (let x = 32; x < 64; x++) assert.equal(list.filter(b => covers(b, x, z)).length, keyOf(x, z) ? 1 : 0, `${x}, ${z}`);
  assert.ok(list.every(b => b.y === 5 && b.look === 2));
});

test('a straight quay is made of long boxes, the open sea of large ones', () => {
  const list = boxes(buildPiece((x, z) => (z < 3 ? 0 : WET), () => 0, 0, 0)), first = list.find(b => covers(b, 9, 3));
  assert.equal(first.w, 4);
  assert.equal(first.sides, SIDE.N | SIDE.NW | SIDE.NE);
  assert.deepEqual(first.far.map(Math.round), [0, 0, 1, 1]);
  assert.ok(list.length < 100, `${list.length} boxes`);
  assert.equal(boxes(buildPiece(() => WET, () => 0, 0, 0)).length, 16);
  assert.equal(buildPiece(() => 0, () => 0, 0, 0), null);
});

test('a canal of one metre has a shore on both sides', () => {
  const [b] = boxes(buildPiece(x => (x === 7 ? WET : 0), () => 0, 0, 0));
  assert.equal(b.sides & (SIDE.W | SIDE.E), SIDE.W | SIDE.E);
  assert.equal(b.w, 1);
});

test('a post in the water is a gap of its own, not a shore for its neighbours', () => {
  const post = makeCell(1, SHAPE.POST), bytes = buildPiece((x, z) => (x === 10 && z === 10 ? WET | GAP : WET), () => 0, 0, 0, () => post), list = boxes(bytes);
  const at = list.findIndex(b => b.x === 10 && b.z === 10 && b.w === 1 && b.d === 1), o = at * BYTES;
  assert.ok(at >= 0);
  assert.deepEqual([...bytes.subarray(o + 9, o + 12)], [0x55, 0x55, 1]);
  assert.ok(list.every(b => b.sides === 0 && b.far.every(d => d === SHORE)));
  assert.deepEqual(footprint(makeCell(1, SHAPE.SLAB)), [0, 0]);
  assert.equal(footprint(makeCell(1, SHAPE.SLAB, 0, 1)), null);
  assert.deepEqual(footprint(makeCell(1, SHAPE.PANEL)), [0, 14]);
});

test('the painted pattern has no seam', () => {
  const size = 64, p = paintWater(size), step = (x0, y0, x1, y1, c) => Math.abs(p[(y0 * size + x0) * 4 + c] - p[(y1 * size + x1) * 4 + c]);
  for (let c = 0; c < 4; c++) {
    let seam = 0, inside = 0;
    for (let i = 0; i < size; i++) { seam += step(size - 1, i, 0, i, c) + step(i, size - 1, i, 0, c); inside += step(31, i, 32, i, c) + step(i, 31, i, 32, c); }
    assert.ok(seam < inside * 1.8 + 60, `channel ${c}: ${seam} against ${inside}`);
  }
});

test('rings run outwards, fade and end by themselves', () => {
  const r = createRings();
  r.add(10, 20, 0.5, 100);
  r.step(100.3);
  const early = r.data[2];
  assert.ok(r.data[3] > 0 && r.box[0] < 10 - early && r.box[2] > 10 + early);
  r.step(101.2);
  assert.ok(r.data[2] > early && r.data[3] > 0);
  r.step(100 + lifeOf(0.5));
  assert.equal(r.count, 0);
  for (let age = 0; age < lifeOf(1); age += 0.1) assert.ok(radiusOf(age + 0.1) > radiusOf(age));
});

test('never more than 32 rings, the faintest makes room', () => {
  const r = createRings();
  for (let i = 0; i < MOST; i++) r.add(i, 0, i === 5 ? 0.05 : 0.8, 0);
  r.add(99, 0, 1, 0.1);
  assert.equal(r.count, MOST);
  assert.equal(r.data[5 * 4], 99);
  r.add(NaN, 0, 1, 0); r.add(1, 1, 0, 0);
  assert.equal(r.count, MOST);
  r.step(1.6);                                     // life of the faint one is over, the others go on in one block
  assert.ok(r.count === MOST);
  r.step(60);
  assert.equal(r.count, 0);
});

test('only a body that the surface cuts through makes rings', () => {
  assert.equal(wades(5, 5.875), true);
  assert.equal(wades(6, 5.875), false);
  assert.equal(wades(3, 5.875), false);
});

test('what an eye is in', () => {
  const info = { solid: new Uint8Array(1024), liquid: new Uint8Array(1024) };
  info.solid[1] = 1; info.liquid[2] = 1;
  const w = new VoxelWorld([1, 1, 1], info);
  w.set(4, 1, 4, 2); w.set(4, 2, 4, 2); w.set(6, 1, 4, 2); w.set(6, 2, 4, 1);
  assert.deepEqual(liquidAt(w, 4.5, 1.5, 4.5), { num: 2, surface: 2.875, lid: false });
  assert.equal(liquidAt(w, 4.5, 2.9, 4.5).num, 0);
  assert.equal(liquidAt(w, 4.5, 3.2, 4.5).num, 0);
  assert.deepEqual(liquidAt(w, 6.5, 1.95, 4.5), { num: 2, surface: 2, lid: true });
});

test('water swallows red first, ink is thick, lava is nearly opaque', () => {
  const water = depthsOf({ opacity: 0.84, pattern: 'water' }, [0.01, 0.11, 0.16], [0.27, 0.69, 0.66]), ink = depthsOf({ opacity: 0.94, pattern: 'water' }, [0, 0, 0.03], [0.07, 0.08, 0.26]), lava = depthsOf({ pattern: 'lava', glow: 2.2 }, [0, 0, 0], [1, 0.14, 0.01]);
  assert.ok(water.fade[0] > water.fade[1] * 2);
  assert.ok(ink.fade[1] > water.fade[1] * 4);
  assert.ok(Math.min(...lava.fade) >= 2);
  assert.deepEqual([modeOf({ pattern: 'water' }), modeOf({ pattern: 'lava', glow: 2 }), modeOf({ pattern: 'water', glow: 1 })], [0, 1, 2]);
});
