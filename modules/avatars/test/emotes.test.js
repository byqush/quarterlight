import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { server, sleep } from '../../../tools/testkit.mjs';
import { createAvatars } from '../../../client/kernel/avatars.js';
import { ASK, EMOTES, GAP, GROUPS } from '../shared/emotes.js';
import { FIVE_AT, registerMoves } from '../client/emotes/moves.js';

// ── the moves, with real figures and no graphics card ──────────────────────
const BPM = 120, FRAME = 1000 / 60;
function stage() {
  const s = { now: 1e6, scene: new THREE.Scene(), errors: [] };
  const beat = () => { const b = s.now * BPM / 60000; return { bpm: BPM, beat: Math.floor(b), phase: b % 1, bar: 0 }; };
  s.app = { engine: { THREE, scene: s.scene, camera: new THREE.PerspectiveCamera(), uniforms: {}, time: 0 }, log: { error: (...a) => s.errors.push(a), warn() {} }, net: { now: () => s.now }, audio: { music: { beat } } };
  s.app.avatars = createAvatars(s.app);
  registerMoves(s.app);
  s.stand = (recipe, z = 0, yaw = 0) => {
    const a = s.app.avatars.create(recipe), m = { mode: 'walk', speed: 0, vy: 0, flags: 1, yaw, pitch: 0 };
    a.object.position.z = z; a.object.rotation.y = yaw; s.scene.add(a.object);
    return { a, m, step: (dt = FRAME / 1000) => { a.motion(m); a.update(dt); }, at(name) { const o = a.anchor(name); a.object.updateMatrixWorld(true); return new THREE.Vector3().setFromMatrixPosition(o.matrixWorld); } };
  };
  s.run = (ms, people, each) => { for (const end = s.now + ms; s.now < end;) { s.now += FRAME; for (const p of people) p.step(); each?.(); } };
  return s;
}
const POINTS = ['head', 'chest', 'handR', 'handL'];

test('24 emotes in four rings, each a move of its own', () => {
  const { app } = stage(), icons = new Set();
  assert.equal(EMOTES.length, 24);
  assert.equal(new Set(EMOTES.map(e => e.id)).size, 24);
  for (const g of GROUPS) { const n = EMOTES.filter(e => e.group === g.id).length; assert.ok(n >= 4 && n <= 8, `${g.title}: ${n}`); }
  assert.ok(EMOTES.filter(e => e.group === 'dance').length >= 6);
  assert.deepEqual(EMOTES.filter(e => e.two).map(e => e.group), ['two', 'two', 'two', 'two']);
  for (const e of EMOTES) { assert.ok(app.avatars.create({}).play(e.id) !== false, e.id); icons.add(e.icon); }
});

test('every move is finite and has no jump between two frames, also when it starts and ends', () => {
  const s = stage();
  for (const e of EMOTES) for (const role of e.two ? [0, 1] : [0]) {
    const p = s.stand({ height: role ? 1.1 : 0.9 }), start = s.now;
    s.run(200, [p]);
    p.a.play(e.id, { startedAt: s.now, role, face: 0, mate: role ? 0.9 : 1.1 });
    let last = null, moved = 0;
    s.run(e.loop ? 9000 : e.ms + 500, [p], () => {
      const now = POINTS.map(p.at);
      for (const [i, q] of now.entries()) {
        assert.ok([q.x, q.y, q.z].every(Number.isFinite), `${e.id} ${POINTS[i]} at ${s.now - start}`);
        if (!last) continue;
        const d = q.distanceTo(last[i]);
        assert.ok(d < 0.36, `${e.id}: ${POINTS[i]} jumps ${d.toFixed(2)} m at ${(s.now - start).toFixed(0)} ms`);
        moved = Math.max(moved, d);
      }
      last = now;
    });
    assert.ok(moved > 0.005, `${e.id} moves`);
    p.a.dispose();
  }
  assert.deepEqual(s.errors, []);
});

const facing = (s, ha, hb, more = [{}, {}]) => [s.stand({ height: ha, ...more[0] }), s.stand({ height: hb, ...more[1] }, -GAP, Math.PI)];
function together(s, id, [a, b], ha, hb) {
  s.run(200, [a, b]);
  a.a.play(id, { startedAt: s.now, role: 0, face: 0, mate: hb }); b.a.play(id, { startedAt: s.now, role: 1, face: Math.PI, mate: ha });
}

test('high five and handshake: hands meet within 6 cm between different heights and builds', () => {
  const s = stage();
  for (const [ha, hb] of [[0.9, 1.1], [1.1, 0.9], [1, 1], [0.86, 1.12]]) for (const builds of [['slim', 'strong'], ['round', 'slim']]) {
    const cases = [['avatars:highfive', FIVE_AT * 1000 + 20, 40], ['avatars:handshake', 800, 1300]];
    for (const [id, from, length] of cases) {
      const pair = facing(s, ha, hb, builds.map(build => ({ build })));
      together(s, id, pair, ha, hb);
      s.run(from, pair);
      s.run(length, pair, () => {
        const d = pair[0].at('handR').distanceTo(pair[1].at('handR'));
        assert.ok(d < 0.06, `${id} ${ha}/${hb} ${builds}: ${(d * 100).toFixed(1)} cm`);
      });
      for (const p of pair) p.a.dispose();
    }
  }
});

test('hug: arms reach around the other one; swing: hands stay joined while they circle', () => {
  const s = stage(), pair = facing(s, 0.95, 1.05);
  together(s, 'avatars:hug', pair, 0.95, 1.05);
  s.run(1800, pair);
  const [a, b] = pair;
  assert.ok(a.at('chest').distanceTo(b.at('chest')) < 0.45);
  assert.ok(a.at('handR').z < b.at('chest').z && b.at('handR').z > a.at('chest').z, 'behind the back of the other');
  for (const p of pair) p.a.dispose();
  const two = facing(s, 0.9, 1.1);
  s.now = Math.ceil(s.now / 8000) * 8000 - 200;                 // the beat in which the pattern begins
  together(s, 'avatars:swing', two, 0.9, 1.1);
  s.run(700, two);
  s.run(3000, two, () => { for (const [x, y] of [['handR', 'handL'], ['handL', 'handR']]) assert.ok(two[0].at(x).distanceTo(two[1].at(y)) < 0.08); });
});

test('a dance: whoever comes later or slept for a while is in the same step', () => {
  const s = stage(), early = s.stand({}), late = s.stand({}), t0 = s.now;
  early.a.play('avatars:pushups', { startedAt: t0 });
  s.run(3300, [early]);
  late.step();
  late.a.play('avatars:pushups', { startedAt: t0 });
  s.run(1000, [early, late]);
  const apart = () => Math.max(...POINTS.map(n => early.at(n).distanceTo(late.at(n))));
  assert.ok(apart() < 0.02, `${apart()} after joining late`);
  s.run(5230, [early]);                                            // the other one's page was hidden
  s.run(400, [early, late]);
  assert.ok(apart() < 0.02, `${apart()} after a pause`);
});

test('others are shown a little in the past: a move of the whole body survives the last step of its owner', () => {
  const s = stage(), p = s.stand({});
  p.m.speed = 4;
  s.run(300, [p]);
  p.a.play('avatars:pushups', { startedAt: s.now });
  s.run(200, [p]);
  p.m.speed = 0;
  s.run(900, [p]);
  assert.ok(p.at('head').y < 0.9, 'on the floor');
  p.m.speed = 4;
  s.run(700, [p]);
  assert.ok(p.at('head').y > 1.5, 'and up again when he walks');
});

// ── the server ─────────────────────────────────────────────────────────────
const X = 150, Y = 110, Z = 150, SIDE = Math.PI;
let s, k, room, ann, bob, cat, A, B, C;
const floor = (hx = 12, hz = 12) => room.colliders.set('test:floor', [{ c: [X, Y - 0.5, Z], h: [hx, 0.5, hz] }]);
const wall = () => room.colliders.set('test:wall', [{ c: [X, Y + 2, Z], h: [0.1, 2, 12] }]);
const place = (p, dx, dz = 0) => { p.mode = 'walk'; p.flags = 1; p.teleport(X + dx, Y, Z + dz, 0); };
const until = async (fn, ms = 2000) => { for (const end = Date.now() + ms; Date.now() < end;) { if (fn()) return; await sleep(10); } assert.ok(fn(), 'did not happen in time'); };
const ask = (id = 'avatars:highfive', from = ann, to = bob) => from.request('avatars.ask', { to: to.me.id, id });
const quiet = ms => sleep(ms);

before(async () => {
  s = await server({ only: ['core', 'avatars', 'accounts'] });
  k = s.kernel;
  [ann, bob, cat] = [await s.client({ name: 'Ann' }), await s.client({ name: 'Bob' }), await s.client({ name: 'Cat' })];
  for (const c of [ann, bob, cat]) await c.enter('overglass');
  [A, B, C] = [ann, bob, cat].map(c => k.rooms.playerOf(c.me.id));
  room = A.room;
});
after(() => s.stop());
beforeEach(async () => {
  if (!room) return;
  room.colliders.remove('test:wall'); floor();
  for (const c of [ann, bob]) { await c.request('avatars.still').catch(() => {}); await c.request('avatars.unask').catch(() => {}); }
  place(A, -1); place(B, 1); place(C, 8, 8);
  await quiet(30);
  for (const c of [ann, bob, cat]) c.clear();
});

test('all 24 are registered; one for two cannot be started alone', async () => {
  assert.equal(EMOTES.filter(e => k.reg.emotes.get(e.id)).length, 24);
  for (const e of EMOTES.filter(e => !e.two).slice(0, 5)) {
    const { at } = await ann.request('avatars.emote', { id: e.id });
    const seen = await bob.next('avatars.emote', m => m.id === e.id);
    assert.deepEqual(seen, { user: ann.me.id, id: e.id, at });
  }
  for (const e of EMOTES.filter(e => e.two)) await assert.rejects(cat.request('avatars.emote', { id: e.id }), /takes two/);
  await assert.rejects(cat.request('avatars.emote', { id: 'avatars:nothing' }), /knows that move/);
});

test('a looped one is told to somebody who joins late, and forgotten when it ends', async () => {
  const { at } = await ann.request('avatars.emote', { id: 'avatars:conveyor' });
  const dan = await s.client({ name: 'Dan' });
  const seen = (await dan.enter('overglass')).players.find(p => p.id === ann.me.id);
  assert.deepEqual(seen.extra['avatars.emote'], { id: 'avatars:conveyor', at });
  await ann.request('avatars.still');
  await bob.next('avatars.still', m => m.user === ann.me.id);
  assert.equal(A._extra['avatars.emote'], undefined);
  await dan.close();
});

test('a duo: asked, answered with yes, face to face one metre apart', async () => {
  const told = [], off = k.bus.on('avatars:duo', e => told.push(e));
  const { ask: q, name } = await ask('avatars:handshake');
  assert.equal(name, 'Bob');
  const asked = await bob.next('avatars.asked');
  assert.deepEqual([asked.ask, asked.from, asked.name, asked.id], [q, ann.me.id, 'Ann', 'avatars:handshake']);
  assert.ok(Math.abs(asked.until - k.now() - ASK.ms) < 500);
  assert.equal(cat.got('avatars.duo').length, 0);
  await bob.request('avatars.answer', { ask: q, yes: true });
  const duo = await cat.next('avatars.duo');
  assert.deepEqual([duo.a, duo.b, duo.id], [ann.me.id, bob.me.id, 'avatars:handshake']);
  assert.ok(duo.at > k.now() - 200);
  assert.ok(Math.abs(Math.hypot(A.x - B.x, A.z - B.z) - GAP) < 0.001 && Math.abs(A.y - B.y) < 0.03);
  const look = p => [-Math.sin(p.yaw), -Math.cos(p.yaw)], [ax, az] = look(A);
  assert.ok(ax * (B.x - A.x) + az * (B.z - A.z) > 0.999, 'a looks at b');
  assert.ok(Math.abs(Math.cos(A.yaw - B.yaw - SIDE) - 1) < 1e-6, 'and b at a');
  assert.equal((await ann.next('avatars.told')).yes, true);
  assert.deepEqual(told, [{ a: ann.me.id, b: bob.me.id, id: 'avatars:handshake' }]);
  await assert.rejects(ask('avatars:hug', cat, bob), /too far/);
  place(C, 2, 1);
  await assert.rejects(ask('avatars:hug', cat, bob), /busy/);
  off();
});

test('only a yes of the right person counts', async () => {
  const { ask: q } = await ask();
  await assert.rejects(ann.request('avatars.answer', { ask: q, yes: true }), /no longer open/);
  await assert.rejects(cat.request('avatars.answer', { ask: q, yes: true }), /no longer open/);
  await assert.rejects(bob.request('avatars.answer', { ask: 'q0', yes: true }), /no longer open/);
  await assert.rejects(ask('avatars:hug'), /still waiting/);
  place(C, 0, 2);
  await assert.rejects(ask('avatars:hug', cat, bob), /another question/);
  await assert.rejects(ask('avatars:hug', bob, ann), /Answer the question/);
  await quiet(60);
  assert.equal(cat.got('avatars.duo').length, 0);
  assert.ok((await ask('avatars:highfive', bob, ann)).yes, 'both asked for the same: each has said yes');
  await cat.next('avatars.duo');
});

test('no is no, and asking again has to wait longer each time', async () => {
  const { ask: q } = await ask('avatars:hug', bob, ann);
  await ann.request('avatars.answer', { ask: q, yes: false });
  const told = await bob.next('avatars.told');
  assert.deepEqual([told.yes, told.reason], [false, 'no']);
  await assert.rejects(ask('avatars:hug', bob, ann), /not free for that/);
  await assert.rejects(ann.request('avatars.answer', { ask: q, yes: true }), /no longer open/);
  assert.equal(cat.got('avatars.duo').length, 0);
});

test('blocked people cannot ask, and are not told why', async () => {
  const { ask: q } = await ask('avatars:swing');
  await cat.request('accounts.block', { id: ann.me.id, on: true });
  assert.equal(ann.got('avatars.told').length, 0, 'a block between other people changes nothing');
  await bob.request('accounts.block', { id: ann.me.id, on: true });
  assert.equal((await ann.next('avatars.told', m => m.ask === q)).reason, 'off');
  await assert.rejects(bob.request('avatars.answer', { ask: q, yes: true }), /no longer open/);
  bob.clear();
  await assert.rejects(ask('avatars:swing'), /^Error: Bob is not free for that right now\.$/);
  await assert.rejects(ask('avatars:swing', bob, ann), /^Error: Ann is not free for that right now\.$/);
  await quiet(50);
  assert.equal(bob.got('avatars.asked').length, 0);
  assert.equal(cat.got('avatars.duo').length, 0);
  await bob.request('accounts.block', { id: ann.me.id, on: false });
  await cat.request('accounts.block', { id: ann.me.id, on: false });
});

test('whoever asks too often has to slow down', async () => {
  const hal = await s.client({ name: 'Hal' });
  await hal.enter('overglass');
  let slow = 0;
  for (let i = 0; i < 9; i++) await ask('avatars:hug', hal, hal).catch(e => { if (/slower/.test(e.message)) slow++; });
  assert.equal(slow, 3);
  await hal.close();
});

test('seated, swimming, far away, away, behind a wall, oneself: no', async () => {
  const gus = await s.client({ name: 'Gus' });
  await gus.enter('overglass');
  const G = k.rooms.playerOf(gus.me.id), ask = (id = 'avatars:highfive', from = gus, to = bob) => from.request('avatars.ask', { to: to.me.id, id });
  place(A, 9, 9); place(G, -1);
  B.mode = 'seat'; await assert.rejects(ask(), /sitting/); B.mode = 'walk';
  G.mode = 'swim'; await assert.rejects(ask(), /on the ground/); G.mode = 'walk';
  B.flags |= 64; await assert.rejects(ask(), /away for a moment/); B.flags = 1;
  place(B, 5); await assert.rejects(ask(), /too far/); place(B, 1);
  wall(); await assert.rejects(ask(), /between you/); room.colliders.remove('test:wall');
  await assert.rejects(ask('avatars:highfive', gus, gus), /You are one/);
  assert.equal(bob.got('avatars.asked').length, 0);
  await gus.close();
});

test('a wall that appears before the yes, and a ledge without room', async () => {
  const { ask: q } = await ask('avatars:highfive', cat, bob).catch(() => ({}));
  assert.equal(q, undefined, 'Cat is far away');
  place(C, 1, 2);
  const { ask: r } = await ask('avatars:highfive', cat, bob);
  room.colliders.set('test:wall', [{ c: [X + 1, Y + 2, Z + 1], h: [12, 2, 0.1] }]);
  await assert.rejects(bob.request('avatars.answer', { ask: r, yes: true }), /between you/);
  assert.equal((await cat.next('avatars.told')).reason, 'off');
  room.colliders.remove('test:wall');
  floor(12, 0.2);                                                  // a beam: enough for a handshake along it, not for a dance around each other
  await quiet(20);
  await assert.rejects(ask('avatars:swing', cat, ann), /flat ground/);
});

test('asking and taking it back again and again rings nobody', async () => {
  const ivy = await s.client({ name: 'Ivy' }), jon = await s.client({ name: 'Jon' });
  await ivy.enter('overglass'); await jon.enter('overglass');
  place(k.rooms.playerOf(ivy.me.id), -1, -5); place(k.rooms.playerOf(jon.me.id), 1, -5);
  for (let i = 0; i < 2; i++) { await ask('avatars:hug', ivy, jon); await ivy.request('avatars.unask'); }
  await assert.rejects(ask('avatars:highfive', ivy, jon), /not free for that/);
  await quiet(40);
  assert.equal(jon.got('avatars.asked').length, 2);
  await ivy.close(); await jon.close();
});

test('leaving takes the question along, no answer lets it go', async t => {
  const eve = await s.client({ name: 'Eve' }), fay = await s.client({ name: 'Fay' });
  await eve.enter('overglass'); await fay.enter('overglass');
  const E = k.rooms.playerOf(eve.me.id), F = k.rooms.playerOf(fay.me.id);
  place(E, -1, 4); place(F, 1, 4);
  const { ask: q } = await ask('avatars:hug', eve, fay);
  await eve.request('avatars.unask');
  assert.equal((await fay.next('avatars.told', m => m.ask === q)).reason, 'back');
  const { ask: r } = await ask('avatars:hug', eve, fay);
  t.diagnostic(`waiting ${ASK.ms} ms for a question nobody answers`);
  assert.equal((await eve.next('avatars.told', m => m.ask === r, ASK.ms + 2000)).reason, 'late');
  await assert.rejects(fay.request('avatars.answer', { ask: r, yes: true }), /no longer open/);
  const { ask: u } = await ask('avatars:hug', fay, eve);
  await fay.close();
  assert.equal((await eve.next('avatars.told', m => m.ask === u)).reason, 'left');
  assert.equal(cat.got('avatars.duo').length, 0);
  await eve.close();
});

test('the swing dance is told to late guests and ends for both when one walks off', async () => {
  place(C, -1, 3); place(B, 1, 3);
  const { ask: q } = await ask('avatars:swing', cat, bob);
  await bob.request('avatars.answer', { ask: q, yes: true });
  const x = [C, B].map(p => p._extra['avatars.emote']);
  assert.deepEqual(x.map(e => [e.id, e.role, e.with]), [['avatars:swing', 0, bob.me.id], ['avatars:swing', 1, cat.me.id]]);
  assert.equal(x[0].at, x[1].at);
  await quiet(800);
  assert.equal(ann.got('avatars.still').length, 0);
  C.x += 1;                                                        // a browser that walks and forgets to say so
  await ann.next('avatars.still', m => m.user === bob.me.id);
  await ann.next('avatars.still', m => m.user === cat.me.id);
  assert.ok([C, B].every(p => !p._extra['avatars.emote']));
});
