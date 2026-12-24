// Shaping the ground and Long Country. Sculpting: slopes one can walk, nothing that floats, buildings left alone, water that fills what is dug, and the same answer for the same question.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { Registries } from '../../../shared/registry.js';
import blocks from '../../../shared/blocks.js';
import { cellNum, cellShape, makeCell } from '../../../shared/cells.js';
import { buildBlockInfo, VoxelWorld } from '../../../shared/voxel.js';
import { WorldBuilder } from '../../../server/kernel/builder.js';
import shared from '../../core/shared/index.js';
import { HELP } from '../shared/help-ground.js';
import { country } from '../server/templates/country.js';
import { OPS } from '../shared/ids.js';
import { sculpt } from '../shared/sculpt.js';

const reg = new Registries();
blocks(reg); shared(reg);
const INFO = buildBlockInfo(reg), num = id => reg.blocks.get(`core:${id}`).num, GRASS = num('grass'), DIRT = num('dirt'), SAND = num('sand'), WATER = num('water'), PLANK = num('plank-oak');
const HEIGHT = 10;

/** A meadow: stone, three of earth, grass. */
function meadow(size = [160, 64, 160], y0 = HEIGHT) {
  const w = new VoxelWorld(size.map(v => v / 32), INFO);
  for (let z = 0; z < size[2]; z++) for (let x = 0; x < size[0]; x++) for (let y = 0; y < y0; y++) w.set(x, y, z, y === y0 - 1 ? GRASS : y >= y0 - 4 ? DIRT : 1);
  return w;
}
const put = (w, cells) => { for (let i = 0; i < cells.length; i += 4) w.set(cells[i], cells[i + 1], cells[i + 2], cells[i + 3]); return cells.length / 4; };
/** The surface with its half steps. */
const high = (w, x, z) => { const y = w.top(x, z); return cellShape(w.get(x, y - 1, z)) === 1 ? y - 0.5 : y; };
function stroke(w, op, [x, z], radius, times, opts = {}) {
  const field = new Map(), size = w.size;
  let n = 0;
  for (let i = 0; i < times; i++) {
    const cells = sculpt(op, w, [x, w.top(x, z), z], radius, { strength: 0.35, field, ...opts });
    assert.equal(cells.length % 4, 0);
    const seen = new Set();
    for (let k = 0; k < cells.length; k += 4) {
      assert.ok(cells[k] >= 0 && cells[k + 1] >= 0 && cells[k + 2] >= 0 && cells[k] < size[0] && cells[k + 1] < size[1] && cells[k + 2] < size[2], `${op} writes outside`);
      assert.ok(cells[k + 3] === 0 || INFO.defs[cellNum(cells[k + 3])], `${op} writes an unknown block`);
      seen.add(`${cells[k]},${cells[k + 1]},${cells[k + 2]}`);
    }
    assert.equal(seen.size, cells.length / 4, `${op} names a cell twice`);
    n += put(w, cells);
  }
  return n;
}
function survey(w, x0, z0, x1, z1) {
  let top = -Infinity, low = Infinity, steep = 0;
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const h = high(w, x, z), around = [high(w, x + 1, z), high(w, x - 1, z), high(w, x, z + 1), high(w, x, z - 1)];
    top = Math.max(top, h); low = Math.min(low, h); steep = Math.max(steep, ...around.map(v => Math.abs(v - h)));
    for (let y = 0; y < Math.floor(h); y++) if (!w.solid(x, y, z)) assert.fail(`a hole under ${x}, ${y}, ${z}`);
    for (let y = 0; y < Math.floor(h) - 1; y++) if (cellShape(w.get(x, y, z))) assert.fail(`a slab was buried at ${x}, ${y}, ${z}`);
    assert.ok(h - Math.max(...around) < 1 && Math.min(...around) - h < 1, `a needle at ${x}, ${z}`);
  }
  return { top, low, steep };
}

test('a hill is wide, can be walked up everywhere, is round, and lowering takes it away again', () => {
  for (const radius of [2, 4, 9, 12]) {
    const w = meadow();
    stroke(w, 'raise', [80, 80], radius, 60);
    const hill = survey(w, 35, 35, 125, 125);
    assert.ok(hill.top >= 13, `radius ${radius}: ${hill.top}`);
    assert.ok(hill.steep <= 1.5, `radius ${radius}: steps of ${hill.steep}`);
    assert.equal(cellNum(w.get(80, w.top(80, 80) - 1, 80)), GRASS, 'grass on top');
    assert.equal(w.get(80, w.top(80, 80) - 3, 80), DIRT, 'and earth below');
    for (const d of [3, 6, 9]) { const sides = [high(w, 80 + d, 80), high(w, 80 - d, 80), high(w, 80, 80 + d), high(w, 80, 80 - d)]; assert.ok(Math.max(...sides) - Math.min(...sides) <= 1, `radius ${radius}: crooked, ${sides}`); }
    stroke(w, 'lower', [80, 80], radius, 40);
    survey(w, 35, 35, 125, 125);
  }
});

test('smoothing rounds a rough field, flattening makes it level', () => {
  const w = meadow();
  let seed = 7;
  for (let z = 40; z < 80; z++) for (let x = 40; x < 80; x++) { seed = (seed * 16807) % 2147483647; for (let y = 10; y < 10 + seed % 5; y++) w.set(x, y, z, GRASS); }
  const rough = () => { let n = 0; for (let z = 50; z < 70; z++) for (let x = 50; x < 70; x++) n += Math.abs(high(w, x, z) - high(w, x + 1, z)); return n; }, before = rough();
  stroke(w, 'smooth', [60, 60], 10, 12, { strength: 0.5 });
  assert.ok(rough() < before * 0.3, `${before} -> ${rough()}`);
  stroke(w, 'flatten', [58, 58], 9, 20, { strength: 0.4, level: 12 });
  for (let z = 54; z <= 62; z++) for (let x = 54; x <= 62; x++) assert.equal(high(w, x, z), 12);
});

test('houses, walls, trees and roofs stay whatever happens beside them', () => {
  const w = meadow(), built = [];
  const build = (x, y, z, c) => { w.set(x, y, z, c); built.push([x, y, z, c]); };
  for (let z = 70; z <= 80; z++) for (let x = 70; x <= 80; x++) {
    build(x, 9, z, PLANK);
    const wall = x === 70 || x === 80 || z === 70 || z === 80;
    for (let y = 10; y < 14; y++) if (wall && !(z === 70 && x === 75 && y < 12)) build(x, y, z, num('brick-red'));
    build(x, 14, z, num('roof-slate'));
  }
  for (let y = 10; y < 16; y++) build(88, y, 75, num('log-oak'));
  for (let x = 85; x <= 91; x++) for (let z = 72; z <= 78; z++) if (x !== 88 || z !== 75) build(x, 15, z, num('leaves'));
  for (let y = 10; y < 15; y++) for (let z = 60; z < 66; z++) build(84, y, z, 1);          // a garden wall of plain stone
  build(66, 10, 75, makeCell(GRASS, 2));                                                   // a step of grass, made by hand
  for (const op of OPS) {
    stroke(w, op, [66, 70], 12, 14, { strength: op === 'raise' ? 0.2 : 0.4, level: 13, block: SAND });
    stroke(w, op, [84, 82], 9, 14, { strength: op === 'raise' ? 0.2 : 0.4, level: 8, block: SAND });
    for (const [x, y, z, c] of built) assert.equal(w.get(x, y, z), c, `${op} changed what stands at ${x}, ${y}, ${z}`);
  }
});

test('earth can be heaped on a floor when the stroke begins there, and digging goes back to the floor', () => {
  const w = meadow(), floor = num('concrete');
  for (let z = 0; z < 160; z++) for (let x = 0; x < 160; x++) w.set(x, 9, z, floor);
  stroke(w, 'raise', [80, 80], 5, 20);
  assert.ok(high(w, 80, 80) > 12);
  assert.equal(w.get(80, 9, 80), floor, 'the floor is still there');
  assert.equal(cellNum(w.get(80, w.top(80, 80) - 1, 80)), GRASS);
  stroke(w, 'raise', [80, 80], 8, 20);                                                     // begins on the heap: still spreads over the floor
  assert.ok(high(w, 88, 80) > 10);
  stroke(w, 'flatten', [80, 80], 12, 40, { level: 10, strength: 0.6 });
  assert.equal(w.get(80, 9, 80), floor);
  assert.equal(high(w, 80, 80), 10);
});

test('a hole beside a pond fills with water, without steps in the water and without dry corners', () => {
  const w = meadow();
  for (let y = 7; y < 10; y++) for (let z = 50; z < 60; z++) for (let x = 50; x < 60; x++) w.set(x, y, z, WATER);
  stroke(w, 'lower', [62, 55], 4, 14, { strength: 0.4 });
  let wet = 0;
  for (let z = 48; z < 63; z++) for (let x = 58; x < 70; x++) for (let y = 6; y < 10; y++) {
    const c = w.get(x, y, z);
    if (c === WATER) { wet++; for (const [i, k] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = w.get(x + i, y, z + k); assert.ok(n === WATER || (INFO.solid[cellNum(n)] && !cellShape(n)), `water stands beside air or a half step at ${x + i}, ${y}, ${z + k}`); } }
  }
  assert.ok(wet > 110, `${wet} wet cells`);
  stroke(w, 'raise', [55, 55], 4, 14);                                                     // an island out of the pond
  assert.ok(high(w, 55, 55) > 10);
});

test('nothing goes wrong at the borders, at the bottom, under the ceiling and over nothing', () => {
  const w = meadow([64, 32, 64], 2);
  for (const op of OPS) for (const at of [[0, 0], [63, 63], [0, 31], [31, 31]]) stroke(w, op, at, 12, 8, { strength: 1, level: 1 });
  for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) assert.ok(w.solid(x, 0, z), 'the bottom was dug open');
  stroke(w, 'raise', [31, 31], 12, 60, { strength: 4 });
  for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) assert.equal(w.get(x, 31, z), 0, 'the ceiling was reached');
  for (let y = 0; y < 32; y++) for (let z = 20; z < 44; z++) for (let x = 20; x < 44; x++) w.set(x, y, z, 1);
  assert.ok(stroke(w, 'lower', [31, 31], 6, 10, { strength: 1 }) > 0, 'ground that fills the world up to the ceiling can be dug');
  const empty = new VoxelWorld([2, 1, 2], INFO);
  for (const op of OPS) {
    assert.deepEqual(sculpt(op, empty, [20, 5, 20], 6, {}), []);
    assert.deepEqual(sculpt(op, w, [-400, 5, 900], 6, {}), []);
    assert.deepEqual(sculpt(op, w, [NaN, 5, 1], 6, {}), []);
    assert.ok(Array.isArray(sculpt(op, w, [5, 5, 5], NaN, { strength: NaN, level: Infinity, seed: NaN })));
  }
  assert.deepEqual(sculpt('explode', w, [5, 5, 5], 3, {}), []);
});

test('digging above a cave leaves its roof, raising under a bridge stops there', () => {
  const w = meadow([96, 64, 96], 20);
  for (let z = 40; z < 56; z++) for (let x = 40; x < 56; x++) for (let y = 8; y < 14; y++) w.set(x, y, z, 0);
  stroke(w, 'lower', [48, 48], 6, 60, { strength: 0.6 });
  for (let z = 40; z < 56; z++) for (let x = 40; x < 56; x++) assert.ok(w.solid(x, 14, z), 'the roof of the cave is gone');
  const v = meadow();
  for (let x = 60; x < 100; x++) for (let z = 78; z < 83; z++) v.set(x, 15, z, PLANK);
  const field = new Map();
  for (let i = 0; i < 40; i++) put(v, sculpt('raise', v, [80, 10, 72], 9, { strength: 0.5, field }));
  for (let x = 60; x < 100; x++) for (let z = 78; z < 83; z++) assert.equal(v.get(x, 15, z), PLANK);
  assert.ok(high(v, 80, 72) > 16);
});

test('plants go up and down with their ground', () => {
  const plant = { ...reg.blocks.get('core:leaves'), solid: false }, info = { ...INFO, solid: INFO.solid.slice(), defs: INFO.defs.slice() }, P = num('leaves');
  info.solid[P] = 0; info.defs[P] = plant;
  const w = meadow();
  w.info = info;
  for (let z = 60; z < 100; z += 2) for (let x = 60; x < 100; x += 3) w.set(x, 10, z, P);
  const count = () => { let n = 0; for (let z = 50; z < 110; z++) for (let x = 50; x < 110; x++) for (let y = 1; y < 40; y++) if (w.get(x, y, z) === P) { n++; const below = w.get(x, y - 1, z); assert.ok(info.solid[cellNum(below)] && !cellShape(below), `a plant hangs in the air at ${x}, ${y}, ${z}`); } return n; };
  const before = count();
  for (const op of ['raise', 'roughen', 'erode', 'smooth', 'lower', 'paint']) { stroke(w, op, [80, 80], 10, 12); assert.equal(count(), before, op); }
});

test('paint changes only the skin and keeps every shape', () => {
  const w = meadow();
  stroke(w, 'raise', [80, 80], 9, 50);
  const before = new Map();
  for (let z = 60; z < 100; z++) for (let x = 60; x < 100; x++) for (let y = 0; y < 40; y++) before.set(`${x},${y},${z}`, w.get(x, y, z));
  assert.ok(stroke(w, 'paint', [80, 80], 6, 4, { block: makeCell(SAND, 3, 1) }) > 60);
  for (const [k, c] of before) {
    const [x, y, z] = k.split(',').map(Number), is = w.get(x, y, z);
    if (is === c) continue;
    assert.equal(cellNum(is), SAND); assert.equal(is & ~1023, c & ~1023, 'the shape changed'); assert.ok(y >= Math.floor(high(w, x, z)) - 3, `painted deep below the surface at ${k}`);
  }
  assert.equal(stroke(w, 'paint', [80, 80], 6, 4, { block: SAND }), 0, 'the same paint again changes nothing');
  assert.equal(stroke(w, 'paint', [80, 80], 6, 1, { block: WATER }), 0, 'nobody paints with water');
  assert.ok(stroke(w, 'paint', [80, 80], 4, 1, { block: num('brick-red') }) > 20);
  assert.ok(stroke(w, 'paint', [80, 80], 4, 1, { block: GRASS }) > 20, 'and it can be painted over when the stroke begins on it');
});

test('water cuts gullies into a hill, leaves the ridges and drops the soil at its foot; on level ground it does nothing', () => {
  const w = meadow();
  assert.equal(stroke(w, 'erode', [80, 80], 12, 20), 0);
  stroke(w, 'raise', [80, 80], 9, 60);
  const before = new Map();
  for (let z = 50; z < 111; z++) for (let x = 50; x < 111; x++) before.set(x + z * 160, high(w, x, z));
  stroke(w, 'erode', [80, 80], 12, 25, { strength: 0.4, seed: 5 });
  let deep = 0, kept = 0, more = 0, balance = 0;
  for (const [k, h] of before) { const d = high(w, k % 160, Math.floor(k / 160)) - h; balance += d; if (d <= -1.5) deep++; if (h > 14 && Math.abs(d) <= 0.5) kept++; if (d >= 0.5 && h < 13) more++; }
  assert.ok(deep > 25, `${deep} deep cells`); assert.ok(kept > 25, `${kept} cells of ridges`); assert.ok(more > 25, `${more} cells with new soil`);
  assert.ok(Math.abs(balance) < 160, `soil comes from nowhere: ${balance}`);
  survey(w, 45, 45, 115, 115);
});

test('roughening gives relief that grows and stays walkable', () => {
  const w = meadow();
  stroke(w, 'roughen', [80, 80], 12, 14, { seed: 9 });
  const { top, low, steep } = survey(w, 50, 50, 110, 110);
  assert.ok(top - low >= 3, `${low} to ${top}`); assert.ok(steep <= 2, `steps of ${steep}`);
});

test('the same input gives the same cells, another seed gives others', () => {
  const run = (op, seed) => { const w = meadow(), field = new Map(), all = []; stroke(w, 'raise', [80, 80], 8, 30); for (let i = 0; i < 6; i++) { const c = sculpt(op, w, [82, w.top(82, 79), 79], 9, { strength: 0.4, field, seed, block: SAND, level: 14 }); put(w, c); all.push(...c); } return all.join(); };
  for (const op of OPS) assert.equal(run(op, 3), run(op, 3), op);
  for (const op of ['roughen', 'erode']) assert.notEqual(run(op, 3), run(op, 4), op);
});

test('two people shape one hill at the same time', () => {
  const w = meadow(), a = new Map(), b = new Map();
  for (let i = 0; i < 40; i++) {
    put(w, sculpt('raise', w, [76, w.top(76, 80), 80], 7, { strength: 0.35, field: a }));
    put(w, sculpt(i % 2 ? 'smooth' : 'lower', w, [84, w.top(84, 80), 80], 6, { strength: 0.3, field: b }));
  }
  assert.ok(high(w, 74, 80) > 12);
  for (let z = 50; z < 110; z++) for (let x = 50; x < 110; x++) for (let y = 0; y < Math.floor(high(w, x, z)); y++) assert.ok(w.solid(x, y, z));
});

test('one push with the largest brush is quick', () => {
  for (const op of OPS) {
    const w = meadow(), times = [];
    stroke(w, 'raise', [80, 80], 12, 40);
    const field = new Map();
    for (let i = 0; i < 24; i++) { const t0 = performance.now(), cells = sculpt(op, w, [80, w.top(80, 80), 80], 12, { strength: 0.35, field, level: 12, block: SAND }); times.push(performance.now() - t0); put(w, cells); }
    const median = times.sort((p, q) => p - q)[12];
    assert.ok(median < 8, `${op}: ${median.toFixed(1)} ms`);
  }
});

test('columns that are kept do not move, everything around them does', () => {
  const w = meadow(), keep = new Set();
  for (let z = 79; z <= 81; z++) for (let x = 79; x <= 81; x++) keep.add(x + 160 * z);
  stroke(w, 'raise', [84, 80], 8, 12, { keep });
  for (const k of keep) assert.equal(high(w, k % 160, Math.floor(k / 160)), HEIGHT);
  assert.ok(high(w, 85, 80) > HEIGHT + 2);
});

// ── Long Country ──────────────────────────────────────────────────────────
const made = new Map();
function land(seed, fresh = false) {
  if (!fresh && made.has(seed)) return made.get(seed);
  const warnings = [], w = new WorldBuilder({ reg, size: country.size, seed, name: 'Test', warn: text => warnings.push(text) }), t0 = performance.now();
  country.generate(w);
  const out = { w, warnings, ms: performance.now() - t0 };
  if (!fresh) made.set(seed, out);
  return out;
}
const print = w => createHash('sha1').update(new Uint8Array(w.cells.buffer, w.cells.byteOffset, w.cells.byteLength)).update(JSON.stringify([w.props, w.marks, w.spawnAt])).digest('hex');
const SEEDS = [1, 7, 4242];
const free = (w, x, y, z) => !w.solid[w.get(x, y, z) & 1023];
/** Where feet stand in this column when they come from height y: a step up of one block at most, a drop of three. */
function stand(w, x, y, z) {
  for (let f = y + 1; f >= y - 3 && f > 0; f--) if (!free(w, x, f - 1, z) && free(w, x, f, z) && free(w, x, f + 1, z)) return f;
  return -1;
}
/** Feet of every place that can be reached on foot, as a set of "x,z,y"; a slab counts as the block above it. */
function walk(w, from, { until = () => false, limit = 262144 } = {}) {
  const start = [from.x, stand(w, from.x, from.y, from.z), from.z], seen = new Set([`${start}`]), queue = [start];
  for (let i = 0; i < queue.length && i < limit; i++) {
    const [x, y, z] = queue[i];
    if (until(x, y, z)) return { found: true, steps: i };
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const f = stand(w, x + dx, y, z + dz);
      if (f < 0 || (f > y && !free(w, x, y + 2, z)) || (f < y && !free(w, x + dx, y + 1, z + dz))) continue;
      const next = [x + dx, f, z + dz], key = `${next}`;
      if (!seen.has(key)) { seen.add(key); queue.push(next); }
    }
  }
  return { found: false, steps: queue.length };
}

test('Long Country is quick and complete, and the same twice for one seed', () => {
  const a = land(1), b = land(1, true);
  assert.ok(Math.min(a.ms, b.ms) < 6000, `${a.ms} ms`);
  assert.equal(print(a.w), print(b.w));
  assert.notEqual(print(a.w), print(land(7).w));
});

for (const seed of SEEDS) {
  test(`Long Country ${seed}: a dry, safe spawn with a view`, () => {
    const { w, warnings } = land(seed), [x, y, z, yaw] = w.spawnPoint(), cx = Math.floor(x), cz = Math.floor(z);
    assert.deepEqual(warnings, []);
    assert.ok(w.props.length < 1500, `${w.props.length} things`);
    for (const p of w.props) assert.ok(p.x >= 0 && p.z >= 0 && p.x <= w.size[0] && p.z <= w.size[2] && p.y >= 0 && p.y <= w.size[1], `${p.type} is outside`);
    for (let k = -2; k <= 2; k++) for (let i = -2; i <= 2; i++) {
      const top = w.top(cx + i, cz + k);
      assert.ok(Math.abs(top - y) <= 1, 'the place to arrive is level');
      assert.equal(w.get(cx + i, top, cz + k) & 1023, 0, 'and dry');
    }
    for (const h of [1, 2, 3]) assert.equal(w.get(cx, Math.floor(y) + h, cz), 0);
    // 41 looks ahead: the ground (trees and houses included) stays below the eye for sixty metres, and the sea shows somewhere
    let far = 0, sea = 0;
    for (let i = -20; i <= 20; i++) {
      const a = yaw + i / 20 * 0.7, dx = -Math.sin(a), dz = -Math.cos(a);
      let rise = -9, seen = false;
      for (let d = 3; d < 270; d++) {
        const px = Math.floor(x + dx * d), pz = Math.floor(z + dz * d);
        if (px < 0 || pz < 0 || px >= w.size[0] || pz >= w.size[2]) break;
        const wet = (w.get(px, 23, pz) & 1023) === WATER && free(w, px, 24, pz), top = wet ? 24 : w.top(px, pz), to = (top - y - 1.6) / d;
        if (wet && d > 60 && to > rise) seen = true;
        rise = Math.max(rise, to);
        if (d === 60 && rise < 0.05) far++;
      }
      if (seen) sea++;
    }
    assert.ok(far >= 34, `only ${far} of 41 looks go further than 60 metres`);
    assert.ok(sea >= 5, `the sea shows in ${sea} of 41 looks`);
    assert.ok(walk(w, { x: cx, y: Math.ceil(y), z: cz }, { until: (px, py, pz) => Math.hypot(px - cx, pz - cz) > 80 }).found, 'one can walk away from here');
  });

  test(`Long Country ${seed}: every river falls to the sea and never climbs`, () => {
    const { w } = land(seed), { sx, sz, sy, layer, cells } = w, level = new Uint8Array(layer), dry = new Uint8Array(layer).fill(1);
    let columns = 0;
    for (let o = 0; o < layer; o++) for (let y = sy - 1; y > 0; y--) {
      const c = cells[o + y * layer] & 1023;
      if (c === WATER) { level[o] = y + 1; columns++; break; }
      if (w.solid[c] && y < 24) break;
    }
    // from the open sea upwards: a column counts as drained when a neighbour that is as high or lower already is
    const queue = [];
    for (let z = 0; z < sz; z++) if (level[z * sx] === 24) { queue.push(z * sx); dry[z * sx] = 0; }
    while (queue.length) {
      const o = queue.pop(), x = o % sx;
      for (const [q, ok] of [[o - 1, x > 0], [o + 1, x < sx - 1], [o - sx, o >= sx], [o + sx, o < layer - sx]]) if (ok && dry[q] && level[q] >= level[o] && level[q]) { dry[q] = 0; queue.push(q); }
    }
    let stuck = 0;
    for (let o = 0; o < layer; o++) if (level[o] && dry[o]) stuck++;
    assert.equal(stuck, 0, `${stuck} of ${columns} columns of water have no way down`);
    assert.equal(w.marks.spring.length, 3);
    for (const s of w.marks.spring) { const o = s.x + s.z * sx; assert.ok(level[o] > 26, 'a spring lies above the sea'); assert.equal(dry[o], 0); }
    // nothing runs out at the side: next to water stands ground, other water, or a lower part of the same river
    let leaks = 0;
    for (let z = 1; z < sz - 1; z++) for (let x = 1; x < sx - 1; x++) { const o = x + z * sx; if (level[o]) for (const q of [o - 1, o + 1, o - sx, o + sx]) if (!level[q] && cells[q + (level[o] - 1) * layer] === 0) leaks++; }
    assert.equal(leaks, 0, `${leaks} places where water would run out`);
  });

  test(`Long Country ${seed}: caves one can walk into, to the end and out again`, () => {
    const { w } = land(seed), glow = new Set(reg.blocks.all().filter(b => /crystal|mushroom-glow/.test(b.id)).map(b => b.num));
    assert.ok(w.marks.cave.length >= 3, `${w.marks.cave.length} caves`);
    w.marks.cave.forEach((m, i) => {
      const end = w.marks['cave-end'][i], away = [m.x - Math.round(Math.cos(m.data.dir) * 9), m.z - Math.round(Math.sin(m.data.dir) * 9)];
      assert.ok(walk(w, m, { until: (x, y, z) => x === end.x && z === end.z && Math.abs(y - end.y) <= 1 }).found, `${m.data.name}: the end cannot be reached`);
      assert.ok(walk(w, m, { until: (x, y, z) => Math.abs(x - away[0]) < 3 && Math.abs(z - away[1]) < 3 }).found, `${m.data.name}: nobody gets to the mouth from outside`);
      assert.ok(w.top(end.x, end.z) > end.y + 5, `${m.data.name}: the last room has no roof`);
      let light = 0, wet = 0;
      for (let z = -9; z <= 9; z++) for (let x = -9; x <= 9; x++) for (let y = -1; y < 10; y++) { const c = w.get(end.x + x, end.y + y, end.z + z) & 1023; if (glow.has(c)) light++; if (c === WATER) wet++; }
      assert.ok(light >= 8, `${m.data.name}: only ${light} glowing blocks in the last room`);
      assert.equal(wet, 0, `${m.data.name}: water in the last room`);
    });
  });
}

test('the handbook counts the trails of the lookout as they are laid', () => {
  const laid = fs.readFileSync(new URL('../server/templates/country.js', import.meta.url), 'utf8').match(/trail\(c, '\w+', \[q\(p\.spawn\)/g).length, words = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];
  assert.ok(HELP.find(p => p.id === 'terrain:country').body.includes(`You arrive on a lookout. ${words[laid]} trails begin there`), `${laid} begin there`);
});

test('grass, flowers and reeds stand on ground that suits them, never on a trail or at the feet of whoever arrives', () => {
  for (const seed of SEEDS) {
    const { w } = land(seed), plants = new Set(reg.blocks.all().filter(d => d.form === 'plant').map(d => d.num)), [sx, sy, sz] = w.size, seen = new Map();
    let n = 0;
    for (let i = 0, y = 0; y < sy; y++) for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++, i++) {
      const num = w.cells[i] & 1023;
      if (!plants.has(num)) continue;
      n++;
      seen.set(num, (seen.get(num) ?? 0) + 1);
      const below = w.get(x, y - 1, z), def = reg.blocks.all().find(d => d.num === (below & 1023));
      assert.equal(cellShape(below), 0, 'a whole block below');
      assert.ok(def.solid !== false && def.category === 'Earth', `${def.id} below a plant`);
    }
    const [x, y, z] = w.spawnAt;
    assert.ok(!plants.has(w.get(Math.floor(x), Math.floor(y), Math.floor(z)) & 1023));
    if (process.env.SHOW) console.log(seed, n, [...seen]);
    assert.ok(n > 8000 && n < 60000, `${n} plants`);
    assert.ok(seen.size >= 9, `${seen.size} kinds`);
  }
});
