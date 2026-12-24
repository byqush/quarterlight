// One press is one sound, dialogs are heard, and the sound card copes with worlds, water, walls and its own absence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createVoices } from '../../../client/kernel/audio-voices.js';
import uiSounds from '../../../client/kernel/audio-sounds-ui.js';
import { play } from '../../../tools/play.mjs';

const wait = ms => new Promise(go => setTimeout(go, ms));

test('one press of a button is one sound, whoever asks first', async () => {
  const table = new Map(uiSounds.map(d => [d.id, d]));
  table.set('shop:till', { id: 'shop:till', bus: 'sfx', seconds: 1 });
  const voices = createVoices({ engine: { onUpdate() {} }, log: console }, { get: id => table.get(id) ?? null, all: () => [] }, () => {});
  let heard = [];
  voices.onPlay(id => heard.push(id));
  /** Everything one event of the page asks for: every list is one listener, and between two of them the browser empties its queue. */
  async function press(...listeners) {
    await wait(70);
    heard = [];
    const event = {};
    for (const ids of listeners) { globalThis.event = event; for (const id of ids) voices.play(id); globalThis.event = undefined; await null; await null; }
    return heard.join(' ');
  }
  assert.equal(await press(['ui:click']), 'ui:click', 'a plain button clicks');
  assert.equal(await press(['shop:till'], ['ui:click']), 'shop:till', 'a button with a sound of its own does not click as well');
  assert.equal(await press(['ui:close'], ['ui:confirm']), 'ui:close', 'a button that closes something');
  assert.equal(await press(['ui:tab'], ['ui:click']), 'ui:tab');
  assert.equal(await press(['ui:notice', 'ui:error']), 'ui:error', 'a message and an error at once, message first');
  assert.equal(await press(['ui:error', 'ui:notice']), 'ui:error', 'and the other way round');
  assert.equal(await press(['ui:confirm'], ['ui:confirm']), 'ui:confirm');
  assert.equal(await press(['shop:till', 'coin:one']), 'shop:till coin:one', 'two sounds with something to say are both heard');
  delete globalThis.event;
  await wait(70); heard = [];
  voices.play('ui:click'); await wait(80); voices.play('ui:click'); await null;
  assert.equal(heard.length, 2, 'two presses are two sounds');
  heard = [];
  for (let i = 0; i < 3; i++) voices.play('ui:notice', { when: 5000 });
  assert.equal(heard.length, 3, 'notes with a time of their own form a chord');
});

test('in the browser: rooms, water, dialogs, another world', { timeout: 600000 }, async () => {
  await play({ only: ['core', 'club'], world: 'overglass', size: [960, 540], quality: 0, mute: false }, async ({ app, key, wait: until }) => {
    await key('w', 100);
    await until(a => a.audio.ready && a.audio._stats().ready > 20, 60000).catch(() => {});
    assert.equal(await app(a => a.audio._stats().state), 'running');
    const heard = await app(async a => {
      const list = [], nap = ms => new Promise(go => setTimeout(go, ms)), off = a.audio.onPlay(id => list.push(id));
      const question = a.ui.dialog({ title: 'Is anybody there?' });
      await nap(150);
      const opened = list.splice(0);
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await question; await nap(150);
      const waved = list.splice(0), again = a.ui.dialog({ title: 'And now?' });
      await nap(150); list.length = 0;
      document.querySelector('.dialog .primary').click();
      await again; await nap(150);
      const answered = list.splice(0);
      off();
      return { opened, waved, answered };
    });
    const only = list => list.filter(id => id.startsWith('ui:'));
    assert.deepEqual(only(heard.opened), ['ui:open']); assert.deepEqual(only(heard.waved), ['ui:close']); assert.deepEqual(only(heard.answered), ['ui:confirm']);

    // A camera that is put under water, with a loop running behind a wall, on the real sound card.
    const wet = await app(async a => {
      const [{ VoxelWorld }, { createSpace }] = await Promise.all(['shared/voxel.js', 'client/kernel/audio-space.js'].map(f => import(`/${f}`)));
      const nap = ms => new Promise(go => setTimeout(go, ms)), w = new VoxelWorld([2, 2, 2], a.blockInfo), water = a.reg.blocks.get('core:water').num;
      for (let x = 8; x < 56; x++) for (let y = 8; y < 24; y++) for (let z = 8; z < 56; z++) w.set(x, y, z, water);
      const ctx = a.audio.ctx, deep = ctx.createBiquadFilter(), elements = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 30, 15, 30, 1];
      deep.frequency.value = 20000; deep.connect(ctx.destination);
      const s = createSpace({ engine: { camera: { matrixWorld: { elements } } }, voxels: { world: w } }), lane = ctx.createGain();
      await s.open(ctx, lane, deep, deep);
      s.tick(); await nap(500);
      const under = deep.frequency.value;
      elements[13] = 30; s.tick(); await nap(700);
      return { under, above: deep.frequency.value, flag: s.room.under };
    });
    assert.ok(wet.under < 700 && wet.above > 15000 && wet.flag === false, JSON.stringify(wet));

    await app(a => a.travel.to('float'));
    await until(a => a.store.get('world')?.slug === 'float' && a.voxels.ready, 60000);
    await wait(3000);
    const float = await app(a => a.audio._stats().room);
    assert.ok(float.wet > 0 && Number.isFinite(float.seconds), JSON.stringify(float));
    console.log('the Float:', JSON.stringify(float));
  });
});

test('without a sound card the game is quiet and whole', { timeout: 600000 }, async () => {
  await play({ only: ['core', 'club'], world: 'overglass', size: [640, 400], quality: 0, mute: false }, async ({ page, key }) => {
    await page.addInitScript(() => { window.AudioContext = class { constructor() { throw new Error('no device'); } }; });
    await page.reload();
    await page.waitForFunction(() => window.app?.store?.get('world') && window.app.voxels.ready, null, { timeout: 60000 });
    await key('w', 300);
    const r = await page.evaluate(() => { const a = window.app; a.audio.play('ui:click'); a.audio.play('step:stone', { at: [1, 2, 3] }); const l = a.audio.loop('portal:hum', { at: [1, 2, 3] }); l.set({ volume: 0.2 }); l.stop(); return { ready: a.audio.ready, state: a.audio._stats().state, wet: a.audio._stats().room.wet }; });
    assert.deepEqual(r, { ready: false, state: 'none', wet: 0 });
  });
});
