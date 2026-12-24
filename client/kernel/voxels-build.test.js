// The order in which finished work is put into the world: light never goes back in time, and a page that nobody sees keeps nothing waiting.
//   node tools/test.mjs client/kernel/voxels-build.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { VoxelWorld } from '../../shared/voxel.js';
import { createBuilder } from './voxels-build.js';

/** The real builder in a world with one block, with workers that answer when they are told to. */
function stage() {
  const info = { solid: new Uint8Array(1024), liquid: new Uint8Array(1024), opaque: new Uint8Array(1024), light: new Uint8Array(3072) };
  const asked = [], put = [], pool = { flush() {}, busy: () => 0, idle: () => 0, count: 2, ask(i, msg, done) { asked.push({ msg, done }); } };
  const volume = { sd: [], sample() {}, putBox(box, light) { put.push(light.name); }, putChunk(i, light) { put.push(light.name); } };
  const builder = createBuilder({
    pool, volume, scene: new THREE.Scene(), looks: { material: () => new THREE.MeshBasicMaterial(), detail: { value: 2 }, painted: true }, view: () => 100, report: err => { throw err; },
    renderer: { compileAsync: async () => {}, extensions: { has: () => true } },
  });
  const world = new VoxelWorld([64, 64, 64], info), camera = new THREE.PerspectiveCamera(), mesh = { solid: null, clear: null };
  world.set(20, 20, 20, 1);
  builder.enter(world);
  camera.position.set(20, 20, 20);
  camera.updateMatrixWorld();
  return {
    put, builder, picture: () => builder.frame(camera),
    /** Changes the light of a lamp, or a block as well. No table of the blocks yet, so its mesh comes from a worker as with every larger edit. Answers with the jobs this has started. */
    edit(block = false, x = 20) { const from = asked.length; builder.changed([x, 20, 20, 20, 5, block ? 1 : 0]); return asked.slice(from); },
    answer: ({ msg, done }, name) => done({ mesh: msg.mesh ? mesh : null, light: msg.mesh && !msg.light ? null : { name }, meshMs: 0, lightMs: 0 }),
    /** What has been asked for after these jobs. */
    since: jobs => asked.slice(asked.indexOf(jobs.at(-1)) + 1),
  };
}

test('lamps that change several times between two pictures: the last one counts', () => {
  const s = stage();
  for (const name of ['one', 'two', 'three']) s.answer(s.edit()[0], name);
  s.picture();
  assert.deepEqual(s.put, ['one', 'two', 'three']);
});

for (const between of [true, false]) test(`light that had to wait for a mesh does not cover newer light, ${between ? 'with a picture between them' : 'both with one picture'}`, () => {
  const s = stage(), first = s.edit(true), box = first.find(a => a.msg.t === 'relight'), mesh = first.find(a => a.msg.t === 'build'), second = s.edit();
  s.answer(box, 'old');
  s.answer(second[0], 'new');
  if (between) s.picture();
  s.answer(mesh);
  s.picture();
  const again = s.since(second);
  assert.ok(again.some(a => a.msg.light), 'the place is lit once more');
  for (const job of again) s.answer(job, 'newest');
  s.picture();
  assert.ok(!s.put.includes('old'), s.put.join());
  assert.equal(s.put.at(-1), 'newest');
});

test('nor the light of a chunk that was lit as a whole in the meantime', () => {
  const s = stage(), first = s.edit(true, 30), box = first.find(a => a.msg.t === 'relight'), mesh = first.find(a => a.msg.t === 'build');        // two cells from the border: its light reaches into the next chunk
  s.answer(box, 'old');
  s.builder.arrived(1, 0, 0, false);                       // the server sends the next chunk anew, and it is lit as a whole
  const until = performance.now() + 80;
  while (performance.now() < until);
  s.picture();
  for (const job of s.since(first)) s.answer(job, 'new');
  s.picture();
  assert.ok(s.put.includes('new'));
  s.answer(mesh);
  s.picture();
  assert.ok(!s.put.includes('old'), s.put.join());
});

test('in a hidden page nothing waits for the next picture', () => {
  const s = stage(), own = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { value: { hidden: true }, configurable: true });
  try {
    for (let i = 0; i < 50; i++) s.answer(s.edit()[0], i);
    assert.equal(s.put.length, 50);
    assert.equal(s.put.at(-1), 49);
    for (const job of s.edit(true)) s.answer(job, 'block');
    assert.equal(s.put.at(-1), 'block');
    assert.equal(s.builder.pending(), 0);
  } finally { if (own) Object.defineProperty(globalThis, 'document', own); else delete globalThis.document; }
});
