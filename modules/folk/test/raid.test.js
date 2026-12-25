// The Collectors: the needle both sides agree on, a raid beaten alone and by two, what is refused, and hoods that outlive everything. Owner: W19.5.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { BOLT, MSG, PROP, STATE } from '../shared/ids.js';
import { BOLTS, REACH, TIME, atMeter, field, hits, manAt, meterAt, needle, sees, swing } from '../shared/raid.js';
import { server, sleep } from '../../../tools/testkit.mjs';

// The same rules at a quicker pace. The server under test runs in this process and reads the same object.
Object.assign(TIME, { warnBell: 300, warn: 300, hang: 500, guard: 900, busy: 1100, won: 1200, gone: 1200, stamp: 700, alone: 900 });

const until = async (what, fn, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { const v = fn(); if (v) return v; await sleep(20); } throw new Error(`waited in vain: ${what}`); };

async function city(opts = {}) {
  const s = await server({ only: ['core', 'hub', 'economy', 'folk'], verbose: !!process.env.LOUD, ...opts }), { kernel: k } = s;
  // The ways through the city are tested by the street; here everybody is quick.
  const part = (await import('../server/index.js')).default.folk, ann = await s.client({ name: 'Ann', password: 'lanterns at noon' });
  await ann.enter('overglass');
  const room = k.rooms.byWorld(k.worlds.bySlug('overglass').id)[0];
  if (part.street) part.street.route = async (r, from, to) => [[to[0] + 0.6, to[1], to[2] + 0.6], to];
  return { s, k, ann, room, part, me: name => [...room.players.values()].find(p => p.name === name), c: part.raid.of(room), ring: who => who.request('prop.use', { id: room.props.all(PROP.bell)[0].id }) };
}
const toOffice = (room, p) => { const m = room.world.marks['amalgam-office'][0]; p.teleport(m.x, m.y, m.z, 0); };
/** Puts a player before or behind a Collector. */
function stand(x, p, man, far) { const at = x.c.course.men.where(man); p.teleport(at.x - Math.sin(at.yaw) * far, at.y, at.z - Math.cos(at.yaw) * far, 0); }
function goodMoment(m) { let t = Date.now() + 40; const [a, b] = field(m.id, m.left); while (Math.abs(needle(m.id, m.left, t) - (a + b) / 2) > 0.02) t += 4; return t; }
async function press(who, m) { const t = goodMoment(m); await sleep(t - Date.now()); return who.request(MSG.bolt, { meter: m.id, at: t }); }
async function loosen(who, p, m, left = 0) {
  const [x, , z] = meterAt(m.place), { yaw } = m.place;
  p.teleport(x + Math.sin(yaw) * 0.2 - Math.cos(yaw) * 1.4, m.at[1], z + Math.cos(yaw) * 0.2 + Math.sin(yaw) * 1.4, 0);
  while (m.left > left) { await press(who, m).catch(err => { if (!/One press|slipped|off already/.test(err.message)) throw err; }); await sleep(TIME.press + 30); }
}

test('the needle is the same for everybody, crosses the light, and every bolt sits tighter', () => {
  for (const id of ['meter_a', 'meter_b', 'meter_c']) for (let left = BOLTS; left > 0; left--) {
    const [a, b] = field(id, left);
    assert.ok(a > 0.08 && b < 0.92 && b - a > 0.14, `${id} ${left}`);
    let inside = 0;
    for (let t = 0; t < swing(left); t += 10) { const n = needle(id, left, 1e12 + t); assert.ok(n >= 0 && n <= 1); if (hits(id, left, 1e12 + t)) inside++; }
    assert.ok(inside * 10 / swing(left) > 0.14 && inside * 10 / swing(left) < 0.4);
    assert.equal(needle(id, left, 5000), needle(id, left, 5000 + swing(left)));
  }
  assert.ok(swing(1) < swing(4));
});

test('a Collector sees what is before him and nothing behind him', () => {
  assert.equal(sees(0, 0, 0, 0, -2), true);
  assert.equal(sees(0, 0, 0, 0, 2), false);
  assert.equal(sees(0, 0, 0, 2, 0.2), false);
  assert.equal(sees(Math.PI, 0, 0, 0.5, 2), true);
});

test('a meter stands beside the door: every look beside it is for the bolts, and no step to the side leads into the doorway', () => {
  const OPENING = 1.18, BODY = 0.3, SILL = 0.32, STEP = 1;                  // half the opening of core:portal, half a body, how deep the threshold takes one, one step in metres
  for (const yaw of [0, 0.7, 2.6, -1.8]) {
    const at = meterAt({ x: 10, y: 0, z: 20, yaw }), c = Math.cos(yaw), s = Math.sin(yaw), local = (x, z) => [(x - 10) * c - (z - 20) * s, (x - 10) * s + (z - 20) * c];
    assert.ok(local(at[0], at[2])[0] - OPENING >= 1.2, 'the dial is 1.2 m from the opening');
    for (let a = 0; a < 6.28; a += 0.2) for (const d of [0.3, 1, 1.9]) for (let look = 0; look < 6.28; look += 0.3) assert.equal(atMeter(at, at[0] + Math.sin(a) * d, at[2] + Math.cos(a) * d, Math.sin(look), Math.cos(look)) < REACH.work, true);
    // right before the meter, where one ends who walks up to it: a step in any direction
    for (let side = -0.6; side <= 0.6; side += 0.2) for (let a = 0; a < 6.28; a += 0.2) {
      const [mx] = local(at[0], at[2]), x = mx + side + Math.sin(a) * STEP, z = 1 + Math.cos(a) * STEP;
      assert.ok(Math.abs(z) > SILL || Math.abs(x) > OPENING - BODY, `${side.toFixed(1)} ${a.toFixed(1)}`);
    }
  }
  const at = meterAt({ x: 0, y: 0, z: 0, yaw: 0 });
  assert.equal(atMeter(at, at[0], at[2] + 2.8, 0, 1), Infinity, 'from farther away one has to look at it');
  assert.ok(atMeter(at, at[0], at[2] + 2.8, 0, -1) < REACH.bolt);
});

test('one player rings, beats two Collectors, is paid once, and the bell rests', async () => {
  const x = await city();
  try {
    const { ann, room, c, k } = x, me = x.me('Ann'), events = [], done = [];
    k.bus.on('folk:raid', e => events.push(e));
    const progress = x.part.favours.progress;
    x.part.favours.progress = (...a) => { done.push(a[1]); return progress(...a); };
    await assert.rejects(x.ring(ann), /.+/, 'the bell is out of reach from the terrace');
    toOffice(room, me);
    const t0 = Date.now();
    await x.ring(ann);
    assert.equal(room.state.get(STATE.raid).phase, 'warn');
    await assert.rejects(x.ring(ann), /caps/);
    const men = await until('two men', () => { const l = [...(c.course?.men.all() ?? [])]; return l.length === 2 && l; });
    await assert.rejects(ann.request(MSG.bag, { no: men[0].no }), /while he walks|Too far/);
    assert.ok(room.state.get(STATE.collector(men[0].no)).bag);
    await until('two hoods', () => c.meters.size === 2);
    assert.equal(room.props.all(PROP.meter).length, 2);

    const meter = [...c.meters.values()][0];
    await assert.rejects(ann.request(MSG.bolt, { meter: meter.id, at: Date.now() }), /Too far/);
    await assert.rejects(ann.request(MSG.bag, { no: men[0].no }), /Too far/);
    for (const man of men) {
      await until('he works', () => man.doing === 'busy');
      stand(x, me, man, -1.4);
      assert.deepEqual(await ann.request(MSG.bag, { no: man.no }), { ok: true, seen: false });
      await assert.rejects(ann.request(MSG.bag, { no: man.no }), /empty/);
    }
    for (const m of [...c.meters.values()]) await loosen(ann, me, m);
    await until('won', () => room.state.get(STATE.raid)?.phase === 'won');
    assert.ok(Date.now() - t0 < 60000);
    const paid = await ann.next(MSG.raid, d => d.what === 'paid');
    assert.equal(paid.won, true);
    assert.equal(paid.coins, 65);
    assert.equal(k.inventory.count(me.id, BOLT), 3);
    assert.deepEqual(events.map(e => e.state), ['start', 'won']);
    assert.deepEqual(events[1].helpers, [me.id]);
    assert.equal(done.filter(d => d === 'bolt').length, 8);
    assert.equal(done.filter(d => d === 'meter').length, 2);
    await until('the street is empty', () => !room.state.get(STATE.raid));
    assert.equal(Object.keys(room.state.all()).filter(key => key.startsWith('folk.c.')).length, 0);
    assert.equal(k.wallet.history(me.id).filter(h => /doors are lit/.test(h.reason)).length, 1);
    toOffice(room, me);
    await assert.rejects(x.ring(ann), /opens again in \d+ minutes/);
  } finally { await x.s.stop(); }
});

test('two win faster: one holds his look, the other pulls while he stands guard', async () => {
  const x = await city();
  try {
    const { ann, room, c } = x, me = x.me('Ann'), bob = await x.s.client({ name: 'Bob' });
    await bob.enter('overglass');
    const him = x.me('Bob');
    toOffice(room, me); him.teleport(me.x + 1, me.y, me.z);
    await x.ring(ann);
    const men = await until('three men', () => { const l = [...(c.course?.men.all() ?? [])]; return l.length === 3 && l; }), man = men[0];
    await until('he stands guard', () => man.doing === 'guard');
    stand(x, me, man, 1.6);                                                              // Ann before his eyes
    await sleep(450);                                                                    // in the first moment after a turn his old view still counts
    const seen = await ann.request(MSG.bag, { no: man.no });
    assert.deepEqual(seen, { ok: false, seen: true });
    await assert.rejects(ann.request(MSG.bag, { no: man.no }), /stamping/);
    await until('he looks at Ann', () => man.look === me.id);
    stand(x, him, man, -1.3);
    await sleep(500);
    assert.equal(man.look, me.id, 'he stays with whoever talks to him');
    assert.equal(man.doing, 'guard');
    assert.deepEqual(await bob.request(MSG.bag, { no: man.no }), { ok: true, seen: false });
    const { helpers } = room.state.get(STATE.raid);
    assert.equal(helpers.find(h => h.name === 'Ann').looks, 1);
    assert.equal(helpers.find(h => h.name === 'Bob').bags, 1);

    // under his eyes nobody turns a bolt
    const other = await until('another one on guard', () => men.find(m => m.bag && m.doing === 'guard')), m = [...c.meters.values()].find(v => v.door === other.door.id);
    await sleep(TIME.stamp);
    if (m && other.doing === 'guard') { const at = manAt(other.door); me.teleport(at[0] + Math.sin(other.door.yaw) * 1.2, at[1], at[2] + Math.cos(other.door.yaw) * 1.2); await until('he looks', () => other.look === me.id, 1500).catch(() => null); if (other.look === me.id) assert.equal((await ann.request(MSG.bolt, { meter: m.id, at: Date.now() })).seen, true); }
  } finally { await x.s.stop(); }
});

test('a changed browser gets nowhere', async () => {
  const x = await city();
  try {
    const { ann, room, c } = x, me = x.me('Ann');
    toOffice(room, me);
    await x.ring(ann);
    const m = await until('a hood', () => [...c.meters.values()][0]), man = [...c.course.men.all()].find(v => v.door.id === m.door), [, y] = m.at;
    await until('he works', () => man.doing === 'busy');
    stand(x, me, man, -1.2);
    await ann.request(MSG.bag, { no: man.no });
    const [mx, , mz] = meterAt(m.place);
    me.teleport(mx + Math.sin(m.place.yaw) * 1.6, y, mz + Math.cos(m.place.yaw) * 1.6);
    for (const at of [Date.now() - TIME.late - 200, Date.now() + 5000, 0]) await assert.rejects(ann.request(MSG.bolt, { meter: m.id, at }), /too late|One press/);
    await assert.rejects(ann.request(MSG.bolt, { meter: 'meter-nobody', at: Date.now() }), /off already/);
    await assert.rejects(ann.request(MSG.bolt, { meter: m.id, at: 'now' }));
    await assert.rejects(ann.request(MSG.bag, { no: 98 }), /way home|empty/);
    const t = goodMoment(m);
    await sleep(t - Date.now());
    const answers = await Promise.allSettled([1, 2, 3, 4].map(() => ann.request(MSG.bolt, { meter: m.id, at: t })));
    assert.equal(answers.filter(a => a.status === 'fulfilled' && a.value.hit).length, 1, 'one press, one bolt');
    assert.equal(m.left, BOLTS - 1);
    await sleep(TIME.press);
    // a miss makes the next press wait
    let bad = Date.now() + 30;
    while (hits(m.id, m.left, bad)) bad += 10;
    await sleep(bad - Date.now());
    assert.equal((await ann.request(MSG.bolt, { meter: m.id, at: bad })).hit, false);
    await sleep(TIME.press + 20);
    await assert.rejects(ann.request(MSG.bolt, { meter: m.id, at: Date.now() }), /slipped/);
    me.teleport(mx + Math.sin(m.place.yaw) * (REACH.bolt + 2), y, mz + Math.cos(m.place.yaw) * (REACH.bolt + 2));
    await sleep(TIME.slip);
    await assert.rejects(ann.request(MSG.bolt, { meter: m.id, at: Date.now() }), /Too far/);
  } finally { await x.s.stop(); }
});

test('hoods of a lost raid survive a restart, the doors open, and somebody takes them off later', async () => {
  mkdirSync('.tmp/W19.5', { recursive: true });
  const data = mkdtempSync(path.resolve('.tmp/W19.5/data-')), on = TIME.on;
  let x = null;
  try {
    x = await city({ data });
    TIME.on = 2500;
    toOffice(x.room, x.me('Ann'));
    await x.ring(x.ann);
    await until('two hoods', () => x.c.meters.size === 2);
    const cy = await x.s.client({ name: 'Cy' });
    await cy.enter('overglass');
    assert.equal(cy.room.props.filter(p => p.type === PROP.meter).length, 2, 'who comes later sees the hoods');
    assert.equal(cy.room.state[STATE.raid].phase, 'on');
    assert.ok(Object.keys(cy.room.state).some(key => key.startsWith('folk.c.')));
    await until('it is over', () => x.c.course?.phase === 'gone');
    TIME.on = on;
    await until('they are home', () => !x.c.course);
    assert.equal(x.c.meters.size, 2);
    const door = x.room.props.get([...x.c.meters.values()][0].door), me = x.me('Ann');
    me.teleport(door.x + Math.sin(door.yaw), door.y, door.z + Math.cos(door.yaw));
    assert.ok((await x.ann.request('prop.use', { id: door.id })).world, 'a hooded door opens');
    const [one, two] = x.c.meters.values();
    await loosen(x.ann, me, one, 2);                                       // what somebody has begun is theirs, whatever happens to the server
    await loosen(x.ann, me, two, 3);
    await x.s.stop();

    x = await city({ data });
    assert.equal(x.c.meters.size, 2);
    const [m] = x.c.meters.values(), again = [...x.room.players.values()][0], fresh = x.k.wallet.balance(again.id);
    await loosen(x.ann, again, m);
    assert.equal(x.c.meters.size, 1);
    const later = await x.ann.next(MSG.raid, d => d.what === 'later');
    assert.equal(later.coins, 24);
    assert.equal(x.k.wallet.balance(again.id), fresh + 24);
    assert.equal(x.k.inventory.count(again.id, BOLT) >= 1, true);

    // The city closes when nobody has been there for a minute. Then Bob does the rest, and Ann, who is not even there, gets what is hers.
    const [last] = x.c.meters.values(), bolts = x.k.inventory.count(again.id, BOLT);
    await x.ann.close();
    await until('nobody is there', () => !x.room.list.length);
    x.room.emptySince -= 61000;
    await until('the city is closed', () => x.room.closed);
    const bob = await x.s.client({ name: 'Bob' });
    await bob.enter('overglass');
    const [him] = x.k.rooms.byWorld(x.room.world.id)[0].players.values(), rest = x.part.raid.of(him.room).meters.get(last.id), purse = x.k.wallet.balance(him.id);
    assert.equal(rest.left, 3);
    const news = bob.next(MSG.raid, d => d.what === 'meter');
    await loosen(bob, him, rest);
    assert.deepEqual((await news).by, ['Ann', 'Bob']);
    assert.deepEqual([x.k.wallet.balance(again.id) - fresh, x.k.inventory.count(again.id, BOLT) - bolts, x.k.wallet.balance(him.id) - purse], [24 + 6, 1, 18]);
  } finally { TIME.on = on; await x?.s.stop(); rmSync(data, { recursive: true, force: true }); }
});

test('bolts are paid, too, when their meter goes while nobody is there: after a long night, and with a copy of the city that closes', async () => {
  mkdirSync('.tmp/W19.5', { recursive: true });
  const data = mkdtempSync(path.resolve('.tmp/W19.5/data-')), on = TIME.on;
  let x = null;
  /** A raid is lost in this room, and then the player gets n bolts out of one meter. */
  async function begun(who, room, n) {
    const c = x.part.raid.of(room), [p] = room.players.values();
    toOffice(room, p);
    await who.request('prop.use', { id: room.props.all(PROP.bell)[0].id });
    const m = await until('a hood', () => [...c.meters.values()][0]);
    c.course.end();
    await until('they are home', () => !c.course);
    await loosen(who, p, m, BOLTS - n);
    return { m, id: p.id };
  }
  const purse = id => [x.k.wallet.balance(id), x.k.inventory.count(id, BOLT)];
  try {
    TIME.on = 60000;
    x = await city({ data });
    const { m, id } = await begun(x.ann, x.room, 3), had = purse(id);

    const bob = await x.s.client({ name: 'Bob' }), copy = await x.k.rooms.open(x.room.world.id, { instance: 'two' });
    await bob.request('travel', { world: 'overglass', instance: 'two' });
    await until('Bob is in the copy', () => copy.players.size === 1);
    const his = await begun(bob, copy, 2), before = purse(his.id);
    await bob.close();
    await until('nobody is there', () => !copy.list.length);
    copy.emptySince -= 61000;
    await until('the copy is closed', () => copy.closed);
    assert.deepEqual(purse(his.id), [before[0] + 12, before[1] + 1]);

    m.hung -= TIME.odile;                                                  // the server is off all night
    await x.s.stop();
    x = await city({ data });
    assert.equal(x.c.meters.has(m.id), false);
    assert.deepEqual(purse(id), [had[0] + 18, had[1] + 1]);
  } finally { TIME.on = on; await x?.s.stop(); rmSync(data, { recursive: true, force: true }); }
});

test('a bolt is paid once: by the lost raid it came out in, or with the last one of its meter', async () => {
  const x = await city(), on = TIME.on;
  try {
    const { ann, room, c, k } = x, me = x.me('Ann'), paid = why => k.wallet.history(me.id).filter(h => h.reason === why).map(h => h.amount);
    TIME.on = 60000;
    toOffice(room, me);
    await x.ring(ann);
    const m = await until('a hood', () => [...c.meters.values()][0]), [mx, , mz] = meterAt(m.place), { yaw } = m.place;
    // The Collector stands there and screws them in again; between two looks she gets some out.
    let hits = 0, again = 0;
    for (const end = Date.now() + 25000; (hits < 3 || !again || m.left === BOLTS) && Date.now() < end;) {
      me.teleport(mx + Math.sin(yaw) * 0.2 - Math.cos(yaw) * 1.4, m.at[1], mz + Math.cos(yaw) * 0.2 + Math.sin(yaw) * 1.4, 0);
      if (m.left > 1 && (await press(ann, m).catch(() => ({}))).hit) hits++;
      again = ann.got(MSG.raid).filter(d => d.what === 'again' && d.meter === m.id).length;
      assert.equal(m.due.length, BOLTS - m.left, 'a bolt that is in again is due to nobody');
      await sleep(TIME.press + 30);
    }
    assert.ok(hits >= 3 && again, `${hits} out, ${again} in again`);
    c.course.end();                                                        // as when time runs out
    assert.equal(paid('You stood up to the Collectors').length, 1);
    await until('they are home', () => !c.course);
    const { left } = m, news = ann.next(MSG.raid, d => d.what === 'meter' && d.meter === m.id);
    await loosen(ann, me, m);
    assert.deepEqual((await news).by, ['Ann']);
    assert.deepEqual(paid('A door is lit again'), [left * 6]);
  } finally { TIME.on = on; await x.s.stop(); }
});

test('the door of a meter takes nobody whose hands are on it, and everybody else', async () => {
  const x = await city(), was = TIME.work;
  try {
    const { ann, room, c } = x, me = x.me('Ann');
    toOffice(room, me);
    await x.ring(ann);
    const m = await until('a hood', () => [...c.meters.values()][0]), door = m.place, enter = who => who.request('prop.use', { id: door.id });
    c.course.end();
    await until('they are home', () => !c.course);
    const at = p => p.teleport(door.x + Math.sin(door.yaw) * 0.9 + Math.cos(door.yaw) * 0.8, door.y, door.z + Math.cos(door.yaw) * 0.9 - Math.sin(door.yaw) * 0.8);
    at(me);
    await press(ann, m).catch(() => null);
    await assert.rejects(enter(ann), /door waits while you work/);
    c.hands.clear();
    await assert.rejects(ann.request(MSG.bolt, { meter: m.id, at: Date.now() - TIME.late - 500 }), /too late/);
    await assert.rejects(enter(ann), /door waits while you work/, 'a press that a slow line has spoiled counts as well');
    const bob = await x.s.client({ name: 'Bob' });
    await bob.enter('overglass');
    at(x.me('Bob'));
    assert.ok((await enter(bob)).world, 'a friend who only wants to go in');
    TIME.work = 0;
    assert.ok((await enter(ann)).world, 'and Ann as soon as she has let go');
    TIME.work = 60000;
    await loosen(ann, me, m);
    at(me);
    assert.ok((await enter(ann)).world, 'without a meter it is a door like all others');
  } finally { TIME.work = was; await x.s.stop(); }
});

test('an empty city sends them home', async () => {
  const x = await city();
  try {
    const { ann, room, c } = x;
    toOffice(room, x.me('Ann'));
    await x.ring(ann);
    await until('a hood', () => c.meters.size > 0);
    await ann.close();
    await until('nobody is left', () => !c.course, 8000);
    assert.equal(room.state.get(STATE.raid) ?? null, null);
    assert.equal(Object.keys(room.state.all()).filter(key => key.startsWith('folk.c.')).length, 0);
    assert.ok(c.meters.size > 0, 'the hoods stay');
  } finally { await x.s.stop(); }
});

test('eight Collectors cost the server next to nothing', async () => {
  const x = await city();
  try {
    const { room, c } = x;
    for (let i = 0; i < 7; i++) await (await x.s.client({ name: `Extra ${i}` })).enter('overglass');
    for (const p of room.players.values()) toOffice(room, p);
    await x.ring(x.ann);
    await until('eight men', () => c.course.men.count() === 8);
    await until('work', () => c.meters.size >= 6, 15000);
    let worst = 0, sum = 0;
    for (let i = 0; i < 400; i++) { const t = performance.now(); c.course.tick(); const ms = performance.now() - t; sum += ms; if (i > 20) worst = Math.max(worst, ms); }
    assert.ok(sum / 400 < 0.2, `${(sum / 400).toFixed(3)} ms on average`);
    console.log(`eight Collectors: ${(sum / 400).toFixed(3)} ms a round, worst ${worst.toFixed(2)} ms`);
  } finally { await x.s.stop(); }
});
