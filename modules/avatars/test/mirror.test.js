// Saved outfits, and the mirror in the city.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../../../tools/testkit.mjs';
import { OUTFITS } from '../shared/mirror.js';

let s, k, ann, bob, me;
const until = async (fn, ms = 2000) => { for (const end = Date.now() + ms; Date.now() < end;) { if (fn()) return; await new Promise(r => setTimeout(r, 15)); } assert.ok(fn(), 'did not happen in time'); };
const own = item => k.inventory.list(me.id).filter(x => x.item === item);
const dress = d => ann.request('avatars.dress', d);

before(async () => {
  s = await server({ only: ['core', 'avatars'] });
  k = s.kernel;
  k.reg.items.add({ id: 'avatars:test-boots', kind: 'wearable', slot: 'shoes', title: 'Test boots', rarity: 'common', price: 40, stack: 1, data: { colors: ['#112233'] } });
  ann = await s.client({ name: 'Ann' });
  bob = await s.client({ name: 'Bob' });
  await ann.enter('overglass');
  me = k.users.byName('Ann');
  await until(() => own('avatars:lamp-cap').length);
});
after(() => s.stop());

test('six empty places at first', async () => {
  const { outfits } = await ann.request('avatars.outfits', {});
  assert.deepEqual(outfits, Array(OUTFITS).fill(null));
});

test('an outfit brings back the look and the clothes, and takes off the rest', async () => {
  const cap = own('avatars:lamp-cap')[0], scarf = own('avatars:coin-scarf')[0], boots = k.inventory.add(me.id, 'avatars:test-boots', 1);
  await dress({ look: { kind: 'cat', skin: '#e79a4b' }, clothes: { hat: cap.id, shoes: boots.id } });
  const saved = await ann.request('avatars.outfit.save', { slot: 2, name: 'Night shift' });
  assert.equal(saved.outfits[2].name, 'Night shift');
  assert.deepEqual(Object.keys(saved.outfits[2].look.worn).sort(), ['hat', 'shoes']);
  await dress({ look: { kind: 'robot' }, clothes: { hat: '', shoes: '', neck: scarf.id } });
  const { avatar, missing, outfits } = await ann.request('avatars.outfit.wear', { slot: 2 });
  assert.equal(outfits.length, OUTFITS);
  assert.deepEqual(missing, []);
  assert.equal(avatar.kind, 'cat');
  assert.deepEqual(Object.keys(avatar.worn).sort(), ['hat', 'shoes']);
  assert.deepEqual(Object.keys(k.inventory.equipped(me.id)).sort(), ['hat', 'shoes']);
});

test('dyes made later show in the saved outfit', async () => {
  k.inventory.setMeta(own('avatars:test-boots')[0].id, { dye: ['#abcdef'] });
  const { outfits } = await ann.request('avatars.outfits', {});
  assert.deepEqual(outfits[2].look.worn.shoes.c, ['#abcdef']);
});

test('what was sold is skipped and named, a second one of its kind takes its place', async () => {
  k.inventory.remove(me.id, 'avatars:test-boots', 1);
  let answer = await ann.request('avatars.outfit.wear', { slot: 2 });
  assert.deepEqual(answer.missing, ['Test boots']);
  assert.deepEqual(answer.outfits[2].missing, ['Test boots']);
  assert.deepEqual(Object.keys(answer.avatar.worn), ['hat']);
  k.inventory.add(me.id, 'avatars:test-boots', 1);
  answer = await ann.request('avatars.outfit.wear', { slot: 2 });
  assert.deepEqual(answer.missing, []);
  assert.deepEqual(Object.keys(answer.avatar.worn).sort(), ['hat', 'shoes']);
});

test('places, names and people are checked', async () => {
  await assert.rejects(ann.request('avatars.outfit.wear', { slot: 0 }), /Nothing is saved/);
  for (const slot of [-1, OUTFITS, 1.5, '2', null]) await assert.rejects(ann.request('avatars.outfit.save', { slot, name: 'x' }));
  await assert.rejects(ann.request('avatars.outfit.save', { slot: 1, name: 'x'.repeat(25) }));
  const { outfits } = await ann.request('avatars.outfit.save', { slot: 1 });
  assert.equal(outfits[1].name, 'Outfit 2');
  assert.deepEqual((await bob.request('avatars.outfits', {})).outfits, Array(OUTFITS).fill(null));
  await assert.rejects(bob.request('avatars.outfit.wear', { slot: 2 }), /Nothing is saved/);
});

test('an outfit saved before a look was chosen keeps the body of the name', async () => {
  await bob.enter('overglass');
  const him = k.users.byName('Bob');
  await until(() => k.inventory.count(him.id, 'avatars:lamp-cap'));
  k.inventory.equip(him.id, k.inventory.list(him.id).find(x => x.item === 'avatars:lamp-cap').id);
  await until(() => him.avatar?.worn?.hat);
  const { outfits } = await bob.request('avatars.outfit.save', { slot: 0 });
  assert.equal(outfits[0].look.from, 'Bob');
  const { avatar } = await bob.request('avatars.outfit.wear', { slot: 0 });
  assert.equal(avatar.kind, undefined);
  assert.equal(avatar.from, 'Bob');
});

test('an outfit can be thrown away', async () => {
  const { outfits } = await ann.request('avatars.outfit.drop', { slot: 2 });
  assert.equal(outfits[2], null);
  await assert.rejects(ann.request('avatars.outfit.wear', { slot: 2 }), /Nothing is saved/);
});

test('one mirror stands on its mark in the city', () => {
  const room = k.rooms.playerOf(me.id).room, [mark] = room.world.marks.mirror, all = room.props.all('avatars:mirror');
  assert.equal(all.length, 1);
  assert.deepEqual([all[0].x, all[0].y, all[0].z, all[0].yaw], [mark.x, mark.y, mark.z, mark.data.yaw]);
});
