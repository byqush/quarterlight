// The moment before somebody new begins to build: what the owner built stays, what the newcomer did goes. And a tape does not fill up when ten people build.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { server, sleep } from '../../../tools/testkit.mjs';
import { CROWD } from '../server/tape.js';
import { MSG } from '../shared/ids.js';

let s, k;
before(async () => {
  s = await server({ only: ['core', 'logic', 'ops'] });
  k = s.kernel;
  await s.client({ name: 'Host', password: 'the first one is admin' });
});
after(() => s?.stop());

const until = async (fn, what, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(25)) { const v = await fn(); if (v) return v; } assert.fail(`waited too long for ${what}`); };
const tower = (x, z, n, cell) => Array.from({ length: n }, (_, i) => [x, 40 + i, z, cell]).flat();
const make = (name, owner, more = {}) => k.worlds.create({ name, template: 'core:void', ownerId: owner.me.id, visibility: 'public', rules: { build: 'everyone' }, ...more });
const tape = (who, world) => who.request(MSG.tape, { world: world.id });
const has = (who, world, n) => until(async () => { const t = await tape(who, world); return t.moments.length >= n && t; }, `${n} moments`);
const cell = (world, x, y, z) => k.rooms.byWorld(world.id)[0].voxels.get(x, y, z);
/** How many blocks of a tower stand. */
const high = (world, x, z) => Array.from({ length: 40 }, (_, i) => cell(world, x, 40 + i, z)).filter(Boolean).length;
const friends = names => Promise.all(names.map(name => s.client({ name })));

test('somebody new wrecks a world, and the owner loses nothing of their own', async () => {
  const [ann, tom] = await friends(['Ann', 'Tom']), world = await make('Studio', ann);
  await ann.enter(world.id); await tom.enter(world.id);
  assert.ok((await ann.edit(tower(50, 50, 20, 1))).ok);
  await until(() => k.rooms.byWorld(world.id)[0].saved(), 'the disk');
  const { prop } = await ann.request('prop.place', { type: 'core:neon', x: 60, y: 40, z: 60, data: { text: 'MINE' } });
  assert.ok((await ann.edit(tower(52, 50, 10, 2))).ok);       // not a second old: this is on the screens and not on the disk yet
  assert.ok((await tom.edit([...tower(50, 50, 20, 0), ...tower(52, 50, 10, 0), ...tower(54, 50, 30, 3)])).ok);
  await tom.request('prop.remove', { ids: [prop.id] });

  const { moments, since } = await has(ann, world, 2);
  assert.deepEqual(since, { cells: 60, by: ['Tom'] }, 'the question before the rewind can say what will be undone, and by whom');
  assert.deepEqual(moments.map(m => [m.kind, m.guests.join(), m.by.join()]), [['built', 'Tom', 'Ann'], ['start', '', '']]);
  await ann.request(MSG.rewind, { world: world.id, moment: moments[0].id }, 20000);
  assert.deepEqual([high(world, 50, 50), high(world, 52, 50), high(world, 54, 50)], [20, 10, 0], 'both towers of Ann stand, also the one that was a moment old, and nothing of Tom');
  assert.equal(k.rooms.byWorld(world.id)[0].props.get(prop.id)?.data.text, 'MINE');

  // Tom is still inside and does it again. What Ann built in between is safe as well.
  assert.ok((await ann.edit(tower(56, 50, 5, 4))).ok);
  assert.ok((await tom.edit([...tower(50, 50, 20, 0), ...tower(56, 50, 5, 0)])).ok);
  const again = await until(async () => { const [m] = (await tape(ann, world)).moments; return m.guests[0] === 'Tom' && m.id !== moments[0].id && m; }, 'the moment before the second time');
  await ann.request(MSG.rewind, { world: world.id, moment: again.id }, 20000);
  assert.deepEqual([high(world, 50, 50), high(world, 56, 50)], [20, 5]);
});

test('three people come and go: one moment before each of them, and none for whoever only goes on', async () => {
  const [cleo, dan, eve] = await friends(['Cleo', 'Dan', 'Eve']), world = await make('Come And Go', cleo);
  for (const who of [cleo, dan, eve]) await who.enter(world.id);
  await cleo.edit(tower(10, 10, 5, 1));
  await dan.edit(tower(12, 10, 6, 2));
  await cleo.edit(tower(14, 10, 7, 1));
  await dan.edit(tower(16, 10, 8, 2));
  await eve.request('prop.place', { type: 'core:neon', x: 30, y: 40, z: 30, data: { text: 'EVE' } });
  await cleo.edit(tower(18, 10, 9, 1));
  const { moments } = await has(cleo, world, 3);
  assert.deepEqual(moments.map(m => m.guests.join()), ['Eve', 'Dan', '']);
  assert.deepEqual(moments[0].by.sort(), ['Cleo', 'Dan']);
  assert.equal(moments[0].cells, 6 + 7 + 8);

  // Everybody leaves, the world closes, and Dan comes back into a world in which nothing has changed: no new moment, the last one is it.
  for (const r of k.rooms.byWorld(world.id)) r.close();
  const closed = (await has(cleo, world, 4)).moments;
  assert.deepEqual([closed[0].guests, closed[0].by.sort()], [[], ['Cleo', 'Eve']]);
  await dan.enter(world.id);
  await dan.edit(tower(10, 10, 5, 0));
  const back = await until(async () => { const t = await tape(cleo, world); return t.moments[0].guests.length && t; }, 'his name on the last moment');
  assert.equal(back.moments.length, 4);
  assert.deepEqual([back.moments[0].id, back.moments[0].guests], [closed[0].id, ['Dan']]);

  // The owner builds alone again and again: that needs no moment of its own.
  await cleo.enter(world.id);
  await until(() => k.rooms.byWorld(world.id)[0].saved(), 'the disk');
  for (const m of [back.moments[1], back.moments[2]]) {
    await cleo.request(MSG.rewind, { world: world.id, moment: m.id }, 20000);
    assert.deepEqual([high(world, 16, 10), high(world, 18, 10)], [m.guests[0] === 'Eve' ? 8 : 0, 0], `before ${m.guests}`);
  }
});

test('a stroke that is refused leaves nothing on the tape', async () => {
  const [finn, gus] = await friends(['Finn', 'Gus']), world = await make('Closed Shop', finn, { rules: { build: 'editors' } });
  await finn.enter(world.id); await gus.enter(world.id);
  await finn.edit(tower(10, 10, 5, 1));
  await has(finn, world, 1);
  assert.equal((await gus.edit(tower(10, 10, 5, 0))).ok, false);
  await assert.rejects(gus.request('prop.place', { type: 'core:neon', x: 30, y: 40, z: 30 }));
  await sleep(300);
  assert.deepEqual((await tape(finn, world)).moments.map(m => m.kind), ['start']);
});

test('a moment says what it is good for', async () => {
  const { meaning } = await import('../client/rewind.js'), of = (kind, ...guests) => meaning({ kind, guests });
  assert.equal(of('built', 'Tom'), 'Before Tom began to build');
  assert.equal(of('built', 'A', 'B', 'C', 'D', 'E'), 'Before A, B, C and 2 others began to build');
  assert.equal(of('before', 'Tom'), 'Kept before the tape ran back, and before Tom began to build');
  assert.equal(of('built'), 'While people were building');
});

test('ten people who build together do not fill the tape', async () => {
  const all = await friends(['Host 2', ...Array.from({ length: 10 }, (_, i) => `Guest ${String.fromCharCode(65 + i)}`)]), [host] = all, world = await make('Ten Of Us', host);
  for (const who of all) await who.enter(world.id);
  for (let round = 0; round < 4; round++) for (const [i, who] of all.entries()) assert.ok((await who.edit(tower(10 + i * 2, 10 + round * 2, 3, 1 + i))).ok);
  await until(async () => (await tape(host, world)).moments[0].guests.length === 10 - CROWD + 1, 'the names of the later ones');
  const { moments } = await tape(host, world);
  assert.equal(moments.length, 1 + CROWD, 'how it began, one before each of the first few, and the others stand on the last of those');
  assert.equal(moments.flatMap(m => m.guests).length, 10);
});
