import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../../../tools/testkit.mjs';
import { cleanLook, SLOTS } from '../shared/closet.js';
import { forSale } from '../shared/mirror.js';

let s, ann, bob, k, me, him;
const until = async (fn, ms = 2000) => { for (const end = Date.now() + ms; Date.now() < end;) { if (fn()) return; await new Promise(r => setTimeout(r, 15)); } assert.ok(fn(), 'did not happen in time'); };
const bagOf = (id, item) => k.inventory.list(id).find(x => x.item === item);
const thing = (id, slot, price, more = {}) => ({ id: `avatars:test-${id}`, kind: 'wearable', slot, title: `Test ${id}`, blurb: 'For tests.', rarity: 'common', price, tradable: true, stack: 1, data: { colors: ['#112233', '#445566'] }, ...more });

before(async () => {
  s = await server({ only: ['core', 'avatars'] });
  k = s.kernel;
  k.reg.items.addAll([thing('boots', 'shoes', 40), thing('gloves', 'hands', 25), thing('only-one', 'back', 90, { rarity: 'unique' }), thing('prize', 'back', 90, { kind: 'artifact', slot: 'held' }),
    { id: 'avatars:test-ore', kind: 'material', title: 'Test ore', rarity: 'common', price: 5, stack: 20 }]);
  ann = await s.client({ name: 'Ann' });
  bob = await s.client({ name: 'Bob' });
  await ann.enter('overglass');
  await bob.enter('overglass');
  me = k.users.byName('Ann'); him = k.users.byName('Bob');
  await until(() => bagOf(me.id, 'avatars:lamp-cap') && bagOf(him.id, 'avatars:lamp-cap'));
});
after(() => s.stop());

test('cleanLook keeps plain parts and nothing else', () => {
  assert.equal(cleanLook(null), null);
  assert.equal(cleanLook({ worn: { hat: { id: 'x' } } }), null);
  const look = cleanLook({ kind: 'cat', skin: 'red', height: 99, worn: { hat: 1 }, evil: 'x', hair: { style: 'bob', color: '#AABBCC' } });
  assert.deepEqual([look.kind, look.skin, look.height, look.worn, look.evil, look.hair.color], ['cat', undefined, 1.2, undefined, undefined, '#aabbcc']);
});

test('everybody starts with the starter things, once', async () => {
  await ann.enter('overglass');
  assert.equal(k.inventory.count(me.id, 'avatars:lamp-cap'), 1);
});

test('clothes reach the look, survive a new look and cannot be invented', async () => {
  const cap = bagOf(me.id, 'avatars:lamp-cap');
  const { avatar } = await ann.request('avatars.dress', { look: { kind: 'human', skin: '#dba476' }, clothes: { hat: cap.id } });
  assert.equal(avatar.worn.hat.id, 'avatars:lamp-cap');
  await until(() => me.avatar?.worn?.hat);
  await ann.request('me.update', { avatar: { kind: 'robot', worn: { back: { id: 'avatars:nothing', c: [] } } } });
  assert.equal(me.avatar.kind, 'robot');
  assert.deepEqual(Object.keys(me.avatar.worn), ['hat']);
  k.inventory.unequip(me.id, 'hat');
  await until(() => !me.avatar.worn.hat);
  assert.equal(me.avatar.kind, 'robot');
});

test('a forged worn in avatars.dress is dropped as well', async () => {
  const { avatar } = await ann.request('avatars.dress', { look: { kind: 'human', worn: { hat: { id: 'avatars:lamp-cap', c: ['#ffffff'] }, back: { id: 'avatars:test-only-one', c: [] } } } });
  assert.deepEqual(avatar.worn, {});
  assert.deepEqual(me.avatar.worn, {});
});

test('only own things, only where they belong', async () => {
  const cap = bagOf(me.id, 'avatars:lamp-cap'), foreign = bagOf(him.id, 'avatars:lamp-cap');
  await assert.rejects(ann.request('avatars.dress', { clothes: { shoes: cap.id } }), /does not go there/);
  await assert.rejects(ann.request('avatars.dress', { clothes: { hat: 'i_nobody' } }), /wardrobe/);
  await assert.rejects(ann.request('avatars.dress', { clothes: { hat: foreign.id } }), /wardrobe/);
  await assert.rejects(ann.request('avatars.dress', { clothes: { tail: cap.id } }), /no such place/);
  const ore = k.inventory.add(me.id, 'avatars:test-ore', 1);
  await assert.rejects(ann.request('avatars.dress', { clothes: { hat: ore.id } }), /wardrobe/);
  assert.deepEqual(k.inventory.equipped(me.id), {});
  assert.deepEqual(k.inventory.equipped(him.id), {});
});

test('one bad piece leaves everything as it was', async () => {
  const cap = bagOf(me.id, 'avatars:lamp-cap'), before = structuredClone(me.avatar);
  await assert.rejects(ann.request('avatars.dress', { look: { kind: 'golem' }, clothes: { hat: cap.id, shoes: cap.id } }), /does not go there/);
  assert.deepEqual(k.inventory.equipped(me.id), {});
  assert.deepEqual(me.avatar, before);
});

test('buying takes the true price or nothing', async () => {
  const buy = (item, price) => ann.request('avatars.buy', { item, price });
  await assert.rejects(buy('avatars:lamp-cap', 1), /not for sale/);
  await assert.rejects(buy('avatars:test-ore', 5), /not for sale/);
  await assert.rejects(buy('avatars:test-only-one', 90), /not for sale/);
  await assert.rejects(buy('avatars:test-prize', 90), /not for sale/);
  await assert.rejects(buy('avatars:test-nowhere', 90), /not for sale/);
  const spare = k.wallet.balance(me.id);
  if (spare) k.wallet.spend(me.id, spare, 'test');
  await assert.rejects(buy('avatars:test-boots', 1), /The price is 40 coins now/);
  await assert.rejects(buy('avatars:test-boots', 40), /costs 40 coins and you have 0/);
  assert.equal(k.inventory.count(me.id, 'avatars:test-boots'), 0);
  k.wallet.grant(me.id, 100, 'test');
  const { stack } = await buy('avatars:test-boots', 40);
  assert.equal(stack.item, 'avatars:test-boots');
  assert.equal(k.wallet.balance(me.id), 60);
  await assert.rejects(buy('avatars:test-boots', 40), /already own/);
  assert.equal(k.wallet.balance(me.id), 60);
  const { avatar } = await ann.request('avatars.dress', { clothes: { shoes: stack.id } });
  assert.deepEqual(avatar.worn.shoes, { id: 'avatars:test-boots', c: ['#112233', '#445566'], f: null });
});

test('two clicks at the same moment buy one pair', async () => {
  const twice = await Promise.allSettled([1, 2].map(() => ann.request('avatars.buy', { item: 'avatars:test-gloves', price: 25 })));
  assert.deepEqual(twice.map(r => r.status).sort(), ['fulfilled', 'rejected']);
  assert.equal(k.inventory.count(me.id, 'avatars:test-gloves'), 1);
  assert.equal(k.wallet.balance(me.id), 35);
});

test('what is given away is no longer worn', async () => {
  const boots = bagOf(me.id, 'avatars:test-boots');
  k.inventory.move(boots.id, him.id);
  await until(() => !me.avatar.worn.shoes);
  await assert.rejects(ann.request('avatars.dress', { clothes: { shoes: boots.id } }), /wardrobe/);
});

test('what the wardrobe sells', () => {
  const def = thing('x', 'hat', 10);
  assert.equal(forSale(def), true);
  assert.equal(forSale({ ...def, price: 0 }), false);
  assert.equal(forSale({ ...def, data: { ...def.data, starter: true } }), false);
  assert.equal(forSale({ ...def, slot: 'pocket' }), false);
  assert.equal(forSale(null), false);
  assert.equal(SLOTS.length, 10);
});

test('a first look is put together before everybody\'s eyes, later ones are not', async () => {
  const cleo = await s.client({ name: 'Cleo' });
  await cleo.enter('overglass');
  const { id } = k.users.byName('Cleo'), seen = bob.next('avatars.fresh', d => d.user === id, 2000);
  await cleo.request('avatars.dress', { look: { kind: 'robot' } });
  assert.deepEqual(await seen, { user: id });
  const again = bob.next('avatars.fresh', d => d.user === id, 300).then(() => true, () => false);
  await cleo.request('avatars.dress', { look: { kind: 'cat' } });
  assert.equal(await again, false);
});
