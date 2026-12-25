// Tables, tickets and prizes: what counts, what is paid, what a prize costs, and that all of it is still there tomorrow. Owner: W16.4.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PROP, STATE, TICKET, boardOf } from '../shared/ids.js';
import { GAMES, gameOf } from '../shared/games/index.js';
import { HZ } from '../shared/sim.js';
import { Tape } from '../shared/tape.js';
import { PAY, PRIZES, SHOP } from '../shared/defs/prizes.js';
import { GOALS } from '../shared/defs/goals.js';
import { live } from '../server/scores.js';
import { worthOf } from '../server/scores/tickets.js';
import { server, sleep } from '../../../tools/testkit.mjs';

const DATA = path.resolve(`.tmp/w16-4/data-${process.pid}`), DAY = 86400000, PASSWORD = 'lanterns at noon';
const IDA = gameOf('tram').ida;
let s, k, ann, bob, room, heard, no = 5000;

const id = c => c.me.id, tickets = c => k.inventory.count(id(c), TICKET), player = c => k.rooms.playerOf(id(c));
const tables = (c, game = 'tram') => c.request('arcade.tables', { game });
const lineOf = (list, c) => list.find(e => e.userId === id(c));
/** A finished run as server/cabinets.js hands it over. */
const run = (c, score, more = {}) => ({ userId: id(c), game: 'tram', run: ++no, score, frames: 40 * HZ, counts: true, mode: 'solo', won: null, partner: null, state: {}, room, prop: { id: 'p_test' }, ...more });
const settle = (...args) => live.scores.settle(run(...args));
/** Moves the clock of the whole server. */
function shift(ms) { const now = k.now; k.now = () => now() + ms; return () => { k.now = now; }; }

async function begin(only = ['core', 'avatars', 'economy', 'arcade']) {
  s = await server({ only, data: DATA });
  k = s.kernel;
  heard = [];
  k.bus.on('arcade:score', e => heard.push(e));
  ann = await s.client({ name: 'Ann', password: PASSWORD });
  bob = await s.client({ name: 'Bob', password: PASSWORD });
  await ann.enter('tuppenny');
  await bob.enter('tuppenny');
  room = player(ann).room;
}
before(async () => { fs.rmSync(DATA, { recursive: true, force: true }); await begin(); });
after(async () => { await s?.stop(); fs.rmSync(DATA, { recursive: true, force: true }); });

test('an empty house: only Ida stands on the tables, and she is nobody\'s user', async () => {
  for (const g of GAMES) {
    const t = await tables(ann, g.id);
    assert.deepEqual(t.ever.map(e => [e.rank, e.initials, e.score, e.ida, e.userId]), [[1, 'IDA', g.ida, true, null]]);
    assert.deepEqual([t.today, t.mine, t.tickets], [[], null, 0]);
  }
  await assert.rejects(tables(ann, 'chess'), /no such game/);
  assert.equal(k.users.byName('Ida'), null);
});

test('a better run replaces the own line, a worse one does not', async () => {
  const first = settle(ann, 900), worse = settle(ann, 400), better = settle(ann, 1500);
  assert.deepEqual([first.best, first.counted, first.rank, first.record], [true, true, 2, false]);
  assert.deepEqual([worse.best, worse.mine, worse.counted], [false, 900, true]);
  assert.deepEqual([better.best, better.mine], [true, 1500]);
  // The next goal is an early evening of Ida's, never one that is passed already, and her great line only when those are behind.
  assert.deepEqual([first.next.score, worse.next.score, better.next.score], [1200, 1200, 3000]);
  assert.match(better.next.label, /BRAKE/);
  const t = await tables(ann);
  assert.deepEqual([t.next.score, t.next.ida], [3000, true]);
  assert.deepEqual(t.ever.map(e => [e.initials === 'IDA', e.score]), [[true, IDA], [false, 1500]]);
  assert.equal(t.today.length, 1);
  assert.deepEqual([lineOf(t.today, ann).score, t.mine.score, t.mineToday.score], [1500, 1500, 1500]);
  assert.equal(settle(ann, 0).counted, false);
});

test('arcade:score comes once for a run that counts, a record only above everybody and Ida', async () => {
  heard.length = 0; bob.clear();
  settle(bob, 700);
  settle(bob, IDA);                                                        // level with her is not above her
  const top = settle(bob, IDA + 10);
  settle(bob, IDA + 5);
  const still = settle(ann, 5000, { counts: false });
  assert.deepEqual(heard, [[700, false], [IDA, false], [IDA + 10, true], [IDA + 5, false]].map(([score, record]) => ({ userId: id(bob), cabinet: 'tram', score, record })));
  assert.deepEqual([top.rank, top.record, top.next], [1, true, null]);
  assert.deepEqual([still.counted, still.tickets], [false, 0]);
  assert.match(still.why, /slower than the clock/);
  assert.equal(still.next.score, IDA, 'five thousand is past all her early evenings');
  const told = await bob.next('arcade.record');
  assert.deepEqual([told.game, told.name, told.score, told.before.initials, told.before.score], ['tram', 'Bob', IDA + 10, 'IDA', IDA]);
  assert.deepEqual(room.state.get(STATE.tops).tram, { initials: k.users.get(id(bob)).initials, score: IDA + 10, ida: false });
  assert.deepEqual((await tables(ann)).ever.map(e => e.name), ['Bob', 'Ida', 'Ann']);
});

test('two who play together hold one record, and both are on the table', () => {
  const { ida } = gameOf('lamps'), shared = { game: 'lamps', mode: 'together', run: ++no };
  const a = live.scores.settle({ ...run(ann, ida + 40), ...shared, partner: id(bob) }), b = live.scores.settle({ ...run(bob, ida + 40), ...shared, partner: id(ann) });
  assert.deepEqual([a.record, b.record], [true, true]);
  const records = k.use('arcade').records(10);
  assert.deepEqual(records.filter(r => r.game === 'lamps').map(r => [r.title, r.name, r.score]), [['LAMPLIGHTERS', 'Ann and Bob', ida + 40]]);
  assert.deepEqual(records.map(r => r.game), ['lamps', 'tram']);
});

test('a match against a friend pays tickets and touches no table', async () => {
  heard.length = 0;
  const had = [tickets(ann), tickets(bob)], match = { game: 'watch', mode: 'versus', run: ++no };
  const a = live.scores.settle({ ...run(ann, 30), ...match, won: true, partner: id(bob) }), b = live.scores.settle({ ...run(bob, 0), ...match, won: false, partner: id(ann) });
  assert.deepEqual([a.tickets, b.tickets, a.counted], [PAY.won, PAY.played, false]);
  assert.deepEqual([tickets(ann) - had[0], tickets(bob) - had[1]], [PAY.won, PAY.played]);
  assert.equal(settle(ann, 5, { game: 'watch', mode: 'versus', won: true, frames: 3 * HZ }).tickets, 0);          // given up at once
  assert.equal((await tables(ann, 'watch')).ever.length, 1);
  assert.equal(heard.length, 0);
});

test('the same run never pays twice, and a better run pays more', () => {
  const small = settle(ann, 200), one = run(ann, IDA / 2), had = tickets(ann), paid = live.scores.settle(one), again = live.scores.settle(one);
  assert.ok(paid.tickets > small.tickets, `${paid.tickets} against ${small.tickets}`);
  assert.deepEqual([again.tickets, again.counted], [0, false]);
  assert.equal(tickets(ann) - had, paid.tickets);
});

test('no points, no tickets; below Ida\'s first evening one to five that grow with the score, and never less for more', () => {
  for (const game of GAMES) {
    const first = GOALS[game.id].steps[0][0], worth = (score, more) => worthOf({ mode: 'solo', score, frames: 40 * HZ }, game, more);
    assert.deepEqual([worth(0), worth(0, { best: true }), worth(1, { best: true }), worth(first / 2), worth(first - 1)], [0, 0, 1, 3, 5], game.id);
    for (let score = 1, before = 0; score <= game.ida; score += Math.ceil(first / 50)) {
      const now = worth(score);
      assert.ok(now >= before, `${game.id}: ${score} points pay ${now}, fewer paid ${before}`);
      before = now;
    }
    assert.ok(worth(first, { best: true }) > 5, game.id);
  }
});

test('the limit of the day holds and is told in words; after midnight there is more', () => {
  const start = live.runs.ticketsToday(id(ann)), had = tickets(ann);
  let last = null;
  for (let i = 0; i < 40 && !last?.why; i++) last = settle(ann, IDA * 2, { game: 'tram' });
  assert.match(last.why, /That makes 400 tickets today/);
  assert.equal(tickets(ann) - had, PAY.day - start);
  const none = settle(ann, 900);
  assert.equal(none.tickets, 0);
  assert.match(none.why, /all 400 tickets of today.*midnight/);
  assert.equal(none.counted, true);                                          // the table does not care about tickets
  const back = shift(DAY);
  try { assert.ok(settle(ann, 900).tickets > 0); } finally { back(); }
});

test('at midnight today\'s table is empty, the other one stays, and Ida is still there', async () => {
  const before = await tables(ann), turn = room.state.get('arcade.lines').coin, back = shift(2 * DAY);
  assert.ok(before.today.length >= 2);
  try {
    live.scores.turnPage();
    const now = await tables(ann);
    assert.deepEqual(now.today, []);
    assert.equal(now.mineToday, null);
    assert.deepEqual(now.ever, before.ever);
    assert.ok(now.ever.some(e => e.ida));
    assert.ok(room.state.get('arcade.lines').coin > turn);                   // boards and open panels hear of it
  } finally { back(); live.scores.turnPage(); }
});

test('a prize costs tickets once, and only at the counter', async () => {
  const me = player(ann), counter = room.props.all(PROP.counter)[0] ?? room.props.add({ type: PROP.counter, x: me.x, y: me.y, z: me.z - 2, yaw: 0 }, { save: false });
  const cheap = PRIZES[0], dear = PRIZES.at(-1), offerOf = (shop, item) => shop.offers.find(o => o.item === item);
  const near = () => me.teleport(counter.x + Math.sin(counter.yaw) * 1.6, counter.y + 0.05, counter.z + Math.cos(counter.yaw) * 1.6);
  const buy = o => ann.request('economy.buy', { shop: SHOP, offer: o.offer, qty: 1, price: o.price });
  await assert.rejects(ann.request('economy.buy', { shop: SHOP, offer: `1/${cheap.id}`, qty: 1, price: cheap.data.tickets }), /Walk up/);
  near();
  ann.clear();
  await ann.request('prop.use', { id: counter.id });
  const shop = await ann.next('economy.open-shop');
  assert.deepEqual([shop.pay, shop.offers.length], [TICKET, PRIZES.length]);
  assert.deepEqual(shop.offers.map(o => o.price).sort((a, b) => a - b), PRIZES.map(p => p.data.tickets));

  const had = tickets(ann), coins = k.wallet.balance(id(ann));
  await buy(offerOf(shop, cheap.id));
  assert.deepEqual([tickets(ann), k.inventory.count(id(ann), cheap.id), k.wallet.balance(id(ann))], [had - cheap.data.tickets, 1, coins]);
  k.inventory.remove(id(ann), TICKET, tickets(ann) - cheap.data.tickets);
  const both = await Promise.allSettled([buy(offerOf(shop, cheap.id)), buy(offerOf(shop, cheap.id))]);              // tickets for one, two clicks
  assert.deepEqual([both.filter(r => r.status === 'fulfilled').length, tickets(ann), k.inventory.count(id(ann), cheap.id)], [1, 0, 2]);
  await assert.rejects(buy(offerOf(shop, dear.id)), /costs 2.?000 .*Ticket/);
  me.teleport(counter.x + Math.sin(counter.yaw) * 14, counter.y + 0.05, counter.z + Math.cos(counter.yaw) * 14);
  await assert.rejects(buy(offerOf(shop, cheap.id)), /walked away/);
  assert.deepEqual([tickets(ann), k.inventory.count(id(ann), cheap.id), k.inventory.count(id(ann), dear.id)], [0, 2, 0]);
});

test('a real run at a real machine ends up on the table', async () => {
  const cab = room.props.all(PROP.cabinet).find(p => p.data.game === 'wires'), game = gameOf('wires'), realNow = k.now;
  player(bob).teleport(cab.x + Math.sin(cab.yaw), cab.y + 0.05, cab.z + Math.cos(cab.yaw));
  heard.length = 0;
  const asked = await bob.request('arcade.play', { id: cab.id }), begun = { ...asked, ...await bob.request('arcade.start', { id: cab.id, run: asked.run }) }, tape = new Tape(game, begun.seed, begun.opts), done = bob.next('arcade.result', null, 20000);
  let ahead = 0, held = 0;
  k.now = () => realNow() + ahead;
  try {
    while (!tape.over) {
      const keys = [];
      for (let i = 0; i < 300 && !tape.over; i++) {
        const want = tape.frame < 45 * HZ ? game.demo(tape.state, 0) : 0;      // plays for a while, then falls asleep
        if (want !== held && Number.isInteger(want)) { held = want; keys.push([tape.frame, held]); tape.push(0, tape.frame, held); }
        tape.step();
      }
      ahead += 5000;
      await bob.request('arcade.keys', { id: cab.id, run: begun.run, upto: tape.frame, keys });
    }
    const r = await done;
    assert.deepEqual([r.game, r.score, r.counted, r.best], ['wires', tape.state.score, true, true]);
    assert.ok(r.score > 0 && r.tickets > 0);
    assert.deepEqual(heard.map(e => [e.cabinet, e.score]), [['wires', r.score]]);
    assert.equal(k.db.get('SELECT score FROM scores WHERE board = ? AND user_id = ?', boardOf('wires'), id(bob)).score, r.score);
  } finally { k.now = realNow; }
});

test('new letters stand on the tables at once, and nobody can be Ida', async () => {
  const turn = room.state.get('arcade.lines').tram;
  await ann.request('me.update', { initials: 'QED' });
  assert.equal(lineOf((await tables(bob)).ever, ann).initials, 'QED');
  assert.ok(room.state.get('arcade.lines').tram > turn);
  await assert.rejects(ann.request('me.update', { initials: 'IDA' }));
});

test('tickets, tables and records are still there after a restart', async () => {
  settle(bob, 1200);
  const before = { ever: (await tables(ann)).ever, records: k.use('arcade').records(20), have: [tickets(ann), tickets(bob)] };
  assert.ok(before.records.length >= 2 && before.have[1] > 0);
  await s.stop();
  await begin();
  const t = await tables(ann);
  assert.deepEqual({ ever: t.ever, records: k.use('arcade').records(20), have: [t.tickets, k.use('arcade').tickets(id(bob))] }, before);
  assert.equal(settle(ann, 900).tickets, 0);                                 // the limit of the day has not been forgotten either
});

test('whoever leaves for good takes every line along', async () => {
  const gone = id(bob), left = await s.http('POST', '/api/account/delete', { name: 'Bob', password: PASSWORD }, bob.cookie);
  assert.equal(left.status, 200, left.text);
  await sleep(900);
  const t = await tables(ann);
  assert.ok(!t.ever.some(e => e.userId === gone) && t.ever.some(e => e.ida));
  assert.equal(k.db.get('SELECT count(*) AS n FROM arcade_runs WHERE user_id = ?', gone).n, 0);
});

test('without the economy tickets are still paid, and the counter says that it is closed', async () => {
  await s.stop();
  fs.rmSync(DATA, { recursive: true, force: true });
  await begin(['core', 'arcade']);
  const got = settle(ann, 900), me = player(ann);
  assert.ok(got.tickets > 0);
  assert.equal(tickets(ann), got.tickets);
  const counter = room.props.add({ type: PROP.counter, x: me.x, y: me.y, z: me.z, yaw: 0 }, { save: false });
  await assert.rejects(ann.request('prop.use', { id: counter.id }), /closed right now/);
});
