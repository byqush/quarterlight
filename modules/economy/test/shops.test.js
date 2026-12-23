// W11.2: the stalls of the market, their daily stock, shops of other squads, and counters in the worlds of players.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { server, sleep } from '../../../tools/testkit.mjs';
import { EARN_FIRST } from '../shared/rules.js';
import { COUNTER, STALL, STALL_LOOKS, counterKey, placeOf } from '../shared/props-shops.js';
import { dayOf, nextDay } from '../server/pay.js';

const DATA = path.resolve('.tmp/W11.2/data'), DAY = 86400000;
const PARTS = STALL_LOOKS.parts.shop, HATS = STALL_LOOKS.hatstand.shop, LOST = STALL_LOOKS.lost.shop;
let s, k, eco, parts, ann, bob;

const id = c => c.me.id, coins = c => k.wallet.balance(id(c)), count = (c, item) => k.inventory.count(id(c), item);
const player = c => k.rooms.playerOf(id(c)), hub = () => player(ann).room;
const stall = name => hub().props.all(STALL).find(p => p.data.stall === name);
const rich = (c, n) => k.wallet.grant(id(c), n, 'For the test');
/** Walks up to something, presses E and returns what the browser would show. */
async function visit(c, prop) {
  const p = player(c);
  p.teleport(prop.x + Math.sin(prop.yaw) * 2.4, prop.y, prop.z + Math.cos(prop.yaw) * 2.4);
  await c.request('prop.use', { id: prop.id });
  return c.next('economy.open-shop');
}
const buy = (c, shop, offer, qty = 1, price = offer.price * qty) => c.request('economy.buy', { shop, offer: offer.offer, qty, price });
/** Moves the clock of the whole server. */
function shift(ms) { const now = k.now; k.now = () => now() + ms; return () => { k.now = now; }; }

async function begin() {
  s = await server({ only: ['core', 'avatars', 'economy'], data: DATA });
  k = s.kernel; eco = k.use('economy');
  parts = (await import('../server/index.js')).default.eco;
}
before(async () => {
  fs.rmSync(DATA, { recursive: true, force: true });
  await begin();
  ann = await s.client({ name: 'Ann', password: 'lanterns at noon' });
  bob = await s.client({ name: 'Bob', password: 'lanterns at noon' });
  await ann.enter('overglass');
  await bob.enter('overglass');
});
after(async () => { await s?.stop(); fs.rmSync(DATA, { recursive: true, force: true }); });

test('four stalls stand in the market and show what they sell', () => {
  const all = hub().props.all(STALL);
  assert.deepEqual(all.map(p => p.data.stall).sort(), Object.keys(STALL_LOOKS).sort());
  assert.equal(stall('parts').data.goods.length, 10);
  assert.equal(stall('fireworks').data.goods.length, 8);
  assert.equal(stall('hatstand').data.goods.length, 8);
  assert.equal(stall('lost').data.goods.length, 1);
  for (const g of stall('hatstand').data.goods) {
    const def = k.reg.items.get(g.item);
    assert.equal(def.kind, 'wearable');
    assert.ok(!def.data.starter && def.tradable !== false, g.item);
  }
  const lost = k.reg.items.get(stall('lost').data.goods[0].item);
  assert.equal(lost.kind, 'artifact');
  assert.equal(lost.data.from, 'found');
});

test('buying takes the coins and gives the things, at the price that was shown', async () => {
  const shop = await visit(ann, stall('parts')), wire = shop.offers.find(o => o.item === 'economy:copper-wire'), before = coins(ann);
  assert.equal(shop.title, 'Bits & Bulbs');
  assert.equal(shop.until, nextDay(k.now()));
  assert.equal(wire.left, null);
  const got = await buy(ann, PARTS, wire, 3);
  assert.deepEqual([got.item, got.qty, got.price], ['economy:copper-wire', 3, wire.price * 3]);
  assert.equal(coins(ann), before - wire.price * 3);
  assert.equal(count(ann, 'economy:copper-wire'), 3);
  assert.match(k.wallet.history(id(ann), 1)[0].reason, /3 × Copper wire, Bits & Bulbs/);
});

test('a refusal says why and takes nothing', async () => {
  const shop = await visit(ann, stall('parts')), before = coins(ann), wire = shop.offers.find(o => o.item === 'economy:copper-wire'), coin = shop.offers.find(o => o.item === 'economy:blank-coin');
  const have = count(ann, 'economy:copper-wire');
  await assert.rejects(buy(ann, PARTS, coin), new RegExp(`You need ${coin.price - before} more coins`));
  await assert.rejects(buy(ann, PARTS, wire, 2, wire.price), /price has changed/);
  await assert.rejects(buy(ann, PARTS, { ...wire, offer: 'nothing' }), /new day/);
  await assert.rejects(buy(ann, PARTS, { ...wire, offer: `${dayOf(k.now())}/economy:nothing` }), /not on the shelf/);
  await assert.rejects(buy(ann, HATS, wire), /Walk up/);
  await assert.rejects(ann.request('economy.buy', { shop: PARTS, offer: wire.offer, qty: 0, price: 1 }));
  const p = player(ann);
  p.teleport(p.x, p.y, p.z + 9);
  await assert.rejects(buy(ann, PARTS, wire), /walked away/);
  await assert.rejects(ann.request('economy.shop', { shop: PARTS }), /walked away/);
  assert.equal(coins(ann), before);
  assert.equal(count(ann, 'economy:copper-wire'), have);
  assert.equal((await visit(ann, stall('parts'))).offers.find(o => o.item === 'economy:blank-coin').left, 3);
});

test('two people want the last one: exactly one gets it, the other keeps the coins', async () => {
  rich(ann, 9000); rich(bob, 9000);
  const [a, b] = [await visit(ann, stall('lost')), await visit(bob, stall('lost'))], piece = a.offers[0];
  assert.equal(piece.left, 1);
  assert.deepEqual(b.offers, a.offers);
  const before = coins(ann) + coins(bob);
  const both = await Promise.allSettled([buy(ann, LOST, piece), buy(bob, LOST, piece)]);
  assert.deepEqual(both.map(r => r.status).sort(), ['fulfilled', 'rejected']);
  assert.match(both.find(r => r.status === 'rejected').reason.message, /Sold out for today/);
  assert.equal(count(ann, piece.item) + count(bob, piece.item), 1);
  assert.equal(coins(ann) + coins(bob), before - piece.price);
  assert.equal(stall('lost').data.goods[0].gone, true);
  const won = both.find(r => r.status === 'fulfilled').value;
  assert.deepEqual(won.meta, { no: 1, of: k.reg.items.get(piece.item).data.edition });
  assert.equal(eco.history(piece.item, 1)[0].how, 'bought at Lost & Found');
});

test('a small stock is shared by everybody, and whoever has the shop open hears about it', async () => {
  await visit(ann, stall('parts'));
  const shop = await visit(bob, stall('parts')), prism = shop.offers.find(o => o.item === 'economy:prism');
  bob.clear();
  assert.equal((await buy(ann, PARTS, prism, 2)).shop.offers.find(o => o.item === prism.item).left, 1);
  assert.equal((await bob.next('economy.offers-changed')).place, `shop:${PARTS}`);
  assert.equal((await bob.request('economy.shop', { shop: PARTS })).offers.find(o => o.item === prism.item).left, 1);
  const before = coins(bob);
  await assert.rejects(buy(bob, PARTS, prism, 2), /Only 1 left/);
  assert.equal(coins(bob), before);
});

test('an edition that is complete cannot be sold, and costs nothing', async () => {
  k.reg.items.add({ id: 'economy:test-relic', title: 'Test relic', kind: 'artifact', rarity: 'rare', price: 5, data: { from: 'test', edition: 1 } });
  eco.shop({ id: 'test:relics', title: 'Relics', sells: [{ item: 'economy:test-relic' }] });
  eco.open(player(ann), 'test:relics');
  const offer = (await ann.next('economy.open-shop')).offers[0], before = coins(ann);
  assert.equal(offer.left, 1);
  eco.give(id(bob), 'economy:test-relic');
  await assert.rejects(buy(ann, 'test:relics', offer), /last one there will ever be/);
  assert.equal(coins(ann), before);
});

test('another squad opens a shop that takes tickets', async () => {
  k.reg.items.add({ id: 'economy:test-ticket', title: 'Test ticket', kind: 'ticket', rarity: 'common', stack: 999 });
  eco.shop({ id: 'test:tickets', title: 'Prizes', pay: 'economy:test-ticket', sells: () => [{ item: 'economy:sparkler', price: 4, qty: 5 }] });
  assert.throws(() => eco.shop({ id: 'test:tickets', title: 'Prizes', sells: [] }), /exists already/);
  assert.throws(() => eco.shop({ id: 'test:none', title: 'None' }), /list of goods/);
  eco.open(player(ann), 'test:tickets');
  const shop = await ann.next('economy.open-shop'), offer = shop.offers[0], before = coins(ann), had = count(ann, 'economy:sparkler');
  assert.equal(shop.pay, 'economy:test-ticket');
  assert.equal(shop.until, null);
  k.inventory.add(id(ann), 'economy:test-ticket', 6);
  await assert.rejects(buy(ann, 'test:tickets', offer, 2), /costs 8 × Test ticket. You have 6/);
  await buy(ann, 'test:tickets', offer);
  assert.equal(count(ann, 'economy:test-ticket'), 2);
  assert.equal(count(ann, 'economy:sparkler') - had, 5);
  assert.equal(coins(ann), before);
});

test('the shelf survives a restart and changes with the date', async () => {
  const goods = name => stall(name).data.goods.map(g => g.item), hats = goods('hatstand'), lost = goods('lost');
  await s.stop();
  await begin();
  ann = await s.client({ name: 'Ann', password: 'lanterns at noon' });
  bob = await s.client({ name: 'Bob', password: 'lanterns at noon' });
  await ann.enter('overglass');
  await bob.enter('overglass');
  assert.deepEqual(goods('hatstand'), hats);
  assert.deepEqual(goods('lost'), lost);
  assert.equal(stall('lost').data.goods[0].gone, true);

  const shop = await visit(ann, stall('hatstand')), old = shop.offers[0], seen = new Set([hats.join()]), before = coins(ann);
  const back = shift(DAY);
  try {
    await assert.rejects(buy(ann, HATS, old), /new day/);
    assert.equal(coins(ann), before);
    parts.shops.turnPage();
    assert.equal(stall('lost').data.goods[0].gone, false);
    assert.equal((await visit(ann, stall('parts'))).offers.find(o => o.item === 'economy:prism').left, 3);
    for (let i = 0; i < 5; i++) { seen.add(goods('hatstand').join()); shift(DAY); parts.shops.turnPage(); }
    assert.equal(seen.size, 6);
  } finally { back(); parts.shops.turnPage(); }
});

// ── counters ──────────────────────────────────────────────────────────────
let world, counter;
const inState = room => room.state.get(counterKey(counter.id), []);

test('the owner of a world sets up a counter and stocks it, nobody else can', async () => {
  for (const c of [ann, bob]) eco.reward(id(c), { coins: EARN_FIRST }, 'For the test', `test:${id(c)}`);
  world = await k.worlds.create({ name: 'Corner Shop', template: 'core:studio', ownerId: id(ann), visibility: 'public', rules: { build: 'everyone' } });
  await ann.enter(world.id);
  await bob.enter(world.id);
  const me = player(ann);
  counter = (await ann.request('prop.place', { type: COUNTER, x: me.x, y: me.y, z: me.z - 2, yaw: 0, data: { name: 'Ann\'s corner', color: '#17786d' } })).prop;
  await assert.rejects(ann.request('economy.stock', { prop: counter.id, stack: 'i_x', qty: 1, price: 5 }), /Walk up/);
  const wire = k.inventory.list(id(ann)).find(x => x.item === 'economy:copper-wire');
  const mine = await visit(ann, counter), his = await visit(bob, counter);
  assert.deepEqual([mine.title, mine.mine, mine.no, mine.owner.name, his.mine], ['Ann\'s corner', true, null, 'Ann', false]);
  await assert.rejects(bob.request('economy.stock', { prop: counter.id, stack: wire.id, qty: 1, price: 5 }), /Only the owner/);
  bob.clear();
  const now = await ann.request('economy.stock', { prop: counter.id, stack: wire.id, qty: 2, price: 30 });
  assert.equal(now.offers.length, 1);
  assert.equal(count(ann, 'economy:copper-wire'), 3);
  const seen = await bob.next('state', d => d.key === counterKey(counter.id), 1000);
  assert.deepEqual(seen.value.map(o => [o.item, o.qty, o.price]), [['economy:copper-wire', 2, 30]]);
});

test('it sells while its owner is away, and everybody sees it within a second', async () => {
  const offer = inState(player(bob).room)[0], before = [coins(ann), coins(bob)], who = id(ann);
  await ann.close();
  for (let i = 0; i < 40 && k.users.isOnline(who); i++) await sleep(50);
  assert.equal(k.users.isOnline(who), false);
  await visit(bob, counter);
  bob.clear();
  await bob.request('economy.take', { offer: offer.id, price: offer.price });
  assert.equal((await bob.next('state', d => d.key === counterKey(counter.id), 1000)).value, null);
  assert.deepEqual([k.wallet.balance(who), coins(bob)], [before[0] + 30, before[1] - 30]);
  assert.equal(count(bob, 'economy:copper-wire'), 2);
  ann = await s.client({ name: 'Ann', password: 'lanterns at noon' });
  await ann.enter(world.id);
});

test('what is taken back, used up or cleared away is not for sale any more', async () => {
  const sparkler = () => k.inventory.list(id(ann)).find(x => x.item === 'economy:sparkler'), stock = qty => ann.request('economy.stock', { prop: counter.id, stack: sparkler().id, qty, price: 9 });
  await visit(ann, counter);
  const first = (await stock(1)).offers[0];
  await ann.request('economy.withdraw', { offer: first.id });
  assert.deepEqual((await ann.request('economy.shop', { shop: placeOf(counter.id) })).offers, []);
  await stock(sparkler().qty);
  k.inventory.remove(id(ann), 'economy:sparkler', 1);
  await sleep(600);
  assert.deepEqual(inState(player(ann).room), []);
  await stock(1);
  assert.equal(parts.offers.at(placeOf(counter.id)).length, 1);
  await ann.request('prop.remove', { ids: [counter.id] });
  assert.equal(parts.offers.at(placeOf(counter.id)).length, 0);
  await assert.rejects(ann.request('economy.shop', { shop: placeOf(counter.id) }), /no longer there/);
  assert.equal(k.db.get('SELECT count(*) AS n FROM economy_counters').n, 0);
});

test('a world that is taken down or handed over takes its offers off the market', async () => {
  const me = player(ann), stack = k.inventory.list(id(ann)).find(x => x.item === 'economy:sparkler').id;
  const set = async () => { counter = (await ann.request('prop.place', { type: COUNTER, x: me.x, y: me.y, z: me.z - 2 })).prop; await visit(ann, counter); await ann.request('economy.stock', { prop: counter.id, stack, qty: 1, price: 9 }); };
  await set();
  k.worlds.setRole(world.id, id(bob), 'owner');
  assert.equal(parts.offers.byUser(id(ann)).length, 0);
  k.worlds.setRole(world.id, id(ann), 'owner');
  await visit(ann, counter);
  await ann.request('economy.stock', { prop: counter.id, stack, qty: 1, price: 9 });
  k.worlds.remove(world.id);
  assert.equal(parts.offers.byUser(id(ann)).length, 0);
});
