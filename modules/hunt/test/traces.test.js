// Ida's traces: where they lie, who may read them, that each is written once, and that no word of them is served. Owner: W13.5.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CITY, MSG, PROP, TRIALS } from '../shared/ids.js';
import { TRACE } from '../shared/defs/traces.js';
import { phrasesOf, planOf, syllablesOf } from '../client/traces/words.js';
import { createRing } from '../client/traces/ring.js';
import { LAST, TRACES, book } from '../server/traces/book.js';
import { PLACES, machineAt } from '../server/traces/places.js';
import { server } from '../../../tools/testkit.mjs';

const HUNT = path.resolve(import.meta.dirname, '..');

test('thirteen traces, each with a place, and none gives an order for a trial', () => {
  assert.equal(TRACES.length, 13);
  assert.equal(new Set(TRACES.map(t => t.id)).size, 13);
  assert.equal(book.get('first').kind, 'tape');
  for (const t of TRACES) {
    assert.ok(['tape', 'note', 'label'].includes(t.kind) && t.title && t.place, t.id);
    assert.ok(t.trial === null || TRIALS.includes(t.trial), t.id);
    assert.ok(['first', 'lit', 'line-zero'].includes(t.id) || Object.values(PLACES).some(p => p.trace === t.id), `${t.id} lies somewhere`);
    assert.doesNotMatch(t.text, /\b(press|click|key|button|mouse|trial|quarter of)\b/i, `${t.id} does not talk about controls or trials`);
    if (t.kind === 'label') assert.ok(t.text === t.text.toUpperCase() && t.text.split(/\s+/).length <= 8, `${t.id}: capitals, eight words at most`);
  }
});

test('no line of the traces stands in a file that a browser can load', () => {
  const served = [];
  const walk = dir => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) walk(f); else served.push(f); } };
  walk(path.join(HUNT, 'client')); walk(path.join(HUNT, 'shared'));
  const lines = [...TRACES, LAST].filter(t => t.id !== 'lit').flatMap(t => t.text.split(/(?<=[.?!])\s+/)).filter(s => s.length > 16);
  for (const f of served.filter(f => /\.(js|css|json)$/.test(f))) {
    const text = fs.readFileSync(f, 'utf8');
    for (const line of lines) assert.ok(!text.includes(line), `${path.relative(HUNT, f)} holds "${line}"`);
  }
});

test('the voice says every word, in phrases one can read, in about the planned time', () => {
  for (const t of [...TRACES, LAST]) {
    const planned = 1.6 + t.text.length * 0.055, plan = planOf(t.text, planned), said = plan.lines.map(l => l.text).join(' ');
    assert.equal(said.replace(/[^a-z0-9]/gi, ''), t.text.replace(/[^a-z0-9]/gi, ''), t.id);
    assert.ok(plan.lines.every(l => l.text.length <= 104), t.id);
    assert.ok(plan.seconds < planned + 1, `${t.id}: ${plan.seconds} of ${planned}`);
    plan.lines.forEach((l, i) => assert.ok(!i || l.at >= plan.lines[i - 1].at + plan.lines[i - 1].seconds, t.id));
  }
  assert.deepEqual(phrasesOf('...'), []);
  assert.deepEqual(syllablesOf('Hello there'), syllablesOf('Hello there'));
});

test('without the mark the machine stands beside the lookout, without both nowhere', () => {
  const at = machineAt({ marks: { lookout: [{ x: 10, y: 5, z: 10 }] } });
  assert.ok(Math.hypot(at[0] - 10, at[2] - 10) < 5 && at[1] === 5);
  const own = machineAt({ marks: { lookout: [{ x: 10, y: 5, z: 10 }], 'ida-first': [{ x: 30, y: 5, z: 1, data: { yaw: 1 } }] } });
  assert.deepEqual(own.slice(0, 3), [30, 5, 1]);
  assert.ok(!machineAt({ marks: {} }));
});

test('the first trace is written once however often it is played, and only for whoever stands there', async () => {
  const s = await server({ only: ['core', 'hub', 'hunt'] }), k = s.kernel;
  try {
    const ann = await s.client({ name: 'Ann' }), id = k.users.byName('Ann').id;
    await ann.enter(CITY);
    const player = k.rooms.playerOf(id), room = player.room, machine = room.props.all(PROP.machine);
    assert.equal(machine.length, 1);
    const [m] = machine;
    assert.equal(m.data.trace, 'first');
    assert.ok(!JSON.stringify(m).includes('Ida.'), 'the thing itself does not carry the words');
    assert.ok(Math.hypot(m.x - room.world.spawn[0], m.z - room.world.spawn[2]) < 14, 'it is heard from the arrival pad');

    player.teleport(m.x + 30, m.y, m.z);
    await assert.rejects(ann.request('prop.use', { id: m.id }), /far/);
    await assert.rejects(ann.request(MSG.trace, { id: 'first' }), /front of it/);
    await assert.rejects(ann.request(MSG.trace, { id: 'stranger' }), /front of it/);
    await assert.rejects(ann.request(MSG.trace, { id: 'nothing' }), /nothing like that/);

    player.teleport(m.x + 1.2, m.y, m.z);
    const [a, b] = await Promise.all([ann.request('prop.use', { id: m.id }), ann.request('prop.use', { id: m.id })]);
    assert.equal(a.text, book.get('first').text); assert.equal(b.text, a.text);
    assert.deepEqual([a.fresh, b.fresh], [true, false]);
    await ann.request(MSG.trace, { id: 'first' });
    assert.equal(k.db.get('SELECT COUNT(*) AS n FROM hunt_traces WHERE user_id = ?', id).n, 1);
    const page = await ann.request(MSG.page, {});
    assert.equal(page.of, 13);
    assert.deepEqual(page.traces.map(t => [t.id, t.text]), [['first', a.text]]);
  } finally { await s.stop(); }
});

test('a tape plays for everybody of the party who stands around it, and is found by all of them', async () => {
  const s = await server({ only: ['core', 'hub', 'hunt', 'social'] }), k = s.kernel;
  try {
    const [ann, bob, cid, dan] = await Promise.all(['Ann', 'Bob', 'Cid', 'Dan'].map(name => s.client({ name }))), id = name => k.users.byName(name).id, who = name => k.rooms.playerOf(id(name));
    for (const c of [ann, bob, cid, dan]) await c.enter(CITY);
    const [m] = who('Ann').room.props.all(PROP.machine), members = ['Ann', 'Bob', 'Cid'].map(id);
    k.use('social').party = userId => (members.includes(userId) ? { id: 'p', leader: members[0], members } : null);
    who('Ann').teleport(m.x + 1.2, m.y, m.z); who('Bob').teleport(m.x + 8, m.y, m.z); who('Cid').teleport(m.x + 13, m.y, m.z); who('Dan').teleport(m.x + 2, m.y, m.z);
    let count = 0;
    const heard = bob.next(TRACE.heard, null, 5000).then(d => { count++; return d; });
    await ann.request('prop.use', { id: m.id });
    assert.deepEqual([(await heard).text, count], [book.get('first').text, 1]);
    const found = name => k.db.all('SELECT trace FROM hunt_traces WHERE user_id = ?', id(name)).map(r => r.trace);
    assert.deepEqual([found('Ann'), found('Bob')], [['first'], ['first']]);
    assert.deepEqual([found('Cid'), found('Dan')], [[], []], 'not from far away, and not for strangers');
    await assert.rejects((async () => { bob.clear(); await ann.request('prop.use', { id: m.id }); await bob.next(TRACE.heard, null, 400); })(), undefined, 'a second press does not start it anew for the others');
  } finally { await s.stop(); }
});

test('the telephone rings three rounds, then it is quiet, and rings at once for whoever walks up to it', t => {
  let clock = 1000, frame = null, rings = 0, marks = 0;
  const real = performance.now;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  performance.now = () => clock;
  t.after(() => { performance.now = real; });
  const player = { x: 9, y: 0, z: 0 }, none = { evening: false, contains(name) { return name === 'folk-evening' && this.evening; } };
  const app = {
    player, store: { get: () => 'play' }, travel: {}, ui: { anyOpen: () => false, root: { classList: none } }, bus: { on() {} }, settings: { get: () => 'speech' },
    engine: { onUpdate(fn) { frame = fn; } }, props: { all: () => [{ x: 0, y: 0, z: 0, data: { trace: 'first' } }] }, audio: { play: id => { if (id === 'hunt:ring') rings++; } },
    tryUse: () => ({ marker() { marks++; return () => { marks--; }; }, caption() {}, hint() {} }),
  };
  createRing({ app, page: { traces: [] }, inWorld: () => true }, { speaking: false });
  const go = s => { for (let i = 0; i < s * 5; i++) { clock += 200; t.mock.timers.tick(200); frame(); } };
  go(40);
  assert.equal(rings, 6, 'three times two rings');
  go(60);
  assert.deepEqual([rings, marks], [6, 1], 'then nobody is pressed any longer, but the mark stays');
  player.x = 2; go(1);
  assert.ok(rings > 6, 'whoever walks up to it hears it');
  go(40);
  const after = rings;
  go(100); assert.equal(rings, after, 'and has their peace again beside it');
  player.x = 9; go(100);
  assert.ok(rings > after, 'after three minutes it tries once more');
  none.evening = true; go(1);
  const dark = rings;
  go(200);
  assert.deepEqual([rings, marks], [dark, 0], 'while every lamp in the city is at stake it neither rings nor has a mark');
  none.evening = false; go(10);
  assert.equal(marks, 1);
});

test('every world of the house that has one gets exactly one, on ground where one can stand', async () => {
  const s = await server({}), k = s.kernel;
  try {
    const ann = await s.client({ name: 'Ann' }), id = k.users.byName('Ann').id, seen = [];
    for (const [slug, { trace }] of Object.entries(PLACES)) {
      if (!k.worlds.bySlug(slug)) continue;
      await ann.enter(slug);
      const { room } = k.rooms.playerOf(id);
      for (let i = 0; i < 40 && !room.props.all(PROP.machine).length && !room.props.all(PROP.note).length; i++) await new Promise(r => setTimeout(r, 50));
      const things = [...room.props.all(PROP.machine), ...room.props.all(PROP.note)];
      assert.equal(things.length, 1, slug);
      const [t] = things;
      assert.equal(t.data.trace, trace);
      assert.ok(room.space.fits?.(t.x + Math.sin(t.yaw) * 1.2, t.y + 0.1, t.z + Math.cos(t.yaw) * 1.2) ?? true, `${slug}: there is room before it`);
      seen.push(trace);
    }
    assert.ok(seen.length >= 9, `found ${seen.join()}`);
  } finally { await s.stop(); }
});

test('the label on the own marquee comes once, to its owner alone', async () => {
  const s = await server({ only: ['core', 'hub', 'hunt', 'worlds'] }), k = s.kernel;
  try {
    const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' }), [a, b] = ['Ann', 'Bob'].map(n => k.users.byName(n).id);
    const world = await k.worlds.create({ name: 'Ann was here', template: k.reg.templates.where(t => !t.system && !t.hidden)[0].id, ownerId: a, visibility: 'public' });
    await ann.enter(world.slug); await bob.enter(world.slug);
    const { room } = k.rooms.playerOf(a);
    let [slot] = room.props.all('worlds:slot');
    slot ??= room.props.add({ type: 'worlds:slot', x: world.spawn[0] + 1, y: world.spawn[1], z: world.spawn[2] }, { save: false });
    k.rooms.playerOf(b).teleport(slot.x, slot.y, slot.z + 1); k.rooms.playerOf(a).teleport(slot.x, slot.y, slot.z + 1);
    await assert.rejects(ann.request(MSG.trace, { id: 'lit' }), /front of it/);
    room.state.set('worlds.lit', true);
    k.bus.emit('worlds:ignite', { world, userId: a });
    const stuck = await ann.next(TRACE.stuck, null, 12000);
    assert.equal(stuck.prop, slot.id);
    assert.equal(stuck.lines.join(' '), 'LIT. KNEW YOU WOULD. IDA.');
    assert.equal((await ann.request(MSG.trace, { id: 'lit' })).text, 'LIT. KNEW YOU WOULD. IDA.');
    await assert.rejects(bob.request(MSG.trace, { id: 'lit' }), /front of it/);
  } finally { await s.stop(); }
});
