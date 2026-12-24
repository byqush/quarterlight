// Falling is fair: lifting, what stops it, broken lines, the end of a fight in the middle of everything, coins at stake and coins of the crowd. Owner: W15.1.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { TMP } from '../../../tools/lib-args.mjs';
import { server, sleep } from '../../../tools/testkit.mjs';
import { CHEER, EXTRA, LIFTED, MSG, SLUG, TELL, TIME } from '../shared/ids.js';
import { G } from '../shared/plan.js';
import { DAY_MOST } from '../server/pots.js';
import { until, yard } from './stage.js';

/** Two friends who stand beside each other in a fight, Bob on the ground. */
function fightOf(y, def = {}) {
  const { room, arena, ann, bob } = y, a = room.players.get(ann.me.id), b = room.players.get(bob.me.id), m = { x: 80, y: G, z: 112 };      // in the street: whoever stands in the Pit is in its own fight at once
  const bout = arena.fight.open(room, { kind: 'test', ...def }), fa = bout.join(a, { at: [m.x, m.y, m.z, 0] }), fb = bout.join(b, { at: [m.x + 1.4, m.y, m.z, 0] });
  fa.safeUntil = fb.safeUntil = 0;
  const fell = (f, opts) => { f.safeUntil = 0; return arena.fight.hurt(f, 500, { kind: 'meter', name: 'Meter', ...opts }); };
  return { a, b, fa, fb, bout, fell };
}

test('lifting takes 2.2 seconds of holding on, and letting go, walking off or being hit ends it', async () => {
  const y = await yard();
  try {
    const { arena, ann } = y, { a, b, fa, fb, bout, fell } = fightOf(y), hold = on => ann.request(MSG.lift, { id: b.id, on });
    assert.deepEqual(await ann.request(MSG.lift, { id: b.id, on: false }), {}, 'nothing to let go of');
    await assert.rejects(hold(true), /Nobody here needs help/);

    assert.equal(fell(fb).res, 'down');
    assert.ok(fb.until - fb.now > TIME.down - 200, 'a friend is there, so there is time');
    await hold(true);
    assert.equal(b._extra[EXTRA.lift].by, a.id);
    await sleep(600);
    await hold(false);
    assert.ok(!fb.lift, 'let go'); assert.equal(fb.state, 'down'); assert.equal(b._extra[EXTRA.lift], undefined);

    await hold(true);
    await sleep(200);
    arena.fight.hurt(fa, 5, { kind: 'meter' });
    await until(() => !fb.lift);
    assert.equal(fb.state, 'down', 'a blow makes one let go');

    await hold(true);
    a.teleport(a.x - 8, a.y, a.z);
    await until(() => !fb.lift);
    await assert.rejects(hold(true), /Go closer/);
    a.teleport(b.x - 1.4, b.y, b.z);
    await sleep(120);
    const from = Date.now();
    await hold(true);
    await until(() => fb.state === 'up', 4000);
    assert.ok(Date.now() - from >= TIME.lift - 60, 'not sooner'); assert.equal(fb.hp, LIFTED); assert.equal(b._extra[EXTRA.until], undefined);

    fell(fb);
    await hold(true);
    bout.leave(a, 'left');
    await until(() => !fb.lift);
    assert.ok(fb.until - fb.now <= Math.max(TIME.alone, 1500) + 60, 'nobody is left, so nobody waits');
    bout.close();
    assert.deepEqual(Object.values(EXTRA).filter(key => key in b._extra), [], 'nothing is left of the fight');
  } finally { await y.stop(); }
});

test('the card is told what it was, giving up works, and a fight that closes takes everybody out', async () => {
  const y = await yard();
  try {
    const { ann, bob } = y, { a, b, fa, fb, bout, fell } = fightOf(y);
    fell(fb, { word: 'Step aside.' });
    await bob.request(MSG.drop, {});
    assert.deepEqual(await bob.next(TELL.out), { by: null, name: 'Meter', kind: 'meter', word: 'Step aside.', bout: 'test' });
    assert.ok(!b.data.arena); assert.equal(b._extra[EXTRA.state], undefined);
    await ann.request(MSG.drop, {});
    assert.equal(fa.state, 'up', 'only who lies there can give up');

    fell(fa);
    assert.equal(a._extra[EXTRA.state], 'down');
    bout.close();
    await sleep(TIME.alone + 300);
    assert.ok(!a.data.arena); assert.equal(ann.got(TELL.out).length, 0, 'nobody goes out in a fight that is over');
    assert.equal(a._extra[EXTRA.hp], undefined);
  } finally { await y.stop(); }
});

test('a broken line neither kills nor leaves anything behind', async () => {
  const y = await yard();
  try {
    const { s, arena, bob } = y, { b, fb, bout, fell } = fightOf(y);
    bob.ws.terminate();
    await until(() => fb.away > 0);
    assert.equal(fell(fb).res, 'safe', 'nobody is hurt who cannot move');
    const again = await s.client({ cookie: bob.cookie });
    await until(() => fb.away === 0);
    assert.equal((await again.next(TELL.bout)).id, bout.id, 'the page hears again which fight this is');
    assert.equal(fell(fb).res, 'down');
    const left = fb.until - fb.now;
    again.ws.terminate();
    await until(() => fb.away > 0);
    await sleep(700);
    const third = await s.client({ cookie: bob.cookie });
    await until(() => fb.away === 0);
    assert.ok(fb.until - fb.now > left - 500, 'the time on the ground stood still');
    fb.spared = 0;
    third.ws.terminate();
    await until(() => fb.away > 0);
    assert.equal(fb.lost, false, 'not for ever: pulling the plug is no shield');
    arena.fight.up(fb); assert.equal(fell(fb).res, 'down');
    bout.leave(b, 'gone');
    assert.deepEqual(Object.values(EXTRA).filter(key => key in b._extra), []);
  } finally { await y.stop(); }
});

test('a fight that takes in whoever stands there waits for a broken line', async () => {
  const { room, arena, bob, stop } = await yard();
  try {
    const b = room.players.get(bob.me.id);
    b.teleport(80, G, 112);
    await bob.drop();
    await until(() => b._lostAt > 0);
    arena.fight.open(room, { kind: 'test', auto: true, area: { x: 80, y: G, z: 112, w: 10, h: 6, d: 10 } });
    await sleep(500);
    assert.ok(!arena.fight.of(b), 'nobody is taken into a fight who cannot see it');
    await bob.reconnect();
    await until(() => arena.fight.of(b));
  } finally { await stop(); }
});

test('no gliding and no coin line in a fight, and both again afterwards', async () => {
  const y = await yard({ only: ['core', 'motion', 'arena'] });
  try {
    const { a, bout } = fightOf(y), motion = y.k.use('motion');
    y.room.setRules({ glide: true });
    assert.equal(motion.may(a, 'hook'), false); assert.equal(motion.may(a, 'glide'), false);
    const second = y.arena.fight.open(y.room, { kind: 'test' });
    second.join(a);
    assert.equal(motion.may(a, 'hook'), false, 'from one fight into the next');
    second.close(); bout.close();
    assert.equal(motion.may(a, 'hook'), true); assert.equal(motion.may(a, 'glide'), true);
  } finally { await y.stop(); }
});

test('coins of the crowd: a price, a limit, and one answer for everybody who may not', async () => {
  const y = await yard({ only: ['core', 'accounts', 'arena'] });
  try {
    const { s, room, arena, ann, bob } = y, bout = arena.fight.open(room, { kind: 'test' }), { wallet } = s.kernel, cheer = () => ann.request(MSG.cheer, { id: bob.me.id });
    const nobody = await cheer().catch(err => err.message);
    const f = bout.join(room.players.get(bob.me.id));
    wallet.grant(ann.me.id, 100, 'for the test');
    const before = wallet.balance(ann.me.id);
    assert.deepEqual(await cheer(), { shield: CHEER.shield, left: CHEER.per - 1 });
    assert.equal(wallet.balance(ann.me.id), before - CHEER.price);
    await bob.request('accounts.block', { id: ann.me.id, on: true });
    await assert.rejects(cheer(), { message: nobody }, 'blocked sounds like nobody there');
    await bob.request('accounts.block', { id: ann.me.id, on: false });
    f.sh = 100;
    await assert.rejects(cheer(), /full/);
    f.sh = 0;
    await cheer(); await cheer();
    await assert.rejects(cheer(), /last coin/);
    assert.equal(wallet.balance(ann.me.id), before - CHEER.price * CHEER.per, 'a refusal costs nothing');
  } finally { await y.stop(); }
});

test('stakes: from all or from nobody, so much a day, and back after a crash', async () => {
  const data = path.join(TMP, 'w15-1', `pots-${process.pid}`);
  fs.mkdirSync(data, { recursive: true });
  let s = await server({ only: ['core', 'arena'], data }), ids, had;
  const parts = async () => { const c = await s.client({ name: 'Eve' }); await c.enter(SLUG); return s.kernel.rooms.ofUser(c.me.id).data.arenaParts.pots; };
  try {
    const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' }), { wallet } = s.kernel;
    ids = [ann.me.id, bob.me.id];
    const pots = await parts();
    wallet.grant(ids[0], 1000, 'for the test');
    const poor = wallet.balance(ids[1]);
    assert.throws(() => pots.open('a', ids, 50), /Bob does not have 50/);
    assert.equal(wallet.balance(ids[0]), 1000, 'Ann paid nothing'); assert.equal(wallet.balance(ids[1]), poor);
    wallet.grant(ids[1], 1000 - poor, 'for the test');
    for (let i = 0; i < DAY_MOST / 50; i++) { pots.open(`d${i}`, ids, 50); pots.pay(`d${i}`, [ids[i % 2]]); }
    assert.equal(pots.left(ids[0]), 0);
    assert.throws(() => pots.open('more', ids, 1), /at stake today, and that is the most/);
    assert.equal(pots.open('free', ids, 0), true, 'for nothing one may fight all day');
    s.kernel.db.run('UPDATE arena_pots SET at = 0');                         // tomorrow
    assert.equal(pots.open('b', ids, 40), true);
    assert.equal(pots.left(ids[0]), DAY_MOST - 40);
    had = ids.map(id => wallet.balance(id));
    await s.stop();
    s = await server({ only: ['core', 'arena'], data });
    assert.deepEqual(ids.map(id => s.kernel.wallet.balance(id)), had.map(n => n + 40), 'everybody has it back');
    const after = await parts();
    assert.equal(after.left(ids[0]), DAY_MOST, 'and it does not count');
    assert.deepEqual(after.pay('b', [ids[0]]), { each: 0 }, 'a pot that went back is empty');
  } finally { await s.stop(); fs.rmSync(data, { recursive: true, force: true }); }
});
