// Race control: gathering, GO, gates, places, what goes wrong in between, records, ghosts and what is paid. Owner: W14.4.
// The drivers here have no browser: they follow the road and report where they are twenty times a second, as fast as a cart may go.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BOARDS, G } from '../shared/site.js';
import { MSG, PROP, RULES, STATE, boardOf } from '../shared/ids.js';
import { houseTracks } from '../shared/defs/tracks.js';
import { gateOn, nextGate } from '../shared/track.js';
import { network, openEnds, snapPiece } from '../shared/defs/kit.js';
import { giveUpText, keptText, layoutOf, nextOf, packPath, payFor, placeText, unpackPath, verdict } from '../shared/defs/control.js';
import { everText, orderOf } from '../client/control/result.js';
import { FASTEST } from '../server/control/limits.js';
import { server, sleep } from '../../../tools/testkit.mjs';

RULES.full = 0;                                // here people are among themselves; the drivers of the house: drivers.test.js
const { tracks } = houseTracks(), change = tracks.get('change'), mile = tracks.get('mile');

/** The room somebody stands in, and their body there. */
const roomOf = (s, c) => s.kernel.rooms.ofUser(c.me.id);
const seatOf = (c, ms = 8000) => c.next(MSG.seat, d => d.id && d.hold, ms);
const scoreOf = (s, c, board) => s.kernel.db.get('SELECT score, meta FROM scores WHERE board = ? AND user_id = ?', board, c.me.id);
const walk = c => c.move(c.you.x, c.you.y, c.you.z);
/** Two tests carry their carts from gate to gate, which no cart can drive: there the limits are taken away, and the answer puts them back. The limits themselves: limits.test.js. */
function anySpeed(id) { const kept = FASTEST[id]; delete FASTEST[id]; return () => { FASTEST[id] = kept; }; }

function report(c, netId, p, speed = 0) { c.drive({ netId, x: p.x, y: p.y, z: p.z, qx: p.q[0], qy: p.q[1], qz: p.q[2], qw: p.q[3], vx: speed, vy: 0, vz: 0 }); }

/**
 * Drives along a ribbon from where the cart stands, at `speed` metres per second, until `until(metres)` or the result says stop.
 * Answers the metres. ribbon: the main road unless something else is said.
 */
async function follow(s, c, seat, { speed = 34, track = change, ribbon = track.ribbon, from = null, until = () => false, early = false, aside = null } = {}) {
  const ent = roomOf(s, c).ents.get(seat.id), spot = {};
  houseTracks().road.near(seat.at.x, seat.at.y, seat.at.z, spot);
  let at = from ?? spot.s, last = 0, v = from === null ? 3 : speed;                       // from the grid a cart has to get going first, or the server takes it for none
  const u = aside ?? spot.u ?? 0;
  if (!early) await sleep(Math.max(0, seat.hold - s.kernel.now()) + 20);
  last = s.kernel.now();
  const end = ribbon.closed ? at + (track.laps + 0.5) * ribbon.length : Infinity;
  while (c.open && at < end && !c.got(MSG.done).length && !ent.gone && ent.owner === c.me.id) {
    const now = s.kernel.now();
    const dt = Math.min(120, now - last) / 1000;
    v = Math.min(speed, v + 24 * dt); at += v * dt; last = now;
    if (until(at)) return at;
    if (!ribbon.closed && at > ribbon.length - 1) return at;
    report(c, ent.netId, ribbon.pose(ribbon.closed ? ribbon.wrap(at) : at, u, 0.05), v);
    await sleep(48);
  }
  return at;
}

/** Runs something with one lap instead of three and short patience, and puts everything back. */
async function quick(fn, { laps = 1, after = 4000, open = 4000 } = {}) {
  const old = { laps: change.laps, after: RULES.after, open: RULES.open, lost: RULES.lost };
  change.laps = laps; RULES.after = after; RULES.open = open; RULES.lost = 2500;
  try { await fn(); } finally { change.laps = old.laps; RULES.after = old.after; RULES.open = old.open; RULES.lost = old.lost; }
}

test('words, numbers and ways', () => {
  assert.deepEqual([1, 2, 3, 4, 8, 11, 12, 13, 21, 22].map(placeText), ['1st', '2nd', '3rd', '4th', '8th', '11th', '12th', '13th', '21st', '22nd']);
  const flat = [256.31, 12.2, 356.02, 0, 0.7071, 0, 0.7071, 511, 128, 3, 0.5, -0.5, 0.5, -0.5], back = unpackPath(packPath(flat));
  assert.equal(back.length, flat.length);
  flat.forEach((v, i) => assert.ok(Math.abs(v - back[i]) < 0.02, `${i}: ${v} became ${back[i]}`));
  assert.equal(payFor('change', 1, 1), 10); assert.equal(payFor('mile', 1, 8), 27); assert.equal(payFor('mile', 8, 8), 12); assert.equal(payFor('w-1', 1, 8), 15);
  assert.notEqual(layoutOf(change), layoutOf(mile));
  const m = change.medals, base = { track: 'change', before: 0, medal: '', ms: m.bronze + 4000 };
  assert.equal(nextOf(base, m).id, 'again');
  assert.match(nextOf({ ...base, before: m.bronze + 9000 }, m).text, /4\.00 s to bronze/);
  assert.match(nextOf({ ...base, before: m.silver + 1500 }, m).text, /Your best is 1\.50 s from silver/, 'the best counts, not the bad day');
  assert.equal(nextOf({ ...base, medal: 'gold', ms: m.gold - 1 }, m).id, 'mile'); assert.equal(nextOf({ ...base, track: 'mile', medal: 'gold', ms: 1 }, m).id, 'garage');
  assert.equal(nextOf({ ...base, before: 5 }, null).id, 'again', 'a road without medals');
  assert.match(verdict({ ms: 1000, before: 1840 }), /0\.84 s faster/); assert.match(verdict({ ms: 1840, before: 1000 }), /0\.84 s behind/); assert.match(verdict({ ms: 1, before: 0 }), /first/); assert.equal(verdict({ ms: 1, before: 0, kept: 'bo' }), 'Your first race here, so Bo Larkin waited for you.'); assert.equal(keptText({ kept: '' }), '');
  assert.deepEqual([{ best: true, rank: 1, place: 1 }, { best: true, rank: 1, place: 3 }, { best: true, rank: 2 }, { best: false, rank: 3 }].map(everText), ['Fastest visitor so far', 'Fastest visitor so far, drivers of the house not counted', '2nd best time of all visitors', 'Your best is 3rd of all visitors'], 'never to be mixed up with the place in this race');
  assert.match(verdict({ ms: 1840, before: 1000, helped: true, chute: true }), /^You stopped for Fen, .*chute\.$/); assert.doesNotMatch(verdict({ ms: 1840, before: 1000, helped: true }), /behind/); assert.equal(verdict({ ms: 1000, before: 1840, helped: true }), 'You stopped for Fen, and were 0.84 s faster than ever.');
  assert.equal(giveUpText('E', 'Y'), 'Press E once more to give up this race. Then Y starts it again.'); assert.doesNotMatch(giveUpText('Out', ''), /  |\bY\b|Then  /, 'a phone has no key for it, but a button on the card');
  // The result comes before the state of the room: the own row has a place and a time all the same.
  const racers = [{ id: 'house:bo', ms: 900, place: 1, out: '' }, { id: 'ann', ms: 0, place: 0, out: '' }, { id: 'ben', ms: 0, out: 'quit' }, { id: 'cy', ms: 0, out: '' }];
  assert.deepEqual(orderOf(racers, 'ann', { ms: 1200, place: 2 }).map(r => [r.id, r.ms, r.place ?? 0]), [['house:bo', 900, 1], ['ann', 1200, 2], ['cy', 0, 0], ['ben', 0, 0]]);
  assert.deepEqual(orderOf(racers, 'ann', { ms: 800, place: 1 }).map(r => r.id)[0], 'ann'); assert.equal(orderOf(racers, 'ann', { ended: 'quit' }).at(-1).id, 'ben');
});

test('alone: off within five seconds, timed, paid once, written down, and the own ghost on the second try', () => quick(async () => {
  const s = await server({ only: ['core', 'economy', 'race'] }), heard = [];
  try {
    s.kernel.bus.on('race:finish', e => heard.push(e));
    const ann = await s.client({ name: 'Ann' });
    await ann.enter('chutes');
    assert.equal(ann.got('prop.add').length + ann.room.props.filter(p => p.type === 'race:board').length, 2, 'two signs');
    const sign = ann.room.props.find(p => p.type === 'race:board' && p.data.track === 'change');
    walk(ann);
    ann.move(sign.x, sign.y, sign.z + 3);
    const asked = s.kernel.now();
    roomOf(s, ann).players.get(ann.me.id).teleport(sign.x, sign.y, sign.z + 3);
    await ann.request('prop.use', { id: sign.id, payload: null });
    const seat = await seatOf(ann);
    assert.ok(seat.hold - asked <= 5000, `GO after ${seat.hold - asked} ms`);
    assert.equal(ann.got(MSG.ghost).length, 0, 'nobody is there who could be a ghost');
    await follow(s, ann, seat);
    const d = await ann.next(MSG.done);
    assert.equal(d.place, 1); assert.equal(d.count, 1); assert.equal(d.best, true); assert.equal(d.before, 0); assert.equal(d.rank, 1);
    assert.ok(d.ms > 18000 && d.ms < 24000, `${d.ms} ms for a lap`);
    assert.equal(d.splits.length, change.gates.length); assert.ok(d.splits.every((ms, i) => !i || ms > d.splits[i - 1]));
    assert.equal(d.medal, 'gold'); assert.equal(d.coins, 10 + 40 + 25 + 15);
    assert.deepEqual(heard, [{ userId: ann.me.id, track: 'change', ms: d.ms, place: 1, count: 1 }]);
    const row = scoreOf(s, ann, 'race:change');
    assert.equal(row.score, d.ms); assert.deepEqual(JSON.parse(row.meta), { place: 1, count: 1, medal: 'gold' });
    assert.equal(roomOf(s, ann).state.get(STATE.top('change'))[0].name, 'Ann');

    // The second try begins from the cart, with company.
    ann.clear();
    await ann.request(MSG.open, { track: 'change' });
    const ghost = await ann.next(MSG.ghost), second = await seatOf(ann), run = await ann.next(MSG.run, r => r.race);
    assert.equal(run.best, d.ms); assert.deepEqual(run.against, [], 'nothing is passed yet');
    const way = unpackPath(ghost.path), n = way.length / 7, grid = change.grid[0];
    assert.ok(Math.abs(n * ghost.step - d.ms) < 400, `${n} places every ${ghost.step} ms for ${d.ms} ms`);
    assert.ok(Math.hypot(way[0] - grid.x, way[2] - grid.z) < 2.5, 'it starts on the grid');
    await follow(s, ann, second, { speed: 30 });
    const e = await ann.next(MSG.done);
    assert.deepEqual(ann.got(MSG.run).filter(r => r.race && r.gate === 3).at(-1).against, d.splits.slice(0, 3), 'the times of the best run at the gates that are passed');
    assert.equal(e.best, false); assert.equal(e.before, d.ms); assert.equal(e.coins, 10, 'a medal pays once');
    const board = await ann.request(MSG.board, { track: 'change' });
    assert.equal(board.mine.ms, d.ms); assert.equal(board.top.length, 1); assert.deepEqual(board.medals, change.medals);
    assert.deepEqual((await ann.request(MSG.board, { track: 'mile' })).top, [], 'nobody is invented');
  } finally { await s.stop(); }
}));

test('eight on the grid: one from another world, one never loads, one line breaks, one gives up, one never arrives', () => quick(async () => {
  const s = await server({ only: ['core', 'net', 'social', 'race'] }), heard = [];
  try {
    s.kernel.bus.on('race:finish', e => heard.push(e));
    const names = ['Ann', 'Ben', 'Cleo', 'Dan', 'Eva', 'Finn', 'Gus', 'Hal'], all = [];
    for (const name of names) all.push(await s.client({ name, keepChunks: false }));
    const [ann, ben, cleo, dan, eva, finn, gus, hal] = all, id = Object.fromEntries(all.map(c => [c.name, c.me.id]));
    for (const c of [ann, ben, cleo, dan, eva, finn]) { await c.enter('chutes'); walk(c); }
    for (const c of [gus, hal]) { await c.enter('overglass'); walk(c); }
    for (const c of [gus, hal]) {
      await ann.request('social.party.invite', { to: c.me.id });
      const { party } = await c.next('social.party.invited', d => d.until);
      await c.request('social.party.answer', { party, yes: true });
    }
    // Being in a party may take the others along; for this test they stay in the city.
    for (const c of [gus, hal]) assert.equal(roomOf(s, c).world.slug, 'overglass');
    const { race } = await ann.request(MSG.open, { track: 'change' });
    const cards = await Promise.all([ben, cleo, dan, eva, finn, gus, hal].map(c => c.next(MSG.ask, d => d.race === race)));
    for (const card of cards) assert.deepEqual({ ...card, until: 0 }, { race, track: 'change', title: 'Small Change', by: id.Ann, name: 'Ann', until: 0 });
    await Promise.all([ben, cleo, dan, eva, finn].map(c => c.request(MSG.join, { race })));
    await Promise.all([gus.request(MSG.join, { race }), hal.request(MSG.join, { race })]);
    const room = roomOf(s, ann);
    assert.equal(roomOf(s, gus), room); assert.equal(roomOf(s, hal), room);
    await gus.next('world.ready', null, 15000).catch(() => {});
    walk(gus);                                                               // the browser of Gus shows the world, that of Hal does not
    const seats = Object.fromEntries(await Promise.all([ann, ben, cleo, dan, eva, finn, gus].map(async c => [c.name, await c.next(MSG.seat, d => d.id && d.hold)])));
    const spots = Object.values(seats).map(q => `${q.at.x.toFixed(1)} ${q.at.z.toFixed(1)}`);
    assert.equal(new Set(spots).size, 7, 'everybody has a place of their own on the grid');
    const goAt = room.state.get(STATE.race(race)).goAt;
    const speeds = { Ann: 33.5, Ben: 36, Cleo: 32, Gus: 34.8 };                 // so the places must be Ben, Gus, Ann, Cleo
    const racing = [ann, ben, cleo, gus].map(c => follow(s, c, { ...seats[c.name], hold: goAt }, { speed: speeds[c.name] }));
    racing.push(follow(s, eva, { ...seats.Eva, hold: goAt }, { speed: 9 }));  // she looks at the houses
    racing.push(follow(s, dan, { ...seats.Dan, hold: goAt }, { speed: 25, until: at => at > change.ribbon.length + 60 }).then(() => dan.drop()));
    racing.push(follow(s, finn, { ...seats.Finn, hold: goAt }, { speed: 25, until: at => at > change.ribbon.length + 40 }).then(() => finn.request(MSG.leave)));
    await sleep(goAt - s.kernel.now() + 400);
    const run = room.state.get(STATE.race(race));
    assert.equal(run.phase, 'run'); assert.equal(run.racers.length, 7); assert.ok(!run.racers.some(r => r.id === id.Hal), 'nobody waits for Hal');

    // Hal arrives when the others are long gone, and gets a race of his own.
    walk(hal);
    assert.equal((await hal.next(MSG.run, d => d.race === null)).why, 'late');
    const own = await seatOf(hal);
    assert.ok(own.hold > goAt);
    await hal.request(MSG.quit);

    const results = Object.fromEntries(await Promise.all([ann, ben, cleo, gus].map(async c => [c.name, await c.next(MSG.done, null, 40000)])));
    assert.deepEqual(Object.entries(results).map(([name, d]) => [name, d.place]).sort((a, b) => a[1] - b[1]), [['Ben', 1], ['Gus', 2], ['Ann', 3], ['Cleo', 4]]);
    const byTime = Object.values(results).sort((a, b) => a.ms - b.ms).map(d => d.place);
    assert.deepEqual(byTime, [1, 2, 3, 4], 'the places follow the times');
    for (const d of Object.values(results)) assert.equal(d.count, 7);
    assert.equal((await eva.next(MSG.run, d => d.race === null, 12000)).why, 'time');
    const over = room.state.get(STATE.race(race));
    assert.equal(over.phase, 'done');
    assert.deepEqual(Object.fromEntries(over.racers.filter(r => r.out).map(r => [r.name, r.out])), { Dan: 'gone', Eva: 'time', Finn: 'quit' });
    assert.equal(heard.length, 4);
    for (const e of heard) assert.deepEqual(Object.keys(e).sort(), ['count', 'ms', 'place', 'track', 'userId']);
    for (const c of [dan, eva, finn, hal]) assert.equal(scoreOf(s, c, 'race:change'), undefined, `${c.name} has no time`);
    assert.equal(room.ents.all('race:cart').filter(e => e.owner && ![id.Ann, id.Ben, id.Cleo, id.Gus].includes(e.owner)).length, 0, 'nobody else sits in a cart');
    await Promise.all(racing);
  } finally { await s.stop(); }
}, { open: 9000 }));

test('no gate is left out, the shutter stays shut, nobody starts before GO, and the Mile tells who helped', async () => {
  const s = await server({ only: ['core', 'race'] }), miles = [], finishes = [], finish = { medals: mile.medals, gates: mile.gates, length: mile.length }, limit = anySpeed('mile');
  try {
    s.kernel.bus.on('race:mile', e => miles.push(e));
    s.kernel.bus.on('race:finish', e => finishes.push(e));
    // The Mile ends two gates after the place where the service chute comes back, so that this test needs no minute per person.
    const [ann, ben, cleo] = [await s.client({ name: 'Ann' }), await s.client({ name: 'Ben' }), await s.client({ name: 'Cleo' })];
    for (const c of [ann, ben, cleo]) { await c.enter('chutes'); walk(c); }
    const { race } = await ann.request(MSG.open, { track: 'mile' }), room = roomOf(s, ann), races = room.data.raceControl;
    await ben.request(MSG.join, { race }); await cleo.request(MSG.join, { race });
    for (const c of [ann, ben, cleo]) await c.request(MSG.ready);
    const goAt = room.state.get(STATE.race(race)).goAt, [branch] = mile.branches;
    assert.ok(goAt - s.kernel.now() <= RULES.count + 50, 'all are ready: it starts now');
    const carts = [ann, ben, cleo].map(c => room.data.raceCarts.of(room.players.get(c.me.id)));
    const start = { x: carts[0].x, z: carts[0].z };
    report(ann, carts[0].netId, mile.ribbon.pose(60, 0, 0.05));
    await sleep(120);
    assert.ok(Math.hypot(carts[0].x - start.x, carts[0].z - start.z) < 0.01, 'the grid holds her');
    await sleep(goAt - s.kernel.now() + 80);

    /** Puts a cart in front of a gate like a cheat who can do everything except being believed about gates, and lets it roll through. */
    const run = c => races.runOf(room.players.get(c.me.id));
    async function through(c, cart, ribbon, s0) {
      race_place(cart, ribbon.pose(s0 - 4, 0, 0.05));
      await sleep(30);
      for (let i = 1; i <= 8; i++) { report(c, cart.netId, ribbon.pose(s0 - 4 + i * 1.1, 0, 0.05)); await sleep(45); }
    }
    const race_place = (cart, pose) => room.data.raceCarts.place(cart, pose), sOf = g => g.s + 40;

    // Ann leaves out gate 2.
    await through(ann, carts[0], mile.ribbon, sOf(mile.gates[1]));
    assert.equal(run(ann).gate, 1);
    await through(ann, carts[0], mile.ribbon, sOf(mile.gates[3]));
    await through(ann, carts[0], mile.ribbon, sOf(mile.gates.at(-1)));
    assert.equal(run(ann).gate, 1, 'the finish does not count for her');

    // Ben and Cleo stand before the fork. Only Cleo has helped.
    for (const c of [ben, cleo]) run(c).gate = branch.from;
    run(cleo).helped = true;
    const [b0] = branch.gates, along = branch.ribbon.length / (branch.gates.length + 1);
    await through(ben, carts[1], branch.ribbon, along);
    assert.deepEqual([run(ben).gate, run(ben).branch], [branch.from, ''], 'the shutter is shut for Ben, whatever his browser shows');
    await through(cleo, carts[2], branch.ribbon, along);
    assert.deepEqual([run(cleo).gate, run(cleo).branch], [0, branch.id], `Cleo is through the first gate of the chute at ${b0.s}`);
    for (const g of branch.gates.slice(1)) await through(cleo, carts[2], branch.ribbon, along * (branch.gates.indexOf(g) + 1));
    for (const g of mile.gates.slice(branch.to)) await through(cleo, carts[2], mile.ribbon, sOf(g));
    for (const g of [mile.gates.at(-1)]) await through(ben, carts[1], mile.ribbon, sOf(g));
    const d = await cleo.next(MSG.done);
    assert.equal(d.helped, true); assert.equal(d.place, 1); assert.equal(d.count, 3);
    assert.equal(miles.length, 1);
    assert.deepEqual(Object.keys(miles[0]).sort(), ['helped', 'ms', 'place', 'stops', 'userId']);
    assert.equal(miles[0].userId, cleo.me.id); assert.equal(miles[0].helped, true); assert.equal(typeof miles[0].stops, 'number');
    assert.deepEqual(finishes, [{ userId: cleo.me.id, track: 'mile', ms: d.ms, place: 1, count: 3 }]);
    assert.equal(ann.got(MSG.done).length + ben.got(MSG.done).length, 0);
    for (const c of [ann, ben]) assert.equal(scoreOf(s, c, boardOf('mile')), undefined);
  } finally { limit(); Object.assign(mile, finish); await s.stop(); }
});

test('the starter leaves, somebody says no, two signs at once, and an empty room leaves nothing behind', () => quick(async () => {
  const s = await server({ only: ['core', 'race'] });
  try {
    const ann = await s.client({ name: 'Ann' }), ben = await s.client({ name: 'Ben' });
    for (const c of [ann, ben]) { await c.enter('chutes'); walk(c); }
    const room = roomOf(s, ann), stateOf = id => room.state.get(STATE.race(id));

    // No is an answer, too: Ann need not wait for the rest of the time.
    const one = await ann.request(MSG.open, { track: 'change' });
    await ben.next(MSG.ask, d => d.race === one.race);
    await ben.request(MSG.quit);
    assert.ok(stateOf(one.race).goAt - s.kernel.now() <= RULES.alone + RULES.count + 50);

    // Another sign: the first race is over for her, and Ben, who has just said no, is left alone.
    const two = await ann.request(MSG.open, { track: 'mile' });
    assert.notEqual(two.race, one.race); assert.equal(stateOf(one.race) ?? null, null);
    assert.equal(ben.got(MSG.ask).filter(d => d.race === two.race).length, 0);
    await ann.request(MSG.quit);
    assert.equal(stateOf(two.race) ?? null, null);
    assert.equal(room.ents.all('race:cart').filter(e => e.owner).length, 0);

    // The one who started goes home, the race stays.
    ann.clear();
    const three = await ben.request(MSG.open, { track: 'change' });
    const card = await ann.next(MSG.ask, d => d.race === three.race && d.until);
    await ann.request(MSG.join, { race: card.race });
    await ben.enter('overglass');
    const left = stateOf(three.race);
    assert.equal(left.by, ann.me.id); assert.deepEqual(left.racers.map(r => r.name), ['Ann']);
    await sleep(left.goAt - s.kernel.now() + 150);
    assert.equal(stateOf(three.race).phase, 'run');
    await assert.rejects(ben.request(MSG.join, { race: three.race }), /already started/);
    await ann.request(MSG.leave);
    assert.equal(room.data.raceControl.runOf(room.players.get(ann.me.id)), null);
    await sleep(120);
    room.close();
    assert.equal(room.ents.all('race:cart').filter(e => e.owner).length, 0);
  } finally { await s.stop(); }
}, { open: 3500 }));

test('a no to one card is a no to that race only: not to the others, and not to the race one has just accepted', () => quick(async () => {
  const s = await server({ only: ['core', 'race'] });
  try {
    const [ann, ben, cy] = [await s.client({ name: 'Ann' }), await s.client({ name: 'Ben' }), await s.client({ name: 'Cy' })];
    for (const c of [ann, ben, cy]) { await c.enter('chutes'); walk(c); }
    const room = roomOf(s, ann), names = id => room.state.get(STATE.race(id)).racers.map(r => r.name);
    const a = await ann.request(MSG.open, { track: 'change' }), b = await ben.request(MSG.open, { track: 'mile' });
    await cy.next(MSG.ask, d => d.race === a.race); await cy.next(MSG.ask, d => d.race === b.race);
    await cy.request(MSG.quit, { race: b.race });
    assert.ok(!room.data.raceControl.runOf(room.players.get(cy.me.id)));
    await cy.request(MSG.join, { race: a.race });
    await cy.request(MSG.quit, { race: b.race });                               // the other card, answered late
    assert.deepEqual(names(a.race), ['Ann', 'Cy']);
    // Only Ben was told no: he does not ask again so soon, Ann may.
    await ann.request(MSG.quit); await cy.request(MSG.quit); await ben.request(MSG.quit);
    cy.clear();
    const c = await ann.request(MSG.open, { track: 'change' }), d = await ben.request(MSG.open, { track: 'mile' });
    await cy.next(MSG.ask, m => m.race === c.race);
    assert.equal(cy.got(MSG.ask).some(m => m.race === d.race), false);
  } finally { await s.stop(); }
}, { open: 15000 }));

test('back onto the road before the line is back onto the grid', () => quick(async () => {
  const s = await server({ only: ['core', 'race'] });
  try {
    const ann = await s.client({ name: 'Ann' });
    await ann.enter('chutes'); walk(ann);
    await ann.request(MSG.open, { track: 'change' });
    const seat = await seatOf(ann), me = roomOf(s, ann).players.get(ann.me.id), r = roomOf(s, ann).data.raceControl.racerOf(me), place = change.grid[r.slot];
    await sleep(seat.hold - s.kernel.now() + 60);
    await ann.request(MSG.back);
    assert.ok(Math.hypot(r.cart.x - place.x, r.cart.z - place.z) < 0.5, 'where it began');
    assert.equal(r.run.falls, 1);
    // behind the line the last gate counts, as before
    await follow(s, ann, seat, { from: change.ribbon.length - 4, until: m => m > change.ribbon.length + 30 });
    await ann.request(MSG.back);
    assert.ok(Math.hypot(r.cart.x - place.x, r.cart.z - place.z) > 4);
  } finally { await s.stop(); }
}));

test('a medal and its coins: when the coins cannot be paid, the next time pays both', () => quick(async () => {
  const s = await server({ only: ['core', 'economy', 'race'] }), limit = anySpeed('change');
  try {
    const ann = await s.client({ name: 'Ann' }), { wallet } = s.kernel, { grant } = wallet;
    await ann.enter('chutes'); walk(ann);
    // The way round is driven elsewhere: here the last gate counts as passed, and the line lies five metres ahead.
    const race = async () => {
      ann.clear();
      await ann.request(MSG.open, { track: 'change' });
      const seat = await seatOf(ann), room = roomOf(s, ann);
      room.data.raceControl.runOf(room.players.get(ann.me.id)).gate = change.gates.length - 1;
      await follow(s, ann, seat);
      return ann.next(MSG.done);
    };
    wallet.grant = (id, n, reason, ...more) => { if (/Small Change/.test(reason) && !/Drove/.test(reason)) throw new Error('the disk is full'); return grant.call(wallet, id, n, reason, ...more); };
    const first = await race();
    assert.ok(first.medal); assert.equal(first.coins, 10, 'only for coming in');
    wallet.grant = grant;
    const second = await race();
    assert.equal(second.medal, 'gold'); assert.equal(second.coins, 10 + 40 + 25 + 15);
    assert.equal((await race()).coins, 10, 'and never again');
  } finally { limit(); await s.stop(); }
}));

test('whoever sits in a cart is asked from the other end of the yard, whoever only walks there is not', () => quick(async () => {
  const s = await server({ only: ['core', 'race'] });
  try {
    const [ann, ben, cleo] = [await s.client({ name: 'Ann' }), await s.client({ name: 'Ben' }), await s.client({ name: 'Cleo' })];
    for (const c of [ann, ben, cleo]) { await c.enter('chutes'); walk(c); }
    const room = roomOf(s, ann), cart = room.ents.all('race:cart').find(e => !e.owner);
    Object.assign(room.players.get(ben.me.id), { x: cart.x, y: cart.y, z: cart.z });
    await ben.request(MSG.sit, { id: cart.id });
    // Both are far from Ann; only Ben has a wheel in his hands.
    for (const c of [ben, cleo]) Object.assign(room.players.get(c.me.id), { x: ann.you.x + RULES.near + 40 });
    const one = await ann.request(MSG.open, { track: 'change' });
    await ben.next(MSG.ask, d => d.race === one.race);
    assert.equal(cleo.got(MSG.ask).length, 0);
  } finally { await s.stop(); }
}));

test('a short break of the line costs no race', () => quick(async () => {
  const s = await server({ only: ['core', 'race'] });
  try {
    const ann = await s.client({ name: 'Ann' });
    await ann.enter('chutes'); walk(ann);
    await ann.request(MSG.open, { track: 'change' });
    const seat = await seatOf(ann), at = await follow(s, ann, seat, { until: m => m > change.ribbon.length + 80 });
    await ann.drop();
    await sleep(700);
    await ann.reconnect();
    const run = await ann.next(MSG.run, d => d.race), again = await ann.next(MSG.seat, d => d.id);
    assert.ok(run.gate >= 1 && again.id === seat.id);
    await follow(s, ann, { ...again, hold: 0 }, { from: at - 4 });
    assert.equal((await ann.next(MSG.done)).place, 1);
  } finally { await s.stop(); }
}));

/** Stands before the sign of a track, on the ground, looking at it. */
function atSign(p, track) {
  const sign = BOARDS.find(b => b.track === track), d = Math.hypot(p.x - sign.x, p.z - sign.z);
  assert.ok(d > 2 && d < 5 && Math.abs(p.y - G) < 0.1, `${d.toFixed(1)} m from the sign of ${track}, at ${p.y}`);
  assert.ok((sign.x - p.x) * -Math.sin(p.yaw) + (sign.z - p.z) * -Math.cos(p.yaw) > d * 0.7, 'and looks at it');
}

test('a race that ends before its finish says why, and one stands before the start again: given up, page loaded anew, offline too long', () => quick(async () => {
  const s = await server({ only: ['core', 'race'] });
  try {
    const ann = await s.client({ name: 'Ann' });
    await ann.enter('chutes'); walk(ann);
    const me = () => roomOf(s, ann).players.get(ann.me.id), out = d => d.race === null;
    const start = async track => {
      ann.clear();
      await ann.request(MSG.open, { track });
      const seat = await seatOf(ann), pose = track === 'mile' ? mile.ribbon : change.ribbon;
      await sleep(Math.max(0, seat.hold - s.kernel.now()) + 30);
      await follow(s, ann, seat, { track: track === 'mile' ? mile : change, ribbon: pose, early: true, until: m => m > 60 && roomOf(s, ann).data.raceControl.runOf(me())?.gate >= 1 });
      ann.clear();
    };
    await start('mile');                                                     // its road begins high above the city, its sign stands in the yard
    await ann.request(MSG.quit);
    assert.deepEqual(await ann.next(MSG.run, out), { race: null, why: 'quit', track: 'mile' });
    assert.equal(roomOf(s, ann).data.raceCarts.of(me()), null);
    atSign(me(), 'mile');

    await start('change');
    await ann.close();                                                       // what F5 does: the page says goodbye
    await sleep(100);
    await ann.reconnect(); await ann.enter('chutes');
    assert.deepEqual(await ann.next(MSG.run, out), { race: null, why: 'gone', track: 'change' });
    atSign(me(), 'change');
    ann.clear();
    await ann.close(); await ann.reconnect(); await ann.enter('chutes');
    await sleep(200);
    assert.equal(ann.got(MSG.run).length, 0, 'it is said once');

    await start('change');
    await ann.drop();
    await sleep(RULES.lost + 700);
    await ann.reconnect();
    const late = await ann.next(MSG.run, out);
    assert.deepEqual([late.why, late.track], ['gone', 'change']);
    atSign(me(), 'change');

    await start('change');
    await ann.request(MSG.open, { track: 'mile' });
    assert.equal((await ann.next(MSG.run, out)).why, '', 'whoever starts another race hears nothing about the old one');
    assert.ok(roomOf(s, ann).data.raceControl.runOf(me()));
  } finally { await s.stop(); }
}));

test('the server goes away in the middle of a race: whoever comes back stands before the start and is told', { timeout: 60000 }, () => quick(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'ql-race-'));
  let s = await server({ only: ['core', 'race'], data });
  try {
    const ann = await s.client({ name: 'Ann' }), { cookie } = ann;
    await ann.enter('chutes'); walk(ann);
    await ann.request(MSG.open, { track: 'change' });
    await follow(s, ann, await seatOf(ann), { until: m => m > change.ribbon.length + 50 });
    ann.drop();
    await s.kernel.close();
    s = await server({ only: ['core', 'race'], data });
    const again = await s.client({ name: 'Ann', cookie });
    await again.enter('chutes');
    assert.deepEqual(await again.next(MSG.run), { race: null, why: 'gone', track: 'change' });
    atSign(roomOf(s, again).players.get(again.me.id), 'change');
  } finally { await s.stop(); fs.rmSync(data, { recursive: true, force: true }); }
}));

test('two at the finish in the same moment: each has a rank of their own, also when the slower one is heard first', () => quick(async () => {
  const s = await server({ only: ['core', 'race'] });
  try {
    const all = [await s.client({ name: 'Ann' }), await s.client({ name: 'Ben' }), await s.client({ name: 'Cleo' })];
    for (const c of all) { await c.enter('chutes'); walk(c); }
    const [ann, ben, cleo] = all, { race } = await ann.request(MSG.open, { track: 'change' }), room = roomOf(s, ann), control = room.data.raceControl;
    for (const c of [ben, cleo]) await c.request(MSG.join, { race });
    for (const c of all) await c.request(MSG.ready);
    const seats = await Promise.all(all.map(c => c.next(MSG.seat, d => d.id && d.hold)));
    await sleep(room.state.get(STATE.race(race)).goAt - s.kernel.now() + 100);
    for (const c of all) await follow(s, c, seats[all.indexOf(c)], { early: true, until: m => m > change.ribbon.length + 8 || m > 8 });
    const now = s.kernel.now();
    all.map(c => control.racerOf(room.players.get(c.me.id))).forEach((r, i) => { r.ms = 70000 - i * 100; r.doneAt = now - 280 + i * 60; r.race.dirty = true; });       // Ann, the slowest, is heard first
    const done = await Promise.all(all.map(c => c.next(MSG.done)));
    assert.deepEqual(done.map(d => d.place), [3, 2, 1]);
    assert.deepEqual(done.map(d => d.rank), [3, 2, 1], 'the table knew the faster ones already');
  } finally { await s.stop(); }
}));

test('a road somebody built: its own book, no coins, news only when it is long enough, and a fresh book for a new layout', async () => {
  const s = await server({ only: ['core', 'economy', 'race'] }), heard = [];
  RULES.full = 4;                                // also when they come elsewhere, no driver of the house drives here
  try {
    s.kernel.bus.on('race:finish', e => heard.push(e));
    const world = await s.kernel.worlds.create({ name: 'Ring', template: 'core:studio', ownerId: null, visibility: 'public', rules: { build: 'everyone', fly: true } });
    const ann = await s.client({ name: 'Ann' });
    await ann.enter(world.slug); walk(ann);
    const room = roomOf(s, ann), me = () => room.players.get(ann.me.id), { straight, bend, start } = PROP, pieces = [];
    for (const type of [straight, bend, straight, bend, straight, bend, straight, bend]) {
      const p = { id: `t${pieces.length}`, type, scale: 1, x: 44, y: 8, z: 72, yaw: 0, data: {} };
      if (pieces.length) { const net = network(pieces), e = openEnds(net).filter(o => o.prop === pieces.at(-1)).at(-1), to = snapPiece(type, { x: e.x, y: e.y, z: e.z, yaw: 0 }, net, { flip: 0, magnet: 3 }); Object.assign(p, { x: to.x, y: to.y, z: to.z, yaw: to.yaw }); }
      pieces.push(p);
    }
    for (const { type, x, y, z, yaw } of pieces) await ann.request('prop.place', { type, x, y, z, yaw });
    const { prop: arch } = await ann.request('prop.place', { type: start, x: pieces[0].x, y: 8.3, z: pieces[0].z, yaw: 0, data: { laps: 1, name: 'Round the lamp' } }), id = `w-${arch.id}`;
    await assert.rejects(ann.request(MSG.open, { track: 'w-nothing' }));

    me().teleport(arch.x + 90, 40, arch.z, 0); ann.move(arch.x + 90, 40, arch.z); await sleep(100);
    await assert.rejects(ann.request(MSG.open, { track: id }), /too far away/);
    me().teleport(arch.x, 8.6, arch.z + 3, 0); ann.move(arch.x, 8.6, arch.z + 3); await sleep(100);

    // Somebody else's race is no way through a wall either, unless one was asked.
    const bob = await s.client({ name: 'Bob' });
    await bob.enter(world.slug); walk(bob);
    const b = () => room.players.get(bob.me.id), to = async (x, y, z) => { b().teleport(x, y, z, 0); bob.move(x, y, z); await sleep(100); };
    await to(arch.x + 90, 40, arch.z);
    const { race: theirs } = await ann.request(MSG.open, { track: id });
    await assert.rejects(bob.request(MSG.join, { race: theirs }), /too far away/);
    assert.ok(Math.abs(b().x - arch.x) > 80);
    await to(arch.x, 8.6, arch.z + 3);
    await bob.request(MSG.join, { race: theirs });
    await ann.request(MSG.quit); await bob.request(MSG.quit);
    await to(arch.x, 8.6, arch.z + 3);
    const { race: other } = await ann.request(MSG.open, { track: id });
    await bob.next(MSG.ask, d => d.race === other && d.until > s.kernel.now());
    await to(arch.x + 90, 40, arch.z);
    await bob.request(MSG.join, { race: other });                                  // asked is asked, wherever one has walked since
    await bob.request(MSG.quit); await ann.request(MSG.quit); await bob.close();
    me().teleport(arch.x, 8.6, arch.z + 3, 0); ann.move(arch.x, 8.6, arch.z + 3); await sleep(100);

    /** One race: the cart is set down before every gate and rolls through it. */
    async function drive() {
      ann.clear();
      await ann.request(MSG.open, { track: id });
      const seat = await seatOf(ann), run = room.data.raceControl.runOf(me()), cart = room.ents.get(seat.id), { track } = run;
      assert.equal(room.ents.all('race:cart').filter(e => e.state.house).length, 0, 'no driver of the house on a road somebody built');
      await sleep(seat.hold - s.kernel.now() + 60);
      for (let n = 0; n < 60 && !ann.got(MSG.done).length; n++) {
        const next = nextGate(track, run), g = next?.gate;
        if (!g) break;
        const at = d => ({ x: g.x + g.ux * 1.05 + g.tx * d, y: g.y + g.uy * 1.05 + g.ty * d, z: g.z + g.uz * 1.05 + g.tz * d, q: seat.at.q });
        room.data.raceCarts.place(cart, at(-2)); await sleep(30);
        for (let i = 1; i <= 4; i++) { report(ann, cart.netId, at(-2 + i)); await sleep(45); }
        await sleep(30);
      }
      return { d: await ann.next(MSG.done, null, 4000), track };
    }
    const { d, track } = await drive(), long = track.length * track.laps >= 200;
    assert.equal(d.track, id); assert.equal(d.rank, 1); assert.equal(d.coins, 0); assert.equal(d.medal, ''); assert.equal(d.best, true);
    assert.equal(heard.length, long ? 1 : 0, `${Math.round(track.length)} m`);
    assert.equal(room.state.get(STATE.top(id))[0].ms, d.ms);
    const book = await ann.request(MSG.board, { track: id });
    assert.equal(book.title, 'Round the lamp'); assert.equal(book.medals, null); assert.deepEqual(book.mine, { rank: 1, ms: d.ms, medal: '' });
    assert.equal(s.kernel.db.get("SELECT count(*) AS n FROM scores WHERE board LIKE 'race:w-%'").n, 0, 'nothing of it lies in the tables of the platform');

    // Three laps are another road.
    await ann.request('prop.update', { id: arch.id, patch: { data: { laps: 3 } } }); await sleep(200);
    assert.deepEqual((await ann.request(MSG.board, { track: id })).top, []);
    const again = await drive();
    assert.equal(again.d.before, 0, 'the old ghost knows another road'); assert.equal(heard.length, (long ? 1 : 0) + (again.track.length * 3 >= 200 ? 1 : 0));
    assert.ok(again.track.length * 3 >= 200);
  } finally { RULES.full = 0; await s.stop(); }
});

test('a gate stands where its ribbon is', () => { const g = gateOn(change.ribbon, 10), p = change.ribbon.point(10, 0, 0); assert.ok(Math.hypot(g.x - p.x, g.z - p.z) < 0.5); });
