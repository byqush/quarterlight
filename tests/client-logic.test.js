// The parts of the browser kernel that need no browser: storage, connection, clock, movement between snapshots, modules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Bus } from '../shared/bus.js';
import { Registries } from '../shared/registry.js';
import { OP, encodeEdits, encodePState, encodeSnap } from '../shared/protocol.js';
import { createStore } from '../client/kernel/store.js';
import { createSettings, fit } from '../client/kernel/settings.js';
import { createHttp } from '../client/kernel/http.js';
import { Clock, HOLD, createNet } from '../client/kernel/net.js';
import { DELAY, Track, playhead, stride } from '../client/kernel/players.js';
import { score } from '../client/kernel/interact.js';
import { firstVisit, patchWorld } from '../client/kernel/travel.js';
import { readParams } from '../client/kernel/app.js';
import { createModules } from '../client/kernel/modules.js';
import { propBoxes, propPoint } from '../client/kernel/props.js';
import { bevelBox } from '../client/kernel/prop-kit.js';

const sleep = ms => new Promise(done => setTimeout(done, ms));
const quiet = { info() {}, warn() {}, error() {}, debug() {}, child: () => quiet };
const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); } }; };
const near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, `${a} is not within ${by} of ${b}`);

// ── store and settings ────────────────────────────────────────────────────
test('store tells watchers about changes and only about changes', () => {
  const store = createStore(), seen = [];
  store.set('coins', 5);
  const off = store.on('coins', (v, old) => seen.push([v, old]), true);
  store.set('coins', 5);
  store.set('coins', 8);
  off();
  store.set('coins', 9);
  assert.deepEqual(seen, [[5, undefined], [8, 5]]);
  assert.equal(store.get('nothing', 'here'), 'here');
  const list = [];
  let told = 0;
  store.on('items', () => told++);
  store.set('items', list);
  store.set('items', list);
  assert.equal(told, 2, 'an object may have changed inside');
});

test('settings correct values that do not fit', () => {
  const range = { type: 'range', default: 0.5, min: 0, max: 1, step: 0.1 };
  assert.equal(fit(range, 7), 1);
  assert.equal(fit(range, 0.34), 0.3);
  assert.equal(fit(range, 'loud'), 0.5);
  assert.equal(fit({ type: 'toggle', default: true }, 'no'), true);
  assert.equal(fit({ type: 'choice', default: 'a', options: [{ value: 'a' }, { value: 'b' }] }, 'c'), 'a');
});

test('settings are saved, survive damage and announce changes', async () => {
  const storage = memory(), def = { label: 'X', group: 'G', type: 'range', default: 0.5, min: 0, max: 1 };
  const one = createSettings({ log: quiet }, storage), seen = [];
  one.define('x', def);
  one.on('x', v => seen.push(v), true);
  one.set('x', 0.8);
  one.set('x', 0.8);
  assert.deepEqual(seen, [0.5, 0.8]);
  await sleep(260);
  const two = createSettings({ log: quiet }, storage);
  two.define('x', def);
  assert.equal(two.get('x'), 0.8);
  assert.deepEqual(two.all().map(s => [s.key, s.value]), [['x', 0.8]]);
  storage.setItem('ql.settings', '{broken');
  const three = createSettings({ log: quiet }, storage);
  three.define('x', def);
  assert.equal(three.get('x'), 0.5);
  assert.throws(() => three.define('x', def), /already defined/);
});

// ── http ──────────────────────────────────────────────────────────────────
test('http turns every failure into a sentence', async () => {
  const reply = (status, text) => async () => ({ ok: status < 400, status, text: async () => text });
  assert.deepEqual(await createHttp({}, reply(200, '{"me":1}')).get('/x'), { me: 1 });
  await assert.rejects(createHttp({}, reply(400, '{"error":"That name is taken."}')).post('/x'), { message: 'That name is taken.', status: 400 });
  await assert.rejects(createHttp({}, reply(502, '<html>')).get('/x'), /stumbled/);
  await assert.rejects(createHttp({}, async () => { throw new TypeError('Failed to fetch'); }).get('/x'), /cannot be reached/);
});

// ── the clock ─────────────────────────────────────────────────────────────
test('the clock trusts the quickest answers and never runs backwards', () => {
  let t = 1000;
  const clock = new Clock(() => t), ahead = 50000;
  clock.guess(t + ahead - 30);
  for (const [out, back] of [[10, 10], [10, 90], [12, 8], [9, 11]]) { const sent = t; t += out; const server = t + ahead; t += back; clock.sample(sent, server); }
  near(clock.now(), t + ahead, 6);
  let last = clock.now();
  clock.target -= 40;
  for (let i = 0; i < 200; i++) { t += 16; const now = clock.now(); assert.ok(now > last); last = now; }
  near(clock.now(), t + clock.target, 0.01);
  clock.target += 5000;
  t += 1;
  near(clock.now(), t + clock.target, 0.01);
});

// ── the socket ────────────────────────────────────────────────────────────
class FakeSocket {
  static all = [];
  constructor() { this.readyState = 0; this.sent = []; FakeSocket.all.push(this); }
  send(data) { this.sent.push(data); if (typeof data === 'string') { const m = JSON.parse(data); if (m.t === 'clock') this.say({ r: m.r, d: { c: m.d.c, s: Date.now() } }); } }
  open(d = {}) { this.readyState = 1; this.say({ t: 'hello', d: { now: Date.now(), me: { id: 'u1', name: 'Ann' }, coins: 5, items: [], ...d } }); }
  say(m) { this.onmessage({ data: m instanceof ArrayBuffer ? m : JSON.stringify(m) }); }
  drop() { this.readyState = 3; this.onclose?.({}); }
  close() { this.readyState = 3; }
  messages() { return this.sent.filter(s => typeof s === 'string').map(s => JSON.parse(s)).filter(m => m.t !== 'clock'); }
}
function netApp(travel = null) {
  FakeSocket.all = [];
  const app = { log: quiet, bus: new Bus(), store: createStore(), owner: null, travel, reports: [], halted: null, http: { get: async () => ({ me: {} }) } };
  app._report = (owner, err) => app.reports.push([owner, err.message]);
  app._halt = title => { app.halted = title; };
  app.net = createNet(app, { Socket: FakeSocket, url: 'ws://test/ws' });
  return app;
}
const lastSocket = () => FakeSocket.all.at(-1);
async function until(fn, ms = 3000) { const end = Date.now() + ms; while (!fn()) { if (Date.now() > end) throw new Error('waited too long'); await sleep(5); } }

test('net: greeting, requests, readable errors, isolated handlers', async t => {
  const app = netApp(), { net } = app;
  t.after(() => net._stop());
  const connected = net._connect();
  lastSocket().open();
  await connected;
  assert.equal(net.online, true);
  assert.equal(app.store.get('coins'), 5);
  const good = net.request('a.b', { x: 1 }), bad = net.request('a.c');
  const [m1, m2] = lastSocket().messages();
  assert.deepEqual([m1.t, m1.d], ['a.b', { x: 1 }]);
  lastSocket().say({ r: m1.r, d: { ok: 1 } });
  lastSocket().say({ r: m2.r, e: 'Not today.' });
  assert.deepEqual(await good, { ok: 1 });
  await assert.rejects(bad, /Not today/);
  await assert.rejects(net.request('slow', {}, { timeout: 20 }), /did not answer/);
  const seen = [];
  app.owner = 'race';
  net.on('race.go', () => { throw new Error('oops'); });
  app.owner = null;
  net.on('race.go', d => seen.push(d));
  lastSocket().say({ t: 'race.go', d: { n: 1 } });
  assert.deepEqual(seen, [{ n: 1 }]);
  assert.deepEqual(app.reports, [['race', 'oops']]);
  let got = null;
  net.binary(40, v => { got = v.getUint8(1); });
  lastSocket().say(Uint8Array.from([40, 7]).buffer);
  assert.equal(got, 7);
  lastSocket().say({ t: 'wallet', d: { balance: 12 } });
  assert.equal(app.store.get('coins'), 12);
});

test('net: after a loss it returns, resumes the room first, then sends what was waiting', async t => {
  const order = [], app = netApp({ _resume: async () => { order.push('resume'); } }), { net } = app;
  t.after(() => net._stop());
  const connected = net._connect();
  lastSocket().open();
  await connected;
  for (const e of ['net:lost', 'net:back']) app.bus.on(e, () => order.push(e));
  const first = lastSocket(), flying = net.request('shop.buy');
  first.drop();
  await assert.rejects(flying, /connection was lost/, 'it may have been carried out, so it is not repeated');
  assert.equal(net.online, false);
  net.send('chat.say', { text: 'hi' });
  const waiting = net.request('me.update', { bio: 'x' });
  net.sendBinary(encodeEdits(1, 0, [1, 2, 3, 4]));
  net.sendBinary(encodePState(1, 0, { x: 0, y: 0, z: 0 }));
  await until(() => FakeSocket.all.length === 2);
  const second = lastSocket();
  second.open();
  await until(() => order.includes('net:back'));
  assert.deepEqual(order, ['net:lost', 'resume', 'net:back']);
  assert.deepEqual(second.messages().map(m => m.t), ['chat.say', 'me.update']);
  const binary = second.sent.filter(s => typeof s !== 'string');
  assert.equal(binary.length, 1, 'edits are kept, old positions are not');
  assert.equal(new Uint8Array(binary[0])[0], OP.EDITS);
  second.say({ r: second.messages()[1].r, d: { me: 1 } });
  assert.deepEqual(await waiting, { me: 1 });
});

test('net: frames of the next world wait in order', async t => {
  const app = netApp(), { net } = app, seen = [];
  t.after(() => net._stop());
  const connected = net._connect();
  lastSocket().open();
  await connected;
  net.on('prop.add', () => seen.push('prop.add'));
  net.on('race.board', () => seen.push('race.board'));
  net.binary(OP.SNAP, () => seen.push('snap'));
  net._hold(HOLD.ALL);
  lastSocket().say({ t: 'race.board', d: {} });
  lastSocket().say({ t: 'prop.add', d: {} });
  lastSocket().say(encodeSnap(1, [], []));
  lastSocket().say({ t: 'wallet', d: { balance: 1 } });
  assert.deepEqual(seen, []);
  assert.equal(app.store.get('coins'), 1, 'the purse does not travel');
  net._hold(HOLD.MODULES);
  assert.deepEqual(seen, ['prop.add', 'snap']);
  net._hold(HOLD.NONE);
  assert.deepEqual(seen, ['prop.add', 'snap', 'race.board']);
});

test('net: a kicked page stays away', async () => {
  const app = netApp(), { net } = app, connected = net._connect();
  lastSocket().open();
  await connected;
  lastSocket().say({ t: 'kicked', d: { reason: 'Another tab.' } });
  assert.match(app.halted, /WITHOUT THIS PAGE/);
  await sleep(300);
  assert.equal(FakeSocket.all.length, 1);
  await assert.rejects(net.request('x'), /no longer connected/);
});

// ── movement between snapshots ────────────────────────────────────────────
const out = () => ({ x: 0, y: 0, z: 0 });
test('track: halfway between two reports is halfway', () => {
  const track = new Track(), o = out();
  track.push(1000, { x: 0, y: 0, z: 0, vx: 10, yaw: 3.1 });
  track.push(1050, { x: 0.5, y: 0, z: 0, vx: 10, yaw: -3.1 });
  track.sample(1025, 0.016, o);
  near(o.x, 0.25);
  near(Math.abs(o.yaw), Math.PI, 0.05);                       // the short way around, not through zero
});

test('track: carries on for a moment when reports are late, then waits', () => {
  const track = new Track(), o = out();
  track.push(1000, { x: 0, y: 0, z: 0, vx: 10 });
  track.sample(1100, 0.016, o);
  near(o.x, 1);
  track.sample(1900, 0.016, o);
  near(o.x, 2);
  track.push(1950, { x: 2.4, y: 0, z: 0, vx: 0 });
  track.push(2000, { x: 2.4, y: 0, z: 0, vx: 0 });
  track.sample(1990, 0.016, o);
  assert.ok(o.x > 1.9 && o.x <= 2.4, 'the correction is blended in');
  for (let i = 0; i < 60; i++) track.sample(2100, 0.016, o);
  near(o.x, 2.4, 0.001);
});

test('track: a body that stood still starts now, not at its last report', () => {
  const track = new Track(), o = out();
  track.push(1000, { x: 0, y: 0, z: 0 });
  track.push(9000, { x: 0.3, y: 0, z: 0, vx: 6 });
  track.sample(8900, 0.016, o);
  near(o.x, 0);
  track.sample(8975, 0.016, o);
  near(o.x, 0.15);
});

test('track: teleports are cuts', () => {
  const track = new Track(), o = out();
  track.push(1000, { x: 0, y: 0, z: 0, vx: 5 });
  track.push(1050, { x: 80, y: 0, z: 0, vx: 5 });
  assert.equal(track.sample(1040, 0.016, o), false);
  near(o.x, 0);
  assert.equal(track.sample(1051, 0.016, o), true);
  assert.ok(o.x >= 80);
  const fast = new Track();
  fast.push(1000, { x: 0, y: 0, z: 0, vx: 90 });
  fast.push(1050, { x: 4.5, y: 0, z: 0, vx: 90 });
  fast.sample(1025, 0.016, o);
  near(o.x, 2.25);
});

test('far people are animated less often', () => { assert.deepEqual([5, 30, 60, 200].map(stride), [1, 2, 4, 8]); });

// ── small rules ───────────────────────────────────────────────────────────
test('interact: looked at beats near, priority beats both, behind the back never', () => {
  assert.ok(score(2.5, 3, 0.99) > score(1.5, 3, 0.4));
  assert.ok(score(2.9, 3, 0.3, 1) > score(0.5, 3, 1));
  assert.equal(score(2, 3, -0.5), null);
  assert.equal(score(3.1, 3, 1), null);
  assert.notEqual(score(1, 3, -0.5), null);
});

test('travel: first visit once per person and world', () => {
  const storage = memory();
  assert.equal(firstVisit(storage, 'ann', 'w1'), true);
  assert.equal(firstVisit(storage, 'ann', 'w1'), false);
  assert.equal(firstVisit(storage, 'bob', 'w1'), true);
  assert.equal(firstVisit({ getItem() { throw new Error('no'); } }, 'ann', 'w1'), false);
});

test('travel: a world patch changes the rules everybody holds', () => {
  const rules = { fly: false, gravity: 24 }, world = { name: 'A', rules, env: { time: 1 } };
  patchWorld(world, { name: 'B', rules: { fly: true } });
  assert.deepEqual(world, { name: 'B', rules: { fly: true, gravity: 24 }, env: { time: 1 } });
  assert.equal(world.rules, rules);
});

test('address parameters', () => {
  const p = readParams('?auto=Ann&world=overglass&at=1,2.5,3,0.5,-0.2&q=2&hud=0&mute&still=1');
  assert.deepEqual(p, { auto: 'Ann', world: 'overglass', at: { x: 1, y: 2.5, z: 3, yaw: 0.5, pitch: -0.2 }, quality: 2, hud: false, mute: true, still: true });
  assert.deepEqual(readParams('?at=1,x&q=9'), { auto: null, world: null, at: null, quality: null, hud: true, mute: false, still: false });
});

// ── props ─────────────────────────────────────────────────────────────────
test('props: points and boxes turn and grow with the prop', () => {
  const p = { x: 10, y: 1, z: 10, yaw: Math.PI / 2, scale: 2 }, at = propPoint(p, [0, 1, 1]);
  near(at[0], 12); near(at[1], 3); near(at[2], 10);            // the front of a prop turned left by 90 degrees looks towards +X
  const [box] = propBoxes({ size: [1, 2, 3] }, p);
  assert.deepEqual(box.h, [1, 2, 3]);
  near(box.c[1], 3);
  assert.deepEqual(propBoxes({ size: [1, 1, 1], colliders: 'none' }, p), []);
});

test('props: a bevelled box is closed and cheap', () => {
  const g = bevelBox(1, 2, 3, 0.1), p = g.attributes.position, ix = g.index.array, edges = new Map();
  const key = i => [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(4)).join();
  for (let i = 0; i < ix.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const e = `${key(ix[i + a])}>${key(ix[i + b])}`; edges.set(e, (edges.get(e) ?? 0) + 1); }
  for (const [e, n] of edges) { assert.equal(n, 1); assert.equal(edges.get(e.split('>').reverse().join('>')), 1, 'every edge has a neighbour running the other way'); }
  assert.equal(ix.length / 3, 44);
});

// ── modules ───────────────────────────────────────────────────────────────
const file = code => `data:text/javascript,${encodeURIComponent(code)}`;
test('modules: order, owner tags and isolation', async () => {
  globalThis.trace = [];
  const reports = [], services = new Map(), frames = [];
  const app = {
    owner: null, log: quiet, reg: new Registries(), _report: (id, err, step) => reports.push([id, step]),
    provide: (n, api) => services.set(n, api), use: n => services.get(n), engine: { onUpdate: fn => frames.push([app.owner, fn]) },
  };
  app.bus = new Bus((err, evt, owner) => reports.push([owner, evt]));
  const modules = createModules(app);
  await modules._load([
    { id: 'one', title: 'One', shared: file('export default reg => { trace.push("one shared"); reg.props.add({ id: "one:lamp" }); }'),
      client: file('export default { setup(app) { trace.push("one setup " + app.id); app.provide("one", 5); this.app = app; }, start(app) { trace.push("one start"); setTimeout(() => { app.bus.on("x", () => { throw new Error("late"); }); app.engine.onUpdate(() => {}); }, 5); } }') },
    { id: 'bad', title: 'Bad', shared: null, client: file('export default { setup() { throw new Error("no"); }, start() { trace.push("never"); } }') },
    { id: 'gone', title: 'Gone', shared: null, client: file('syntax error') },
    { id: 'two', title: 'Two', shared: null, client: file('export default { start(app) { trace.push("two start " + app.use("one") + app.url("a.json")); } }') },
  ]);
  await modules._setup();
  await modules._start();
  await sleep(20);
  app.bus.emit('x');
  assert.deepEqual(globalThis.trace, ['one shared', 'one setup one', 'one start', 'two start 5/modules/two/client/a.json']);
  assert.equal(app.reg.props.get('one:lamp').module, 'one');
  assert.deepEqual(reports, [['gone', 'loading'], ['bad', 'setup'], ['one', 'x']]);
  assert.equal(frames[0][0], 'one', 'registered later, still tagged');
  assert.deepEqual(modules.all().map(m => !!m.failed), [false, true, true, false]);
  delete globalThis.trace;
});

test('players: the drawn moment moves evenly although the clock is read unevenly', () => {
  let real = 5000, read = 0;
  const next = playhead({ now: () => real + read });
  let last = next(0);
  assert.equal(last, 5000 - DELAY);
  for (let i = 0; i < 300; i++) {
    real += 16.7; read = (i % 3 - 1) * 2.5;
    const t = next(0.0167);
    near(t - last, 16.7, 0.8);
    near(t, real - DELAY, 2);
    last = t;
  }
  real += 4000;                                                // the tab was asleep
  near(next(0.1), real + read - DELAY, 0.001);
});
