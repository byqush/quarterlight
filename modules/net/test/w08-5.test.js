// The numbers of the line and of the server: they are true, they cost nothing while nobody looks, and names stay with the staff. Owner: W08.5.
import assert from 'node:assert/strict';
import net from 'node:net';
import { after, before, test } from 'node:test';
import { play } from '../../../tools/play.mjs';
import { server, sleep } from '../../../tools/testkit.mjs';
import { complaint, createVerdict, largest, wordsOf } from '../client/panel.js';
import { createTraffic, scatter, usual } from '../client/traffic.js';

/** A line that can be made slow: everything passes in order, `delay` ms later, give or take `shake`. */
async function slowLine(target) {
  const line = { delay: 0, shake: 0, url: '', close: null, cut: null }, sockets = new Set();
  const pass = (from, to) => {
    let due = 0;
    from.on('data', data => {
      due = Math.max(due, performance.now() + line.delay + Math.random() * line.shake);
      setTimeout(() => { if (!to.destroyed) to.write(data); }, Math.max(0, due - performance.now()));
    });
    from.on('error', () => {});
    from.on('close', () => { sockets.delete(from); setTimeout(() => to.destroy(), line.delay + line.shake + 20); });
    sockets.add(from);
  };
  const proxy = net.createServer(a => { const b = net.connect(target, '127.0.0.1'); a.setNoDelay(true); b.setNoDelay(true); pass(a, b); pass(b, a); });
  for (let port = 9320 + Math.floor(Math.random() * 300); ; port++) {
    const free = await new Promise(done => { proxy.once('error', () => done(false)); proxy.listen(port, '127.0.0.1', () => done(true)); });
    if (free) { line.url = `http://127.0.0.1:${port}`; break; }
  }
  line.cut = () => { for (const s of [...sockets]) s.destroy(); };
  line.close = () => { line.cut(); return new Promise(done => proxy.close(done)); };
  return line;
}

/** Script time of traffic.js and panel.js, in ms per frame of 60 a second, as the profiler of the browser sees it. */
async function costOf(page, ms) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  await cdp.send('Profiler.start');
  await sleep(ms);
  const { profile } = await cdp.send('Profiler.stop');
  await cdp.detach();
  const kids = new Map(profile.nodes.map(n => [n.id, n])), mine = new Set();
  const mark = (n, inside) => { inside ||= /modules\/net\/client\/(traffic|panel)\.js/.test(n.callFrame.url); if (inside) mine.add(n.id); for (const id of n.children ?? []) mark(kids.get(id), inside); };
  mark(profile.nodes[0], false);                             // with everything they call
  const spent = profile.samples.reduce((sum, id, i) => sum + (mine.has(id) ? profile.timeDeltas[i] : 0), 0) / 1000;
  return spent / (ms / 1000 * 60);
}

// ── the parts that need nobody ────────────────────────────────────────────

const GOOD = { online: true, ping: 30, jitter: 4, late: 0 };

test('the sign comes after five poor seconds, leaves after four good ones, and never blinks', () => {
  const v = createVerdict(), seen = [];
  let now = 0;
  const run = (line, seconds) => { for (let i = 0; i < seconds; i++) { const on = v.step({ ...GOOD, ...line }, now += 1000); if (on !== (seen.at(-1)?.on ?? false)) seen.push({ on, at: now }); } };
  run({}, 5);
  run({ ping: 500 }, 5);
  run({}, 1);
  run({ ping: 500 }, 4);
  assert.deepEqual(seen, [], 'short trouble is nobody\'s business');
  run({ ping: 500 }, 3);
  assert.equal(seen.length, 1);
  for (let i = 0; i < 20; i++) run({ ping: i % 2 ? 330 : 360 }, 1);                  // on the edge
  run({ ping: 300 }, 10);
  assert.equal(seen.length, 1, 'a little better than poor is not well');
  run({ ping: 200 }, 3);
  run({ ping: 500 }, 1);
  assert.equal(seen.length, 1);
  run({}, 6);
  assert.deepEqual(seen.map(s => s.on), [true, false]);
  run({ jitter: 400 }, 7);
  assert.equal(v.step({ ...GOOD, online: false }, now += 1000), false, 'offline has a sign of its own');
  assert.equal(v.step({ ...GOOD, ping: 900 }, now += 1000), false, 'and afterwards it starts from the beginning');
  now += 60000;
  assert.equal(v.step({ ...GOOD, ping: 900 }, now), false, 'a page that slept knows nothing about the line');
});

test('the worst side of the line is what the sign speaks of', () => {
  assert.match(complaint({ ping: 800, jitter: 160, late: 0 }), /slow/);
  assert.match(complaint({ ping: 90, jitter: 200, late: 0 }), /unsteady/);
  assert.match(complaint({ ping: 90, jitter: 10, late: 0.5 }), /unsteady/);
  assert.equal(complaint({ ping: 800, jitter: 160, late: 0 }, true), 'Your connection is slow.', 'no word about others where nobody else is');
  assert.equal(complaint({ ping: 90, jitter: 200, late: 0.5 }, true), '');
});

test('kinds are told in plain words, and the same words count together', () => {
  const titles = { social: 'Chat, friends', build: 'Build tools' }, titleOf = id => (Object.hasOwn(titles, id) ? titles[id] : null);
  assert.deepEqual(['snap', 'chunk', 'player.join', 'prop.update', 'social.say', 33, 66, 200, 'nobody.knows', 'constructor'].map(k => wordsOf(k, titleOf)),
    ['People moving', 'The ground', 'People coming, going', 'Placed things', 'Chat, friends', 'Build tools', 'Voices', 'Other things', 'Other things', 'Other things']);
  const top = largest([{ way: 'in', kind: 'player.join', bytes: 30 }, { way: 'in', kind: 'snap', bytes: 40 }, { way: 'in', kind: 'player.leave', bytes: 20 }, { way: 'out', kind: 'edits', bytes: 5 }, { way: 'in', kind: 'edits', bytes: 6 }], titleOf, 3);
  assert.deepEqual(top, [{ way: 'in', words: 'People coming, going', bytes: 50 }, { way: 'in', words: 'People moving', bytes: 40 }, { way: 'in', words: 'Blocks', bytes: 6 }]);
  assert.deepEqual(largest([], titleOf), []);
});

test('one slow answer is not an unsteady line, many are', () => {
  assert.equal(scatter([20, 21, 22]), null, 'too few to tell');
  assert.deepEqual([usual([20, 900]), usual([20, 900, 22]), usual([20, 20, 20, 700, 710, 705, 20])], [null, 22, 700]);
  assert.ok(scatter([20, 21, 20, 900, 22, 20, 21]) < 3);
  assert.ok(scatter([20, 300, 40, 350, 30, 280, 20]) > 150);
});

test('rates are the growth of the counters, whatever happens to the page', () => {
  const meter = { in: new Map(), out: new Map() }, handlers = {}, line = { online: true, ping: 40, _meter: meter };
  const app = { net: line, bus: { on: (name, fn) => { handlers[name] = fn; } } };
  const traffic = createTraffic({ app, crowd: { stats: () => ({ late: 0.02 }) } }), t0 = performance.now();
  assert.deepEqual([traffic.now().in, traffic.now().out, traffic.now().kinds, traffic.now().grade], [0, 0, [], 'good'], 'before anything was measured');
  const add = (way, kind, frames, bytes) => { const [f, b] = meter[way].get(kind) ?? [0, 0]; meter[way].set(kind, [f + frames, b + bytes]); };
  for (let s = 1; s <= 8; s++) { add('in', 'snap', 20, 8000); add('out', 'pstate', 20, 600); add('in', 'clock', 1, 100); traffic._sample(t0 + s * 1000); }
  let now = traffic.now();
  assert.ok(Math.abs(now.in - 8100) < 1 && Math.abs(now.out - 600) < 1, `${now.in} in, ${now.out} out`);
  assert.deepEqual(now.kinds.map(k => k.kind), ['snap', 'pstate', 'clock']);
  assert.ok(Math.abs(now.kinds[0].frames - 20) < 0.1);
  assert.equal(traffic.history().length, 8);
  // The computer slept for a minute: the same bytes over a longer time, not a burst.
  add('in', 'snap', 20, 8000);
  traffic._sample(t0 + 68000);
  assert.ok(traffic.now().in < 1000);
  // An answer to a question from before the sleep was read a minute late. That says nothing about the line; the questions after it do.
  line._trip = { ms: 59000, at: t0 + 9000 };
  for (let s = 69; s < 71; s++) traffic._sample(t0 + s * 1000);
  assert.deepEqual([traffic.now().ping, traffic.now().jitter, traffic.now().grade], [40, 0, 'good']);
  for (let s = 71; s < 77; s++) { line._trip = { ms: 700, at: t0 + s * 1000 - 700 }; traffic._sample(t0 + s * 1000); }
  assert.equal(traffic.now().ping, 700);
  line.online = false;
  handlers['net:lost']();
  assert.deepEqual([traffic.now().grade, traffic.now().online], ['gone', false], 'known at once, not at the next look');
  for (let s = 77; s < 200; s++) traffic._sample(t0 + s * 1000);
  now = traffic.now();
  assert.deepEqual([now.in, now.out, now.kinds.length], [0, 0, 0]);
  assert.equal(traffic.history().length, 60);
  // Back with another round trip: the old line says nothing about the new one.
  line.online = true;
  line.ping = 300;
  handlers['net:back']();
  traffic._sample(t0 + 201000);
  assert.deepEqual([traffic.now().jitter, traffic.now().grade], [0, 'fair']);
});

// ── the server ────────────────────────────────────────────────────────────

let s;
before(async () => { s = await server({ only: ['core', 'net'] }); });
after(() => s?.stop());

test('guests are told how the server is doing, and only staff who was turned back', async () => {
  const boss = await s.client({ name: 'Olga', password: 'a long secret' }), uma = await s.client({ name: 'Uma', password: 'a long secret' }), gus = await s.client({ name: 'Gus' });
  for (const c of [boss, uma, gus]) await c.enter('overglass');
  const player = s.kernel.rooms.playerOf(gus.me.id);
  for (let i = 0; i < 8; i++) s.kernel.bus.emit('player:refused', { room: player.room, player, why: 'speed' });
  for (const c of [uma, gus]) {
    const h = await c.request('net.health');
    assert.equal('refused' in h, false, c.name);
    assert.doesNotMatch(JSON.stringify(h), /Gus|refused/);
    assert.equal(h.here, 3);
    assert.equal(h.people, s.kernel.users.online().length);
    assert.equal(h.rooms, s.kernel.rooms.all().length);
  }
  const seen = (await boss.request('net.health')).refused;
  assert.deepEqual(seen.map(r => [r.name, r.what, r.count]), [['Gus', 'speed', 8]]);
  s.kernel.users.update(uma.me.id, { role: 'mod' });
  assert.equal((await uma.request('net.health')).refused.length, 1);
  s.kernel.users.update(uma.me.id, { role: 'user' });
  assert.equal('refused' in await uma.request('net.health'), false, 'who is no longer staff is told no longer');
  const tick = s.kernel.metrics.snapshot().timings['server.tick'], health = s.kernel.use('net').health();
  assert.ok(health.tick.p95 >= health.tick.p50 && health.tick.max >= health.tick.p95 && health.tick.max <= tick.max);
  for (const c of [boss, uma, gus]) await c.close();
});

// ── the browser ───────────────────────────────────────────────────────────

test('the panel tells the truth, asks only while it is seen, and the sign stands only over a poor line', { timeout: 600000 }, async t => {
  const line = await slowLine(s.port), k = s.kernel;
  try {
    await play({ server: { url: line.url }, world: 'overglass', name: 'Ann', size: [1280, 720], quality: 0 }, async ({ app, page, key, wait }) => {
      const asked = () => k.net._traffic.in.get('net.health')?.[0] ?? 0, panel = () => app(() => document.querySelector('.net-panel')?.innerText ?? null);
      const sign = () => app(() => document.querySelector('.net-line')?.checkVisibility() ?? false);
      await sleep(2500);
      const none = asked();
      assert.equal(await panel(), null);

      // Everything one side counted, the other has counted too. The clock runs on, so take a moment in which both agree.
      const both = async () => {
        const mine = await app(app => ({ in: [...app.net._meter.in], out: [...app.net._meter.out] })), id = await app(app => app.store.get('me').id);
        return { mine, id };
      };
      const start = { sent: new Map([...k.net._traffic.out].map(([kind, v]) => [kind, v.slice()])), ...await both() };
      await sleep(3000);
      const end = { sent: new Map([...k.net._traffic.out].map(([kind, v]) => [kind, v.slice()])), ...await both() };
      const grown = (a, b, kind) => (new Map(b).get(kind)?.[1] ?? 0) - (new Map(a).get(kind)?.[1] ?? 0);
      for (const kind of ['answer', 'snap', 'state']) {
        const told = grown(start.sent, end.sent, kind), heard = grown(start.mine.in, end.mine.in, kind);
        assert.ok(Math.abs(told - heard) <= 120, `${kind}: the server sent ${told} bytes, the browser counted ${heard}`);
      }
      const { inside, whole } = await app(app => { const n = app.use('net').line(); return { inside: n.kinds.reduce((a, x) => a + (x.way === 'in' ? x.bytes : 0), 0), whole: n.in }; });
      assert.ok(Math.abs(inside - whole) < 1, 'the kinds add up to the whole');

      await sleep(500);
      assert.equal(asked(), none, 'nobody looked, so nobody asked');
      await key('F3');
      await wait(() => /People here/.test(document.querySelector('.net-panel')?.innerText ?? ''));
      await sleep(4600);
      const text = await panel(), now = await app(app => app.use('net').line()), healthNow = k.use('net').health(), cell = label => new RegExp(`${label}\\s*\\n?\\s*([^\\n]+)`).exec(text)?.[1];
      assert.equal(cell('People here'), '1');
      assert.equal(cell('Everybody online'), String(healthNow.people));
      assert.match(cell('There and back'), /^\d+ ms ± \d+$/);
      assert.ok(Math.abs(parseFloat(cell('Coming in')) - now.in / 1000) < 0.6, `${cell('Coming in')} on the panel, ${now.in} measured`);
      assert.ok(parseFloat(cell('Server step')) <= healthNow.tick.max);
      assert.doesNotMatch(text, /Turned back/);
      const twice = asked() - none;
      assert.ok(twice >= 2 && twice <= 5, `asked ${twice} times in about five seconds`);

      // Behind F8 nobody can read it.
      await key('F8');
      await sleep(400);
      const hidden = asked();
      await sleep(3000);
      assert.equal(asked(), hidden);
      await key('F8');
      await sleep(2500);
      assert.ok(asked() > hidden, 'and it goes on when the interface is back');

      // A slow line: nothing for five seconds, then the sign.
      const begin = Date.now(), changes = [];
      const observe = async until => { while (Date.now() < until) { const on = await sign(); if (on !== (changes.at(-1)?.on ?? false)) changes.push({ on, at: Date.now() - begin }); await sleep(100); } };
      line.delay = 420;
      await observe(begin + 14000);
      assert.deepEqual(changes, [], 'the open panel says it already');
      assert.match(await panel(), /Your connection\s+Poor/);
      await key('F3');
      await wait(() => !document.querySelector('.net-panel'));
      await observe(begin + 19000);
      assert.deepEqual(changes.map(c => c.on), [true], JSON.stringify(changes));

      // The line breaks: the offline sign alone.
      line.delay = line.shake = 0;
      line.cut();
      await wait(app => !app.net.online);
      assert.equal(await sign(), false, 'offline is told by another sign');
      await wait(app => app.net.online, 15000);
      const back = Date.now();
      while (Date.now() - back < 3500) { assert.equal(await sign(), false); await sleep(100); }

      const net = await costOf(page, 3000);
      assert.ok(net < 0.05, `closed: ${net.toFixed(3)} ms per frame`);
      await key('F3');
      await wait(() => /People here/.test(document.querySelector('.net-panel')?.innerText ?? ''));
      const open = await costOf(page, 5000);
      assert.ok(open < 0.3, `open: ${open.toFixed(3)} ms per frame`);
      t.diagnostic(`the panel costs ${open.toFixed(3)} ms per frame while it is open, ${net.toFixed(3)} ms while it is closed`);

      const cost = await app(async app => {
        const t0 = performance.now();
        for (let i = 0; i < 200; i++) app.use('net').line();
        return (performance.now() - t0) / 200;
      });
      assert.ok(cost < 0.5, `${cost.toFixed(3)} ms for one answer`);
    });
  } finally { await line.close(); }
});
