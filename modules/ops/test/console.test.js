// The control room: who may ask, what is said to everybody, the restart, and a panel that no broken tab can harm. Owner: W20.3.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, test } from 'node:test';
import { server, sleep } from '../../../tools/testkit.mjs';
import { play } from '../../../tools/play.mjs';
import { deskOf, takeWish, writeJson } from '../server/files.js';
import { MSG } from '../shared/ids.js';
import { MEASURES, WINDOW_MS, curve, grown, judge, recall, remember, sampleOf, troubleOf, valueOf } from '../client/console-pages.js';

const launcher = (s, more = {}) => writeJson(deskOf(s.dataDir).launcher, { v: 1, pid: process.pid, at: Date.now(), started: Date.now(), open: false, port: s.port, crashes: [], ...more });
const alone = s => fs.rmSync(deskOf(s.dataDir).launcher, { force: true });
const heard = (c, type) => { const got = []; const add = c._receive.bind(c); c._receive = (t, d) => { if (t === type) got.push(d); add(t, d); }; return got; };

let s, olga, mod, uma, gus;
before(async () => {
  s = await server({ only: ['ops', 'accounts', 'social'] });
  olga = await s.client({ name: 'Olga', password: 'a long secret' });          // the first account runs the server
  mod = await s.client({ name: 'Mona', password: 'a long secret' });
  uma = await s.client({ name: 'Uma', password: 'a long secret' });
  gus = await s.client({ name: 'Gus' });
  s.kernel.users.update(mod.me.id, { role: 'mod' });
  for (const c of [olga, mod, uma, gus]) await c.enter('overglass');
});
after(() => s?.stop());

test('only an admin is answered, and a refusal changes nothing', async () => {
  launcher(s);
  const told = heard(olga, MSG.closing), asks = [[MSG.now, {}], [MSG.say, { text: 'I run this place now.' }], [MSG.restart, { seconds: 0 }], [MSG.stay, {}]];
  assert.deepEqual(['admin', 'mod', 'user', 'guest'], [olga, mod, uma, gus].map(c => s.kernel.users.get(c.me.id).role));
  for (const c of [mod, uma, gus]) {
    for (const [type, data] of asks) await assert.rejects(c.request(type, data), /not allowed|Add a password/, `${c.name} ${type}`);
    await assert.rejects(c.http('GET', '/api/ops/log'), e => e.status === 403);
  }
  assert.equal((await s.http('GET', '/api/ops/log')).status, 401, 'nor somebody without a name');
  await sleep(80);
  assert.equal(told.length, 0);
  assert.equal(takeWish(s.dataDir), null);
  alone(s);
});

test('Now names rooms, people and numbers, and what is broken is unknown', async () => {
  const ops = s.kernel.use('ops');
  const offs = [ops.stat('Lamps lit', () => 12), ops.stat('Mood', () => ' calm \n night '), ops.stat('Broken', () => { throw new Error('no bulb'); }), ops.stat('Stuck', () => new Promise(() => {})), ops.stat('Odd', () => NaN), ops.stat('Later', async () => 3)];
  const t0 = performance.now(), now = await olga.request(MSG.now);
  assert.ok(performance.now() - t0 < 2000, 'a number that stalls holds nobody up');
  const value = name => now.numbers.find(n => n.name === name)?.value;
  assert.deepEqual(['Lamps lit', 'Mood', 'Broken', 'Stuck', 'Odd', 'Later'].map(value), [12, 'calm night', null, null, null, 3]);
  assert.equal(now.online, 4);
  assert.deepEqual(now.rooms.map(r => [r.slug, r.players, r.instance]), [['overglass', 4, 'main']]);
  assert.equal(now.launcher, false);
  assert.deepEqual(now.crashes, []);
  assert.equal(now.closing, null);
  assert.ok(now.uptime >= 0);
  offs.forEach(off => off());
  await sleep(1100);
  assert.equal((await olga.request(MSG.now)).numbers.some(n => n.name === 'Lamps lit'), false);
});

test('a slow number is asked once a minute, not at every look', async () => {
  let asked = 0;
  const off = s.kernel.use('ops').stat('Slow', () => { asked++; const t = performance.now(); while (performance.now() - t < 12); return 5; });
  await sleep(1100);
  await olga.request(MSG.now); await sleep(1100);
  assert.equal((await olga.request(MSG.now)).numbers.find(n => n.name === 'Slow').value, 5);
  assert.equal(asked, 1);
  off();
});

test('Say reaches everybody once as a sign and once as a line, cleaned, with the name of who said it', async () => {
  const all = [olga, mod, uma, gus], lines = all.map(c => heard(c, 'social.line')), signs = all.map(c => heard(c, MSG.said));
  assert.equal((await olga.request(MSG.say, { text: '  The   shit lift\n is stuck.  ' })).heard, 4);
  await sleep(120);
  for (const got of lines) {
    assert.equal(got.length, 1);
    assert.match(got[0].text, /^Olga, who runs this place: The s\*+ lift is stuck\.$/);
  }
  for (const got of signs) {
    assert.equal(got.length, 1);
    assert.deepEqual([got[0].id, got[0].by], [olga.me.id, 'Olga']);
    assert.match(got[0].text, /^The s\*+ lift is stuck\.$/);
  }
  await assert.rejects(olga.request(MSG.say, { text: '   ' }), /empty/);
  await assert.rejects(olga.request(MSG.say, { text: 'x'.repeat(201) }));
});

test('whoever is cut off for a moment misses neither the sentence nor the seconds; somebody new is told only the seconds', async () => {
  launcher(s);
  try {
    await gus.drop();
    await olga.request(MSG.say, { text: 'Supper at eight.' });
    await olga.request(MSG.close, { seconds: 60 });
    const said = heard(gus, MSG.said), closing = heard(gus, MSG.closing);
    await gus.reconnect();
    await sleep(300);
    assert.equal(said.at(-1)?.text, 'Supper at eight.');
    assert.equal(closing.at(-1)?.over, true);
    const zoe = await s.client({ name: 'Zoe' }), news = [heard(zoe, MSG.said), heard(zoe, MSG.closing)];
    await zoe.enter('overglass');
    await sleep(100);
    assert.deepEqual([news[0].length, news[1].at(-1)?.over], [0, true]);
    await zoe.close();
  } finally { await olga.request(MSG.stay); alone(s); }
});

test('without the chat a sentence arrives all the same', async () => {
  const small = await server({ only: ['ops'], port: 9402 });
  try {
    const ann = await small.client({ name: 'Ann', password: 'a long secret' }), bob = await small.client({ name: 'Bob' });
    await ann.enter('overglass'); await bob.enter('overglass');
    const got = [heard(ann, MSG.said), heard(bob, MSG.said)];
    await ann.request(MSG.say, { text: 'Hello all.' });
    await sleep(100);
    for (const g of got) assert.deepEqual(g.map(d => d.text), ['Hello all.']);
  } finally { await small.stop(); }
});

test('while worlds cannot be saved nobody restarts them away, and the control room says why', async () => {
  launcher(s);
  const { rooms } = s.kernel, real = Object.getOwnPropertyDescriptor(rooms, '_trouble');
  const trouble = on => Object.defineProperty(rooms, '_trouble', on ? { get: () => ({ why: 'full', worlds: 1 }), configurable: true } : real);
  assert.equal((await olga.request(MSG.now)).saving, null);
  try {
    trouble(true);
    assert.deepEqual((await olga.request(MSG.now)).saving, { why: 'full', worlds: 1 });
    await assert.rejects(olga.request(MSG.restart, { seconds: 0 }), /cannot save right now[\s\S]*Make room/);
    trouble(false);
    const told = heard(gus, MSG.closing), notes = heard(olga, 'notice');
    await olga.request(MSG.restart, { seconds: 1 });
    trouble(true);                                           // it begins while the seconds run
    await sleep(1200);
    assert.equal(told.at(-1).at, null, 'the lights stay on');
    assert.match(notes.at(-1).text, /So it keeps running/);
    assert.equal(takeWish(s.dataDir), null);
  } finally { trouble(false); alone(s); }
});

test('Restart is announced, counts down, can be taken back, and needs the launcher', async () => {
  alone(s);
  await assert.rejects(olga.request(MSG.restart, { seconds: 5 }), /START\.bat/);
  launcher(s);
  const told = heard(gus, MSG.closing), { at } = await olga.request(MSG.restart, { seconds: 60 });
  assert.ok(Math.abs(at - s.kernel.now() - 60000) < 1500);
  assert.equal((await olga.request(MSG.now)).closing, at);
  await assert.rejects(olga.request(MSG.restart, { seconds: 5 }), /announced already/);
  await olga.request(MSG.stay);
  await sleep(60);
  assert.deepEqual(told.map(d => d.at), [at, null]);
  assert.equal((await olga.request(MSG.now)).closing, null);
  assert.equal(takeWish(s.dataDir), null);

  await olga.request(MSG.restart, { seconds: 0 });
  await sleep(80);
  await assert.rejects(olga.request(MSG.stay), /Too late/);
  assert.equal(takeWish(s.dataDir).do, 'restart');
  await assert.rejects(olga.request(MSG.restart, { seconds: 301 }));
});

test('Close for tonight is announced as the end, can be taken back, and asks the launcher not for a restart', async () => {
  for (let i = 0; i < 20 && (await olga.request(MSG.now)).closing !== null; i++) await sleep(1000);      // the restart above, which no launcher answered
  alone(s);
  await assert.rejects(olga.request(MSG.close, { seconds: 5 }), /START\.bat/);
  launcher(s);
  await assert.rejects(uma.request(MSG.close, { seconds: 0 }), /not allowed/);
  const told = heard(gus, MSG.closing);
  await olga.request(MSG.close, { seconds: 60 });
  await assert.rejects(olga.request(MSG.restart, { seconds: 5 }), /closes/);
  await olga.request(MSG.stay);
  await sleep(60);
  assert.deepEqual(told.map(d => [d.at === null, d.over, d.why]), [[false, true, 'Olga closes Quarterlight for tonight.'], [true, false, '']]);
  assert.equal(takeWish(s.dataDir), null);

  await olga.request(MSG.close, { seconds: 0 });
  await sleep(80);
  await assert.rejects(olga.request(MSG.stay), /closing already/);
  assert.equal(takeWish(s.dataDir).do, 'close');
});

test('falls and the end of the log are told as they were written', async () => {
  const { log } = deskOf(s.dataDir), long = Array.from({ length: 900 }, (_, i) => `21:04:11  race      \u001b[33mwarn  \u001b[0mline ${i} <b>bold</b>`);
  assert.deepEqual(await olga.http('GET', '/api/ops/log'), { at: null, lines: [] });
  fs.writeFileSync(log, `${long.join('\n')}\n`);
  const tail = await olga.http('GET', '/api/ops/log');
  assert.equal(tail.lines.length, 120);
  assert.equal(tail.lines.at(-1), '21:04:11  race      warn  line 899 <b>bold</b>');
  launcher(s, { crashes: [{ at: Date.now() - 5000, code: 1, tail: 'out of lamps' }] });
  const now = await olga.request(MSG.now);
  assert.equal(now.launcher, true);
  assert.equal(now.crashes[0].tail, 'out of lamps');
});

test('the sentence at the top names the worst thing', () => {
  const metrics = (more = {}) => ({ uptime: 100, online: 2, memory: { rss: 9e7 }, counters: { 'net.bytesOut': 1000, ...more.counters }, timings: { 'server.tick': { p95: more.step ?? 0.4 } }, modules: more.modules ?? [{ id: 'race', title: 'Racing', on: true, errors: 0 }] });
  const now = { online: 2, rooms: [], crashes: [], launcher: true }, clock = Date.now();
  const verdict = (m, n = now) => { const trace = []; remember(trace, sampleOf(n, metrics(), 0)); if (m || n) remember(trace, sampleOf(n, m, 2000)); return judge({ now: n, metrics: m, trace, clock }); };
  assert.equal(judge({ trace: [], clock }).tone, 'wait');
  assert.deepEqual([verdict(metrics()).tone, verdict(metrics()).text], ['good', 'All is well. 2 people are here, and the server has room to spare.']);
  /** What it says after so many seconds with steps of this length, looked at every two seconds; gap: in the middle nobody looked for a while. */
  const after = (seconds, step, gap = 0) => { const trace = [], m = metrics({ step }); remember(trace, sampleOf(now, metrics(), 0)); for (let t = 2; t <= seconds + 2; t += 2) remember(trace, sampleOf(now, m, (t + (t > seconds / 2 ? gap : 0)) * 1000)); return judge({ now, metrics: m, trace, clock }).tone; };
  assert.deepEqual([after(0, 6), after(26, 6), after(26, 30)], ['good', 'good', 'good'], 'a moment is no news');
  assert.deepEqual([after(30, 6), after(30, 30)], ['warn', 'bad']);
  assert.equal(after(30, 6, 60), 'good', 'what nobody saw is not held against it');
  const off = verdict(metrics({ step: 6, modules: [{ id: 'race', title: 'Racing', on: false, reason: 'x', errors: 9 }] }));
  assert.equal(off.tone, 'bad');
  assert.match(off.text, /^Racing is switched off/);
  assert.equal(off.trouble, true);
  assert.match(verdict(metrics(), { ...now, crashes: [{ at: clock - 1000 }, { at: clock - 2000 }, { at: clock - 9e6 }] }).text, /2 times/);
  assert.match(verdict(metrics({ counters: { errors: 2 } })).text, /2 errors in the last minute/);
  assert.equal(verdict(metrics({ counters: { 'server.lateTicks': 1 } })).tone, 'good', 'once, when somebody arrives, is no news');
  assert.match(verdict(metrics({ counters: { 'server.lateTicks': 3 } })).text, /stood still for a moment, 3 times/);
  assert.equal(verdict(null).tone, 'warn');
  const unsaved = verdict(metrics(), { ...now, saving: { why: 'full', worlds: 1 } });
  assert.deepEqual([unsaved.tone, unsaved.text], ['bad', 'One world cannot be saved. The disk is full: make room on it. Leave the server running until it saves again.']);
});

test('rates come from differences, never from a first look or across a restart', () => {
  const at = (t, out, uptime = t / 1000 + 50) => sampleOf({ online: 2 }, { uptime, online: 2, counters: { 'net.bytesOut': out } }, t), trace = [];
  assert.equal(remember(trace, at(0, 5000)).traffic, null);
  assert.equal(remember(trace, at(2000, 9000)).traffic, 1000);
  assert.equal(remember(trace, at(30000, 99000)).traffic, null, 'nobody looked in between');
  assert.equal(remember(trace, at(32000, 10, 1)).traffic, null);
  assert.equal(trace.length, 1, 'the server is a new one');
  remember(trace, at(32000 + WINDOW_MS + 1, 20, 400));
  assert.equal(trace.length, 1, 'what is older than the curve is forgotten');
  assert.equal(grown([{ t: 0, errors: 1 }, { t: 1000, errors: null }, { t: 2000, errors: 4 }], 'errors'), 3);

  const c = curve([{ t: 0, step: 1 }, { t: 2000, step: 2 }, { t: 60000, step: 8 }, { t: 62000, step: null }], MEASURES[0], 300, 100, 62000);
  assert.equal(c.points.length, 3);
  assert.equal(c.line.match(/M/g).length, 2, 'a gap is not bridged');
  assert.ok(c.points.every(p => p.y >= 0 && p.y <= 100));
});

test('whoever looks for the first time sees what was before', async () => {
  const first = await olga.request(MSG.now, { past: true }), later = await olga.request(MSG.now, {});
  assert.equal('past' in later, false, 'only when asked for');
  assert.ok(Array.isArray(first.past) && first.past.length <= 60);
  const look = (ago, bytes) => ({ ago, uptime: 100 - ago / 1000, online: 2, memory: 5e7, counters: { 'net.bytesOut': bytes }, timings: {} }), trace = [{ t: 1 }];
  recall(trace, [look(10000, 1000), look(5000, 2000)], 60000);
  assert.deepEqual(trace.map(x => x.t), [50000, 55000], 'what stood there before is replaced');
  recall(trace, undefined, 60000);
  assert.deepEqual(trace, []);
});

test('numbers and troubles of this browser are read with care', () => {
  assert.deepEqual([() => 7, () => 'x', () => { throw new Error('no'); }, () => new Promise(() => {}), () => ({}), () => NaN].map(valueOf), [7, 'x', null, null, null, null]);
  const t = troubleOf({ crashes: [{ at: 1 }, { at: 2 }] }, { counters: { errors: 5, 'client.errors': 1 }, modules: [{ on: true, errors: 3 }, { on: false, errors: 1 }] });
  assert.deepEqual([t.off.length, t.erring.length, t.kernel, t.browsers, t.crashes[0].at], [1, 1, 1, 1, 2]);
});

test('the panel: keyboard, a broken tab, silence when nobody looks, and the end with the role', { timeout: 120000 }, async () => {
  alone(s);
  for (let i = 0; i < 20 && (await olga.request(MSG.now)).closing !== null; i++) await sleep(1000);      // the restart above, which no launcher answered
  await play({ server: s, world: 'overglass', name: 'Ann', quality: 0, size: [1280, 800], tolerate: /of the control room|no bulb/ }, async ({ page, app, wait, key }) => {
    const id = await app(app => app.store.get('me').id), panel = page.locator('#panel-ops-console'), selected = () => panel.locator('[role=tab][aria-selected=true]').first().innerText();
    const looks = () => s.kernel.metrics.snapshot().timings[`net.${MSG.now}`]?.count ?? 0;
    const entry = async () => { await key('Escape'); await page.locator('#panel-menu').waitFor(); return page.getByRole('button', { name: 'Control room' }); };
    assert.equal(await (await entry()).count(), 0, 'a guest does not see it');
    await key('Escape');

    await app(app => app.http.post('/api/claim', { password: 'a long secret' }));      // only people with a password get a role
    s.kernel.users.update(id, { role: 'admin' });
    await wait(app => app.store.get('me').role === 'admin');
    await app(app => {
      const ops = app.use('ops');
      window.ended = 0;
      ops.tab({ id: 'test.good', title: 'Good', order: 91, mount(el) { el.append('It works.'); return () => { window.ended++; throw new Error('no bulb'); }; } });
      ops.tab({ id: 'test.bad', title: 'Bad', order: 90, mount(el) { el.append('half a page'); throw new Error('no bulb'); } });
      ops.stat('Bad number', () => { throw new Error('no bulb'); });
      ops.stat('Good number', () => 41);
    });
    await sleep(2300);
    const quiet = looks();
    await sleep(2300);
    assert.equal(looks(), quiet, 'nothing is asked while the panel is closed');

    await (await entry()).click();
    await panel.locator('.ops-console-verdict[data-tone=good], .ops-console-verdict[data-tone=warn]').first().waitFor();
    assert.ok(looks() > quiet);
    assert.match(await panel.innerText(), /Good number\s+41/);
    assert.match(await panel.innerText(), /Bad number\s+–/);
    assert.match(await panel.innerText(), /START\.bat does both, and the server was started without it/);
    for (const name of ['Restart', 'Close for tonight']) assert.equal(await panel.getByRole('button', { name }).isDisabled(), true);

    await panel.locator('[role=tab]').first().focus();
    await key('End');
    assert.equal(await selected(), 'Good');
    const away = looks();
    await key('ArrowLeft');
    assert.equal(await selected(), 'Bad');
    assert.equal(await app(() => window.ended), 1);
    assert.match(await panel.innerText(), /"Bad" broke while it opened/);
    assert.doesNotMatch(await panel.innerText(), /half a page/);
    await sleep(2500);
    assert.equal(looks(), away, 'nothing is asked while another tab is open');
    await key('Home');
    assert.equal(await selected(), 'Now');
    await wait(() => document.querySelector('.ops-console-tile b')?.textContent !== '–');

    fs.mkdirSync(deskOf(s.dataDir).dir, { recursive: true });
    fs.writeFileSync(deskOf(s.dataDir).log, '21:04:11  kernel    warn  one tick in Studio took 31 ms\n');
    await panel.getByRole('tab', { name: 'Trouble' }).click();
    await panel.getByText('Lines marked warn are notes').waitFor({ timeout: 6000 });

    s.kernel.users.update(id, { role: 'user' });
    await panel.waitFor({ state: 'detached', timeout: 4000 });
  });
});
