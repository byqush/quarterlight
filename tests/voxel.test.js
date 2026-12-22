import test from 'node:test';
import assert from 'node:assert/strict';
import { VoxelWorld, buildBlockInfo, cellIndex, SOUNDS } from '../shared/voxel.js';
import fillBlocks, { PATTERNS } from '../shared/blocks.js';
import { SHAPE, cellBoxes, makeCell } from '../shared/cells.js';
import { Registries } from '../shared/registry.js';
import { rng } from '../shared/rng.js';
import { REACH, SkyMap, lightBox } from '../client/kernel/voxels-light.js';
import { NORMALS, PADDED, meshChunk, meshOne, meshTable, padChunk } from '../client/kernel/voxels-mesh.js';

const reg = new Registries();
fillBlocks(reg);
const info = buildBlockInfo(reg), table = meshTable(info), N = id => reg.blocks.get(`core:${id}`).num;
const STONE = N('stone'), DIRT = N('dirt'), WATER = N('water'), GLASS = reg.blocks.all().find(b => b.opacity < 1 && !b.liquid).num;
const NEON = reg.blocks.all().find(b => b.light && b.light[0] === 15).num;

const world = (chunks = [2, 2, 2]) => new VoxelWorld(chunks, info);
const fill = (w, x0, y0, z0, x1, y1, z1, cell) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) w.set(x, y, z, cell); };
const mesh = (w, cx = 0, cy = 0, cz = 0) => { const p = new Uint16Array(PADDED); padChunk(w, cx, cy, cz, p); return meshChunk(p, table); };
const quads = m => (m.solid?.quads ?? 0) + (m.clear?.quads ?? 0);

/** Area of all quads in square metres, and a check that every one is wound towards its normal. */
function areaOf(part) {
  let sum = 0;
  for (let q = 0; part && q < part.quads; q++) {
    const at = k => [0, 1, 2].map(a => part.pos[q * 16 + k * 4 + a] / 16), [a, b, c, d] = [0, 1, 2, 3].map(at), n = NORMALS[part.dat[q * 16] & 15];
    for (const [s, t] of [[b, c], [c, d]]) {
      const u = s.map((v, i) => v - a[i]), w = t.map((v, i) => v - a[i]);
      const cross = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], size = Math.hypot(...cross);
      if (size > 0) assert.ok((cross[0] * n[0] + cross[1] * n[1] + cross[2] * n[2]) / size > 0.99, `quad ${q} is wound the wrong way`);
      sum += size / 2;
    }
  }
  return sum;
}

/** Light of a cell out of a box that starts at x0, y0, z0. */
function lightAt(box, x0, y0, z0, w, d, x, y, z) {
  if (!box) return [0, 0, 0, 1, 0];
  const i = x - x0 + (z - z0) * w + (y - y0) * w * d, c = box.rgb[i];
  return [(c >> 11) / 31, ((c >> 5) & 63) / 63, (c & 31) / 31, 1 - box.sd[i * 2 + 1] / 255, box.sd[i * 2] / 255];
}
function lit(w, lamps = new Map()) {
  const sky = new SkyMap(w);
  for (let cy = 0; cy < w.chunks[1]; cy++) for (let cz = 0; cz < w.chunks[2]; cz++) for (let cx = 0; cx < w.chunks[0]; cx++) sky.chunk(cx, cy, cz);
  const boxes = new Map();
  const at = (x, y, z) => {
    const [cx, cy, cz] = [x >> 5, y >> 5, z >> 5], key = w.chunkIndex(cx, cy, cz);
    if (!boxes.has(key)) boxes.set(key, lightBox(w, sky, lamps, cx * 32, cy * 32, cz * 32, cx * 32 + 32, cy * 32 + 32, cz * 32 + 32));
    return lightAt(boxes.get(key), cx * 32, cy * 32, cz * 32, 32, 32, x, y, z);
  };
  return { sky, at };
}

test('the core library is large, complete and keeps its numbers', () => {
  const all = reg.blocks.all();
  assert.ok(all.length >= 170);
  for (const b of all) {
    assert.ok(b.num >= 1 && b.num <= 699, `${b.id} has the number ${b.num}`);
    assert.match(b.id, /^core:[a-z0-9-]+$/);
    assert.ok(b.title && b.category, `${b.id} needs a title and a category`);
    if (b.sound) assert.ok(SOUNDS.includes(b.sound), `${b.id} sounds like ${b.sound}`);
    if (b.pattern) assert.ok(PATTERNS.includes(b.pattern), `${b.id} has the pattern ${b.pattern}`);
  }
  assert.equal(new Set(all.map(b => b.num)).size, all.length);
  assert.equal(new Set(all.map(b => b.title)).size, all.length, 'two blocks share a title');
  // Saved worlds hold these numbers. If this fails, a saved world would change its look: give new blocks new numbers instead.
  const kept = {
    stone: 1, dirt: 2, grass: 3, sand: 12, 'ember-rock': 27, leaves: 30, 'ore-coal': 50, 'crystal-rose': 60, cobble: 100, 'brick-red': 106, 'plank-oak': 150, 'log-oak': 156, steel: 180,
    asphalt: 210, 'window-warm': 245, glass: 270, 'paint-paper': 300, 'enamel-paper': 324, 'neon-rose': 360, 'neon-white': 375, 'lamp-sodium': 380, bulbs: 385, 'screen-off': 400,
    'velvet-red': 430, 'carpet-arcade': 445, water: 460, lava: 461, bouncy: 470, conveyor: 475, 'hot-plate': 479,
  };
  for (const [id, num] of Object.entries(kept)) assert.equal(N(id), num, id);
});

test('block numbers must be valid and unique', () => {
  const blocks = list => ({ blocks: { all: () => list } });
  assert.throws(() => buildBlockInfo(blocks([{ id: 'a:x', num: 5 }, { id: 'a:y', num: 5 }])), /share the number 5/);
  assert.throws(() => buildBlockInfo(blocks([{ id: 'a:x', num: 0 }])), /needs a number/);
  assert.throws(() => buildBlockInfo(blocks([{ id: 'a:x', num: 1024 }])), /needs a number/);
});

test('block info knows walls, water and glass apart', () => {
  assert.deepEqual([info.solid[STONE], info.opaque[STONE], info.liquid[STONE]], [1, 1, 0]);
  assert.deepEqual([info.solid[WATER], info.opaque[WATER], info.liquid[WATER]], [0, 0, 1]);
  assert.deepEqual([info.solid[GLASS], info.opaque[GLASS]], [1, 0]);
  assert.equal(info.light[NEON * 3], 15);
});

test('cells can be set and read, also at the borders and outside', () => {
  const w = world([2, 1, 3]);
  assert.deepEqual(w.size, [64, 32, 96]);
  assert.equal(w.set(63, 31, 95, STONE), 0);
  assert.equal(w.get(63, 31, 95), STONE);
  assert.equal(w.get(63.9, 31.2, 95.5), STONE);
  assert.equal(w.set(63, 31, 95, DIRT), STONE);
  assert.equal(w.getChunk(1, 0, 2)[cellIndex(63, 31, 95)], DIRT);
  for (const p of [[-1, 0, 0], [64, 0, 0], [0, 32, 0], [0, -1, 0], [0, 0, 96]]) { assert.equal(w.set(...p, STONE), 0); assert.equal(w.get(...p), 0); }
  assert.deepEqual([...w.dirty], [w.chunkIndex(1, 0, 2)]);
  assert.deepEqual(w.chunkCoords(w.chunkIndex(1, 0, 2)), [1, 0, 2]);
});

test('versions grow with real changes only, and emptied chunks are let go', () => {
  const w = world();
  w.set(3, 3, 3, STONE); w.set(3, 3, 3, STONE);
  assert.equal(w.versions[0], 1);
  w.set(3, 3, 3, 0);
  assert.equal(w.versions[0], 2);
  assert.equal(w.getChunk(0, 0, 0), null);
  assert.throws(() => w.setChunk(0, 0, 0, new Uint16Array(5)), /32768/);
  assert.equal(w.setChunk(9, 0, 0, null), false);
});

test('top finds the ground from any height', () => {
  const w = world();
  assert.equal(w.top(5, 5), 0);
  w.set(5, 10, 5, STONE); w.set(5, 40, 5, STONE); w.set(5, 50, 5, WATER);
  assert.equal(w.top(5, 5), 41);
  assert.equal(w.top(5, 5, 39), 11);
  assert.equal(w.top(5, 5, 9), 0);
  assert.equal(w.top(-3, 5), 0);
});

test('rays hit the right face at the right distance', () => {
  const w = world();
  w.set(10, 10, 10, STONE);
  const hit = w.raycast([10.5, 20, 10.5], [0, -3, 0], 50);
  assert.deepEqual([hit.x, hit.y, hit.z, hit.nx, hit.ny, hit.nz, hit.cell], [10, 10, 10, 0, 1, 0, STONE]);
  assert.ok(Math.abs(hit.t - 9) < 1e-9);
  assert.equal(w.raycast([10.5, 20, 10.5], [0, -1, 0], 8.9), null);
  assert.equal(w.raycast([10.5, 20, 10.5], [0, 1, 0], 50), null);
  assert.equal(w.raycast([10.5, 20, 10.5], [0, 0, 0], 50), null);
  const outside = w.raycast([-100, 10.5, 10.5], [1, 0, 0], 200);
  assert.ok(Math.abs(outside.t - 110) < 1e-9 && outside.nx === -1);
  assert.deepEqual(w.raycast([10.5, 10.5, 10.5], [0, 0, 1], 5).t, 0);
});

test('rays pass over a slab, through water unless asked, and past a post', () => {
  const w = world();
  w.set(10, 10, 10, makeCell(STONE, SHAPE.SLAB)); w.set(20, 10, 10, makeCell(STONE, SHAPE.POST)); w.set(30, 10, 10, WATER);
  assert.equal(w.raycast([5, 10.7, 10.5], [1, 0, 0], 10), null);
  assert.ok(Math.abs(w.raycast([5, 10.3, 10.5], [1, 0, 0], 10).t - 5) < 1e-9);
  assert.equal(w.raycast([15, 10.5, 10.1], [1, 0, 0], 10), null);
  assert.ok(Math.abs(w.raycast([15, 10.5, 10.5], [1, 0, 0], 10).t - 5.3125) < 1e-9);
  assert.equal(w.raycast([25, 10.5, 10.5], [1, 0, 0], 10), null);
  assert.equal(w.raycast([25, 10.5, 10.5], [1, 0, 0], 10, { liquids: true }).x, 30);
});

test('rays agree with a check of every box in a random world', () => {
  const r = rng(7), w = world([1, 1, 1]), boxes = [];
  for (let i = 0; i < 260; i++) w.set(r.int(8, 20), r.int(8, 20), r.int(8, 20), makeCell(STONE, r.int(0, 7), r.int(0, 3), r.int(0, 1)));
  for (let y = 8; y <= 20; y++) for (let z = 8; z <= 20; z++) for (let x = 8; x <= 20; x++) if (w.get(x, y, z)) for (const b of cellBoxes(w.get(x, y, z))) boxes.push([b[0] + x, b[1] + y, b[2] + z, b[3] + x, b[4] + y, b[5] + z]);
  for (let i = 0; i < 3000; i++) {
    const o = [r.range(0, 32), r.range(0, 32), r.range(0, 32)], to = [r.range(8, 21), r.range(8, 21), r.range(8, 21)], d = to.map((v, a) => v - o[a]), len = Math.hypot(...d);
    let best = Infinity;
    for (const b of boxes) {
      let near = 0, far = 60;
      for (let a = 0; a < 3; a++) { const t0 = (b[a] - o[a]) * len / d[a], t1 = (b[a + 3] - o[a]) * len / d[a]; near = Math.max(near, Math.min(t0, t1)); far = Math.min(far, Math.max(t0, t1)); }
      if (near <= far) best = Math.min(best, near);
    }
    const hit = w.raycast(o, d, 60);
    if (best === Infinity) assert.equal(hit, null, `ray ${i} should miss`);
    else assert.ok(hit && Math.abs(hit.t - best) < 1e-6, `ray ${i}: ${hit?.t} instead of ${best}`);
  }
});

test('flat ground becomes one quad per side', () => {
  const w = world();
  fill(w, 0, 0, 0, 31, 3, 31, STONE);
  fill(w, 32, 0, 0, 63, 3, 31, STONE);
  const m = mesh(w);
  assert.equal(m.solid.quads, 5, 'the side towards the next chunk is hidden');
  assert.equal(m.clear, null);
  assert.equal(areaOf(m.solid), 32 * 32 * 2 + 32 * 4 * 3);
  assert.equal(mesh(world()).solid, null);
});

test('the mesh covers exactly the free faces of a random world', () => {
  const r = rng(11), w = world();
  for (let i = 0; i < 9000; i++) w.set(r.int(0, 40), r.int(0, 40), r.int(0, 40), r.pick([STONE, DIRT]));
  let free = 0;
  for (let y = 0; y < 32; y++) for (let z = 0; z < 32; z++) for (let x = 0; x < 32; x++) if (w.get(x, y, z)) for (const [a, b, c] of NORMALS.slice(0, 6)) if (!w.get(x + a, y + b, z + c)) free++;
  const m = mesh(w);
  assert.ok(Math.abs(areaOf(m.solid) - free) < 1e-6);
  assert.ok(m.solid.quads < free);
});

test('every shape is closed in every position, and full sides hide each other', () => {
  for (let code = 0; code < 64; code++) {
    const cell = makeCell(STONE, code & 7, (code >> 3) & 3, code >> 5), m = meshOne(cell, table), sum = [0, 0, 0];
    for (let q = 0; q < m.solid.quads; q++) {
      const one = { quads: 1, pos: m.solid.pos.subarray(q * 16, q * 16 + 16), dat: m.solid.dat.subarray(q * 16, q * 16 + 16) }, n = NORMALS[one.dat[0] & 15], area = areaOf(one);
      for (let a = 0; a < 3; a++) sum[a] += n[a] * area;
    }
    // The faces of a closed body, added up with their directions, cancel out.
    for (const v of sum) assert.ok(Math.abs(v) < 1e-6, `shape ${code} has a hole: ${sum}`);
  }
  const w = world(), slab = makeCell(STONE, SHAPE.SLAB);
  w.set(5, 5, 5, slab);
  const alone = quads(mesh(w));
  w.set(6, 5, 5, slab);
  assert.equal(quads(mesh(w)), alone * 2 - 2, 'two slabs side by side hide the faces between them');
  w.set(5, 4, 5, STONE);
  assert.equal(quads(mesh(w)), alone * 2 - 3 + 5, 'a slab and the block it stands on hide the faces between them');
});

test('glass and water go to the translucent mesh without inner faces', () => {
  const w = world();
  fill(w, 4, 4, 4, 7, 4, 7, GLASS);
  const glass = mesh(w);
  assert.equal(glass.solid, null);
  assert.equal(areaOf(glass.clear), 16 * 2 + 16);
  const pool = world();
  fill(pool, 4, 4, 4, 7, 5, 7, WATER);
  const water = mesh(pool).clear;
  assert.equal(Math.max(...Array.from({ length: water.quads * 4 }, (_, i) => water.pos[i * 4 + 1])), 5 * 16 + 14, 'the surface lies a little lower');
});

test('light falls off with distance and stops at walls', () => {
  const w = world();
  fill(w, 0, 0, 0, 63, 63, 63, STONE);
  fill(w, 10, 10, 10, 50, 12, 20, 0);
  w.set(12, 11, 15, NEON);
  const { at } = lit(w);
  let last = 1;
  for (let x = 13; x < 27; x++) { const v = at(x, 11, 15)[0]; assert.ok(v < last && v > 0, `cell ${x}: ${v}`); last = v; }
  assert.equal(at(12 + REACH, 11, 15)[0], 0);
  assert.equal(at(13, 14, 15)[4], 1);
  assert.equal(at(13, 14, 15)[0], 0);
  assert.equal(at(13, 11, 15)[3], 0, 'no sky down here');
});

test('light crosses chunk borders without a seam, whichever box asks', () => {
  const r = rng(3), w = world();
  fill(w, 0, 0, 0, 63, 20, 63, STONE);
  for (let i = 0; i < 5000; i++) w.set(r.int(0, 63), r.int(21, 60), r.int(0, 63), STONE);
  for (let i = 0; i < 60; i++) w.set(r.int(0, 63), r.int(21, 60), r.int(0, 63), NEON);
  const { sky, at } = lit(w), box = lightBox(w, sky, new Map(), 20, 22, 20, 44, 46, 44);
  let bright = 0;
  for (let y = 22; y < 46; y++) for (let z = 20; z < 44; z++) for (let x = 20; x < 44; x++) {
    const a = lightAt(box, 20, 22, 20, 24, 24, x, y, z), b = at(x, y, z);
    for (let k = 0; k < 5; k++) assert.ok(Math.abs(a[k] - b[k]) < 0.06, `cell ${x} ${y} ${z}, channel ${k}: ${a[k]} or ${b[k]}`);
    if (a[0] > 0.1) bright++;
  }
  assert.ok(bright > 1000);
});

test('a lamp that is taken away leaves nothing behind', () => {
  const w = world();
  fill(w, 0, 0, 0, 63, 9, 63, STONE);
  const before = lit(w), lamps = new Map([['a', { id: 'a', x: 31, y: 12, z: 31, r: 0, g: 12, b: 0 }]]);
  assert.equal(before.at(31, 12, 31)[1], 0);
  const during = lit(w, lamps);
  assert.ok(during.at(31, 12, 31)[1] > 0.7 && during.at(34, 12, 31)[1] > 0.3 && during.at(34, 12, 31)[0] === 0);
  assert.deepEqual(lit(w).at(34, 12, 31), before.at(34, 12, 31));
});

test('the sky reaches in under a roof and fades', () => {
  const w = world();
  fill(w, 0, 0, 0, 63, 9, 63, STONE);
  fill(w, 10, 14, 10, 53, 14, 53, STONE);
  const { at, sky } = lit(w);
  assert.equal(at(5, 11, 30)[3], 1);
  assert.ok(at(11, 11, 30)[3] > at(15, 11, 30)[3] && at(15, 11, 30)[3] > at(20, 11, 30)[3]);
  assert.equal(at(31, 11, 31)[3], 0);
  w.set(31, 14, 31, 0);
  assert.equal(sky.cell(31, 14, 31), 10, 'the whole shaft below the hole must be lit again');
  assert.equal(lit(w).at(31, 11, 31)[3], 1);
});

test('open air needs no light data', () => {
  const w = world();
  assert.equal(lightBox(w, new SkyMap(w), new Map(), 0, 32, 0, 32, 64, 32), null);
});
