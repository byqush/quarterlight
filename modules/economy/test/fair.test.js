// What somebody agreed to is what they get: things that are dyed after they were offered, and lines that die without a word in the middle of a trade.
import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { server, sleep } from '../../../tools/testkit.mjs';
import { BOARD, EARN_FIRST } from '../shared/rules.js';

const PASS = 'lanterns at noon', RED = ['#ff0000'];
let s, k, eco, offers, ann, bob, visor, last = null;

const coins = () => [ann, bob].map(c => k.wallet.balance(c.me.id)), owner = id => k.inventory.get(id).userId;
before(async () => {
  s = await server({ only: ['core', 'economy', 'avatars'] });
  k = s.kernel; eco = k.use('economy');
  ({ offers } = (await import('../server/index.js')).default.eco);
  ann = await s.client({ name: 'Ann', password: PASS });
  bob = await s.client({ name: 'Bob', password: PASS });
  for (const c of [ann, bob]) { await c.enter('overglass'); eco.reward(c.me.id, { coins: EARN_FIRST }, 'For the test', `test:${c.me.id}`); k.wallet.grant(c.me.id, 900, 'For the test'); }
  visor = k.reg.items.where(d => d.slot && d.tradable && d.kind === 'wearable')[0];
});
after(() => s?.stop());
beforeEach(async () => {
  if (last) await bob.request('economy.trade-leave', { trade: last });      // a test that failed leaves no table to the next one
  const at = k.rooms.playerOf(ann.me.id);
  k.rooms.playerOf(bob.me.id).teleport(at.x + 1, at.y, at.z);
  ann.clear(); bob.clear();
});

/** Something of Bob's that glows red, and the way to set it back. */
async function glowing() {
  const { id } = eco.give(bob.me.id, visor.id, 1);
  eco.give(bob.me.id, 'avatars:pot-glow', 1);
  await bob.request('avatars.dye', { stack: id, colors: RED, finish: 'glow' });
  return id;
}
const plain = id => bob.request('avatars.dye', { stack: id, colors: visor.data.colors.slice(0, 3), finish: 'plain' });
/** Bob's thing against 100 coins of Ann's. Returns the table and its version; with lit, both have agreed. */
async function table(stack, lit = false) {
  const { trade } = await ann.request('economy.trade', { user: bob.me.id });
  last = trade;
  await bob.request('economy.trade-answer', { trade, yes: true });
  if (stack) await bob.request('economy.trade-put', { trade, lots: [{ stack, qty: 1 }], coins: 0 });
  const { version } = await ann.request('economy.trade-put', { trade, lots: [], coins: 100 });
  if (lit) for (const c of [ann, bob]) await c.request('economy.trade-ready', { trade, version, ready: true });
  return { trade, version };
}
const over = (c, trade) => c.next('economy.trade-over', d => d.trade === trade, 6000);

test('a thing that is dyed after it was offered comes off the board and the counter, and its owner hears why', async () => {
  for (const place of [BOARD, 'prop:somewhere']) {
    const id = await glowing(), offer = offers.put(bob.me.id, place, { stack: id, qty: 1, price: 300 }), before = coins();
    bob.clear();
    await plain(id);
    assert.equal(offers.get(offer.id), null, place);
    assert.match((await bob.next('notice')).text, /no longer for sale: it looks different now/);
    await assert.rejects(ann.request('economy.take', { offer: offer.id, price: 300 }), /taken back/);
    assert.deepEqual([coins(), owner(id)], [before, bob.me.id]);
    assert.ok(offers.put(bob.me.id, place, { stack: id, qty: 1, price: 20 }).id, 'he can offer it as it is now');
    offers.clear(place);
  }
});

test('dyeing something else leaves an offer alone', async () => {
  const id = await glowing(), other = await glowing(), offer = offers.put(bob.me.id, BOARD, { stack: id, qty: 1, price: 300 });
  await plain(other);
  assert.ok(offers.get(offer.id));
  offers.clear(BOARD);
});

test('at an open table both see the change, and nobody can agree to what lay there before', async () => {
  const id = await glowing(), { trade, version } = await table(id);
  await plain(id);
  const now = await ann.next('economy.trade-state', d => d.note);
  assert.match(now.note, /^Bob has changed /);
  assert.equal(now.other.lots[0].meta, null);
  await assert.rejects(ann.request('economy.trade-ready', { trade, version, ready: true }), /has changed/);
  for (const c of [ann, bob]) await c.request('economy.trade-ready', { trade, version: now.version, ready: true });      // she takes it as it is
  assert.equal((await over(ann, trade)).done, true);
  assert.equal(owner(id), ann.me.id);
});

test('in the three seconds a change ends the trade, also when nobody tells of it', async () => {
  for (const change of [plain, id => k.inventory.setMeta(id, null)]) {
    const id = await glowing(), before = coins(), { trade } = await table(id, true);
    await change(id);
    const end = await over(ann, trade);
    assert.deepEqual([end.done, /^Bob has changed .*Nothing changed hands\.$/.test(end.reason)], [false, true]);
    assert.deepEqual([coins(), owner(id)], [before, bob.me.id]);
  }
});

test('a page can ask how its trade ended, and only the two who sat there hear it', async () => {
  const { trade } = await table(null, true);
  await over(bob, trade);
  assert.deepEqual(await ann.request('economy.trade-leave', { trade }), { done: true });
  const next = await table(null);
  assert.deepEqual(await bob.request('economy.trade-leave', { trade: next.trade }), { done: false });
  assert.deepEqual(await ann.request('economy.trade-leave', { trade: next.trade }), { done: false });
  assert.deepEqual(await ann.request('economy.trade-leave', { trade: 't_never' }), { done: null });
  const cat = await s.client({ name: 'Cat' });
  await cat.enter('overglass');
  assert.deepEqual(await cat.request('economy.trade-leave', { trade }), { done: null });
  await cat.close();
});

test('a new line in place of one that died without a word ends the trade: nothing is swapped, and she can ask again', async () => {
  const before = coins(), { trade } = await table(null, true);
  let offline = 0;
  const off = k.bus.on('user:offline', () => { offline++; });
  const line = new WebSocket(`${s.url.replace('http', 'ws')}/ws?asks=1`, { origin: s.url, headers: { cookie: ann.cookie } });
  try {
    await new Promise((done, failed) => { line.once('open', done); line.once('error', failed); });
    const end = await over(bob, trade);
    assert.deepEqual([end.done, end.reason], [false, 'Ann lost the connection. Nothing changed hands.']);
    assert.equal(offline, 0, 'nobody went offline, so this is the case that was missed');
    await sleep(3200);
    assert.deepEqual(coins(), before);
  } finally { off(); line.terminate(); }
  while (k.users.isOnline(ann.me.id)) await sleep(10);
  await ann.reconnect();
  await ann.enter('overglass');
  const at = k.rooms.playerOf(ann.me.id);
  k.rooms.playerOf(bob.me.id).teleport(at.x + 1, at.y, at.z);
  const again = await ann.request('economy.trade', { user: bob.me.id });
  assert.ok(again.trade);
  await ann.request('economy.trade-leave', { trade: again.trade });
});

test('when the server stops, both at the table hear it, also when both had agreed', async () => {       // the last test: afterwards the modules believe that the house is closed
  const before = coins(), { trade } = await table(null, true);
  k.bus.emit('server:stop', {});
  for (const c of [ann, bob]) {
    const end = await over(c, trade);
    assert.deepEqual([end.done, end.reason], [false, 'The house is closing for a moment. Nothing changed hands.']);
  }
  await sleep(3200);
  assert.deepEqual(coins(), before);
});
