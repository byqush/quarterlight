// The card of a person: what it tells, and above all what it does not. Owner: W09.2.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';

let s, k, ann, bob;
const friends = new Set();                 // the social module is played by this test: `a b` when they are friends
const cardOf = async (viewer, id) => (await viewer.request('accounts.card', { id })).card;
const make = (owner, name, visibility) => k.worlds.create({ name, template: 'core:void', ownerId: owner.me.id, visibility });

before(async () => {
  s = await server({ only: ['core', 'accounts'] });
  k = s.kernel;
  k.provide('social', {
    friends: id => [...friends].filter(pair => pair.split(' ').includes(id)).map(pair => pair.split(' ').find(x => x !== id)),
    row: id => (id === ann.me.id ? { id: 'r1', name: 'Night Shift', tag: 'NITE', color: '#38d6c4', secret: 'plans' } : null),
  });
  ann = await s.client({ name: 'Ann' });
  bob = await s.client({ name: 'Bob' });
  await bob.enter('overglass');
});
after(() => s?.stop());

test('a card shows what somebody tells about themselves, and nothing private', async () => {
  await ann.request('me.update', { bio: 'I build stairs.' });
  const card = await cardOf(bob, ann.me.id);
  assert.equal(card.name, 'Ann');
  assert.equal(card.bio, 'I build stairs.');
  assert.equal(card.since, k.users.get(ann.me.id).created);
  // Soon after she came she also gets the badge for her Row. It does not count here: social is only played by this test, and badges of modules that do not run are hidden.
  const shown = k.tryUse('accounts').badges(ann.me.id).filter(b => !k.reg.kind('badges').get(b.id).needs);
  assert.deepEqual(card.badges, { pins: [], count: shown.length }, 'pins are chosen by their owner, the number is the true one');
  assert.deepEqual(card.row, { id: 'r1', name: 'Night Shift', tag: 'NITE', color: '#38d6c4' });
  assert.equal(card.quarters, null);
  assert.deepEqual(Object.keys(card).sort(), ['avatar', 'badges', 'bio', 'blocked', 'color', 'id', 'initials', 'name', 'online', 'quarters', 'role', 'row', 'since', 'world', 'worldCount', 'worldId', 'worlds']);
});

test('only public worlds, the brightest first and six at most', async () => {
  const hidden = [await make(ann, 'Secret Cellar', 'private'), await make(ann, 'Back Door', 'unlisted')];
  let card = await cardOf(bob, ann.me.id);
  assert.deepEqual([card.worlds, card.worldCount], [[], 0]);
  assert.deepEqual((await cardOf(ann, ann.me.id)).worlds, [], 'your own card shows what others see');

  const open = [];
  for (let i = 1; i <= 7; i++) open.push(await make(ann, `Stairs ${i}`, 'public'));
  await bob.enter(open[4].id);
  card = await cardOf(bob, ann.me.id);
  assert.equal(card.worlds.length, 6);
  assert.equal(card.worldCount, 7);
  assert.equal(card.worlds[0].id, open[4].id, 'the visited one burns brightest');
  assert.ok(card.worlds[0].glow > 0 && card.worlds[0].visits === 1);
  assert.deepEqual(Object.keys(card.worlds[0]).sort(), ['glow', 'id', 'name', 'visits']);
  for (const w of hidden) assert.ok(!JSON.stringify(card).includes(w.id) && !JSON.stringify(card).includes(w.name));

  k.worlds.update(open[4].id, { visibility: 'private' });
  assert.ok(!JSON.stringify(await cardOf(bob, ann.me.id)).includes(open[4].id), 'a world that was taken back is gone at once');
  await bob.enter('overglass');
});

test('where somebody is: everyone, friends, nobody', async () => {
  await ann.enter('overglass');
  const city = k.worlds.bySlug('overglass'), hub = { id: city.id, name: city.name }, circle = where => ann.request('accounts.privacy', { patch: { where } });
  const seen = async () => { const c = await cardOf(bob, ann.me.id); assert.equal(c.worldId, c.world?.id ?? null); return c.world; };

  assert.deepEqual(await seen(), hub);
  await circle('friends');
  assert.equal(await seen(), null);
  friends.add(`${ann.me.id} ${bob.me.id}`);
  assert.deepEqual(await seen(), hub, 'a friend may know');
  await circle('nobody');
  assert.equal(await seen(), null);
  assert.deepEqual((await cardOf(ann, ann.me.id)).world, hub, 'you always know where you are');
  friends.clear();
  await circle('everyone');
});

test('a private or unlisted place is never told, whatever the circle', async () => {
  for (const visibility of ['private', 'unlisted']) {
    const world = await make(ann, `Quiet ${visibility}`, visibility);
    await ann.enter(world.id);
    const card = await cardOf(bob, ann.me.id);
    assert.equal(card.online, true);
    assert.equal(card.world, null);
    assert.equal(card.worldId, null);
    assert.ok(!JSON.stringify(card).includes(world.id));
  }
  await ann.enter('overglass');
});

test('somebody who is blocked gets the card of a person who hides the place, not a hint', async () => {
  await ann.request('accounts.privacy', { patch: { where: 'nobody' } });
  const hiding = await cardOf(bob, ann.me.id);
  await ann.request('accounts.privacy', { patch: { where: 'everyone' } });
  await ann.request('accounts.block', { id: bob.me.id, on: true });
  assert.deepEqual(await cardOf(bob, ann.me.id), hiding);
  assert.equal((await cardOf(ann, bob.me.id)).blocked, true, 'your own block is yours to see');
  await ann.request('accounts.block', { id: bob.me.id, on: false });
  assert.equal((await cardOf(ann, bob.me.id)).blocked, false);
});

test('people who are not here have a card too, unknown ones get a sentence', async () => {
  const cat = await s.client({ name: 'Cat of Twenty Chars', password: 'a long password' }), { id } = cat.me;
  await cat.close();
  for (let i = 0; i < 40 && k.users.isOnline(id); i++) await sleep(25);
  const card = await cardOf(bob, id);
  assert.deepEqual([card.name, card.online, card.world, card.bio, card.worlds], ['Cat of Twenty Chars', false, null, '', []]);
  await assert.rejects(cardOf(bob, 'u_nobody'), /no longer here/);
  await assert.rejects(bob.request('accounts.card', { id: 7 }));
});

test('a deleted account takes its card and its worlds along', async () => {
  const eve = await s.client({ name: 'Eve' }), { id } = eve.me, world = await make(eve, 'Short Stay', 'public');
  assert.equal((await cardOf(bob, id)).worlds[0].id, world.id);
  await eve.http('POST', '/api/account/delete', { name: 'Eve' });
  await assert.rejects(cardOf(bob, id), /no longer here/);
  assert.equal(k.worlds.get(world.id), null);
});

test('a new name reaches the others at once, refusals are sentences and change nothing', async () => {
  bob.clear();
  await ann.request('me.update', { name: 'Marigold' });
  const news = await bob.next('player.update', d => d.id === ann.me.id && d.patch.name);
  assert.equal(news.patch.name, 'Marigold');
  assert.equal((await cardOf(bob, ann.me.id)).name, 'Marigold');
  await assert.rejects(ann.request('me.update', { name: 'Bob' }), /already/);
  await assert.rejects(ann.request('me.update', { initials: 'IDA' }), /initials/i);
  await assert.rejects(ann.request('me.update', { name: 'A' }), /2 to 20/);
  assert.equal((await cardOf(bob, ann.me.id)).name, 'Marigold');
});

test('another squad that fails or is missing does not take the card with it', async () => {
  k.provide('hunt', { quarters: () => ['nerve', 'craft'] });
  assert.equal((await cardOf(bob, ann.me.id)).quarters, 2, 'how many, never which');
  const { row } = k.tryUse('social');
  k.tryUse('social').row = () => { throw new Error('out of order'); };
  const card = await cardOf(bob, ann.me.id);
  assert.equal(card.row, null);
  assert.equal(card.name, 'Marigold');
  k.tryUse('social').row = row;
});
