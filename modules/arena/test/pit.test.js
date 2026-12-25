// The Pit from the first lever to the coins: a scripted person who walks, dodges what the floor shows and strikes back; the rules of coming and going; five machines and what they do. Owner: W15.3.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calm, sleep, timed } from '../../../tools/testkit.mjs';
import { ARMS } from '../shared/arms.js';
import { FOES, FOE_IDS, WAVES } from '../shared/foes.js';
import { BOARD, EXTRA, MARK, MSG, PROP, STATE, TELL } from '../shared/ids.js';
import { PIT, PIT_FLOOR } from '../shared/plan.js';
import { ahead, inside } from '../shared/shapes.js';
import { compose, crowd } from '../server/pit.js';
import { createNight } from '../server/pit/night.js';
import { inHole } from '../server/world/pit.js';
import { until, yard } from './stage.js';

const STEP = 50, PACE = 5.6;               // ms between two reports of a person; metres per second, less than anybody can run

/**
 * Somebody with two eyes and a cabinet lever: leaves a sign before it is full, steps aside when a token comes, otherwise goes to the nearest machine and strikes. Not clever.
 * Knows only what a browser is told: signs and shots as messages, machines where they are.
 */
function person(client, room, arena) {
  const me = room.players.get(client.me.id), signs = new Map(), shots = new Map(), offs = [];
  let yaw = 0, swing = 0, alive = true, seen = 0;
  const pull = () => {
    for (const s of client.got(TELL.sign)) signs.set(s.id, s);
    for (const s of client.got(TELL.unsign)) signs.delete(s.id);
    for (const s of client.got(TELL.shot)) shots.set(s.id, s);
  };
  const danger = (x, z, now) => {
    let n = 0;
    for (const s of signs.values()) { if (now > s.until + 200) signs.delete(s.id); else if (inside(s, x, PIT_FLOOR, z, 0.75)) n += 5; }
    for (const s of shots.values()) {
      const t = (now - s.at) / 1000, l = Math.hypot(s.dx, s.dz);
      if (t > 1.6) { shots.delete(s.id); continue; }
      const px = x - s.x - s.dx * t, pz = z - s.z - s.dz * t, along = (px * s.dx + pz * s.dz) / l;
      if (along > -0.5 && along < 9 && Math.abs(px * s.dz - pz * s.dx) / l < 0.9) n += 1;
    }
    return n;
  };
  const free = (x, z) => inHole(Math.floor(x), Math.floor(z)) && inHole(Math.floor(x + 0.6), Math.floor(z + 0.6)) && inHole(Math.floor(x - 0.6), Math.floor(z - 0.6));
  async function turn() {
    const f = arena.fight.of(me), now = room.now;
    pull();
    if (f?.state !== 'up' || !f.bout.foes.size) return;
    let foe = null, near = Infinity;
    for (const t of f.bout.foes) { const d = Math.hypot(t.x - me.x, t.z - me.z) + (t.y > PIT_FLOOR + 1.5 ? 30 : 0); if (d < near) { near = d; foe = t; } }
    const far = PACE * STEP / 1000, here = danger(me.x, me.z, now);
    let best = null, least = Infinity;
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, x = me.x + Math.sin(a) * far, z = me.z + Math.cos(a) * far;
      if (!free(x, z)) continue;
      let far2 = 0;
      for (const step of [6, 14]) far2 += danger(me.x + Math.sin(a) * far * step, me.z + Math.cos(a) * far * step, now);
      const goal = Math.abs(Math.hypot(foe.x - x, foe.z - z) - foe.r - 1.3), cost = danger(x, z, now) * 3 + far2 * (here ? 4 : 0.5) + goal * (here ? 0.05 : 1) + (free(x + Math.sin(a) * 2, z + Math.cos(a) * 2) ? 0 : 1);
      if (cost < least) { least = cost; best = [x, z]; }
    }
    yaw = Math.atan2(me.x - foe.x, me.z - foe.z);
    const reach = Math.hypot(foe.x - me.x, foe.z - me.z) - foe.r;
    if (best && (here || Math.abs(reach - 1.3) > 0.5)) client.move(best[0], me.y, best[1], { yaw }); else client.move(me.x, me.y, me.z, { yaw });
    if (now < swing || reach > ARMS.lever.light.reach || foe.y > PIT_FLOOR + 1.5) return;
    swing = now + ARMS.lever.light.wait + 60; seen++;
    const [dx, dz] = ahead(yaw);
    client.request(MSG.act, { arm: 'lever', how: 'light', dir: [dx, 0, dz], seen: 0, hits: [foe.id] }).catch(() => {});
  }
  const loop = (async () => { while (alive) { await turn(); await sleep(STEP); } })();
  offs.push(() => { alive = false; });
  return { me, get swings() { return seen; }, stop: async () => { for (const off of offs) off(); await loop; } };
}

const toLever = async (room, client) => {
  const p = room.players.get(client.me.id), m = room.world.marks[MARK.lever][0];
  p.teleport(m.x, m.y, m.z + 1.6, 0);
  await until(() => Math.hypot(client.you.x - m.x, client.you.z - m.z) < 2);
  return room.props.all(PROP.lever)[0].id;
};
/** Breaks everything that is down there, as if this person had done it. */
const sweep = (arena, run, player) => { run.queue.length = 0; for (const t of [...run.bout.foes]) arena.fight.hurt(t, 99999, { by: arena.fight.of(player) }); };

test('waves: every kind has its place, more people bring more machines, never more than the plan can hold', () => {
  assert.equal(crowd(1), 1); assert.ok(crowd(8) > 4);
  const plan = { meter: 3, till: 1 };
  assert.deepEqual([...compose(plan, 1)].sort(), ['meter', 'meter', 'meter', 'till']);
  let last = 0;
  for (let n = 1; n <= 8; n++) { const many = compose(plan, n).length; assert.ok(many > last || n === 1, `${n} people`); last = many; }
  for (const id of FOE_IDS) assert.ok(FOES[id].worth > 0 && FOES[id].blurb);
  assert.deepEqual(Object.keys(WAVES.boss).map(Number), [5, 10]);
});

test('a person pulls the lever, stands through three waves, and it is written down', { timeout: 180000 }, async () => {
  const { s, room, arena, ann, stop } = await yard();
  let bot = null;
  try {
    const cleared = [], hurts = [], run = () => room.data.arenaPit, id = await toLever(room, ann);
    s.kernel.bus.on('combat:wave', e => cleared.push([e.wave, [...e.players]]));
    await ann.request('prop.use', { id, payload: {} });
    const f = arena.fight.of(room.players.get(ann.me.id));
    assert.equal(f.bout.kind, 'pit'); assert.ok(f.y < PIT_FLOOR + 1);
    assert.equal(room.state.get(STATE.pit).phase, 'rest');
    const { hurt } = f.bout.on;
    f.bout.on.hurt = (t, blow, r) => { if (t === f && r.dealt) hurts.push(blow.kind); hurt?.(t, blow, r); };
    bot = person(ann, room, arena);
    while (cleared.length < 3) {
      assert.equal(arena.fight.of(bot.me), f, `out of light in wave ${run().wave}, struck by ${hurts}`);
      if (run().phase === 'rest' && !run().visits.get(ann.me.id).ready) await ann.request(MSG.pit, { do: 'skip' });
      await sleep(100);
    }
    assert.deepEqual(cleared, [1, 2, 3].map(n => [n, [ann.me.id]]));
    const row = s.kernel.db.raw.prepare('SELECT score FROM scores WHERE board = ? AND user_id = ?').get(BOARD.wave, ann.me.id);
    assert.ok(row.score >= 3);
    assert.equal(run().phase, 'plate');
    assert.ok(bot.swings > 5);
    await bot.stop(); bot = null;
    await ann.next(TELL.pit, d => d.what === 'take' && d.n > 5);
  } finally { await bot?.stop(); await stop(); }
});

test('walking out pays all, being carried out pays half, each once', { timeout: 60000 }, async () => {
  const { s, room, arena, ann, bob, stop } = await yard({ only: ['core', 'arena', 'economy'] });
  try {
    const run = () => room.data.arenaPit, a = room.players.get(ann.me.id), b = room.players.get(bob.me.id), { wallet } = s.kernel, paid = [];
    s.kernel.bus.on('wallet:change', e => paid.push(e));
    await assert.rejects(ann.request(MSG.pit, { do: 'out' }), /not down there/);
    await ann.request(MSG.pit, { do: 'down' });
    await assert.rejects(ann.request(MSG.pit, { do: 'down' }), /already/);
    await assert.rejects(bob.request(MSG.pit, { do: 'down', from: 4 }), /wave 1 or at wave 6/);
    run().until = room.now;
    await until(() => run().phase === 'wave' && run().bout.foes.size);
    await bob.request(MSG.pit, { do: 'down' });                                // in the middle of a wave
    assert.equal(run().bout.members.size, 2);
    await assert.rejects(ann.request(MSG.pit, { do: 'out' }), /plate is dark/);
    sweep(arena, run(), a);
    await until(() => run().phase === 'rest');
    assert.equal(s.kernel.scores.top(BOARD.wave, 5).length, 1, 'whoever came at the end and broke nothing has not stood through it');
    run().wave = 2; run().until = room.now;
    await until(() => run().phase === 'wave' && run().bout.foes.size);
    sweep(arena, run(), a);
    await until(() => run().phase === 'plate');
    const visits = run().visits, takeA = Math.floor(visits.get(a.id).take), takeB = Math.floor(visits.get(b.id).take), before = [wallet.balance(a.id), wallet.balance(b.id)];
    assert.ok(takeA >= takeB && takeB >= 2, `${takeA} ${takeB}`);

    await assert.rejects(ann.request(MSG.pit, { do: 'out' }), /Step onto/);
    const plate = room.world.marks[MARK.plate][0];
    a.teleport(plate.x, plate.y, plate.z, 0);
    await until(() => !arena.fight.of(a), 5000);
    const won = await ann.next(TELL.pit, d => d.what === 'result');
    assert.deepEqual([won.how, won.take, won.sure, won.paid, won.others], ['walked', takeA, 2 * WAVES.pay, takeA + 2 * WAVES.pay, 1], 'she has stood through two waves');
    assert.equal(wallet.balance(a.id), before[0] + won.paid);
    assert.ok(a.y > PIT_FLOOR + 8, 'up on the gallery');

    const f = arena.fight.of(b); f.safeUntil = 0;
    arena.fight.hurt(f, 500, { kind: 'meter', name: 'Meter' });
    await until(() => !arena.fight.of(b), 5000);
    const lost = await bob.next(TELL.pit, d => d.what === 'result');
    assert.deepEqual([lost.how, lost.paid], ['out', Math.floor(takeB / 2) + WAVES.pay], 'half of the take, and the whole of what the one wave pays');
    assert.equal(wallet.balance(b.id), before[1] + lost.paid);
    assert.equal(paid.filter(e => /Pit/.test(e.reason)).length, 2, 'once each');
    await until(() => run().phase === 'open' && !run().bout.foes.size);       // the last one has gone: a fresh Pit
    assert.equal(run().bout.closed, false);

    // Out of the world in the middle of it: no card waits there, so one sentence says it all, and not a second one beside it.
    await ann.request(MSG.pit, { do: 'down' });
    run().until = room.now;
    await until(() => run().phase === 'wave' && run().bout.foes.size);
    sweep(arena, run(), a);
    await until(() => run().phase === 'rest');
    ann.clear();
    await ann.enter('overglass');
    const [, coins] = (await ann.next('notice', d => /You left the Pit/.test(d.text))).text.match(/(\d+) coins are yours/), told = ann.got('economy.paid').filter(d => /Pit/.test(d.reason));
    assert.deepEqual(told.map(d => [d.coins, d.quiet]), [[Number(coins), true]]);
  } finally { await stop(); }
});

test('the lift asks: who stands near goes down with one key and gets no second message, who fights or is far away is left alone', { timeout: 60000 }, async () => {
  const { s, room, arena, ann, bob, stop } = await yard();
  try {
    const cat = await s.client({ name: 'Cat' }), id = await toLever(room, ann), top = room.world.marks[MARK.lever][0], run = () => room.data.arenaPit;
    await cat.enter('breakers');
    const b = room.players.get(bob.me.id), c = room.players.get(cat.me.id), asks = who => who.got(TELL.ask).filter(d => !d.off).length;
    b.teleport(top.x + 6, top.y, top.z + 4);
    bob.clear(); cat.clear();
    await ann.request('prop.use', { id, payload: {} });
    const card = await bob.next(TELL.ask);
    assert.deepEqual([card.by, card.seconds], ['Ann', 20]);
    await sleep(100);
    assert.equal(bob.got('notice').some(d => /goes down/.test(d.text)), false, 'the card says it');
    assert.equal(asks(cat), 0); assert.ok(cat.got('notice').some(d => /Ann goes down/.test(d.text)), 'she is far away and hears it as before');
    await assert.rejects(cat.request(MSG.pit, { do: 'along' }), /run out/);
    await bob.request(MSG.pit, { do: 'along' });
    assert.equal(arena.fight.of(b).bout, run().bout);
    assert.equal(asks(ann) + asks(cat), 0, 'a yes is no new question');
    // Not now: a minute of peace. Meanwhile somebody else may ask.
    run().up(b, 'left'); b.teleport(top.x + 6, top.y, top.z + 4);
    run().up(room.players.get(ann.me.id), 'left');
    await until(() => run().phase === 'open');
    await toLever(room, ann); bob.clear();
    await ann.request('prop.use', { id, payload: {} });
    await bob.next(TELL.ask);
    await bob.request(MSG.pit, { do: 'no' });
    run().up(room.players.get(ann.me.id), 'left');
    await until(() => run().phase === 'open');
    await toLever(room, ann); bob.clear();
    await ann.request('prop.use', { id, payload: {} });
    await sleep(150);
    assert.equal(asks(bob), 0);
    assert.ok(c);
    // Whoever takes the lever while the card is there has answered it as well.
    c.teleport(top.x + 2, top.y, top.z + 3); cat.clear();
    run().up(room.players.get(ann.me.id), 'left');
    await until(() => run().phase === 'open');
    await toLever(room, ann);
    await ann.request('prop.use', { id, payload: {} });
    await cat.next(TELL.ask);
    assert.equal(run().asks.invited('pit', cat.me.id), true);
    await cat.request(MSG.pit, { do: 'down' });
    assert.equal(run().asks.invited('pit', cat.me.id), false);
  } finally { await stop(); }
});

test('whoever stays on after a lit plate risks half of what they could have left with', { timeout: 60000 }, async () => {
  const { s, room, arena, ann, bob, stop } = await yard({ only: ['core', 'arena', 'economy'] });
  try {
    const run = room.data.arenaPit, { wallet } = s.kernel, put = (c, take) => { run.visits.get(c.me.id).take = take; }, result = c => c.next(TELL.pit, d => d.what === 'result');
    const clear = wave => { run.wave = wave; run.phase = 'wave'; run.queue.length = 0; for (const v of run.visits.values()) v.inWave = 1; run.clear(); };
    const falls = c => run.up(room.players.get(c.me.id), 'out');
    await ann.request(MSG.pit, { do: 'down' }); await bob.request(MSG.pit, { do: 'down' });
    put(ann, 9); clear(2);
    assert.equal(run.phase, 'rest'); assert.equal(run.visits.get(ann.me.id).plate, null, 'the plate has not been lit yet');
    put(ann, 15); put(bob, 15); clear(3);
    assert.equal(run.phase, 'plate');
    put(ann, 30);                                                              // two waves farther, and out
    const before = wallet.balance(ann.me.id);
    falls(ann);
    const lost = await result(ann);
    assert.deepEqual([lost.take, lost.plate, lost.sure, lost.paid], [30, 15, 2 * WAVES.pay, 7 + 2 * WAVES.pay]);
    assert.equal(wallet.balance(ann.me.id) - before, 7 + 2 * WAVES.pay, 'a defeat halves the take, never what the waves have paid');
    ann.clear();
    await ann.request(MSG.pit, { do: 'down' });                                // back in the last moment of a wave, with nothing earned when the plate is lit
    clear(3);
    assert.equal(run.visits.get(ann.me.id).plate, null);
    put(ann, 16);
    falls(ann);
    assert.equal((await result(ann)).paid, 8 + WAVES.pay, 'half of what came after it, not nothing');
    put(bob, 64); clear(6); put(bob, 90);
    const { coins } = arena.k.store.get('global', `fight:${bob.me.id}`);
    assert.equal(coins, 64 + 4 * WAVES.pay, 'and a crash takes neither away');
    falls(bob);
    assert.deepEqual([(await result(bob)).paid], [32 + 4 * WAVES.pay]);
  } finally { await stop(); }
});

test('who comes up from the Pit stands beside the others, not inside them', { timeout: 60000 }, async () => {
  const { s, room, arena, ann, bob, stop } = await yard();
  try {
    const cat = await s.client({ name: 'Cat' }), dan = await s.client({ name: 'Dan' }), run = room.data.arenaPit, all = [ann, bob, cat, dan];
    for (const c of [cat, dan]) await c.enter('breakers');
    for (const c of all) await c.request(MSG.pit, { do: 'down' });
    for (const c of all) run.up(room.players.get(c.me.id), 'left');
    const at = all.map(c => room.players.get(c.me.id)), m = room.world.marks[MARK.pitOut][0];
    for (const [i, p] of at.entries()) {
      assert.ok(Math.hypot(p.x - m.x, p.z - m.z) < 4 && Math.abs(p.y - m.y) < 0.1, 'at the lift');
      assert.ok(room.space.fits(p.x, p.y + 0.01, p.z), 'on free ground');
      for (const o of at.slice(i + 1)) assert.ok(Math.hypot(p.x - o.x, p.z - o.z) >= 1.19, `${Math.hypot(p.x - o.x, p.z - o.z).toFixed(2)} m between two people`);
    }
    assert.ok(arena.fight.of(at[0]) === null);
  } finally { await stop(); }
});

test('the board over the stairs knows the best of tonight, and forgets it by the next evening', { timeout: 60000 }, async () => {
  let now = new Date(2026, 5, 1, 22).getTime();
  const kept = new Map(), night = createNight({ now: () => now, store: { get: (o, key, or) => kept.get(key) ?? or, set: (o, key, v) => kept.set(key, v) } });
  assert.equal(night.best(), null);
  night.stood(['Ann', 'Bob'], 3); night.stood(['Cid'], 3); night.stood([], 9);
  assert.deepEqual(night.best(), { names: ['Ann', 'Bob'], wave: 3 }, 'whoever was first keeps it');
  now += 4 * 3600000;
  assert.equal(night.best().wave, 3, 'two in the morning is still tonight');
  night.stood(['Cid'], 4);
  assert.deepEqual(night.best().names, ['Cid']);
  now += 16 * 3600000;
  assert.equal(night.best(), null);
  const { room, ann, stop } = await yard();
  try {
    const run = room.data.arenaPit;
    await ann.request(MSG.pit, { do: 'down' });
    run.wave = 2; run.phase = 'wave'; run.queue.length = 0; run.visits.get(ann.me.id).inWave = 1;
    run.clear();
    run.show();
    const { best } = room.state.get(STATE.pit);
    assert.deepEqual([best.names.join(), best.wave], ['Ann', 2]);
    run.up(room.players.get(ann.me.id), 'left');
    await until(() => room.data.arenaPit.phase === 'open' && room.state.get(STATE.pit).best?.wave === 2);
    room.data.arenaPit.night.best = () => null;                                // it is six in the morning, and nobody is down there
    await until(() => room.state.get(STATE.pit).best === null, 3000);
  } finally { await stop(); }
});

test('all ten cleared is all ten cleared, also for whoever does not wait for the lift', { timeout: 60000 }, async () => {
  const { s, room, arena, ann, bob, stop } = await yard({ only: ['core', 'arena', 'economy'] });
  try {
    const run = room.data.arenaPit, { wallet } = s.kernel, ids = [ann.me.id, bob.me.id], before = ids.map(id => wallet.balance(id));
    for (const c of [ann, bob]) await c.request(MSG.pit, { do: 'down' });
    run.wave = WAVES.most; run.phase = 'wave'; run.queue.length = 0;
    for (const v of run.visits.values()) { v.take = 41; v.inWave = 1; }
    run.clear();
    assert.equal(run.phase, 'won');
    await ann.request('respawn', {});
    const told = await ann.next(TELL.pit, d => d.what === 'result');
    assert.deepEqual([told.how, told.wave, told.paid], ['won', WAVES.most, 41 + WAVES.pay]);
    run.until = room.now;
    await until(() => !arena.fight.of(room.players.get(bob.me.id)));
    assert.deepEqual(ids.map((id, i) => wallet.balance(id) - before[i]), [41 + WAVES.pay, 41 + WAVES.pay]);
  } finally { await stop(); }
});

test('whoever has never cleared wave 2 meets one machine at a time, then two, on every visit until then', { timeout: 60000 }, async () => {
  const { room, arena, ann, bob, stop } = await yard();
  try {
    const run = () => room.data.arenaPit, out = () => arena.foes.count(run().bout), fight = arena.fight, wave = async () => { run().until = room.now; await until(() => run().phase === 'wave' && out()); };
    const home = async () => { for (const c of [ann, bob]) { const p = room.players.get(c.me.id); if (fight.of(p)) run().up(p, 'left'); } await until(() => run().phase === 'open'); };
    await ann.request(MSG.pit, { do: 'down' });
    await wave();
    const all = run().total;
    assert.equal(all, 3); assert.equal(out(), 1);
    await sleep(500);
    assert.equal(out(), 1, 'the next one waits behind its shutter');
    for (let left = all - 1; left > 0; left--) {
      fight.hurt([...run().bout.foes][0], 9999, { by: fight.of(room.players.get(ann.me.id)) });
      await until(() => run().left === left && out() === 1);
    }
    await home();
    await ann.request(MSG.pit, { do: 'down' });
    await wave();
    assert.equal(out(), 1, 'a defeat takes nothing of that away');
    run().queue.length = 0; for (const foe of [...run().bout.foes]) fight.hurt(foe, 9999, { by: fight.of(room.players.get(ann.me.id)) });
    await until(() => run().phase === 'rest' && run().wave === 1);
    await wave();
    assert.deepEqual([run().wave, run().total, out()], [2, 4, 2], 'two by two in the second wave');
    await home();
    arena.k.store.set(`user:${ann.me.id}`, 'pitBest', 2);
    await ann.request(MSG.pit, { do: 'down' });
    await wave();
    assert.equal(out(), all, 'whoever knows them gets all at once');
    await home();
    // Bob is new, Ann is not: she brings the ordinary wave with her, also when she comes later.
    await bob.request(MSG.pit, { do: 'down' });
    await wave();
    assert.equal(out(), 1);
    await ann.request(MSG.pit, { do: 'down' });
    await until(() => !run().queue.length);
    assert.equal(out(), all);
  } finally { await stop(); }
});

test('alone with a panel open the machines wait: two minutes in one wave, and never for two people', { timeout: 60000 }, async () => {
  const { room, arena, ann, bob, stop } = await yard();
  try {
    arena.k.store.set(`user:${ann.me.id}`, 'pitBest', 2);
    const run = () => room.data.arenaPit, a = room.players.get(ann.me.id), say = what => ann.request(MSG.pit, { do: what }), waits = () => room.state.get(STATE.pit).waits, blow = f => arena.fight.hurt(f, 5, { kind: 'meter', name: 'Meter' }).res;
    await say('down');
    await say('read');                                                         // opened in the pause: it counts from the first moment of the wave
    assert.equal(waits(), 0, 'in a pause there is nothing to hold');
    run().until = room.now;
    await until(() => run().phase === 'wave' && run().bout.foes.size);
    const f = arena.fight.of(a); f.safeUntil = 0; f.hp = 60; f.hurtAt = room.now;
    await until(() => waits() > room.now);
    assert.ok(waits() <= room.now + 120000);
    assert.equal(blow(f), 'safe');
    const where = () => [...run().bout.foes].map(t => `${t.x.toFixed(1)} ${t.z.toFixed(1)}`).join();
    await sleep(1500);
    const stood = where();
    await sleep(1000);
    assert.equal(where(), stood, 'they stand still');
    await say('look');
    assert.equal(waits(), 0); assert.equal(blow(f), 'hit', 'and go on when it is closed');
    assert.ok(run().spent >= 5000, 'the shortest look has its price: a menu is no shield');
    run().spent = 119500;
    await say('read');
    assert.equal(blow(f), 'safe');
    await until(() => waits() === 0);
    assert.equal(blow(f), 'hit', 'two minutes are over, whatever is open');
    await say('look'); await say('read');
    assert.equal(blow(f), 'hit', 'and there are no more in this wave');
    run().spent = 0;
    await say('read');
    assert.equal(blow(f), 'safe');
    await bob.request(MSG.pit, { do: 'down' });
    assert.equal(blow(f), 'hit', 'nobody holds the machines of somebody else');
    run().up(room.players.get(bob.me.id), 'left');
    assert.equal(blow(f), 'safe', 'alone again, and it is still open');
    await ann.request(MSG.act, { arm: 'lever', how: 'light', dir: [0, 0, -1], seen: 0, hits: [] });
    assert.equal(blow(f), 'hit', 'whoever strikes is not reading');
  } finally { await stop(); }
});

test('nobody holds up the next wave for ever: hopping on the plate, or leaving without a word', { timeout: 60000 }, async () => {
  const { room, ann, bob, stop } = await yard();
  try {
    const run = room.data.arenaPit, a = room.players.get(ann.me.id), c = room.world.marks[MARK.plate][0], lit = () => { run.wave = 3; run.phase = 'wave'; run.queue.length = 0; run.clear(); };
    for (const who of [ann, bob]) await who.request(MSG.pit, { do: 'down' });
    lit();
    assert.equal(run.phase, 'plate');
    const hop = on => { a.teleport(c.x + (on ? 0 : 5), c.y, c.z); run.plate(room.now); }, visit = run.visits.get(a.id);
    run.until = room.now + 500;
    hop(true);
    assert.ok(run.until > room.now + 2000, 'the wave waits for whoever steps onto the plate');
    hop(false);
    const until1 = run.until = room.now + 900;
    hop(true);
    assert.equal(run.until, until1, 'once'); assert.ok(visit.on, 'and yet one stands on it');
    hop(false);
    // Going up and coming down again is no new right to hold it up.
    run.up(a, 'left');
    await ann.request(MSG.pit, { do: 'down' });
    const until2 = run.until = room.now + 900;
    hop(true);
    assert.equal(run.until, until2, 'not in a second visit either');
    hop(false);
    lit(); run.until = room.now + 500; hop(true);
    assert.ok(run.until > room.now + 2000, 'and once more in the next pause');
    hop(false);

    lit();
    await bob.request(MSG.pit, { do: 'skip' });
    assert.ok(run.until - room.now > 20000);
    run.bout.leave(a, 'left');                                                 // the only one they waited for
    assert.ok(run.until - room.now < 1000, 'all who are left have said that they are ready');
  } finally { await stop(); }
});

test('leaving, starting at six, all agree, and a room that closes', { timeout: 60000 }, async () => {
  const { s, room, arena, ann, bob, stop } = await yard();
  try {
    const run = () => room.data.arenaPit, a = room.players.get(ann.me.id), b = room.players.get(bob.me.id), id = await toLever(room, ann);
    await assert.rejects(ann.request('prop.use', { id, payload: { from: 6 } }), /wave 5 once/);
    run().arena.k.store.set(`user:${a.id}`, 'pitBest', 5);
    assert.deepEqual((await ann.request('prop.use', { id, payload: {} })).choose, [1, 6]);
    assert.equal(arena.fight.of(a), null, 'only asked so far');
    await ann.request('prop.use', { id, payload: { from: 6 } });
    assert.equal(run().wave, 5);
    const busy = () => [ann, bob].map(c => s.kernel.use('core.busy').of(c.me.id));
    assert.deepEqual(busy(), ['fight', null], 'nobody takes her along now');
    await bob.request(MSG.pit, { do: 'down' });
    await ann.request(MSG.pit, { do: 'skip' });
    assert.ok(run().until - room.now > 2000, 'one of two is not all');
    await bob.request(MSG.pit, { do: 'skip' });
    assert.ok(run().until - room.now < 1000);
    await until(() => run().phase === 'wave');
    assert.equal(run().wave, 6);

    const first = run();
    const top = room.world.marks[MARK.lever][0];
    a.teleport(top.x, top.y, top.z + 1.6, 0);                                  // gone, whatever the way
    await until(() => !arena.fight.of(a));
    assert.equal(run(), first, 'Bob is still down there');
    assert.deepEqual(busy(), [null, 'fight']);
    const c = room.world.marks[MARK.pitDoor][0];
    b.teleport(c.x, c.y, c.z, 0);                                              // up behind the shutter: that is no way out
    await until(() => Math.hypot(b.x - PIT.cx, b.z - PIT.cz) < 10);
    assert.ok(arena.fight.of(b));

    const { bout } = run();
    room.close();
    await sleep(300);
    assert.equal(bout.closed, true); assert.equal(room.data.arenaPit, first, 'nobody opens a new run in a room that closes');
  } finally { await stop(); }
});

test('what the machines do: signs before blows, a closed front, a fall out of step, nobody stuck for ever', { timeout: 60000 }, async () => {
  const { room, arena, ann, stop } = await yard();
  try {
    const a = room.players.get(ann.me.id), c = room.world.marks[MARK.pit][0], { fight, foes } = arena, seen = [], blows = [];
    const bout = fight.open(room, { kind: 'test', on: { hurt: (t, blow) => { if (!t.foe) blows.push({ kind: blow.kind, at: room.now }); } } });
    const f = bout.join(a, { at: [c.x, c.y, c.z + 5, 0] }), { blow } = bout;
    f.max = f.hp = 1e6; f.safeUntil = 0;
    bout.blow = d => { seen.push({ kind: d.kind, lands: room.now + d.ms, ms: d.ms }); return blow.call(bout, d); };

    const gate = foes.spawn(bout, 'turnstile', [c.x, c.y, c.z], { still: true, yaw: Math.PI });       // it looks towards +z
    assert.equal(fight.hurt(gate, 30, { by: f, from: [c.x, c.y + 1, c.z + 3] }).res, 'block');
    assert.equal(gate.hp, gate.max);
    assert.equal(fight.hurt(gate, 30, { by: f, from: [c.x, c.y + 1, c.z - 3] }).dealt, 30, 'from behind');
    fight.hurt(gate, 999, { from: [c.x, c.y + 1, c.z - 3] });

    for (const kind of FOE_IDS) {
      const t = foes.spawn(bout, kind, [c.x + 3, c.y, c.z - 6], {}), from = blows.length;
      await until(() => blows.length > from && blows.at(-1).kind === kind, 14000);
      if (kind !== 'till') { const s = seen.filter(e => e.kind === kind).at(-1); assert.ok(s.ms >= 700, `${kind} warns for ${s.ms} ms`); assert.ok(blows.at(-1).at >= s.lands, 'not before the sign is full'); }
      else assert.ok(ann.got(TELL.shot).some(s => s.by === t.id), 'the token could be seen');
      fight.hurt(t, 9999, { by: f, from: [t.x, t.y, t.z + (kind === 'turnstile' ? 0 : 1)] });
      if (t.state === 'up') { t.brain.stun = room.now + 1000; fight.hurt(t, 9999, { by: f }); }
      await until(() => bout.foes.size === 0);
    }

    const m = foes.spawn(bout, 'meter', [f.x, f.y, f.z - 1.6], {});
    await until(() => m.brain.act?.n === 'hit', 6000);
    const many = ann.got(TELL.unsign).length;
    fight.hurt(m, 16, { by: f, push: [0, 2.5, -4] });
    assert.equal(m.brain.act.n, 'stun', 'struck out of its step');
    await until(() => ann.got(TELL.unsign).length > many);
    fight.hurt(m, 999, { by: f });

    const lost = foes.spawn(bout, 'meter', [40, 1, 40], {});                   // walled in, deep in the ground
    lost.brain.checked = 0;
    await until(() => lost.state !== 'up' || lost.brain.stuck > 1 || lost.brain.lost > 0, 8000);
    bout.close();
    assert.equal(foes.count(bout), 0);
  } finally { await stop(); }
});

test('a till that somebody has driven back to its shutter comes out again: no wave hangs on it', { timeout: 60000 }, async () => {
  const { room, arena, ann, stop } = await yard();
  try {
    await ann.request(MSG.pit, { do: 'down' });
    const run = room.data.arenaPit, f = arena.fight.of(room.players.get(ann.me.id)), out = t => Math.max(Math.abs(t.x - PIT.cx) - (PIT.x1 - PIT.x0 + 1) / 2, Math.abs(t.z - PIT.cz) - (PIT.z1 - PIT.z0 + 1) / 2);
    f.max = f.hp = 1e6;
    for (const door of room.world.marks[MARK.pitDoor]) {
      const dx = door.x - PIT.cx, dz = door.z - PIT.cz, d = Math.hypot(dx, dz), at = m => [door.x + dx / d * m, door.y, door.z + dz / d * m];
      const [x, , z] = at(-2.6);
      f.player.teleport(x, PIT_FLOOR, z, 0);                                   // right under the opening
      const t = arena.foes.spawn(run.bout, 'till', at(1.4), {});
      assert.ok(out(t) > 1, 'it begins in the chamber');
      await until(() => out(t) < 0.3, 8000);
      await sleep(1200);
      assert.ok(out(t) < 0.6, `it is back in the chamber, ${out(t).toFixed(1)} m behind the wall`);
      arena.fight.hurt(t, 9999, { by: f });
    }
  } finally { await stop(); }
});

timed('twenty-four machines and eight people: a tick stays short, and never all of them strike', { timeout: 60000 }, async () => {
  const { s, room, arena, ann, bob, stop } = await yard();
  try {
    const people = [ann, bob], c = room.world.marks[MARK.pit][0], sign = new Set(['hit', 'charge', 'slam', 'sweep', 'spit']);
    for (let i = 0; i < 6; i++) { const p = await s.client({ name: `P${i}` }); await p.enter('breakers'); people.push(p); }
    const bout = arena.fight.open(room, { kind: 'test' });
    people.forEach((p, i) => { const f = bout.join(room.players.get(p.me.id), { at: [c.x + Math.sin(i) * 8, c.y, c.z + Math.cos(i) * 8, 0] }); f.max = f.hp = 1e6; });
    for (let i = 0; i < 24; i++) arena.foes.spawn(bout, FOE_IDS[i % 5], [c.x + Math.sin(i * 0.26) * 15, c.y, c.z + Math.cos(i * 0.26) * 15], {});
    assert.equal(arena.foes.count(bout), 24);
    let most = 0, taken = [];
    const { step } = room;
    room.step = dt => { const t = performance.now(); step.call(room, dt); taken.push(performance.now() - t); };
    const off = room.onTick(() => { let n = 0; for (const t of bout.foes) if (sign.has(t.brain.act?.n)) n++; most = Math.max(most, n); });
    await sleep(2500);
    const p95 = await calm(async () => { taken = []; await sleep(1500); return taken.sort((x, y) => x - y)[Math.floor(taken.length * 0.95)]; }, { samples: 6, enough: 2.5 });
    off();
    assert.ok(most >= 2 && most <= 14, `${most} of 24 at once`);
    assert.ok(p95 < 4, `the tick took ${p95.toFixed(2)} ms`);
    for (const p of people) assert.equal(room.players.get(p.me.id)._extra[EXTRA.bout], bout.id);
  } finally { await stop(); }
});
