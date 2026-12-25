// Runs, medals, records, ghosts and the trampoline: what counts, what does not, who gets to see it, and what survives a restart. Owner: W03.5.
// The four flights themselves are travelled in flights.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { server, sleep } from '../../../tools/testkit.mjs';
import { TMP } from '../../../tools/lib-args.mjs';
import { COURSES, MEDALS, MSG } from '../shared/ids.js';
import { CLOTH, TIMES, clockText, medalOf, packPath, splitText, unpackPath } from '../shared/defs/course.js';
import { passes } from '../server/course/runs.js';
import { course } from '../server/course.js';
import { bench } from './bench.js';

const WORLD = 'proving-stairs', ONLY = ['core', 'motion'];
const near = (a, b, e, what = '') => assert.ok(Math.abs(a - b) <= e, `${what}: ${a} is not near ${b}`);

/** A straight flight of three gates across the landing, so that a run takes seconds. Everything else about it is real. */
function shortFlight(s, id = 'drop') {
  const room = s.kernel.rooms.all().find(r => r.world.slug === WORLD), gate = (x, n, last) => ({ x, y: 64, z: 130, yaw: Math.PI / 2, cos: 0, sin: 1, w: 5, h: 5, n, last, back: { x: x - 1, y: 64, z: 130, yaw: Math.PI / 2, floor: 60 } });
  room.data.motionCourse.flights = new Map([[id, [gate(84, 0, false), gate(78, 1, false), gate(72, 2, true)]]]);
  return room;
}
/** Walks there in a straight line, 20 reports a second. */
async function walk(c, x, z, { speed = 8, y = 64, mode = 'walk' } = {}) {
  const from = { ...c.you }, dx = x - from.x, dz = z - from.z, far = Math.hypot(dx, dz), begun = performance.now();
  for (let k = 0; k < 1;) {
    await sleep(45);
    k = Math.min(1, (performance.now() - begun) / 1000 * speed / far);
    c.move(from.x + dx * k, y, from.z + dz * k, { mode, vx: dx / far * speed, vz: dz / far * speed, yaw: Math.atan2(-dx, -dz) });
  }
}
/** Puts somebody next to the first gate. */
async function ready(s, c, x = 86.5, z = 130) {
  await c.request(MSG.quit, {});
  s.kernel.rooms.all().find(r => r.world.slug === WORLD).players.get(c.me.id).teleport(x, 64, z, Math.PI / 2, 'test');
  await sleep(120);
  c.move(x, 64, z); await sleep(200);
  c.clear();
}

test('the way between two places meets an opening or does not', () => {
  const g = { x: 10, y: 5, z: 10, cos: 1, sin: 0, w: 4, h: 4 }, at = (x, y, z) => ({ x, y, z });
  near(passes(g, at(10, 5, 11), at(10, 5, 7)), 0.25, 1e-9, 'share of the way');
  assert.equal(passes(g, at(10, 5, 12), at(10, 5, 11)), -1, 'not there yet');
  assert.equal(passes(g, at(13, 5, 11), at(13, 5, 9)), -1, 'past the post');
  assert.equal(passes(g, at(10, 9, 11), at(10, 9, 9)), -1, 'over the beam');
  assert.ok(passes(g, at(10, 5, 9), at(10, 5, 11)) > 0, 'also from behind');
});

test('medals, times and the packed way', () => {
  for (const id of COURSES) {
    const [gold, silver, bronze] = TIMES[id];
    assert.ok(gold < silver && silver < bronze);
    assert.deepEqual([gold, gold + 1, silver, bronze, bronze + 1].map(ms => medalOf(id, ms)), ['gold', 'silver', 'silver', 'bronze', '']);
  }
  assert.equal(medalOf('drop', 42200), 'silver', 'a first flight with bumps in it leaves something to win');
  assert.equal(clockText(61490), '1:01.49');
  assert.match(splitText(-1200), /^-1\.20/);
  const flat = [];
  for (let i = 0; i < 700; i++) flat.push(40 + Math.sin(i / 9) * 30, 64 - i / 20, 100 + i / 30, i / 11, i % 5);
  const back = unpackPath(packPath(flat));
  assert.equal(back.length, flat.length);
  for (let i = 0; i < flat.length; i++) assert.ok(Math.abs(back[i] - flat[i]) < 0.03, `value ${i}`);
});

test('the note of a medal and its coins are saved together or not at all', { timeout: 60000 }, async () => {
  const s = await server({ only: [...ONLY, 'economy'] });
  try {
    const { kernel: k } = s, ann = await s.client({ name: 'Ann' });
    await ann.enter(WORLD); await sleep(200);
    shortFlight(s);
    const run = async () => { await ready(s, ann); await walk(ann, 81, 130); await walk(ann, 69, 130); await sleep(300); };
    const notes = () => k.db.all("SELECT key FROM kv WHERE module = 'motion' AND scope = ? AND key LIKE 'medal:%'", `user:${ann.me.id}`).length;
    const paid = () => k.db.all("SELECT key FROM economy_paid WHERE key LIKE 'motion:%'").length, had = k.wallet.balance(ann.me.id);
    k.db.raw.exec("CREATE TEMP TRIGGER cut BEFORE INSERT ON economy_paid WHEN NEW.key LIKE 'motion:%' BEGIN SELECT RAISE(ABORT, 'the power is gone'); END");
    await run();
    assert.equal(paid(), 0); assert.equal(notes(), 0, 'nothing is noted that was not paid');
    k.db.raw.exec('DROP TRIGGER cut');
    await run();
    assert.equal(paid(), 1, 'so the next run still wins it'); assert.ok(notes() > 0); assert.ok(k.wallet.balance(ann.me.id) > had);
  } finally { await s.stop(); }
});

test('a run in order counts, shortcuts do not, and it is all still there after a restart', { timeout: 90000 }, async () => {
  const data = path.join(TMP, 'W03.5', `restart-${process.pid}`);
  fs.rmSync(data, { recursive: true, force: true });
  let s = await server({ only: ONLY, data });
  try {
    const heard = [];
    s.kernel.bus.on('motion:course', e => heard.push(e));
    const ann = await s.client({ name: 'Ann' }), ben = await s.client({ name: 'Ben' });
    const entered = await ann.enter(WORLD);
    assert.ok(!('_back' in entered.world.marks), 'the places to return to stay on the server');
    await ben.enter(WORLD);
    await sleep(200);
    const room = shortFlight(s), body = c => room.players.get(c.me.id);

    // in order
    await ready(s, ann);
    const t0 = Date.now();
    await walk(ann, 81, 130);
    const start = await ann.next(MSG.run);
    assert.equal(start.course, 'drop'); assert.equal(start.gate, 0); assert.equal(start.of, 2); assert.equal(start.best, 0);
    await walk(ann, 69, 130);
    const second = await ann.next(MSG.run), first = await ann.next(MSG.done);
    assert.equal(second.gate, 1); assert.equal(second.splits.length, 2);
    near(first.ms, 1500, 350, 'twelve metres at eight a second');
    assert.ok(first.ms < Date.now() - t0);
    assert.equal(first.medal, 'gold'); assert.equal(first.best, true); assert.equal(first.rank, 1); assert.equal(first.before, 0);
    assert.deepEqual(heard, [{ userId: ann.me.id, course: 'drop', ms: first.ms, medal: 'gold' }]);
    assert.equal(ann.got(MSG.ghost).length, 0, 'there was no best run before');
    const board = await ann.request(MSG.board, { course: 'drop' });
    assert.equal(board.mine.ms, first.ms); assert.equal(board.mine.rank, 1); assert.equal(board.top[0].name, 'Ann'); assert.deepEqual(board.medals, TIMES.drop);
    assert.equal(room.state.get('motion.top.drop')?.[0].ms, first.ms, 'and on the table in the world');
    await assert.rejects(ann.request(MSG.board, { course: 'nowhere' }));

    // the second time with company, which nobody else gets to see
    ben.clear();
    await ready(s, ann);
    await walk(ann, 81, 130, { speed: 5 });
    const ghost = await ann.next(MSG.ghost);
    assert.equal(ghost.course, 'drop');
    const places = unpackPath(ghost.path);
    near(places.length / 5, first.ms / ghost.step, 2, 'ten places a second');
    near(places[0], 84, 2.5, 'begins in the gate'); near(places.at(-5), 72, 2.5, 'ends in the finish');       // one place is 0.8 metres from the next, and more when this computer is busy and the walker comes in larger steps
    await walk(ann, 69, 130, { speed: 5 });
    const slower = await ann.next(MSG.done);
    assert.equal(slower.best, false); assert.equal(slower.before, first.ms); assert.ok(slower.ms > first.ms);
    assert.equal((await ann.request(MSG.board, { course: 'drop' })).mine.ms, first.ms, 'the best one stays');
    assert.equal(ben.got(MSG.ghost).length + ben.got(MSG.run).length + ben.got(MSG.done).length, 0);

    // around the middle gate: the finish does not answer
    heard.length = 0;
    await ready(s, ben);
    await walk(ben, 81, 130); await walk(ben, 78, 134); await walk(ben, 75, 130); await walk(ben, 69, 130);
    assert.equal((await ben.next(MSG.run)).gate, 0);
    assert.equal(ben.got(MSG.run).length + ben.got(MSG.done).length + ben.got(MSG.ghost).length, 0);
    // backwards through all of them: nothing begins either
    await ready(s, ben, 69);
    await walk(ben, 87, 130);
    assert.ok(!ben.got(MSG.run).some(d => d.course && d.startedAt > s.kernel.now() - 2500 && d.gate === 0 && d.splits.length === 1), 'the start gate only counts forwards');
    assert.equal(ben.got(MSG.done).length, 0);

    // carried by somebody else
    await ready(s, ben);
    await walk(ben, 81, 130); await ben.next(MSG.run, d => d.course === 'drop');
    body(ben).teleport(70, 64, 130, 0, 'test');
    assert.equal((await ben.next(MSG.run, d => d.course === null)).why, 'teleport');
    // a leap nobody can make is refused by the movement check and wins nothing
    await ready(s, ben);
    await walk(ben, 81, 130); ben.move(70, 64, 130); await sleep(300);
    assert.equal(ben.got(MSG.done).length, 0);
    // flying
    room.world.rules.fly = true;
    await ready(s, ben);
    await walk(ben, 69, 130, { mode: 'fly', y: 64.5 });
    assert.equal(ben.got(MSG.run).length + ben.got(MSG.done).length, 0, 'nobody flies through a start');
    await ready(s, ben);
    await walk(ben, 81, 130); await ben.next(MSG.run, d => d.course === 'drop');
    await walk(ben, 74, 130, { mode: 'fly', y: 64.5 });
    assert.equal((await ben.next(MSG.run, d => d.course === null)).why, 'fly');
    room.world.rules.fly = false;
    assert.deepEqual(heard, []);
    assert.equal((await ben.request(MSG.board, { course: 'drop' })).mine, null);

    // falling, giving up, again
    await ready(s, ben);
    await walk(ben, 77, 130); await ben.next(MSG.run, d => d.gate === 1);
    await sleep(150);
    body(ben).y = 58;
    const fell = await ben.next(MSG.run, d => d.fell);
    assert.equal(fell.falls, 1); assert.equal(fell.gate, 1);
    near(body(ben).x, 77, 0.01, 'stands behind the last gate again'); near(body(ben).y, 64, 0.01);
    await ben.request(MSG.quit, { again: true });
    near(body(ben).x, 87.5, 0.01, 'before the start');
    assert.equal((await ben.next(MSG.run, d => d.course === null)).why, 'again');
    await sleep(100); ben.move(87.5, 64, 130); await sleep(100);
    await walk(ben, 81, 130); await ben.next(MSG.run, d => d.course === 'drop');
    await ben.request(MSG.quit, {});
    assert.equal((await ben.next(MSG.run, d => d.course === null)).why, 'quit');
    // a lost line ends a run
    await ready(s, ben);
    await walk(ben, 81, 130); await ben.next(MSG.run, d => d.course === 'drop');
    await ben.drop(); await sleep(150);
    assert.ok(!body(ben)?.data.motionCourse?.run);

    // a new server with the same data
    const { cookie } = ann;
    await s.stop();
    s = await server({ only: ONLY, data });
    const again = await s.client({ cookie }), eve = await s.client({ name: 'Eve' });
    await again.enter(WORLD); await eve.enter(WORLD); await sleep(200);
    const now = shortFlight(s);
    assert.equal((await again.request(MSG.board, { course: 'drop' })).mine.ms, first.ms);
    assert.equal((await eve.request(MSG.board, { course: 'drop' })).top[0].ms, first.ms);
    // it has never seen a flight of hers, but her page has
    await assert.rejects(again.request(MSG.quit, { again: true }), /not started a flight/);
    await again.request(MSG.quit, { again: true, course: 'drop' });
    near(now.players.get(again.me.id).x, 87.5, 0.01, 'before the start of the flight the page remembers');
    await assert.rejects(again.request(MSG.quit, { again: true, course: 'moon' }));
    await ready(s, again); await ready(s, eve, 86.5, 131);
    await Promise.all([walk(again, 81, 130), walk(eve, 81, 131)]);
    assert.deepEqual((await again.next(MSG.ghost)).path, ghost.path);
    assert.equal((await again.next(MSG.run)).best, first.ms);
    assert.equal((await eve.next(MSG.run)).best, 0);
    assert.equal(eve.got(MSG.ghost).length, 0, 'not for anybody else');
  } finally { await s.stop(); fs.rmSync(data, { recursive: true, force: true }); }
});

test('gates in a world of somebody else are only decoration', () => {
  const b = bench({ build(w) { w.box(0, 0, 0, 127, 3, 127, 'core:stone'); for (const [n, z] of [[0, 60], [1, 50]]) w.prop('motion:gate', 40, 4, z, { data: { course: 'stairs', n, last: n === 1, w: 6, h: 5 } }); }, claims: (k, motion) => { course(k, motion); } });
  b.at(40, 4, 64, 0); b.run(2.5, { forward: 1, sprint: true });
  assert.ok(b.p.z < 48);
  assert.ok(!b.sent.some(m => m.type === MSG.run || m.type === MSG.done));
});

for (const power of [12, 18, 26, 34]) {
  test(`a trampoline of ${power} m/s throws again and again and the server believes it`, () => {
    const b = bench({ build(w) { w.box(0, 0, 0, 127, 3, 127, 'core:stone'); w.prop('motion:trampoline', 40, 4, 40, { data: { power } }); }, claims: (k, motion) => { course(k, motion); } });
    b.at(40, 7, 40);
    let high = 0, throws = 0, before = 0;
    b.run(16, {}, p => { high = Math.max(high, p.y); if (p.vy > power * 0.8 && before <= 0) throws++; before = p.vy; });
    assert.ok(throws >= 3, `${throws} throws`);
    near(high, 4 + CLOTH.top + power * power / 48, power * 0.1 + 0.6, 'height');
    assert.deepEqual(b.refused, []);
    // and with speed, from a run, over to the side
    b.at(40, 4, 52, 0);
    b.run(0.85, { forward: 1, sprint: true }); b.run(0.8, { forward: 1, sprint: true, jump: true }); b.run(3, { forward: 1, sprint: true });
    assert.deepEqual(b.refused, []);
  });
}

test('no trampoline, no height: the throw itself is still checked', () => {
  const b = bench({ build(w) { w.box(0, 0, 0, 127, 3, 127, 'core:stone'); w.prop('motion:trampoline', 40, 4, 40, { data: { power: 34 } }); }, claims: (k, motion) => { course(k, motion); } });
  b.at(70, 4, 70); b.run(0.5);
  b.cheat(Array.from({ length: 30 }, (_, i) => ({ x: 70, y: 4 + i * 1.6, z: 70, mode: 'air', vy: 32 })));
  assert.ok(b.refused.length > 0);
});

test('the medals are named from the best to the least', () => assert.deepEqual(MEDALS, ['gold', 'silver', 'bronze']));
