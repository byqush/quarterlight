// W07.3: who may see which world in the atlas, and in which order; and that a light never moves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../../../tools/testkit.mjs';
import { TABS } from '../shared/messages.js';
import { arrange, join, nextLight, placeOf } from '../client/atlas/layout.js';

const names = answer => answer.cards.map(card => card.name);

test('worlds: the atlas', async t => {
  const s = await server({ only: ['core', 'worlds'] }), { kernel: k } = s;
  t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' }), cleo = await s.client({ name: 'Cleo' });
  for (const p of [ann, bob, cleo]) await p.enter('overglass');
  let clock = Date.now() - 1e6;
  const make = async (who, name, visibility, more = {}) => {
    const world = await k.worlds.create({ name, template: 'core:void', ownerId: who.me.id, visibility, size: [1, 1, 1], ...more });
    world.created = clock += 1000;                                   // one after the other, also when the computer is fast
    return world;
  };
  const kiln = await make(ann, 'Kiln Street', 'public', { blurb: 'Warm bricks and long evenings', tags: ['town', 'calm'] });
  const attic = await make(ann, 'Secret Attic', 'private', { blurb: 'Nobody knows', tags: ['town'] });
  const cellar = await make(ann, 'Quiet Cellar', 'unlisted', { tags: ['town'] });
  const maze = await make(bob, 'Mirror Maze', 'public', { tags: ['maze', 'puzzle'] });
  const pier = await make(bob, 'Abandoned Pier', 'public', { tags: ['calm', 'Tide Pools'] });
  const list = (who, d) => who.request('worlds.list', { tab: 'bright', ...d }), hidden = [attic, cellar];

  await t.test('private and unlisted worlds are seen by their owner and their builders only', async () => {
    for (const search of ['', 'secret', 'attic', 'cellar', 'ann', 'nobody']) {
      const eye = await s.client({ name: `Looks for ${search || 'all'}` });                   // one each, because nobody may ask this fast for long
      for (const tab of TABS) for (const tag of [undefined, 'town']) {
        const { cards } = await list(eye, { tab, search, ...(tag && { tag }) });
        for (const world of hidden) assert.ok(!cards.some(card => card.id === world.id), `${world.name} in ${tab} "${search}" ${tag}`);
        if (search === 'attic') assert.equal(cards.length, 0);
      }
      await eye.close();
    }
    assert.equal((await list(bob, { search: 'attic' })).total, 0, 'not even as a number');
    const seen = JSON.stringify(await bob.request('worlds.sky'));
    for (const world of hidden) assert.ok(!seen.includes(world.id) && !seen.includes(world.name), world.name);
    // A builder finds the world again, under Mine and in the sky, marked as somebody else's.
    k.worlds.setRole(attic.id, cleo.me.id, 'editor');
    const hers = (await cleo.request('worlds.sky')).lights.filter(l => l.id === attic.id);
    assert.deepEqual(hers.map(l => [l.builds, l.mine, l.closed]), [[true, undefined, 'private']]);
    assert.deepEqual((await list(cleo, { tab: 'mine' })).cards.map(x => [x.id, x.mine, x.role]), [[attic.id, false, 'editor']]);
    assert.equal((await list(cleo, { search: 'attic' })).total, 0, 'only there, never on the open shelves');
    k.worlds.setRole(attic.id, cleo.me.id, 'visitor');
    assert.ok(!JSON.stringify(await cleo.request('worlds.sky')).includes(attic.id));
    k.worlds.setRole(attic.id, cleo.me.id, 'editor');
    // For Ann they stay out of the open shelves, but they are hers.
    assert.equal((await list(ann, { search: 'attic' })).total, 0);
    assert.deepEqual(names(await list(ann, { tab: 'mine' })), ['Quiet Cellar', 'Secret Attic', 'Kiln Street']);
    const { lights } = await ann.request('worlds.sky'), light = lights.find(l => l.id === attic.id);
    assert.equal(light.closed, 'private');
    assert.equal(light.mine, true);
    assert.equal(lights.find(l => l.id === cellar.id).closed, 'unlisted');
    assert.equal(lights.filter(l => l.id === kiln.id).length, 1, 'one light per world');
  });

  await t.test('a world that closes its door is gone at once', async () => {
    assert.ok((await bob.request('worlds.sky')).lights.some(l => l.id === kiln.id));
    k.worlds.update(kiln.id, { visibility: 'private' });
    assert.ok(!(await bob.request('worlds.sky')).lights.some(l => l.id === kiln.id));
    assert.equal((await list(bob, { search: 'kiln' })).total, 0);
    k.worlds.update(kiln.id, { visibility: 'public' });
    assert.equal((await list(bob, { search: 'kiln' })).total, 1);
  });

  await t.test('somebody who was sent away does not see the door', async () => {
    k.worlds.setRole(maze.id, ann.me.id, 'banned');
    assert.equal((await list(ann, { search: 'mirror' })).total, 0);
    assert.ok(!(await ann.request('worlds.sky')).lights.some(l => l.id === maze.id));
    k.worlds.setRole(maze.id, ann.me.id, 'visitor');
  });

  await t.test('search, words and orders', async () => {
    assert.deepEqual(names(await list(cleo, { search: '  WARM   bricks ' })), ['Kiln Street']);
    assert.deepEqual(names(await list(cleo, { search: 'bob', sort: 'name' })), ['Abandoned Pier', 'Mirror Maze']);
    assert.deepEqual(names(await list(cleo, { search: 'puzzle' })), ['Mirror Maze']);
    assert.deepEqual(names(await list(cleo, { tag: 'calm', tab: 'new' })), ['Abandoned Pier', 'Kiln Street']);
    assert.deepEqual(names(await list(cleo, { tag: 'tide pools' })), ['Abandoned Pier']);
    assert.deepEqual(names(await list(cleo, { tag: 'cal' })), [], 'a word counts as a whole');
    assert.deepEqual(names(await list(cleo, { tab: 'new' })), ['Abandoned Pier', 'Mirror Maze', 'Kiln Street']);
    assert.deepEqual(names(await list(cleo, { tab: 'new', sort: 'name' })), ['Abandoned Pier', 'Kiln Street', 'Mirror Maze']);
    maze.glow = 0.9; pier.glow = 0.2; kiln.glow = 0.5;
    assert.deepEqual(names(await list(cleo, { tab: 'new', sort: 'glow' })), ['Mirror Maze', 'Kiln Street', 'Abandoned Pier']);
    kiln.visits = 9; pier.visits = 5; maze.visits = 1;
    assert.deepEqual(names(await list(cleo, { tab: 'new', sort: 'visits' })), ['Kiln Street', 'Abandoned Pier', 'Mirror Maze']);
    const bright = (await list(cleo, {})).cards.map(card => card.glow);
    assert.deepEqual(bright, [...bright].sort((a, b) => b - a));
    assert.equal(names(await list(cleo, {}))[0], 'Mirror Maze');
    await assert.rejects(list(cleo, { tab: 'everything' }));
    await assert.rejects(list(cleo, { sort: 'owner' }));
  });

  await t.test('liked, friends and the house', async () => {
    assert.equal((await list(cleo, { tab: 'liked' })).total, 0);
    await cleo.enter(pier.id);
    await cleo.request('worlds.like', { world: pier.id, on: true });
    await cleo.enter(maze.id);
    await cleo.request('worlds.like', { world: maze.id, on: true });
    assert.deepEqual(names(await list(cleo, { tab: 'liked', sort: 'name' })), ['Abandoned Pier', 'Mirror Maze']);
    assert.deepEqual(names(await list(cleo, { tab: 'new', sort: 'likes' })).at(-1), 'Kiln Street');
    k.worlds.update(pier.id, { visibility: 'unlisted' });
    assert.deepEqual(names(await list(cleo, { tab: 'liked' })), ['Mirror Maze'], 'a like opens no closed door');
    k.worlds.update(pier.id, { visibility: 'public' });

    assert.equal((await list(ann, { tab: 'friends' })).total, 0);
    const real = k.tryUse;
    k.tryUse = name => (name === 'social' ? { friends: id => (id === ann.me.id ? [cleo.me.id, bob.me.id] : []) } : real.call(k, name));
    try {
      const there = await list(ann, { tab: 'friends' });
      assert.ok(names(there).includes('Mirror Maze') && names(there).includes('Overglass'));
      const light = (await ann.request('worlds.sky')).lights.find(l => l.id === maze.id);
      assert.deepEqual(light.friends, ['Cleo']);
      assert.equal(light.people, 1);
      await cleo.enter(attic.id);                                    // she may, but where she is remains hidden from the lists of others
      assert.ok(!names(await list(bob, { tab: 'friends' })).includes('Secret Attic'));
      assert.ok(!names(await list(ann, { tab: 'friends' })).includes('Secret Attic'));
    } finally { k.tryUse = real; }

    const house = await list(ann, { tab: 'house' });
    assert.ok(house.total >= 1 && house.cards.every(card => card.house && card.visibility === 'public'));
    const hub = (await ann.request('worlds.sky')).lights.find(l => l.hub);
    assert.equal(hub.name, 'Overglass');
    assert.ok(hub.house && hub.lit && hub.people >= 1);
  });

  await t.test('pages fit together without a gap', async () => {
    for (let i = 1; i <= 23; i++) await make(bob, `Lot ${i}`, 'public', { tags: ['lot'] });
    const whole = names(await list(ann, { tag: 'lot', sort: 'name' }));
    assert.deepEqual(whole, Array.from({ length: 23 }, (_, i) => `Lot ${i + 1}`), 'numbers in names count as numbers');
    const parts = [];
    for (let offset = 0; offset < 30; offset += 10) {
      const answer = await list(ann, { tag: 'lot', sort: 'name', offset, limit: 10 });
      assert.equal(answer.total, 23);
      parts.push(...names(answer));
    }
    assert.deepEqual(parts, whole);
    assert.equal((await list(ann, { tag: 'lot', offset: 500 })).cards.length, 0);
    await assert.rejects(list(ann, { limit: 1000 }));
  });

  await t.test('1500 worlds are answered quickly, and the sky holds no more than that', async () => {
    const real = k.worlds.list, extra = Array.from({ length: 1600 }, (_, i) => ({ ...kiln, id: `w_far${i}`, slug: `far-${i}`, name: `Far ${i}`, ownerId: `u_${i % 400}`, ownerName: `Wright ${i % 400}`, glow: (i % 50) / 60, created: i }));
    k.worlds.list = o => (o.owner ? real(o) : [...real(o), ...extra]);
    k.bus.emit('world:update', { world: kiln, patch: {} });
    try {
      await ann.request('worlds.sky');
      const t0 = performance.now(), { lights } = await ann.request('worlds.sky'), ms = performance.now() - t0;
      assert.equal(lights.length, 1500);
      assert.ok(lights.some(l => l.hub) && lights.some(l => l.id === attic.id), 'the city and your own worlds always have a place');
      assert.ok(ms < 150, `${ms.toFixed(1)} ms`);
      t.diagnostic(`sky of 1500: ${ms.toFixed(1)} ms, ${(JSON.stringify(lights).length / 1024).toFixed(0)} kB`);
    } finally { k.worlds.list = real; k.bus.emit('world:update', { world: kiln, patch: {} }); }
  });
});

test('worlds: a light keeps its place', () => {
  // Written down once. If these numbers change, every world of every player has moved: do not adapt the test, repair the layout.
  assert.deepEqual(placeOf('w_kiln', 'u_ann').map(Math.round), [761, 1086]);
  assert.deepEqual(placeOf('w_maze', 'u_bob').map(Math.round), [1558, -631]);
  assert.deepEqual(placeOf('w_house', null).map(Math.round), [493, 162]);

  const lights = Array.from({ length: 300 }, (_, i) => ({ id: `w_${i}`, owner: `u_${i % 60}`, name: `World ${i}`, glow: 0.4, lit: true }));
  const all = arrange(lights), turned = arrange([...lights].reverse().slice(40).map(l => ({ ...l, mine: true, people: 3 })));
  for (const l of turned.lights) { assert.equal(all.x[all.at.get(l.id)], turned.x[turned.at.get(l.id)]); assert.equal(all.y[all.at.get(l.id)], turned.y[turned.at.get(l.id)]); }
  // worlds of one wright stand together and hang on one another
  for (let i = 60; i < 300; i++) assert.ok(Math.hypot(all.x[i] - all.x[i % 60], all.y[i] - all.y[i % 60]) <= 300);
  assert.equal(all.lines.length / 2, 300 - 60);
  assert.equal(join([0, 1, 2], [0, 10, 5], [0, 0, 0], []).length, 4);
  // nobody stands on the city
  for (let i = 0; i < 2000; i++) { const [x, y] = placeOf(`w_${i}`, i % 5 ? `u_${i}` : null); assert.ok(Math.hypot(x, y) > 100, `${x} ${y}`); }
});

test('worlds: every light can be reached with the arrow keys', () => {
  const sky = arrange([{ id: 'hub', hub: true, house: true, lit: true, glow: 1 }, ...Array.from({ length: 260 }, (_, i) => ({ id: `w_${i}`, owner: `u_${i % 47}`, name: `World ${i}`, glow: 0.3, lit: true }))]);
  const seen = new Set([0]), open = [0];
  while (open.length) {
    const i = open.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = nextLight(sky, i, sky.x[i], sky.y[i], dx, dy); if (j >= 0 && !seen.has(j)) { seen.add(j); open.push(j); } }
  }
  assert.ok(seen.size >= sky.n * 0.97, `${seen.size} of ${sky.n} by hopping; the rest by gliding, which stops at the nearest light`);
});
