// Whoever loads the page anew keeps the place in a fight for a moment, and whoever could not see the end hears about it when they are back.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { server, sleep } from '../../../tools/testkit.mjs';
import { EXTRA, MSG, STATE, TELL } from '../shared/ids.js';
import { RULES } from '../shared/defs/rings.js';
import { until, yard } from './stage.js';

Object.assign(RULES, { count: 150, countNext: 100, between: 1500, after: 150, result: 400, lost: 2500 });

const ask = (c, what, more = {}) => c.request(MSG.ring, { do: what, place: 'ring', ...more });
const said = (c, words) => c.next('notice', d => words.test(d.text), 4000);
async function duel(room, people, stake = 0) {
  for (const c of people) await ask(c, 'sign', { stake });
  for (const c of people) await ask(c, 'ready');
  const at = room.data.arenaRings.ring;
  await until(() => at.match?.phase === 'play', 6000);
  return at;
}
/** F5: the page closes its line itself, and a new one opens it again. */
async function reload(s, c) { await c.close(); await sleep(250); const page = await s.client({ cookie: c.cookie }); await page.enter('breakers'); return page; }

test('F5 in the Ring: the clock waits, the same fighter goes on, and the seat is not kept for ever', { timeout: 60000 }, async () => {
  const { s, room, arena, ann, bob, stop } = await yard();
  try {
    const at = await duel(room, [ann, bob]), f = arena.fight.target(room, ann.me.id);
    f.hp = 70;
    const { x, z } = f;
    await ann.close();
    await until(() => room.state.get(STATE.ring).match.waits?.name === 'Ann');
    assert.equal(at.match.phase, 'play');
    assert.equal(arena.fight.hurt(f, 50, {}).res, 'safe', 'nobody hits a body that is not there');
    const page = await reload(s, ann), p = room.players.get(ann.me.id);
    assert.equal(arena.fight.of(p), f); assert.equal(f.player, p);
    assert.deepEqual([at.match.phase, f.hp, p._extra[EXTRA.bout], p._extra[EXTRA.side]], ['play', 70, at.match.bout.id, 'ember']);
    assert.ok(Math.hypot(p.x - x, p.z - z) < 1, 'where she stood');
    assert.equal(room.state.get(STATE.ring).match.waits, null);
    assert.ok(page.got(TELL.bout).some(d => d.kind === 'ring'), 'and the page knows what is going on');
    // The second time she stays away: Bob has won, and she reads it when she is back.
    await page.close();
    await until(() => at.match?.phase === 'over', 6000);
    assert.deepEqual([at.match.winner, at.match.why], ['teal', 'line']);
    await sleep(100);
    const later = await s.client({ cookie: ann.cookie });
    await later.enter('breakers');
    assert.match((await said(later, /match/)).text, /offline for more than 2\.5 seconds, so Bob has won the match/);
  } finally { await stop(); }
});

test('what one reads after a match one was away from is what became of it', { timeout: 60000 }, async () => {
  const { s, room, ann, bob, stop } = await yard(), { alone } = RULES;
  try {
    const { ring, lot } = room.data.arenaRings;
    RULES.alone = 200;
    await ask(ann, 'sign'); await sleep(500); await ask(ann, 'machine');
    await until(() => ring.match);
    ring.match.bout.leave(room.players.get(ann.me.id), 'line');
    assert.match((await said(ann, /offline/)).text, /so the match was stopped\./);
    const cat = await s.client({ name: 'Cat' });
    await cat.enter('breakers');
    for (const c of [bob, cat]) await ask(c, 'sign', { place: 'lot' });
    for (const c of [bob, cat]) await ask(c, 'ready', { place: 'lot' });
    await until(() => lot.match?.phase === 'play', 6000);
    lot.match.bout.leave(room.players.get(bob.me.id), 'line');
    assert.match((await said(bob, /offline/)).text, /so Cat has won the match\./);
  } finally { RULES.alone = alone; await stop(); }
});

test('whoever travels away has left at once, and a name on the list survives a reload', { timeout: 60000 }, async () => {
  const { s, room, ann, bob, stop } = await yard();
  try {
    const { ring } = room.data.arenaRings;
    await ask(ann, 'sign');
    const page = await reload(s, ann);
    assert.deepEqual(ring.list.map(e => e.name), ['Ann']);
    await until(() => !room.state.get(STATE.ring).list[0].away);
    const at = await duel(room, [page, bob]);
    await page.enter('overglass');
    await until(() => at.match.phase === 'over', 1000);
    assert.equal(at.match.why, 'left');
  } finally { await stop(); }
});

test('F5 in the Pit keeps the take; closed for good, half of it is paid and told', { timeout: 60000 }, async () => {
  const { s, room, arena, ann, stop } = await yard({ only: ['core', 'arena', 'economy'] });
  try {
    await ann.request(MSG.pit, { do: 'down' });
    const run = room.data.arenaPit, visit = run.visits.get(ann.me.id);
    visit.take = visit.shown = 40;
    const page = await reload(s, ann);
    assert.ok(page.got(TELL.pit).some(d => d.what === 'take' && d.n === 40 && d.got === 0), 'the new page knows what is in the take');
    assert.equal(run.visits.get(ann.me.id), visit); assert.equal(room.data.arenaPit, run);
    await page.close();
    await until(() => arena.fight.absent.size === 1);
    arena.fight.absent.get(ann.me.id).absent -= 15000;
    await until(() => !run.visits.size);
    const later = await s.client({ cookie: ann.cookie });
    await later.enter('breakers');
    assert.match((await said(later, /Pit/)).text, /20 coins are yours: half of your take/);
  } finally { await stop(); }
});

test('a line that stays broken for too long: the Pit pays and says so, also when there was nothing to pay', { timeout: 60000 }, async () => {
  const { s, room, ann, bob, stop } = await yard({ only: ['core', 'arena', 'economy'] });
  try {
    for (const c of [ann, bob]) await c.request(MSG.pit, { do: 'down' });
    const run = room.data.arenaPit;
    run.visits.get(ann.me.id).take = 40;
    for (const c of [ann, bob]) await c.drop();
    await until(() => [ann, bob].every(c => room.players.get(c.me.id)?._lostAt));
    for (const c of [ann, bob]) room.players.get(c.me.id)._lostAt -= 60000;
    await until(() => !run.visits.size, 5000);
    for (const [c, words] of [[ann, /20 coins are yours: half of your take/], [bob, /offline for too long, so your visit to the Pit is over/]]) {
      const page = await s.client({ cookie: c.cookie });
      await page.enter('breakers');
      assert.match((await said(page, /Pit/)).text, words);
    }
  } finally { await stop(); }
});

test('the server stops in the middle: everybody is told once, stakes and take are there', { timeout: 90000 }, async () => {
  for (const crash of [false, true]) {
    const data = fs.mkdtempSync(path.join(os.tmpdir(), 'ql-away-')), start = () => server({ only: ['core', 'arena', 'economy'], data });
    let s = await start();
    try {
      const [ann, bob, cat] = [await s.client({ name: 'Ann' }), await s.client({ name: 'Bob' }), await s.client({ name: 'Cat' })];
      for (const c of [ann, bob, cat]) await c.enter('breakers');
      const room = s.kernel.rooms.ofUser(ann.me.id), { arenaRings, arenaPit: run } = room.data, balance = c => s.kernel.wallet.balance(c.me.id);
      arenaRings.ring.earned = () => {};                                                    // these names are new, and it is not what is asked here
      const before = [ann, bob, cat].map(balance);
      await duel(room, [ann, bob], 25);
      assert.equal(balance(ann), before[0] - 25);
      await cat.request(MSG.pit, { do: 'down' });
      const visit = run.visits.get(cat.me.id);
      Object.assign(visit, { take: 30, inWave: 1 });
      run.wave = 1; run.phase = 'wave'; run.queue.length = 0; run.clear();
      if (crash) for (const f of [...arenaRings.ring.match.bout.members.values(), ...run.bout.members.values()]) f.bout.leave = () => {};       // nobody tidies up in a crash
      if (crash) { run.bout.close = () => {}; arenaRings.ring.match.cancel = () => {}; }
      await s.stop();
      s = await start();
      for (const [c, words, coins] of [[ann, /middle of your match against Bob\. Nobody has won, and your 25 coins came back/, before[0]], [bob, /match against Ann/, before[1]], [cat, /The 34 coins you had by then are yours/, before[2] + 34]]) {               // 30 in the take and 4 for the wave
        const page = await s.client({ cookie: c.cookie });
        await page.enter('breakers');
        assert.match((await said(page, /The server stopped/)).text, words, crash ? 'after a crash' : 'after a stop');
        assert.equal(s.kernel.wallet.balance(c.me.id), coins);
        const again = await reload(s, page);
        await sleep(150);
        assert.ok(!again.got('notice').some(d => /The server stopped/.test(d.text)), 'once');
      }
    } finally {
      await s.stop();
      fs.rmSync(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    }
  }
});
