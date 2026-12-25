// Every lamp at once: what is counted before it, how it begins, the needle for everybody, who is on the plaque, what is paid once and only once, and that nothing
// of it is lost or stays dark when people leave, time runs out or the server goes down. Owner: L19.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { MSG, PROP } from '../shared/ids.js';
import { REACH, SLACK, TIME, WIDE, field, meterAt, needle } from '../shared/raid.js';
import { DOORS, GREAT, NIGHT, SHOW, SPAN, STANDS, crowd, glow, handsFor, met, script, slotOf, turn } from '../shared/great.js';
import { server, sleep } from '../../../tools/testkit.mjs';

const LINES = [script(true), script(false)];

// The same evening at a quicker pace. The server under test runs in this process and reads the same objects.
Object.assign(TIME, { warnBell: 300, warn: 300, hang: 500, guard: 900, busy: 6000, won: 1200, gone: 1200, stamp: 700, alone: 900 });
Object.assign(SPAN, { gather: 300, again: 300, dark: 900, lost: 600, alone: 1200 });
Object.assign(NIGHT, { lamps: 300, meter: 500 });
Object.assign(SHOW, { ground: 100, wave: 200, lit: 400, minute: 900, shout: 1000, puff: 1100, paid: 1600, plaque: 1800, relit: 2000, end: 2300 });

const until = async (what, fn, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { const v = fn(); if (v) return v; await sleep(20); } throw new Error(`waited in vain: ${what}`); };
const folder = () => { mkdirSync('.tmp/f-great', { recursive: true }); return mkdtempSync(path.resolve('.tmp/f-great/data-')); };

async function city(opts = {}) {
  const s = await server({ only: ['core', 'hub', 'economy', 'folk'], verbose: !!process.env.LOUD, ...opts }), { kernel: k } = s;
  const part = (await import('../server/index.js')).default.folk;
  if (part.street) part.street.route = async (r, from, to) => [[to[0] + 0.6, to[1], to[2] + 0.6], to];         // everybody is quick here
  const x = { s, k, part, great: part.raid.great, room: null, c: null };
  x.join = async (name, password = `lanterns of ${name}`) => {
    const who = await s.client({ name, password });
    await who.enter('overglass');
    x.room = k.rooms.byWorld(k.worlds.bySlug('overglass').id).find(r => r.instance === 'main');
    x.c = part.raid.of(x.room);
    return who;
  };
  x.me = who => x.room.players.get(who.me.id);
  x.state = () => x.room.state.get(GREAT.state) ?? null;
  x.glass = () => part.mark(x.room.world, 'glass');
  x.fill = () => { while (x.great.book.left()) x.great.door(); };
  x.ring = who => { const m = x.room.world.marks['amalgam-office'][0]; x.me(who).teleport(m.x, m.y, m.z, 0); return who.request('prop.use', { id: x.room.props.all(PROP.bell)[0].id }); };
  return x;
}
/** Takes one small meter off, bolt by bolt. */
async function loosen(x, who, m) {
  const p = x.me(who), [mx, , mz] = meterAt(m.place), { yaw } = m.place;
  while (m.left > 0 && x.c.meters.has(m.id)) {
    p.teleport(mx + Math.sin(yaw) * 0.2 - Math.cos(yaw) * 1.4, m.at[1], mz + Math.cos(yaw) * 0.2 + Math.sin(yaw) * 1.4, 0);
    const [a, b] = field(m.id, m.left, m.of);
    let t = Date.now() + 40;
    while (Math.abs(needle(m.id, m.left, t, m.of) - (a + b) / 2) > 0.02) t += 4;
    await sleep(t - Date.now());
    await who.request(MSG.bolt, { meter: m.id, at: t }).catch(err => { if (!/One press|slipped|off already|stamping/.test(err.message)) throw err; });
    await sleep(TIME.press + 30);
  }
}
const hung = x => [...(x.c?.meters.values() ?? [])].filter(m => m.great);
async function cables(x, who) { await until('the meters hang', () => hung(x).length); for (const m of hung(x)) await loosen(x, who, m); await until('all together', () => x.c.great?.phase === 'meter'); }
const plaza = (x, who) => { const g = x.glass(); x.me(who).teleport(g.x + 14, g.y, g.z, 0); };
/** Everybody presses in the same good moment. */
async function press(x, ...who) {
  const t = x.c.great.moment(Date.now() + 30);
  await sleep(t - Date.now());
  return Promise.all(who.map(w => w.request(GREAT.press, { at: t }).catch(err => err)));
}
async function win(x, ...who) { for (const w of who) plaza(x, w); while (x.c.great.phase === 'meter') await press(x, ...who); }

test('the rules of the evening: enough light, enough hands, and every place lies free around the coin', () => {
  for (let left = GREAT.bolts; left > 0; left--) for (const id of ['great_a', 'great_b', 'great_c']) {
    const [a, b] = glow(id, left), mid = 5000 + (a + b) / 2 * turn(left);
    assert.ok(a >= 0.5 && b < 0.98 && (b - a) * turn(left) > 400, 'late in the round, and long enough for a slow hand');
    assert.equal(met(id, 5000, left, mid), 0);
    assert.equal(met(id, 5000, left, mid + turn(left) * 3), 3);
    assert.equal(met(id, 5000, left, 5000 + 10), -1);
    assert.equal(met(id, 5000, left, 4000), -1, 'before it runs nothing counts');
  }
  assert.deepEqual([1, 2, 3, 8, 40].map(n => handsFor(n)), [1, 2, 2, 4, 20]);
  assert.deepEqual([3, 6, 60].map(rounds => handsFor(8, rounds)), [3, 2, 1], 'nobody waits for ever for hands that are not there');
  const meters = players => [0, 1, 2].map(stand => crowd(players, stand));
  assert.deepEqual([1, 3, 8, 40].map(meters), [[1, 2, 2], [2, 2, 2], [3, 3, 3], [4, 4, 4]]);
  for (let i = 0; i < STANDS.length; i++) for (let n = 0; n < 4; n++) { const [mx, , mz] = meterAt(slotOf({ x: 0, y: 0, z: 0 }, i, n)); assert.equal(Math.hypot(mx - STANDS[i].x, mz - STANDS[i].z).toFixed(2), '1.75', 'the dial stands right before the post'); }
  for (const lines of LINES) { const times = lines.map(([at]) => at); assert.deepEqual(times, [...times].sort((a, b) => a - b), 'one line after the other'); }
});

test('doors that people free are counted, the one Odile Wick takes down is not, and the last one is a call to everybody, wherever they are', async () => {
  const x = await city();
  try {
    const ann = await x.join('Ann'), bob = await x.s.client({ name: 'Bob' });
    assert.deepEqual([x.great.book.left(), x.great.book.of()], [DOORS.first, DOORS.first]);
    x.great.door();
    assert.equal(x.room.state.get(GREAT.count).left, DOORS.first - 1);
    assert.equal(x.k.tryUse('folk.great').left().doors, DOORS.first - 1);
    const call = bob.next(GREAT.message, d => d.what === 'call');            // he is in no world at all
    x.fill();
    await call;
    assert.equal((await bob.request(GREAT.hello, {})).ready, true);
    const come = bob.next(GREAT.message, d => d.what === 'begin');
    assert.equal((await x.ring(ann)).great, true, 'the bell rings in this evening, and no visit');
    assert.equal((await come).by, 'Ann');
    assert.equal(x.state().phase, 'gather');
    assert.equal(x.c.course, null);
    await assert.rejects(x.ring(ann), /all at the coin/);
  } finally { await x.s.stop(); }
});

test('it begins by itself when nobody rings, and waits while a visit is on', async () => {
  const auto = SPAN.auto, x = await city();
  try {
    SPAN.auto = 1500;
    await x.join('Ann');
    assert.equal(x.part.raid.begin(x.room, x.glass()), true);
    x.fill();
    await sleep(2500);
    assert.equal(x.state(), null, 'one thing at a time');
    x.c.course.end();
    await until('it begins', () => x.state());
  } finally { SPAN.auto = auto; await x.s.stop(); }
});

test('one player alone wins it by hand: three cables, one needle, a minute, a line on the plaque, coins and a small lamp, once', async () => {
  const x = await city();
  try {
    const ann = await x.join('Ann'), id = ann.me.id, events = [];
    x.k.bus.on('folk:great', e => events.push(e.state));
    x.fill();
    await x.ring(ann);
    await until('the meters hang', () => hung(x).length);
    assert.deepEqual([0, 1, 2].map(stand => hung(x).filter(m => m.place.stand === stand).length), [1, 2, 2]);
    await assert.rejects(ann.request(GREAT.press, { at: Date.now() }), /cables/);
    await loosen(x, ann, hung(x)[0]);
    assert.equal(x.state().stands.filter(Boolean).length, 1, 'one cable, one third of the city');
    await cables(x, ann);
    plaza(x, ann);
    const { from, left } = x.state(), early = from + 100;
    await sleep(early - Date.now());
    assert.equal((await ann.request(GREAT.press, { at: early })).hit, false);
    await assert.rejects(ann.request(GREAT.press, { at: early + 50 }), /One press in every round/, 'hammering on the key wins nothing');
    assert.equal(x.state().left, left);
    x.me(ann).teleport(x.glass().x + 60, x.glass().y, x.glass().z, 0);
    await assert.rejects(ann.request(GREAT.press, { at: Date.now() }), /Too far/);
    const before = x.k.wallet.balance(id), paid = ann.next(GREAT.message, d => d.what === 'paid', 90000);
    await win(x, ann);
    assert.deepEqual([x.state().phase, x.state().by, x.state().first], ['light', ['Ann'], true]);
    assert.equal(x.great.book.left(), DOORS.next, 'and now twelve');
    assert.equal(x.k.wallet.balance(id), before, 'in the minute nothing is awarded');
    const got = await paid;
    assert.deepEqual([got.coins > 0, got.lamp, x.k.wallet.balance(id) - before], [true, true, got.coins]);
    await until('it is over', () => !x.c.great);
    assert.equal(x.state(), null);
    const plaque = await ann.request(GREAT.names, {});
    assert.deepEqual(plaque.evenings, [{ n: 1, names: ['Ann'] }]);
    assert.equal(x.k.inventory.count(id, GREAT.lamp), 1);

    // The same evening again on the same day: a second line on the plaque, no second pay and no second lamp.
    const rich = x.k.wallet.balance(id), again = ann.next(GREAT.message, d => d.what === 'paid', 150000);
    x.k.tryUse('folk.great').start({ by: 'Ann' });
    await until('it begins', () => x.c.great);
    await cables(x, ann);
    await win(x, ann);
    assert.deepEqual([(await again).coins, x.k.wallet.balance(id) - rich, x.k.inventory.count(id, GREAT.lamp)], [0, 0, 1]);
    assert.equal(x.great.book.left(), DOORS.next, 'a host who starts it does not use up the doors');
    assert.equal((await ann.request(GREAT.names, {})).evenings.length, 2);
    assert.deepEqual(events, ['won', 'won']);
  } finally { await x.s.stop(); }
});

test('in the dark the cord of a bag is easy to find: from farther away than on any other evening, but not from everywhere', async () => {
  const x = await city();
  try {
    const ann = await x.join('Ann'), me = x.me(ann);
    x.fill();
    await x.ring(ann);
    await until('the meters hang', () => hung(x).length);
    const { men } = x.c.great, man = await until('he stands', () => [...men.all()].find(m => m.bag && men.still(m)));
    const behind = far => { const at = men.where(man); me.teleport(at.x + Math.sin(at.yaw) * far, at.y, at.z + Math.cos(at.yaw) * far, 0); }, far = REACH.bag + SLACK + 0.4;
    assert.ok(far < WIDE.bag + SLACK);
    behind(WIDE.bag + SLACK + 0.5);
    await assert.rejects(ann.request(MSG.bag, { no: man.no }), /Too far away/);
    behind(far);
    assert.deepEqual(await ann.request(MSG.bag, { no: man.no }), { ok: true, seen: false });
  } finally { await x.s.stop(); }
});

test('three play: one comes late, one has to leave before the end; whoever did something is on the plaque and is paid, whoever only watched is not', async () => {
  const x = await city();
  try {
    const ann = await x.join('Ann'), bob = await x.join('Bob'), eve = await x.join('Eve');
    x.fill();
    await x.ring(ann);
    await until('the meters hang', () => hung(x).length);
    await loosen(x, bob, hung(x)[0]);
    const his = bob.me.id, purse = x.k.wallet.balance(his);
    await bob.close();                                                       // for good, long before the light
    const cy = await x.join('Cy');
    assert.equal(cy.room.state[GREAT.state].phase, x.state().phase, 'whoever comes late sees what everybody sees');
    await cables(x, ann);
    for (const w of [ann, cy, eve]) plaza(x, w);
    const t = x.c.great.moment(Date.now() + 30), left = x.c.great.left;
    await sleep(t - Date.now());
    const one = await ann.request(GREAT.press, { at: t });
    assert.deepEqual([one.hit, one.out, one.n, one.need, x.c.great.left], [true, false, 1, 2, left], 'one hand is not enough for three');
    const two = await cy.request(GREAT.press, { at: t });
    assert.deepEqual([two.out, x.c.great.left], [true, left - 1]);
    await win(x, ann, cy);
    await until('it is over', () => !x.c.great);
    const [{ names }] = (await ann.request(GREAT.names, {})).evenings;
    assert.deepEqual([...names].sort(), ['Ann', 'Bob', 'Cy']);
    assert.ok(x.k.wallet.balance(his) > purse, 'he is paid although he is not there');
    assert.equal(x.k.inventory.count(his, GREAT.lamp), 1);
    assert.equal(x.k.inventory.count(eve.me.id, GREAT.lamp), 0);
    await assert.rejects(ann.request(GREAT.names, { before: 'all' }));
  } finally { await x.s.stop(); }
});

test('time runs out: nobody is punished, what was done is paid a little, the lamps are free again, and the doors stay counted', async () => {
  const { cables: limit, rest } = SPAN, x = await city();
  try {
    SPAN.cables = 9000; SPAN.rest = 50000;                                  // the last minute before the bell works again
    const ann = await x.join('Ann'), id = ann.me.id;
    x.fill();
    await x.ring(ann);
    await until('the meters hang', () => hung(x).length);
    const before = x.k.wallet.balance(id);
    await loosen(x, ann, hung(x)[0]);
    const tried = ann.next(GREAT.message, d => d.what === 'tried', 20000);
    await until('time is up', () => x.state()?.phase === 'lost');
    assert.equal(hung(x).length, 0);
    const { coins } = await tried;
    assert.ok(coins > 0 && coins <= 25);
    assert.equal(x.k.wallet.balance(id) - before, coins);
    await until('it is over', () => !x.c.great);
    assert.equal(x.state(), null);
    assert.equal(x.great.book.left(), 0);
    assert.equal(x.great.book.evenings, 0);
    await assert.rejects(x.ring(ann), /has to rest first\. In one minute the bell works again\./);
    x.k.tryUse('folk.great').start({ by: 'Ann' });
    await until('a host may start it all the same', () => x.c.great);
  } finally { SPAN.cables = limit; SPAN.rest = rest; await x.s.stop(); }
});

test('the server goes down in every act: the city is not dark, the same evening goes on where it stopped, and it is won, written and paid once', async () => {
  const data = folder();
  let x = await city({ data }), id = '';
  const again = async () => { await x.s.stop(); x = await city({ data }); const ann = await x.join('Ann'); assert.equal(ann.room.state[GREAT.state] ?? null, null, 'nobody arrives in a dark city'); return ann; };
  try {
    let ann = await x.join('Ann');
    id = ann.me.id;
    x.fill();
    await x.ring(ann);
    const evening = x.state().id;
    ann = await again();                                                     // while people gather
    await until('it goes on', () => x.c.great);
    assert.equal(x.state().id, evening);
    await until('the meters hang', () => hung(x).length);
    await loosen(x, ann, hung(x)[0]);
    const done = x.state().stands.map(Boolean);
    ann = await again();                                                     // at the cables
    await until('the others hang again', () => hung(x).length === 4);
    assert.deepEqual(x.state().stands.map(Boolean), done, 'a third of the city keeps its light');
    await cables(x, ann);
    plaza(x, ann);
    while (x.c.great.left === GREAT.bolts) await press(x, ann);
    ann = await again();                                                     // at the Great Meter
    await until('all together', () => x.c.great?.phase === 'meter');
    assert.equal(x.state().left, GREAT.bolts - 1);
    const purse = x.k.wallet.balance(id);
    await win(x, ann);
    assert.equal(x.k.wallet.balance(id), purse);
    ann = await again();                                                     // in the minute of light, before anybody is paid
    const news = await ann.next(GREAT.message, d => d.what === 'paid');
    assert.deepEqual([news.late, news.lamp, news.coins > 0], [true, true, true], 'she was not there when it was paid, so she hears it now');
    await until('she is paid', () => x.k.wallet.balance(id) > purse);
    await until('the city reads who it was', () => JSON.stringify(x.k.rooms.byWorld(x.k.worlds.bySlug('overglass').id)[0].state.get('hub.news') ?? '').includes('Every lamp burned at once, thanks to Ann'));
    const rich = x.k.wallet.balance(id);
    ann = await again();
    await sleep(1500);
    assert.equal(x.c.great, null, 'it is not played again');
    assert.deepEqual([x.k.wallet.balance(id), x.k.inventory.count(id, GREAT.lamp)], [rich, 1]);
    assert.deepEqual((await ann.request(GREAT.names, {})).evenings, [{ n: 1, names: ['Ann'] }]);
  } finally { await x.s.stop(); rmSync(data, { recursive: true, force: true }); }
});

test('everybody leaves: the clock stands still, then the evening is put aside for whoever comes back', async () => {
  const x = await city();
  try {
    let ann = await x.join('Ann');
    x.fill();
    await x.ring(ann);
    await until('the meters hang', () => hung(x).length);
    await loosen(x, ann, hung(x)[0]);
    const { id } = x.state();
    await ann.close();
    await until('put aside', () => !x.c.great, 90000);
    assert.equal(x.state(), null);
    ann = await x.join('Ann');
    await until('taken up again', () => x.c.great);
    assert.deepEqual([x.state().id, x.state().stands.filter(Boolean).length], [id, 1]);
  } finally { await x.s.stop(); }
});

/** An evening of which only so many bolts of the Great Meter are left: it goes on as after a crash. */
async function late(x, left) {
  x.great.book.keep({ id: `great_late${left}`, at: Date.now(), stands: [true, true, true], left, helpers: [] });
  await until('all together', () => x.c.great?.phase === 'meter');
}
const purse = (x, who) => [x.k.wallet.balance(who.me.id), x.k.inventory.count(who.me.id, GREAT.lamp)];

test('whoever wins alone and goes through a door at once is paid there when the city closes, and the city reads the name later', async () => {
  const was = { ...SHOW }, x = await city();
  try {
    Object.assign(SHOW, { paid: 60000, plaque: 61000, relit: 62000, end: 63000 });
    const ann = await x.join('Ann'), own = await x.k.worlds.create({ name: 'Late Light', ownerId: ann.me.id, template: 'core:void', seed: 1, visibility: 'public' });
    await late(x, 1);
    await win(x, ann);
    const [coins, lamps] = purse(x, ann), { room } = x, paid = ann.next(GREAT.message, d => d.what === 'paid', 20000);
    await ann.enter(own.id);
    assert.equal(x.great.book.due(), true);
    room.emptySince = 1;                                                     // as if a minute had gone by
    await until('the city closes', () => room.closed);
    assert.equal((await paid).lamp, true);
    assert.deepEqual([purse(x, ann)[0] > coins, purse(x, ann)[1] - lamps, x.great.book.due()], [true, 1, false]);
    await x.join('Ann');
    await until('the city reads who it was', () => JSON.stringify(x.room.state.get('hub.news') ?? '').includes('Every lamp burned at once, thanks to Ann'));
  } finally { Object.assign(SHOW, was); await x.s.stop(); }
});

test('an evening counts for the day on which it was won, also when it is paid later', async () => {
  const x = await city();
  try {
    const ann = await x.join('Ann'), id = ann.me.id, today = x.part.today(), { book } = x.great;
    book.won([id]);
    assert.equal(x.part.k.store.get('global', 'great-due')[0].day, today);
    x.part.k.store.set('global', 'great-due', [{ n: 1, day: '2020-02-02', users: [id] }, { n: 2, day: today, users: [id] }, { n: 3, day: today, users: [id] }]);
    assert.deepEqual(book.pay().map(p => p.coins > 0), [true, true, false], 'once a day, and none for the other');
  } finally { await x.s.stop(); }
});

test('a pay that cannot be written down is kept and tried again, but not every second', async () => {
  const x = await city();
  try {
    const ann = await x.join('Ann'), { book } = x.great, { pay } = book, { error } = x.part.k.log;
    let tries = 0;
    x.part.k.log.error = () => {};
    book.pay = () => { tries++; throw new Error('the disk is full'); };
    book.won([ann.me.id]);
    await until('the first try', () => tries);
    await sleep(3500);
    assert.deepEqual([tries, book.due()], [1, true]);
    book.pay = pay;
    x.part.k.log.error = error;
    await until('she is paid', () => purse(x, ann)[1] === 1, 15000);
  } finally { await x.s.stop(); }
});

test('nobody touches it: one evening and one call, then it waits for a step, a door, somebody new or the bell, and visits come meanwhile', async () => {
  const was = { ...SPAN }, x = await city();
  try {
    Object.assign(SPAN, { auto: 700, cables: 700, rest: 500, lost: 300 });
    const idle = await x.join('Idle'), other = await x.s.client({ name: 'Builder' }), heard = [], ends = [];
    (async () => { for (;;) heard.push((await other.next(GREAT.message, null, 120000)).what); })().catch(() => {});
    x.k.bus.on('folk:great', e => ends.push(`${e.state} ${e.helpers.length}`));
    const evenings = n => until(`evening ${n} is over`, () => ends.length === n && !x.c.great, 30000), quiet = async n => { await sleep(5000); assert.deepEqual([ends.length, Boolean(x.c.great)], [n, false]); };
    x.fill();
    await evenings(1);
    await quiet(1);
    assert.deepEqual([ends, heard], [['lost 0'], ['call', 'begin']]);
    assert.equal(x.great.ready(), false, 'a normal visit may come');
    assert.equal((await other.request(GREAT.hello, {})).ready, false, 'and nobody is asked to come at every door they go through');
    const p = x.me(idle);
    p.teleport(p.x + 4, p.y, p.z, 0);
    await evenings(2);                                                       // somebody is awake
    await quiet(2);
    x.great.door();
    await evenings(3);
    await quiet(3);
    await x.join('Nora');
    await evenings(4);
    await quiet(4);
    assert.equal((await x.ring(idle)).great, true, 'the bell works at any time');
    assert.deepEqual(heard.filter(w => w === 'call').length, 1);
  } finally { Object.assign(SPAN, was); await x.s.stop(); }
});

test('a blink after the others counts at every bolt, also at the last; from afar, or as a second press in one round, it does not', async () => {
  const x = await city();
  try {
    const [ann, bob, cy, dee, far, twice] = [await x.join('Ann'), await x.join('Bob'), await x.join('Cy'), await x.join('Dee'), await x.join('Far'), await x.join('Twice')], g = x.glass();
    for (const w of [ann, bob, cy, dee, twice]) plaza(x, w);
    x.me(far).teleport(g.x + 100, g.y, g.z, 0);
    await late(x, 2);
    const send = (w, at) => w.request(GREAT.press, { at }).catch(err => err.message), refused = [];
    for (const slow of [dee, cy]) {
      const { left } = x.c.great;
      let t = x.c.great.moment(Date.now() + 1000);
      while (x.c.great.left === left) {
        t = x.c.great.moment(Date.now() + 1000);
        await sleep(t - 700 - Date.now());
        assert.equal((await send(twice, t - 700)).hit, false);
        await sleep(t - Date.now());
        await Promise.all([send(ann, t), send(bob, t)]);
      }
      const got = await send(slow, t);
      assert.deepEqual([got.hit, got.out], [true, true]);
      assert.equal((await send(slow, t)).n, got.n, 'one hand is one hand');
      refused.push(await send(far, t), await send(twice, t));
    }
    assert.ok(refused.every(r => typeof r === 'string'), JSON.stringify(refused));
    assert.deepEqual([...x.state().by].sort(), ['Ann', 'Bob', 'Cy', 'Dee']);
    await until('it is over', () => !x.c.great);
    assert.deepEqual([...x.great.book.names()[0].names].sort(), ['Ann', 'Bob', 'Cy', 'Dee']);
    assert.deepEqual([cy, dee, far, twice].map(w => purse(x, w)[1]), [1, 1, 0, 0]);
    assert.ok(x.part.talk.friendship(cy.me.id, 'odile') > 0, 'she remembers him, too');
  } finally { await x.s.stop(); }
});

test('invented names earn nothing that could be handed on, and a name that leaves for good leaves the plaque', async () => {
  const x = await city();
  try {
    const ann = await x.join('Ann'), guest = await x.s.client({ name: 'Passer' });
    x.great.book.won([ann.me.id, guest.me.id]);
    const paid = x.great.book.pay();
    assert.equal(paid.length, 2);
    assert.deepEqual(x.great.book.pay(), [], 'paid once');
    assert.equal(x.k.reg.items.get(GREAT.lamp).tradable, false);
    assert.ok(paid.every(p => p.coins <= 45));
    assert.equal(typeof x.k.tryUse('economy').mayGive(guest.me.id), 'string', 'whoever has only this evening cannot give coins away');
    x.k.bus.emit('user:remove', { user: x.k.users.get(guest.me.id) });
    assert.deepEqual(x.great.book.names().map(e => e.names), [['Ann']]);
  } finally { await x.s.stop(); }
});
