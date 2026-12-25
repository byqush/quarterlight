// The drivers of the house: who they are, how they drive, how quick they are, and above all what they must never do: count as people, cost a person their place, hang about. Owner: f-drivers.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { CART, MSG, RULES, STATE, boardOf } from '../shared/ids.js';
import { placeText, verdict } from '../shared/defs/control.js';
import { DRIVE } from '../shared/defs/drive.js';
import { HORNS } from '../shared/defs/carts.js';
import { DRIVERS, HOUSE, driverOf, partFor } from '../shared/defs/drivers.js';
import { houseTracks } from '../shared/defs/tracks.js';
import { createCart, placeCart } from '../shared/drive.js';
import { beatText } from '../client/control/result.js';
import { DT, createDriver } from '../server/control/driver.js';
import { TIMES, castOf, levelOf } from '../server/control/pace.js';
import { against, dice, evening, place, solo } from './crew.js';
import { normalizeRecipe } from '../../../client/kernel/avatars-recipe.js';
import { server, sleep } from '../../../tools/testkit.mjs';

const { tracks, road } = houseTracks(), change = tracks.get('change'), mile = tracks.get('mile');

test('five people with a name, a trade, a look, a cart, a horn and short lines', () => {
  assert.deepEqual(DRIVERS.map(d => d.name), ['Merrin Slate', 'Tuck Amory', 'Bo Larkin', 'Sable Quill', 'Pim Okoro']);
  assert.equal(new Set(DRIVERS.map(d => d.cart.body)).size, 5);
  for (const d of DRIVERS) {
    assert.equal(driverOf(HOUSE + d.id), d);
    assert.ok(d.trade && d.color);
    const look = normalizeRecipe(d.look);
    for (const [slot, piece] of Object.entries(d.look)) if (piece?.style) assert.equal(look[slot].style, piece.style, `${d.name}: ${slot}`);
    const horn = HORNS.find(p => p.id === d.id);
    assert.equal(horn.price, null, 'not for sale'); assert.equal(horn.by, HOUSE + d.id); assert.equal(partFor(d), `horn:${d.id}`);
    for (const [when, lines] of Object.entries(d.says)) for (const s of lines) assert.ok(s.length <= 44, `${d.name}, ${when}: "${s}" is too long to read while driving`);
  }
  assert.equal(beatText([]), ''); assert.match(beatText(['bo'], 4), /Ahead of Bo Larkin for the first time\. That horn .* Four to go\./); assert.match(beatText(['bo']), /You have all five\./); assert.match(beatText(['bo', 'pim', 'merrin'], 2), /Merrin Slate, Bo Larkin and Pim Okoro .* Their horns/);
});

test('each of them gets round both roads near the time they are asked for, never quicker than a person could be', () => {
  for (const track of [change, mile]) for (const who of DRIVERS) for (const part of [1.02, 1.2, 1.5]) {
    const aim = track.medals.gold * part, r = solo(track, who, aim, 1 + part * 10 | 0);
    assert.ok(r.ms, `${who.name} arrives on ${track.id}`);
    assert.ok(Math.abs(r.ms - aim) < Math.max(2600, aim * 0.04), `${who.name} on ${track.id}: ${Math.round(r.ms)} ms for ${Math.round(aim)}`);
    assert.ok(r.most < DRIVE.boost + 6, `${who.name}: ${r.most} m/s`);
    assert.ok(r.rolls < 5, `${who.name} stands beside the road after ${r.rolls} s`);
    assert.ok(r.falls <= 1, `${who.name} falls ${r.falls} times`);
  }
});

test('nothing holds them up for good: a cart across the road, a push over the edge, the wrong way round', () => {
  for (const track of [change, mile]) for (const who of DRIVERS) {
    const aim = track.medals.gold * 1.2, at = s => track.ribbon.pose(track.ribbon.wrap(s), 0, 0.05);
    for (const gap of [-3.6, 0, 3.6]) {
      const wall = solo(track, who, aim, 3, () => [-3.6, -1.2, 1.2, 3.6].filter(u => Math.abs(u - gap) > 1.3).map(u => placeCart(createCart(), track.ribbon.pose(track.ribbon.wrap(140), u, 0.05))));
      assert.ok(wall.ms, `${who.name} finds the gap at ${gap} between carts that stand across ${track.id}`);
    }
    const lost = solo(track, who, aim, 4, d => { placeCart(d.cart, { ...at(60), y: at(60).y + 9, x: at(60).x + 30 }); return []; });
    assert.ok(lost.ms && lost.falls >= 1, `${who.name} is put back on ${track.id}`);
    const turned = solo(track, who, aim, 5, d => { const p = at(50), [x, y, z, w] = p.q; placeCart(d.cart, { ...p, q: [-z, w, x, -y] }); return []; });
    assert.ok(turned.ms, `${who.name} turns round on ${track.id}`);
  }
});

test('one a little slower, one about equal, one a little faster, and Sable Quill for whoever has gold', () => {
  const rnd = dice(5), crew = DRIVERS.slice(1, 4), { gold } = change.medals;
  for (let i = 0; i < 200; i++) {
    const level = gold * (1.05 + rnd() * 0.3), cast = [...castOf(change, [{ level, best: level }], crew, rnd).values()].sort((a, b) => a.ms - b.ms);
    assert.deepEqual(cast.map(c => c.role).sort(), ['even', 'fast', 'slow']); assert.equal(cast[2].role, 'slow');
    assert.ok(cast.every(c => !c.company), 'nobody waits for somebody who knows the place');
    assert.ok(cast[0].ms < level * 1.02 && cast[0].ms > level * 0.93 && cast[2].ms > level * 1.03 && cast[2].ms < level * 1.12, `${cast.map(c => (c.ms / level).toFixed(3))}`);
    for (const c of castOf(change, [{ level: gold * 0.7, best: gold * 0.7 }], crew, rnd).values()) assert.ok(c.ms >= gold * TIMES.best, 'nobody is asked for what cannot be done');
    const first = [...castOf(change, [{ level: 0, best: 0 }], crew, rnd).values()];
    assert.ok(first.some(c => c.ms > gold * 1.5), 'one of them can be beaten on the first evening');
  }
  for (const c of castOf(change, [{ level: gold * 1.7, best: gold * 1.7 }], crew, rnd).values()) assert.ok(c.role === 'slow' ? c.ms > gold * 1.6 : c.ms < gold * 1.6, `the slow one is slower for whoever is very slow, and only that one: ${c.role} ${c.ms}`);
  assert.equal(levelOf(0, 0), 0); assert.equal(levelOf(70000, 80000), 75000); assert.equal(levelOf(70000, 300000), 77000, 'one bad evening says little');
});

test('ten races at each of three levels: never the same every time, never hopeless, never a gift', () => {
  for (const track of [change, mile]) for (const hands of [0.5, 0.92]) {
    const all = evening(track, hands, 10, 11), more = hands === 0.92 ? evening(track, hands, 10, 29).map(r => r.place) : [], at = all.map(r => r.place), who = `${track.id}, ${hands}: places ${at.join(' ')}`;
    assert.deepEqual(all.flatMap(r => r.never), [], who);
    assert.ok(new Set(all.map(r => r.order.join())).size >= 6, `the order differs. ${who}`);
    assert.ok(new Set([...at, ...more]).size >= 2, who);
    assert.ok(at.filter(p => p === 4).length <= 2, `not hopeless. ${who}`);
    if (hands === 0.92) { assert.ok([...at, ...more].filter(p => p === 1).length <= 18, `not a gift. ${who}`); assert.ok(all.slice(1).every((r, i) => all[i].ms > track.medals.gold * 1.02 || r.order.includes('sable')), 'she is there for whoever has gold'); }
    assert.ok(all.some(r => r.swaps >= 6), `somebody is overtaken. ${who}`);
  }
});

test('the pedal alone wins nothing: no medal, and the last place, held from GO or after a nap of ten seconds. Only in the very first race somebody waits, and that is said', () => {
  for (const track of [change, mile]) for (const hands of ['held', 'stood']) {
    const rnd = dice(3), [first, ...later] = evening(track, hands, 6, 11), all = [...later, ...[1.4, 1.7, 2.2].flatMap(slow => [1, 2, 3].map(() => against(track, hands, track.medals.gold * slow, track.medals.gold * slow, rnd)))], who = `${track.id}, ${hands}: ${all.map(r => `${r.place} (${(r.ms / 1000).toFixed(1)})`).join(' ')}`;
    assert.equal(first.place, 3, 'the first time somebody keeps them company'); assert.equal(first.kept, first.order[3], 'and the card can name them');
    assert.ok(all.every(r => r.place === 4 && !r.kept), who);
    assert.ok([first, ...all].every(r => r.ms > track.medals.bronze), who);
  }
});

test('a better drive is a better place, also for somebody whose last time was very slow', () => {
  const mean = (track, hands, level) => { const rnd = dice(17); return Array.from({ length: 6 }, () => against(track, hands, level, level, rnd).place).reduce((a, p) => a + p, 0) / 6; };
  for (const track of [change, mile]) for (const slow of [1.3, 1.9]) {
    const at = ['held', 'new', 0.5].map(hands => mean(track, hands, track.medals.gold * slow)), who = `${track.id} after ${slow} of gold: ${at.map(p => p.toFixed(1)).join(', ')}`;
    assert.ok(at[0] === 4 && at[1] < 3.7 && at[2] < 2 && at[2] < at[1], who);
  }
});

test('nobody drives alone: not a good driver, and not a new one who steers and still finds the wall', () => {
  const mean = list => list.reduce((a, r) => a + r.near, 0) / list.length;
  for (const track of [change, mile]) {
    for (const hands of [0.5, 0.92]) assert.ok(mean(evening(track, hands, 8, 11)) > 0.75, `${track.id}, ${hands}: somebody is within 40 metres nearly all the time`);
    const slow = [11, 29, 3].flatMap(seed => evening(track, 'new', 6, seed)), at = slow.map(r => r.place), first = slow.filter((_, i) => i % 6 === 0).map(r => r.place);
    assert.ok(mean(slow) > 0.6, `${track.id}: ${mean(slow)}`);
    assert.ok(at.filter(p => p === 4).length <= 4, `nearly always somebody is behind them. ${track.id}: ${at.join(' ')}`);
    assert.ok(first.every(p => p < 4), `also in the very first race. ${track.id}: ${first.join(' ')}`);
  }
});

test('three of them cost less than 0.3 ms of a tick', () => {
  for (const track of [change, mile]) {
    const drivers = DRIVERS.slice(0, 3).map((who, i) => createDriver({ who, track, road, pose: place(track, i), rnd: dice(i + 2) })), carts = drivers.map(d => d.cart), ticks = [];
    for (const d of drivers) d.aim(track.medals.gold * 1.1);
    for (let n = 0; n < 700; n++) {
      const t = performance.now();
      for (const d of drivers) for (let i = 0; i < 3; i++) d.step((n * 3 + i) * DT, 1e6 + (n * 3 + i) * DT * 1000, carts);
      ticks.push(performance.now() - t);
    }
    ticks.sort((a, b) => a - b);
    assert.ok(ticks[350] < 0.3, `${track.id}: ${ticks[350].toFixed(3)} ms`);
  }
});

// ── on the server ─────────────────────────────────────────────────────────
const roomOf = (s, c) => s.kernel.rooms.ofUser(c.me.id), walk = c => c.move(c.you.x, c.you.y, c.you.z);
const manned = room => room.ents.all(CART).filter(e => e.state.house), stateOf = (room, race) => room.state.get(STATE.race(race));
const crewIn = s => s.racers.filter(r => r.house).map(r => r.id), seatOf = c => c.next(MSG.seat, d => d.id && d.hold, 8000);

/** One short lap instead of three, and medals to match, so that nobody waits a minute for a driver. */
async function quick(fn) {
  const old = { laps: change.laps, medals: change.medals }, rules = { ...RULES };
  change.laps = 1; change.medals = { gold: 23500, silver: 27000, bronze: 32000 }; RULES.open = 6000; RULES.lost = 1200;
  try { await fn(); } finally { Object.assign(change, old); Object.assign(RULES, rules); }
}
/** Drives round at `speed` metres a second until the result comes. */
async function drive(s, c, seat, speed = 34, until = () => false) {
  const ent = roomOf(s, c).ents.get(seat.id), r = change.ribbon;
  await sleep(Math.max(0, seat.hold - s.kernel.now()) + 20);
  let at = r.length - 5, last = s.kernel.now(), v = 3;
  while (!c.got(MSG.done).length && !ent.gone && ent.owner === c.me.id && !until()) {
    const now = s.kernel.now();
    const dt = Math.min(120, now - last) / 1000;
    v = Math.min(speed, v + 24 * dt); at += v * dt; last = now;                           // from rest, like a cart
    const p = r.pose(r.wrap(at), -2.2, 0.05);
    c.drive({ netId: ent.netId, x: p.x, y: p.y, z: p.z, qx: p.q[0], qy: p.q[1], qz: p.q[2], qw: p.q[3], vx: v, vy: 0, vz: 0 });
    await sleep(48);
  }
}

test('alone: three of them beside you, a place among four, and nothing of it counts as people', () => quick(async () => {
  const s = await server({ only: ['core', 'economy', 'accounts', 'race'] }), heard = [], { db } = s.kernel;
  try {
    s.kernel.bus.on('race:finish', e => heard.push(e));
    const ann = await s.client({ name: 'Ann' });
    await ann.enter('chutes'); walk(ann);
    const room = roomOf(s, ann), online = s.kernel.net.online?.size, { race } = await ann.request(MSG.open, { track: 'change' }), seat = await seatOf(ann), g = stateOf(room, race);
    assert.ok(seat.hold - s.kernel.now() < 5000, 'nobody waits for them');
    assert.equal(g.racers.length, 4); assert.equal(crewIn(g).length, 3); assert.equal(manned(room).length, 3);
    for (const e of manned(room)) assert.equal(e.owner, null);
    const me = room.ents.get(seat.id), [near] = manned(room).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z));
    await assert.rejects(ann.request(MSG.sit, { id: near.id }), /Somebody sits in that one/);
    assert.equal(s.kernel.net.online?.size, online);
    assert.equal(room.players.size, 1, 'they are no players');
    await drive(s, ann, seat, 40);
    const d = await ann.next(MSG.done);
    assert.equal(d.count, 4); assert.ok(d.place >= 1 && d.place <= 4);
    assert.deepEqual(heard.map(e => [e.place, e.count]), [[1, 1]], 'whoever listens for people hears of one');
    assert.deepEqual(JSON.parse(db.get('SELECT meta FROM scores WHERE board = ? AND user_id = ?', boardOf('change'), ann.me.id).meta), { place: 1, count: 1, medal: d.medal });
    assert.equal(db.get("SELECT COUNT(*) AS n FROM scores WHERE user_id LIKE 'house:%'").n, 0);
    assert.ok(room.state.get(STATE.top('change')).every(r => r.name === 'Ann'));
    assert.equal(d.coins, 10 + { gold: 80, silver: 40, bronze: 15, '': 0 }[d.medal], 'the same coins as alone on the road');
    await sleep(1500);                                                                   // badges are written a moment later
    const badges = db.all('SELECT badge FROM accounts_badges WHERE user_id = ?', ann.me.id).map(b => b.badge);
    assert.ok(badges.includes('accounts:race-1'), 'she has finished a race'); assert.ok(!badges.includes('accounts:race-won'), 'and won none against people');
    assert.ok(d.beat.length >= 1, 'she was quicker than one of them');
    const page = await ann.request(MSG.board, { track: 'mile' });
    assert.deepEqual([...page.beaten].sort(), [...d.beat].sort()); assert.equal(d.left, 5 - d.beat.length);

    // They come in after her, roll out and stand beside the road. The next race sends them away at once.
    await ann.next('state', e => e.key === STATE.race(race) && e.value?.phase === 'done', 30000);
    const end = stateOf(room, race);
    assert.ok(end.racers.every(r => r.ms > 0 || r.house)); assert.deepEqual(end.racers.filter(r => r.ms).map(r => r.place).sort(), end.racers.filter(r => r.ms).map((_, i) => i + 1));
    const old = manned(room).map(e => e.id);
    await ann.request(MSG.open, { track: 'change' });
    assert.equal(manned(room).length, 3); assert.ok(manned(room).every(e => !old.includes(e.id)));
    assert.equal(stateOf(room, race)?.racers.length ?? 4, 4, 'the card of the old race still names them');
  } finally { await s.stop(); }
}));

test('friends in one race with a driver ahead: the word Won, the badge and the table follow the place among everybody, and without a medal there is no horn', () => quick(async () => {
  const s = await server({ only: ['core', 'economy', 'accounts', 'race'] }), heard = [], { db } = s.kernel;
  try {
    s.kernel.bus.on('race:finish', e => heard.push(e));
    const [ann, ben] = [await s.client({ name: 'Ann' }), await s.client({ name: 'Ben' })];
    for (const c of [ann, ben]) { await c.enter('chutes'); walk(c); }
    const room = roomOf(s, ann), round = async (fast, slow) => {
      for (const c of [ann, ben]) c.clear();
      const { race } = await ann.request(MSG.open, { track: 'change' });
      await ben.request(MSG.join, { race });
      const seats = [await seatOf(ann), await seatOf(ben)];
      for (const c of [ann, ben]) await c.request(MSG.ready);
      const { goAt } = stateOf(room, race);
      await Promise.all([[ann, fast], [ben, slow]].map(([c, v], i) => drive(s, c, { ...seats[i], hold: goAt }, v)));
      return [await ann.next(MSG.done), await ben.next(MSG.done)];
    }, reasonOf = c => db.all('SELECT reason FROM ledger WHERE user_id = ? ORDER BY id', c.me.id).map(r => r.reason).filter(r => /^(Won|Drove|\d)/.test(r)).at(-1);
    const [a, b] = await round(20, 14.5);                                          // drivers of the house are quicker than that, and in a first race one of them waits for the last
    assert.ok(DRIVERS.some(d => d.id === b.kept) && verdict(b).includes(driverOf(HOUSE + b.kept).name), `Ben hears who has waited for him: ${b.kept}`); assert.equal(a.kept, '');
    assert.ok(a.place > 1 && b.place > a.place, `${a.place} ${b.place}`);
    assert.deepEqual([reasonOf(ann), reasonOf(ben)], [a, b].map(d => `${placeText(d.place)} of 4 on Small Change`));
    assert.deepEqual(heard.map(e => [e.userId, e.place, e.count]), [[ann.me.id, a.place, 4], [ben.me.id, b.place, 4]]);
    assert.equal(JSON.parse(db.get('SELECT meta FROM scores WHERE board = ? AND user_id = ?', boardOf('change'), ann.me.id).meta).place, a.place);
    assert.equal(a.medal, ''); assert.deepEqual([a.beat, b.beat], [[], []]);
    await sleep(1500);
    const won = () => db.all('SELECT badge FROM accounts_badges WHERE user_id = ?', ann.me.id).some(r => r.badge === 'accounts:race-won');
    assert.ok(!won(), 'first of two people behind a driver has won nothing');
    const [c, d] = await round(37, 30);
    assert.deepEqual([c.kept, d.kept], ['', ''], 'only in the very first race');
    assert.equal(c.place, 1); assert.equal(reasonOf(ann), 'Won Small Change'); assert.ok(c.medal && c.beat.length >= 1, 'and a horn');
    await sleep(1500);
    assert.ok(won());
  } finally { await s.stop(); }
}));

test('from one road straight to the other: three of them again, though there are only five', () => quick(async () => {
  const s = await server({ only: ['core', 'race'] });
  try {
    const ann = await s.client({ name: 'Ann' });
    await ann.enter('chutes'); walk(ann);
    const room = roomOf(s, ann), { race } = await ann.request(MSG.open, { track: 'change' }), seat = await seatOf(ann);
    await drive(s, ann, seat, 40);
    await ann.next(MSG.done);
    assert.equal(manned(room).length, 3, 'they come in behind her or stand there already');
    await sleep(400);
    await ann.request(MSG.open, { track: 'mile' });
    assert.equal(manned(room).length, 3);
    await sleep(300);
    const old = stateOf(room, race);
    assert.equal(old.racers.length, 4, 'the card of the first race goes on naming them');
  } finally { await s.stop(); }
}));

test('"Again" in the moment one of them comes in: three of them again, and whoever came in has a place on the old card', () => quick(async () => {
  const s = await server({ only: ['core', 'race'] });
  try {
    const ann = await s.client({ name: 'Ann' });
    await ann.enter('chutes'); walk(ann);
    const room = roomOf(s, ann), { race } = await ann.request(MSG.open, { track: 'change' }), seat = await seatOf(ann), came = () => stateOf(room, race).racers.filter(r => r.house && r.ms), up = () => manned(room).filter(e => e.state.up > done).length;
    await drive(s, ann, seat, 40);
    await ann.next(MSG.done);
    const done = s.kernel.now(), late = Date.now() + 20000;
    while (!up() && Date.now() < late) await sleep(5);
    assert.ok(up(), 'one of them comes in after her');
    const old = manned(room).map(e => e.id);
    await ann.request(MSG.open, { track: 'change' });
    assert.equal(manned(room).length, 3); assert.ok(manned(room).every(e => !old.includes(e.id)), 'nobody of the old race stands there any more');
    assert.ok(came().length >= 1 && came().every(r => r.place > 0), 'a time and no place');
  } finally { await s.stop(); }
}));

test('two people: two of them. A third and a fourth take their places, up to the last moment, and nobody else moves', () => quick(async () => {
  const s = await server({ only: ['core', 'race'] });
  try {
    const all = [];
    for (const name of ['Ann', 'Ben', 'Cleo', 'Dan', 'Eva']) { const c = await s.client({ name }); await c.enter('chutes'); walk(c); all.push(c); }
    const [ann, ben, cleo, dan, eva] = all, room = roomOf(s, ann), { race } = await ann.request(MSG.open, { track: 'change' }), now = () => stateOf(room, race), carts = () => room.ents.all(CART).filter(e => e.owner || e.state.house).map(e => [e.id, e.x, e.z]);
    assert.equal(crewIn(now()).length, 3);
    await ben.request(MSG.join, { race });
    assert.equal(crewIn(now()).length, 2); assert.equal(manned(room).length, 2);
    await sleep(now().openUntil - s.kernel.now() + 120);
    assert.equal(now().phase, 'count');
    let before = carts();
    await cleo.request(MSG.join, { race });
    assert.equal(crewIn(now()).length, 1);
    const stay = carts();
    assert.equal(before.filter(b => stay.some(a => a[0] === b[0] && a[1] === b[1] && a[2] === b[2])).length, 3, 'three stand where they stood, one has gone');
    await sleep(now().goAt - s.kernel.now() - 600);
    before = carts();
    await dan.request(MSG.join, { race });
    assert.deepEqual(crewIn(now()), []); assert.equal(manned(room).length, 0);
    assert.equal(before.filter(b => carts().some(a => a[0] === b[0] && a[1] === b[1])).length, 3);
    assert.equal((await dan.next(MSG.run, r => r.race)).race, race);
    await sleep(now().goAt - s.kernel.now() + 120);
    assert.equal(now().phase, 'run'); assert.equal(now().racers.length, 4);
    const own = await eva.request(MSG.open, { track: 'change' });
    assert.notEqual(own.race, race, 'after GO a new race begins'); assert.equal(crewIn(stateOf(room, own.race)).length, 3);
  } finally { await s.stop(); }
}));

test('whoever wants the road alone gets it, and it is remembered after a restart', () => quick(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'ql-crew-'));
  let s = await server({ only: ['core', 'race'], data });
  try {
    const ann = await s.client({ name: 'Ann' }), { cookie } = ann, ben = await s.client({ name: 'Ben' });
    for (const c of [ann, ben]) { await c.enter('chutes'); walk(c); }
    const room = roomOf(s, ann), { race } = await ann.request(MSG.open, { track: 'mile' });
    assert.equal(manned(room).length, 3);
    await ben.request(MSG.join, { race });
    await ben.request(MSG.alone, { on: true });
    assert.equal(manned(room).length, 2, 'only whoever started the race decides about it');
    await ben.request(MSG.quit);
    await ann.request(MSG.alone, { on: true });
    assert.equal(manned(room).length, 0); assert.equal(stateOf(room, race).alone, true);
    await ann.request(MSG.alone, { on: false });
    assert.equal(manned(room).length, 3, 'and back');
    await ann.request(MSG.alone, { on: true });
    await ann.request(MSG.quit);
    await ann.request(MSG.open, { track: 'change' });
    assert.equal(manned(room).length, 0, 'the next race and the other road remember it');
    await s.stop();
    s = await server({ only: ['core', 'race'], data });
    const again = await s.client({ name: 'Ann', cookie });
    await again.enter('chutes'); walk(again);
    await again.request(MSG.open, { track: 'change' });
    assert.equal(manned(roomOf(s, again)).length, 0, 'and so does the server after a restart');
  } finally { await s.stop(); fs.rmSync(data, { recursive: true, force: true }); }
}));

test('a server that goes away in the middle of a race comes back without any of them', () => quick(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'ql-crew-'));
  let s = await server({ only: ['core', 'race'], data });
  try {
    const ann = await s.client({ name: 'Ann' }), { cookie } = ann;
    await ann.enter('chutes'); walk(ann);
    await ann.request(MSG.open, { track: 'change' });
    const seat = await seatOf(ann);
    await sleep(Math.max(0, seat.hold - s.kernel.now()) + 1500);
    assert.equal(manned(roomOf(s, ann)).length, 3, 'they are on their way');
    ann.drop();
    await s.kernel.close();
    s = await server({ only: ['core', 'race'], data });
    const again = await s.client({ name: 'Ann', cookie });
    await again.enter('chutes'); walk(again); await sleep(300);
    assert.equal(manned(roomOf(s, again)).length, 0);
    await again.request(MSG.open, { track: 'change' });
    assert.equal(manned(roomOf(s, again)).length, 3, 'three for the next race, and not six');
  } finally { await s.stop(); fs.rmSync(data, { recursive: true, force: true }); }
}));

test('giving up, a new page and an empty room leave none of them on the road', () => quick(async () => {
  const s = await server({ only: ['core', 'race'] });
  try {
    const ann = await s.client({ name: 'Ann' });
    await ann.enter('chutes'); walk(ann);
    const start = async () => { ann.clear(); await ann.request(MSG.open, { track: 'change' }); const seat = await seatOf(ann), room = roomOf(s, ann); assert.equal(manned(room).length, 3); const from = manned(room).map(e => e.x); await drive(s, ann, seat, 34, () => s.kernel.now() > seat.hold + 1800); assert.ok(manned(room).some((e, i) => Math.abs(e.x - from[i]) > 3), 'they drive'); return room; };
    let room = await start();
    await ann.request(MSG.quit);
    assert.equal(manned(room).length, 0, 'given up');
    room = await start();
    await ann.close(); await sleep(1600);
    assert.equal(manned(room).length, 0, 'the page was loaded anew');
    await ann.reconnect(); await ann.enter('chutes'); walk(ann);
    room = await start();
    await ann.enter('overglass'); await sleep(200);
    assert.equal(manned(room).length, 0, 'gone to another place');
    assert.equal(s.kernel.db.all('SELECT key FROM kv').filter(r => r.key.includes('house')).length, 0, 'nothing about them is written down');
  } finally { await s.stop(); }
}));
