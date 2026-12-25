// Two at one machine: whatever arrives late, both browsers and the server end in the same state, and nobody is left alone with a dead game. Owner: W16.1.
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { HZ, KEY } from '../shared/sim.js';
import { gameOf } from '../shared/games/index.js';
import { PROP } from '../shared/ids.js';
import { BEHIND, Match } from '../server/cabinets/match.js';
import { server, sleep } from '../../../tools/testkit.mjs';
import { claimPort } from '../../../tools/lib-port.mjs';
import { play } from '../../../tools/play.mjs';

const WORLD = 'tuppenny';
const until = async (what, ms, words) => { const end = Date.now() + ms; for (;;) { const v = await what(); if (v) return v; if (Date.now() > end) assert.fail(`not in time: ${words}`); await sleep(40); } };

/** A long line: every byte arrives `line.ms` later, in both directions, and in order. */
async function longLine(target) {
  const { port, release } = await claimPort(), line = { ms: 0, url: `http://127.0.0.1:${port}` }, open = new Set();
  const pass = (from, to) => {
    let at = 0;
    const later = fn => { at = Math.max(at, Date.now() + line.ms); const wait = at - Date.now(); if (wait > 0) setTimeout(fn, wait); else fn(); };
    from.on('data', part => later(() => { if (!to.destroyed) to.write(part); }));
    from.on('end', () => later(() => to.end()));
    from.on('error', () => to.destroy());
    from.on('close', () => { open.delete(from); later(() => to.destroy()); });
  };
  const proxy = net.createServer(a => { const b = net.connect(target, '127.0.0.1'); for (const x of [a, b]) { x.setNoDelay(true); open.add(x); } pass(a, b); pass(b, a); });
  await new Promise((done, fail) => proxy.once('error', fail).listen(port, '127.0.0.1', done));
  line.close = () => { for (const x of open) x.destroy(); return new Promise(done => proxy.close(() => { release(); done(); })); };
  return line;
}

test('a late key is moved to now, never lost, and keeps its order', () => {
  const m = new Match(gameOf('lamps'), 7, { players: 2 }, 10000), at = frame => 10000 + frame * 1000 / HZ;
  m.wind(at(200));
  const now = m.tape.frame;
  assert.ok(now <= 200 && now >= 200 - BEHIND - 1);
  const placed = m.take(at(200), 1, [[10, KEY.LEFT], [11, 0], [now + 5, KEY.UP]]);
  assert.equal(placed.length, 3);
  assert.ok(placed[0][1] >= now && placed[1][1] > placed[0][1] && placed[2][1] > placed[1][1], JSON.stringify(placed));
  assert.deepEqual(placed.map(p => p[2]), [KEY.LEFT, 0, KEY.UP]);
  assert.equal(m.take(at(200), 0, [[5, 4096]]), null);
});

test('stepping in, leaving, and another run with the same friend', { timeout: 60000 }, async t => {
  const s = await server({ only: ['core', 'arcade'] });
  t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' });
  await ann.enter(WORLD); await bob.enter(WORLD);
  const room = s.kernel.rooms.byWorld(s.kernel.worlds.bySlug(WORLD).id)[0], prop = room.props.all(PROP.double).find(p => p.data.game === 'lamps'), { id } = prop, runs = [];
  s.kernel.bus.on('arcade:run', r => runs.push(r));
  for (const who of ['Ann', 'Bob']) room.players.get(s.kernel.users.byName(who).id).teleport(prop.x + Math.sin(prop.yaw), prop.y, prop.z + Math.cos(prop.yaw));
  await ann.request('arcade.play', { id });
  const heard = [ann.next('arcade.begin'), bob.next('arcade.begin')], own = ann.next('arcade.result');
  assert.equal((await bob.request('arcade.play', { id })).way, 'join');
  assert.equal((await own).joined, 'Bob', 'what she had reached alone is counted');
  const [a, b] = await Promise.all(heard);
  assert.equal(a.run, b.run); assert.equal(a.seed, b.seed); assert.equal(a.startAt, b.startAt); assert.deepEqual([a.side, b.side], [0, 1]);
  assert.ok(a.startAt - s.kernel.now() > 2000, 'both have time to look');
  await until(() => s.kernel.now() > a.startAt + 300, 9000, 'the start');
  // Bob goes. Ann gets her result and plays on alone.
  const left = ann.next('arcade.result');
  await bob.request('arcade.leave', { id });
  const r = await left;
  assert.equal(r.left, true); assert.equal(r.won, null, 'nobody wins a match that had only begun'); assert.equal(r.partner, 'Bob');
  assert.equal((await ann.request('arcade.play', { id })).way, 'play');
  assert.equal((await bob.request('arcade.play', { id })).way, 'next', 'whoever has just left does not step in again at once');
  await bob.request('arcade.leave', { id });
  // His line breaks in the middle of a match: after a few seconds she is free.
  room.props.get(id);
  await ann.request('arcade.leave', { id });
  await bob.request('arcade.play', { id });
  const begins = bob.next('arcade.begin');
  await ann.request('arcade.play', { id });
  const { startAt } = await begins;
  await until(() => s.kernel.now() > startAt, 9000, 'the start');
  ann.clear();
  const at = Date.now(), alone = ann.next('arcade.result', null, 12000);
  await bob.drop();
  assert.equal((await alone).left, true);
  assert.ok(Date.now() - at < 9000, `${Date.now() - at} ms`);
});

test('two browsers finish a match of each game over a long line, and all three agree', { timeout: 590000 }, async t => {
  const s = await server({ only: ['core', 'arcade'] }), line = await longLine(s.port);
  t.after(async () => { await line.close(); await s.stop(); });
  await play({ server: { url: line.url }, world: WORLD, name: 'Ann', size: [640, 400], quality: 0 }, async ann => {
    const bob = await ann.second('Bob'), room = s.kernel.rooms.byWorld(s.kernel.worlds.bySlug(WORLD).id)[0], runs = [];
    s.kernel.bus.on('arcade:run', r => runs.push(r));
    line.ms = 150;                                                        // there and back: 300
    const look = p => p.page.evaluate(async () => { const { probe } = await import(`/modules/arcade/${'client/cabinets.js'}`), a = probe.api.playing(); return { mine: a && JSON.parse(JSON.stringify(a)), label: window.app.interact.current()?.label ?? '' }; });
    /** Plays as the machine itself would, with real keys. After so many frames it lets go. */
    const robot = (p, frames) => p.page.evaluate(async frames => {
      const { probe } = await import(`/modules/arcade/${'client/cabinets.js'}`), { gameOf } = await import(`/modules/arcade/${'shared/games/index.js'}`);
      const codes = [[1, 'KeyA'], [2, 'KeyD'], [4, 'KeyW'], [8, 'KeyS'], [16, 'Space'], [32, 'KeyK']];
      let held = 0;
      clearInterval(window.robot);
      window.robot = setInterval(() => {
        const a = probe.api.playing(), keys = a?.phase === 'play' && a.frame < frames ? gameOf(a.game).demo(a.state, a.side) | 0 : 0;
        for (const [bit, code] of codes) if ((keys ^ held) & bit) dispatchEvent(new KeyboardEvent(keys & bit ? 'keydown' : 'keyup', { code, key: code, bubbles: true }));
        held = keys;
      }, 16);
    }, frames);
    for (const [game, frames] of [['lamps', [99999, 1500]], ['watch', [1500, 1500]]]) {
      const prop = room.props.all(PROP.double).find(p => p.data.game === game);
      const stand = (who, x) => room.players.get(s.kernel.users.byName(who).id).teleport(prop.x + x * Math.cos(prop.yaw) + Math.sin(prop.yaw) * 1.4, prop.y, prop.z - x * Math.sin(prop.yaw) + Math.cos(prop.yaw) * 1.4, prop.yaw);
      stand('Ann', -0.4); stand('Bob', 0.5);
      await until(async () => (await look(ann)).label === `Play ${gameOf(game).title}`, 15000, 'the prompt');
      await ann.key('e');
      await until(async () => (await look(ann)).mine?.phase === 'rule', 8000, 'Ann reads the rules, and he may come meanwhile');
      await until(async () => /^Join Ann/.test((await look(bob)).label), 8000, 'Bob may step in');
      await bob.key('e');
      await until(async () => (await look(bob)).mine?.phase === 'play' && (await look(ann)).mine?.phase === 'play', 12000, 'the match');
      await robot(ann, frames[0]); await robot(bob, frames[1]);
      await until(async () => (await look(ann)).mine?.phase === 'result', 240000, `the end of ${game}`);
      await until(async () => (await look(bob)).mine?.phase === 'result', 3000, 'the end for him');
      const [a, b] = [(await look(ann)).mine, (await look(bob)).mine], [one, two] = runs.slice(-2);
      assert.equal(one.run, a.run); assert.equal(one.state, two.state);
      assert.deepEqual(a.state, one.state, `${game}: Ann and the server`); assert.deepEqual(b.state, one.state, `${game}: Bob and the server`);
      assert.equal(one.mode, gameOf(game).mode); assert.ok(one.counts);
      t.diagnostic(`${game}: ${one.frames} frames, ${one.score} : ${two.score}`);
      console.log(`${game} is over`);                                       // a sign of life: tools/test.mjs gives up on a file that says nothing for three and a half minutes
      for (const p of [ann, bob]) { await p.page.evaluate(() => clearInterval(window.robot)); await p.page.keyboard.press('Escape'); await until(async () => !(await look(p)).mine, 4000, 'up again'); }
      await sleep(1000);
    }
  });
});
