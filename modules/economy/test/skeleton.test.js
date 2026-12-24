// The part everybody builds on: rewards with limits, numbered pieces, handing over, offers, and using things.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../../../tools/testkit.mjs';
import { DAY_CAP, EARN_FIRST, PAY, STALLS } from '../shared/rules.js';
import { stallAt } from '../server/places.js';

let s, k, eco, ann, bob, guest;
before(async () => {
  s = await server({ only: ['core', 'economy'] });
  k = s.kernel; eco = k.use('economy');
  ann = await s.client({ name: 'Ann', password: 'lanterns at noon' });
  bob = await s.client({ name: 'Bob', password: 'lanterns at noon' });
  guest = await s.client({ name: 'Gil' });
  for (const c of [ann, bob, guest]) await c.enter('overglass');
});
after(() => s?.stop());
const coins = c => k.wallet.balance(c.me.id), count = (c, item) => k.inventory.count(c.me.id, item);
const earn = (c, n = EARN_FIRST) => eco.reward(c.me.id, { coins: n }, 'For the test', `test:${c.me.id}`);

test('a newcomer gets something to start with, once', async () => {
  assert.equal(coins(ann), PAY.welcome);
  await ann.enter('overglass');
  assert.equal(coins(ann), PAY.welcome);
});

test('a reward pays once per key and stops at the limits of the day', () => {
  const id = guest.me.id, start = coins(guest);
  assert.deepEqual(eco.reward(id, { coins: 100, items: ['economy:relay'] }, 'Won', 'race:a').coins, 100);
  assert.equal(eco.reward(id, { coins: 100, items: ['economy:relay'] }, 'Won', 'race:a').repeated, true);
  assert.equal(count(guest, 'economy:relay'), 1);
  const last = eco.reward(id, { coins: 1000 }, 'Won', 'race:b');
  assert.equal(last.coins, DAY_CAP.each - 100);
  assert.equal(last.capped, true);
  for (const from of ['a', 'b', 'c', 'd', 'e']) eco.reward(id, { coins: 1000 }, 'Won', `${from}:1`);
  assert.equal(coins(guest) - start, DAY_CAP.all);
  assert.equal(eco.reward(id, { coins: 500, once: true }, 'A prize for life', 'hunt:x').coins, 500);
  assert.throws(() => eco.reward(id, { coins: 1.5 }, 'Won'), /whole number/);
  assert.throws(() => eco.reward(id, { items: ['economy:nothing'] }, 'Won'), /no item/);
});

test('a limit is told by its name: one source, or the whole day', async () => {
  const dee = await s.client({ name: 'Dee' });
  await dee.enter('overglass');
  dee.clear();
  eco.reward(dee.me.id, { coins: DAY_CAP.each + 1 }, 'Won', 'race:dee');
  assert.deepEqual((({ coins, full }) => [coins, full])(await dee.next('economy.paid')), [DAY_CAP.each, 'race']);
  for (const from of ['a', 'b', 'c']) eco.reward(dee.me.id, { coins: DAY_CAP.each }, 'Won', `${from}:dee`);
  assert.equal((await dee.next('economy.paid', d => d.full)).full, 'all');
  await dee.close();
});

test('the first block says what it pays for, and leaves the title to the first steps', async () => {
  k.bus.emit('build:first', { userId: bob.me.id, worldId: null });
  const { coins: paid, reason } = await bob.next('economy.paid', d => d.coins === PAY.built);
  assert.deepEqual([paid, reason], [PAY.built, 'Your first block']);
  k.db.run('DELETE FROM economy_people WHERE user_id = ?', bob.me.id);                    // the tests below count from nothing
});

test('artifacts are numbered, limited, and remember their owners', () => {
  const one = eco.give(ann.me.id, 'economy:second-dawn', 1, { how: 'made at a workbench' });
  assert.deepEqual(one.meta, { no: 1, of: 1 });
  assert.equal(eco.give(bob.me.id, 'economy:second-dawn'), null);
  assert.equal(eco.left('economy:second-dawn'), 0);
  eco.handOver(ann.me.id, bob.me.id, [{ stack: one.id, qty: 1 }], 'traded');
  k.inventory.move(one.id, ann.me.id);                                   // another squad goes through the kernel
  assert.deepEqual(eco.history('economy:second-dawn', 1).map(h => [h.name, h.how]), [['Ann', 'given'], ['Bob', 'traded'], ['Ann', 'made at a workbench']]);
});

test('of two numbered pieces exactly the one that was meant is used up', () => {
  const item = 'economy:pocket-moon', first = eco.give(ann.me.id, item), second = eco.give(ann.me.id, item);
  k.inventory.remove(ann.me.id, item, 1, { from: first.id });
  assert.deepEqual(k.inventory.list(ann.me.id).filter(x => x.item === item).map(x => x.meta.no), [second.meta.no]);
});

test('handing over is all or nothing', () => {
  const wire = eco.give(ann.me.id, 'economy:copper-wire', 5), relay = eco.give(ann.me.id, 'economy:relay', 1);
  assert.throws(() => eco.handOver(ann.me.id, bob.me.id, [{ stack: wire.id, qty: 5 }, { stack: relay.id, qty: 2 }]), /not there/);
  assert.equal(count(ann, 'economy:copper-wire'), 5);
  assert.equal(count(bob, 'economy:copper-wire'), 0);
});

test('offers: goods stay with their owner, are paid in one step, and shrink when the owner gives them away', async () => {
  const { offers } = (await import('../server/index.js')).default.eco, price = 40, wire = k.inventory.list(ann.me.id).find(x => x.item === 'economy:copper-wire');
  assert.match(eco.mayGive(guest.me.id), /password/);
  assert.throws(() => offers.put(ann.me.id, 'board', { stack: wire.id, qty: 5, price }), /earned/);
  earn(ann);
  const offer = offers.put(ann.me.id, 'board', { stack: wire.id, qty: 5, price }), before = coins(ann);
  assert.equal(count(ann, 'economy:copper-wire'), 5);
  assert.throws(() => offers.put(ann.me.id, 'board', { stack: wire.id, qty: 1, price }), /that many/);
  assert.throws(() => offers.take(bob.me.id, offer.id, price), /earned/);
  earn(bob);
  assert.throws(() => offers.take(bob.me.id, offer.id, price - 1), /price/i);
  offers.take(bob.me.id, offer.id, price);
  assert.equal(count(bob, 'economy:copper-wire'), 5);
  assert.equal(coins(ann), before + price - 2);
  assert.throws(() => offers.take(bob.me.id, offer.id, price), /faster/);
  assert.equal(offers.worth('economy:copper-wire').average, 8);

  const mine = k.inventory.list(bob.me.id).find(x => x.item === 'economy:copper-wire');
  offers.put(bob.me.id, 'board', { stack: mine.id, qty: 5, price: 500 });
  const dear = offers.at('board')[0];
  assert.throws(() => offers.take(ann.me.id, dear.id, 500), /more coins/);
  assert.equal(offers.at('board').length, 1);
  k.inventory.remove(bob.me.id, 'economy:copper-wire', 1);
  assert.equal(offers.at('board').length, 0);
});

test('using a thing: owner, waiting time, one piece used up, everybody sees it, latecomers too', async () => {
  const { use } = (await import('../server/index.js')).default.eco, item = 'economy:test-toy';
  k.reg.items.add({ id: item, title: 'Test toy', kind: 'tool', rarity: 'common', slot: 'pocket', stack: 20, data: { spend: true, wait: 400 } });
  use.usable(item, { run: () => ({ ms: 5000, data: { hue: 3 } }) });
  const toy = eco.give(ann.me.id, item, 3);
  await assert.rejects(bob.request('economy.use', { stack: toy.id }), /do not have/);
  assert.equal((await ann.request('economy.use', { stack: toy.id })).wait, 400);
  const seen = await bob.next('economy.used');
  assert.equal(seen.by, ann.me.id);
  assert.equal(seen.data.hue, 3);
  assert.equal(count(ann, item), 2);
  await assert.rejects(ann.request('economy.use', { stack: toy.id }), /more seconds/);
  const late = await s.client({ name: 'Late' });
  await late.enter('overglass');
  assert.equal((await late.next('economy.going')).list[0].item, item);
  const room = k.rooms.ofUser(ann.me.id);
  eco.quiet(room, 'Not during a race.');
  await assert.rejects(ann.request('economy.use', { stack: toy.id }), /race/);
  eco.quiet(room, null);
  await ann.request('economy.equip', { stack: toy.id });
  assert.equal(k.inventory.equipped(ann.me.id).pocket.item, item);
});

test('a thing of another squad needs no numbers of its own, and old effects are not collected', async () => {
  const { use } = (await import('../server/index.js')).default.eco, item = 'economy:test-plain', room = k.rooms.ofUser(ann.me.id);
  k.reg.items.add({ id: item, title: 'Test plain', kind: 'tool', rarity: 'common', slot: 'pocket' });
  use.usable(item, { run: () => ({ ms: 60000 }) });
  const thing = eco.give(ann.me.id, item);
  room.data.economy.going.push({ id: 'u-old', item, t: k.now() - 9000, ms: 1000 });
  assert.equal((await ann.request('economy.use', { stack: thing.id })).wait, 1000);
  assert.equal(count(ann, item), 1);
  assert.ok(!room.data.economy.going.some(u => u.id === 'u-old'));
  assert.ok(room.data.economy.going.some(u => u.item === item));
});

test('the handbook names only keys that exist', async () => {
  const { HELP } = await import('../shared/help.js');
  assert.ok(HELP.length >= 4);
  for (const { id, title, group, body } of HELP) { assert.ok(id && title && group && body); for (const [, key] of body.matchAll(/\[\[([^\]]+)\]\]/g)) assert.ok(['panel.economy.bag', 'economy.use', 'interact.use'].includes(key), key); }
});

test('the six stalls have their places', () => {
  const room = k.rooms.ofUser(ann.me.id);
  for (const name of STALLS) { const p = stallAt(room, name); assert.ok(Number.isFinite(p.x + p.y + p.z + p.yaw), name); }
  assert.equal(stallAt({ world: { slug: 'other', marks: {} } }, 'parts'), null);
});
