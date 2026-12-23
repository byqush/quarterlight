// A friend may keep to themselves where they are. Then no card, no light and no list of the atlas may tell it either.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../../../tools/testkit.mjs';

test('worlds: the place of a friend is only told to those who may know it', async t => {
  const s = await server({ only: ['core', 'accounts', 'social', 'worlds'] });
  t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' });
  await ann.enter('overglass');
  await bob.enter('overglass');
  await ann.request('social.friend.ask', { to: bob.me.id });
  await bob.request('social.friend.answer', { from: ann.me.id, yes: true });
  await bob.enter('night-bus');

  const seen = async () => {
    const { card } = await ann.request('worlds.card', { world: 'night-bus' }), { cards } = await ann.request('worlds.list', { tab: 'friends' });
    const sky = await ann.request('worlds.sky', {});
    return { card: card.friends, shelf: cards.map(c => c.slug), people: card.people, sky: JSON.stringify(sky).includes('Bob') || (sky.friends ?? []).length > 0 };
  };
  const open = await seen();
  assert.deepEqual(open.card, ['Bob']);
  assert.deepEqual(open.shelf, ['night-bus']);
  assert.equal(open.sky, true);

  await bob.request('social.share', { on: false });
  const shut = await seen();
  assert.deepEqual(shut.card, []);
  assert.deepEqual(shut.shelf, []);
  assert.equal(shut.sky, false);
  assert.equal(shut.people, 1);                         // that somebody is there is no secret, only who
});
