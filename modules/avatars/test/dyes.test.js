import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../../../tools/testkit.mjs';
import { potOf, POTS } from '../shared/dyes.js';

let s, ann, bob, k, me, him, coat;
const until = async (fn, ms = 2000) => { for (const end = Date.now() + ms; Date.now() < end;) { if (fn()) return; await new Promise(r => setTimeout(r, 15)); } assert.ok(fn(), 'did not happen in time'); };
const held = finish => k.inventory.count(me.id, potOf(finish));
const dyes = [];

before(async () => {
  s = await server({ only: ['core', 'avatars'] });
  k = s.kernel;
  k.reg.items.addAll([{ id: 'avatars:test-coat', kind: 'wearable', slot: 'back', title: 'Test coat', blurb: 'For tests.', rarity: 'common', price: 40, tradable: true, stack: 1, data: { colors: ['#112233', '#445566'] } }]);
  k.bus.on('avatars:dye', e => dyes.push(e));
  ann = await s.client({ name: 'Ann' });
  bob = await s.client({ name: 'Bob' });
  await ann.enter('overglass');
  await bob.enter('overglass');
  me = k.users.byName('Ann'); him = k.users.byName('Bob');
  await until(() => k.inventory.count(me.id, 'avatars:hand-lantern'));
  coat = k.inventory.add(me.id, 'avatars:test-coat', 1);
  await ann.request('avatars.dress', { clothes: { back: coat.id } });
});
after(() => s.stop());

test('colours are free and a second player sees them', async () => {
  const seen = bob.next('player.update', m => m.patch?.avatar?.worn?.back?.c?.[0] === '#ff7a3d').catch(() => null), coins = k.wallet.balance(me.id);
  const { stack } = await ann.request('avatars.dye', { stack: coat.id, colors: ['#FF7A3D', '#38d6c4'] });
  assert.deepEqual(stack.meta, { dye: ['#ff7a3d', '#38d6c4'] });
  assert.equal(k.wallet.balance(me.id), coins);
  await until(() => me.avatar.worn.back.c[0] === '#ff7a3d');
  assert.ok(await seen, 'Bob heard nothing of it');
  assert.deepEqual(dyes.at(-1), { userId: me.id, itemId: 'avatars:test-coat', stack: coat.id, finish: 'plain' });
});

test('a finish without a pot is refused and changes nothing', async () => {
  const old = structuredClone(k.inventory.get(coat.id).meta);
  await assert.rejects(ann.request('avatars.dye', { stack: coat.id, colors: ['#000000', '#000000'], finish: 'glow' }), /need a pot of neon glow/);
  assert.deepEqual(k.inventory.get(coat.id).meta, old);
  await assert.rejects(ann.request('avatars.dye', { stack: coat.id, colors: [], finish: 'gold' }));
});

test('two requests at once spend one pot for one finish', async () => {
  k.inventory.add(me.id, potOf('chrome'), 2);
  await Promise.all([1, 2].map(() => ann.request('avatars.dye', { stack: coat.id, colors: ['#ff7a3d', '#38d6c4'], finish: 'chrome' })));
  assert.equal(held('chrome'), 1);
  assert.equal(k.inventory.get(coat.id).meta.finish, 'chrome');
});

test('one pot is never enough for two things', async () => {
  const other = k.inventory.add(me.id, 'avatars:test-coat', 1), third = k.inventory.add(me.id, 'avatars:test-coat', 1);
  const done = await Promise.allSettled([other, third].map(t => ann.request('avatars.dye', { stack: t.id, colors: [], finish: 'chrome' })));
  assert.deepEqual(done.map(d => d.status).sort(), ['fulfilled', 'rejected']);
  assert.equal(held('chrome'), 0);
  assert.equal([other, third].filter(t => k.inventory.get(t.id).meta?.finish === 'chrome').length, 1);
});

test('new colours keep the finish and cost no pot; back to plain leaves nothing behind', async () => {
  const spare = k.inventory.list(me.id).find(x => x.item === 'avatars:test-coat' && x.id !== coat.id && x.meta?.finish === 'chrome');
  await ann.request('avatars.dye', { stack: spare.id, colors: ['#ffffff'] });
  assert.deepEqual(k.inventory.get(spare.id).meta, { dye: ['#ffffff', '#445566'], finish: 'chrome' });
  await ann.request('avatars.dye', { stack: spare.id, colors: ['#112233', '#445566'], finish: 'plain' });
  assert.equal(k.inventory.get(spare.id).meta ?? null, null);
});

test('colours and finish go along when the thing changes hands', async () => {
  k.inventory.unequip(me.id, 'back');
  k.inventory.move(coat.id, him.id);
  const mine = k.inventory.list(him.id).find(x => x.item === 'avatars:test-coat');
  await bob.request('avatars.dress', { clothes: { back: mine.id } });
  await until(() => him.avatar?.worn?.back);
  assert.deepEqual(him.avatar.worn.back, { id: 'avatars:test-coat', c: ['#ff7a3d', '#38d6c4'], f: 'chrome' });
  await assert.rejects(ann.request('avatars.dye', { stack: mine.id, colors: ['#000000'] }), /wardrobe/);
});

test('a pot costs what it says, and only with enough coins', async () => {
  const { price } = POTS.find(p => p.id === potOf('velvet')), coins = k.wallet.balance(me.id);
  await assert.rejects(ann.request('avatars.pot', { finish: 'velvet', price: 1 }), /price is/);
  await assert.rejects(ann.request('avatars.pot', { finish: 'plain', price: 1 }), /Nobody sells/);
  if (coins < price) k.wallet.grant(me.id, price, 'test');
  const before = k.wallet.balance(me.id);
  await ann.request('avatars.pot', { finish: 'velvet', price });
  assert.equal(k.wallet.balance(me.id), before - price);
  assert.equal(held('velvet'), 1);
  k.wallet.spend(me.id, k.wallet.balance(me.id), 'test');
  await assert.rejects(ann.request('avatars.pot', { finish: 'velvet', price }), /costs 30 coins/);
  assert.equal(held('velvet'), 1);
});
