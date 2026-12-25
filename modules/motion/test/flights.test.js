// The four flights of The Proving Stairs, travelled from the first gate to the last by a body that only presses keys, and judged by the checks of the server.
// PILOT=1 node --test modules/motion/test/flights.test.js prints the way and the time at every gate. Owner: W03.5.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Registries } from '../../../shared/registry.js';
import registerBlocks from '../../../shared/blocks.js';
import core from '../../core/shared/index.js';
import motionShared from '../shared/index.js';
import { CHUNK_CELLS, ORDER } from '../../../shared/constants.js';
import { VoxelWorld } from '../../../shared/voxel.js';
import { WorldBuilder } from '../../../server/kernel/builder.js';
import { MSG } from '../shared/ids.js';
import { FLIGHT, TIMES, clockText, medalOf } from '../shared/defs/course.js';
import { provingStairs } from '../server/world/stairs.js';
import { E, GATES } from '../server/world/flights.js';
import { air } from '../server/air.js';
import { lines } from '../server/lines.js';
import { weight } from '../server/weight.js';
import { course } from '../server/course.js';
import { glideMode, ringWatch } from '../client/air/mode.js';
import { createRide } from '../client/lines/ride.js';
import { createLine } from '../client/weight/rope.js';
import { zeroMode } from '../client/weight/zero.js';
import { createWay } from '../client/course/way.js';
import { bench } from './bench.js';

const LOUD = process.env.PILOT === '1', DT = 1 / 60;
const reg = new Registries();
registerBlocks(reg); core(reg); motionShared(reg);
const made = new WorldBuilder({ reg, size: provingStairs.size, seed: 1, name: 'pilot', warn: text => { throw new Error(text); } });
provingStairs.generate(made);

/** The builder hands out pairs: a cell, and how often it follows. */
function unpack(pairs) {
  const cells = new Uint16Array(CHUNK_CELLS);
  for (let i = 0, at = 0; i < pairs.length; i += 2) { cells.fill(pairs[i], at, at + pairs[i + 1]); at += pairs[i + 1]; }
  return cells;
}

/** The bench has a small world of its own; this puts the real stairwell in its place, with everything of motion on both sides. */
function stairwell() {
  let line = null, runs = null;
  const b = bench({
    rules: provingStairs.rules,
    modes(app, motion) {
      const wing = glideMode(app, motion);
      motion.modes.set('glide', wing); ringWatch(app, wing);
      createRide(app, motion);
      line = createLine(app, motion);
      motion.modes.set('hook', line.mode);
      motion.modes.set('zero', zeroMode(app, motion));
      app.engine.onFixed(line.step, ORDER.SIM);
    },
    claims(k, motion) { air(k, motion); lines(k, motion); weight(k, motion); runs = course(k, motion); },
  });
  if (!b.app.reg.props.get('core:bench')) core(b.app.reg);
  Object.assign(b.voxels, new VoxelWorld(provingStairs.size, b.voxels.info));
  made.eachChunk((cx, cy, cz, cells) => { b.voxels.setChunk(cx, cy, cz, unpack(cells)); });
  for (const p of made.props) b.tools.prop(p.type, p.x, p.y, p.z, { yaw: p.yaw, scale: p.scale, data: p.data });
  b.room.world.system = true;
  b.room.world.marks = made.marks;

  const keys = { jump: false, crouch: false, sprint: false }, fresh = new Set(), { input } = b.app;
  input.held = id => keys[id] === true; input.pressed = id => fresh.has(id); input._stepped = () => fresh.clear();
  const press = (id, on) => { if (on && !keys[id]) fresh.add(id); keys[id] = on; };
  const gate = () => runs.runOf(b.them)?.gate ?? -1;
  let said = 0;

  /** Runs until each(p) says true. each may look around, set keys and move; without a word one runs straight ahead. */
  function go(seconds, each, what = '') {
    const { p } = b;
    for (let i = 0; i < seconds / DT; i++) {
      b.app.input.move.x = 0; b.app.input.move.z = -1;
      if (each(p, i * DT)) { log(what); return; }
      const { x, z } = b.app.input.move, held = { ...keys };
      b.run(DT, { forward: -z, side: x });
      Object.assign(keys, held);
    }
    log(`TOO LATE: ${what}`);
    assert.fail(`${what}: not there after ${seconds} s, at ${[p.x, p.y, p.z].map(v => v.toFixed(1))} as ${p.mode}, gate ${gate()}`);
  }
  function log(what) { if (LOUD) { const { p } = b; console.log(`${((b.now - 1e6) / 1000).toFixed(1).padStart(6)} s  ${what.padEnd(26)} ${[p.x, p.y, p.z].map(v => v.toFixed(1).padStart(6)).join(' ')}  ${p.mode.padEnd(6)} v ${Math.hypot(p.vx, p.vz).toFixed(1)}/${p.vy.toFixed(1)}  gate ${gate()}  falls ${runs.runOf(b.them)?.falls ?? '-'}${b.refused.length > said ? `  REFUSED ${JSON.stringify(b.refused.slice(said))}` : ''}`); said = b.refused.length; } }

  const face = (p, x, z) => { p.yaw = Math.atan2(-(x - p.x), -(z - p.z)); };
  /** On foot to a place. jump(p) and crouch(p) say when these keys are down. */
  function walk(x, z, { r = 0.8, sprint = true, jump = null, crouch = null, max = 12, until = null, what = `walk ${x} ${z}` } = {}) {
    keys.sprint = sprint;
    go(max, p => {
      face(p, x, z); p.pitch = 0;
      press('jump', !!jump?.(p)); press('crouch', !!crouch?.(p));
      return until ? until(p) : Math.hypot(p.x - x, p.z - z) < r;
    }, what);
    press('jump', false); press('crouch', false);
  }
  /** On the wing through a gate of a flight, or to a place. */
  function glide(x, y, z, { r = 4, max = 14, until = null, bias = 0.1, what = `glide ${x} ${y} ${z}` } = {}) {
    go(max, p => {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
      face(p, x, z);
      p.pitch = Math.max(-1.3, Math.min(0.5, Math.atan2(y + 1 - p.y, d) + bias));
      press('jump', p.mode === 'glide' || p.vy < -1 || p.mode === 'walk');
      return until ? until(p) : d < r;
    }, what);
  }
  /** Weightless to a place, with a push off whatever is near. */
  function float(x, y, z, { r = 2.4, max = 12, until = null, what = `float ${x} ${y} ${z}` } = {}) {
    keys.sprint = true;
    go(max, (p, t) => {
      const dx = x - p.x, dy = y - p.y - 0.9, dz = z - p.z;
      face(p, x, z); p.pitch = Math.max(-1.5, Math.min(1.5, Math.atan2(dy, Math.hypot(dx, dz))));
      return until ? until(p) : Math.hypot(dx, dy, dz) < r;
    }, what);
  }
  const start = id => { const g = GATES[id][0]; b.at(g.x + Math.sin(g.yaw) * 3.5, g.y, g.z + Math.cos(g.yaw) * 3.5, g.yaw); said = 0; };
  const done = () => b.sent.filter(m => m.type === MSG.done).at(-1)?.data ?? null;
  const past = n => () => gate() >= n || done() !== null;
  return Object.assign(b, { keys, press, go, walk, glide, float, face, start, gate, done, past, log, runs, line });
}

/** Every flight ends like this: a time from the server, and not one refusal on the way. */
function arrived(b, id) {
  const d = b.done();
  assert.ok(d, 'no time');
  assert.equal(d.course, id);
  assert.deepEqual(b.refused, [], 'the server refused honest movement');
  if (LOUD) console.log(`${id}: ${clockText(d.ms)}, falls ${d.falls}, medal ${medalOf(id, d.ms) || 'none'} of ${TIMES[id].map(clockText)}`);
  return d;
}

test('Stairs: up the shaft on foot, by trampoline and between two walls', () => {
  const b = stairwell(), { walk, past } = b;
  b.start('stairs');
  walk(43, 98); walk(43, 85.4, { r: 0.5 });
  walk(43, 79, { jump: p => p.z < 86.2 && p.z > 84 });
  walk(43, 74.5, { jump: p => p.z < 78.6 });
  walk(47, 74.5, { r: 0.6 });
  walk(54.5, 74.5); walk(58.5, 74.5, { crouch: p => p.x > 54.6 });
  walk(64.4, 74.5, { r: 0.5 }); walk(70, 74.5, { jump: () => true });
  walk(77.6, 74.5, { r: 0.6 }); walk(82, 74.5, { crouch: () => true });
  walk(83.4, 74.5, { r: 0.5 }); walk(89.5, 74.5, { jump: () => true });
  walk(100.5, 74.5, { r: 1 }); walk(101, 80, { r: 1 });
  walk(101, 93.5, { r: 1.2, jump: p => p.y < 72.1 && p.z > 80.2 && p.z < 82, what: 'trampoline to 79' });
  walk(101, 104, { r: 1 });
  walk(102, 109, { r: 0.6, sprint: false });
  walk(103.4, 110.6, { r: 0.3, sprint: false });
  let side = 1, kicks = 0;
  b.go(8, p => {                                           // a jump, three kicks from wall to wall, and over the edge
    b.keys.sprint = false;
    if (kicks < 3) b.face(p, side > 0 ? 104 : 101, 110.6); else b.face(p, side > 0 ? 103 : 101.5, 114);
    const near = side > 0 ? p.x > 103.5 : p.x < 101.5, kick = kicks < 3 && p.mode === 'air' && near && p.vy < 1.5;
    b.press('jump', kick || p.mode === 'walk');
    if (kick) { side = -side; kicks++; }
    return p.y > 83.9 && p.mode === 'walk';
  }, 'between the walls');
  walk(101, 123, { r: 1, jump: p => p.z > 118.2 && p.z < 119.8 });
  assert.ok(past(6)(), 'gate 6');
  walk(100, 133, { r: 1 }); walk(82.6, 133, { r: 0.6 });
  walk(73, 133, { jump: () => true });
  walk(60.3, 133, { r: 0.6, jump: p => p.x < 61.8 }); walk(54.6, 133, { r: 0.8, jump: p => p.x < 56 }); walk(46, 132, { r: 0.8, jump: p => p.x < 50.4 });
  walk(43, 128, { r: 1 }); walk(43, 124.4, { r: 0.6 });
  const bounce = z => p => Math.abs(p.z - z) < 1.7 && p.vy > 12;       // steering towards the middle of the next cloth until it throws
  walk(43, 119.6, { jump: () => true, until: bounce(119.6), what: 'first cloth' });
  walk(43, 107.5, { until: bounce(107.5), what: 'second cloth' });
  walk(43, 95.6, { until: bounce(95.6), what: 'third cloth' });
  walk(43, 86, { r: 1, max: 6, what: 'the ledge at 97' });
  walk(43, 78, { r: 0.8 }); walk(43, 75, { jump: () => true });
  walk(47.4, 75, { r: 0.4 }); walk(55.4, 75, { r: 0.4 });
  walk(60, 74, { r: 0.6, jump: () => true }); walk(66.3, 74, { r: 0.4 });
  walk(71.5, 74.6, { r: 0.6, jump: () => true });
  walk(74.2, 75, { r: 0.3, sprint: false });
  walk(75.4, 75, { r: 0, sprint: false, jump: () => true, until: p => p.vy > 20, what: 'the last cloth' });
  walk(83, 75, { r: 1, max: 8, what: 'trampoline to the top' });
  walk(92, 75, { until: () => b.done() !== null, what: 'finish' });
  arrived(b, 'stairs');
});

test('Drop: three times around the shaft on the awning', () => {
  const b = stairwell(), list = GATES.drop, way = createWay(() => b.props.filter(p => p.type === 'motion:updraft')), mark = n => way.first({ course: 'drop', startedAt: 1, gate: n - 1 }, list[n], b.p, b.now);
  b.start('drop');
  b.walk(72, 104.2, { r: 0.4 });
  for (let n = 1; n < list.length; n++) {
    const g = list[n], h = g.h * 0.45, back = [g.x + Math.sin(g.yaw) * 5, g.z + Math.cos(g.yaw) * 5];
    if (n === 5 || n === 8) {
      // Whoever flies at nothing but the mark, never lets go and sees it move only a second later finds the wind, stays in it and comes through the gate, the first time.
      const seen = [], falls = b.runs.runOf(b.them).falls;
      b.go(15, p => {
        seen.push(mark(n) ?? { x: g.x, y: g.y + 2.6, z: g.z });
        const at = seen[Math.max(0, seen.length - 61)];
        b.face(p, at.x, at.z); p.pitch = Math.max(-1.3, Math.min(0.9, Math.atan2(at.y - p.y - 1, Math.hypot(at.x - p.x, at.z - p.z))));
        b.press('jump', p.mode === 'glide' || p.vy < -1 || p.mode === 'walk');
        return b.gate() >= n;
      }, `after the mark to ${n}`);
      assert.equal(b.runs.runOf(b.them).falls, falls);
      continue;
    } else if (n !== 1) b.glide(back[0], g.y + h, back[1], { r: 5, what: `line up for ${n}` });
    b.glide(g.x - Math.sin(g.yaw) * 2, g.y + h - 0.5, g.z - Math.cos(g.yaw) * 2, { until: b.past(n), what: `gate ${n}` });
  }
  arrived(b, 'drop');
});

test('the mark never points through a floor: to the gap or the wind and on to the gate the way is open', () => {
  const b = stairwell(), way = createWay(() => b.props.filter(p => p.type === 'motion:updraft')), above = 1.5;
  const open = (p, q) => { const d = [q.x - p.x, q.y - p.y, q.z - p.z], far = Math.hypot(...d); return !b.voxels.raycast([p.x, p.y, p.z], d.map(v => v / far), far - 0.5); };
  for (const [id, seen] of [['drop', [4, 7]], ['hollow', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]]]) {
    const list = GATES[id], found = [];
    for (let n = 0; n < list.length - 1; n++) {
      const g = list[n], next = list[n + 1], run = { course: id, startedAt: n, gate: n }, body = { x: g.x - Math.sin(g.yaw), y: g.y, z: g.z - Math.cos(g.yaw) }, first = way.first(run, next, body, 0);
      if (!first) continue;
      found.push(n);
      assert.ok(open({ ...body, y: body.y + above }, first), `${id} ${n}: from the gate to "${first.label}"`);
      if (id === 'hollow') assert.ok(open({ ...first, y: first.y + Math.sign(next.y - first.y) }, { ...next, y: next.y + next.h / 2 }) && !open({ ...body, y: body.y + above }, { ...next, y: next.y + next.h / 2 }), `hollow ${n}: on to the gate, which one cannot see before`);
      if (id === 'drop') {
        const high = way.first(run, next, first, 50), aside = { ...first, x: first.x - 12 };
        assert.ok(high.label === 'Up' && high.y > next.y && high.x === first.x && high.z === first.z, `${id} ${n}: in the wind it stays in the wind, and above`);
        assert.equal(way.first(run, next, aside, 600).label, 'Up', 'a turn outside of the wind does not move it'); assert.equal(way.first(run, next, aside, 1000).label, 'Wind');
      }
      assert.equal(way.first(run, next, id === 'drop' ? { ...first, y: next.y + 2 } : { ...first, y: first.y + Math.sign(next.y - first.y) * 2 }, 1100), null, `${id} ${n}: then the gate`);
      assert.equal(way.first(run, next, body, 5000)?.label, first.label, `${id} ${n}: and back when the way is lost`);
    }
    assert.deepEqual(found, seen);
    assert.deepEqual([...FLIGHT[id].wind ?? [], ...Object.keys(FLIGHT[id].gaps ?? {}).map(Number)], seen);
  }
});

test('Wires: rail, wire, across the gap, rail, wire, rail', () => {
  const b = stairwell(), { walk, glide, past } = b;
  const ride = (what, mode) => { b.go(4, p => { b.app.input.move.z = -1; return p.mode === mode; }, `${what}: on`); b.go(15, p => p.mode !== mode, `${what}: off`); };
  b.start('wires');
  walk(92, 111.5, { r: 0.6 });
  walk(92, 104, { jump: p => p.z < 111.2 && p.z > 110.5, until: p => p.mode === 'grind', what: 'onto the rail' });
  ride('rail 1', 'grind');
  walk(89, 57, { r: 1 });
  walk(84, 56.8, { jump: () => true, until: p => p.mode === 'hook', what: 'onto the wire' });
  ride('wire 1', 'hook');
  walk(28, 50, { r: 1 }); walk(27, 56, { r: 1 });
  walk(27, 58, { r: 0.6 });
  glide(27, 38, 86, { until: past(3), what: 'gate 3 on the wing' });
  glide(27, 32, 121, { r: 4, what: 'platform C' });
  b.press('jump', false);
  walk(27, 124, { r: 1.2 });
  walk(28, 126.6, { r: 0.8, sprint: false });
  walk(28.6, 134, { jump: () => true, sprint: false, until: p => p.mode === 'grind', what: 'onto the rail' });
  ride('rail 2', 'grind');
  walk(69, 151, { r: 1 });
  walk(75, 151, { jump: () => true, until: p => p.mode === 'hook', what: 'onto the wire' });
  ride('wire 2', 'hook');
  walk(116.5, 150, { r: 1 }); walk(110, 146.2, { r: 0.8, sprint: false });
  walk(100, 145.6, { jump: () => true, sprint: false, until: p => p.mode === 'grind', what: 'onto the rail' });
  ride('rail 3', 'grind');
  walk(84, 114, { until: () => b.done() !== null, what: 'finish' });
  arrived(b, 'wires');
});

test('the gap of Wires can be crossed on the coin line, from beam to beam', () => {
  const b = stairwell(), { line, past } = b;
  b.start('wires');
  b.walk(92, 111.5, { until: () => b.gate() === 0, what: 'the start' });
  b.runs.runOf(b.them).gate = 2;
  const m = b.runs.memory(b.them), tower = { x: 27, y: 44, z: 52 };
  Object.assign(b.them, tower); Object.assign(m, tower); b.them._move.reset();
  b.p._warp({ ...tower, yaw: Math.PI, reason: 'test', warp: 0 });
  b.keys.sprint = true;
  let swings = 0;
  for (const z of [69, 87, 105]) {
    b.go(6, p => {                                         // over the edge, or on from the last swing: throw at the next beam
      b.face(p, 27, z); p.pitch = Math.atan2(58 - p.y - 1.6, z - p.z);
      b.press('jump', false);
      if (p.y < 44.6 && p.mode !== 'walk' && line.phase === 'idle') line.throw();
      return p.mode === 'hook';
    }, `beam ${z}: caught`);
    swings++;
    b.go(6, p => { b.face(p, 27, 125); p.pitch = 0; return (p.z > z + 3 && p.vy < 3) || p.mode !== 'hook'; }, `beam ${z}: swung`);
    line.release();
    if (past(3)()) break;
  }
  b.glide(27, 32, 121, { r: 4, what: 'platform C' });
  assert.ok(swings > 0 && past(3)(), `gate 3 after ${swings} swings`);
  assert.deepEqual(b.refused, []);
});

test('Hollow: up one half of the drum and down the other', () => {
  const b = stairwell(), { float, past } = b, list = GATES.hollow;
  b.start('hollow');
  b.walk(111, 106, { until: p => p.mode === 'zero', what: 'into the drum' });
  for (let n = 1; n < list.length - 1; n++) {
    const g = list[n], y = g.y + g.h / 2;
    float(g.x + Math.sin(g.yaw) * 3, y, g.z + Math.cos(g.yaw) * 3, { until: p => past(n)() || Math.hypot(p.x - g.x, p.y + 0.9 - y, p.z - g.z) < 4, what: `line up for ${n}` });
    float(g.x - Math.sin(g.yaw) * 3, y, g.z - Math.cos(g.yaw) * 3, { until: past(n), what: `gate ${n}` });
    const z = g.z - Math.cos(g.yaw) * (n === 4 ? 0 : 7), up = n < 4 ? 1 : -1;            // on to the gap in the floor
    if (n === 4) float(131, 103, 116, { what: 'over the top' }); else float(g.x, y + up * 6, z, { what: 'through the gap' });
  }
  float(114, 16.5, 106, { r: 3 });
  float(104, 16, 106, { until: () => b.done() !== null, what: 'finish' });
  arrived(b, 'hollow');
});

test('whoever falls stands in the last gate again, on firm ground, with the clock running', () => {
  for (const [id, list] of Object.entries(GATES)) {
    const b = stairwell(), first = list[0];
    b.start(id);
    b.walk(first.x - Math.sin(first.yaw) * 1.5, first.z - Math.cos(first.yaw) * 1.5, { until: () => b.gate() === 0, what: 'the start' });
    const run = b.runs.runOf(b.them);
    list.forEach((g, n) => {
      if (!g.floor) return;
      const falls = run.falls;
      run.gate = n;
      const m = b.runs.memory(b.them), air = { x: 72, y: g.floor - 1, z: 100 };       // somewhere in the open middle, too low
      Object.assign(b.them, air); Object.assign(m, air); b.them._move.reset();
      b.p._warp({ ...air, yaw: 0, reason: 'test', warp: 0 });
      b.run(DT * 4);
      assert.equal(run.falls, falls + 1, `${id} ${n}: noticed`);
      assert.ok(Math.hypot(b.p.x - g.back[0], b.p.z - g.back[2]) < 1.5 && Math.abs(b.p.y - g.back[1]) < 1.5, `${id} ${n}: put back`);
      b.press('jump', false);
      b.run(1.2);
      assert.equal(run.falls, falls + 1, `${id} ${n}: and stays there`);
      assert.ok(b.p.mode === 'zero' || (b.p.grounded && Math.abs(b.p.y - g.back[1]) < 0.1), `${id} ${n}: stands at ${b.p.y} as ${b.p.mode}`);
      assert.equal(b.runs.runOf(b.them), run, `${id} ${n}: still running`);
    });
    assert.deepEqual(b.refused, []);
  }
});

test('the wind in the corner carries anybody back up to the landing', () => {
  const b = stairwell();
  b.at(76, 8, 110.5, E);
  b.walk(80.5, 110.5, { r: 1, sprint: false });
  b.go(25, p => { b.face(p, 80.5, 110.51); b.app.input.move.z = 0; b.press('jump', p.y > 9 || p.mode === 'walk'); return p.y > 65.5; }, 'up');
  b.walk(80.5, 119, { r: 1.5, what: 'onto the landing' });
  b.run(1);
  assert.ok(b.p.grounded && Math.abs(b.p.y - 64) < 0.1, `stands at ${b.p.y}`);
  assert.deepEqual(b.refused, []);
});
