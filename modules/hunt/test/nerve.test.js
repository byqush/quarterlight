// Nerve: who may open the hatch, what a plate feels, how the meter counts, and that no short cut leads to the quarter. Owner: W13.2.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAGS } from '../../../shared/constants.js';
import { NERVE, PLATES, RINGS, SHAKE, SITE, STATE, STEP, THING, plateAt } from '../shared/defs/nerve.js';
import { MSG, PROP, SLUG } from '../shared/ids.js';
import { createMeter, TIMES, WORDS } from '../server/nerve/meter.js';
import { REST_MS, WALK } from '../server/nerve/route.js';
import { createWalk } from '../server/nerve/walk.js';
import { server, sleep } from '../../../tools/testkit.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

// ── with a clock of our own ───────────────────────────────────────────────
function fakeRoom() {
  const props = new Map(), state = {}, solid = new Set(), timers = [], sent = [], edits = [];
  let n = 0;
  const room = {
    now: 1000, players: new Map(), props_: props, state_: state, solid, sent, edits,
    colliders: { set: id => solid.add(id), remove: id => solid.delete(id) },
    state: { set: (key, v) => { state[key] = v; }, get: key => state[key] },
    props: { add: p => { const prop = { ...p, id: `p${++n}` }; props.set(prop.id, prop); return prop; }, remove: id => props.delete(id) },
    edit: cells => { edits.push(cells); }, send: (type, d) => sent.push([type, d]),
    after: (ms, fn) => timers.push({ at: room.now + ms, fn }),
    run() { for (const t of timers.splice(0)) if (t.at <= room.now) t.fn(); else timers.push(t); },
  };
  return room;
}
function body(room, id, x, y, z, more = {}) {
  const p = { id, name: id, x, y, z, vx: 0, vy: 0, vz: 0, mode: 'walk', flags: 0, at: () => ({ x: p.x, y: p.y, z: p.z }), ...more };
  room.players.set(id, p);
  return p;
}
const [first, second] = PLATES;

test('a plate carries whoever walks, and drops under haste, a jump, and a browser that lies about its speed', () => {
  const room = fakeRoom(), falls = [], walk = createWalk(room, { onFall: p => falls.push(p.id) }), ann = body(room, 'ann', first.x, SITE.walkY, first.z);
  const tick = (ms = 50) => { room.now += ms; walk.step(room.now); };
  Object.assign(ann, { vx: 5.2, at: () => ({ x: ann.x - 3.1, y: ann.y, z: ann.z }) });
  for (let i = 0; i < 20; i++) tick();
  assert.deepEqual(falls, [], 'walking is safe');
  ann.vx = 8.6;
  tick();
  assert.deepEqual(falls, ['ann']);
  assert.equal(plateAt(room.state_[STATE.walk][0], room.now), 1);
  tick(SHAKE.rattle + 10);
  assert.ok([0, 1, 2, 3, 4].every(i => !room.solid.has(`hunt.plate:${i}`)), 'the whole row ahead is gone: no edge is left to grab');
  assert.ok(room.solid.has('hunt.plate:5'), 'the row round the corner is not');
  ann.y = SITE.netY;
  tick(SHAKE.gone);
  assert.ok(room.solid.has('hunt.plate:0'), 'and come back');

  Object.assign(ann, { x: second.x, y: SITE.walkY, vx: 0, mode: 'air', at: () => ({ x: ann.x, y: ann.y, z: ann.z }) });
  for (let i = 0; i < 5; i++) tick();
  ann.mode = 'walk'; tick();
  assert.equal(falls.length, 2, 'landing from a jump');
  tick(SHAKE.rattle + SHAKE.gone + 100);
  ann.at = () => ({ x: ann.x - 5, y: ann.y, z: ann.z }); tick();
  assert.equal(falls.length, 3, 'its own word about its speed is not enough');
});

test('the way counts only in its order and on foot', () => {
  const room = fakeRoom(), walk = createWalk(room, { onFall() {} }), ann = body(room, 'ann', 0, 0, 0), stand = (x, y, z, mode = 'walk') => { Object.assign(ann, { x, y, z, mode }); room.now += 50; walk.step(room.now); };
  stand(48.5, 33, 27); stand(48.5, 33, 38); stand(48.5, 33, 56);
  assert.equal(walk.passed('ann'), 0, 'whoever begins at the end has passed nothing');
  stand(24.5, 30, 90.5, 'fly');
  assert.equal(walk.passed('ann'), 0);
  stand(24.5, 30, 90.5); stand(48.5, 30, 71); assert.equal(walk.passed('ann'), 1, 'the middle of the walk is missing');
  stand(48.5, 30, 90.5); stand(48.5, 30, 71); stand(48.5, 33, 56); stand(48.5, 33, 38); assert.equal(walk.came('ann'), false);
  stand(48.5, 33, 27);
  assert.equal(walk.came('ann'), true);
});

/** refuse: so often the file does not take the quarter. */
function hall({ refuse = 0 } = {}) {
  const room = fakeRoom(), paid = [], told = [], pressed = [], late = [];
  const k = {
    reg: { props: { has: () => true }, blocks: { get: () => ({ num: 196 }) } }, now: () => room.now, users: { get: id => ({ id }) }, after: (ms, fn) => fn(),
    net: { toUser: (id, type, d) => told.push([id, d.text]) }, fail: m => { throw new Error(m); }, log: { error() {} },
  };
  const meter = createMeter(room, k, { prize: id => { if (refuse-- > 0) throw new Error('locked'); paid.push(id); return id === 'bob' ? 'not yet' : null; }, pressed: p => pressed.push(p.id), late: p => late.push(p.id) });
  const go = ms => { for (let left = ms; left > 0; left -= 50) { room.now += 50; meter.step(room.now); room.run(); } };
  return { room, meter, go, paid, told, pressed, late, s: () => room.state_[STATE.meter] };
}
const [mx, my, mz] = SITE.meter;

test('the way for scripts still fits the world', () => {
  const room = fakeRoom(), walk = createWalk(room, { onFall() {} }), ann = body(room, 'ann', 24.5, SITE.walkY, 90.5);
  walk.step(room.now);
  for (const [x, z] of WALK) { Object.assign(ann, { x, z, y: z > 68 ? SITE.walkY : SITE.upY }); room.now += 50; walk.step(room.now); }
  assert.equal(walk.came('ann'), true);
  const end = hall(), [x, z] = WALK.at(-1);
  body(end.room, 'ann', x, my, z); end.go(REST_MS);
  assert.deepEqual(end.paid, ['ann']);
});

test('every press starts the count anew, and only the clock of the server ends it', () => {
  const { room, meter, go, paid, told, pressed, late, s } = hall(), ann = body(room, 'ann', mx, my, mz + 3);
  body(room, 'bob', mx + 2, my, mz + 4);
  go(100);
  assert.equal(s().phase, 'count'); assert.equal(s().until - room.now <= RINGS * STEP, true);
  for (let i = 1; i <= 7; i++) {
    go(RINGS * STEP - 300);
    assert.equal(s().phase, 'count');
    meter.press(ann);
    assert.equal(s().presses, i);
    assert.equal(s().until, room.now + TIMES.thanks + RINGS * STEP);
    meter.press(ann);
    assert.equal(s().presses, i, 'a second press while it is thanking changes nothing');
    go(TIMES.thanks + 100);
  }
  assert.equal(pressed.length, 7);
  assert.equal([...room.props_.values()].filter(p => p.type === PROP.label).length, 1, 'one more label after the fifth');
  go(RINGS * STEP);
  assert.equal(s().phase, 'quiet');
  assert.throws(() => meter.press(ann), /dark/);
  go(TIMES.quiet);
  assert.equal(s().phase, 'over'); assert.deepEqual(paid, []);
  assert.throws(() => meter.press(ann), /not asking/);
  assert.ok(TIMES.prize >= TIMES.words + 1600 + WORDS.length * 55 + 6000, 'she has spoken, and six seconds were free, before anything is awarded');
  go(TIMES.prize - 1000); assert.deepEqual(paid, [], 'the scene has the screen for itself');
  go(1800);
  assert.deepEqual(paid, ['ann', 'bob']);
  assert.deepEqual(told, [['bob', 'not yet']]);
  assert.equal(room.sent.filter(([type]) => type === NERVE.words).length, 1);
  assert.equal([...room.props_.values()].filter(p => p.type === 'core:portal').length, 1, 'one door out');
  assert.deepEqual(late, []);
  body(room, 'cid', mx, my, mz + 4); go(500);
  assert.deepEqual(late, ['cid'], 'whoever comes too late hears it once'); assert.deepEqual(paid, ['ann', 'bob']);
  room.players.clear(); go(TIMES.empty + 200);
  assert.equal(s().phase, 'asleep'); assert.equal(room.props_.size, 0); assert.equal(room.edits.length, 2, 'the shutter went up and down again');
});

test('leaving the hall puts it to sleep, a friend who is on the way is waited for, and what was earned survives a broken line', () => {
  const { room, meter, go, paid, s } = hall(), ann = body(room, 'ann', mx, my, mz + 3), bob = body(room, 'bob', 24.5, 30, 90.5);
  go(100);
  assert.deepEqual([s().phase, s().here, s().of], ['wait', 1, 2]);
  Object.assign(bob, { x: mx, y: my, z: mz + 5 }); go(100);
  assert.equal(s().phase, 'count');
  go(5000); ann.z = bob.z = 30; go(100);
  assert.equal(s().phase, 'asleep'); assert.equal(s().presses, 0);
  ann.z = mz + 3; bob.flags = FLAGS.AWAY; go(100);
  assert.equal(s().phase, 'count', 'nobody waits for somebody whose line is broken');
  Object.assign(bob, { flags: 0, x: 24.5, y: 30, z: 90.5 }); go(RINGS * STEP + TIMES.quiet + 200);
  assert.equal(s().phase, 'over');
  room.players.delete('ann'); meter.left('ann');
  assert.deepEqual(paid, ['ann']);
  go(TIMES.prize); assert.deepEqual(paid, ['ann'], 'and only once');
  ann.x = 24; room.players.set('ann', ann); bob.x = 24; go(TIMES.empty + 100);
  Object.assign(bob, { x: mx, y: my, z: mz + 3 }); go(TIMES.wait - 1000); assert.equal(s().phase, 'wait');
  go(1200); assert.equal(s().phase, 'count', 'but not for ever');
});

test('a quarter that could not be saved is tried again, also when nobody is in the hall any more', () => {
  const { room, meter, go, paid } = hall({ refuse: 3 });
  body(room, 'ann', mx, my, mz + 3);
  go(RINGS * STEP + TIMES.quiet + 300);
  room.players.delete('ann'); meter.left('ann');                   // from here on the room does not tick
  assert.deepEqual(paid, ['ann']);
});

// ── the real thing ────────────────────────────────────────────────────────
/** Goes there in straight lines, like a body that reports itself twenty times a second. */
async function go(c, speed, ...points) {
  let { x, y, z } = c.you;
  for (const [tx, ty, tz] of points) {
    for (;;) {
      const dx = tx - x, dy = ty - y, dz = tz - z, d = Math.hypot(dx, dz), s = speed / 20, k = Math.min(1, s / Math.max(d, 1e-6));
      x += dx * k; y += dy * k; z += dz * k;
      c.move(x, y, z, { vx: d > 0.01 ? dx / d * speed : 0, vz: d > 0.01 ? dz / d * speed : 0, flags: FLAGS.GROUND });
      await sleep(50);
      if (k === 1) break;
    }
  }
  Object.assign(c.you, { x, y, z });
}
const near = p => [p.x + Math.sin(p.yaw) * 2.5, p.y, p.z + Math.cos(p.yaw) * 2.5];

test('only who got her going again may open the hatch, and the quarter needs the Mile, the walk and the wait', { timeout: 120000 }, async () => {
  const s = await server({ only: ['core', 'hunt', 'race'] });
  try {
    const { kernel: k } = s, ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' }), [a, b] = ['Ann', 'Bob'].map(n => k.users.byName(n).id), quarters = id => k.use('hunt').quarters(id);
    await ann.enter('chutes'); await bob.enter('chutes');
    const room = k.rooms.ofUser(a), hatch = room.props.all(PROP.hatch);
    assert.equal(hatch.length, 1);
    const [sx, sy, sz] = room.world.spawn, to = [hatch[0].x - sx, 0, hatch[0].z - sz], far = Math.hypot(...to);
    assert.equal(room.voxels.raycast?.([sx, sy + 1.6, sz], to.map(v => v / far), far - 2.5) ?? null, null, 'whoever arrives in The Chutes can see the hatch');
    for (const id of [a, b]) k.rooms.playerOf(id).teleport(...near(hatch[0]));
    await sleep(100);
    const use = c => c.request('prop.use', { id: hatch[0].id, payload: null });
    assert.deepEqual(await ann.request(NERVE.lamp, {}), { on: false });
    await assert.rejects(use(ann), /lamp beside it is out/);
    k.bus.emit('race:mile', { userId: a, ms: 60000, place: 1, helped: false, stops: 0 });
    await assert.rejects(use(ann), /lamp beside it is out/);
    // The kernel still answers with its own sentence instead of the guard's (docs/requests/L13.md, 4); both are a no.
    await assert.rejects(ann.enter(SLUG.chute), /hatch in The Chutes|This world is private/, 'nor is there a way in by the address');
    k.bus.emit('race:mile', { userId: a, ms: 99000, place: 4, helped: true, stops: 1 });
    k.bus.emit('race:mile', { userId: a, ms: 58000, place: 1, helped: false, stops: 0 });
    assert.deepEqual(await ann.request(NERVE.lamp, {}), { on: true }, 'once helped stays helped');
    assert.deepEqual(await bob.request(NERVE.lamp, {}), { on: false }, 'and the lamp is a personal matter');

    ann.clear();
    await use(ann);
    const entered = await ann.next('world.enter');
    assert.equal(entered.world.slug, SLUG.chute); assert.equal(entered.state[STATE.meter], undefined);
    await ann.next('world.ready');
    const come = await bob.next(MSG.come);
    bob.clear();
    await bob.request(MSG.along, { id: come.id });
    await bob.next('world.ready');
    const inside = k.rooms.ofUser(a);
    assert.equal(k.rooms.ofUser(b), inside);
    await assert.rejects(ann.request(NERVE.press, {}), /dark/);

    const way = [[48.5, 30, 90.5], [48.5, 30, 72.5]], on = [[48.5, 30, 69.6], [48.5, 33, 66], [48.5, 33, 13.5]];
    await Promise.all([go(ann, 5, ...way).then(() => go(ann, 8.2, ...on)), go(bob, 5, ...way).then(() => go(bob, 8.2, ...on))]);
    assert.ok(k.rooms.playerOf(a).z < 14.5, `Ann is in the hall, not at ${k.rooms.playerOf(a).z}`);
    assert.equal(inside.state.get(STATE.walk), undefined, 'nobody fell');
    await sleep(200);
    assert.equal(inside.state.get(STATE.meter).phase, 'count');
    await ann.request(NERVE.press, {});
    assert.equal(inside.state.get(STATE.meter).presses, 1);
    ann.clear(); bob.clear();
    const notes = k.store._for('hunt'), owed = id => notes.get(`user:${id}`, 'nerve.owed', false);
    for (let i = 0; i < 300 && inside.state.get(STATE.meter).phase !== 'over'; i++) await sleep(200);
    await sleep(150);
    assert.deepEqual([owed(a), owed(b), quarters(a)], [true, false, []], 'it is written down before she speaks: a server that stops now costs nobody anything');
    const told = await bob.next(NERVE.told, null, 45000);
    assert.match(told.text, /not yours yet\. Your own way to it begins with the Mile, in The Chutes/);
    assert.deepEqual(quarters(a), ['nerve']); assert.deepEqual(quarters(b), []); assert.equal(owed(a), false);
    const cid = await s.client({ name: 'Cid' }), c = k.users.byName('Cid').id;
    notes.set(`user:${c}`, 'nerve.owed', true);
    await cid.enter('overglass');
    assert.deepEqual([quarters(c), owed(c)], [['nerve'], false], 'and after the next arrival it is theirs');
    assert.ok(inside.props.all('core:portal').length === 1 && inside.voxels.get(SITE.shutter.x, SITE.shutter.y0, SITE.shutter.z0) === 0, 'the way home is open');
    const free = (x, z) => [0, 1].every(h => inside.voxels.get(x, SITE.walkY + h, z) === 0);
    for (let x = 34; x >= 25; x--) assert.ok(free(x, 56), `the loud way out is walled up at x ${x}`);
    for (let z = 56; z <= 86; z++) assert.ok(free(25, z), `the loud way out is walled up at z ${z}`);
    await ann.enter('chutes'); await ann.enter(SLUG.chute); await sleep(600);
    assert.equal(k.rooms.ofUser(a), inside, 'whoever comes back by the address finds their own round again');
  } finally { await s.stop(); }
});

test('without The Chutes the journal says so', async () => {
  const s = await server({ only: ['core', 'hunt'] });
  try {
    const ann = await s.client({ name: 'Ann' });
    s.kernel.use('hunt').clue(s.kernel.users.byName('Ann').id, 'first');
    const trial = (await ann.request(MSG.page, {})).trials.find(t => t.id === 'nerve');
    assert.match(trial.missing, /not on this server/); assert.deepEqual(trial.hints, []);
  } finally { await s.stop(); }
});

test('hints grow with the tries, and the answer is not served', async () => {
  const s = await server({ only: ['core', 'hunt', 'race'] });
  try {
    const ann = await s.client({ name: 'Ann' }), id = s.kernel.users.byName('Ann').id, hints = async () => (await ann.request(MSG.page, {})).trials.find(t => t.id === 'nerve').hints.length;
    s.kernel.use('hunt').clue(id, 'first');
    const seen = [await hints()];
    for (let i = 0; i < 5; i++) { s.kernel.bus.emit('race:mile', { userId: id, ms: 60000, place: 1, helped: false, stops: 0 }); seen.push(await hints()); }
    assert.deepEqual(seen, [0, 1, 1, 2, 2, 3]);
    for (const f of ['nerve.js', 'nerve/route.js', 'nerve/meter.js']) await assert.rejects(ann.http('GET', `/modules/hunt/server/${f}`), `${f} is served`);
  } finally { await s.stop(); }
});

test('nothing a browser can load says what to do', () => {
  const files = dir => readdirSync(dir).flatMap(f => { const p = path.join(dir, f); return statSync(p).isDirectory() ? files(p) : [p]; });
  const mine = [...files(path.join(HERE, '..', 'client')), ...files(path.join(HERE, '..', 'shared'))].filter(f => /nerve/.test(f));
  assert.ok(mine.length >= 6);
  for (const f of mine) assert.doesNotMatch(readFileSync(f, 'utf8'), /stranded|helped|\bFen\b|let it run|do not press|don't press|count down\. Nobody|has to stop somewhere|not the machine|lights come on when/i, f);
  for (const id of Object.values(THING)) assert.match(id, /^hunt:nerve-/);
});
