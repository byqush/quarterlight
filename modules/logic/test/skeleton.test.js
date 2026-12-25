// The seams between the five parts: wires, translation of signals, kits in every direction, and pure motion.
import test from 'node:test';
import assert from 'node:assert/strict';
import blocks from '../../../shared/blocks.js';
import { Registries } from '../../../shared/registry.js';
import core from '../../core/shared/index.js';
import logic from '../shared/index.js';
import { createPlan, facing, placePlan } from '../shared/kit.js';
import { KITS } from '../shared/kits/index.js';
import { arrival, headFor, phase, progress, shuttle, switched } from '../shared/motion.js';
import { check } from '../../../shared/schema.js';
import { server } from '../../../tools/testkit.mjs';
import { offsetTo, pointAt, wiresOf } from '../shared/ports.js';
import { stage } from './stage.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);

test('a mover that turns round half way never jumps', () => {
  let track = headFor(null, 1, 1000, 1000);
  near(progress(track, 0), 0); near(progress(track, 1500), 0.5); near(progress(track, 2500), 1);
  track = headFor(track, 0, 1500, 1000);
  near(progress(track, 1499), 0.5, 0.01); near(progress(track, 1501), 0.5, 0.01); near(progress(track, 2100), 0);
  assert.equal(arrival(track), 2000);
  for (let t = 0; t < 9000; t += 50) assert.ok(shuttle(t, 1000, 500) >= 0 && shuttle(t, 1000, 500) <= 1);
  const off = switched(null, false, 5000), on = switched(off, true, 9000);
  assert.equal(phase(off, 8000), 5000); assert.equal(phase(on, 9500), 5500);
});

test('offsets survive turning', () => {
  const a = { x: 3, y: 1, z: 4, yaw: 0.7 }, b = { x: 9, y: 2, z: -1 }, p = pointAt(a, offsetTo(a, b));
  near(p[0], 9, 0.01); near(p[1], 2, 0.01); near(p[2], -1, 0.01);
});

test('every kit can be planned and turned', () => {
  const reg = new Registries();
  blocks(reg); core(reg); logic(reg);
  for (const kit of KITS) {
    const plan = createPlan(kit, reg);
    assert.doesNotMatch(JSON.stringify([kit.title, plan.props]), /rooftop run|\bchange\b/i, `${kit.id}: the first name belongs to others, the second to the coins of the city`);
    for (let rot = 0; rot < 4; rot++) {
      const { min, max, props } = placePlan(plan, [100, 8, 100], rot), size = [max[0] - min[0] + 1, max[1] - min[1] + 1, max[2] - min[2] + 1];
      assert.deepEqual(size, rot % 2 ? [kit.size[2], kit.size[1], kit.size[0]] : kit.size, kit.id);
      assert.ok(min[0] <= 100 && max[0] >= 100 && min[1] === 8, `${kit.id} stands around its entrance`);
      const edge = [max[2], max[0], min[2], min[0]][rot];
      assert.equal(edge, 100, `${kit.id}, turned ${rot}: the entrance is on its edge`);
      for (const p of props) assert.ok(p.x >= min[0] && p.x <= max[0] + 1 && p.z >= min[2] && p.z <= max[2] + 1, `${kit.id}: ${p.type} is inside`);
    }
  }
  assert.equal(facing(0), 0); assert.equal(facing(Math.PI / 2), 1); assert.equal(facing(-Math.PI / 2), 3);
});

test('what is no wire is not there, and no machine of any module takes it', async () => {
  const good = { o: 'out', to: 'abc', i: 'in', at: [1, 2, 3] }, bad = [5, 'x', {}, { length: 2 }, [null], [5], [{}], [{ ...good, at: 'here' }], [{ ...good, at: [1, 2, null] }], [{ ...good, to: 7 }]];
  for (const wires of bad) assert.deepEqual(wiresOf({ wires }), [], JSON.stringify(wires));
  assert.deepEqual(wiresOf({ wires: [null, good, 7] }), [good]);
  assert.deepEqual([wiresOf({}), wiresOf(null), wiresOf({ wires: null })], [[], [], []]);
  const all = [good];
  assert.equal(wiresOf({ wires: all }), all, 'a clean list is not copied');

  const s = await server();
  try {
    const { reg } = s.kernel, machines = reg.kind('gadgets').all().filter(g => reg.props.has(g.id));
    assert.ok(machines.some(g => !g.id.startsWith('logic:')), 'there are machines of other modules');
    for (const { id, outs } of machines) {
      const { schema = {}, data } = reg.props.get(id);          // a lamp of another module may have no data at all
      if (!outs.length && !schema.wires) {          // no wire leaves it, so it has none, whatever somebody sends
        const r = check(schema, { ...data, wires: 5 });
        assert.ok(!r.ok || !('wires' in r.value), `${id} has no place for wires`);
        continue;
      }
      assert.ok(schema.wires, `${id} has a rule for its wires`);
      assert.ok(check({ wires: schema.wires }, { wires: [good] }).ok, `${id} takes a wire`);
      for (const wires of bad) assert.ok(!check({ wires: schema.wires }, { wires }).ok, `${id} takes ${JSON.stringify(wires)} for wires`);
    }
  } finally { await s.stop(); }
});

test('button, gate, lamp, door; a stranger cannot touch the wires', async () => {
  const st = await stage();
  try {
    const { ann } = st;
    const button = st.put('logic:button', 64, 8, 60), door = st.put('logic:door', 60, 8, 56), lamp = st.put('logic:lamp', 66, 8, 60);
    const plates = [50, 54].map(x => st.put('logic:plate', x, 8, 60)), gate = st.put('logic:gate', 52, 8, 58);
    await ann.request('logic.wire', { from: button.id, out: 'pressed', to: door.id, in: 'toggle' });
    for (const p of plates) st.wire(p, 'on', gate, 'in');
    st.wire(gate, 'out', lamp, 'light');
    assert.equal(st.shown(lamp).on, false);

    await st.walk(ann, 64, 8, 61.5);
    await ann.request('prop.use', { id: button.id });
    assert.equal(st.shown(door).open, true);
    await st.walk(ann, 50, 8, 60);
    await st.until(() => st.shown(plates[0]).on);
    assert.equal(st.shown(lamp).on, false, 'one plate is not enough');
    const bob = await st.s.client({ name: 'Bob' });
    await bob.enter(st.world.slug);
    await st.walk(bob, 54, 8, 60);
    await st.until(() => st.shown(lamp).on);
    await st.walk(bob, 60, 8, 70);
    await st.until(() => !st.shown(lamp).on);
    await assert.rejects(bob.request('logic.unwire', { from: button.id, out: 'pressed', to: door.id, in: 'toggle' }), /cannot build/);
    await assert.rejects(ann.request('logic.wire', { from: button.id, out: 'pressed', to: lamp.id, in: 'nothing' }), /cannot be connected like that/);

    // a whole game goes in and out without a trace
    const count = st.room.props.all().length, cell = st.room.voxels.get(64, 7, 40);
    await st.walk(ann, 64, 8, 62);
    const entrances = [[64, 7, 60], [60, 7, 64], [64, 7, 70], [70, 7, 64]];
    await assert.rejects(ann.request('logic.kit', { kit: 'together', at: [64, 7, 66], rot: 0 }), /People arrive/);
    for (let rot = 0; rot < 4; rot++) {
      await ann.request('logic.kit', { kit: 'together', at: entrances[rot], rot });
      const made = st.room.props.all('logic:door').find(p => p.id !== door.id);
      assert.ok(made);
      await st.until(() => [...st.graph.wires.values()].some(w => w.dst.id === made.id), 2000, 'the wires of the kit');
      await ann.request('logic.unkit', {});
      assert.equal(st.room.props.all().length, count);
      assert.equal(st.room.voxels.get(64, 7, 40), cell);
    }
    await assert.rejects(ann.request('logic.unkit', {}), /nothing to take back/);
  } finally { await st.stop(); }
});
