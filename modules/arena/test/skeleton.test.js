// The seams between the five parts: definitions both sides agree on, the marks of the yard, one blow, one shot, one fall and one hand that lifts. Frozen: ask the lead.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Registries } from '../../../shared/registry.js';
import blocks from '../../../shared/blocks.js';
import { check } from '../../../shared/schema.js';
import core from '../../core/shared/index.js';
import arenaDefs from '../shared/index.js';
import { ARMS, ARM_IDS, FIRST } from '../shared/arms.js';
import { BOARD, EXTRA, MARK, MSG, SCHEMA, SIDE, TELL } from '../shared/ids.js';
import { inside, lob, shotAt, towards } from '../shared/shapes.js';
import { until, yard } from './stage.js';

test('definitions and schemas hold', () => {
  const reg = new Registries();
  blocks(reg); core(reg); arenaDefs(reg);
  for (const p of reg.props.where(d => d.id.startsWith('arena:'))) assert.ok(check(p.schema ?? {}, p.data ?? {}).ok, `${p.id}: the defaults fit the schema`);
  for (const b of reg.blocks.where(d => d.id.startsWith('arena:'))) assert.ok(b.num >= 925 && b.num <= 949, b.id);
  for (const name of [...Object.values(MSG), ...Object.values(TELL)]) assert.match(name, /^arena\./);
  for (const id of ARM_IDS) assert.equal(ARMS[id].id, id);
  for (const id of Object.values(FIRST)) assert.ok(ARMS[id]);
  assert.ok(check(SCHEMA.act, { arm: 'lever', how: 'light', dir: [0, 0, -1], seen: 120, hits: ['e1'] }).ok);
  assert.ok(!check(SCHEMA.act, { arm: 'hammer', how: 'light', dir: [0, 0, -1], seen: 120, hits: [] }).ok);
});

test('shapes: who stands in a sign', () => {
  const at = { x: 0, y: 0, z: 0, yaw: 0 };
  assert.ok(inside({ ...at, shape: 'circle', r: 3 }, 2, 0, 2)); assert.ok(!inside({ ...at, shape: 'circle', r: 3 }, 3, 0, 3));
  assert.ok(!inside({ ...at, shape: 'ring', r: 6, w: 2 }, 1, 0, 1), 'close is safe'); assert.ok(inside({ ...at, shape: 'ring', r: 6, w: 2 }, 5, 0, 0));
  assert.ok(inside({ ...at, shape: 'cone', r: 4, w: 40 }, 0, 0, -3), 'yaw 0 looks towards -z'); assert.ok(!inside({ ...at, shape: 'cone', r: 4, w: 40 }, 0, 0, 3));
  assert.ok(inside({ ...at, shape: 'line', len: 10, w: 1, yaw: Math.PI / 2 }, -8, 0, 0.5)); assert.ok(!inside({ ...at, shape: 'line', len: 10, w: 1 }, 3, 0, -5));
  assert.ok(!inside({ ...at, shape: 'circle', r: 3 }, 0, 9, 0), 'not from the gallery');
  assert.equal(Math.abs(towards({ x: 0, z: 0 }, { x: 0, z: -5 })), 0);
  const [dx, dy, dz] = lob([0, 2, 0], [10, 0, 0], 20, 10), p = shotAt({ kind: 'bulb', x: 0, y: 2, z: 0, dx, dy, dz, at: 0 }, 1000, []);
  assert.ok(Math.abs(p[0] - 10) < 0.01 && Math.abs(p[1]) < 0.01, `it comes down where it should: ${p}`);
});

test('the yard has all its marks, and a fight goes from the first blow to the hand that lifts', async () => {
  const { s, room, arena, ann, bob, stop } = await yard();
  try {
    for (const name of Object.values(MARK)) if (name !== MARK.plate) assert.ok(room.world.marks[name]?.length, `the mark ${name}`);
    const a = room.players.get(ann.me.id), b = room.players.get(bob.me.id), centre = room.world.marks[MARK.pit][0];
    const bout = arena.fight.open(room, { kind: 'test' }), kills = [];
    s.kernel.bus.on('combat:kill', e => kills.push(e));
    const fa = bout.join(a, { at: [centre.x, centre.y, centre.z, 0] }), fb = bout.join(b, { at: [centre.x + 1.5, centre.y, centre.z, 0] });
    assert.equal(a.data.arena, fa); assert.equal(arena.fight.hostile(fa, fb), false, 'friends');
    fa.safeUntil = fb.safeUntil = 0;

    const foe = arena.foes.spawn(bout, 'meter', [centre.x, centre.y, centre.z - 1.6], { still: true });
    await ann.next('ent.add');
    await until(() => foe.n > 2);
    const blow = () => ann.request(MSG.act, { arm: 'lever', how: 'light', dir: [0, 0, -1], seen: 0, hits: [foe.id, b.id] });
    const { hits } = await blow();
    assert.deepEqual(hits, [[foe.id, ARMS.lever.light.amount, 'hit']], 'the machine is hit, the friend is not');
    assert.deepEqual((await blow()).hits, [], 'not faster than the arm');
    assert.equal(arena.fight.hurt(foe, 999, { by: fa }).res, 'broken');
    assert.deepEqual(kills.map(e => [e.by, e.kind]), [[a.id, 'meter']]);
    assert.equal(bout.foes.size, 0); assert.equal(room.ents.get(foe.id), null);

    bout.blow({ shape: 'circle', x: fb.x, y: fb.y, z: fb.z, r: 1, ms: 50, amount: 200, side: SIDE.foe });
    await until(() => fb.state === 'down');
    assert.equal(fa.state, 'up', 'the sign was only under Bob');
    assert.equal(b._extra[EXTRA.state], 'down');
    await ann.request(MSG.lift, { id: b.id, on: true });
    await until(() => fb.state === 'up', 5000);
    assert.equal(b._extra[EXTRA.hp], 50);

    arena.fight.shield(fb, 20); fb.safeUntil = 0;
    let ended = null;
    arena.shots.fire(bout, { kind: 'token', from: [fb.x, fb.y + 1, fb.z - 6], dir: [0, 0, 1], amount: 30, side: SIDE.foe, name: 'Till', on: { end: at => { ended = at; } } });
    await until(() => ended);
    assert.equal(fb.hp, 40, 'the shield takes the first 20');
    bout.close();
    assert.equal(a.data.arena, null); assert.equal(a._extra[EXTRA.hp], undefined, 'nothing is left of the fight');
  } finally { await stop(); }
});

test('a pot pays once, and a pot nobody closed is given back', async () => {
  const { s, arena, ann, bob, stop } = await yard();
  try {
    const { wallet } = s.kernel, ids = [ann.me.id, bob.me.id];
    for (const id of ids) wallet.grant(id, 100, 'for the test');
    const before = ids.map(id => wallet.balance(id));
    arena.pots.open('x1', ids, 25);
    assert.deepEqual(arena.pots.pay('x1', [ids[0]]), { each: 50 }); assert.deepEqual(arena.pots.pay('x1', [ids[1]]), { each: 0 });
    assert.deepEqual(ids.map(id => wallet.balance(id)), [before[0] + 25, before[1] - 25]);
    arena.pots.open('x2', ids, 10); arena.pots.refund('x2'); arena.pots.refund('x2');
    assert.deepEqual(ids.map(id => wallet.balance(id)), [before[0] + 25, before[1] - 25]);
    assert.throws(() => arena.pots.open('x3', ids, 50 + 1));
    assert.equal(s.kernel.scores.boards().filter(b => Object.values(BOARD).includes(b.id)).length, 3);
  } finally { await stop(); }
});
