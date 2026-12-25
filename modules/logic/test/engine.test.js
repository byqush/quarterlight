// The promises of the signal engine: wires always work, whatever happens to the gadgets, the room or the server.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { calm, sleep, timed } from '../../../tools/testkit.mjs';
import { arrival } from '../shared/motion.js';
import { offsetTo } from '../shared/ports.js';
import { stage } from './stage.js';

const wire = (o, from, to, i) => ({ o, to: to.id, i, at: offsetTo(from, to) });
const wiresOf = (st, prop) => st.room.props.get(prop.id).data.wires;
/** The average time of the engine per tick over n ticks, while `work` runs before each of them. */
async function measure(st, n, work) {
  const { graph } = st, tick = graph.tick.bind(graph);
  let sum = 0, count = 0, worst = 0;
  graph.tick = (dt, now) => { const t0 = performance.now(); work(count); tick(dt, now); const ms = performance.now() - t0; sum += ms; worst = Math.max(worst, ms); count++; };
  await st.tick(n);
  graph.tick = tick;
  return { avg: sum / count, worst };
}

timed('500 gadgets with 1000 wires stay far below the budget', async () => {
  const st = await stage();
  try {
    const all = Array.from({ length: 500 }, (_, i) => st.put(['logic:memory', 'logic:gate', 'logic:counter', 'logic:lamp', 'logic:delay'][i % 5], 15 + (i % 25) * 3.9, 8, 15 + Math.floor(i / 25) * 4.8, { data: i % 5 === 1 ? { rule: 'any' } : {} }));
    const memories = all.filter(p => p.type === 'logic:memory');
    // memory -> gate -> counter and lamp, counter -> delay, and gates of other rows: 1000 in all
    let laid = 0;
    const lay = (a, out, b, input) => { if (laid < 1000 && a && b && a !== b) { st.wire(a, out, b, input); laid++; } };
    for (let i = 0; i < 500; i += 5) { lay(all[i], 'state', all[i + 1], 'in'); lay(all[i + 1], 'out', all[i + 2], 'add'); lay(all[i + 1], 'out', all[i + 3], 'light'); lay(all[i + 2], 'full', all[i + 4], 'in'); }
    for (let k = 1; laid < 1000; k++) for (let i = 0; i < 500; i += 5) lay(all[i], 'state', all[(i + k * 5 + 1) % 500], 'in');
    assert.equal(st.graph.wires.size, 1000);
    await st.tick(30);
    const { avg, worst } = await calm(() => measure(st, 30, n => st.kernel.use('logic').feed(st.room, memories[n % memories.length].id, 'flip')), { samples: 3, by: m => m.avg, enough: 1.2 });
    console.log(`  500 gadgets, 1000 wires, one switch thrown in every tick: ${avg.toFixed(2)} ms on average, ${worst.toFixed(2)} ms at worst`);
    assert.ok(avg < 2, `${avg} ms`);
  } finally { await st.stop(); }
});

test('wires in a circle get hot, slow nobody down, and recover', async () => {
  const st = await stage();
  try {
    const [a, b] = [50, 54].map(x => st.put('logic:counter', x, 8, 50, { data: { target: 1 } })), other = st.put('logic:counter', 60, 8, 50, { data: { target: 900 } });
    st.wire(a, 'full', b, 'add'); st.wire(b, 'full', a, 'add');      // each rings the other, for ever
    const gates = Array.from({ length: 7 }, (_, i) => st.put('logic:gate', 40 + i * 2, 8, 60, { data: { rule: 'none' } }));       // seven NOTs in a ring never agree
    gates.forEach((g, i) => st.wire(g, 'out', gates[(i + 1) % 7], 'in'));
    const { feed } = st.kernel.use('logic');
    feed(st.room, a.id, 'add');
    await st.until(() => [a, b].some(p => st.shown(p).hot), 1000, 'the counters to get hot');
    await st.until(() => gates.some(p => st.shown(p).hot), 1000, 'the gates to get hot');
    const before = st.shown(other).n, { avg } = await measure(st, 20, () => feed(st.room, other.id, 'add'));
    assert.ok(avg < 2, `${avg} ms per tick beside a loop`);
    assert.ok(st.shown(other).n >= before + 20, 'its neighbour counts on');
    st.graph.unlink({ from: b.id, out: 'full', to: a.id, in: 'add' });
    st.graph.unlink({ from: gates[6].id, out: 'out', to: gates[0].id, in: 'in' });
    await st.until(() => [a, b, ...gates].every(p => !st.shown(p).hot), 7000, 'everything to cool down');
    assert.deepEqual(gates.map(p => st.shown(p).on), [true, false, true, false, true, false, true], 'levels are right again after the heat');
    const rang = st.shown(b).full ?? 0;
    feed(st.room, a.id, 'add');
    assert.equal(st.shown(b).full, rang + 1, 'it listens again');

    // a long way round: more gadgets than one tick has deliveries
    const ring = Array.from({ length: 300 }, (_, i) => st.put('logic:counter', 15 + (i % 30) * 3, 8, 70 + Math.floor(i / 30) * 3, { data: { target: 1 } }));
    ring.forEach((m, i) => st.wire(m, 'full', ring[(i + 1) % 300], 'add'));
    feed(st.room, ring[0].id, 'add');
    await st.until(() => ring.some(p => st.shown(p).hot), 4000, 'the long ring to get hot');
    assert.equal(st.graph.queue.length, 0);
  } finally { await st.stop(); }
});

test('copies, turned and mirrored copies, and an undo are wired among themselves', async () => {
  const st = await stage();
  try {
    const { ann } = st;
    const lever = st.put('logic:lever', 40, 8, 40, { yaw: 0.5 }), gate = st.put('logic:gate', 43, 8, 41), lamp = st.put('logic:lamp', 43, 8, 45), far = st.put('logic:lamp', 90, 8, 90);
    st.wire(lever, 'on', gate, 'in'); st.wire(gate, 'out', lamp, 'light'); st.wire(gate, 'out', far, 'light');
    const group = [lever, gate, lamp];
    /** Places the group the way a browser does it: one message after the other, data as it was. */
    const paste = async (move, order = [0, 1, 2]) => {
      const out = [];
      for (const i of order) { const p = st.room.props.get(group[i].id), at = move(p); out[i] = (await ann.request('prop.place', { type: p.type, scale: 1, data: structuredClone(p.data), ...at })).prop; }
      return out;
    };
    const check = async (copy, what) => {
      const [l, g, m] = copy;
      await st.until(() => wiresOf(st, l)[0].to === g.id && wiresOf(st, g).some(w => w.to === m.id), 3000, `${what}: wires among the copies`);
      assert.ok(!wiresOf(st, g).some(w => w.to === lamp.id), `${what}: no wire to the original lamp`);
      assert.ok(wiresOf(st, g).some(w => w.to === far.id), `${what}: what was not copied stays connected`);
      st.engine.out(l, 'on', true);
      assert.equal(st.shown(m).on, true, `${what}: the copy works`);
      st.engine.out(l, 'on', false);
      assert.equal(st.shown(m).on, false);
      assert.equal(st.shown(lamp).on, false, `${what}: the original stays dark`);
    };
    await check(await paste(p => ({ x: p.x + 20, y: p.y, z: p.z, yaw: p.yaw })), 'a copy');
    await check(await paste(p => ({ x: p.x, y: p.y, z: p.z + 20, yaw: p.yaw }), [2, 0, 1]), 'a copy in another order');
    await check(await paste(p => ({ x: 70 + p.z, y: p.y, z: 60 - (p.x - 40), yaw: p.yaw + Math.PI / 2 })), 'a turned copy');
    await check(await paste(p => ({ x: 120 - p.x, y: p.y, z: p.z - 20, yaw: -p.yaw })), 'a mirrored copy');

    // the lamp is taken away and comes back with another id
    const [saved] = [structuredClone(st.room.props.get(lamp.id))];
    await ann.request('prop.remove', { ids: [lamp.id] });
    await st.tick(8);
    const { prop: back } = await ann.request('prop.place', { type: saved.type, x: saved.x, y: saved.y, z: saved.z, yaw: saved.yaw, scale: 1, data: saved.data });
    await st.until(() => wiresOf(st, gate).some(w => w.to === back.id), 3000, 'the wire to the lamp that came back');
    st.engine.out(lever, 'on', true);
    assert.equal(st.shown(back).on, true);

    // `at` follows a move
    await ann.request('prop.update', { id: back.id, patch: { x: back.x + 3 } });
    await st.until(() => { const w = wiresOf(st, gate).find(x => x.to === back.id); return Math.abs(w.at[0] - offsetTo(gate, st.room.props.get(back.id))[0]) < 0.01; }, 3000, 'the new offset');
  } finally { await st.stop(); }
});

test('a restart changes nothing: counter, memory, a waiting delay, a lamp that a button lit', async () => {
  const data = path.resolve('.tmp', 'W06.1', `data-${process.pid}`);
  fs.rmSync(data, { recursive: true, force: true });
  let ids, slug, st = await stage({ data });
  try {
    const counter = st.put('logic:counter', 50, 8, 50, { data: { target: 9 } }), memory = st.put('logic:memory', 52, 8, 50), delay = st.put('logic:delay', 54, 8, 50, { data: { seconds: 1.5 } });
    const button = st.put('logic:button', 56, 8, 50), lamp = st.put('logic:lamp', 58, 8, 50), after = st.put('logic:counter', 54, 8, 54), marks = st.put('logic:counter', 52, 8, 54), nowhere = st.put('logic:gate', 60, 8, 50);
    st.wire(button, 'pressed', lamp, 'light'); st.wire(button, 'pressed', counter, 'add'); st.wire(delay, 'out', after, 'add'); st.wire(memory, 'state', marks, 'add');
    // of the lamps of the shelf one is lit by now, the other waits for a press
    const street = st.put('core:lamp-street', 62, 8, 54), other = st.put('logic:button', 64, 8, 50), waits = st.put('core:lamp-street', 66, 8, 54);
    st.wire(button, 'pressed', street, 'light'); st.wire(other, 'pressed', waits, 'light');
    // a wire that leads nowhere is forgotten when the world opens
    st.room.props.update(nowhere.id, { data: { wires: [{ o: 'out', to: 'p-gone', i: 'in', at: [1, 0, 0] }] } });
    const { feed } = st.kernel.use('logic');
    for (let i = 0; i < 5; i++) st.engine.out(button, 'pressed');
    feed(st.room, memory.id, 'on');
    feed(st.room, delay.id, 'in');
    assert.equal(st.shown(counter).n, 5); assert.equal(st.shown(lamp).on, true); assert.equal(st.shown(marks).n, 1);
    ids = Object.fromEntries(Object.entries({ counter, memory, delay, lamp, after, marks, nowhere, street, waits }).map(([k, p]) => [k, p.id]));
    slug = st.world.slug;
    await st.stop();

    st = await stage({ data });                                  // Ann's stage of today, and yesterday's world beside it
    const world = st.kernel.worlds.bySlug(slug), room = await st.kernel.rooms.open(world.id, { keep: true }), shown = id => room.state.get(`logic.s.${id}`, {});
    assert.equal(shown(ids.counter).n, 5, 'the counter');
    assert.equal(shown(ids.memory).on, true, 'the memory');
    assert.equal(shown(ids.lamp).on, true, 'the lamp');
    assert.deepEqual([!!shown(ids.street).off, shown(ids.waits).off], [false, true], 'and those of the street');
    assert.equal(shown(ids.marks).n, 1, 'coming back is not an event: nothing was counted twice');
    assert.deepEqual(room.props.get(ids.nowhere).data.wires, []);
    await st.until(() => shown(ids.after).n === 1, 3000, 'the signal that was waiting when the server stopped');

    // a private round of the same world starts fresh
    const round = await st.kernel.rooms.open(world.id, { instance: 'round', members: [st.ann.me.id] });
    assert.equal(round.state.get(`logic.s.${ids.counter}`, {}).n, 0);
    round.close();
    room.props.remove(ids.counter);
    room.close();
    assert.equal(st.kernel.store._for('logic').get(`world:${world.id}`, `state.${ids.counter}`), undefined, 'what is gone is not remembered');
  } finally { await st.stop(); fs.rmSync(data, { recursive: true, force: true }); }
});

test('buttons into a gate count one by one, also after a restart, and two buttons on a lamp stay a two-way switch', async () => {
  const data = path.resolve('.tmp', 'L06', `gate-${process.pid}`);
  fs.rmSync(data, { recursive: true, force: true });
  let st = await stage({ data });
  try {
    const [a, b] = [40, 42].map(x => st.put('logic:button', x, 8, 40)), press = p => st.engine.out(p, 'pressed'), expected = { all: [false, false, true, false, false], any: [false, true, true, true, false], one: [false, true, false, true, false], none: [true, false, false, false, true] };
    for (const [rule, want] of Object.entries(expected)) {
      const gate = st.put('logic:gate', 44, 8, 40, { data: { rule } }), got = [st.shown(gate).on];
      st.wire(a, 'pressed', gate, 'in'); st.wire(b, 'pressed', gate, 'in');
      for (const p of [a, b, a, b]) { press(p); got.push(st.shown(gate).on); }
      assert.deepEqual(got.slice(1), want.slice(1), rule);
      st.room.props.remove(gate.id);
    }
    const lamp = st.put('logic:lamp', 46, 8, 40), gate = st.put('logic:gate', 48, 8, 40);
    for (const p of [a, b]) { st.wire(p, 'pressed', lamp, 'light'); st.wire(p, 'pressed', gate, 'in'); }
    assert.deepEqual([a, b, a, b].map(p => { press(p); return !!st.shown(lamp).on; }), [true, false, true, false]);
    press(a);
    const { slug } = st.world;
    await st.stop();
    st = await stage({ data });
    const world = st.kernel.worlds.bySlug(slug), room = await st.kernel.rooms.open(world.id, { keep: true });
    assert.deepEqual([1, 2], [room.state.get(`logic.s.${gate.id}`).n, room.state.get(`logic.s.${gate.id}`).of]);
    room.data.logic.nodes.get(b.id).out('pressed');
    assert.equal(room.state.get(`logic.s.${gate.id}`).on, true, 'the first button still counts');
    room.close();
  } finally { await st.stop(); fs.rmSync(data, { recursive: true, force: true }); }
});

test('a button that goes takes along what it has flipped: the door follows its plate again', async () => {
  const st = await stage();
  try {
    const door = st.put('logic:door', 50, 8, 50), plate = st.put('logic:plate', 54, 8, 50), open = () => st.engine.node(door).on('open');
    st.wire(plate, 'on', door, 'open');
    for (const how of ['cut', 'removed']) {
      const button = st.put('logic:button', 46, 8, 50);
      st.wire(button, 'pressed', door, 'open');
      st.engine.out(button, 'pressed');
      assert.equal(open(), true);
      if (how === 'cut') st.graph.unlink({ from: button.id, out: 'pressed', to: door.id, in: 'open' }); else st.room.props.remove(button.id);
      await st.tick(2);
      const got = [open()];
      for (const on of [true, false]) { st.engine.out(plate, 'on', on); got.push(open()); }
      assert.deepEqual(got, [false, true, false], how);
    }
  } finally { await st.stop(); }
});

test('a world that was saved with a door the wrong way round is put right when it opens', async () => {
  const data = path.resolve('.tmp', 'L06', `flip-${process.pid}`);
  fs.rmSync(data, { recursive: true, force: true });
  let st = await stage({ data });
  try {
    const door = st.put('logic:door', 50, 8, 50), plate = st.put('logic:plate', 54, 8, 50), other = st.put('logic:door', 40, 8, 50), button = st.put('logic:button', 44, 8, 50);
    st.wire(plate, 'on', door, 'open'); st.wire(button, 'pressed', other, 'open');
    st.engine.out(button, 'pressed');
    const { slug, id } = st.world;
    await st.stop();
    st = await stage({ data });
    const store = st.kernel.store._for('logic'), key = `state.${door.id}`;
    store.set(`world:${id}`, key, { ...store.get(`world:${id}`, key), f: { open: true } });      // what the wire of a button left behind before it took its flip along
    const room = await st.kernel.rooms.open(st.kernel.worlds.bySlug(slug).id, { keep: true }), open = p => room.data.logic.nodes.get(p.id).on('open');
    assert.deepEqual([open(door), open(other)], [false, true], 'and what a button that is still there has flipped stays');
    room.data.logic.nodes.get(plate.id).out('on', true);
    assert.equal(open(door), true);
    room.close();
  } finally { await st.stop(); fs.rmSync(data, { recursive: true, force: true }); }
});

test('a counter whose target comes down below its number starts over, without a ring, and rings again', async () => {
  const st = await stage();
  try {
    const { feed } = st.kernel.use('logic'), rings = st.put('logic:counter', 52, 8, 40, { data: { target: 9999 } }), again = st.put('logic:counter', 50, 8, 40, { data: { target: 10, again: true } }), once = st.put('logic:counter', 54, 8, 40, { data: { target: 3, again: false } });
    const add = (p, times) => { for (let i = 0; i < times; i++) feed(st.room, p.id, 'add'); }, set = async (p, data) => { st.room.props.update(p.id, { data }); await st.tick(2); };
    st.wire(again, 'full', rings, 'add');
    add(again, 5);
    await set(again, { target: 3 });
    assert.deepEqual([st.shown(again).n, st.shown(rings).n], [0, 0], 'a setting rings no bell');
    add(again, 7);
    assert.deepEqual([st.shown(again).n, st.shown(rings).n], [1, 2]);
    add(once, 5);
    await set(once, { target: 2 });
    assert.equal(st.shown(once).n, 5, 'it has rung already, and rings once only');
    await set(once, { again: true });
    assert.equal(st.shown(once).n, 0, 'unless it is told to start over');
  } finally { await st.stop(); }
});

test('wires to things that are gone make room when their place is needed', async () => {
  const st = await stage();
  try {
    const { ann } = st, button = st.put('logic:button', 60, 8, 60), saved = () => st.room.props.get(button.id).data.wires, lay = (to, more) => ann.request('logic.wire', { from: button.id, out: 'pressed', to: to.id, in: 'light', ...more });
    const lamps = Array.from({ length: 24 }, (_, i) => st.put('logic:lamp', 40 + i, 8, 50));
    st.room.props.update(button.id, { data: { wires: lamps.map(l => wire('pressed', button, l, 'light')) } });
    await st.until(() => st.graph.wires.size === 24);
    const more = st.put('logic:door', 60, 8, 55);
    await assert.rejects(lay(more, { in: 'open' }), /24 wires can leave one machine\. Cut one/);
    await lay(lamps[3], { in: 'light' });
    st.room.props.remove(lamps[5].id); st.room.props.remove(lamps[6].id);
    assert.equal(saved().length, 24, 'an undo may still bring them back');
    await lay(more, { in: 'open' });
    assert.deepEqual([saved().length, st.graph.wires.size, saved().some(w => w.to === lamps[5].id), saved().some(w => w.to === lamps[6].id)], [24, 23, false, true], 'the oldest goes, the other one still waits');
    // another port for the same two machines takes the place of the old wire, also when the machine is full
    await lay(more, { in: 'toggle', oldOut: 'pressed', oldIn: 'open' });
    assert.deepEqual(saved().filter(w => w.to === more.id).map(w => w.i), ['toggle']);
    const { wires } = await lay(more, { in: 'open', oldOut: 'pressed', oldIn: 'toggle', ask: true });
    assert.deepEqual([wires.at(-1).i, saved().at(-1).i], ['open', 'toggle'], 'who only asks changes nothing');
  } finally { await st.stop(); }
});

test('a gadget that breaks does not take the others with it', async () => {
  const st = await stage();
  try {
    const source = st.put('logic:memory', 50, 8, 50), bad = st.put('logic:gate', 52, 8, 50), good = st.put('logic:lamp', 54, 8, 50), button = st.put('logic:button', 64, 8, 61);
    st.wire(source, 'state', bad, 'in'); st.wire(source, 'state', good, 'light');
    const node = st.engine.node(bad), { error } = st.graph.k.log;
    let logged = 0;
    st.graph.k.log.error = () => { logged++; };
    node.behaviour = { input() { throw new Error('broken on purpose'); }, tick() { throw new Error('this one too'); } };
    st.kernel.use('logic').feed(st.room, source.id, 'on');
    assert.equal(st.shown(good).on, true);
    await st.tick(30);
    assert.ok(logged >= 3 && logged <= 5, `${logged} lines in the log`);
    st.engine.node(button).behaviour = { use() { throw new Error('and this'); } };
    await st.walk(st.ann, 64, 8, 62.5);
    await assert.rejects(st.ann.request('prop.use', { id: button.id }), /jammed/);
    st.graph.k.log.error = error;
    st.kernel.use('logic').feed(st.room, source.id, 'off');
    assert.equal(st.shown(good).on, false);
    assert.ok(st.kernel.modules.list().find(m => m.id === 'logic').on);
  } finally { await st.stop(); }
});

test('what the six circuits do', async () => {
  const st = await stage();
  try {
    const { feed } = st.kernel.use('logic'), sum = (x, z) => st.put('logic:counter', x, 8, z, { data: { target: 9999 } }), n = p => st.shown(p).n;
    // gate
    const [a, b] = [40, 42].map(x => st.put('logic:memory', x, 8, 40)), expected = { all: [false, false, true], any: [false, true, true], one: [false, true, false], none: [true, false, false] };
    for (const [rule, want] of Object.entries(expected)) {
      const gate = st.put('logic:gate', 44, 8, 40, { data: { rule } });
      st.wire(a, 'state', gate, 'in'); st.wire(b, 'state', gate, 'in');
      const got = [st.shown(gate).on];
      feed(st.room, a.id, 'on'); got.push(st.shown(gate).on);
      feed(st.room, b.id, 'on'); got.push(st.shown(gate).on);
      assert.deepEqual(got, want, rule);
      assert.deepEqual([st.shown(gate).n, st.shown(gate).of], [2, 2]);
      feed(st.room, a.id, 'off'); feed(st.room, b.id, 'off');
      st.room.props.remove(gate.id);
    }
    // counter: rings at three, starts over, can be taken back
    const counter = st.put('logic:counter', 50, 8, 40), rings = sum(52, 40);
    st.wire(counter, 'full', rings, 'add');
    for (const step of ['add', 'add', 'sub', 'add']) feed(st.room, counter.id, step);
    assert.equal(n(counter), 2); assert.equal(n(rings), 0);
    feed(st.room, counter.id, 'add');
    assert.equal(n(counter), 0); assert.equal(n(rings), 1);
    feed(st.room, counter.id, 'sub');
    assert.equal(n(counter), 0);
    // delay: later, and never when it is told to forget
    const delay = st.put('logic:delay', 56, 8, 40, { data: { seconds: 0.4 } }), late = sum(58, 40);
    st.wire(delay, 'out', late, 'add');
    feed(st.room, delay.id, 'in'); feed(st.room, delay.id, 'in');
    assert.equal(st.shown(delay).n, 2); assert.equal(n(late), 0);
    await st.until(() => n(late) === 2, 1500);
    assert.equal(st.shown(delay).t1, undefined);
    feed(st.room, delay.id, 'in'); feed(st.room, delay.id, 'cancel');
    // clock: runs by itself, and with a wire only while that is on
    const clock = st.put('logic:clock', 62, 8, 40, { data: { seconds: 0.2 } }), ticks = sum(64, 40), dice = st.put('logic:dice', 66, 8, 40, { data: { ways: 4 } }), ways = ['one', 'two', 'three', 'four'].map((o, i) => { const c = sum(66 + i, 44); st.wire(dice, o, c, 'add'); return c; });
    st.wire(clock, 'tick', ticks, 'add');
    await sleep(1100);
    assert.ok(n(ticks) >= 4 && n(ticks) <= 6, `${n(ticks)} ticks in 1.1 s`);
    assert.equal(n(late), 2, 'a cancelled signal never comes');
    st.wire(a, 'state', clock, 'run');
    const stopped = n(ticks);
    await sleep(450);
    assert.equal(n(ticks), stopped); assert.equal(st.shown(clock).on, false);
    feed(st.room, a.id, 'on');
    await st.until(() => n(ticks) > stopped, 1000);
    for (let i = 0; i < 40; i++) { feed(st.room, dice.id, 'roll'); if (i % 10 === 9) await st.tick(1); }
    assert.equal(ways.reduce((s, c) => s + n(c), 0), 40);
    assert.ok(ways.every(c => n(c) > 0), 'every way comes up');
  } finally { await st.stop(); }
});

test('Hand in Hand: two people walk to the win, the house shuts behind them, and one alone makes it too', { timeout: 120000 }, async () => {
  const st = await stage();
  try {
    const { ann } = st, bob = await st.s.client({ name: 'Bob' }), wins = [];
    await bob.enter(st.world.slug);
    st.kernel.bus.on('logic:win', ({ userId }) => wins.push(userId));
    const before = new Set(st.room.props.all().map(p => p.id));
    await ann.request('logic.kit', { kit: 'together', at: [64, 7, 60], rot: 0 });
    const made = st.room.props.all().filter(p => !before.has(p.id)), X = 54, Z = 7;                          // the corner of the kit in the world
    const all = type => made.filter(p => p.type === type), find = (type, x, z) => all(type).find(p => Math.hypot(p.x - X - x, p.z - Z - z) < 0.6);
    const doors = all('logic:door'), closed = () => doors.filter(d => !st.shown(d).open).length, game = find('logic:game', 15.5, 49.2);
    const playing = () => st.room.state.get(`logic.game.${game.id}`);
    await st.until(() => st.graph.wires.size > 60, 3000, 'the wires');
    assert.equal(doors.length, 7); assert.equal(closed(), 7);

    const body = c => st.room.players.get(c.me.id);
    /** On foot along these points, no faster than people run. The room refuses steps through walls and closed doors. */
    async function go(c, ...points) {
      await sleep(80);                                                                                         // news of a teleport arrives first
      let { x, z } = body(c), at = performance.now();
      for (const [lx, lz] of points) {
        const tx = lx + X, tz = lz + Z;
        while (Math.hypot(tx - x, tz - z) > 0.01) {
          await sleep(45);
          const t = performance.now(), far = Math.hypot(tx - x, tz - z), l = Math.min(1, Math.min(0.6, (t - at) * 0.008) / far);
          at = t; x += (tx - x) * l; z += (tz - z) * l;
          c.move(x, 8, z);
        }
        await st.until(() => Math.hypot(body(c).x - tx, body(c).z - tz) < 0.1, 1000, `${c.me.name} to reach ${lx}, ${lz}`);
      }
    }
    const open = (x, z) => st.until(() => { const s = st.shown(find('logic:door', x, z + 0.5)); return s.open && st.room.now > arrival(s.track) + 100; }, 4000, `the door at ${x}, ${z}`);
    const press = (c, x) => c.request('prop.use', { id: find('logic:button', x, 12.6).id });

    // two of them
    await st.walk(ann, X + 9.4, 8, Z + 52); await st.walk(bob, X + 10.6, 8, Z + 52);
    await Promise.all([go(ann, [9.4, 45], [4.5, 42]), go(bob, [10.6, 45], [15.5, 42])]);
    assert.ok(playing()?.players.length === 2, 'both are in the game');
    await open(10, 37);
    await Promise.all([go(ann, [9, 40], [9, 35.4], [5, 33.2]), go(bob, [11, 40], [11, 35.4], [15, 33.6])]);
    await open(15, 31);
    await go(bob, [15, 28.6]); await open(5, 31);
    await go(ann, [5, 28.6]); await open(15, 26);
    await go(bob, [15, 23.4]); await open(5, 26); await open(10, 18);
    await Promise.all([go(ann, [5, 20], [9, 19.6], [9, 17], [5.2, 13.5]), go(bob, [15, 20], [11, 19.6], [11, 17], [14.8, 13.5])]);
    for (let i = 0; i < 4; i++) { await press(ann, 4); await press(bob, 16); await sleep(320); }
    await open(10, 9);
    await st.until(() => playing()?.phase === 'on', 9000, 'the game to begin');
    await go(ann, [9, 11], [9, 7]);
    await st.until(() => playing().players.find(p => p.id === ann.me.id).state === 'home', 2000, 'Ann to be home');
    assert.deepEqual([wins.length, playing().phase], [0, 'on'], 'nobody has won before both are there');
    await go(bob, [11, 11], [11, 7]);
    await st.until(() => wins.length === 2, 2000, 'both to win');
    assert.deepEqual(new Set(wins), new Set([ann.me.id, bob.me.id]));

    // home by teleporter, and nothing is open for the next ones
    await Promise.all([go(ann, [9.6, 3.8]), go(bob, [10.4, 3.8])]);
    await st.until(() => [ann, bob].every(c => body(c).z > Z + 48), 4000, 'the way home');
    await st.until(() => closed() === 7, 4000, 'the house to shut');

    // whoever is inside when everything shuts still has a way on or back
    const shut = () => { for (const p of all('logic:gate').filter(g => g.data.rule === 'none' && g.data.wires.length > 3)) st.engine.out(p, 'out', false), st.engine.out(p, 'out', true); };
    for (const [x, z, button] of [[15, 29.4, [18.98, 29.4]], [5, 29.4, [1.02, 29.4]]]) {
      await st.walk(ann, X + x, 8, Z + z);
      shut();
      await st.until(() => closed() === 7, 3000, 'all doors to shut');
      await go(ann, [button[0] > 10 ? 17 : 3, 29.4]);
      await ann.request('prop.use', { id: find('logic:button-wall', ...button).id });
      await open(x, 31);
    }

    // Ann alone, all the way
    await st.until(() => !playing(), 12000, 'the result to be read');
    await st.walk(ann, X + 9.4, 8, Z + 52);
    await go(ann, [9.4, 45], [4.5, 42], [15.5, 42]); await open(10, 37);
    await go(ann, [11, 40], [11, 35.4], [5, 33.2]); await open(15, 31);
    await go(ann, [15, 33.4], [15, 28.6]); await open(5, 31);
    await go(ann, [15, 33.6], [5, 33.6], [5, 28.6]); await open(15, 26);
    await go(ann, [5, 33.6], [15, 33.6], [15, 23.4]); await open(10, 18);
    await go(ann, [15, 20], [10, 19.6], [10, 17]);
    const sum = find('logic:counter', 6.3, 10.5), last = find('logic:door', 10, 9.5);
    for (let i = 0; i < 9 && !st.shown(last).open; i++) { await go(ann, [5.6, 13]); await press(ann, 4); await go(ann, [14.4, 13]); await press(ann, 16); }
    assert.ok(st.shown(sum).n >= 8);
    await open(10, 9);
    await go(ann, [10, 11], [10, 7]);
    await st.until(() => wins.length === 3, 2000, 'Ann to win alone');
  } finally { await st.stop(); }
});
