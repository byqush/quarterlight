// The twelve skies and the pure parts of the sky editor and of photo mode, and who may keep a sky.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_ENV } from '../../../shared/constants.js';
import { server } from '../../../tools/testkit.mjs';
import { SKIES } from '../shared/skies.js';
import { hourAt, presetOf, timeFor, windOf, windTo } from '../client/sky/editor.js';
import { free, glide, within } from '../client/photo/camera.js';
import { FILMS, blurAt, filmOf, reachOf } from '../client/photo/films.js';
import { fileName, hourPatch } from '../client/photo/index.js';
import { millimetres } from '../client/photo/panel.js';

const KEYS = ['ambient', 'clouds', 'fog', 'fogDensity', 'ground', 'horizon', 'stars', 'sun', 'sunPower', 'time', 'weather', 'wind', 'zenith'];
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

test('twelve skies with names of their own', () => {
  assert.equal(SKIES.length, 12);
  assert.equal(new Set(SKIES.map(s => s.id)).size, 12);
  assert.equal(new Set(SKIES.map(s => s.title)).size, 12);
  for (const s of SKIES) {
    assert.match(s.id, /^atmos:[a-z-]+$/);
    assert.ok(s.title.length <= 20 && s.line.length > 5 && s.line.length <= 48, `${s.id} has a short title and a line`);
  }
});

test('every sky sets the same thirteen values, and all of them are real', () => {
  const kinds = new Set(['clear', 'rain', 'snow', 'fog', 'embers', 'sand', 'storm']);
  for (const { id, env } of SKIES) {
    assert.deepEqual(Object.keys(env).sort(), KEYS, id);
    for (const key of KEYS) assert.ok(key in DEFAULT_ENV, `${key} is a value of a sky`);
    for (const key of ['zenith', 'horizon', 'ground', 'sun', 'fog']) {
      assert.match(env[key], /^#[0-9a-f]{6}$/, `${id} ${key}`);
      assert.notEqual(env[key], DEFAULT_ENV[key], `${id} ${key} would follow the hour instead of being chosen`);
    }
    assert.ok(env.time >= 0 && env.time < 24 && env.sunPower <= 4 && env.ambient <= 3 && env.fogDensity <= 0.01 && env.stars <= 2 && env.clouds <= 1, id);
    assert.ok(kinds.has(env.weather) && env.wind.length === 2 && env.wind.every(v => Math.abs(v) <= 5), id);
  }
});

test('no two skies are painted alike', () => {
  for (let i = 0; i < SKIES.length; i++) for (let j = i + 1; j < SKIES.length; j++) {
    const a = SKIES[i].env, b = SKIES[j].env, d = key => Math.hypot(...rgb(a[key]).map((v, k) => v - rgb(b[key])[k]));
    assert.ok(d('zenith') + d('horizon') > 70, `${SKIES[i].id} and ${SKIES[j].id}`);
  }
});

test('the hour of a day that runs', () => {
  const env = { time: 6, cycle: 24 }, ms = 1e12 + 12345;
  assert.equal(hourAt({ time: 6, cycle: 0 }, ms), 6);
  for (const hour of [0, 5.5, 13, 23.9]) assert.ok(Math.abs(hourAt({ cycle: 24, time: timeFor(hour, 24, ms) }, ms) - hour) < 0.001, `now it is ${hour}`);
  const later = (hourAt(env, ms + 60000) - hourAt(env, ms) + 24) % 24;
  assert.ok(Math.abs(later - 1) < 1e-6, 'a day of 24 minutes goes an hour in a minute');
  assert.equal(timeFor(18.333, 0, ms), 18.33);
});

test('wind as a direction and a force', () => {
  assert.deepEqual(windTo(0, 1), [0, -1]);
  assert.deepEqual(windTo(90, 2), [2, 0]);
  for (const turn of [15, 100, 200, 340]) { const w = windOf(windTo(turn, 2.5)); assert.ok(Math.abs(w.turn - turn) < 1 && Math.abs(w.force - 2.5) < 0.02); }
  assert.deepEqual(windOf([0, 0]), { force: 0, turn: 0 });
});

test('a sky is recognised until something is changed', () => {
  const env = { ...DEFAULT_ENV, ...SKIES[3].env };
  assert.equal(presetOf(SKIES, env), SKIES[3]);
  assert.equal(presetOf(SKIES, { ...env, clouds: 0.99 }), null);
  assert.equal(presetOf(SKIES, { ...env, cycle: 24 }), null);
});

// ── photo mode ────────────────────────────────────────────────────────────
/** A world with a floor at y 0, a full wall at x 5 and a slab (lower half) at 0,1,0. */
const SLAB = 1 | (1 << 10);
const cell = (x, y, z) => (y === 0 || x === 5 ? 1 : x === 0 && y === 1 && z === 0 ? SLAB : 0);
const world = { get: cell, info: { solid: { 0: 0, 1: 1 } } };

test('the eye stays out of solid blocks and slides along them', () => {
  const at = { x: 3, y: 2, z: 3 };
  glide(world, at, 4, 0, 4);
  assert.ok(at.x > 4.4 && at.x < 4.8, `stopped before the wall at ${at.x}`);
  assert.ok(Math.abs(at.z - 7) < 1e-6, 'and went on beside it');
  glide(world, at, 0, -5, 0);
  assert.ok(at.y > 1.2 && at.y < 1.5, `above the floor at ${at.y}`);
  assert.ok(free(world, 0.5, 1.8, 0.5) && !free(world, 0.5, 1.6, 0.5), 'half a block is half a block');
  const stuck = { x: 5.5, y: 3, z: 3 };
  glide(world, stuck, -2, 0, 0);
  assert.ok(stuck.x < 4, 'an eye in a wall may leave it');
});

test('what is sharp', () => {
  const reach = reachOf(1, 5, 50);
  assert.equal(blurAt(5, 5, reach), 0);
  assert.ok(blurAt(50, 5, reach) > 0.5 && blurAt(1, 5, reach) === -1);
  assert.ok(reachOf(1, 5, 20) > reach && reachOf(1, 60, 50) < reach, 'a long lens blurs more, far away everything is sharper');
  assert.equal(millimetres(72) < 20 && millimetres(12) > 100, true);
});

test('films', () => {
  assert.equal(FILMS.length, 7, 'six and none');
  assert.equal(new Set(FILMS.map(f => f.id)).size, 7);
  assert.equal(filmOf('gone').id, 'none');
  for (const f of FILMS) for (const v of [f.weights, f.power, f.gain, f.lift, f.dark, f.light]) assert.equal(v.length, 3);
});

test('the clock of a picture', () => {
  const env = { ...DEFAULT_ENV, ...SKIES[0].env };
  assert.deepEqual(hourPatch(env, env.time + 0.5), { time: env.time + 0.5, cycle: 0 }, 'near its own hour a sky keeps its colours');
  assert.equal(hourPatch(env, 12).horizon, DEFAULT_ENV.horizon, 'noon looks like noon');
  assert.deepEqual(hourPatch({ ...env, time: 23.8 }, 0.2), { time: 0.2, cycle: 0 }, 'over midnight');
  assert.equal(hourPatch({ ...env, cycle: 24 }, env.time).horizon, DEFAULT_ENV.horizon);
});

test('a camera taken out in the first person knows that it is in the own head, and when it has left it', () => {
  const me = { x: 10, y: 40, z: 10 }, at = (x, y, z) => ({ x, y, z });
  assert.ok(within(me, 1.75, at(10, 41.6, 10)), 'at the eyes');
  assert.ok(within(me, 1.75, at(10.3, 41.65, 10.2)), 'before the face');
  assert.ok(within(me, 1.75, at(10, 40.9, 10)), 'in the chest');
  assert.ok(!within(me, 1.75, at(10, 41.6, 10.8)) && !within(me, 1.75, at(10, 42.6, 10)) && !within(me, 1.75, at(10, 42.2, 14)), 'an arm away, over the hat, behind the shoulder');
});

test('names of files', () => {
  const at = new Date(2026, 11, 3, 8, 5, 9);
  assert.equal(fileName('Lantern Pier', at), 'Quarterlight Lantern Pier 2026-12-03 08.05.09.png');
  assert.equal(fileName('a/b:c\\d?..', at), 'Quarterlight a b c d 2026-12-03 08.05.09.png');
  assert.equal(fileName('', at), 'Quarterlight 2026-12-03 08.05.09.png');
});

// ── keeping a sky ─────────────────────────────────────────────────────────
test('the owner keeps a sky, everybody there hears of it, a visitor may not', async t => {
  const s = await server({ only: ['core', 'atmos'] });
  t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' });
  const { id } = await s.kernel.worlds.create({ name: 'Under a sky', template: 'core:studio', ownerId: ann.me.id, visibility: 'public' });
  await ann.enter(id);
  await bob.enter(id);
  for (const sky of SKIES) {
    const heard = bob.next('world.update', d => d.patch?.env);
    await ann.request('world.settings', { id, patch: { env: { cycle: 0, ...sky.env } } });
    const { patch } = await heard;
    for (const key of KEYS) assert.deepEqual(patch.env[key], sky.env[key], `${sky.id} ${key} arrives as it was sent`);
  }
  await assert.rejects(bob.request('world.settings', { id, patch: { env: SKIES[0].env } }), /owner/i);
  assert.equal(s.kernel.worlds.get(id).env.horizon, SKIES.at(-1).env.horizon);
});
