// The Mile and Small Change: length, a drive without a fall, the fork, what moves across, the road that unrolls, and Fen, who is helped only by whoever really stops.
// The team calls this file w14-2 as well. Owner: W14.2.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MSG } from '../shared/ids.js';
import { CHUTE, FEN, MILE, OBSTACLES, houseTracks, supports } from '../shared/defs/tracks.js';
import { FEN_KNOWS, linesFor, readMs } from '../shared/defs/fen.js';
import { FRONT, YARD } from '../shared/site.js';
import { crosses, forks } from '../shared/track.js';
import { createTalk } from '../client/mile/fen.js';
import { at, touch } from '../client/mile/obstacles.js';
import { stripGeometry } from '../client/strip.js';
import { pilot } from './pilot.js';
import { server, sleep } from '../../../tools/testkit.mjs';

const { tracks, road } = houseTracks(), mile = tracks.get('mile'), change = tracks.get('change');

test('a mile is 1,609 metres, begins high up and ends in front of the yard', () => {
  assert.equal(Math.round(mile.length), MILE); assert.equal(MILE, 1609);
  const first = mile.gates[0], last = mile.gates.at(-1);
  assert.ok(first.y - FRONT.y > 100, `it begins ${Math.round(first.y - FRONT.y)} m up`);
  assert.ok(Math.abs(last.x - FRONT.x) < 2 && Math.abs(last.z - FRONT.mile) < 0.5 && last.tx > 0.99, 'the finish lies where the yard looks');
  const end = mile.ribbon.point(mile.ribbon.length);
  assert.ok(end.x <= 330);
  assert.equal(change.laps, 3);
  assert.ok(Math.abs(change.gates[0].x - FRONT.x) < 0.5 && Math.abs(change.gates[0].z - FRONT.z) < 0.5 && change.gates[0].tx > 0.95);
});

test('no road enters the yard, and none passes so low over another that a driver would hit it', () => {
  const all = road.ribbons.flatMap(r => Array.from({ length: Math.floor(r.count / 3) }, (_, i) => ({ r, i: i * 3 })));
  for (const { r, i } of all) assert.ok(!(r.px[i] + r.half[i] > YARD.x0 && r.px[i] - r.half[i] < YARD.x1 && r.pz[i] + r.half[i] > YARD.z0), `${r.id} at ${i}`);
  for (const a of all) for (const b of all) {
    if (a.r === b.r && (Math.abs(a.i - b.i) < 40 || a.r.closed && a.r.count - Math.abs(a.i - b.i) < 40)) continue;
    const high = b.r.py[b.i] - a.r.py[a.i];
    if (high < 0 || high > 6 || Math.hypot(a.r.px[a.i] - b.r.px[b.i], a.r.pz[a.i] - b.r.pz[b.i]) > a.r.half[a.i] + b.r.half[b.i]) continue;
    // Only a branch touches the road it leaves, and only at its two ends.
    const [side, on] = a.r.id === 'short' || a.r.id === 'over' ? [a, b] : [b, a], [track, end] = side.r.id === 'short' ? [mile, 45] : [change, 34];
    assert.ok(side.r === track.branches[0].ribbon && on.r === track.ribbon && (side.i < end || side.i > side.r.length - end), `${a.r.id} ${a.i} and ${b.r.id} ${b.i}`);
  }
});

test('the chute begins and ends exactly in the Mile, as wide, as flat and as curled', () => {
  const short = mile.branches[0].ribbon, a = {}, b = {};
  for (const [s, on] of [[0, CHUTE.from - 6], [short.length, CHUTE.to + 6]]) {
    short.at(s, a); mile.ribbon.at(on, b);
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.3, 'the same place');
    assert.ok(Math.abs(a.half - b.half) < 0.3 && Math.abs(a.curl - b.curl) < 0.08, 'the same shape');
    assert.ok(a.tx * b.tx + a.ty * b.ty + a.tz * b.tz > 0.99 && a.ux * b.ux + a.uy * b.uy + a.uz * b.uz > 0.99, 'the same direction');
  }
});

test('good and bad drivers arrive without a fall, and stopping for her pays', () => {
  const run = (track, opts) => { const r = pilot(track, road, opts); assert.ok(r.ms, `${track.id} ${JSON.stringify(opts)} arrives`); assert.equal(r.falls, 0, `${track.id} ${JSON.stringify(opts)}`); return r.ms; };
  for (const skill of [1, 0.5, 0]) {
    const long = run(mile, { skill }), short = run(mile, { skill, branch: 'short' }), small = run(change, { skill });
    // Four seconds beside her, and one and a half for the brakes and for getting going again.
    assert.ok(short + 5500 < long, `skill ${skill}: ${short} + 5500 < ${long}`);
    if (skill === 1) for (const [track, ms] of [[mile, long], [change, small]]) assert.ok(ms < track.medals.gold, `${track.id}: gold ${track.medals.gold} is within reach, the pilot needs ${ms}`);
    if (skill === 0) for (const [track, ms] of [[mile, long], [change, small]]) assert.ok(ms < track.medals.bronze, `${track.id}: bronze ${track.medals.bronze} is for everybody, ${ms}`);
  }
});

test('what moves follows the clock alone, and half of the road is always free', () => {
  const free = (o, state, u) => !touch(o, state, 0, u, 0);
  for (const o of OBSTACLES) {
    assert.ok(o.s > 30 && !mile.ribbon.isGap(o.s));
    for (let t = 0; t < o.every; t += 20) {
      const now = 1.766e12 + t, a = at(o, now, {}), b = at(o, now, {}), c = at(o, now + o.every, {});
      assert.deepEqual(a, b);
      for (const key in a) if (typeof a[key] === 'number') assert.ok(Math.abs(a[key] - c[key]) < 1e-3, `${o.id}: a round later it is in the same place`);
      let best = 0, now_ = 0;
      for (let u = -4.8; u <= 4.8; u += 0.2) { now_ = free(o, a, u) ? now_ + 0.2 : 0; best = Math.max(best, now_); }
      assert.ok(best >= 2.4, `${o.id} leaves ${best.toFixed(1)} m free`);
    }
  }
  const punch = OBSTACLES.find(o => o.kind === 'punch');
  for (let t = 0; t < punch.every; t += 10) {                 // the lamp is on for at least a second before it can hit
    const s = at(punch, 1.766e12 + t, {});
    if (s.left < 1.2 && s.left > 0) { const before = at(punch, 1.766e12 + t - 900, {}); assert.ok(before.warnLeft || s.left > 0 && !s.warnLeft); }
  }
});

test('columns stand beside the lower roads, never in them', () => {
  const list = supports();
  assert.ok(list.length > 25);
  for (const p of list) for (const r of road.ribbons) for (let i = 0; i < r.count; i += 2) assert.ok(r.py[i] >= p.top - 1.5 || Math.hypot(r.px[i] - p.x, r.pz[i] - p.z) > r.half[i] + 1.2, `column at ${p.x}, ${p.z} and ${r.id} at ${i}`);
});

test('nothing solid stands in any road, over its full width: no leg of the tower, no edge of a board', { timeout: 60000 }, async () => {
  const s = await server({ only: ['core', 'race'] }), f = {}, p = {}, hits = [];
  try {
    const ann = await s.client({ name: 'Ann' });
    await ann.enter('chutes');
    const { space } = s.kernel.rooms.ofUser(ann.me.id);
    for (const r of road.ribbons) for (let at_ = 0; at_ < r.length; at_ += 0.75) {
      if (r.isGap(at_)) continue;
      const reach = r.at(at_, f).half - 0.6;
      for (let k = -8; k <= 8; k++) for (const h of [0.6, 1.5]) { r.point(at_, k / 8 * reach, h, p); if (!space.fits(p.x, p.y, p.z, 0.9, 0.1)) hits.push(`${r.id} at ${at_}: ${p.x.toFixed()}, ${p.y.toFixed()}, ${p.z.toFixed()}`); }
    }
    assert.deepEqual(hits.slice(0, 5), []);
  } finally { await s.stop(); }
});

test('the strip: a surface everywhere but in the gap, normals that look out, and one signature for the kit', () => {
  const g = stripGeometry(THREE, mile.ribbon, { from: 600, to: 760, every: 2 });
  for (const name of ['position', 'normal', 'color', 'road', 'strip']) assert.ok(g.getAttribute(name), name);
  const s = g.getAttribute('road'), index = g.getIndex().array, [from, to] = mile.ribbon.gaps[0], p = g.getAttribute('position'), n = g.getAttribute('normal'), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), out = new THREE.Vector3();
  let wrong = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [x, y, z] = [index[i], index[i + 1], index[i + 2]], mid = (s.getX(x) + s.getX(y) + s.getX(z)) / 3;
    assert.ok(mid < from + 1.5 || mid > to - 1.5, `nothing in the gap, ${mid}`);
    a.fromBufferAttribute(p, x); b.fromBufferAttribute(p, y); c.fromBufferAttribute(p, z); out.fromBufferAttribute(n, x);
    if (b.sub(a).cross(c.sub(a)).dot(out) < 0) wrong++;
  }
  assert.equal(wrong, 0, 'every face is wound the way its normal looks');
});

test('Fen: refused in words, helped by whoever stops, and only they get into the chute', async () => {
  const s = await server({ only: ['core', 'race'] });
  try {
    const ann = await s.client({ name: 'Ann' });
    await ann.enter('chutes');
    const room = s.kernel.rooms.all().find(r => r.players.has(ann.me.id));
    await assert.rejects(ann.request(MSG.help), /racing on the Mile/);
    await ann.request(MSG.open, { track: 'mile' });
    const seat = await ann.next(MSG.seat, d => d.id && d.hold), ent = room.ents.get(seat.id);
    await sleep(Math.max(0, seat.hold - room.now) + 80);
    await assert.rejects(ann.request(MSG.help), /too far away/);
    // The room puts her near the lay-by; the last metres she drives herself.
    const send = (at_, u, v = 0) => { const p = mile.ribbon.pose(at_, u, 0.05); ann.drive({ netId: ent.netId, x: p.x, y: p.y, z: p.z, qx: p.q[0], qy: p.q[1], qz: p.q[2], qw: p.q[3], vx: v, vy: 0, vz: 0 }); };
    const put = at_ => { const p = mile.ribbon.pose(at_, 3, 0.05); ent.move({ x: p.x, y: p.y, z: p.z, q: p.q, vx: 0, vy: 0, vz: 0 }); const me = room.players.get(ann.me.id); me.teleport(p.x, p.y + 0.4, p.z, 0, 'test'); };
    put(FEN.s - 14);
    await sleep(150);
    for (let i = 0; i < 12; i++) { send(FEN.s - 14 + i, 3); await sleep(50); }        // 20 m/s, and the browser swears it stands still
    await assert.rejects(ann.request(MSG.help), /rolling/);
    for (let i = 0; i < 24; i++) { send(FEN.s - 3, 3); await sleep(50); }
    ann.clear();
    await ann.request(MSG.help);
    const told = await ann.next(MSG.helped);
    assert.equal(told.user, ann.me.id);
    assert.equal(ann.got(MSG.run).at(-1)?.helped, true, 'her own run says so');
    ann.clear();
    await ann.request(MSG.help);
    await sleep(80);
    assert.equal(ann.got(MSG.helped).length, 0, 'twice is once');
  } finally { await s.stop(); }
  // Without her help the fork is no fork.
  const at_ = mile.branches[0].from, step = forks(mile, { gate: at_, lap: 1, branch: '', helped: false })[0];
  assert.equal(step.allowed, false);
  assert.equal(forks(mile, { gate: at_, lap: 1, branch: '', helped: true })[0].allowed, true);
  assert.ok(crosses(step.gate, mile.branches[0].ribbon.point(step.gate.s - mile.gates[at_].s, 0, 0.1), mile.branches[0].ribbon.point(step.gate.s - mile.gates[at_].s + 60, 0, 0.1)) >= -1);
});

test('Fen: whoever has stopped beside her as well is credited, whoever stands elsewhere is not', async () => {
  const s = await server({ only: ['core', 'race'] });
  try {
    const all = [];
    for (const name of ['Ann', 'Bob', 'Cid']) { const c = await s.client({ name }); await c.enter('chutes'); all.push(c); }
    const [ann, bob, cid] = all, room = s.kernel.rooms.all().find(r => r.players.has(ann.me.id));
    const seats = await Promise.all(all.map(async c => { const seat = c.next(MSG.seat, d => d.id && d.hold); await c.request(MSG.open, { track: 'mile' }); return seat; }));
    for (const c of all) await c.request(MSG.ready).catch(() => {});                 // refused once they are off, which is just as well
    const goAt = () => Math.max(...[...room.state.entries?.() ?? []].filter(([key]) => key.startsWith('race.r.')).map(([, v]) => v.goAt), seats[0].hold);
    while (room.now < goAt() + 80) await sleep(100);
    const put = (c, seat, at_, u) => { const p = mile.ribbon.pose(at_, u, 0.05); room.ents.get(seat.id).move({ x: p.x, y: p.y, z: p.z, q: p.q, vx: 0, vy: 0, vz: 0 }); room.players.get(c.me.id).teleport(p.x, p.y + 0.4, p.z, 0, 'test'); };
    put(ann, seats[0], FEN.s - 3, 3); put(bob, seats[1], FEN.s + 4, 3); put(cid, seats[2], FEN.s - 60, 0);
    await sleep(1100);                                                              // longer than the server remembers a speed
    for (const c of all) c.clear();
    await ann.request(MSG.help);
    await sleep(150);
    assert.deepEqual(cid.got(MSG.helped).map(d => d.user).sort(), [ann.me.id, bob.me.id].sort(), 'everybody hears of the two');
    assert.equal(bob.got(MSG.run).at(-1)?.helped, true);
    assert.ok(!cid.got(MSG.run).some(r => r.helped));
  } finally { await s.stop(); }
});

test('Fen: what she says is read before the finish, is new for whoever comes back, and never says what anybody should have done', () => {
  const rides = [0, 1, 2, 3, 4, 5].map(linesFor), chutes = rides.flatMap(l => l.chute);
  for (const [times, l] of rides.entries()) {
    const way = [l.go, ...l.chute, l.bye];
    for (const line of [l.wait, l.stop, l.push, l.there, ...way]) {
      assert.ok(line && line.split(' ').length <= 13, `${times}: at thirty metres per second nobody reads more than a dozen words: ${line}`);
      assert.doesNotMatch(line, /hatch|lamp|quarter|trial|lever|coin|thank|good of you|kind of you|right thing|\bkeys?\b|press/i, `${times}: she knows nothing of the Hunt, and praises nobody`);
    }
    assert.ok(way.reduce((ms, line) => ms + readMs(line), 0) < 19000, `${times}: the fastest cart needs nineteen seconds from the push to the finish`);
  }
  assert.equal(new Set(chutes).size, chutes.length, 'six rides, and nothing on the way is said twice');
  assert.notEqual(rides[0].stop, rides[1].stop, 'she sees at once who comes there');
  assert.deepEqual(linesFor(6), linesFor(2), 'then it begins anew');
});

test('Fen: one line after the other, each for as long as it takes to read it, and none before its place', () => {
  const talk = createTalk(), one = 'One two three.', two = 'Four five.';
  assert.equal(talk.at(0, 0), '');
  talk.add(one); talk.add(two, 50);
  assert.equal(talk.at(1000, 0), one);
  assert.equal(talk.at(1000 + readMs(one) - 1, 90), one, 'it stands until it is read, however fast somebody drives');
  assert.equal(talk.at(1000 + readMs(one), 20), '', 'she has not come as far yet');
  assert.equal(talk.at(5000, 50), two);
  talk.add(one);
  talk.clear();
  assert.equal(talk.at(5001, 99), '', 'whoever gets out hears no more');
});

test('Fen: she knows who has driven behind her, counts every run once, and nobody who took the long way', async () => {
  const s = await server({ only: ['core', 'race'] });
  try {
    const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' }), all = [ann, bob], [branch] = mile.branches, every = branch.ribbon.length / (branch.gates.length + 1);
    for (const c of all) await c.enter('chutes');
    const room = s.kernel.rooms.all().find(r => r.players.has(ann.me.id)), carts = room.data.raceCarts, body = c => room.players.get(c.me.id), run = c => room.data.raceControl.runOf(body(c));
    const knows = async c => (await c.request(FEN_KNOWS)).times;
    assert.equal(await knows(ann), 0, 'a stranger');
    for (const c of all) await c.request(MSG.open, { track: 'mile' });
    for (const c of all) await c.request(MSG.ready).catch(() => {});                 // refused once they are off, which is just as well
    while (room.now < Math.max(...all.map(c => run(c)?.startAt ?? Infinity)) + 80) await sleep(50);
    /** Rolls over a place on a road, like somebody who drives. */
    async function over(c, ribbon, m) {
      const cart = carts.of(body(c));
      carts.place(cart, ribbon.pose(m - 3, 0, 0.05));
      await sleep(30);
      for (let i = 1; i <= 6; i++) { const p = ribbon.pose(m - 3 + i, 0, 0.05); c.drive({ netId: cart.netId, x: p.x, y: p.y, z: p.z, qx: p.q[0], qy: p.q[1], qz: p.q[2], qw: p.q[3], vx: 0, vy: 0, vz: 0 }); await sleep(45); }
    }
    const last = branch.gates.length - 3;
    for (const c of all) Object.assign(run(c), { helped: true, gate: branch.from });
    await over(bob, mile.ribbon, mile.gates[branch.from + 1].s + 40);
    assert.deepEqual([run(bob).gate, run(bob).branch], [branch.from + 1, ''], 'Bob has helped, and drives on along the Mile');
    Object.assign(run(ann), { branch: branch.id, gate: last - 2 });
    await over(ann, branch.ribbon, every * last);
    assert.equal(run(ann).gate, last - 1); assert.equal(await knows(ann), 0, 'she has not heard it all yet');
    await over(ann, branch.ribbon, every * (last + 1));
    assert.equal(run(ann).gate, last); assert.equal(await knows(ann), 1);
    await over(ann, branch.ribbon, every * (last + 2));
    assert.equal(run(ann).gate, last + 1); assert.equal(await knows(ann), 1, 'one run is one night');
    assert.equal(await knows(bob), 0);
  } finally { await s.stop(); }
});
