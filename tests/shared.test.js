import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCell, cellNum, cellShape, cellRot, cellFlip, cellBoxes } from '../shared/cells.js';
import { rleEncode, rleDecode, encodeChunk, decodeChunk, encodeEdits, decodeEdits, encodePState, decodePState, encodeSnap, decodeSnap, encodeEState, decodeEState, opOf, OP } from '../shared/protocol.js';
import { check } from '../shared/schema.js';
import { Registries } from '../shared/registry.js';
import { Bus } from '../shared/bus.js';
import { rng, makeNoise } from '../shared/rng.js';

const near = (a, b, e = 0.02) => assert.ok(Math.abs(a - b) <= e, `${a} is not near ${b}`);

test('cells keep number, shape, rotation and flip', () => {
  for (const [n, s, r, f] of [[1, 0, 0, 0], [1023, 7, 3, 1], [500, 3, 2, 0]]) {
    const c = makeCell(n, s, r, f);
    assert.deepEqual([cellNum(c), cellShape(c), cellRot(c), cellFlip(c)], [n, s, r, f]);
    assert.ok(c <= 0xffff);
  }
  assert.equal(makeCell(0, 3, 1, 1), 0);
});

test('a slope at rotation 1 rises towards +X', () => {
  const boxes = cellBoxes(makeCell(1, 3, 1));
  const tall = boxes.reduce((a, b) => (b[4] > a[4] ? b : a)), low = boxes.reduce((a, b) => (b[4] < a[4] ? b : a));
  assert.ok(tall[0] >= low[0], 'the tallest step sits further along +X');
  assert.equal(tall[4], 1);
});

test('chunks survive the wire', () => {
  const cells = new Uint16Array(32768);
  const r = rng(7);
  for (let i = 0; i < 5000; i++) cells[r.int(0, 32767)] = r.int(0, 65535);
  const d = decodeChunk(new Uint8Array(encodeChunk(3, 5, 9, 77, rleEncode(cells))));
  assert.deepEqual([d.cx, d.cy, d.cz, d.version], [3, 5, 9, 77]);
  assert.deepEqual(rleDecode(d.pairs), cells);
  assert.throws(() => rleDecode(Uint16Array.from([1, 10])));
});

test('edits, bodies and entities survive the wire', () => {
  const e = decodeEdits(encodeEdits(4000000000, 12, [1, 2, 3, 65535, 511, 191, 511, 7]));
  assert.equal(e.opId, 4000000000); assert.equal(e.by, 12); assert.deepEqual([...e.cells], [1, 2, 3, 65535, 511, 191, 511, 7]);
  const body = { x: 12.5, y: 3.25, z: 400.125, yaw: 3, pitch: -1.2, vx: 5.2, vy: -9.81, vz: 0, mode: 'glide', flags: 9 };
  const p = decodePState(encodePState(99, 3, body));
  assert.equal(p.seq, 99); assert.equal(p.warp, 3); assert.equal(p.mode, 'glide'); assert.equal(p.flags, 9); near(p.yaw, 3); near(p.vy, -9.81); assert.equal(p.z, 400.125);
  const ent = { netId: 4, x: 1, y: 2, z: 3, qx: 0, qy: 0.7071, qz: 0, qw: 0.7071, vx: 1, vy: 2, vz: 30 };
  const s = decodeSnap(encodeSnap(123456789.5, [{ netId: 2, ...body }], [ent]));
  assert.equal(s.serverTime, 123456789.5); assert.equal(s.players[0].netId, 2); near(s.ents[0].qy, 0.7071); assert.equal(s.ents[0].netId, 4);
  const es = encodeEState(ent); assert.equal(opOf(es), OP.ESTATE); near(decodeEState(es).vz, 30);
});

test('schemas clean, refuse and drop', () => {
  const S = { text: 'string:1..10', n: 'int:0..5', mode: ['a', 'b'], tags: { list: 'string:1..5', max: 2 }, c: 'color?', deep: { opt: { x: 'num' } } };
  const good = check(S, { text: '  hi\u0000  there ', n: 3, mode: 'a', tags: ['x'], extra: 1 });
  assert.deepEqual(good, { ok: true, value: { text: 'hi there', n: 3, mode: 'a', tags: ['x'] } });
  for (const bad of [{ text: '', n: 3, mode: 'a', tags: [] }, { text: 'x', n: 3.5, mode: 'a', tags: [] }, { text: 'x', n: 3, mode: 'c', tags: [] }, { text: 'x', n: 3, mode: 'a', tags: ['1', '2', '3'] }, { text: 'x', n: NaN, mode: 'a', tags: [] }, { text: 'x', n: 1, mode: 'a', tags: [], c: 'red' }, null]) {
    assert.equal(check(S, bad).ok, false, JSON.stringify(bad));
  }
  const j = check({ d: 'json' }, { d: JSON.parse('{"__proto__": {"x": 1}, "ok": 1}') });
  assert.deepEqual(Object.keys(j.value.d), ['ok']);
});

test('registries refuse duplicates and bad ids', () => {
  const reg = new Registries();
  reg.props.add({ id: 'core:lamp', title: 'Lamp' });
  assert.throws(() => reg.props.add({ id: 'core:lamp' })); assert.throws(() => reg.props.add({ id: 'Lamp' }));
  const seen = []; reg.props.each(d => seen.push(d.id)); reg.props.add({ id: 'core:tree' });
  assert.deepEqual(seen, ['core:lamp', 'core:tree']);
});

test('one failing listener does not stop the others', async () => {
  const errors = []; const bus = new Bus((e, evt) => errors.push(evt)); const got = [];
  bus.on('x', () => { throw new Error('boom'); }); bus.on('x', v => got.push(v)); bus.on('x', async () => { throw new Error('later'); });
  bus.emit('x', 5); await new Promise(r => setTimeout(r, 5));
  assert.deepEqual(got, [5]); assert.equal(errors.length, 2);
});

test('the same seed gives the same world', () => {
  const a = makeNoise('seed'), b = makeNoise('seed'), c = makeNoise('other');
  let same = true, differs = false, lo = 9, hi = -9;
  for (let i = 0; i < 4000; i++) { const x = i * 0.137, y = i * 0.071; const v = a.fbm2(x, y); same &&= v === b.fbm2(x, y); differs ||= v !== c.fbm2(x, y); lo = Math.min(lo, v); hi = Math.max(hi, v); }
  assert.ok(same && differs); assert.ok(lo > -1.2 && hi < 1.2 && hi - lo > 0.6, `${lo}..${hi}`);
});
