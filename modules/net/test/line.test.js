// Lines that break: noticed soon, mended without a new start, and nobody loses a place or a block.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { Client, server, sleep } from '../../../tools/testkit.mjs';
import { OP, decodeEdits, encodeEdits, opOf, sumOf } from '../../../shared/protocol.js';
import { CHUNK_CELLS } from '../../../shared/constants.js';
import { VoxelWorld } from '../../../shared/voxel.js';
import { HOLD_MS } from '../../../server/kernel/rooms-line.js';
import * as stream from '../../../server/kernel/room-stream.js';
import * as travel from '../../../client/kernel/travel.js';
import { Silence, createNet, editFrame } from '../../../client/kernel/net.js';
import { createStore } from '../../../client/kernel/store.js';
import { Bus } from '../../../shared/bus.js';
import { TIME } from '../shared/messages.js';

const ONLY = ['core', 'net'];

/** A player like the real page: it opens its line with asks=1, keeps its world over a break and asks to go on. */
class Page extends Client {
  static async connect(opts) {
    const c = new Page(opts);
    await c._signIn(opts);
    await c._open();
    return c;
  }
  async _open() {
    const ws = this.ws = new WebSocket(`${this.url.replace(/^http/, 'ws')}/ws?asks=1`, { origin: this.url, headers: { cookie: this.cookie } });
    ws.binaryType = 'nodebuffer';
    this.frames = {};
    this._closed = new Promise(done => ws.once('close', (code, reason) => { this._lost(code, String(reason)); done(code); }));
    ws.on('message', (data, isBinary) => { if (isBinary) this._binary(data); else this._json(JSON.parse(data.toString('utf8'))); });
    await new Promise((done, fail) => { ws.once('open', done); ws.on('error', fail); });
    this.open = true;
    this.hello = await this.next('hello', null, 10000);
  }
  _json(m) {
    if (m.t) this.frames[m.t] = (this.frames[m.t] ?? 0) + 1;
    if (m.t === 'world.back') { this.room = m.d; this._obey(m.d.you); }
    super._json(m);
  }
  _binary(bytes) { this.frames[opOf(bytes)] = (this.frames[opOf(bytes)] ?? 0) + 1; super._binary(bytes); }

  /** The world as this page has it, chunk by chunk. */
  held() {
    const { size } = this.room.world, world = new VoxelWorld(size, null);
    for (let i = 0; i < world.count; i++) {
      const [cx, cy, cz] = world.chunkCoords(i), cells = this._cells(cx | cz << 5 | cy << 10);
      if (cells) world.setChunk(cx, cy, cz, cells);
    }
    return world;
  }
  question(more = {}) {
    const world = this.held(), sums = new travel.Sums(world), { room, you } = this;
    sums.work(Infinity);
    return { room: room.room, role: room.role, size: world.chunks, netId: you.netId, warp: this.warp, at: [you.x, you.y, you.z], yaw: 0, mode: 'walk', sums: travel.packSums(sums.all), ...more };
  }
  async back(more) {
    const q = this.question(more);
    if (!this.open) await this.reconnect();
    const { way } = await this.request('resume', q);
    await this.next(way === 'back' ? 'world.back' : 'world.enter');
    await this.next('world.ready');
    await sleep(400);                                          // the far chunks come after that
    return way;
  }
}
const page = async (s, name, more) => Page.connect({ url: s.url, name, ...more });

/** Every single block of both sides. */
function sameBlocks(client, room) {
  const mine = client.held(), theirs = room.voxels;
  for (let i = 0; i < theirs.count; i++) assert.ok((mine.data[i] === null && theirs.data[i] === null) || (mine.data[i] && theirs.data[i] && Buffer.from(mine.data[i].buffer).equals(Buffer.from(theirs.data[i].buffer, theirs.data[i].byteOffset, theirs.data[i].byteLength))), `chunk ${theirs.chunkCoords(i)} is the same`);
}
async function until(fn, what, ms = 4000) { const end = Date.now() + ms; for (;;) { const v = fn(); if (v) return v; if (Date.now() > end) throw new Error(`waited too long for ${what}`); await sleep(10); } }

async function world(s, owner, template = 'core:meadow') {
  const w = await s.kernel.worlds.create({ name: `Yard ${owner.me.name}`, template, ownerId: owner.me.id, visibility: 'public' });
  await owner.enter(w.id);
  await sleep(300);
  return s.kernel.rooms.byWorld(w.id)[0];
}

test('every cell counts in the sum of a chunk, and the page packs what the server reads', () => {
  const cells = new Uint16Array(CHUNK_CELLS);
  for (let i = 0; i < cells.length; i++) cells[i] = i * 7919 % 1000;
  const sum = sumOf(cells), seen = new Set([sum]);
  for (let i = 0; i < 400; i++) {
    const at = i * 81, old = cells[at];
    cells[at] ^= 1 << i % 16;
    seen.add(sumOf(cells));
    cells[at] = old;
  }
  assert.equal(seen.size, 401, 'no two of them are alike');
  const twice = cells.slice();
  twice[1] ^= 0x8000; twice[3] ^= 0x8000;
  assert.notEqual(sumOf(twice), sum, 'two changes do not hide each other');
  const packed = travel.packSums(Uint32Array.of(1, 0, 0xffffffff, sum));
  assert.deepEqual([...stream.readSums(packed, 4)], [1, 0, 0xffffffff, sum]);
  assert.equal(stream.readSums(packed, 5), null);
  assert.equal(TIME.hold, HOLD_MS);
});

test('silence: asked after a moment, given up after four seconds, and only waking time counts', () => {
  const run = (steps, heard = () => false) => {
    const s = new Silence(1500, 4000, 250), said = [];
    let t = 1000;
    s.begin(t);
    steps.forEach((dt, i) => { t += dt; if (heard(i)) s.heard(); const w = s.look(t); if (w) said.push([w, t - 1000]); });
    return said;
  };
  assert.deepEqual(run(Array(18).fill(250)).slice(0, 2), [['ask', 1500], ['dead', 4000]]);
  assert.deepEqual(run(Array(40).fill(250), i => i % 8 === 7).filter(([w]) => w === 'dead'), [], 'an answer now and then is enough');
  assert.deepEqual(run([250, 600000, 250, 250]), [], 'the computer slept for ten minutes');
  assert.deepEqual(run([250, 5000, 250]), [], 'one slow frame');
  assert.deepEqual(run(Array(10).fill(1000)).filter(([w]) => w === 'dead'), [], 'a tab in the background, where time runs in steps of a second');
});

/** The network part of the page with a line made of paper. */
function paper(voxels = {}) {
  const lines = [], rejected = [], told = [], quiet = { info() {}, warn() {}, error() {} };
  class Line {
    constructor() { this.readyState = 0; this.sent = []; lines.push(this); }
    send(d) { this.sent.push(d); const m = typeof d === 'string' ? JSON.parse(d) : null; if (m?.t === 'clock' && !this.dead) this.say({ r: m.r, d: { c: m.d.c, s: Date.now() } }); }
    say(m) { if (!this.dead) this.onmessage?.({ data: m instanceof ArrayBuffer ? m : JSON.stringify(m) }); }
    open(run) { this.readyState = 1; this.say({ t: 'hello', d: { now: Date.now(), run, me: { id: 'u1' } } }); }
    close() { this.readyState = 3; }
    ops() { return this.sent.filter(d => typeof d !== 'string' && opOf(d) === OP.EDITS).map(d => new DataView(d).getUint32(4, true)); }
  }
  const app = { log: quiet, bus: new Bus(), store: createStore(), owner: null, travel: { _resume: async () => {} }, http: { get: async () => ({ me: {} }) }, voxels: { _reject: op => rejected.push(op), ...voxels }, ui: { toast: text => told.push(text) }, _report: (o, err) => { throw err; }, _halt() {} };
  app.net = createNet(app, { Socket: Line, url: 'ws://test/ws' });
  return { app, net: app.net, lines, rejected, told };
}

test('a line that stays open but says nothing is given up within five seconds, and edits it swallowed are sent again', async t => {
  const { app, net, lines, rejected } = paper(), seen = [];
  t.after(() => net._stop());
  for (const e of ['net:lost', 'net:back']) app.bus.on(e, () => seen.push(e));
  const up = net._connect();
  lines[0].open();
  await up;
  await sleep(2600);
  assert.deepEqual(seen, [], 'a quiet world is no broken line');
  for (const op of [11, 12, 13]) net.sendBinary(encodeEdits(op, 0, [1, 2, 3, 4]));
  lines[0].say(encodeEdits(11, 5, [1, 2, 3, 4]));
  lines[0].say({ t: 'edit.reject', d: { op: 12, reason: '' } });
  lines[0].dead = true;
  const t0 = Date.now();
  await until(() => seen.length, 'the silence to be noticed', 6000);
  assert.ok(Date.now() - t0 < 5000, `noticed after ${Date.now() - t0} ms`);
  net.sendBinary(encodeEdits(14, 0, [1, 2, 3, 5]));
  await until(() => lines.length === 2, 'the next line');
  lines[1].open();
  await until(() => seen.includes('net:back'), 'the return');
  assert.deepEqual(lines[1].ops(), [13, 14], 'only what was never answered, in order');
  lines[1].say(encodeEdits(13, 5, [1, 2, 3, 4]));
  lines[1].say(encodeEdits(14, 5, [1, 2, 3, 5]));
  assert.equal(net._unanswered().length, 0);
  assert.deepEqual(rejected, []);
});

test('hundreds of edits made without a line go out no faster than the server takes them, and too many are refused at once', async t => {
  const { net, lines, rejected } = paper();
  t.after(() => net._stop());
  const up = net._connect();
  lines[0].open();
  await up;
  lines[0].onclose({ code: 1006 });
  for (let op = 1; op <= 602; op++) net.sendBinary(encodeEdits(op, 0, [1, 2, 3, 4]));
  await sleep(1);
  assert.deepEqual(rejected, [601, 602]);
  await until(() => lines.length === 2, 'the next line');
  lines[1].open();
  await until(() => lines[1].ops().length, 'the first edits');
  net.sendBinary(encodeEdits(900, 0, [1, 2, 3, 4]));
  assert.equal(lines[1].ops().length, 100, 'what is built now waits behind the others');
  await sleep(1150);
  assert.deepEqual(lines[1].ops(), Array.from({ length: 130 }, (_, i) => i + 1));
});

const was = (...cells) => Uint16Array.from(cells);
const kinds = line => line.sent.filter(d => typeof d !== 'string' && opOf(d) === OP.EDITS).map(d => [new DataView(d).getUint32(4, true), new DataView(d).getUint8(1)]);
/** Connected, with the edits 1 and 2 answered and 3 on its way; then the line ends with this code and comes back to this start of the server. */
async function broken(t, code, run, voxels) {
  const p = paper(voxels), { net, lines } = p;
  t.after(() => net._stop());
  const up = net._connect();
  lines[0].open('monday');
  await up;
  for (const op of [1, 2, 3]) net.sendBinary(encodeEdits(op, 0, [op, 2, 3, 4]), was(9));
  for (const op of [1, 2]) lines[0].say(encodeEdits(op, 5, [op, 2, 3, 4]));
  lines[0].onclose({ code });
  await until(() => lines.length === 2, 'the next line');
  lines[1].open(run);
  await until(() => lines[1].ops().length, 'the edits');
  return p;
}

test('a server that was cut off is asked again for what it had answered last; one that said goodbye, or was never away, is not', async t => {
  const _revive = list => list.filter(e => e.op !== 1);        // where somebody else has built since, voxels.js leaves it out
  assert.deepEqual(kinds((await broken(t, 1006, 'tuesday', { _revive })).lines[1]), [[2, 1], [3, 1]]);
  assert.deepEqual(kinds((await broken(t, 1001, 'tuesday', { _revive })).lines[1]), [[3, 1]]);
  assert.deepEqual(kinds((await broken(t, 1006, 'monday', { _revive })).lines[1]), [[3, 1]]);
});

test('what did not make it over a break is said once, with its number and the reason, and "slower" only means later', async t => {
  let net;
  const p = await broken(t, 1006, 'monday', { _reject: op => net._missed(op, 3) });
  net = p.net;
  const [, line] = p.lines;
  net.sendBinary(encodeEdits(4, 0, [4, 2, 3, 4]), was(9));
  line.say({ t: 'edit.reject', d: { op: 3, reason: 'A little slower, please.' } });
  assert.equal(net._unanswered().length, 2, 'it goes on waiting');
  await until(() => line.ops().filter(op => op === 3).length === 2, 'the second attempt', 5000);
  assert.deepEqual(p.told, []);
  p.app.net.on('edit.reject', d => p.app.voxels._reject(d.op));                       // as travel.js does
  line.say({ t: 'edit.reject', d: { op: 3, reason: 'Only the owner builds here.' } });
  assert.deepEqual(p.told, ['3 blocks did not make it. Only the owner builds here.']);
  line.say({ t: 'edit.reject', d: { op: 4, reason: 'Only the owner builds here.' } });
  assert.equal(p.told.length, 1, 'an ordinary refusal is said by travel.js');
});

test('edits of a world one has left wait until one is there again, and it is said', async t => {
  const shown = [], p = await broken(t, 1006, 'monday', { _expect: list => shown.push(list.map(e => e.op)) }), { net, lines } = p;
  net._leaveWorld({ id: 'w1', name: 'Yard' });
  net._enterWorld('w2');
  net._enterWorld('w3');
  assert.deepEqual(p.told, ['The connection was lost while you built one block. It waits in Yard until you are back there.']);
  lines[1].sent.length = 0;
  net._enterWorld('w1');
  assert.deepEqual(shown.at(-1), [3]);
  assert.deepEqual(kinds(lines[1]), [[3, 1]]);
});

test('an edit that comes late leaves alone what somebody else has built meanwhile', async t => {
  const s = await server({ only: ONLY });
  t.after(() => s.stop());
  const ann = await page(s, 'Ann', { password: 'long enough' }), room = await world(s, ann), { x, y, z } = ann.you;
  const at = i => [Math.floor(x) + i, Math.floor(y) + 5, Math.floor(z)], row = cell => [0, 1, 2, 3].flatMap(i => [...at(i), cell]), now = () => [0, 1, 2, 3].map(i => room.voxels.get(...at(i)));
  const say = async (op, cells, before, time) => {
    ann.ws.send(new Uint8Array(editFrame(encodeEdits(op, 0, cells), was(...before), time)));
    const { cells: answer } = await ann.next('edits', e => e.opId === op);
    return answer.length / 4;
  };
  assert.equal(await say(1, row(1), [0, 0, 0, 0], null), 4);
  room.edit([...at(1), 2, ...at(2), 0]);                       // a friend changes one and takes one away
  assert.equal(await say(2, row(3), [1, 1, 1, 1], null), 2, 'the answer names what was taken');
  assert.deepEqual(now(), [3, 2, 0, 3]);
  assert.ok(ann.got('edits').some(e => e.opId === 0 && [...e.cells].join() === [...at(1), 2, ...at(2), 0].join()), 'and before it came the truth about the others');
  assert.equal(await say(3, row(3), [1, 1, 1, 1], null), 2, 'what is already there counts as done');
  // On a good line the last one wins, as always. A frame that was stuck for seconds is late as well.
  assert.equal(await say(4, row(1), [9, 9, 9, 9], s.kernel.now()), 4);
  assert.equal(await say(5, row(4), [1, 1, 9, 9], s.kernel.now() - 5000), 2);
  assert.equal(await say(6, row(1), [9, 9, 9, 9], s.kernel.now() + 300), 4, 'a clock that is a little ahead is not late');
  // The same number once more: asked again while something was left out, told how it is once everything was taken.
  assert.equal(await say(2, row(3), [8, 8, 8, 8], null), 0);
  assert.deepEqual(now(), [1, 1, 1, 1]);
  ann.ws.send(new Uint8Array(editFrame(encodeEdits(7, 0, row(1)), was(1, 1, 1, 1), null)).subarray(0, 40));      // cut short
  await sleep(60);
  assert.deepEqual(now(), [1, 1, 1, 1]);
  assert.equal(decodeEdits(editFrame(encodeEdits(7, 0, row(1)), was(1, 1, 1, 1))).cells.length, 16);
});

test('patches: only what is different, whatever the order of the keys', () => {
  assert.equal(travel.changes({ a: 1, b: { x: 1, y: [1, 2] } }, { b: { y: [1, 2], x: 1 }, a: 1 }), null);
  assert.deepEqual(travel.changes({ a: 1, b: { x: 1 } }, { a: 2, b: { x: 1, y: 0 } }), { a: 2, b: { x: 1, y: 0 } });
});

test('after a short break only what is different comes, and both worlds are the same block by block', async t => {
  const s = await server({ only: ONLY });
  t.after(() => s.stop());
  const ann = await page(s, 'Ann'), room = await world(s, ann), ben = await page(s, 'Ben');
  await ben.enter(room.world.id);
  await sleep(300);
  const stone = s.kernel.reg.blocks.get('core:brick')?.num ?? 1, { x, y, z, netId } = ben.you, all = room.voxels.data.filter(Boolean).length;
  ben.move(x + 0.3, y, z);
  await sleep(80);
  assert.equal(ben.frames[OP.CHUNK], all);
  const annSees = () => ann.got('player.update').filter(m => m.id === ben.me.id && m.patch.extra && 'lost' in m.patch.extra).map(m => m.patch.extra.lost);

  await ben.drop();
  const lost = await until(() => annSees()[0], 'the echo');
  assert.ok(Math.abs(lost - s.kernel.now() - HOLD_MS) < 1000, 'Ann knows until when the place is kept');
  // While he is away: one block in the sky, one chunk emptied, one block that is put and taken away again.
  const high = room.voxels.size[1] - 3, full = room.voxels.data.findIndex((c, i) => c && room.voxels.chunkCoords(i)[1] === 0), [cx, cy, cz] = room.voxels.chunkCoords(full), dig = [];
  room.edit([5, high, 5, stone]);
  for (let i = 0; i < CHUNK_CELLS; i++) dig.push(cx * 32 + (i & 31), cy * 32 + (i >> 10), cz * 32 + (i >> 5 & 31), 0);
  room.edit(dig);
  assert.equal(room.voxels.data[full], null);
  room.edit([200, high, 200, stone]);
  room.edit([200, high, 200, 0]);
  room.state.set('test:door', 'open');

  assert.equal(await ben.back(), 'back');
  assert.equal(ben.frames[OP.CHUNK], 2, `two of ${all} chunks`);
  assert.equal(ben.frames['world.enter'], undefined);
  assert.equal(ben.frames['you.warp'], undefined, 'nobody moves him');
  assert.equal(ben.room.state['test:door'], 'open');
  assert.equal(ben.you.netId, netId);
  sameBlocks(ben, room);
  assert.deepEqual(annSees().slice(1), [null], 'the echo is over');
  assert.equal(ann.got('player.leave').length, 0);

  // He goes on as if nothing had been.
  ben.move(x + 0.6, y, z);
  await sleep(80);
  assert.ok(Math.abs(s.kernel.rooms.playerOf(ben.me.id).x - x - 0.6) < 0.01);
  assert.equal((await ben.edit([6, high, 6, 0])).ok, false, 'a visitor still may not build');

  // Twice in a row, the second time in the middle of coming back.
  await ben.drop();
  await ben.reconnect();
  ben.request('resume', ben.question()).catch(() => {});
  await sleep(5);
  await ben.drop();
  room.edit([7, high, 7, stone]);
  assert.equal(await ben.back(), 'back');
  sameBlocks(ben, room);
  assert.equal(room.list.filter(p => p._lostAt).length, 0);
});

test('an edit that is sent again after a break happens once: what somebody else built there meanwhile stays', async t => {
  const s = await server({ only: ONLY });
  t.after(() => s.stop());
  const ann = await page(s, 'Ann', { password: 'long enough' }), room = await world(s, ann), { x, y, z } = ann.you;
  const at = [Math.floor(x) + 2, Math.floor(y) + 4, Math.floor(z)], cell = () => room.voxels.get(...at), edit = encodeEdits(77, 0, [...at, 1]);
  ann.ws.send(edit);
  await until(() => cell() === 1, 'the edit');
  room.edit([...at, 2]);                                       // somebody else, a moment later
  await ann.drop();
  await ann.back();
  ann.clear?.('edits');
  ann.ws.send(edit);                                           // its answer never came, so the page asks once more
  const { cells } = await ann.next('edits', e => e.opId === 77);
  assert.deepEqual([...cells], [...at, 2], 'the answer says how it is now');
  assert.equal(cell(), 2);
  ann.ws.send(encodeEdits(78, 0, [...at, 1]));
  await until(() => cell() === 1, 'a new edit of the same block');
  // A page that was loaded again counts from the beginning.
  await ann.enter(room.world.id);
  room.edit([...at, 0]);
  ann.ws.send(edit);
  await until(() => cell() === 1, 'the same number from a new page');
});

test('where one may come back: a few steps on, not across the map, and never past a teleport', async t => {
  const s = await server({ only: ONLY });
  t.after(() => s.stop());
  const ann = await page(s, 'Ann'), room = await world(s, ann), ben = await page(s, 'Ben');
  room.setRules({ build: 'owner', fly: false });
  await ben.enter(room.world.id);
  const p = () => s.kernel.rooms.playerOf(ben.me.id), { x, y, z } = ben.you;
  await ben.drop();
  assert.equal(await ben.back({ at: [x + 0.8, y, z] }), 'back');
  assert.ok(Math.abs(p().x - x - 0.8) < 0.01, 'he walked on while nobody noticed');
  assert.equal(ben.room.you.warp, ben.warp);

  await ben.drop();
  const warp = ben.warp;
  assert.equal(await ben.back({ at: [x > 128 ? 10 : 240, y, z] }), 'back');
  assert.ok(Math.abs(p().x - x - 0.8) < 0.01, 'the far place is refused');
  assert.notEqual(ben.warp, warp, 'and the page is told where the body is');

  await ben.drop();
  await until(() => p()._lostAt, 'the loss');
  const spot = room.arrival();
  p().teleport(spot[0] + 2, spot[1], spot[2] + 2);
  const [tx, tz] = [p().x, p().z];
  assert.equal(await ben.back({ at: [x + 0.8, y, z] }), 'back');
  assert.ok(Math.abs(p().x - tx) + Math.abs(p().z - tz) < 0.01, 'what a game decided meanwhile counts');
});

test('in doubt everything comes anew: other role, other world, sums that make no sense', async t => {
  const s = await server({ only: ONLY });
  t.after(() => s.stop());
  const ann = await page(s, 'Ann', { password: 'long enough' }), room = await world(s, ann), ben = await page(s, 'Ben');
  await ben.enter(room.world.id);
  await sleep(200);
  await ben.drop();
  assert.equal(await ben.back({ sums: 'AAAA' }), 'enter');
  await ben.drop();
  assert.equal(await ben.back({ role: 'owner' }), 'enter');
  sameBlocks(ben, room);
  await ben.drop();
  await assert.rejects(ben.back({ sums: 'A'.repeat(9000) }), /at most/);
  assert.ok(s.kernel.rooms.playerOf(ben.me.id)._lostAt, 'a refused question changes nothing');
  await assert.rejects(ben.request('resume', { ...ben.question(), at: [1, 2, NaN] }));
  // The server moved him while he was away: that is where he is.
  const other = await s.kernel.worlds.create({ name: 'Elsewhere', template: 'core:studio', ownerId: ann.me.id, visibility: 'public' });
  await s.kernel.rooms.send(ben.me.id, other.id);
  await until(() => ben.room.world.id === other.id, 'the other world');
  ben.room = { ...ben.room, room: room.key, world: room.world };
  assert.equal(await ben.back(), 'enter');
  assert.equal(ben.room.world.id, other.id);

  // The world is gone while somebody is away: a sentence, and the way home stays open.
  await ben.drop();
  const q = ben.question();
  await s.kernel.worlds.remove(other.id);
  await ben.reconnect();
  await assert.rejects(ben.request('resume', q), /does not exist/);
  // Taken down while the server still believes in the line: he has been sent to the city, and is told why.
  await ben.enter(room.world.id);
  await ann.enter('overglass');
  const lastSeen = ben.question();
  await s.kernel.worlds.remove(room.world.id);
  await until(() => s.kernel.rooms.ofUser(ben.me.id)?.world.slug === 'overglass', 'the way home');
  assert.deepEqual(await ben.request('resume', lastSeen), { way: 'enter', gone: true });
});

test('without asks=1 nothing changes, and a journey ends an echo too', async t => {
  const s = await server({ only: ONLY });
  t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann' });
  await ann.enter('overglass');
  const ben = await s.client({ name: 'Ben' });
  await ben.enter('overglass');
  await ben.drop();
  await until(() => s.kernel.rooms.playerOf(ben.me.id)?._lostAt, 'the loss');
  await ben.reconnect();
  await ben.next('world.enter');
  await ben.next('world.ready');
  const lost = () => s.kernel.rooms.playerOf(ben.me.id)?._extra.lost;
  assert.equal(lost(), undefined);

  // The page was loaded again after a break: it does not ask to go on, it travels.
  await ben.drop();
  await until(lost, 'the echo');
  const tab = await page(s, 'Ben', { cookie: ben.cookie });
  await sleep(150);
  assert.equal(tab.frames['world.enter'], undefined, 'a page that asks is not told before');
  assert.ok(lost());
  await tab.enter('overglass');
  assert.equal(lost(), undefined);

  // Nobody comes back.
  await tab.drop();
  (await until(() => { const p = s.kernel.rooms.playerOf(ben.me.id); return p?._lostAt && p; }, 'the loss'))._lostAt -= HOLD_MS;
  assert.equal((await ann.next('player.leave')).reason, 'lost');
});

test('the server starts again: everybody goes on where they stood', async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'ql-line-'));
  let s = await server({ only: ONLY, data });
  try {
    const ann = await page(s, 'Ann', { password: 'long enough' }), room = await world(s, ann), { x, y, z, netId } = ann.you, worldId = room.world.id;
    ann.move(x + 0.5, y, z);
    await sleep(80);
    const code = ann._closed;
    await s.stop();
    assert.equal(await code, 1001, 'the page can say that the place has been closed');

    s = await server({ only: ONLY, data });
    ann.url = s.url;
    assert.equal(await ann.back(), 'back');
    const now = s.kernel.rooms.byWorld(worldId)[0], p = s.kernel.rooms.playerOf(ann.me.id);
    assert.equal(ann.frames[OP.CHUNK], undefined, 'the same world, not one chunk');
    assert.ok(Math.abs(p.x - x - 0.5) < 0.01 && Math.abs(p.z - z) < 0.01);
    assert.equal(p.netId, netId);
    assert.equal(ann.frames['you.warp'], undefined);
    sameBlocks(ann, now);
    ann.move(x + 1, y, z);
    await sleep(80);
    assert.ok(Math.abs(p.x - x - 1) < 0.01, 'and walks on');
    await ann.close();
  } finally {
    await s.stop();
    fs.rmSync(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
