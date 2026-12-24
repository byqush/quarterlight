// The Magnet and the Press, the hall with its bell, and the kit for builders. Owner: W15.5.
import test from 'node:test';
import assert from 'node:assert/strict';
import { until, yard } from './stage.js';
import { sleep } from '../../../tools/testkit.mjs';
import { FLAGS } from '../../../shared/constants.js';
import { BOARD, ENT, MARK, MSG, PROP, STATE } from '../shared/ids.js';
import { ARMOUR, BOSSES, KIT_LIMIT, KIT_STATE, clock, isOpen } from '../shared/bosses.js';
import { G } from '../shared/plan.js';

const AREA = { x: 80, y: G, z: 29, w: 44, d: 30, h: 12 };

test('both bosses: a Target, armour, growth, three phases, and the word that they are broken', async t => {
  const { room, arena, ann, bob, stop } = await yard();
  t.after(stop);
  const p = room.players.get(ann.me.id), q = room.players.get(bob.me.id);
  for (const kind of ['magnet', 'press']) {
    const broken = [], signs = [], send = room.send;
    room.send = function (type, d, o) { if (type === 'arena.sign') signs.push(d); return send.call(room, type, d, o); };
    const bout = arena.fight.open(room, { kind: 'test', area: AREA, on: { broken: x => broken.push(x), out() {}, outside() {} } });
    const f = bout.join(p, { at: [80, G, 41, 0] });
    f.safeUntil = Infinity;
    assert.equal(arena.bosses.spawn(bout, 'nobody', [80, G, 23]), null, 'there are only two of them');
    const boss = arena.bosses.spawn(bout, kind, [80, G, 23], {});
    assert.equal(boss.max, BOSSES[kind].hp);
    assert.ok(bout.foes.has(boss));
    assert.equal(boss.ent.type, ENT.boss);
    assert.deepEqual([boss.ent.state.b, boss.ent.state.kind, boss.ent.state.phase, boss.ent.state.act.n], [bout.id, kind, 1, 'enter']);
    assert.ok(signs.length >= 1, 'the floor lights up where it comes down');

    boss.safeUntil = 0;
    boss.boss.play('idle', 60000);
    arena.fight.hurt(boss, 100, { by: f });
    assert.ok(Math.abs(boss.max - boss.hp - 100 * ARMOUR) < 1, 'closed, only a part gets through');
    boss.boss.play('open', 60000);
    const was = boss.hp;
    arena.fight.hurt(boss, 100, { by: f });
    assert.ok(Math.abs(was - boss.hp - 100) < 1, 'open, all of it does');

    const g = bout.join(q, { at: [84, G, 41, 0] });
    g.safeUntil = Infinity;
    await until(() => boss.max === BOSSES[kind].hp + BOSSES[kind].each);
    assert.equal(boss.ent.state.max, boss.max, 'the bar knows it');

    for (const phase of [2, 3]) {
      boss.boss.play('open', 60000);
      boss.safeUntil = 0;
      arena.fight.hurt(boss, boss.hp - boss.max * (phase === 2 ? 0.6 : 0.3), { by: f });
      boss.boss.over = 0;
      await until(() => boss.ent.state.phase === phase);
      assert.ok(signs.some(s => s.tone === 'gift'), 'teal light after a change');
    }
    boss.safeUntil = 0;
    arena.fight.hurt(boss, 1e5, { by: f });
    assert.deepEqual(broken, [boss], 'the bout hears of it once');
    assert.equal(boss.ent.state.act.n, 'fall');
    await until(() => arena.bosses.count(room) === 0);
    await until(() => boss.ent.gone, 5000);
    assert.equal(room.ents.all(ENT.foe).length, 0, 'what it called went with it');
    bout.close();
    room.send = send;
  }
});

test('every blow has a sign or a shot before it, long enough to walk away', async t => {
  const { room, arena, ann, stop } = await yard();
  t.after(stop);
  const p = room.players.get(ann.me.id), send = room.send;
  for (const kind of ['magnet', 'press']) {
    const bout = arena.fight.open(room, { kind: 'test', area: AREA, on: { out() {}, outside() {} } });
    const f = bout.join(p, { at: [80, G, 38, 0] });
    f.safeUntil = Infinity;
    const { boss } = arena.bosses.spawn(bout, kind, [80, G, 23], {});
    await until(() => boss.act.n !== 'enter', 4000);
    for (const phase of [1, 2, 3]) for (const name of new Set(boss.mind.lists[phase - 1])) {
      if (name === 'open' || name === 'rest') continue;
      const signs = [], shots = [], fire = arena.shots.fire, helpers = boss.helpers.size;
      boss.quiet(); boss.phase = phase; boss.x = 80; boss.z = 23;
      room.send = function (type, d, o) { if (type === 'arena.sign') signs.push({ ...d, at: room.now }); return send.call(room, type, d, o); };
      arena.shots.fire = (...a) => { shots.push(a[1]); return fire(...a); };
      boss.mind.blows[name](boss);
      const until_ = boss.over;
      boss.over = Infinity;
      await sleep(Math.min(1700, until_ - room.now));
      room.send = send; arena.shots.fire = fire;
      assert.ok(signs.length || shots.length || boss.helpers.size > helpers, `${kind} ${phase} ${name} shows itself`);
      for (const s of signs) assert.ok(s.until - s.at >= 500, `${kind} ${phase} ${name}: a sign of ${Math.round(s.until - s.at)} ms is too short`);
    }
    bout.close();
    assert.equal(boss.ent.gone, true, 'a closed fight leaves nothing');
    await until(() => arena.bosses.count(room) === 0);
  }
});

test('the bell of the hall: starts, is won, writes the time and pays once; is lost when all have gone', async t => {
  const { k, room, arena, ann, bob, stop } = await yard({ only: ['core', 'arena', 'economy'] });
  t.after(stop);
  const bell = room.props.all(PROP.bell)[0], mark = room.world.marks[MARK.bell][0], state = () => room.state.get(STATE.boss);
  const p = room.players.get(ann.me.id), q = room.players.get(bob.me.id), ring = (c, more) => c.request(MSG.boss, { do: 'ring', boss: 'press', prop: bell.id, ...more });
  assert.equal(state().phase, 'idle');
  await assert.rejects(ring(ann), /closer to the bell/);
  p.teleport(mark.x + 1, G, mark.z + 1); q.teleport(mark.x - 1, G, mark.z + 1);
  await assert.rejects(ring(ann, { boss: 'magnet' }), /calls another machine/);

  // lost: she rings, and leaves
  assert.deepEqual(await ring(ann), { in: true });
  assert.equal(state().phase, 'fight');
  const first = arena.fight.of(p).bout;
  assert.equal(first.kind, 'press');
  first.leave(p, 'gone');
  await until(() => state().phase === 'lost');
  assert.equal(first.closed, true);
  assert.equal(room.ents.all(ENT.boss).length, 0, 'the Press went as well');

  // won, by two
  p.teleport(mark.x + 1, G, mark.z + 1);
  await ring(ann); await ring(bob);
  const { bout } = arena.fight.of(p), hall = room.data.arenaHall, { boss } = hall.run;
  assert.equal(arena.fight.of(q).bout, bout, 'the second ring joins');
  await until(() => room.now > hall.run.since + 300, 5000);
  for (const f of bout.people()) f.safeUntil = Infinity;
  const before = k.wallet.balance(ann.me.id);
  boss.safeUntil = 0;
  boss.boss.play('open', 60000);
  arena.fight.hurt(boss, 1e5, { by: arena.fight.of(p) });
  assert.equal(state().phase, 'won');
  assert.deepEqual([...state().last.names].sort(), ['Ann', 'Bob']);
  assert.equal(state().last.record, true);
  const rows = k.scores.top(BOARD.press, 10);
  assert.equal(rows.length, 2, 'the time counts for both');
  assert.equal(rows[0].score, state().last.ms);
  assert.equal(k.wallet.balance(ann.me.id), before + BOSSES.press.worth);
  bout.leave(q, 'gone');
  q.teleport(mark.x - 1, G, mark.z + 1);
  await assert.rejects(ring(bob), /coming apart/);
  await until(() => state().phase === 'idle', 9000);
  assert.equal(bout.closed, true);
});

test('whoever did the damage is paid and timed, out of light at the end or back at the bell', async t => {
  const { s, k, room, arena, ann, bob, stop } = await yard({ only: ['core', 'arena', 'economy'] });
  t.after(stop);
  const cy = await s.client({ name: 'Cy' });
  await cy.enter('breakers');
  const bell = room.props.all(PROP.bell)[0], mark = room.world.marks[MARK.bell][0], hall = room.data.arenaHall, all = [ann, bob, cy], bodies = all.map(c => room.players.get(c.me.id)), coins = () => all.map(c => k.wallet.balance(c.me.id));
  const ring = async i => { bodies[i].teleport(mark.x + 1, G, mark.z + 1); await all[i].request(MSG.boss, { do: 'ring', boss: 'press', prop: bell.id }); const f = arena.fight.of(bodies[i]); f.safeUntil = Infinity; return f; };
  const fighters = [await ring(0), await ring(1), await ring(2)], { run } = hall, { boss } = run, before = coins();
  await until(() => room.now > run.since + 300, 5000);
  const hit = (by, n) => { boss.safeUntil = 0; boss.boss.play('open', 60000); arena.fight.hurt(boss, n, { by }); };
  hit(fighters[0], 300); hit(fighters[2], 300);
  run.bout.leave(bodies[0], 'out'); run.bout.leave(bodies[2], 'out');
  boss.boss.phase = 2;                                                         // so far that nobody new would be timed
  await ring(0);
  assert.ok(run.names.get(ann.me.id).dealt >= 300 && run.names.get(ann.me.id).timed, 'ringing again takes nothing away');
  hit(fighters[1], 1e5);
  assert.deepEqual(coins().map((n, i) => n - before[i]), all.map(() => BOSSES.press.worth));
  assert.deepEqual(k.scores.top(BOARD.press, 5).map(r => [r.name, r.meta.people]).sort(), [['Ann', 3], ['Bob', 3], ['Cy', 3]]);
  assert.deepEqual([...room.state.get(STATE.boss).last.names].sort(), ['Ann', 'Bob', 'Cy']);
});

/** A world of Ann's own with a kit in it. */
async function own(t, only) {
  const { s, k, ann, bob, stop } = await yard({ only });
  t.after(stop);
  const world = await k.worlds.create({ name: 'My arena', template: 'core:studio', ownerId: ann.me.id, visibility: 'public' });
  await ann.enter(world.slug);
  const room = k.rooms.ofUser(ann.me.id), arena = room.data.arenaParts, kit = () => room.data.arenaKit;
  const put = (type, x, z, data = {}) => room.props.add({ type, x, y: 8, z, yaw: 0, scale: 1, data, by: ann.me.id });
  const shown = prop => room.state.get(KIT_STATE + prop.id)?.s, p = room.players.get(ann.me.id);
  return { s, k, ann, bob, world, room, arena, kit, put, shown, p, foes: () => room.ents.all(ENT.foe).length };
}

test('the kit without a wire: says what is missing, fights, and leaves nothing behind', async t => {
  const { k, ann, room, arena, put, shown, p, foes } = await own(t, ['core', 'arena', 'economy']);
  const coins = () => k.wallet.balance(ann.me.id), before = coins();
  const crate = put(PROP.spawner, 64, 34, { foe: 'meter', count: 3 }), bell = put(PROP.bell, 70, 34);
  await until(() => shown(crate) === 'nopost' && shown(bell) === 'nopost');
  p.teleport(70, 8, 36);
  await assert.rejects(ann.request(MSG.boss, { do: 'ring', boss: 'magnet', prop: bell.id }), /no arena post near/);
  const post = put(PROP.post, 64, 40, { r: 8 });
  await until(() => shown(post) === 'ready' && shown(crate) === 'ready' && shown(bell) === 'small');
  await assert.rejects(ann.request(MSG.boss, { do: 'ring', boss: 'magnet', prop: bell.id }), /more room/);

  // stepping into the light is all it takes
  p.teleport(64, 8, 41);
  await until(() => arena.fight.of(p) && foes() === 3, 6000);
  assert.equal(shown(post), 'fight');
  assert.equal(shown(crate), 'out');
  arena.fight.of(p).safeUntil = Infinity;
  const { bout } = arena.fight.of(p);
  assert.equal(bout.has(64 + 7, 8.5, 40 + 7), false, 'the light is round');
  for (const x of [...bout.foes]) { x.safeUntil = 0; arena.fight.hurt(x, 1e5, { by: arena.fight.of(p) }); }
  await until(() => shown(crate) === 'ready');
  assert.equal(coins(), before, 'no coins in a world of one\'s own');

  // a crate that goes takes its machines with it
  p.teleport(64, 8, 60);
  await until(() => !arena.fight.of(p));
  await sleep(900);
  p.teleport(64, 8, 41);
  await until(() => foes() === 3, 6000);
  room.props.remove(crate.id);
  assert.equal(foes(), 0);

  // a wider light, and the bell: the post goes in the middle of it
  room.props.update(post.id, { data: { r: 14 } });
  await until(() => shown(bell) === 'ready');
  p.teleport(70, 8, 36);
  await ann.request(MSG.boss, { do: 'ring', boss: 'magnet', prop: bell.id });
  assert.equal(room.ents.all(ENT.boss).length, 1);
  await assert.rejects(ann.request(MSG.boss, { do: 'ring', boss: 'magnet', prop: bell.id }), /already/);
  room.props.remove(post.id);
  assert.equal(room.ents.all(ENT.boss).length, 0, 'no machine');
  assert.equal(arena.fight.of(p), null, 'and no ground to fight on');
  await until(() => shown(bell) === 'nopost');
  assert.equal(k.scores.top(BOARD.press, 5).length, 0);
});

test('the light leaves its builder alone, and nobody else who only says that he builds', async t => {
  const { k, world, ann, bob, room, arena, put, shown, p } = await own(t, ['core', 'arena']);
  const post = put(PROP.post, 64, 40, { r: 8, sides: 'each' }), body = (c, flags) => c.move(64, 8, c === ann ? 41 : 38, { flags });
  await until(() => shown(post) === 'ready');
  p.flags |= FLAGS.BUILDING; p.teleport(64, 8, 41);
  await sleep(100);
  for (let i = 0; i < 8; i++) { body(ann, FLAGS.GROUND | FLAGS.BUILDING); await sleep(100); }
  assert.ok(!arena.fight.of(p), 'nobody is pulled into a fight who is building');
  body(ann, FLAGS.GROUND);
  await until(() => arena.fight.of(p));                                        // the tools are away
  body(ann, FLAGS.GROUND | FLAGS.BUILDING);
  await until(() => !arena.fight.of(p));

  await bob.enter(world.slug);
  assert.equal(k.worlds.can(k.users.get(bob.me.id), world, 'build', { room }), false);
  const q = room.players.get(bob.me.id);
  q.teleport(64, 8, 38);
  await sleep(100);
  body(bob, FLAGS.GROUND | FLAGS.BUILDING);
  await until(() => arena.fight.of(q));
  body(bob, FLAGS.GROUND | FLAGS.BUILDING);
  await sleep(500);
  assert.ok(arena.fight.of(q) && q.flags & FLAGS.BUILDING, 'a flag is no way out of a blow');
});

test('the kit: machines have a limit, pack up when nobody comes back, and a bell that goes takes its boss', async t => {
  const { room, arena, put, shown, p, foes, ann } = await own(t);
  const post = put(PROP.post, 64, 40, { r: 14 }), crates = [0, 1, 2].map(i => put(PROP.spawner, 58 + i * 6, 32, { foe: 'meter', count: 12 }));
  await until(() => shown(post) === 'ready');
  p.teleport(64, 8, 44);
  await until(() => arena.fight.of(p));
  arena.fight.of(p).safeUntil = Infinity;
  await until(() => foes() === KIT_LIMIT.machines, 12000);
  await sleep(700);
  assert.equal(foes(), KIT_LIMIT.machines, 'and not one more');
  assert.equal(crates.length, 3);
  p.teleport(64, 8, 80);
  await until(() => foes() === 0, KIT_LIMIT.empty + 4000);
  assert.equal(shown(post), 'ready');

  const bell = put(PROP.bell, 72, 40, { boss: 'press' });
  await until(() => shown(bell) === 'ready');
  p.teleport(72, 8, 42);
  await ann.request(MSG.boss, { do: 'ring', boss: 'press', prop: bell.id });
  room.props.remove(bell.id);
  assert.equal(room.ents.all(ENT.boss).length, 0);
});

test('the kit with wires: a button opens a crate, the empty crate rings the bell, a switch puts out the light', async t => {
  const { room, arena, put, shown, p, foes } = await own(t, ['core', 'arena', 'logic']);
  const post = put(PROP.post, 64, 40, { r: 14 }), crate = put(PROP.spawner, 64, 32, { foe: 'meter', count: 2 }), bell = put(PROP.bell, 72, 40), button = put('logic:button', 60, 52), lever = put('logic:lever', 58, 52);
  const graph = room.data.logic, out = (prop, port, value = 1) => graph.nodes.get(prop.id).out(port, value, p);
  await until(() => [post, crate, bell, button, lever].every(prop => graph.nodes.has(prop.id)));
  graph.link({ from: button.id, out: 'pressed', to: crate.id, in: 'open' });
  graph.link({ from: crate.id, out: 'empty', to: bell.id, in: 'ring' });
  await until(() => shown(crate) === 'wired');
  p.teleport(64, 8, 44);
  await until(() => arena.fight.of(p));
  arena.fight.of(p).safeUntil = Infinity;
  await sleep(2200);
  assert.equal(foes(), 0, 'a wired crate waits');
  out(button, 'pressed');
  await until(() => foes() === 2);
  for (const x of [...arena.fight.of(p).bout.foes]) { x.safeUntil = 0; arena.fight.hurt(x, 1e5, { by: arena.fight.of(p) }); }
  await until(() => room.ents.all(ENT.boss).length === 1);
  graph.link({ from: lever.id, out: 'on', to: post.id, in: 'run' });
  await until(() => shown(post) === 'off', 4000);
  assert.equal(room.ents.all(ENT.boss).length, 0, 'the light goes out, and the fight with it');
  assert.equal(arena.fight.of(p), null);
});

test('small things', () => {
  assert.equal(clock(83400), '1:23.4');
  assert.equal(isOpen({ n: 'open' }), true);
  assert.equal(isOpen({ n: 'idle' }), false);
});
