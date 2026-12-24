// The hands: pace, reach, walls and friends; the shield and the blow that is turned back; swapping and keeping arms; shots that fan out and fly back; the practice dummies.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARMS, DUMMY, FIRST, FRESH, HOLD, KIT, MELEE_IDS, SHIELD_IDS, SHOT_IDS, SWAP, WIND, fan, muzzle, throwAt } from '../shared/arms.js';
import { EXTRA, MSG, PROP, SIDE, TELL, TIME } from '../shared/ids.js';
import { KINDS, shotAt } from '../shared/shapes.js';
import { sleep } from '../../../tools/testkit.mjs';
import { until, yard } from './stage.js';

const AHEAD = [0, 0, -1];

/** Ann and Bob against each other in the middle of the Pit, Bob `far` metres in front of Ann, both looking at each other. */
async function duel(far = 1.8, side = p => p.id) {
  const y = await yard(), { room, arena, ann, bob } = y, m = room.world.marks['arena-pit'][0], bout = arena.fight.open(room, { kind: 'test', side });
  const pa = room.players.get(ann.me.id), pb = room.players.get(bob.me.id);
  const a = bout.join(pa, { at: [m.x, m.y, m.z, 0] }), b = bout.join(pb, { at: [m.x, m.y, m.z - far, Math.PI] });
  await until(() => a.hand && b.hand);
  await sleep(120);
  a.safeUntil = b.safeUntil = 0;
  const act = (who, arm, how, hits, dir = AHEAD) => who.request(MSG.act, { arm, how, dir, seen: 0, hits });
  return { ...y, m, bout, a, b, act };
}

test('the numbers of the arms are whole and every arm can do both', () => {
  for (const id of MELEE_IDS) for (const how of ['light', 'heavy']) { const b = ARMS[id][how]; assert.ok(b.amount > 0 && b.reach > 2 && b.at < b.wait, `${id} ${how}`); }
  for (const id of MELEE_IDS) assert.ok(ARMS[id].light.at <= 125, `${id}: a quick blow is felt within 150 ms`);
  for (const id of SHOT_IDS) for (const how of ['light', 'heavy']) assert.ok(KINDS[ARMS[id][how].shot], `${id} ${how}`);
  for (const id of SHIELD_IDS) assert.ok(ARMS[id].keeps < 1 && ARMS[id].parry < FRESH, id);
});

test('a throw comes down where it was aimed, a fan spreads evenly', () => {
  const { speed, gravity } = KINDS.bulb, from = [0, 1.3, 0], to = [6, 0, -9], d = throwAt(from, to, speed, gravity), s = { kind: 'bulb', x: 0, y: 1.3, z: 0, dx: d[0] * speed, dy: d[1] * speed, dz: d[2] * speed, at: 0 };
  let best = Infinity;
  for (let t = 0; t < 3000; t += 5) { const p = shotAt(s, t, []); best = Math.min(best, Math.hypot(p[0] - to[0], p[1] - to[1], p[2] - to[2])); }
  assert.ok(best < 0.1, `it misses by ${best} m`);
  assert.ok(Math.abs(Math.hypot(...throwAt(from, [500, 0, 0], speed, gravity)) - 1) < 1e-9, 'too far is still a direction');
  const ways = fan([0, 0, -1], ARMS.slinger.heavy), deg = v => Math.atan2(v[0], -v[2]) * 180 / Math.PI;
  assert.equal(ways.length, 5);
  assert.ok(Math.abs(Math.abs(deg(ways[0])) - 9) < 0.01 && Math.abs(deg(ways[2])) < 0.01 && Math.abs(deg(ways[0]) + deg(ways[4])) < 0.01);
  assert.deepEqual(muzzle(0, 0, 0, 0), [0.24, 1.3, 0]);
});

test('a strike: the wrong arm, too fast, too far, a wall, a friend; and the third one counts', async () => {
  const { bout, a, b, act, ann, m, room, arena, stop } = await duel();
  try {
    await assert.rejects(act(ann, 'plunger', 'light', [b.id]), /not in your hand/);
    const own = ARMS.lever.light, first = await act(ann, 'lever', 'light', [b.id]);
    assert.deepEqual(first.hits, [[b.id, own.amount, 'hit']]);
    assert.deepEqual((await act(ann, 'lever', 'light', [b.id])).hits, [], 'too fast');
    b.player.teleport(m.x, m.y, m.z - 1.8, Math.PI);
    await sleep(own.wait);
    assert.equal((await act(ann, 'lever', 'light', [b.id])).hits[0][1], own.amount);
    b.player.teleport(m.x, m.y, m.z - 1.8, Math.PI);
    await sleep(own.wait);
    assert.equal((await act(ann, 'lever', 'light', [b.id])).hits[0][1], own.amount * own.combo.times, 'the third in a row');

    b.hp = 100;
    b.player.teleport(m.x, m.y, m.z - 9, Math.PI);
    await sleep(own.wait + 100);
    assert.deepEqual((await act(ann, 'lever', 'light', [b.id])).hits, [], 'too far');
    b.player.teleport(m.x, m.y, m.z + 1.8, Math.PI);
    await sleep(own.wait);
    assert.deepEqual((await act(ann, 'lever', 'light', [b.id])).hits, [], 'behind the back');

    b.player.teleport(m.x + 0.5, m.y, m.z - 2.4, Math.PI);
    const wall = [];
    for (let x = -3; x <= 3; x++) for (let y = 0; y < 4; y++) wall.push(Math.floor(m.x) + x, m.y + y, Math.floor(m.z) - 2, 1);
    room.edit(wall, { save: false });
    await sleep(own.wait);
    assert.deepEqual((await act(ann, 'lever', 'light', [b.id])).hits, [], 'behind a wall');
    assert.equal(b.hp, 100);
    bout.close();

    const crew = arena.fight.open(room, { kind: 'test' }), fa = crew.join(a.player, { at: [m.x, m.y, m.z + 6, 0] }), fb = crew.join(b.player, { at: [m.x, m.y, m.z + 4.4, 0] });
    await until(() => fa.hand);
    fb.safeUntil = 0;
    await sleep(120);
    assert.deepEqual((await act(ann, 'lever', 'light', [fb.id])).hits, [], 'a friend');
    crew.close();
  } finally { await stop(); }
});

test('the heavy blow has to be drawn back, and others see it', async () => {
  const { a, b, act, ann, bob, stop } = await duel();
  try {
    await ann.request(WIND.ask, { on: true });
    assert.deepEqual(await bob.next(WIND.tell), { by: a.id, arm: 'lever', on: true });
    await sleep(HOLD);
    assert.equal((await act(ann, 'lever', 'heavy', [b.id])).hits[0][1], ARMS.lever.heavy.amount);
    assert.equal((await bob.next(TELL.acted)).how, 'heavy');
    const wait = a.hand.next.lever - a.now;
    a.hand.next = {}; b.hp = 100;
    await act(ann, 'lever', 'heavy', [b.id]);
    assert.ok(a.hand.next.lever - a.now > wait + HOLD - 150, 'without drawing back one waits as much longer afterwards');
  } finally { await stop(); }
});

test('the shield: from the front, in the last moment, not from behind, not by hammering', async () => {
  const { a, b, act, ann, bob, arena, stop } = await duel();
  try {
    const { amount } = ARMS.lever.light, strike = async () => { a.hand.next = {}; a.hand.combo = 0; a.hand.reel = 0; b.hp = 100; return (await act(ann, 'lever', 'light', [b.id])).hits[0]; };
    await sleep(FRESH);
    await bob.request(MSG.guard, { on: true });
    assert.equal(b.player._extra[EXTRA.guard], FIRST.shield);
    assert.deepEqual(await strike(), [b.id, 0, 'parry'], 'raised in the last moment');
    assert.ok(a.hand.reel > a.now, 'whoever was turned back reels');
    await sleep(ARMS.lid.parry + 80);
    assert.deepEqual(await strike(), [b.id, Math.round(amount * (1 - ARMS.lid.keeps)), 'block']);
    await bob.request(MSG.guard, { on: false }); await bob.request(MSG.guard, { on: true });
    assert.equal((await strike())[2], 'block', 'hammering the button is no parry');
    b.player.yaw = 0;
    assert.equal((await strike())[2], 'hit', 'nothing holds from behind');
    b.player.yaw = Math.PI;

    // A machine: the sign is full, the shield went up just before
    await bob.request(MSG.guard, { on: false });
    await sleep(FRESH + 50);
    b.hp = 100;
    const results = [];
    b.bout.on.hurt = (t, blow, r) => results.push(r.res);
    b.bout.blow({ shape: 'circle', x: b.x, y: b.y, z: b.z + 1, r: 2, ms: 400, amount: 30, side: a.id });
    await sleep(300);
    await bob.request(MSG.guard, { on: true });
    await sleep(100 + TIME.grace + 120);
    assert.deepEqual(results, ['parry']);
    assert.equal(b.hp, 100);
    void arena;
  } finally { await stop(); }
});

test('swapping, and choosing arms that stay', async () => {
  const { s, a, b, act, ann, bout, arena, m, room, stop } = await duel(6);
  try {
    await assert.rejects(ann.request(MSG.arm, { arm: 'bulb' }), /hangs in the rack/);
    await assert.rejects(ann.request(MSG.arm, { arm: 'lid' }), /hangs in the rack/);
    await assert.rejects(ann.request(MSG.arms, { melee: 'board', shot: 'bulb', shield: 'bumper' }), /middle of a fight/);
    await ann.request(MSG.arm, { arm: 'slinger' });
    assert.equal(a.player._extra[EXTRA.arm], 'slinger');
    assert.deepEqual((await act(ann, 'slinger', 'light', [])).hits, []);
    assert.equal(b.hp, 100, 'nothing flies before the arm is in the hand');
    await sleep(SWAP + 60);
    await ann.request(WIND.ask, { on: true });
    await sleep(HOLD);
    await act(ann, 'slinger', 'heavy', []);
    const shots = [];
    for (let i = 0; i < 5; i++) shots.push((await ann.next(TELL.shot)).kind);
    assert.deepEqual(shots, Array(5).fill('coin'));
    await until(() => b.hp < 100);
    bout.close();

    const all = { melee: 'plunger', shot: 'bulb', shield: 'bumper' };
    assert.deepEqual((await ann.request(MSG.arms, all)).arms, all);
    await assert.rejects(ann.request(MSG.arms, { ...all, melee: 'lid' }));
    assert.deepEqual(arena.arms.kit(ann.me.id), all);
    const rack = room.props.all(PROP.rack)[0];
    a.player.teleport(rack.x, rack.y, rack.z - 1.6, 0);
    await sleep(150);
    assert.deepEqual((await ann.request('prop.use', { id: rack.id })).arms, all, 'the rack knows them, also after a reload');
    const next = arena.fight.open(room, { kind: 'test' }), f = next.join(a.player, { at: [m.x, m.y, m.z, 0] });
    await until(() => f.hand);
    assert.deepEqual(a.player._extra[KIT], ['plunger', 'bulb', 'bumper']);
    assert.equal(a.player._extra[EXTRA.arm], 'plunger');
    a.player.teleport(80, 35, 140, 0);                        // whoever stays in the Pit is taken into its own fight
    next.close();
    await until(() => a.player._extra[KIT] === undefined);
    void s;
  } finally { await stop(); }
});

test('a shot that is parried flies back', async () => {
  const { a, b, bout, arena, bob, stop } = await duel(8);
  try {
    await sleep(FRESH);
    a.player.yaw = 0;
    arena.shots.fire(bout, { kind: 'token', from: [a.x, a.y + 1.3, a.z - 1], dir: AHEAD, amount: 20 }, a);
    await sleep(320);
    await bob.request(MSG.guard, { on: true });
    await until(() => a.hp < 100);
    assert.equal(b.hp, 100);
    assert.equal(a.hp, 70, 'it comes back harder');
    bout.close();
  } finally { await stop(); }
});

test('the court: dummies are hit, fall and get up, strike back, and nobody goes out', async () => {
  const { s, room, arena, ann, stop } = await yard();
  try {
    const kills = [], p = room.players.get(ann.me.id), all = room.props.all(PROP.dummy);
    s.kernel.bus.on('combat:kill', e => kills.push(e));
    assert.ok(all.length >= 5 && all.some(d => d.data.hits === 'strikes'), 'the yard has dummies of both kinds');
    await until(() => room.ents.all(DUMMY.ent).length === all.length);
    const striker = all.find(d => d.data.hits === 'strikes' && d.x > 105), ent = room.ents.all(DUMMY.ent).find(e => e.state.prop === striker.id);
    p.teleport(striker.x, striker.y, striker.z + 1.7, 0);
    await until(() => arena.fight.of(p)?.bout.kind === 'court');
    const f = arena.fight.of(p), t = arena.fight.target(room, ent.id);
    f.safeUntil = 0;
    await until(() => f.hand);
    await sleep(150);
    const hit = await ann.request(MSG.act, { arm: 'lever', how: 'light', dir: [striker.x - p.x, 0, striker.z - p.z], seen: 0, hits: [ent.id] });
    assert.equal(hit.hits[0]?.[2], 'hit');
    assert.equal(ent.state.hp, DUMMY.hp - ARMS.lever.light.amount);
    f.hp = 5; f.hurtAt = f.now;
    await until(() => f.hp < 5, 6000);
    assert.equal(f.state, 'up'); assert.equal(f.hp, 1, 'one last bit is left');
    await until(() => f.hp === 100, 3000);
    assert.equal(arena.fight.hurt(t, 500, { by: f }).dealt, 500, 'the number is the true one');
    assert.equal(t.state, 'fallen'); assert.equal(ent.state.act.n, 'fall');
    await until(() => t.state === 'up', DUMMY.up + 1500);
    assert.equal(ent.state.hp, DUMMY.hp);
    assert.deepEqual(kills, [], 'nobody earns anything with a dummy');
    p.teleport(80, 35, 140, 0);
    await until(() => !arena.fight.of(p));
    assert.equal(p._extra[EXTRA.arm], undefined);
  } finally { await stop(); }
});

test('a dummy in a world of a player works there, and in an arena post of a builder', async () => {
  const { s, room, arena, ann, stop } = await yard();
  try {
    const { x, y, z } = room.world.marks['arena-lot'][0], prop = room.props.add({ type: PROP.dummy, x, y, z }, { save: false }), p = room.players.get(ann.me.id);
    await until(() => room.ents.all(DUMMY.ent).some(e => e.state.prop === prop.id));
    p.teleport(x, y, z + 3, 0);
    await until(() => arena.fight.of(p)?.bout.practice);
    const host = arena.fight.open(room, { kind: 'post', area: { x, y, z, w: 20, h: 6, d: 20 }, side: SIDE.crew }), t = () => arena.fight.target(room, room.ents.all(DUMMY.ent).find(e => e.state.prop === prop.id)?.id);
    await until(() => t()?.bout === host);
    host.close();
    await until(() => t() && t().bout.practice, 4000);
    room.props.remove(prop.id);
    await until(() => !room.ents.all(DUMMY.ent).some(e => e.state.prop === prop.id));
    void s;
  } finally { await stop(); }
});
