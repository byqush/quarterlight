// W07.1: making a world, the cabinet on the terrace, and the rules of the guest book.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../../../tools/testkit.mjs';
import { MOODS } from '../shared/moods.js';
import { MOST } from '../shared/messages.js';

const refused = (promise, text) => assert.rejects(promise, err => { assert.match(err.message, text); return true; });

test('worlds: the wish', async t => {
  const s = await server({ only: ['core', 'worlds'] });
  t.after(() => s.stop());
  const { kernel } = s, ann = await s.client({ name: 'Ann' });
  await ann.enter('overglass');
  const annId = kernel.users.byName('Ann').id;
  const wish = { name: 'A Place', template: 'core:void', seed: 1 };

  await t.test('only open lands are offered, with what the maker shows of them', async () => {
    const { templates, left } = await ann.request('worlds.templates', {});
    assert.ok(templates.length >= 8);
    assert.ok(templates.every(x => x.title && x.blurb && x.env && x.size.length === 3));
    assert.ok(!templates.some(x => x.id === 'hub:overglass' || x.id.startsWith('worlds:')));
    assert.equal(left, MOST.guestWorlds);
  });

  await t.test('the world that is built is the world that was shown', async () => {
    const mood = MOODS.find(m => m.id === 'embers');
    const { card } = await ann.request('worlds.create', { name: '  Ann\'s   Upstairs ', template: 'core:void', seed: 142875, blurb: 'Mind the gap.', env: mood.env, tags: ['calm', 'parkour'] });
    const world = kernel.worlds.get(card.id);
    assert.equal(world.name, 'Ann\'s Upstairs');
    assert.equal(world.template, 'core:void');
    assert.equal(world.seed, 142875);
    assert.equal(world.blurb, 'Mind the gap.');
    assert.deepEqual(world.tags, ['calm', 'parkour']);
    assert.equal(world.visibility, 'private');
    for (const [key, value] of Object.entries(mood.env)) assert.deepEqual(world.env[key], value, key);
    assert.equal(card.mine, true);
    assert.equal(card.sky.horizon, mood.env.horizon);
  });

  await t.test('without a mood the land keeps its own light', async () => {
    const own = (await ann.request('worlds.templates', {})).templates.find(x => x.id === 'core:void').env;
    const { card } = await ann.request('worlds.create', wish);
    for (const [key, value] of Object.entries(own)) assert.deepEqual(kernel.worlds.get(card.id).env[key], value, key);
  });

  await t.test('what cannot be built is refused in a sentence', async () => {
    const cat = await s.client({ name: 'Cat' });
    await refused(cat.request('worlds.create', { ...wish, template: 'hub:overglass' }), /does not exist/);
    await refused(cat.request('worlds.create', { ...wish, template: 'core:nowhere' }), /does not exist/);
    await refused(cat.request('worlds.create', { ...wish, seed: -1 }), /Seed must be between/);
    await refused(cat.request('worlds.create', { ...wish, seed: 1.5 }), /Seed must be a whole number/);
    await refused(cat.request('worlds.create', { ...wish, name: '   ' }), /Name must not be empty/);
    assert.equal(kernel.worlds.list({ owner: kernel.users.byName('Cat').id }).length, 0);
  });

  await t.test('names, descriptions and tags go through the filter', async () => {
    const eve = await s.client({ name: 'Eve' }), use = kernel.tryUse, asked = [];
    // Stands in for the accounts squad, whose filter has tests of its own.
    kernel.tryUse = name => (name === 'accounts' ? { clean(text) { asked.push(text); return /rude/.test(text) ? { ok: false, reason: 'That word stays outside.' } : { ok: true, text }; } } : use.call(kernel, name));
    try {
      await refused(eve.request('worlds.create', { ...wish, name: 'A rude name' }), /stays outside/);
      await refused(eve.request('worlds.create', { ...wish, blurb: 'rude' }), /stays outside/);
      await refused(eve.request('worlds.create', { ...wish, tags: ['rude'] }), /stays outside/);
    } finally { kernel.tryUse = use; }
    assert.ok(asked.length >= 3);
  });

  await t.test('nobody owns more than the limit, not even by asking twice at once', async () => {
    while (kernel.worlds.list({ owner: annId }).length < MOST.guestWorlds - 1) await kernel.worlds.create({ name: 'Filler', template: 'core:void', ownerId: annId });
    const both = await Promise.allSettled([ann.request('worlds.create', wish), ann.request('worlds.create', wish)]);
    assert.deepEqual(both.map(r => r.status).sort(), ['fulfilled', 'rejected']);
    assert.match(both.find(r => r.status === 'rejected').reason.message, /still being built|worlds already/);
    assert.equal((await ann.request('worlds.templates', {})).left, 0);
    await refused(ann.request('worlds.create', wish), /You own 12 worlds already/);
    assert.equal(kernel.worlds.list({ owner: annId }).length, MOST.guestWorlds);
  });

  await t.test('the cabinet stands at its mark and is not saved', async () => {
    const room = kernel.rooms.ofUser(annId), [mark] = room.world.marks['create-door'], found = room.props.all('worlds:wish');
    assert.equal(found.length, 1);
    assert.deepEqual([found[0].x, found[0].y, found[0].z], [mark.x, mark.y, mark.z]);
    assert.equal(found[0].yaw, mark.data.yaw);
    assert.ok(!JSON.stringify(kernel.db.get('SELECT props FROM world_props WHERE world_id = ?', room.world.id) ?? '').includes('worlds:wish'));
  });
});

test('worlds: the rules of the guest book', async t => {
  const s = await server({ only: ['core', 'worlds'] });
  t.after(() => s.stop());
  const { kernel } = s, ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' });
  await ann.enter('overglass');
  const { card } = await ann.request('worlds.create', { name: 'Yard', template: 'core:void', seed: 1 }), world = card.id;
  kernel.worlds.update(world, { visibility: 'public' });
  const read = (who, before) => who.request('worlds.book', before ? { world, before } : { world });

  await t.test('every reason comes with the book', async () => {
    assert.match((await read(bob)).may, /have been here/);
    assert.equal((await read(ann)).may, '');
    await bob.enter(world);
    assert.equal((await read(bob)).may, '');
    for (let i = 0; i < MOST.entries; i++) await bob.request('worlds.sign', { world, text: `Line ${i}` });
    assert.match((await read(bob)).may, /Cross one out/);
    await refused(bob.request('worlds.sign', { world, text: 'One more' }), /Cross one out/);
  });

  await t.test('the writer and the owner can cross out, others cannot', async () => {
    const { entry } = await ann.request('worlds.sign', { world, text: 'From the owner' });
    await refused(bob.request('worlds.unsign', { world, entry: entry.id }), /your own/);
    const mine = (await read(bob)).entries.find(e => e.mine);
    await bob.request('worlds.unsign', { world, entry: mine.id });
    assert.equal((await read(bob)).may, '');
    const other = (await read(ann)).entries.find(e => !e.mine);
    await ann.request('worlds.unsign', { world, entry: other.id });
    assert.equal((await read(ann)).entries.length, 2);
  });

  await t.test('a long book is turned page by page, newest first, nothing twice', async () => {
    for (let i = 0; i < 45; i++) kernel.db.run('INSERT INTO worlds_book VALUES (?, ?, ?, ?, ?)', `g_old${i}`, world, 'u_gone', `Old ${i}`, 1000 + i);
    const seen = [];
    for (let before = null, pages = 0; pages < 5; pages++) {
      const page = await read(ann, before);
      seen.push(...page.entries);
      before = page.more;
      if (!before) break;
    }
    assert.equal(seen.length, 47);
    assert.equal(new Set(seen.map(e => e.id)).size, 47);
    assert.ok(seen.every((e, i) => i === 0 || e.at <= seen[i - 1].at));
    assert.equal(seen.at(-1).name, 'Somebody');
  });
});
