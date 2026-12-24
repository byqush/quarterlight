// Instruments for builders and the city: nobody's light gets lost, nobody plays without being allowed to, and time belongs to the server clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { stage } from '../../logic/test/stage.js';
import { MSG, PROP } from '../shared/ids.js';
import { INSTRUMENTS, REFUSED, ROWS, STEPS, TUNES, blockOf, lit, notesOf, rowOf, stepAt, timeOfStep, withStep } from '../shared/defs/make.js';
import { SHEET_COUNT, chordOf, midiOf, score } from '../client/make/tunes.js';
import { thump } from '../client/make/door.js';
import { surprise } from '../client/make/grid.js';
import { Runner } from '../client/make/player.js';

const EMPTY = Array(ROWS).fill('0'.repeat(STEPS));
const count = rows => rows.join('').split('1').length - 1;

// ── pure ──────────────────────────────────────────────────────────────────
test('one cell changes and nothing else, and no change gives the very same rows', () => {
  const one = withStep(EMPTY, 3, 15, true);
  assert.equal(lit(one, 3, 15), true); assert.equal(count(one), 1); assert.equal(count(EMPTY), 0);
  assert.equal(withStep(one, 3, 15, true), one);
  assert.deepEqual(withStep(one, 3, 15, false), EMPTY);
});

test('every row and every note of every instrument has a name, and higher rows are higher notes', () => {
  for (const { value } of INSTRUMENTS) {
    const rows = Array.from({ length: ROWS }, (_, r) => rowOf(value, r));
    for (const r of rows) assert.ok(r.label && (r.drum || Number.isInteger(r.midi)), value);
    if (value !== 'drums') for (let i = 1; i < ROWS; i++) assert.ok(rows[i].midi > rows[i - 1].midi);
    for (let n = 0; n < notesOf(value); n++) assert.ok(blockOf(value, n).label);
  }
});

test('the step is a function of the clock and comes back to the same moment', () => {
  const now = Date.UTC(2026, 5, 1, 12, 0, 0, 77);
  for (const bpm of [50, 90, 137, 180]) {
    const n = Math.ceil(stepAt(now, bpm)), when = timeOfStep(n, bpm);
    assert.ok(when >= now && when - now <= 15000 / bpm);
    assert.ok(Math.abs(stepAt(when, bpm) - n) < 1e-3);
  }
});

test('a runner plays every step once, however unevenly it is called, and starts anew after a pause', () => {
  const run = new Runner(), out = [], stepMs = 125;
  let now = 10000;
  for (const gap of [80, 80, 5, 200, 80, 81, 79, 260, 80]) { run.run(now, 300, stepMs, 0, 'a', (n, when) => { out.push(n); assert.ok(when >= now); }); now += gap; }
  for (let i = 1; i < out.length; i++) assert.equal(out[i], out[i - 1] + 1);
  const last = out.at(-1);
  now += 60000;
  run.run(now, 300, stepMs, 0, 'a', n => out.push(n));
  assert.ok(out[out.indexOf(last) + 1] * stepMs >= now, 'nothing from the pause is made up for');
});

test('the band has at least four tunes, each bar is full, and each of them lasts long enough to be a tune', () => {
  assert.equal(SHEET_COUNT, TUNES.length); assert.ok(TUNES.length >= 4);
  assert.equal(midiOf('a4'), 69); assert.deepEqual(chordOf('Dm').notes, [2, 5, 9]);
  TUNES.forEach((t, i) => {
    const s = score(i), notes = s.teeth.flat().filter(Boolean);
    assert.ok(s.steps * s.stepMs > 20000, t.title);
    for (const e of notes) { assert.ok(e.drum || (e.midi >= 28 && e.midi <= 100), `${t.title}: ${e.midi}`); assert.ok(e.loud > 0 && e.loud <= 1); }
    assert.ok(notes.filter(e => e.part === 'lead').length > 30, t.title);
  });
});

test('the kick behind the door breathes with the evening', () => {
  assert.equal(thump('hush', 3), 0); assert.ok(thump('heart', 2) > 0); assert.equal(thump('heart', 1), 0); assert.equal(thump('groove', 1), 1); assert.ok(thump('thin', 1) < 1);
});

test('a surprise is a pattern the server would take', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const { value } of INSTRUMENTS) for (let i = 0; i < 20; i++) {
    const rows = surprise(value, rnd);
    assert.equal(rows.length, ROWS); assert.ok(rows.every(r => /^[01]{16}$/.test(r))); assert.ok(count(rows) >= 1, value);
  }
});

// ── the server ────────────────────────────────────────────────────────────
/** A world of Ann's with Bob in it, and what one needs around them. */
async function two(only = ['core', 'logic', 'club']) {
  const st = await stage({ only }), bob = await st.s.client({ name: 'Bob' });
  await bob.enter(st.world.slug);
  return Object.assign(st, { bob });
}
const refused = (promise, text) => assert.rejects(promise, err => { assert.match(err.message, text instanceof RegExp ? text : new RegExp(text.replace(/[.?]/g, '\\$&'))); return true; });

test('cells of a sequencer: merged one by one, refused to visitors, open when the builder says so', async t => {
  const st = await two();
  t.after(() => st.stop());
  const { ann, bob } = st, seq = st.put(PROP.sequencer, 64, 8, 60), rows = () => seq.data.rows;

  await refused(bob.request(MSG.step, { id: seq.id, row: 0, step: 0, on: true }), REFUSED);
  assert.equal(count(rows()), 0);

  st.room.props.update(seq.id, { data: { open: true } });
  const jobs = [];
  for (let step = 0; step < STEPS; step++) jobs.push(ann.request(MSG.step, { id: seq.id, row: 1, step, on: true }), bob.request(MSG.step, { id: seq.id, row: 6, step, on: true }));
  await Promise.all(jobs);
  assert.equal(count(rows()), 32, 'no light of either is lost');
  await Promise.all([ann.request(MSG.step, { id: seq.id, row: 1, step: 2, on: false }), bob.request(MSG.step, { id: seq.id, row: 6, step: 2, on: false })]);
  assert.equal(count(rows()), 30);

  await st.walk(bob, 64, 8, 100);
  await refused(bob.request(MSG.step, { id: seq.id, row: 0, step: 0, on: true }), 'Come closer');
  await refused(ann.request(MSG.step, { id: seq.id, row: 12, step: 0, on: true }), 'no such light');
  await refused(ann.request(MSG.step, { id: seq.id, row: 0, step: 20, on: true }), 'no such light');
  await assert.rejects(ann.request(MSG.step, { id: seq.id, row: 0.5, step: 0, on: 'yes' }));
  await refused(ann.request(MSG.step, { id: 'nothing', row: 0, step: 0, on: true }), 'no longer there');
  const note = st.put(PROP.note, 60, 8, 60);
  await refused(ann.request(MSG.step, { id: note.id, row: 0, step: 0, on: true }), 'no longer there');

  // a copy keeps the pattern and is a machine of its own
  const copy = st.put(PROP.sequencer, 68, 8, 60, { data: structuredClone(seq.data) });
  await ann.request(MSG.step, { id: copy.id, row: 0, step: 0, on: true });
  assert.equal(count(copy.data.rows), 31); assert.equal(count(rows()), 30);
});

test('a struck block is told to the others and not to the one who struck it, and only from close by', async t => {
  const st = await two();
  t.after(() => st.stop());
  const { ann, bob } = st, note = st.put(PROP.note, 64, 8, 62, { data: { note: 7 } });
  await st.walk(ann, 64, 8, 63);
  ann.clear(); bob.clear();
  await ann.request(MSG.play, { id: note.id, note: 30 });
  const heard = await bob.next(MSG.played);
  assert.equal(heard.id, note.id); assert.equal(heard.by, ann.me.id); assert.equal(heard.note, 7, 'the note comes from the block, not from the message');
  await ann.request(MSG.play, { id: note.id, note: 7 });
  await sleep(60);
  assert.equal(ann.got(MSG.played).length, 0);
  await st.walk(bob, 64, 8, 100);
  await refused(bob.request(MSG.play, { id: note.id, note: 7 }), 'too far away');
  st.room.props.remove(note.id);
  await refused(ann.request(MSG.play, { id: note.id, note: 7 }), 'no longer there');
});

test('wires: a button strikes a block, a lever runs a sequencer, both tell others', async t => {
  const st = await two();
  t.after(() => st.stop());
  const button = st.put('logic:button', 60, 8, 60), lever = st.put('logic:lever', 61, 8, 60), note = st.put(PROP.note, 64, 8, 60), second = st.put(PROP.note, 66, 8, 60), seq = st.put(PROP.sequencer, 70, 8, 60, { data: { bpm: 180, on: true } });
  await sleep(1300);                                       // gadgets of other modules are found once a second
  st.wire(button, 'pressed', note, 'strike'); st.wire(note, 'struck', second, 'strike');
  await st.tick(3);
  assert.equal(seq.data.on, true, 'a machine without a wire keeps its own switch');
  st.bob.clear();
  st.engine.out(button, 'pressed');
  const first = await st.bob.next(MSG.played, m => m.id === note.id), next = await st.bob.next(MSG.played, m => m.id === second.id);
  assert.ok(first.when > st.room.now - 500 && next.when >= first.when, 'both carry the moment at which they sound');

  st.wire(lever, 'on', seq, 'run');
  await st.until(() => seq.data.on === false, 3000, 'the lever that is off to stop the sequencer');
  await st.ann.request('prop.use', { id: lever.id }).catch(async () => { await st.walk(st.ann, 61, 8, 61); await st.ann.request('prop.use', { id: lever.id }); });
  await st.until(() => seq.data.on === true, 3000, 'the lever to start the sequencer');
  st.wire(seq, 'beat', second, 'strike');
  st.bob.clear();
  await st.bob.next(MSG.played, m => m.id === second.id, 3000);
  await st.bob.next(MSG.played, m => m.id === second.id, 3000);
});

test('without the module logic everything but the wires works', async t => {
  const s = await server({ only: ['core', 'club'] });
  t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann' }), world = await s.kernel.worlds.create({ name: 'Quiet', template: 'core:studio', ownerId: ann.me.id, visibility: 'public' });
  await ann.enter(world.slug);
  const room = s.kernel.rooms.byWorld(world.id)[0], add = (type, z) => room.props.add({ type, x: 64, y: 8, z, by: ann.me.id, data: {} }), seq = add(PROP.sequencer, 60), note = add(PROP.note, 62);
  await ann.request(MSG.step, { id: seq.id, row: 2, step: 2, on: true });
  assert.equal(count(seq.data.rows), 1);
  await ann.request(MSG.play, { id: note.id, note: 12 });
});

test('Overglass has the door of the Float and the band; the band changes its tune for everybody', async t => {
  const s = await server({ only: ['core', 'hub', 'club'] });
  t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' });
  await ann.enter('overglass'); await bob.enter('overglass');
  const room = [...s.kernel.rooms.byWorld(s.kernel.worlds.bySlug('overglass').id)][0], band = room.props.all(PROP.busker);
  assert.equal(band.length, 1);
  assert.equal(room.props.all('core:portal').filter(p => p.data.world === 'float').length, 1);
  const [b] = band, walk = async c => { room.players.get(c.me.id).teleport(b.x + 1.5, b.y, b.z); await c.next('you.warp'); c.move(b.x + 1.5, b.y, b.z); await sleep(80); };
  await walk(ann); await walk(bob);
  const seen = new Set([b.data.tune]);
  for (let i = 0; i < TUNES.length - 1; i++) {
    const { tune, title } = await ann.request('prop.use', { id: b.id });
    assert.equal(title, TUNES[tune].title); seen.add(tune);
    assert.ok(b.data.at > room.now, 'the first note is still to come, so nobody misses it');
    if (i === 0) await refused(bob.request('prop.use', { id: b.id }), 'winding');
    await sleep(1600);
  }
  assert.equal(seen.size, TUNES.length);
});
