// The machines: coins and turns, everybody sees the same run, and whatever goes wrong, machine, camera, feet and keys are free again. Owner: W16.1.
import test from 'node:test';
import assert from 'node:assert/strict';
import { KEY } from '../shared/sim.js';
import { Tape } from '../shared/tape.js';
import { gameOf } from '../shared/games/index.js';
import { PROP, STATE } from '../shared/ids.js';
import { server, sleep } from '../../../tools/testkit.mjs';
import { play } from '../../../tools/play.mjs';

const WORLD = 'tuppenny';
/** A hall with people in it, everybody beside the machine of a game. */
async function hall(t, names, game = 'tram') {
  const s = await server({ only: ['core', 'arcade'] });
  t.after(() => s.stop());
  const { kernel } = s, room = () => kernel.rooms.byWorld(kernel.worlds.bySlug(WORLD).id)[0], people = [];
  for (const name of names) { const c = await s.client({ name }); await c.enter(WORLD); people.push(c); }
  const prop = [...room().props.all(PROP.cabinet), ...room().props.all(PROP.double)].find(p => p.data.game === game);
  const of = name => room().players.get(kernel.users.byName(name).id);
  const stand = (name, away = 1) => of(name).teleport(prop.x + Math.sin(prop.yaw) * away, prop.y, prop.z + Math.cos(prop.yaw) * away);
  names.forEach(name => stand(name));
  const runs = [];
  kernel.bus.on('arcade:run', run => runs.push(run));
  return { s, kernel, room, prop, of, stand, runs, people, state: () => room().state.get(STATE.cabinet(prop.id)) ?? null, id: prop.id };
}
/** Sits down and presses once: the run as the browser knows it then. */
const begins = async (c, id) => { const a = await c.request('arcade.play', { id }); return { ...a, ...await c.request('arcade.start', { id, run: a.run }) }; };
const until = async (what, ms, words) => { const end = Date.now() + ms; while (!what()) { if (Date.now() > end) assert.fail(`not in time: ${words}`); await sleep(25); } };

test('coins: a row on the glass, ten seconds for the first of it, and the last one goes to the end', { timeout: 60000 }, async t => {
  const { people: [ann, bob, cat], id, state, of } = await hall(t, ['Ann', 'Bob', 'Cat']);
  assert.equal((await ann.request('arcade.play', { id })).way, 'play');
  assert.deepEqual(await bob.request('arcade.play', { id }), { way: 'next', place: 1 });
  assert.deepEqual(await bob.request('arcade.play', { id }), { way: 'next', place: 1 }, 'a second press does not lay a second coin');
  assert.deepEqual(await cat.request('arcade.play', { id }), { way: 'next', place: 2 });
  assert.deepEqual(state().next.map(p => p.name), ['Bob', 'Cat']);
  const turn = bob.next('arcade.next'), at = Date.now();
  await ann.request('arcade.leave', { id });
  const offer = await turn;
  assert.equal(offer.game, 'tram'); assert.ok(offer.until - at > 9500 && offer.until - at < 11500, `${offer.until - at} ms`);
  assert.equal(state().phase, 'offer');
  assert.deepEqual(await ann.request('arcade.play', { id }), { way: 'next', place: 3 }, 'whoever has just played goes to the end');
  assert.equal((await cat.request('arcade.play', { id })).way, 'next', 'it is not her turn yet');
  const next = cat.next('arcade.next', null, 14000);                                       // Bob does not come
  await next;
  assert.ok(Date.now() - at > 9500 && Date.now() - at < 12500, 'after ten seconds');
  assert.equal((await cat.request('arcade.play', { id })).way, 'play');
  assert.deepEqual(state().next.map(p => p.name), ['Ann']);
  await ann.request('arcade.leave', { id });
  assert.deepEqual(state().next, [], 'the coin is back in her pocket');
  await ann.request('arcade.play', { id });
  of('Ann').teleport(of('Ann').x, of('Ann').y, of('Ann').z + 18);
  await until(() => state().next.length === 0, 3000, 'whoever walks away takes the coin along');
});

test('a machine waits: no clock runs before the first press, and a run nobody began is no run', { timeout: 60000 }, async t => {
  const { people: [ann, bob], id, state, runs, kernel } = await hall(t, ['Ann', 'Bob']), realNow = kernel.now;
  let ahead = 0;
  kernel.now = () => realNow() + ahead;
  t.after(() => { kernel.now = realNow; });
  const a = await ann.request('arcade.play', { id });
  assert.deepEqual([a.way, a.waits, a.seed], ['play', true, undefined], 'nobody can think the run out while the rules stand there');
  assert.equal((await bob.request('arcade.watch', { id })).run, 0);
  await assert.rejects(ann.request('arcade.keys', { id, run: a.run, upto: 1, keys: [] }), /did not agree/);
  const busy = () => [ann, bob].map(c => kernel.use('core.busy').of(c.me.id));
  assert.deepEqual(busy(), [null, null], 'whoever still reads can be taken along');
  ahead += 26000; await sleep(700);
  ahead += 600000; await sleep(700);
  assert.deepEqual([state().phase, state().waits, runs.length], ['play', true, 0], 'she reads for ten minutes');
  const b = await ann.request('arcade.start', { id, run: a.run });
  assert.ok(Number.isInteger(b.seed)); assert.equal(state().waits, undefined);
  assert.deepEqual(busy(), ['game', null], 'and whoever plays cannot, nor is a watcher held');
  ahead += 1000;
  await ann.request('arcade.keys', { id, run: a.run, upto: 60, keys: [[0, KEY.A]] });
  const over = ann.next('arcade.result');
  await ann.request('arcade.leave', { id });
  assert.equal((await over).counted, runs[0].score > 0, 'the time she read is not held against her');
  assert.deepEqual([runs.length, runs[0].frames, runs[0].counts, busy()[0]], [1, 60, true, null]);
  // Got up without a press: no score, no "Nothing this time".
  await ann.request('arcade.play', { id });
  const none = ann.next('arcade.result');
  await ann.request('arcade.leave', { id });
  assert.equal((await none).unbegun, true);
  assert.equal(runs.length, 1); assert.equal(state(), null);
  // Only a coin on the glass ends the reading, and the reader is told by whom.
  await ann.request('arcade.play', { id });
  await bob.request('arcade.play', { id });
  await sleep(600);
  ahead += 30000; await sleep(600);
  assert.equal(state().waits, true);
  const why = ann.next('arcade.result'), turn = bob.next('arcade.next');
  ahead += 20000;
  assert.match((await why).why, /Bob was waiting/); await turn;
  assert.equal(runs.length, 1);
});

test('a run that waited while the page was out of sight counts, and whoever stays away gets what they had', { timeout: 60000 }, async t => {
  const { people: [ann], id, state, runs, kernel } = await hall(t, ['Ann']), realNow = kernel.now, game = gameOf('tram');
  let ahead = 0;
  kernel.now = () => realNow() + ahead;
  t.after(() => { kernel.now = realNow; });
  async function run(pauses) {
    const a = await begins(ann, id), tape = new Tape(game, a.seed, a.opts), over = ann.next('arcade.result', r => r.run === a.run, 20000);
    let held = 0, sent = 0;
    const plays = async () => {
      for (const goal = tape.frame + 15 * 60; tape.frame < goal && !tape.over;) {
        for (let i = 0; i < 60 && !tape.over; i++) { const keys = game.demo(tape.state, 0) | 0; if (keys !== held) { held = keys; tape.push(0, tape.frame, keys); } tape.step(); }
        ahead += 1000;
        const keys = tape.keys.slice(sent).map(([, f, m]) => [f, m]);
        sent = tape.keys.length;
        await ann.request('arcade.keys', { id, run: a.run, upto: tape.frame, keys });
      }
    };
    await plays();
    for (const ms of pauses) { ahead += ms; await sleep(400); if (state()?.phase === 'play' && !tape.over) await plays(); }
    await ann.request('arcade.leave', { id });
    return over;
  }
  const waited = await run([17000]);
  assert.deepEqual([waited.counted, waited.why], [true, ''], `${waited.score} points`);
  assert.equal(runs[0].counts, true);
  const away = await run([21000]);
  assert.ok(away.counted && away.score > 0);
  assert.match(away.why, /away for 20 seconds.*What you had counts/);
});

test('whoever is asked twice by the same machine and leaves it, leaves it free', { timeout: 30000 }, async t => {
  const { people: [ann, bob], id, state } = await hall(t, ['Ann', 'Bob']);
  await ann.request('arcade.play', { id });
  const b = await ann.request('arcade.play', { id });                                       // the page has forgotten the first answer
  assert.equal((await ann.request('arcade.start', { id, run: b.run })).run, b.run, 'the second run is the one that is on');
  await ann.request('arcade.leave', { id });
  assert.equal(state(), null);
  assert.equal((await bob.request('arcade.play', { id })).way, 'play');
});

test('Night Watch asks: who stands near may come with one key, is asked again after silence, and has peace after "Not now"', { timeout: 60000 }, async t => {
  const { people: [ann, bob, cat], id, state, of, stand, prop } = await hall(t, ['Ann', 'Bob', 'Cat'], 'watch');
  stand('Bob', 9); of('Cat').teleport(prop.x + Math.sin(prop.yaw) * 22, prop.y, prop.z + Math.cos(prop.yaw) * 22);
  const sit = async () => { ann.clear(); bob.clear(); const a = await ann.request('arcade.play', { id }); await sleep(120); return a; };
  await sit();
  const [card] = bob.got('arcade.ring');
  assert.deepEqual([card.key, card.game, card.by, card.seconds], [id, 'watch', 'Ann', 20]);
  assert.equal(cat.got('arcade.ring').length, 0, 'nobody shouts through the whole hall');
  assert.deepEqual(state().asked, ['Bob'], 'and Ann sees who has been asked');
  await assert.rejects(cat.request('arcade.join', { id }), /run out/);
  await until(() => state().asked.length === 0, 21500, 'the card has gone');
  await sleep(1700);
  await ann.request('arcade.leave', { id });
  await sit();
  assert.equal(bob.got('arcade.ring').length, 1, 'whoever let it run out is asked again the next time');
  const begin = [ann.next('arcade.begin'), bob.next('arcade.begin')];
  assert.equal((await bob.request('arcade.join', { id })).way, 'join');
  const [a, b] = await Promise.all(begin);
  assert.equal(a.run, b.run); assert.deepEqual([a.side, b.side], [0, 1]);
  assert.ok(Math.hypot(of('Bob').x - prop.x, of('Bob').z - prop.z) < 2, 'he stands beside her');
  assert.ok(a.startAt - Date.now() > 5000, 'the first time there is time to read');
  await bob.request('arcade.leave', { id }); await ann.request('arcade.leave', { id });
  await sleep(100);
  stand('Bob', 9); of('Cat').teleport(prop.x + Math.sin(prop.yaw) * 8, prop.y, prop.z + Math.cos(prop.yaw) * 8);
  cat.clear();
  await sit();
  assert.equal(cat.got('arcade.ring').length, 1);
  await cat.request('arcade.decline', { id });
  await ann.request('arcade.leave', { id });
  cat.clear();
  await sit();
  assert.equal(cat.got('arcade.ring').length, 0, '"Not now" counts for a while');
});

test('two are asked and one is quicker: the other reads it at once, also when the yes was already on its way', { timeout: 30000 }, async t => {
  const { people: [ann, bob, cat], id, stand } = await hall(t, ['Ann', 'Bob', 'Cat'], 'watch'), words = 'Bob was quicker. Come and watch, or put your coin on the glass.';
  stand('Bob', 6); stand('Cat', 7);
  await ann.request('arcade.play', { id });
  await until(() => cat.got('arcade.ring').length === 1, 3000, 'both are asked');
  cat.clear();
  assert.equal((await bob.request('arcade.join', { id })).way, 'join');
  await until(() => cat.got('arcade.ring').length === 1, 3000, 'her question ends');
  assert.deepEqual(cat.got('arcade.ring')[0], { key: id, off: true, taken: words });
  await assert.rejects(cat.request('arcade.join', { id }), err => err.message === words);
  stand('Cat');
  assert.deepEqual(await cat.request('arcade.play', { id }), { way: 'next', place: 1 }, 'and her coin lies on the glass');
});

test('everybody sees the same run: the tape of a watcher ends in the state of the server', { timeout: 60000 }, async t => {
  const { people: [ann, bob], id, runs } = await hall(t, ['Ann', 'Bob'], 'rings');
  const run = await begins(ann, id), mine = new Tape(gameOf('rings'), run.seed, run.opts), start = Date.now();
  let held = 0, bobs = null, said = 0, keys = [];
  while (!mine.over) {
    for (const now = Math.floor((Date.now() - start) * 60 / 1000); mine.frame < now && !mine.over;) {
      const next = mine.frame > 500 ? 0 : gameOf('rings').demo(mine.state, 0) | 0;           // at some point she lets go
      if (next !== held) { held = next; mine.push(0, mine.frame, held); keys.push([mine.frame, held]); }
      mine.step();
    }
    if (mine.frame - said >= 12 || mine.over) { said = mine.frame; await ann.request('arcade.keys', { id, run: run.run, upto: said, keys: keys.splice(0) }); }
    if (!bobs && mine.frame > 200) {                                                       // he comes in the middle of it
      const a = await bob.request('arcade.watch', { id });
      bobs = new Tape(gameOf(a.game), a.seed, a.opts);
      for (const k of a.keys) bobs.push(...k);
      bobs.from = a.upto;
    }
    await sleep(40);
  }
  await until(() => runs.length, 2000, 'the run is counted');
  for (const d of bob.got('arcade.live')) if (d.upto > bobs.from) for (const k of d.keys) bobs.push(...k);
  bobs.advance(runs[0].frames);
  assert.deepEqual(bobs.state, runs[0].state); assert.deepEqual(mine.state, runs[0].state);
  assert.ok(runs[0].score > 0 && runs[0].score === mine.state.score);
});

test('whatever goes wrong, the machine is free again', { timeout: 60000 }, async t => {
  const h = await hall(t, ['Ann', 'Bob']), { people: [ann, bob], id, state, of, stand, runs, room } = h;
  const { run } = await begins(ann, id);
  await sleep(100); await ann.request('arcade.keys', { id, run, upto: 3, keys: [] });
  await ann.close();                                                                        // the page is closed
  await until(() => state()?.phase !== 'play', 3000, 'a closed page ends the run');
  assert.equal(runs.length, 1);
  assert.equal((await bob.request('arcade.play', { id })).way, 'play', 'the next one can play at once');
  const over = bob.next('arcade.result');
  of('Bob').teleport(of('Bob').x + 9, of('Bob').y, of('Bob').z);
  assert.equal((await over).score, 0, 'whoever is taken away has left');
  stand('Bob');
  await bob.request('arcade.play', { id });
  const again = bob.next('arcade.result');
  room().props.remove(id);
  assert.equal((await again).removed, true);
  assert.equal(state(), null);
  await assert.rejects(bob.request('arcade.play', { id }), /no longer/);
});

test('a cabinet six times as large is played from where a person can stand before it, and no farther', { timeout: 60000 }, async t => {
  const { people: [ann], of, room, runs } = await hall(t, ['Ann']);
  const big = room().props.add({ type: PROP.cabinet, x: 48, y: 8, z: 57, yaw: 0, scale: 6, data: { game: 'tram' } }), to = z => of('Ann').teleport(big.x, big.y, big.z + z), { id } = big;
  to(4.8);
  const { run } = await begins(ann, id);
  await sleep(100); await ann.request('arcade.keys', { id, run, upto: 3, keys: [] });
  to(0.95 * 6);                                                                             // where the page puts her feet
  await sleep(700);
  assert.equal(room().state.get(STATE.cabinet(id))?.phase, 'play');
  assert.equal(runs.length, 0);
  to(5 * 6 + 1);
  await until(() => runs.length === 1, 3000, 'whoever walks away has left this one, too');
  await assert.rejects(ann.request('arcade.play', { id }), /closer/);
});

test('in the browser: the rules wait, a press begins, a friend watches and lays a coin, and every way out frees everything', { timeout: 420000 }, async t => {
  const { s, room, prop, of, stand, runs, state, id, people: [zoe] } = await hall(t, ['Zoe']);
  stand('Zoe', 12);
  await play({ server: s, world: WORLD, name: 'Ann', size: [960, 540], quality: 1, tolerate: /ERR_|Failed to load|WebSocket/ }, async first => {
    const { page, key } = first, bob = await first.second('Bob');
    const look = p => p.page.evaluate(async id => {
      const { probe } = await import(`/modules/arcade/${'client/cabinets.js'}`), { app } = window, copy = x => x && JSON.parse(JSON.stringify(x));
      return { mine: copy(probe.api.playing()), seen: copy(probe.api.watched(id)), open: app.ui.anyOpen(), cinema: app.ui.root.classList.contains('cinema'), label: app.interact.current()?.label ?? '', shown: document.querySelector('.arcade-screen') !== null, card: document.querySelector('.arcade-card:not([hidden])')?.textContent ?? '', there: document.querySelector('.arcade-screen.is-there') !== null, turn: document.querySelector('.arcade-turn.is-turn:not([hidden])')?.textContent ?? '' };
    }, id);
    const wait = async (p, what, ms, words) => { const end = Date.now() + ms; for (;;) { const now = await look(p); if (what(now)) return now; if (Date.now() > end) assert.fail(`${p.name}, not in time: ${words}\n${JSON.stringify(now).slice(0, 600)}`); await sleep(50); } };
    const free = async (words, { still = true } = {}) => {
      const now = await wait(first, n => !n.mine && !n.open && !n.cinema && !n.shown, 4000, words);
      if (still) await until(() => state()?.phase !== 'play', 4000, `${words}: the machine is free`);
      const from = await page.evaluate(() => [window.app.player.x, window.app.player.z]);
      await page.keyboard.down('s'); await sleep(700); await page.keyboard.up('s');
      const to = await page.evaluate(() => [window.app.player.x, window.app.player.z]);
      assert.ok(Math.hypot(to[0] - from[0], to[1] - from[1]) > 0.3, `${words}: the feet are free`);
      return now;
    };
    const press = async p => { await wait(p, n => n.there && /to begin/.test(n.card), 9000, 'the rules'); await p.key(' '); };
    const begin = async () => { stand('Ann', 1.4); await wait(first, n => /^Play/.test(n.label), 8000, 'the prompt'); await key('e'); await press(first); return wait(first, n => n.mine?.frame > 0, 6000, 'the first step'); };

    /** From E to the first step: she presses the key of the game as soon as she sees the glass, and holds it for a moment. */
    const way = async () => {
      stand('Ann', 2.2);
      await wait(first, n => /^Play/.test(n.label), 8000, 'the prompt');
      const { ms, on } = await page.evaluate(async () => {
        const { probe } = await import(`/modules/arcade/${'client/cabinets.js'}`), t0 = performance.now(), key = (type, code, name) => dispatchEvent(new KeyboardEvent(type, { code, key: name, bubbles: true }));
        let down = false;
        key('keydown', 'KeyE', 'e'); setTimeout(() => key('keyup', 'KeyE', 'e'), 60);
        while (!(probe.api.playing()?.frame > 0) && performance.now() - t0 < 12000) {
          if (!down && document.querySelector('.arcade-screen.is-there')) { down = true; key('keydown', 'Space', ' '); }
          await new Promise(r => setTimeout(r, 5));
        }
        const ms = Math.round(performance.now() - t0);
        await new Promise(r => setTimeout(r, 300));
        const { on } = probe.api.playing().state;
        if (down) key('keyup', 'Space', ' ');
        return { ms, on };
      });
      t.diagnostic(`${ms} ms from the key to the first step`);
      return { ms, on };
    };
    // the rules stand until she presses, and whoever comes back to the machine finds them again
    for (const words of ['the rules', 'the rules once more']) {
      stand('Ann', 2.2); await wait(first, n => /^Play/.test(n.label), 8000, 'the prompt'); await key('e');
      await wait(first, n => n.there && /Press \S+ to begin/.test(n.card), 6000, words);
      await sleep(words === 'the rules' ? 9000 : 3000);
      const now = await look(first);
      assert.deepEqual([now.mine?.phase, now.mine?.frame], ['rule', 0], `${words}: nothing has begun by itself`);
      await page.keyboard.press('Escape'); await free(words);
    }
    assert.equal(runs.length, 0);
    // whoever knows the game does not wait for anything: that press counts already
    stand('Bob', 2.2);
    const { ms, on } = await way();
    assert.ok(ms < 3000, `${ms} ms from the key to the first step`);
    assert.equal(on, true, 'the tram drives with the press that has begun the run');

    // Bob watches, lays his coin, and has his turn
    await wait(bob, n => n.seen?.frame > 60, 8000, 'the run on the glass beside her');
    assert.match((await look(bob)).label, /coin on the glass/);
    await bob.key('e');
    await wait(bob, n => /back/.test(n.label), 4000, 'his coin lies there');
    await page.keyboard.down('Space'); await sleep(900); await page.keyboard.up('Space');
    const done = await wait(first, n => n.mine?.phase === 'result', 60000, 'the result'), counted = runs.at(-1);
    assert.deepEqual(done.mine.state, counted.state, 'what she sees is what was counted');
    assert.deepEqual((await wait(bob, n => n.seen?.over, 4000, 'the end on his side')).seen.state, counted.state, 'and what he saw');
    const turn = await wait(bob, n => n.turn, 3000, 'his turn');
    assert.match(turn.turn, /got next/); assert.match(turn.label, /your turn/);
    await bob.key('e'); await press(bob);
    await wait(bob, n => n.mine?.frame > 0, 9000, 'he plays');
    await free('Bob has begun, she is out of his way', { still: false });
    await bob.page.keyboard.press('Escape');
    await until(() => state()?.phase !== 'play', 4000, 'he has got up');

    // Whoever looks at another page comes back to a run that waits for a press, not to one that has gone on.
    const page2 = hidden => page.evaluate(hidden => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden }); document.dispatchEvent(new Event('visibilitychange')); }, hidden);
    await begin(); await page2(true); await sleep(700); await page2(false);
    const { mine: { frame: stood } } = await wait(first, n => /to go on/.test(n.card), 2000, 'the run waits');
    await sleep(2200);
    assert.equal((await look(first)).mine.frame, stood, 'it stands still until she presses');
    await key(' ');
    await wait(first, n => n.mine?.phase === 'play' && n.mine.frame > stood + 20, 3000, 'and goes on');
    await page.keyboard.press('Escape'); await free('another page');

    // every way out
    await begin(); await page.keyboard.press('Escape'); await free('Escape');
    await begin(); await page.reload(); await page.waitForFunction(() => window.QL_READY === true, null, { timeout: 90000 }); await sleep(800); await free('F5');
    await begin(); stand('Ann', 9); await free('taken away');
    const { mine: { run } } = await begin();
    await page.context().setOffline(true); await page.waitForFunction(() => !window.app.net.online, null, { timeout: 15000 });
    await sleep(1200);
    await page.context().setOffline(false); await page.waitForFunction(() => window.app.net.online, null, { timeout: 20000 });
    await sleep(1500);
    const back = await look(first);
    assert.equal(back.mine?.run, run, 'after a short break she plays on');
    const { upto: clock } = await zoe.request('arcade.watch', { id });
    assert.ok(clock > back.mine.frame - 90, `the server has heard the rest: ${clock} of ${back.mine.frame}`);
    await page.keyboard.press('Escape'); await free('a broken line');
    // The server fell over: it has no such run. First somebody who had finished it before, then somebody who had not. Here the question gets another number on its way.
    let asks = 0;
    const off = s.kernel.net.use((ctx, type, data) => { if (type === 'arcade.watch' && data.run && asks) data.run = asks; }), KNOWN = 999999998;
    s.kernel.db.run('INSERT INTO arcade_runs (run, user_id, game, day, score, at, board) VALUES (?, ?, ?, ?, ?, ?, ?)', KNOWN, of('Ann').id, 'tram', '2026-01-01', 1234, 1, 1);
    for (const [no, words] of [[KNOWN, /1,234 points\. The house counted/], [KNOWN + 1, /lost this run .* does not count/]]) {
      await begin();
      asks = no;
      await page.context().setOffline(true); await page.waitForFunction(() => !window.app.net.online, null, { timeout: 15000 });
      await page.context().setOffline(false); await page.waitForFunction(() => window.app.net.online, null, { timeout: 20000 });
      await page.waitForFunction(source => [...document.querySelectorAll('body *')].some(e => !e.children.length && new RegExp(source).test(e.textContent)), words.source, { timeout: 9000 });
      await free('a lost run', { still: false });
      of('Ann').teleport(prop.x + Math.sin(prop.yaw) * 9, prop.y, prop.z + Math.cos(prop.yaw) * 9);        // the server of this test did not fall over: its run ends here
      await until(() => state()?.phase !== 'play', 4000, 'the machine is free');
    }
    off();
    // A giant one asks at eye height.
    const big = room().props.add({ type: prop.type, x: 48, y: 8, z: 57, yaw: 0, scale: 6, data: { game: 'tram' } });
    of('Ann').teleport(48, 8, 57 + 4.6, 0);
    await wait(first, n => /^Play/.test(n.label), 8000, 'the prompt of a giant machine');
    await key('e'); await press(first);
    await wait(first, n => n.mine?.id === big.id && n.mine.frame > 60, 8000, 'a run there');
    await page.keyboard.press('Escape'); await free('a giant machine', { still: false });
    room().props.remove(big.id);
    await begin(); room().props.remove(id); await free('the machine was taken away');
    room().props.add({ type: prop.type, x: prop.x, y: prop.y, z: prop.z, yaw: prop.yaw, data: { game: 'tram' } });
    await sleep(800);
    stand('Ann', 1.4); await wait(first, n => /^Play/.test(n.label), 8000, 'the new machine'); await key('e'); await press(first); await wait(first, n => n.mine?.frame > 0, 6000, 'a run there');
    await page.evaluate(() => { window.app.travel.to('overglass'); });
    await page.waitForFunction(() => window.app.store.get('world')?.slug === 'overglass' && !window.app.travel.busy, null, { timeout: 60000 });
    await sleep(1200); await free('the world was left', { still: false });
    assert.ok(!Object.entries(room().state.all()).some(([name, v]) => name.startsWith('arcade.cab.') && v?.phase === 'play'), 'no run stays behind');
  });
});
