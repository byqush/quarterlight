// Ways to make coins out of nothing that somebody has walked on a real server: new names that lift each other over the line and hand everything to one purse.
// Everything here goes over the network, the way a player would do it. First Light has its own test in modules/terrain/test/light.test.js.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { makeCell } from '../../../shared/cells.js';
import { MSG as HUNT } from '../../hunt/shared/ids.js';
import { DAY_CAP, EARN_FIRST, PAY, TELL } from '../shared/rules.js';

const PASS = 'lanterns at noon', real = performance.now.bind(performance);
let s, k, eco, main, ahead = 0, letters = 0;
performance.now = () => real() + ahead;                    // the clock of the server reads it: so tomorrow can come

const coins = c => k.wallet.balance(c.me.id);
const lines = new RegExp(`${EARN_FIRST} coins earned here`);
/** Everything a new name gets within seconds: a world, a block, a light. */
async function settle(c) {
  await c.enter('overglass');
  const { card } = await c.request('worlds.create', { name: `${c.name} Place`, template: 'core:void', seed: 1 });
  await c.enter(card.id);
  const r = await c.edit([Math.floor(c.you.x) + 2, Math.floor(c.you.y) + 1, Math.floor(c.you.z) + 2, makeCell(1)]);
  assert.ok(r.ok, r.reason);
  await c.request('worlds.ignite', { world: card.id });
  await sleep(80);
  return card.id;
}
const befriend = async (a, b) => { await a.request('social.friend.ask', { to: b.me.id }); await b.request('social.friend.answer', { from: a.me.id, yes: true }); };
const send = (from, to, n) => from.request('social.letter.send', { to: to.me.id, text: 'For you.', coins: n, gifts: [], key: `press${++letters}` });

before(async () => {
  s = await server({ only: ['core', 'economy', 'worlds', 'build', 'social', 'hunt'] });
  k = s.kernel; eco = k.use('economy');
  main = await s.client({ name: 'Mara', password: PASS });
  main.home = await settle(main);
});
after(() => { performance.now = real; return s?.stop(); });

test('new names that befriend, visit, like and give each other their quarters cannot feed one purse', async () => {
  const ring = [];
  for (let i = 1; i <= 4; i++) { const c = await s.client({ name: `Ring ${i}`, password: PASS }); c.home = await settle(c); ring.push(c); }
  for (let i = 0; i < ring.length; i++) { for (let j = i + 1; j < ring.length; j++) await befriend(ring[i], ring[j]); await befriend(ring[i], main); }
  for (const c of ring) for (const other of ring) if (other !== c) { await c.enter(other.home); await c.request('worlds.like', { world: other.home, on: true }); }
  const [one, two] = ring;
  for (const c of [one, two]) { await c.enter('overglass'); k.use('hunt').clue(c.me.id, 'first'); }
  const at = k.rooms.playerOf(one.me.id);
  k.rooms.playerOf(two.me.id).teleport(at.x + 1, at.y, at.z, 0);
  await sleep(300);
  const had = [coins(one), coins(two)];
  for (const [from, to] of [[one, two], [two, one]]) { to.clear(); const { id } = await from.request(HUNT.give, { to: to.me.id }); await to.request(HUNT.answer, { id, yes: true }); await sleep(100); }
  assert.deepEqual([coins(one) - had[0], coins(two) - had[1]], [40, 40], 'twenty for giving, twenty for being given: the gift is worth the name on it');

  const purse = coins(main);
  for (const c of ring) {
    assert.ok(coins(c) > EARN_FIRST, `${c.name} has ${coins(c)} in the purse`);
    await assert.rejects(send(c, main, coins(c)), lines);
  }
  assert.equal(coins(main), purse, 'nothing arrived');
  for (const c of ring) await c.close();
});

test('a new name without a password cannot pour its purse into an offer', async () => {
  eco.reward(main.me.id, { coins: EARN_FIRST }, 'Has played', 'race:main');
  const gil = await s.client({ name: 'Gil' });
  await settle(gil); await befriend(gil, main);
  await main.enter('overglass'); await gil.enter('overglass');
  const { offers } = (await import('../server/index.js')).default.eco, wire = k.inventory.add(main.me.id, 'economy:copper-wire', 1);
  const price = coins(gil), offer = offers.put(main.me.id, 'board', { stack: wire.id, qty: 1, price }), purse = coins(main), board = k.rooms.ofUser(gil.me.id).props.all('economy:board')[0];
  if (board) { k.rooms.playerOf(gil.me.id).teleport(board.x + 1, board.y, board.z + 1.5, 0); await sleep(200); }
  await assert.rejects(gil.request('economy.take', { offer: offer.id, price }), board ? lines : undefined);
  assert.throws(() => offers.take(gil.me.id, offer.id, price), lines, 'whatever way it comes');
  assert.deepEqual([coins(gil), coins(main)], [price, purse]);
  offers.withdraw(main.me.id, offer.id);
  await gil.close();
});

test('a visitor brings coins, and a line about it only to an owner who is somewhere else', async () => {
  const owen = await s.client({ name: 'Owen' }), home = await settle(owen), paid = () => owen.next(TELL.paid, d => d.coins === PAY.visitor), seen = [];
  for (const name of ['Vera', 'Walt']) {
    const c = await s.client({ name }), news = paid();
    await c.enter(home);
    seen.push((await news).quiet);
    await c.close();
    await owen.enter('overglass');
  }
  assert.deepEqual(seen, [true, false], 'whoever stands there has read who came');
  await owen.close();
});

test('visitors and hearts stop at their own limits, however many names come', async () => {
  const start = coins(main), guests = [], limit = 20;
  for (let i = 0; i < limit; i++) { const c = await s.client({ name: `Guest ${i}` }); await c.enter(main.home); await c.request('worlds.like', { world: main.home, on: true }); guests.push(c); }
  assert.ok(limit * PAY.visitor > DAY_CAP.visit && limit * PAY.like > DAY_CAP.like, 'more came than are paid for');
  await sleep(100);
  const { visit, like } = Object.fromEntries(k.db.all('SELECT source, coins FROM economy_days WHERE user_id = ?', main.me.id).map(r => [r.source, r.coins]));
  assert.deepEqual([visit, like], [DAY_CAP.visit, DAY_CAP.like]);
  assert.equal(coins(main) - start, DAY_CAP.visit + DAY_CAP.like);
  for (const c of guests) await c.close();
});

test('somebody who only builds may send a present on the second evening', async () => {
  const ivy = await s.client({ name: 'Ivy', password: PASS });
  await settle(ivy); await befriend(ivy, main);
  await assert.rejects(send(ivy, main, 10), lines);
  await ivy.close();
  ahead += 86400000;
  const again = await s.client({ name: 'Ivy', password: PASS });
  await again.enter('overglass'); await sleep(100);
  const had = coins(again), purse = coins(main);
  assert.equal(eco.mayGive(again.me.id), null, `${PAY.built} for the block, ${PAY.ignite} for the light, ${PAY.daily} for coming back`);
  await send(again, main, 10);
  assert.deepEqual([coins(again), coins(main)], [had - 10, purse + 10]);
  await again.close();
});
