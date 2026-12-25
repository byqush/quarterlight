// What a page remembers while the server cannot save, and what it says when it is sent away. The line is made of paper.
// How the server tells pages about it: tests/server-saving.test.js. Lines that break in general: modules/net/test/line.test.js.
//   node tools/test.mjs client/kernel/net.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { Bus } from '../../shared/bus.js';
import { OP, decodeEdits, encodeEdits, opOf } from '../../shared/protocol.js';
import { createStore } from './store.js';
import { HOLD, bundled, createNet } from './net.js';

globalThis.document ??= { getElementById: () => null, addEventListener() {} };       // the last screen and the way back from it look for their elements
const quiet = { info() {}, warn() {}, error() {} }, was = (...cells) => Uint16Array.from(cells), KEEP = 10000;
const settle = (ms = 0) => new Promise(done => setTimeout(done, ms));
async function until(fn, what, ms = 4000) { const end = Date.now() + ms; while (!fn()) { if (Date.now() > end) assert.fail(`waited for ${what}`); await settle(5); } }

/** A page in the world "yard". run: the start of the server it finds. storage: what F5 leaves behind. */
async function page(t, { run = 'monday', world = { id: 'yard', name: 'Yard' } } = {}) {
  const lines = [], told = [], halts = [], lost = [], resumed = [], reloads = [];
  class Line {
    constructor() { this.readyState = 0; this.sent = []; lines.push(this); }
    send(d) { this.sent.push(d); const m = typeof d === 'string' ? JSON.parse(d) : null; if (m?.t === 'clock') this.say({ r: m.r, d: { c: m.d.c, s: Date.now() } }); }
    say(m) { this.onmessage?.({ data: m instanceof ArrayBuffer ? m : JSON.stringify(m) }); }
    open(which, me = 'u1') { this.readyState = 1; this.say({ t: 'hello', d: { now: Date.now(), run: which, me: { id: me } } }); }
    close() { this.readyState = 3; }
    /** Every cell that was sent, as x and what it became. */
    cells() { return this.sent.filter(d => typeof d !== 'string' && opOf(d) === OP.EDITS).flatMap(d => { const { cells } = decodeEdits(d), out = []; for (let i = 0; i < cells.length; i += 4) out.push(`${cells[i]}:${cells[i + 3]}`); return out; }); }
  }
  const app = {
    log: quiet, bus: new Bus(), store: createStore(), owner: null, travel: { _resume: async () => { resumed.push(app.store.get('world')?.id); } }, http: { get: async () => ({ me: {} }) },
    voxels: { _reject() {}, _revive: list => list }, ui: { toast: text => told.push(text) }, _report: (o, err) => { throw err; }, _halt: (title, text, label, run) => halts.push({ title, text, label, run }),
  };
  const net = app.net = createNet(app, { Socket: Line, url: 'ws://test/ws', reload: () => reloads.push(1) });
  t.after(() => net._stop());
  app.bus.on('net:lost', d => lost.push(d.restart));
  const up = net._connect();
  lines[0].open(run);
  await up;
  if (world) { app.store.set('world', world); net._enterWorld(world.id); }
  let op = 0;
  return {
    app, net, lines, told, halts, lost, resumed, reloads,
    /** Builds one block, and the server answers. */
    build(x, cell = 1, before = 0) { const buf = encodeEdits(++op, 0, [x, 2, 3, cell]); net.sendBinary(buf, was(before)); lines.at(-1).say(encodeEdits(op, 5, [x, 2, 3, cell])); },
    answer() { for (const d of lines.at(-1).sent) if (typeof d !== 'string' && opOf(d) === OP.EDITS) { const { opId, cells } = decodeEdits(d); lines.at(-1).say(encodeEdits(opId, 5, cells)); } },
    saving: (ok, id = 'yard') => lines.at(-1).say({ t: 'world.saving', d: { world: id, ok } }),
    go(id, name) { net._leaveWorld(app.store.get('world')); app.store.set('world', { id, name }); net._enterWorld(id); },
    async again(code, which) { const n = lines.length; lines.at(-1).onclose({ code }); await until(() => lines.length > n, 'the next line'); lines.at(-1).open(which); await settle(20); return lines.at(-1); },
  };
}
/** The clock of the page runs ahead, and the page has looked at its lists since. Answers what puts the clock back. */
async function pass(ms) { const real = performance.now; performance.now = () => real.call(performance) + ms; await settle(600); return () => { performance.now = real; }; }

test('while the server cannot save, everything it answered is remembered and goes back in after it was cut off', async t => {
  const p = await page(t);
  p.build(1); p.saving(false); p.build(2);
  const back = await pass(KEEP * 3);
  try {
    p.build(3);
    assert.equal(p.net._unsaved, true);
    const line = await p.again(1011, 'tuesday');
    assert.deepEqual(line.cells(), ['1:1', '2:1', '3:1'], 'also what was built half a minute ago');
    assert.deepEqual(p.lost, [true], 'the server said goodbye itself');
    assert.equal(p.told.length, 2);
    assert.match(p.told[0], /stopped before it could save\. Leave this page open/);
    assert.match(p.told[1], /Your blocks go back in now[\s\S]*may be missing/);
    assert.equal(p.net._unsaved, false, 'the new start has to say it itself');
  } finally { back(); }
});

test('once it saves again only the last ten seconds count, and after a proper goodbye nothing', async t => {
  const p = await page(t);
  p.saving(false); p.build(1);
  const back = await pass(KEEP * 3);
  try {
    p.saving(true);
    await settle(600);                                           // the page looks at its lists
    p.build(2);
    assert.deepEqual((await p.again(1006, 'tuesday')).cells(), ['2:1']);
    assert.deepEqual(p.told, [], 'nothing is missing');
    p.answer(); p.saving(false); p.build(3);
    assert.deepEqual((await p.again(1001, 'wednesday')).cells(), [], 'everything was saved');
    p.saving(false); p.build(4);
    assert.deepEqual((await p.again(1012, 'thursday')).cells(), [], 'and so it was before a restart');
    assert.deepEqual(p.told, []);
  } finally { back(); }
});

test('what was built in a world one has left meanwhile waits there', async t => {
  const p = await page(t);
  p.saving(false); p.build(1);
  p.go('city', 'Overglass');
  const line = await p.again(1011, 'tuesday');
  assert.deepEqual(line.cells(), []);
  assert.deepEqual(p.told, ['The connection was lost while you built one block. It waits in Yard until you are back there.']);
  p.go('yard', 'Yard');
  assert.deepEqual(line.cells(), ['1:1']);

  const q = await page(t);
  q.saving(false); q.build(1);
  q.go('city', 'Overglass');
  q.saving(true);                                                // the good news comes after us
  await q.again(1006, 'tuesday');
  assert.deepEqual(q.told, []);
});

test('F5 forgets nothing of it, whether the server is still the same or not', async t => {
  const box = new Map(), heard = new Map(), { addEventListener, sessionStorage } = globalThis;
  globalThis.addEventListener = (type, fn) => heard.set(type, fn);
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, v), removeItem: k => box.delete(k) } });
  t.after(() => { globalThis.addEventListener = addEventListener; Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: sessionStorage }); });
  const p = await page(t);
  p.saving(false); p.build(1); p.build(1, 2, 1);
  heard.get('pagehide')();
  const kept = new Map(box), same = await page(t);
  assert.equal(same.net._unsaved, true);
  assert.deepEqual(same.lines[0].cells(), [], 'this server has them');
  assert.deepEqual((await same.again(1011, 'tuesday')).cells(), ['1:1', '1:2']);
  for (const [k, v] of kept) box.set(k, v);
  assert.deepEqual((await page(t, { run: 'tuesday' })).lines[0].cells(), ['1:1', '1:2'], 'this one may not');
});

test('a long evening goes back in as few large edits, and a cell that was changed twice keeps its order', () => {
  const list = Array.from({ length: 500 }, (_, i) => ({ op: i + 1, buf: encodeEdits(i + 1, 0, [i % 50, 2 + Math.floor((i % 400) / 50), 3, i < 400 ? 1 : 2]), was: was(i < 400 ? 0 : 1) }));
  assert.equal(bundled(list.slice(0, 50)).length, 50, 'a few stay as they are');
  const [first, second, ...more] = bundled(list), a = decodeEdits(first.buf), b = decodeEdits(second.buf);
  assert.equal(more.length, 0);
  assert.notEqual(first.op, second.op);
  assert.equal(a.opId, first.op);
  assert.deepEqual([a.cells.length / 4, first.was.length, b.cells.length / 4, second.was.length], [400, 400, 100, 100]);
  assert.deepEqual([[...b.cells.slice(0, 4)], second.was[0]], [[0, 2, 3, 2], 1]);
});

test('one block at the other end of the world does not take the others with it: it waits until its builder is there', async t => {
  const list = Array.from({ length: 200 }, (_, i) => ({ op: i + 1, buf: encodeEdits(i + 1, 0, [i * 2, 2, 3, 1]), was: was(0) })), pieces = bundled(list);
  for (const e of pieces) { const { cells } = decodeEdits(e.buf); assert.ok(cells.at(-4) - cells[0] < 64, 'every large edit keeps to its own piece of ground'); }
  assert.equal(new Set([...pieces, ...bundled(list)].map(e => e.op)).size, pieces.length * 2, 'a number is never used twice');

  const p = await page(t), far = 'That is too far away. Go closer and try again.';
  p.app.player = { x: 400, z: 3 };
  p.saving(false); p.build(1); p.build(399);
  const line = await p.again(1011, 'tuesday');
  p.told.length = 0;
  const [one, two] = line.sent.filter(d => typeof d !== 'string' && opOf(d) === OP.EDITS).map(decodeEdits);
  line.say({ t: 'edit.reject', d: { op: one.opId, reason: far } });
  line.say(encodeEdits(two.opId, 5, two.cells));
  await settle(600);
  assert.deepEqual(p.told, ['One block waits at the other end of this world. Go there, and it goes back in.']);
  assert.deepEqual(line.cells(), ['1:1', '399:1'], 'nobody asks again from over there');
  p.app.player.x = 60;
  await until(() => line.cells().length === 3, 'the block that waited');
  assert.equal(line.cells()[2], '1:1');
  line.say(encodeEdits(one.opId, 5, one.cells));
  assert.deepEqual([p.net._waiting(), p.told.length], [0, 1]);
});

test('a session that ended is told to everybody who listens for the end, so the microphone goes off as well', async t => {
  const p = await page(t);
  let ended = 0;
  p.net.on('kicked', () => ended++);
  p.app.http.get = async () => ({ me: null });
  p.lines[0].onclose({ code: 4001 });
  const real = Math.random;
  Math.random = () => 0;                                         // the shortest waits
  try { await until(() => { const l = p.lines.at(-1); if (l !== p.lines[0] && l.onclose) l.onclose({ code: 1006 }); return ended; }, 'the last word', 9000); } finally { Math.random = real; }
  assert.deepEqual([ended, p.halts.map(h => [h.title, h.label])], [1, [['YOU ARE SIGNED OUT', 'Sign in']]]);
});

test('everything went back while the line was gone: the page hears to which moment. What happened before it came is none of its business', async t => {
  for (const [ms, known] of [[60000, true], [-60000, false]]) {
    const p = await page(t), said = [], back = { to: '25 December, 17:50', at: p.net.now() + ms };
    p.net.on('kicked', d => said.push(d));
    p.app.http.get = async () => ({ me: null, back });
    p.lines[0].onclose({ code: 1006 });
    const real = Math.random;
    Math.random = () => 0;
    try { await until(() => { const l = p.lines.at(-1); if (l !== p.lines[0] && l.onclose) l.onclose({ code: 1006 }); return said.length; }, 'the last word', 9000); } finally { Math.random = real; }
    assert.deepEqual(said, [{ ended: true, ...(known && { back }) }]);
  }
});

test('whoever is turned away at the door is promised no way back; from the middle of the game the title is one', async t => {
  const out = await page(t, { world: null }), inside = await page(t), kicked = d => ({ t: 'kicked', d });
  out.lines[0].say(kicked({ reason: 'Nobody can come in from your address.', final: true }));
  inside.lines[0].say(kicked({ reason: 'You were sent out.', final: true }));
  assert.equal(out.halts[0].label, null);
  assert.match(out.halts[0].text, /^Nobody can come in from your address\.\n[\s\S]*Whoever looks after this place can help/);
  assert.equal(inside.halts[0].label, 'Back to the title');
  const over = await page(t, { world: null });
  over.lines[0].say(kicked({ reason: 'This browser was signed out from another one.', final: true, ended: true }));
  assert.deepEqual([over.halts[0].title, over.halts[0].text, over.halts[0].label], ['YOU ARE SIGNED OUT', 'This browser was signed out from another one.', 'Sign in'], 'whoever may sign in again gets the way there');
});

test('a role that comes while a world loads is not kept for the world after it', async t => {
  const p = await page(t), seen = [];
  for (const kind of ['world.role', 'world.enter', 'shop:open']) p.net.on(kind, d => seen.push(`${kind} ${d.role ?? ''}`.trim()));
  p.net._hold(HOLD.MODULES);
  p.lines[0].say({ t: 'shop:open', d: {} }); p.lines[0].say({ t: 'world.role', d: { role: 'editor' } }); p.lines[0].say({ t: 'world.enter', d: { role: 'visitor' } });
  assert.deepEqual(seen, ['world.role editor', 'world.enter visitor']);
  p.net._hold(HOLD.NONE);
  assert.equal(seen.at(-1), 'shop:open');
});

test('"Continue here" takes the game back from the other tab at once, with everything this page had, and does not begin a new page', async t => {
  const p = await page(t), sound = [];
  p.app.audio = { ctx: { suspend: async () => { sound.push('quiet'); }, resume: async () => { sound.push('on'); } } };
  p.build(1);
  p.net.sendBinary(encodeEdits(77, 0, [9, 2, 3, 1]), was(0));    // not answered yet
  p.lines[0].say({ t: 'kicked', d: { reason: 'You are playing in another tab now.' } });
  assert.deepEqual([p.halts.length, p.halts[0].label, p.app._halted, p.net.online, sound], [1, 'Continue here', true, false, ['quiet']]);
  await settle(700);
  assert.equal(p.lines.length, 1, 'it does not pull the game back by itself');
  await assert.rejects(p.net.request('x'), /another tab/);
  const closed = [], panel = id => ({ id, close: () => closed.push(id) });
  p.app.ui._panels = () => [panel('settings'), panel('menu')];
  p.halts[0].run();
  assert.deepEqual([p.lines.length, p.app._halted, sound.at(-1), closed], [2, false, 'on', ['menu']]);
  p.lines[1].open('monday');
  await until(() => p.lines[1].cells().length, 'the block that waited');
  assert.deepEqual([p.resumed, p.lines[1].cells(), p.reloads.length, p.app.store.get('world').id], [['yard'], ['9:1'], 0, 'yard']);
});

test('somebody else has signed in with this browser meanwhile: the page of the first one does not go on under their name', async t => {
  const p = await page(t);
  p.lines[0].say({ t: 'kicked', d: { reason: 'You are playing in another tab now.' } });
  p.halts[0].run();
  p.lines[1].open('monday', 'u2');
  await settle(20);
  assert.deepEqual([p.reloads.length, p.resumed.length, p.app.store.get('me').id], [1, 0, 'u1']);
});
