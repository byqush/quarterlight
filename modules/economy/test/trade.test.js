// W11.4: the swap board and trading face to face, with players that try to be faster, richer or gone at the wrong moment.
import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { BOARD, EARN_FIRST, PAY } from '../shared/rules.js';
import { PAGE, SWAP_BOARD } from '../shared/props-board.js';
import { near, stallAt } from '../server/places.js';

const PASS = 'lanterns at noon', WIRE = 'economy:copper-wire', RELAY = 'economy:relay', PRISM = 'economy:prism', HORN = 'economy:pocket-horn', MOON = 'economy:pocket-moon';
let s, k, eco, offers, ann, bob, cat, gil;

const coins = c => k.wallet.balance(c.me.id), count = (c, item) => k.inventory.count(c.me.id, item);
const stackOf = (c, item) => k.inventory.list(c.me.id).find(x => x.item === item);
const give = (c, item, qty = 1) => eco.give(c.me.id, item, qty);
const earn = c => eco.reward(c.me.id, { coins: EARN_FIRST }, 'For the test', `test:${c.me.id}`);
const body = c => k.rooms.playerOf(c.me.id);
/** Puts people beside each other on the server. */
function together(...people) {
  const at = body(people[0]);
  people.slice(1).forEach((c, i) => body(c).teleport(at.x + 1 + i, at.y, at.z));
}
/** Everything three people own together: it must never change by trading. */
const sum = (...people) => {
  const things = {};
  for (const c of people) for (const x of k.inventory.list(c.me.id)) things[x.item] = (things[x.item] ?? 0) + x.qty;
  return { coins: people.reduce((n, c) => n + coins(c), 0), things: Object.fromEntries(Object.entries(things).sort()) };
};
/** Waits until the server knows that somebody is gone. */
const gone = async c => { while (k.users.isOnline(c.me.id)) await sleep(10); };
const quiet = () => { for (const c of [ann, bob, cat, gil]) c.clear(); };

before(async () => {
  s = await server({ only: ['core', 'economy'] });
  k = s.kernel; eco = k.use('economy');
  ({ offers } = (await import('../server/index.js')).default.eco);
  ann = await s.client({ name: 'Ann', password: PASS });
  bob = await s.client({ name: 'Bob', password: PASS });
  cat = await s.client({ name: 'Cat', password: PASS });
  gil = await s.client({ name: 'Gil' });
  for (const c of [ann, bob, cat, gil]) await c.enter('overglass');
  for (const c of [ann, bob, cat]) earn(c);
});
after(() => s?.stop());
beforeEach(() => { if (body(ann)) together(...[ann, bob, cat, gil].filter(body)); quiet(); });

// ── the board ─────────────────────────────────────────────────────────────
test('the board hangs in its stall in the market', () => {
  const { room } = body(ann), [prop, ...more] = room.props.all(SWAP_BOARD), stall = stallAt(room, 'board');
  assert.ok(prop && !more.length);
  assert.ok(near(stall, prop, 1.5));
  assert.equal(prop.data.hang, true);
});

test('selling and buying over the wire: once, at the price that was seen, and everybody hears of it', async () => {
  give(ann, WIRE, 10);
  const { offer } = await ann.request('economy.offer', { stack: stackOf(ann, WIRE).id, qty: 4, price: 40 });
  assert.equal((await bob.next('economy.offers-changed')).place, BOARD);
  assert.equal((await bob.request('economy.offers')).offers[0].id, offer.id);
  assert.equal((await ann.request('economy.offers', { mine: true })).offers.length, 1);
  assert.deepEqual(await ann.request('economy.worth', { item: WIRE }), { worth: null, free: 6 });
  await assert.rejects(bob.request('economy.take', { offer: offer.id, price: 39 }), /price has changed/);
  await assert.rejects(ann.request('economy.take', { offer: offer.id, price: 40 }), /your own/);
  await assert.rejects(bob.request('economy.withdraw', { offer: offer.id }), /somebody else/);

  const [a, b, c] = [coins(ann), coins(bob), coins(cat)], results = await Promise.allSettled([bob, cat].map(x => x.request('economy.take', { offer: offer.id, price: 40 })));
  assert.deepEqual(results.map(r => r.status).sort(), ['fulfilled', 'rejected']);
  assert.match(results.find(r => r.status === 'rejected').reason.message, /faster, or it was taken back/);
  assert.equal(coins(bob) + coins(cat), b + c - 40);
  assert.equal(coins(ann), a + 38);
  assert.equal(count(bob, WIRE) + count(cat, WIRE), 4);
  const sold = await ann.next('economy.sold');
  assert.deepEqual([sold.away, sold.sales.length, sold.sales[0].fee], [false, 1, 2]);
  assert.equal((await cat.request('economy.offers')).offers.length, 0);
  assert.equal((await cat.request('economy.worth', { item: WIRE })).worth.average, 10);
});

test('what was sold during an absence is told once', async () => {
  const dan = await s.client({ name: 'Dan', password: PASS });
  await dan.enter('overglass');
  earn(dan);
  give(dan, RELAY, 2);
  const first = offers.put(dan.me.id, BOARD, { stack: stackOf(dan, RELAY).id, qty: 1, price: 20 }), second = offers.put(dan.me.id, BOARD, { stack: stackOf(dan, RELAY).id, qty: 1, price: 22 });
  await dan.close(); await gone(dan);
  await bob.request('economy.take', { offer: first.id, price: 20 });
  await dan.reconnect();
  await dan.enter('overglass');
  const { sales, away } = await dan.next('economy.sold');
  assert.deepEqual([away, sales.map(x => [x.item, x.price, x.fee, x.buyer])], [true, [[RELAY, 20, 1, 'Bob']]]);
  await dan.enter('overglass');
  await dan.close(); await gone(dan); await dan.reconnect(); await dan.enter('overglass');
  await sleep(200);
  assert.equal(dan.got('economy.sold').length, 0);

  await dan.drop(); await gone(dan);                                                      // a line that breaks for a moment keeps its place in the room
  assert.ok(body(dan));
  await bob.request('economy.take', { offer: second.id, price: 22 });
  await dan.reconnect();
  assert.equal((await dan.next('economy.sold')).sales.length, 1);
  await dan.enter('overglass');
  await sleep(1700);
  assert.equal(dan.got('economy.sold').length, 0);
  await dan.close(); await gone(dan);
});

test('300 offers: pages, search, kinds and order, each answered within 10 ms', async () => {
  const items = k.reg.items.where(d => d.id.startsWith('economy:') && d.kind !== 'artifact' && d.tradable !== false);
  k.db.tx(() => {
    for (let i = 0; i < 300; i++) k.db.run('INSERT INTO economy_offers VALUES (?, ?, ?, ?, ?, ?, ?, ?)', `x${i}`, `nobody${i % 30}`, BOARD, items[i % items.length].id, 1 + i % 5, 1 + (i * 37) % 251, null, 1000 + i);
  });
  const all = [];
  for (let from = 0, more = true; more; from += PAGE) { const page = await bob.request('economy.offers', { from }); assert.ok(page.offers.length <= PAGE); all.push(...page.offers); more = page.more; }
  assert.equal(all.length, 300);
  assert.equal(new Set(all.map(o => o.id)).size, 300);
  assert.ok(all.every((o, i) => !i || all[i - 1].at >= o.at));

  const cheap = (await bob.request('economy.offers', { sort: 'cheap' })).offers, dear = (await bob.request('economy.offers', { sort: 'dear' })).offers;
  assert.ok(cheap.every((o, i) => !i || cheap[i - 1].price <= o.price) && cheap[0].price === 1);
  assert.ok(dear.every((o, i) => !i || dear[i - 1].price >= o.price) && dear[0].price === 251);
  assert.ok((await bob.request('economy.offers', { search: '  WIRE copper ' })).offers.every(o => o.item === WIRE));
  assert.ok((await bob.request('economy.offers', { search: 'wire' })).offers.length > 5);
  assert.deepEqual((await bob.request('economy.offers', { search: "%' OR 1=1 --" })).offers, []);
  const parts = (await bob.request('economy.offers', { kind: 'material' })).offers;
  assert.ok(parts.length === PAGE && parts.every(o => k.reg.items.get(o.item).kind === 'material'));
  assert.equal((await bob.request('economy.offers', { kind: 'pet' })).offers.length, 0);
  assert.equal((await bob.request('economy.offers', { mine: true })).offers.length, 0);

  for (const ask of [{}, { sort: 'cheap', from: 240 }, { search: 'e' }, { kind: 'tool', sort: 'dear' }, { mine: true }]) for (let i = 0; i < 4; i++) await cat.request('economy.offers', ask);
  const { p95 } = k.metrics.snapshot().timings['net.economy.offers'];
  assert.ok(p95 < 10, `19 of 20 answers should take less than 10 ms, it was ${p95} ms`);
  offers.clear(BOARD);
});

test('a sale in the moment a line breaks is news later, not lost', async () => {
  const flo = await s.client({ name: 'Flo', password: PASS }), online = k.users.isOnline;
  await flo.enter('overglass');
  earn(flo);
  give(flo, RELAY, 1);
  const offer = offers.put(flo.me.id, BOARD, { stack: stackOf(flo, RELAY).id, qty: 1, price: 24 });
  await flo.drop(); await gone(flo);
  k.users.isOnline = () => true;                                          // the server has not noticed yet
  try { await bob.request('economy.take', { offer: offer.id, price: 24 }); } finally { k.users.isOnline = online; }
  await flo.reconnect(); await flo.enter('overglass');
  assert.deepEqual((await flo.next('economy.sold')).sales.map(x => x.price), [24]);
  k.wallet.grant(bob.me.id, 24, 'For the test');
  await flo.close(); await gone(flo);
});

test('a counter sells only to people who stand at it', async () => {
  const { room } = body(ann), at = body(bob), prop = room.props.add({ type: SWAP_BOARD, x: at.x + 30, y: at.y, z: at.z }, { save: false });
  give(ann, PRISM);
  const offer = offers.put(ann.me.id, `prop:${prop.id}`, { stack: stackOf(ann, PRISM).id, qty: 1, price: 5 });
  await assert.rejects(bob.request('economy.take', { offer: offer.id, price: 5 }), /Step up/);
  body(bob).teleport(prop.x + 2, prop.y, prop.z);
  assert.equal((await bob.request('economy.take', { offer: offer.id, price: 5 })).item, PRISM);
  give(ann, PRISM);
  const other = offers.put(ann.me.id, 'prop:somewhere', { stack: stackOf(ann, PRISM).id, qty: 1, price: 5 });
  await assert.rejects(bob.request('economy.take', { offer: other.id, price: 5 }), /another world/);
  offers.withdraw(ann.me.id, other.id);
  room.props.remove(prop.id);
});

test('a guest hears how to sell', async () => {
  give(gil, WIRE, 3);
  const both = new RegExp(`a password and ${EARN_FIRST} coins`);                             // two things are missing, one sentence names them
  assert.match((await gil.request('economy.offers')).give, both);
  await assert.rejects(gil.request('economy.offer', { stack: stackOf(gil, WIRE).id, qty: 1, price: 3 }), both);
});

// ── face to face ──────────────────────────────────────────────────────────
const asks = new Map();
/** Two people at a table; returns its id. Questions are limited per person, so the two take turns with asking. */
async function table(one, two) {
  const [a, b] = (asks.get(one) ?? 0) <= (asks.get(two) ?? 0) ? [one, two] : [two, one];
  asks.set(a, (asks.get(a) ?? 0) + 1);
  const { trade } = await a.request('economy.trade', { user: b.me.id });
  await b.next('economy.trade-asked', d => d.trade === trade);
  await b.request('economy.trade-answer', { trade, yes: true });
  await Promise.all([a, b].map(c => c.next('economy.trade-state', d => d.trade === trade)));
  return trade;
}
const put = (c, trade, lots, money = 0) => c.request('economy.trade-put', { trade, lots, coins: money });
const ready = (c, trade, version, on = true) => c.request('economy.trade-ready', { trade, version, ready: on });
const over = (c, trade) => c.next('economy.trade-over', d => d.trade === trade, 6000);
const state = async (c, version, check = () => true) => c.next('economy.trade-state', d => d.version === version && check(d));

test('things and coins change places in one step', async () => {
  give(ann, RELAY, 5); give(ann, MOON); give(bob, PRISM, 3);
  const start = sum(ann, bob), moon = stackOf(ann, MOON), had = [coins(ann), coins(bob), count(bob, RELAY), count(ann, PRISM)], trade = await table(ann, bob);
  await put(ann, trade, [{ stack: stackOf(ann, RELAY).id, qty: 2 }, { stack: moon.id, qty: 1 }]);
  const { version } = await put(bob, trade, [{ stack: stackOf(bob, PRISM).id, qty: 3 }], 10);
  const seen = await state(ann, version);
  assert.deepEqual([seen.other.name, seen.other.coins, seen.other.lots[0].qty, seen.you.lots[1].meta.no], ['Bob', 10, 3, moon.meta.no]);
  const t0 = Date.now();
  await ready(ann, trade, version); await ready(bob, trade, version);
  assert.ok((await state(bob, version, d => d.closes)).closes > k.now() + 2000);
  assert.deepEqual([await over(ann, trade), await over(bob, trade)].map(d => [d.done, d.reason]), [[true, null], [true, null]]);
  assert.ok(Date.now() - t0 >= 2900);
  assert.deepEqual([coins(ann), coins(bob), count(bob, RELAY), count(ann, PRISM)], [had[0] + 10, had[1] - 10, had[2] + 2, had[3] + 3]);
  assert.equal(k.inventory.get(moon.id).userId, bob.me.id);
  assert.equal(eco.history(MOON, moon.meta.no)[0].how, 'traded');
  assert.deepEqual(sum(ann, bob), start);
  await assert.rejects(ready(ann, trade, version), /over/);
});

test('every change puts out both lamps, and an old version is refused', async () => {
  give(ann, RELAY);
  const trade = await table(ann, bob), relay = [{ stack: stackOf(ann, RELAY).id, qty: 1 }];
  await assert.rejects(ready(ann, trade, 0), /nothing on the table/);
  const one = (await put(ann, trade, relay)).version;
  await ready(ann, trade, one); await ready(bob, trade, one);
  await state(ann, one, d => d.closes);
  const two = (await put(bob, trade, [], 5)).version, now = await state(ann, two);
  assert.deepEqual([now.you.ready, now.other.ready, now.closes], [false, false, null]);
  await assert.rejects(ready(ann, trade, one), /has changed/);
  await ready(ann, trade, two); await ready(bob, trade, two); await ready(ann, trade, two, false);     // second thoughts stop the countdown
  const start = [sum(ann), sum(bob)];
  await sleep(3300);
  assert.deepEqual([sum(ann), sum(bob)], start);
  await bob.request('economy.trade-leave', { trade });
  assert.match((await over(ann, trade)).reason, /Bob stepped away/);
});

test('nobody can put down what is not theirs, or more than there is', async () => {
  give(ann, RELAY); give(bob, PRISM);
  const trade = await table(ann, bob), mine = stackOf(ann, RELAY);
  await assert.rejects(put(ann, trade, [{ stack: stackOf(bob, PRISM)?.id ?? stackOf(bob, RELAY).id, qty: 1 }]), /do not have/);
  await assert.rejects(put(ann, trade, [{ stack: mine.id, qty: mine.qty }, { stack: mine.id, qty: 1 }]), /do not have/);
  await assert.rejects(put(ann, trade, [], coins(ann) + 1), /only/);
  await assert.rejects(cat.request('economy.trade-put', { trade, lots: [], coins: 1 }), /over/);
  k.reg.items.add({ id: 'economy:test-badge', title: 'Test badge', kind: 'keepsake', rarity: 'common', tradable: false });
  await assert.rejects(put(ann, trade, [{ stack: give(ann, 'economy:test-badge').id, qty: 1 }]), /cannot be given away or sold/);
  await ann.request('economy.trade-leave', { trade });
});

test('what vanishes during the countdown ends the trade, before it only leaves the table', async () => {
  give(ann, HORN); give(ann, WIRE, 5);
  const horn = stackOf(ann, HORN), wire = stackOf(ann, WIRE);
  let trade = await table(ann, bob);
  await put(ann, trade, [{ stack: horn.id, qty: 1 }, { stack: wire.id, qty: 1 }]);
  k.inventory.remove(ann.me.id, HORN, 1);
  const less = await bob.next('economy.trade-state', d => d.note);
  assert.match(less.note, /Ann does not have Pocket horn/);
  assert.deepEqual(less.other.lots.map(l => l.item), [WIRE]);
  const { version } = await put(bob, trade, [], coins(bob));
  await ready(ann, trade, version); await ready(bob, trade, version);
  k.wallet.spend(bob.me.id, 1, 'A drink');
  const start = sum(ann, bob);
  assert.match((await over(ann, trade)).reason, /Bob does not have \d+ coins any more\. Nothing was swapped/);
  assert.deepEqual(sum(ann, bob), start);

  // coins that only arrive with the swap itself do not count
  trade = await table(ann, bob);
  const poor = coins(bob), v = (await put(ann, trade, [], 20), await put(bob, trade, [], poor)).version;
  await ready(ann, trade, v); await ready(bob, trade, v);
  k.db.run('UPDATE wallets SET balance = balance - 5 WHERE user_id = ?', bob.me.id);       // behind everybody's back
  assert.equal((await over(bob, trade)).done, false);
  k.db.run('UPDATE wallets SET balance = balance + 5 WHERE user_id = ?', bob.me.id);
  assert.deepEqual(sum(ann, bob), start);
});

test('a line that breaks at any step loses and doubles nothing', async () => {
  give(ann, WIRE, 20);
  const start = sum(ann, bob), had = count(ann, WIRE), steps = ['asked', 'open', 'put', 'one ready', 'both ready'];
  for (const step of steps) {
    const leaver = steps.indexOf(step) % 2 ? ann : bob, stays = leaver === ann ? bob : ann;
    let trade;
    if (step === 'asked') {
      ({ trade } = await stays.request('economy.trade', { user: leaver.me.id }));
      await leaver.next('economy.trade-asked');
    } else trade = await table(ann, bob);
    if (['put', 'one ready', 'both ready'].includes(step)) {
      const { version } = await put(ann, trade, [{ stack: stackOf(ann, WIRE).id, qty: 3 }], 5);
      if (step !== 'put') await ready(leaver, trade, version);
      if (step === 'both ready') await ready(stays, trade, version);
    }
    await leaver.drop();
    const end = await over(stays, trade);
    assert.equal(end.done, false, step);
    assert.match(end.reason, step === 'asked' ? /not here any more/ : /lost the connection\. Nothing was swapped/, step);
    await leaver.reconnect(); await leaver.enter('overglass');
    together(ann, bob);
    assert.deepEqual(sum(ann, bob), start, step);
    quiet();
  }
  await sleep(3200);                                                     // no forgotten countdown strikes later
  assert.equal(count(ann, WIRE), had);
  assert.deepEqual(sum(ann, bob), start);
});

test('walking away or into another world ends it with a reason', async () => {
  let trade = await table(ann, bob);
  const at = body(ann);
  body(bob).teleport(at.x + 20, at.y, at.z);
  assert.match((await over(ann, trade)).reason, /too far apart/);
  await assert.rejects(ann.request('economy.trade', { user: bob.me.id }), /Step closer/);
  together(ann, bob);
  trade = await table(ann, bob);
  const world = await k.worlds.create({ name: 'Elsewhere', template: 'core:studio', ownerId: bob.me.id, visibility: 'public' });
  await bob.enter(world.id);
  assert.match((await over(ann, trade)).reason, /Bob went away/);
  await assert.rejects(ann.request('economy.trade', { user: bob.me.id }), /not here/);
  await bob.enter('overglass');
});

test('asking: no, twice, both at once, somebody busy', async () => {
  await assert.rejects(ann.request('economy.trade', { user: ann.me.id }), /two/);
  const { trade } = await ann.request('economy.trade', { user: cat.me.id });
  assert.equal((await ann.request('economy.trade', { user: cat.me.id })).trade, trade);
  await assert.rejects(ann.request('economy.trade-answer', { trade, yes: true }), /other one/);
  await assert.rejects(bob.request('economy.trade-answer', { trade, yes: true }), /not open/);
  await cat.request('economy.trade-answer', { trade, yes: false });
  assert.match((await over(ann, trade)).reason, /Cat would rather not/);
  await assert.rejects(ann.request('economy.trade', { user: cat.me.id }), /a moment ago/);

  const asked = (await cat.request('economy.trade', { user: ann.me.id })).trade;             // the one who said no may ask
  await bob.request('economy.trade', { user: cat.me.id });
  assert.deepEqual(await ann.request('economy.trade-answer', { trade: asked, yes: true }), {});
  assert.match((await bob.next('economy.trade-over')).reason, /Cat is trading with somebody else now/);
  await assert.rejects(bob.request('economy.trade', { user: ann.me.id }), /somebody else/);
  await cat.request('economy.trade-leave', { trade: asked });

  const first = await bob.request('economy.trade', { user: cat.me.id }), back = await cat.request('economy.trade', { user: bob.me.id });
  assert.deepEqual([back.trade, back.open], [first.trade, true]);
  await cat.request('economy.trade-leave', { trade: first.trade });
});

test('a guest can be given something, and gives after adding a password', async () => {
  give(ann, PRISM);
  const start = sum(ann, gil), trade = await table(ann, gil), had = count(gil, PRISM);
  await assert.rejects(put(gil, trade, [], 1), /need a password and/);
  const { version } = await put(ann, trade, [{ stack: stackOf(ann, PRISM).id, qty: 1 }], 3);
  const seen = await state(gil, version);
  assert.match(seen.give, /need a password and/);
  assert.deepEqual([seen.other.may, (await state(ann, version)).other.may], [true, false]);
  await ready(ann, trade, version); await ready(gil, trade, version);
  assert.equal((await over(gil, trade)).done, true);
  assert.equal(count(gil, PRISM), had + 1);
  assert.deepEqual(sum(ann, gil), start);

  const next = await table(ann, gil);
  await gil.http('POST', '/api/claim', { password: PASS });
  assert.match((await gil.next('economy.trade-state', d => d.trade === next)).give, /earned/);
  earn(gil);
  assert.ok((await put(gil, next, [], 1)).version);
  await gil.request('economy.trade-leave', { trade: next });
});

test('two who cannot give are not brought to a table: the one who asks hears all that is missing, the other hears nothing', async () => {
  const [ivy, jon] = [await s.client({ name: 'Ivy' }), await s.client({ name: 'Jon' })];
  await ivy.enter('overglass'); await jon.enter('overglass');
  together(ann, ivy, jon);
  eco.reward(ivy.me.id, { coins: 42 }, 'For the test', 'test:ivy');
  const no = await ivy.request('economy.trade', { user: jon.me.id });
  assert.deepEqual([no.trade, no.open, no.name], [null, false, 'Jon']);
  assert.equal(no.why, `To trade with others you need a password and ${EARN_FIRST} coins earned here. You have earned 42 so far. The ${PAY.welcome} you started with and coins for friends, visitors, hearts or given quarters do not count.`);
  await sleep(100);
  assert.equal(jon.got('economy.trade-asked').length, 0);

  await ivy.http('POST', '/api/claim', { password: PASS });                               // one of the two is done: only the other is named
  assert.match((await ivy.request('economy.trade', { user: jon.me.id })).why, /you need 100 coins earned here/);
  eco.reward(jon.me.id, { coins: EARN_FIRST }, 'For the test', 'test:jon');
  assert.match(eco.mayGive(jon.me.id), /^Add a password/);

  const asks = await ivy.request('economy.trade', { user: ann.me.id });                    // somebody who can give may be asked, and both know who can
  assert.deepEqual(asks.may, { from: false, to: true });
  assert.deepEqual((await ann.next('economy.trade-asked', d => d.trade === asks.trade)).may, { from: false, to: true });
  await ivy.request('economy.trade-leave', { trade: asks.trade });
  await ivy.close(); await jon.close();
});

test('whoever offers more than is left hears that the offer came down', async () => {
  give(cat, PRISM, 2);
  const offer = offers.put(cat.me.id, BOARD, { stack: stackOf(cat, PRISM).id, qty: count(cat, PRISM), price: 9 });
  cat.clear();
  k.inventory.remove(cat.me.id, PRISM, 1);
  assert.match((await cat.next('notice')).text, /no longer for sale.*The offer was taken down/);
  assert.equal(offers.get(offer.id), null);
});

test('somebody who earns enough at the table may give from then on', async () => {
  const eve = await s.client({ name: 'Eve', password: PASS });
  await eve.enter('overglass');
  together(cat, eve);
  give(eve, WIRE, 2);
  const trade = await table(cat, eve), lots = [{ stack: stackOf(eve, WIRE).id, qty: 1 }];
  await assert.rejects(eve.request('economy.trade-put', { trade, lots, coins: 0 }), /earned/);
  eve.clear();
  earn(eve);
  assert.equal((await eve.next('economy.trade-state')).give, null);
  await eve.request('economy.trade-put', { trade, lots, coins: 0 });
  await eve.request('economy.trade-leave', { trade });
  await eve.close();
});
