// What the city says: only what happened, only about open worlds, and still there after a restart. And the light of the first arrival in a real browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Registries } from '../../../shared/registry.js';
import blocks from '../../../shared/blocks.js';
import { WorldBuilder } from '../../../server/kernel/builder.js';
import coreShared from '../../core/shared/index.js';
import hubShared from '../shared/index.js';
import worlds from '../server/worlds.js';
import { MSG, NEWS_LENGTH, NEWS_MAX, STATE } from '../shared/ids.js';
import { WORLDS_STATE } from '../shared/defs/voice.js';
import { server, sleep } from '../../../tools/testkit.mjs';
import { play } from '../../../tools/play.mjs';

const TMP = path.resolve(import.meta.dirname, '../../../.tmp/W12.3');
const cityOf = s => [...s.kernel.rooms.byWorld(s.kernel.worlds.bySlug('overglass').id)][0];
const texts = s => (cityOf(s).state.get(STATE.news) ?? []).map(n => n.text);
async function soon(fn, what, ms = 3000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(40)) if (fn()) return;
  assert.fail(`${what} did not happen within ${ms} ms`);
}
async function onServer(fn, opts = {}) {
  const s = await server({ only: ['core', 'hub'], ...opts });
  try { return await fn(s); } finally { await s.stop(); }
}
const newWorld = (s, who, name, visibility) => s.kernel.worlds.create({ name, template: 'core:void', ownerId: who.me.id, visibility });

test('an empty city invents nothing, and the first arrival is the first one only once', () => onServer(async s => {
  const ann = await s.client({ name: 'Ann' });
  await ann.enter('overglass');
  const { state } = cityOf(s);
  assert.deepEqual(state.get(STATE.news), []);
  assert.equal(state.get(STATE.scores) ?? null, null);
  assert.equal(state.get(STATE.sign) ?? null, null);

  assert.deepEqual(await ann.request(MSG.arrived, {}), { first: true });
  assert.deepEqual(await ann.request(MSG.arrived, {}), { first: false });
  assert.ok(s.kernel.db.get('SELECT value FROM kv WHERE module = ? AND scope = ? AND key = ?', 'hub', `user:${ann.me.id}`, 'arrived'), 'a journey can prove it in the database');
  const said = state.get(STATE.sign);
  assert.equal(said.text, 'Ann');
  assert.equal(said.sub, 'WELCOME');

  // others see arrivals too, but the sign takes its time
  const bob = await s.client({ name: 'Bob' });
  await bob.enter('overglass');
  await bob.request(MSG.arrived, {});
  assert.equal(state.get(STATE.sign).text, 'Ann', 'the name of Ann stays for its eight seconds');
  await soon(() => state.get(STATE.sign)?.text === 'Bob', 'the name of Bob on the sign', 10000);

  const elsewhere = await newWorld(s, ann, 'Elsewhere', 'public');
  await ann.enter(elsewhere.id);
  await assert.rejects(ann.request(MSG.arrived, {}), /not in the city/);
}));

test('a lit world is news within three seconds, a private one never, and a closed one no longer', () => onServer(async s => {
  const ann = await s.client({ name: 'Ann' }), { bus } = s.kernel;
  await ann.enter('overglass');
  const open = await newWorld(s, ann, 'The Lantern Orchard', 'public'), hidden = await newWorld(s, ann, 'My Secret Cellar', 'private');
  bus.emit('worlds:publish', { world: open, userId: ann.me.id });
  bus.emit('worlds:ignite', { world: open, userId: ann.me.id });
  bus.emit('worlds:ignite', { world: hidden, userId: ann.me.id });
  bus.emit('worlds:publish', { world: hidden.id, userId: ann.me.id });
  await soon(() => texts(s).includes('Ann lit The Lantern Orchard'), 'the line about the open world');
  await soon(() => cityOf(s).state.get(WORLDS_STATE)?.some(w => w.id === open.id), 'the open world on the screens');
  await sleep(900);
  assert.deepEqual(texts(s), ['Ann lit The Lantern Orchard'], 'one line for one coin, and none for the private world');
  assert.ok(!JSON.stringify(cityOf(s).state.all()).includes('Secret'));

  s.kernel.worlds.update(open.id, { visibility: 'private' });
  await soon(() => !JSON.stringify(cityOf(s).state.all()).includes('Lantern'), 'the closed world leaving news and screens');
}));

test('medals and scores appear, boards of built games do not', () => onServer(async s => {
  const { kernel: k } = s, ann = await s.client({ name: 'Ann' });
  await ann.enter('overglass');
  k.scores.define('motion:t', { title: 'The Proving Stairs: First Flight', order: 'low', format: 'time' });
  k.scores.define('logic:p1', { title: 'Inside a private world', order: 'high' });
  k.scores.submit('motion:t', ann.me.id, 41234);
  k.scores.submit('logic:p1', ann.me.id, 7);
  k.bus.emit('motion:course', { userId: ann.me.id, course: 't', ms: 41234, medal: 'gold' });
  k.bus.emit('motion:course', { userId: ann.me.id, course: 't', ms: 99999, medal: null });
  await soon(() => cityOf(s).state.get(STATE.scores)?.length, 'the table');
  assert.deepEqual(texts(s), ['Ann: gold on The Proving Stairs, First Flight, 0:41.2']);
  const tables = cityOf(s).state.get(STATE.scores);
  assert.deepEqual(tables.map(t => t.title), ['The Proving Stairs: First Flight']);
  assert.equal(tables[0].rows[0][1], 41234);
  assert.equal(tables[0].rows[0][0].length, 3);

  // a mile that was not run alone says nothing about it: that would help with the Hunt
  k.bus.emit('race:mile', { userId: ann.me.id, ms: 83456, place: 3, helped: true, stops: 1 });
  k.bus.emit('race:finish', { userId: ann.me.id, track: 'mile', ms: 83456, place: 1, count: 4 });
  k.bus.emit('combat:wave', { room: null, wave: 5, players: [ann.me.id] });
  k.bus.emit('club:drop', { room: null, count: 2 });
  assert.deepEqual(texts(s).slice(0, 2), ['Ann held wave 5 in The Breakers', 'Ann ran the Unwinding Mile in 1:23.4']);
  assert.ok(!/help|stop/i.test(texts(s).join()));
}));

test('the service keeps to its limits, names follow their owners, and a restart forgets nothing', async () => {
  const data = path.join(TMP, `news-${process.pid}`);
  fs.rmSync(data, { recursive: true, force: true });
  try {
    let kept, annId;
    await onServer(async s => {
      const { kernel: k } = s, hub = k.use('hub'), ann = await s.client({ name: 'Ann' });
      annId = ann.me.id;
      await ann.enter('overglass');
      assert.equal(hub.news('   '), false);
      assert.equal(hub.news(undefined), false);
      for (let i = 0; i < 20; i++) hub.news(`Line ${i} ${'long '.repeat(30)}`);
      assert.equal(hub.news('The same'), true);
      assert.equal(hub.news('The same'), false);
      assert.equal(texts(s).length, NEWS_MAX);
      assert.ok(texts(s).every(t => [...t].length <= NEWS_LENGTH));
      k.bus.emit('race:mile', { userId: annId, ms: 60000 });
      k.users.update(annId, { name: 'Annika' });
      assert.equal(texts(s)[0], 'Annika ran the Unwinding Mile in 1:00.0');

      const before = k.now();
      assert.equal(hub.say({ text: '' }), false);
      assert.equal(hub.say({ text: 'Look up', sub: 'everyone', ms: 1e9 }), true);
      const said = cityOf(s).state.get(STATE.sign);
      assert.equal(said.text, 'Look up');
      assert.ok(said.until - before <= 61000);
      await ann.request(MSG.arrived, {});
      assert.equal(cityOf(s).state.get(STATE.sign).text, 'Look up', 'an arrival waits until everything is said');
      kept = cityOf(s).state.get(STATE.news);
    }, { data });
    await onServer(async s => {
      const bob = await s.client({ name: 'Bob' });
      await bob.enter('overglass');
      assert.deepEqual(cityOf(s).state.get(STATE.news), kept);
    }, { data });
  } finally { fs.rmSync(data, { recursive: true, force: true }); }
});

test('the city: a free corner for the coinway, a board above the roofs, no soot on the roof of the Repair Shop, nothing that sticks out of a stall', () => {
  const reg = new Registries();
  blocks(reg); coreShared(reg); hubShared(reg); worlds(reg);
  const def = reg.templates.get('hub:overglass'), w = new WorldBuilder({ reg, size: def.size, seed: 5, name: 'Overglass', warn: assert.fail });
  def.generate(w);
  const { props } = w;
  const corner = props.filter(p => ['core:bench', 'core:planter', 'core:tree-cherry', 'core:bush-flower'].includes(p.type) && p.x >= 282 && p.x <= 293 && p.z >= 206 && p.z <= 213 && p.y === 56);
  assert.deepEqual(corner, []);
  const board = props.filter(p => p.type === 'hub:sign-board');
  assert.equal(board.length, 1);
  assert.equal(props.filter(p => p.type === 'hub:tape').length, 2);
  // from the eyes of somebody on the pad nothing solid stands in front of the letters
  const eye = [285.2, 57.7, 192];
  for (const dz of [-24, -12, 0, 12, 24]) for (const dy of [2, 9, 16]) {
    const to = [board[0].x + 2, board[0].y + dy, board[0].z + dz];
    for (let t = 0.03; t < 0.985; t += 0.002) {
      const at = to.map((v, i) => Math.floor(eye[i] + (v - eye[i]) * t));
      assert.equal(w.get(...at), 0, `something hides the sign at ${at}`);
    }
  }
  const soot = w.block('core:brick-soot') & 1023;
  for (let x = 253; x < 270; x++) for (let z = 155; z < 177; z++) for (let y = 46; y < 70; y++) assert.notEqual(w.get(x, y, z) & 1023, soot);
  for (const m of w.marks['market-stall']) for (let dx = -1; dx <= 1; dx++) for (let y = 40; y < 43; y++) assert.equal(w.get(Math.floor(m.x + dx), y, Math.floor(m.z)), 0);
});

// The long limit is for the queue: only three browsers may run on this machine. Every step in here has a short one of its own.
test('in a browser: the light runs once, any key ends it, and the boards rest while nothing changes', { timeout: 600000 }, t => play({ only: ['core', 'hub'], world: 'overglass', name: 'Juniper', still: false }, async ({ page, app, key, wait }) => {
  const began = Date.now();
  const look = () => page.evaluate(() => { const a = window.app, v = a.use('hub.voice'); return { run: v.arrival._state, boards: v.boards._state, cinema: a.ui.root.classList.contains('cinema'), x: a.player.x, me: a.store.get('me').id }; });
  await wait(a => a.use('hub.voice').arrival._state?.k > 0.05);
  const on = await look();
  assert.equal(on.run.first, true);
  assert.equal(on.cinema, true);
  await key('w', 700);                                                            // the key that ends it is not swallowed: the visitor walks
  await wait(a => a.use('hub.voice').arrival._state === null);
  const off = await look();
  assert.equal(off.cinema, false);
  assert.ok(Math.abs(off.x - on.x) > 0.5, 'the visitor walks at once');
  assert.match(off.boards.sign, /^Juniper\|Welcome/);
  assert.ok(off.boards.calls <= 5);
  await sleep(700);
  const before = (await look()).boards.uploads;
  await sleep(1500);
  assert.deepEqual((await look()).boards.uploads, before, 'no texture is sent while nothing changes');

  // The server says "first" once. A browser that is still busy building the city must not throw the answer away because it came after two seconds.
  await page.evaluate(() => {
    const slow = timeout => new Promise((ok, no) => { setTimeout(ok, 2200, { first: true }); setTimeout(no, timeout, new Error('too late')); });
    window.leave = window.app.use('hub.voice').arrival.enter(slow);
  });
  await page.waitForFunction(() => window.app.use('hub.voice').arrival._state?.first === true, null, { timeout: 15000 });
  await page.evaluate(() => window.leave());
  assert.equal((await look()).cinema, false, 'whoever leaves in the middle takes nothing along');

  await page.reload();
  await page.waitForFunction(() => window.QL_READY, null, { timeout: 60000 });
  const again = await look();
  assert.equal(again.me, off.me, 'the same person');
  assert.equal(again.cinema, false);
  assert.ok(!again.run || again.run.first === false, 'never at full length again');
  await page.waitForFunction(() => window.app.use('hub.voice').arrival._state === null, null, { timeout: 20000 });
  t.diagnostic(`${((Date.now() - began) / 1000).toFixed(1)} s without the queue`);
}));
