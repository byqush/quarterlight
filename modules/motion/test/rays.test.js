// What a ray meets: plants only when asked for, and things one can fly through only when nobody asked for solid ones. Owner: L03.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Bus } from '../../../shared/bus.js';
import { Registries } from '../../../shared/registry.js';
import { VoxelWorld, buildBlockInfo } from '../../../shared/voxel.js';
import { raycast } from '../../../shared/physics.js';
import blocks from '../../../shared/blocks.js';

const reg = new Registries();
blocks(reg);
reg.blocks.add({ id: 'test:glimmer', num: 1001, title: 'Glimmer', solid: false, opacity: 0, light: [9, 9, 9] });
const info = buildBlockInfo(reg), num = id => reg.blocks.get(id).num, near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);

function meadow() {
  const w = new VoxelWorld([2, 1, 2], info);
  for (let x = 0; x < 64; x++) for (let z = 0; z < 64; z++) { w.set(x, 3, z, num('core:grass')); w.set(x, 4, z, x === 20 && z === 20 ? num('core:poppies') : 0); }
  return w;
}

test('a ray passes plants as before, and stops at them when it is asked to', () => {
  const w = meadow(), o = [20.5, 6, 24.5], d = [0, -1.6, -4], ground = w.raycast(o, d, 40);
  assert.deepEqual(raycast(w, o, d, 40), ground);
  assert.deepEqual(raycast(w, o, d, 40, { plants: false }), ground);
  const hit = raycast(w, o, d, 40, { plants: true });
  assert.deepEqual([hit.x, hit.y, hit.z, hit.cell], [20, 4, 20, num('core:poppies')]);
  assert.ok(hit.t < ground.t);
  near(Math.hypot(d[1], d[2]) * (o[2] - 20.86) / 4, hit.t);
  assert.equal(raycast(w, o, d, hit.t - 0.01, { plants: true }), null, 'too far');
});

test('beside a plant one points at the ground, behind a wall at the wall, and into the sky at nothing', () => {
  const w = meadow(), down = [0, -1, 0], plants = { plants: true };
  assert.equal(raycast(w, [20.5, 8, 20.5], down, 20, plants).y, 4);
  const beside = raycast(w, [20.05, 8, 20.5], down, 20, plants);
  assert.deepEqual([beside.y, beside.ny], [3, 1], 'the corner of its cell is free');
  w.set(20, 4, 22, num('core:stone'));
  const wall = raycast(w, [20.5, 4.4, 26], [0, 0, -1], 20, plants);
  assert.deepEqual([wall.z, wall.nz], [22, 1]);
  assert.equal(raycast(w, [20.5, 4.4, 21.5], [0, 0, 1], 20, plants).z, 22, 'the other way');
  assert.equal(raycast(w, [20.5, 4.9, 24], [0, 1, 0], 20, plants), null);
  assert.equal(raycast(w, [-30, 4.4, 20.5], [1, 0, 0], 80, plants).x, 20, 'from outside of the world');
  assert.equal(raycast(w, [20.5, 8, 20.5], [0, 0, 0], 20, plants), null);
  assert.equal(raycast(w, [20.5, 4.4, 20.5], down, 20, plants).t, 0, 'standing in it');
});

test('light without a body and water are no plants', () => {
  const w = meadow();
  w.set(30, 5, 30, 1001); w.set(31, 5, 30, num('core:water'));
  assert.equal(raycast(w, [30.5, 9, 30.5], [0, -1, 0], 20, { plants: true }).y, 3);
  assert.equal(raycast(w, [31.5, 9, 30.5], [0, -1, 0], 20, { plants: true }).y, 3);
  assert.equal(raycast(w, [31.5, 9, 30.5], [0, -1, 0], 20, { plants: true, liquids: true }).y, 5);
});

test('physics.ray hands the flower on, and with solid it looks through a ring', async () => {
  const { createPhysics } = await import('../../../client/kernel/physics.js');
  const w = meadow(), ring = { id: 'r1', type: 'test:ring', x: 20.5, y: 4, z: 22.5, yaw: 0, scale: 1 };
  const app = { bus: new Bus(), voxels: { world: w }, net: { now: () => 0 }, reg: { props: { get: () => ({ colliders: 'none', size: [3, 3, 0.4] }) } }, props: { all: () => [ring], get: () => ring } };
  const { ray } = createPhysics(app);
  app.bus.emit('world:enter', {});
  const o = [20.5, 4.4, 30], d = [0, 0, -1];
  assert.equal(ray(o, d, 40).prop, ring);
  assert.equal(ray(o, d, 40, { solid: true }), null);
  const hit = ray(o, d, 40, { solid: true, plants: true });
  assert.deepEqual([hit.kind, hit.block, hit.cell], ['block', [20, 4, 20], num('core:poppies')]);
  assert.equal(ray(o, d, 40, { plants: true }).prop, ring, 'the nearer of the two');
});
