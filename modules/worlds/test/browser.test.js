// Small parts of the page that need no browser: which key is a letter, what is still owed after a coin, a question asked again when the line is back,
// where the lens stands for the first picture, and the light of a lamp in a miniature.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Registries } from '../../../shared/registry.js';
import blocks from '../../../shared/blocks.js';
import { letterOf } from '../client/atlas/index.js';
import { createOwed } from '../client/ignite/owed.js';
import { whenBack } from '../client/wish/maker.js';
import { firstLook } from '../client/core/photo.js';
import { meshMini, miniPalette } from '../client/core/mini.js';

test('worlds: a letter typed in the atlas goes to the search, a key with a job of its own does not', () => {
  const key = (k, more) => letterOf({ key: k, target: { localName: 'canvas' }, ...more }, ['V', 'M', undefined]);
  assert.deepEqual(['r', 'W', 'é', '7'].map(k => key(k)), ['r', 'W', 'é', '7']);
  assert.deepEqual(['v', 'V', 'm', ' ', '+', 'Enter', 'ArrowUp'].map(k => key(k)), ['', '', '', '', '', '', '']);
  for (const more of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { repeat: true }, { isComposing: true }, { defaultPrevented: true }, { target: { localName: 'input' } }]) assert.equal(key('r', more), '', JSON.stringify(more));
});

test('worlds: what one has not seen of one\'s own coin outlives the page', () => {
  const kept = new Map(), shelf = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: k => kept.delete(k) };
  let clock = 1e6;
  const page = (me = 'ann') => createOwed(() => me, shelf, () => clock);
  page().begin('w1');
  const rec = page().get();
  assert.deepEqual([rec.id, rec.risen, rec.taken, page().fresh(rec)], ['w1', false, false, true]);
  assert.equal(page('bob').get(), null, 'somebody else at the same computer');
  page().note('w2', { risen: true });
  assert.equal(page().get().risen, false, 'another world');
  page().note('w1', { risen: true });
  assert.equal(page().get().risen, true);
  page().note('w1', { taken: true });
  assert.deepEqual([page().get(), kept.size], [null, 0], 'both seen: nothing is owed and nothing is kept');
  page().begin('w1');
  clock += 3600000;
  assert.equal(page().fresh(page().get()), false, 'an hour later nobody waits for the lights');
  const shut = createOwed(() => 'ann', { getItem() { throw new Error('shut'); }, setItem() { throw new Error('shut'); }, removeItem() {} }, () => clock);
  shut.begin('w3');
  assert.equal(shut.get().id, 'w3', 'a browser that keeps nothing remembers it for the page');
});

test('worlds: a question waits for the line, and is asked again when the line breaks once more', async () => {
  const waiting = [], net = { online: false }, bus = { once: (event, fn) => waiting.push(fn) }, back = async () => { net.online = true; for (const fn of waiting.splice(0)) fn(); await new Promise(done => { setTimeout(done, 0); }); };
  let asked = 0;
  const found = whenBack({ net, bus }, async () => { if (++asked === 1) { net.online = false; throw Object.assign(new Error('gone'), { offline: true }); } return 'the world'; });
  await new Promise(done => { setTimeout(done, 30); });
  assert.equal(asked, 0, 'nothing is asked into a line that is not there');
  await back();
  assert.equal(asked, 1);
  await new Promise(done => { setTimeout(done, 300); });
  await back();
  assert.equal(await found, 'the world');
  await assert.rejects(whenBack({ net, bus }, async () => { throw new Error('no'); }), /no/);
});

test('worlds: the first picture is taken from behind the arrival mark, never through a wall', () => {
  const { eye, at } = firstLook([10, 5, 20, 0]);
  assert.ok(eye[2] > 22 && eye[1] > 6 && at[2] < eye[2] - 9, 'yaw 0 looks towards -z');
  const near = firstLook([10, 5, 20, 0], () => 1).eye;
  assert.ok(Math.hypot(near[0] - 10, near[2] - 20) < 0.7, 'a wall one metre behind');
});

test('worlds: a lamp over the highest ground of a small land lights that ground', () => {
  const reg = new Registries(), n = 16, cells = new Uint16Array(n * 2 * n).fill(0);
  blocks(reg);
  cells.fill(reg.blocks.get('core:concrete').num, 0, n * n * 2);                  // full up to its highest layer
  const mesh = meshMini({ size: [n, 2, n], step: 2, y0: 0, cells, trees: [], things: [], lamps: [16, 7, 16, 15, 9, 3], spawn: [16, 4, 16, 0], y: 4 }, miniPalette(reg.blocks.all()));
  let most = 0;
  for (let i = 0; i < mesh.position.length / 3; i++) if (mesh.normal[i * 4 + 1] > 100 && mesh.position[i * 3 + 1] < 4.5) most = Math.max(most, mesh.lamp[i * 4]);
  assert.ok(most > 60, `the brightest spot of the ground has ${most} of 255`);
});
