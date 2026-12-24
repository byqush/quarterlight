// What a place sounds like: night is when the sky says so.
//   node tools/test.mjs client/kernel/audio-scene.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { Bus } from '../../shared/bus.js';
import { createStore } from './store.js';
import { createScene } from './audio-scene.js';

/** Stands in the grass under an open sky and listens. shown: the hour in the sky. Answers the track and the beds that play. */
function listen(env, shown) {
  const updates = [], loops = new Set(), tracks = [], now = performance.now;
  const app = {
    bus: new Bus(), store: createStore(), reg: { sounds: new Map(), tracks: new Map(), blocks: { each: fn => fn({ num: 1, sound: 'grass' }) } },
    engine: { onUpdate: fn => updates.push(fn), camera: { position: { x: 0, y: 5, z: 0 } }, env: { get: () => env, hour: () => shown } },
    voxels: { world: {}, get: () => 1, light: () => [0, 0, 0, 1] },
  };
  createScene(app, { voices: { play() {}, loop(id) { loops.add(id); return { set() {}, stop: () => loops.delete(id) }; } }, music: { setBase: id => tracks.push(id), release() {} }, muffle() {} });
  app.bus.emit('world:enter', { world: { slug: 'green', env } });
  let t = now.call(performance);
  performance.now = () => t;
  try { for (let i = 0; i < 40; i++) { t += 600; for (const fn of updates) fn(); } } finally { performance.now = now; }
  return { track: tracks.at(-1), crickets: loops.has('bed:night') };
}

test('where the day runs, crickets follow the hour in the sky and the music does not follow a number that says nothing', () => {
  assert.deepEqual(listen({ time: 1.25, cycle: 15 }, 12.44), { track: 'music:build', crickets: false }, 'noon');
  assert.deepEqual(listen({ time: 8.38, cycle: 10 }, 1.82), { track: 'music:build', crickets: true }, 'the middle of the night');
});

test('where time stands still, everything is as it was', () => {
  assert.deepEqual(listen({ time: 1.25, cycle: 0 }, 1.25), { track: 'music:memory', crickets: true });
  assert.deepEqual(listen({ time: 12, cycle: 0 }, 12), { track: 'music:build', crickets: false });
});
