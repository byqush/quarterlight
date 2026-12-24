// "Come and build with me": the service other modules bring people in with, and a visitor who asks the owner whether they may build.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../../../tools/testkit.mjs';
import { TELL } from '../shared/messages.js';

const refused = (promise, text) => assert.rejects(promise, err => { assert.match(err.message, text); return true; });

test('worlds: bringing people in and building together', async t => {
  const s = await server({ only: ['core', 'worlds'] });
  t.after(() => s.stop());
  let blocks = [];
  s.kernel.provide('accounts', { blocked: (a, b) => blocks.some(p => p.includes(a) && p.includes(b)) });
  const { kernel } = s, worlds = kernel.use('worlds'), people = {};
  for (const name of ['Ann', 'Bob', 'Vic']) await (people[name] = await s.client({ name })).enter('overglass');
  const { Ann: ann, Bob: bob, Vic: vic } = people, A = ann.me.id, B = bob.me.id, V = vic.me.id;
  const { card: { id } } = await ann.request('worlds.create', { name: 'Open Yard', template: 'core:studio', seed: 7 });
  await ann.enter(id);

  await t.test('bring() says who may bring whom, and does nothing else', async () => {
    assert.equal(worlds.bring(id, A, B), null);
    assert.match(worlds.bring(id, V, B), /not here, or it is private/);              // a stranger does not even learn its name
    assert.match(worlds.bring('nowhere', A, B), /not here/);
    kernel.worlds.setRole(id, V, 'editor');
    assert.equal(worlds.bring(id, V, B), null);
    blocks = [[V, B]];
    assert.match(worlds.bring(id, V, B), /cannot be reached/);
    blocks = [[A, B]];
    assert.match(worlds.bring(id, V, B), /cannot be reached/);                       // blocked by the owner counts as well
    blocks = [];
    kernel.worlds.setRole(id, V, 'visitor');
    kernel.worlds.setRole(id, B, 'banned');
    assert.match(worlds.bring(id, A, B), /Let them back in first/);
    kernel.worlds.setRole(id, B, 'visitor');
    kernel.worlds.update(id, { visibility: 'public' });
    assert.equal(worlds.bring(id, V, B), null);                                      // everybody may come
    kernel.worlds.update(id, { visibility: 'private' });
    assert.equal(bob.next && kernel.rooms.ofUser(B).world.slug, 'overglass');
  });

  await t.test('call() sends the card that opens a private world', async () => {
    assert.throws(() => worlds.call(id, V, B), /not here, or it is private/);
    worlds.call(id, A, B);
    assert.throws(() => worlds.call(id, A, B), /have asked Bob already/);
    const card = await bob.next(TELL.called), arrived = bob.next('world.enter', d => d.world.id === id);
    await bob.request('worlds.answer', { call: card.call, yes: true });
    await arrived;
    assert.throws(() => worlds.call(id, A, B), /is in Open Yard already/);
    assert.equal((await bob.request('worlds.card', { world: id })).card.name, 'Open Yard');        // whoever was let in may read its page, like it and sign the book
    await bob.request('worlds.like', { world: id, on: true });
    await refused(vic.request('worlds.card', { world: id }), /private/);
  });

  await t.test('a visitor asks, the owner says not now, then yes', async () => {
    await refused(vic.request('worlds.ask', { world: id }), /private/);
    await refused(ann.request('worlds.ask', { world: id }), /already/);
    kernel.worlds.update(id, { rules: { build: 'none' } });
    await refused(bob.request('worlds.ask', { world: id }), /switched that off/);
    kernel.worlds.update(id, { rules: { build: 'owner' } });

    await bob.request('worlds.ask', { world: id });
    const first = await ann.next(TELL.asked, d => !d.off);
    assert.equal(first.from.name, 'Bob');
    await refused(bob.request('worlds.ask', { world: id }), /has your question/);
    await refused(bob.request('worlds.grant', { ask: first.ask, yes: true }), /over/);           // nobody says yes to themselves
    await ann.request('worlds.grant', { ask: first.ask, yes: false });
    await bob.next('notice', n => /not now/.test(n.text));
    assert.equal(kernel.worlds.role(B, id), 'visitor');
    await refused(bob.request('worlds.ask', { world: id }), /just asked/);

    await kernel.rooms.send(V, id);
    await vic.request('worlds.ask', { world: id });
    const second = await ann.next(TELL.asked, d => !d.off && d.ask !== first.ask);
    await ann.request('worlds.grant', { ask: second.ask, yes: true });
    assert.equal((await vic.next(TELL.welcomed)).here, true);
    assert.equal(kernel.worlds.can(kernel.users.get(V), kernel.worlds.get(id), 'build'), true);
    assert.equal(kernel.rooms.playerOf(V)._extra.worldsBuilder, true);
    await ann.request('worlds.role', { world: id, who: V, role: 'visitor' });
    assert.equal(kernel.rooms.playerOf(V)._extra.worldsBuilder, undefined);
  });

  await t.test('a call is over when somebody finds the way without it', async () => {
    const dan = await s.client({ name: 'Dan' });
    await dan.enter('overglass');
    worlds.call(id, A, dan.me.id);
    const open = await dan.next(TELL.called, d => !d.off);
    await kernel.rooms.send(dan.me.id, id);
    await dan.next(TELL.called, d => d.off && d.call === open.call);
    await refused(dan.request('worlds.answer', { call: open.call, yes: true }), /over/);
  });

  await t.test('a question ends when one of the two leaves', async () => {
    const sue = await s.client({ name: 'Sue' });
    await sue.enter('overglass');
    await kernel.rooms.send(sue.me.id, id);
    await sue.request('worlds.ask', { world: id });
    const open = await ann.next(TELL.asked, d => !d.off);
    await sue.enter('overglass');
    await ann.next(TELL.asked, d => d.off && d.ask === open.ask);
    await refused(ann.request('worlds.grant', { ask: open.ask, yes: true }), /over/);
  });
});
