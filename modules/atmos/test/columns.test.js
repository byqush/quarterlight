// The map of roofs and water that weather and water are built on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { VoxelWorld } from '../../../shared/voxel.js';
import { readPiece } from '../client/columns.js';

const STONE = 1, WATER = 2, AIRY = 3;
const info = { solid: new Uint8Array(1024), liquid: new Uint8Array(1024) };
info.solid[STONE] = 1;
info.liquid[WATER] = 1;

function look(build) {
  const world = new VoxelWorld([2, 2, 2], info), pairs = new Uint8Array(64 * 64 * 2), kinds = new Uint16Array(64 * 64);
  build(world);
  const changed = readPiece(world, 1, 0, pairs, kinds), at = (x, z) => ({ top: pairs[(x + z * 64) * 2], water: pairs[(x + z * 64) * 2 + 1], kind: kinds[x + z * 64] });
  return { world, pairs, kinds, changed, at };
}

test('rain lands on the highest block or on the water', () => {
  const { at, changed } = look(w => { w.set(40, 3, 5, STONE); w.set(40, 50, 5, STONE); w.set(41, 3, 5, STONE); w.set(41, 4, 5, WATER); });
  assert.equal(changed, true);
  assert.deepEqual(at(40, 5), { top: 51, water: 0, kind: 0 });
  assert.deepEqual(at(41, 5), { top: 5, water: 5, kind: WATER });
  assert.deepEqual(at(42, 5), { top: 0, water: 0, kind: 0 });
});

test('water under a bridge is water, water under a lid is not', () => {
  const { at } = look(w => {
    w.set(40, 4, 5, WATER); w.set(40, 9, 5, STONE);
    w.set(41, 4, 5, WATER); w.set(41, 5, 5, STONE);
    w.set(42, 31, 5, WATER); w.set(42, 32, 5, STONE);          // the lid lies in the next chunk
    w.set(43, 4, 5, WATER); w.set(43, 5, 5, AIRY);
  });
  assert.deepEqual(at(40, 5), { top: 10, water: 5, kind: WATER });
  assert.deepEqual(at(41, 5), { top: 6, water: 0, kind: 0 });
  assert.deepEqual(at(42, 5), { top: 33, water: 0, kind: 0 });
  assert.equal(at(43, 5).water, 5);
});

test('a second look finds nothing new until something changes', () => {
  const { world, pairs, kinds } = look(w => w.set(40, 3, 5, STONE));
  assert.equal(readPiece(world, 1, 0, pairs, kinds), false);
  world.set(40, 3, 5, 0);
  assert.equal(readPiece(world, 1, 0, pairs, kinds), true);
  assert.equal(pairs[(40 + 5 * 64) * 2], 0);
});
