// The first visit of the Collectors: once in a lifetime, at the door of one's own first world, won alone or with a friend, and never lost to F5 or a dead server.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { BOLT, MSG, PROP, STATE } from '../shared/ids.js';
import { BOLTS, FIRST, REACH, TIME, asideAt, atMeter, field, hits, meterAt, needle, swing } from '../shared/raid.js';
import { SPAN } from '../shared/great.js';
import { server, sleep } from '../../../tools/testkit.mjs';

// The same rules at a quicker pace. The server under test runs in this process and reads the same objects.
Object.assign(TIME, { warnBell: 300, warn: 300, hang: 500, guard: 900, busy: 1100, won: 900, gone: 900, stamp: 700 });
Object.assign(FIRST, { door: 1200, away: 1500 });

const until = async (what, fn, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { const v = await fn(); if (v) return v; await sleep(20); } throw new Error(`waited in vain: ${what}`); };
const PASS = 'lanterns at noon';

async function city(opts = {}) {
  const s = await server({ only: ['core', 'hub', 'economy', 'folk'], verbose: !!process.env.LOUD, ...opts }), { kernel: k } = s;
  const part = (await import('../server/index.js')).default.folk;
  if (part.street) part.street.route = async (r, from, to) => [[to[0] + 0.6, to[1], to[2] + 0.6], to];
  const room = () => k.rooms.byWorld(k.worlds.bySlug('overglass').id).find(r => !r.closed && r.instance === 'main');
  return {
    s, k, part, room, c: () => part.raid.of(room()),
    async person(name) { const p = await s.client({ name, password: PASS }); await p.enter('overglass'); return p; },
    body: p => [...room().players.values()].find(b => b.id === p.me.id),
    first: p => part.raid.first.of(p.me.id),
    note: p => part.memory(p.me.id, 'first', null),
  };
}
/** The first coin of a world, and the place in the ring that comes with it. */
async function light(x, who, name, { visibility = 'public' } = {}) {
  const world = await x.k.worlds.create({ name, ownerId: who.me.id, template: 'core:void', seed: 1, visibility });
  x.k.bus.emit('worlds:ignite', { world, userId: who.me.id });
  if (visibility === 'public') { x.k.bus.emit('world:update', { world, patch: { visibility } }); await until('a door in the ring', () => doorOf(x, world)); }
  return world;
}
const doorOf = (x, world) => x.room().props.all('core:portal').find(p => !p.by && p.data.world === world.id && Math.hypot(p.x - 192.5, p.z - 192.5) < 50) ?? null;
const ready = who => who.request(FIRST.message, { ready: true });
const comes = (x, who) => until('he sets out', async () => (await ready(who).catch(() => ({}))).begun);
const hooded = (x, who) => until('a hood', () => x.first(who)?.m);
async function press(who, m) {
  let t = Date.now() + 40; const [a, b] = field(m.id, m.left, m.of);
  while (Math.abs(needle(m.id, m.left, t, m.of) - (a + b) / 2) > 0.02) t += 4;
  await sleep(t - Date.now());
  return who.request(MSG.bolt, { meter: m.id, at: t });
}
function toMeter(x, who, m) { const [mx, , mz] = meterAt(m.place), { yaw } = m.place; x.body(who).teleport(mx + Math.sin(yaw) * 0.9, m.at[1], mz + Math.cos(yaw) * 0.9, 0); }
async function loosen(x, who, m, left = 0) { toMeter(x, who, m); while (m.left > left) { await press(who, m); await sleep(TIME.press + 30); } }
const paid = (x, who) => x.k.wallet.history(who.me.id).filter(h => h.reason === 'A door is lit again').map(h => h.amount);
const men = x => Object.keys(x.room().state.all()).filter(key => key.startsWith('folk.c.'));

test('a small meter is slower and has more light, and nothing has changed for a big one', () => {
  for (const id of ['meter_a', 'meter_b', 'meter_c', 'meter_d']) for (let left = FIRST.bolts; left > 0; left--) {
    const [a, b] = field(id, left, FIRST.bolts), [c, d] = field(id, left);
    assert.ok(a > 0.08 && b < 0.92 && b - a > d - c, `${id} ${left}`);
    let inside = 0;
    const all = swing(left, FIRST.bolts);
    for (let t = 0; t < all; t += 10) if (hits(id, left, 1e12 + t, FIRST.bolts)) inside++;
    assert.ok(inside * 10 / all > 0.28, 'nearly every third moment is a good one');
    assert.ok(all > swing(left));
  }
  assert.deepEqual([4, 3, 2, 1].map(left => swing(left)), [2900, 2640, 2380, 2120]);
  assert.equal(needle('meter_a', 3, 123456), needle('meter_a', 3, 123456, BOLTS));
  const door = { x: 5, y: 0, z: 9, yaw: 1.2 }, [ax, , az] = asideAt(door), [mx, , mz] = meterAt(door);
  assert.ok(Math.hypot(ax - mx, az - mz) > 2, 'he does not stand where one works');
});

test('one man comes for the door of the first world, is beaten alone in two bolts, pays once and never comes again', async () => {
  const x = await city();
  try {
    const ann = await x.person('Ann');
    assert.deepEqual(await ready(ann), { due: false, begun: false, news: null }, 'nobody comes to somebody without a world');
    const world = await light(x, ann, 'Late Light'), call = ann.next(FIRST.message, d => d.what === 'call');
    assert.equal((await ann.request(FIRST.message, { ready: false })).due, true);
    assert.equal(men(x).length, 0, 'he waits until the browser says that it is quiet');
    await comes(x, ann);
    assert.match((await call).text, /Late Light/);
    assert.equal(x.note(ann).state, 'out');
    assert.equal(men(x).length, 1);
    const him = x.room().state.get(men(x)[0]);
    assert.deepEqual([him.first, him.door, him.name, him.bag], [ann.me.id, doorOf(x, world).id, 'Late Light', false]);
    const m = await hooded(x, ann), [prop] = x.room().props.all(PROP.meter);
    assert.deepEqual([prop.data.left, prop.data.of, prop.data.first, m.door], [2, 2, ann.me.id, doorOf(x, world).id]);
    assert.equal(x.part.k.store.get('global', 'meters', []).length, 0);
    await sleep(TIME.guard + TIME.busy + 600);
    assert.equal(m.left, 2, 'he looks on and screws nothing in again');
    assert.equal(x.room().state.get(STATE.raid) ?? null, null, 'this is no raid: no clock, no strip');

    const won = ann.next(FIRST.message, d => d.what === 'won');
    await loosen(x, ann, m);
    assert.deepEqual((await won).by, ['Ann']);
    assert.deepEqual([paid(x, ann), x.k.inventory.count(ann.me.id, BOLT)], [[FIRST.coins], 1]);
    assert.equal(x.room().props.all(PROP.meter).length, 0);
    await until('he has gone home', () => !men(x).length && !x.first(ann));
    assert.deepEqual(x.note(ann), { state: 'done' });

    await light(x, ann, 'Second Light');
    assert.deepEqual(await ready(ann), { due: false, begun: false, news: null }, 'once in a lifetime');
  } finally { await x.s.stop(); }
});

test('a friend helps, and two newcomers at once each have their own man, door and pay', async () => {
  const x = await city();
  try {
    const ann = await x.person('Ann'), bob = await x.person('Bob'), cy = await x.person('Cy');
    const one = await light(x, ann, 'Late Light'), two = await light(x, bob, 'Low Tide');
    await Promise.all([comes(x, ann), comes(x, bob)]);
    const [a, b] = await Promise.all([hooded(x, ann), hooded(x, bob)]);
    assert.notEqual(a.no, b.no, 'no number is worn twice');
    assert.deepEqual([a.door, b.door], [doorOf(x, one).id, doorOf(x, two).id]);
    const dee = await x.person('Dee');
    assert.equal(dee.room.props.filter(p => p.type === PROP.meter).length, 2, 'who comes later sees both as well');
    await loosen(x, ann, a, 1);
    const won = ann.next(FIRST.message, d => d.what === 'won');
    await loosen(x, cy, a);
    assert.deepEqual((await won).by, ['Ann', 'Cy']);
    assert.deepEqual([paid(x, ann), paid(x, cy), paid(x, bob)], [[FIRST.coins], [FIRST.coins], []]);
    assert.equal(b.left, 2, 'the other visit goes on');
    await loosen(x, bob, b);
    assert.deepEqual(paid(x, bob), [FIRST.coins]);
    assert.deepEqual([x.note(ann).state, x.note(bob).state], ['done', 'done']);
  } finally { await x.s.stop(); }
});

test('F5 changes nothing; whoever stays away finds the door lit and hears about it once', async () => {
  const x = await city();
  try {
    const ann = await x.person('Ann'), bob = await x.person('Bob');
    await light(x, ann, 'Late Light');
    await comes(x, ann);
    const m = await hooded(x, ann);
    await loosen(x, ann, m, 1);
    await ann.close();
    await sleep(300);
    let again = await x.person('Ann');
    assert.deepEqual(await again.request(FIRST.message, { ready: false }), { due: false, begun: false, news: null });
    assert.deepEqual([x.first(again).m.id, m.left, men(x).length], [m.id, 1, 1]);
    await again.close();
    await until('Odile Wick', () => !x.room().props.all(PROP.meter).length);
    assert.equal(paid(x, ann).length, 0);
    await until('he has gone home', () => !men(x).length);
    again = await x.person('Ann');
    const { news } = await again.request(FIRST.message, { ready: false });
    assert.deepEqual(news, { what: 'missed', name: 'Late Light', by: ['Odile Wick'] });
    assert.deepEqual(await ready(again), { due: false, begun: false, news: null }, 'told once, and he does not come twice');
    assert.ok(bob);
  } finally { await x.s.stop(); }
});

test('before the door and behind it the key belongs to the small meter, and to a big one only beside it', () => {
  const door = { x: 5, y: 0, z: 9, yaw: 1.2 }, dial = meterAt(door), into = [-Math.sin(1.2), -Math.cos(1.2)];
  for (const out of [1.3, -0.8]) {
    const x = door.x - into[0] * out, z = door.z - into[1] * out, way = out > 0 ? into : into.map(v => -v);        // before the opening, eyes on the door
    assert.ok(atMeter(dial, x, z, ...way, true) < REACH.bolt, `${out}`);
    assert.equal(atMeter(dial, x, z, ...way), Infinity, 'the doorway of a normal visit keeps working');
  }
});

test('he answers whoever stands before him, and nobody who only says so', async () => {
  const x = await city();
  try {
    const ann = await x.person('Ann'), bob = await x.person('Bob'), ask = (who, no) => who.request(FIRST.talk, { no });
    await light(x, ann, 'Late Light');
    await comes(x, ann);
    const m = await hooded(x, ann), man = () => x.first(ann).men.get(m.no);
    await until('he steps aside', () => man().doing === 'guard');
    await assert.rejects(ask(ann, m.no), /Too far away/);
    await assert.rejects(ask(ann, m.no === 99 ? 98 : m.no + 1), /on his way home/);
    const at = x.first(ann).men.where(man(), {}), said = bob.next(MSG.bubble, d => d.id === `collector-${m.no}`);
    for (const who of [ann, bob]) x.body(who).teleport(at.x + 1, at.y, at.z, 0);
    await sleep(150);
    await ask(ann, m.no);
    assert.match((await said).text, /bolts|sign is off/);
    assert.equal(m.left, 2, 'to talk to him loosens nothing');
    await assert.rejects(ask(ann, 'x'));
  } finally { await x.s.stop(); }
});

test('won while the line of the owner is gone: nobody told them, so it waits as news', async () => {
  const x = await city();
  try {
    const ann = await x.person('Ann'), bob = await x.person('Bob');
    await light(x, ann, 'Late Light');
    await comes(x, ann);
    const m = await hooded(x, ann);
    x.body(ann)._lostAt = Date.now();                                       // the kernel keeps their place for a while
    await loosen(x, bob, m);
    assert.deepEqual(x.note(ann), { state: 'done', news: { what: 'won', name: 'Late Light', by: ['Bob'] } });
    x.body(ann)._lostAt = 0;
    assert.deepEqual((await ann.request(FIRST.message, { ready: false })).news.by, ['Bob']);
    assert.deepEqual(x.note(ann), { state: 'done' });
  } finally { await x.s.stop(); }
});

test('friends can win it while the owner is away, and the owner reads their names', async () => {
  const x = await city(), was = FIRST.away;
  try {
    FIRST.away = 60000;
    const ann = await x.person('Ann'), bob = await x.person('Bob');
    await light(x, ann, 'Late Light');
    await comes(x, ann);
    const m = await hooded(x, ann);
    await ann.close();
    await sleep(200);
    await loosen(x, bob, m);
    assert.deepEqual([paid(x, bob), paid(x, ann)], [[FIRST.coins], []]);
    const back = await x.person('Ann');
    assert.deepEqual((await back.request(FIRST.message, { ready: false })).news, { what: 'won', name: 'Late Light', by: ['Bob'] });
  } finally { FIRST.away = was; await x.s.stop(); }
});

test('a server that went down: the hood hangs there again with the bolts that were left; too late, and it is over', async () => {
  mkdirSync('.tmp/f-grey', { recursive: true });
  const data = mkdtempSync(path.resolve('.tmp/f-grey/data-')), was = FIRST.again;
  let x = null;
  try {
    x = await city({ data });
    let ann = await x.person('Ann');
    await light(x, ann, 'Late Light');
    await comes(x, ann);
    await loosen(x, ann, await hooded(x, ann), 1);
    const { at, ...note } = x.note(ann);
    assert.ok(at > 0);
    assert.deepEqual([note.state, note.left, note.hands], ['out', 1, [ann.me.id]], 'every bolt is written down when it falls, so a crash loses nothing');
    await x.s.stop();

    x = await city({ data });
    assert.equal(x.room()?.props.all(PROP.meter).length ?? 0, 0, 'no door is hooded for somebody who is not there');
    ann = await x.person('Ann');
    await until('the ring', () => doorOf(x, { id: note.world }));
    assert.equal((await ann.request(FIRST.message, { ready: false })).news, null);
    const { m } = x.first(ann);
    assert.deepEqual([m.left, men(x).length], [1, 1]);
    assert.equal(m.door, doorOf(x, { id: note.world }).id, 'the ring deals its doors anew after a start: the hood hangs on hers, wherever that is now');
    await loosen(x, ann, m);
    assert.deepEqual(paid(x, ann), [FIRST.coins]);
    assert.equal(x.note(ann).state, 'done');

    const bob = await x.person('Bob');
    await light(x, bob, 'Low Tide');
    await comes(x, bob);
    await hooded(x, bob);
    await x.s.stop();
    FIRST.again = 0;
    x = await city({ data });
    const back = await x.person('Bob');
    assert.equal((await back.request(FIRST.message, { ready: false })).news.what, 'missed');
    assert.deepEqual([x.room().props.all(PROP.meter).length, men(x).length], [0, 0]);
  } finally { FIRST.again = was; await x?.s.stop(); rmSync(data, { recursive: true, force: true }); }
});

test('ten minutes to come back count from when the player was last there: after a restart, and after the city was empty for a while', async () => {
  mkdirSync('.tmp/f-grey', { recursive: true });
  const data = mkdtempSync(path.resolve('.tmp/f-grey/data-')), { away } = FIRST;
  let x = null;
  const hangs = async who => { await until('the ring', () => doorOf(x, { id: x.note(who).world })); assert.equal((await who.request(FIRST.message, { ready: false })).news, null); return x.first(who)?.m?.left; };
  try {
    FIRST.away = 60000;
    x = await city({ data });
    let ann = await x.person('Ann');
    await light(x, ann, 'Late Light');
    await comes(x, ann);
    x.first(ann).at -= 3600000;                                              // he set out an hour ago, and she has been in the city all the time
    await loosen(x, ann, await hooded(x, ann), 1);
    const later = Date.now();
    x.first(ann).kept -= 30000;                                              // nothing has happened for half a minute
    await until('it is written down that she is still there, for a server that crashes', () => x.note(ann).seen >= later);
    await x.s.stop();

    x = await city({ data });
    ann = await x.person('Ann');
    assert.equal(await hangs(ann), 1, 'the hood hangs again with its last bolt');
    assert.ok(Date.now() - x.first(ann).at > 3000000, 'and it is still the same visit');

    const old = x.room();
    x.part.remember(ann.me.id, 'first', { ...x.note(ann), seen: 1 });
    await ann.close();
    await until('she has left', () => !old.players.size, 40000);
    old.emptySince = 1;                                                      // as if a minute had gone by
    await until('the city closes', () => old.closed);
    ann = await x.person('Ann');
    assert.equal(await hangs(ann), 1);
  } finally { FIRST.away = away; await x?.s.stop(); rmSync(data, { recursive: true, force: true }); }
});

for (const what of ['visit', 'evening']) test(`a hood that nobody takes off holds up the next ${what} for a while, and not for ever`, async () => {
  const auto = SPAN.auto, x = await city(), { great } = x.part.raid;
  try {
    SPAN.auto = 1000;
    const ann = await x.person('Ann'), bob = await x.person('Bob');
    await light(x, ann, 'Late Light');
    await light(x, bob, 'Low Tide');
    await comes(x, ann);
    await hooded(x, ann);
    x.c().wait = 1000;
    if (what === 'evening') while (great.book.left()) great.door();
    const on = () => Boolean(what === 'evening' ? x.c().great : x.c().course);
    await sleep(7000);
    assert.equal(on(), false, 'she has her first minutes to herself');
    x.first(ann).at -= 420000;
    await sleep(3000);
    assert.equal(on(), false, 'and also the eighth: whoever has just learned what a meter is reads slowly');
    x.first(ann).at -= FIRST.alone - 420000;
    await until(`the ${what} begins`, on, 12000);
    assert.ok(x.first(ann).m, 'and hers hangs on');
  } finally { SPAN.auto = auto; await x.s.stop(); }
});

test('a private world has no door to hood: he waits until it is public. A public one without a place in the ring: he takes a neighbour and says so', async () => {
  const x = await city();
  try {
    const ann = await x.person('Ann'), bob = await x.person('Bob');
    const world = await light(x, ann, 'Late Light', { visibility: 'private' });
    assert.deepEqual(await ready(ann), { due: true, begun: false, news: null });
    await sleep(FIRST.door + 100);
    assert.equal((await ready(ann)).begun, false);
    assert.equal(men(x).length, 0);
    const near = await light(x, bob, 'Low Tide'), door = doorOf(x, near);
    world.visibility = 'public';                                           // and nobody tells the ring
    assert.equal(doorOf(x, world), null);
    const call = ann.next(FIRST.message, d => d.what === 'call');
    await comes(x, ann);
    assert.match((await call).text, /Late Light has no door in the street yet/);
    const m = await hooded(x, ann);
    assert.deepEqual([m.door, x.room().state.get(men(x)[0]).name], [door.id, 'Low Tide']);
    assert.equal((await ready(bob)).begun, false, 'the door of Bob is taken, so his own visit waits');
    await loosen(x, ann, m);
    await until('home', () => !men(x).length);
    await comes(x, bob);
  } finally { await x.s.stop(); }
});

test('the bell and the big raid leave a first visit alone, and nobody sets out for the first time while a raid runs', async () => {
  const x = await city();
  try {
    const ann = await x.person('Ann'), bob = await x.person('Bob'), raid = x.part.raid;
    await light(x, ann, 'Late Light');
    await comes(x, ann);
    assert.ok(raid.begin(x.room(), x.body(bob), true));
    await until('hoods of the raid', () => x.c().meters.size >= 3);
    const mine = x.first(ann).m, doors = [...x.c().meters.values()].map(m => m.door), numbers = men(x).map(key => Number(key.slice(7)));
    assert.equal(new Set(doors).size, doors.length);
    assert.ok(numbers.length >= 3 && new Set(numbers).size === numbers.length, 'no number is worn twice');
    assert.deepEqual(x.part.k.store.get('global', 'meters', []).map(m => m.id).includes(mine.id), false, 'the meters of the raid are remembered, hers is written down elsewhere');
    assert.equal(x.c().course.has(mine.id), false);
    await light(x, bob, 'Low Tide');
    assert.equal((await ready(bob)).begun, false);
    await loosen(x, ann, mine);
    assert.deepEqual(paid(x, ann), [FIRST.coins]);
    x.c().course.end();
    await until('they are home', () => !x.c().course);
    await comes(x, bob);
  } finally { await x.s.stop(); }
});
