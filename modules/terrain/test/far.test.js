// The coarse chunks of the far view (client/kernel/voxels-lod.js): what they keep of the real world, and that nobody can look behind them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { VoxelWorld, buildBlockInfo } from '../../../shared/voxel.js';
import fillBlocks from '../../../shared/blocks.js';
import { SHAPE, makeCell } from '../../../shared/cells.js';
import { Registries } from '../../../shared/registry.js';
import { rng } from '../../../shared/rng.js';
import { NORMALS, PADDED, meshChunk, meshTable, padChunk } from '../../../client/kernel/voxels-mesh.js';
import { meshFar } from '../../../client/kernel/voxels-lod.js';

const reg = new Registries();
fillBlocks(reg);
const info = buildBlockInfo(reg), table = meshTable(info), N = id => reg.blocks.get(`core:${id}`).num;
const STONE = N('stone'), DIRT = N('dirt'), SNOW = N('snow'), WATER = N('water'), GLASS = N('glass'), WINDOW = N('window-warm'), NEON = N('neon-rose'), LAMP = N('lamp-sodium');

const world = (chunks = [1, 1, 1]) => new VoxelWorld(chunks, info);
const fill = (w, x0, y0, z0, x1, y1, z1, cell) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) w.set(x, y, z, cell); };
const coarse = (w, cx = 0, cy = 0, cz = 0) => meshFar(w, table, cx, cy, cz);
const fine = (w, cx, cy, cz) => { const p = new Uint16Array(PADDED); return padChunk(w, cx, cy, cz, p) ? meshChunk(p, table).solid : null; };

const AXES = [[2, 1], [0, 2], [0, 1]];                                     // u and v of a side by the axis of its normal
/** The quads of parts as { dir, plane, lo, hi (u and v), a, b, which }, in metres of the world. parts: [[part, cx, cy, cz], ...] */
function sidesOf(parts) {
  const out = [];
  for (const [part, ...at] of parts) for (let q = 0; part && q < part.quads; q++) {
    const dir = part.dat[q * 16] & 15, axis = dir >> 1, [ua, va] = AXES[axis === 0 ? 0 : axis === 1 ? 1 : 2];
    const n = axis === 0 ? 0 : axis === 1 ? 1 : 2, p = k => [0, 1, 2].map(a => part.pos[q * 16 + k * 4 + a] / 16 + at[a] * 32), c = [0, 1, 2, 3].map(p);
    const b1 = part.dat[q * 16 + 1];
    out.push({
      dir, axis: n, ua, va, plane: c[0][n], lo: [Math.min(...c.map(v => v[ua])), Math.min(...c.map(v => v[va]))], hi: [Math.max(...c.map(v => v[ua])), Math.max(...c.map(v => v[va]))],
      a: part.pos[q * 16 + 3], b: part.dat[q * 16 + 2] | (b1 >> 4) << 8, which: b1 & 15,
    });
  }
  return out;
}

/** The block a coarse side shows at u, v. */
const shows = (s, u, v) => (s.which >> ((Math.floor(u) & 1) | (Math.floor(v) & 1) << 1) & 1 ? s.b : s.a);

/** Looks from every empty coarse cell along the axes: the first thing seen must be the front of a side, and must not stand behind something solid. */
function assertClosed(w, sides, every = 1) {
  const [sx, sy, sz] = w.size, empty = (x, y, z) => { for (let i = 0; i < 8; i++) if (w.get(x + (i & 1), y + (i >> 1 & 1), z + (i >> 2)) !== 0) return false; return true; };
  const lanes = [new Map(), new Map(), new Map()];                         // per axis: the sides by the metre they cover
  for (const s of sides) for (let v = Math.floor(s.lo[1]); v < s.hi[1]; v++) for (let u = Math.floor(s.lo[0]); u < s.hi[0]; u++) {
    const key = u + v * 1024, list = lanes[s.axis].get(key);
    if (list) list.push(s); else lanes[s.axis].set(key, [s]);
  }
  let looks = 0, turn = 0;
  for (let y = 0; y < sy; y += 2) for (let z = 0; z < sz; z += 2) for (let x = 0; x < sx; x += 2) {
    if (turn++ % every || !empty(x, y, z)) continue;
    for (let corner = 0; corner < 8; corner++) {
      const at = [x + (corner & 1), y + (corner >> 1 & 1), z + (corner >> 2)];
      for (let dir = 0; dir < 6; dir++) {
        const axis = dir >> 1 === 0 ? 0 : dir >> 1 === 1 ? 1 : 2, [ua, va] = AXES[axis], step = dir & 1 ? -1 : 1, u = at[ua] + 0.5, v = at[va] + 0.5, from = at[axis] + 0.5;
        let near = Infinity, fronts = 0;
        for (const s of lanes[axis].get(at[ua] + at[va] * 1024) ?? []) {
          if (u < s.lo[0] || u > s.hi[0] || v < s.lo[1] || v > s.hi[1]) continue;
          const d = (s.plane - from) * step;
          if (d <= 0 || d > near) continue;
          if (d < near) { near = d; fronts = 0; }
          if (s.dir !== dir) fronts++;
        }
        const p = [...at];
        let wall = Infinity;
        for (let d = 0; p[axis] >= 0 && p[axis] < w.size[axis]; p[axis] += step, d++) if (w.get(...p) !== 0) { wall = d - 0.5; break; }
        looks++;
        assert.ok(near <= wall, `from ${at} in direction ${dir} one looks ${near - wall} m into the ground`);
        if (near < Infinity) assert.equal(fronts, 1, `from ${at} in direction ${dir} one sees ${fronts ? 'two sides at once' : 'the back of a side'} after ${near} m`);
      }
    }
  }
  assert.ok(looks > 1000);
}

/** Hills with overhangs, a tower, loose blocks. */
function landscape(chunks, seed) {
  const w = world(chunks), r = rng(seed), [sx, sy, sz] = w.size, a = r() * 6, b = r() * 6;
  for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) {
    const h = Math.round(sy * 0.4 + Math.sin(x / 7 + a) * 5 + Math.cos(z / 5 + b) * 4 + Math.sin((x + z) / 3) * 1.5);
    for (let y = 0; y < h; y++) w.set(x, y, z, y > h - 2 ? SNOW : y > h - 4 ? DIRT : STONE);
  }
  for (let i = 0; i < 120; i++) w.set(Math.floor(r() * sx), Math.floor(r() * sy), Math.floor(r() * sz), i % 3 ? STONE : 0);
  fill(w, 9, 2, 9, 9, sy - 3, 9, STONE);
  return w;
}

test('air, a chunk outside the world, a buried chunk and a meadow give nothing', () => {
  const w = world([3, 3, 3]);
  assert.equal(coarse(w), null);
  assert.equal(coarse(w, 5, 0, 0), null);
  fill(w, 31, 31, 31, 64, 64, 64, STONE);
  assert.equal(coarse(w, 1, 1, 1), null, 'nobody can see a chunk with solid ground all around');
  const plant = reg.blocks.all().find(b => b.form === 'plant');
  if (plant) { const m = world(); fill(m, 0, 0, 0, 31, 0, 31, plant.num); assert.equal(coarse(m), null); }
  const last = world();
  last.set(4, 4, 4, STONE);
  assert.ok(coarse(last));
  last.set(4, 4, 4, 0);
  assert.equal(coarse(last), null, 'the last block was taken away');
});

test('every side is wound towards its normal and counted in the right run', () => {
  const part = coarse(landscape([1, 1, 1], 3));
  assert.equal(part.pos.length, part.quads * 16);
  assert.equal(part.dat.length, part.quads * 16);
  assert.equal(part.runs.length, 8);
  assert.equal(part.runs.reduce((a, b) => a + b), part.quads);
  assert.equal(part.runs[0] + part.runs[7], 0, 'no shapes and no plants');
  const run = Array.from(part.runs).flatMap((n, r) => Array(n).fill(r)), low = [512, 512, 512], high = [0, 0, 0];
  for (let q = 0; q < part.quads; q++) {
    const dir = part.dat[q * 16] & 15, c = [0, 1, 2, 3].map(k => [0, 1, 2].map(a => part.pos[q * 16 + k * 4 + a]));
    assert.equal(dir, run[q] - 1, `quad ${q} stands in the wrong run`);
    for (const [s, t] of [[c[1], c[2]], [c[2], c[3]]]) {
      const u = s.map((v, a) => v - c[0][a]), v = t.map((x, a) => x - c[0][a]), cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      assert.ok(cross.reduce((sum, x, a) => sum + x * NORMALS[dir][a], 0) > 0, `quad ${q} is wound the wrong way or has no size`);
    }
    for (const p of c) for (let a = 0; a < 3; a++) { low[a] = Math.min(low[a], p[a]); high[a] = Math.max(high[a], p[a]); }
  }
  assert.deepEqual([part.min, part.max], [low, high]);
});

test('the outside is closed, for land, towers, overhangs and loose blocks', () => {
  for (const seed of [1, 2, 3]) { const w = landscape([1, 1, 1], seed); assertClosed(w, sidesOf([[coarse(w), 0, 0, 0]])); }
});

test('no hole opens where a fine chunk and a coarse one meet, whichever side is which', () => {
  const w = landscape([2, 2, 2], 11);
  for (const turn of [0, 1, 2]) {                                          // a chequerboard, its opposite, and all coarse
    const parts = [];
    for (let i = 0; i < w.count; i++) {
      const [cx, cy, cz] = w.chunkCoords(i), rough = turn === 2 || (cx + cy + cz + turn) % 2 === 0;
      parts.push([rough ? coarse(w, cx, cy, cz) : fine(w, cx, cy, cz), cx, cy, cz]);
    }
    assertClosed(w, sidesOf(parts), 5);
  }
});

test('flat ground, walls and thin towers lie exactly where they are', () => {
  const w = world();
  fill(w, 0, 0, 0, 31, 6, 31, DIRT);                                       // seven metres: not a multiple of two
  let up = sidesOf([[coarse(w), 0, 0, 0]]).filter(s => s.dir === 2);
  assert.equal(up.length, 1, 'flat ground is one quad');
  assert.deepEqual([up[0].plane, up[0].lo, up[0].hi, up[0].a], [7, [0, 0], [32, 32], DIRT]);
  fill(w, 13, 7, 21, 13, 29, 21, STONE);
  fill(w, 5, 7, 5, 5, 30, 5, makeCell(STONE, SHAPE.POST));
  const sides = sidesOf([[coarse(w), 0, 0, 0]]);
  const tower = dir => sides.filter(s => s.dir === dir && s.a === STONE);
  assert.ok(tower(0).some(s => s.plane === 14 && s.lo[0] === 21 && s.hi[0] === 22 && s.hi[1] === 30), 'a tower one metre wide stays one metre wide');
  assert.ok(tower(1).some(s => s.plane === 13 && s.lo[1] <= 8), 'and is one long quad');
  assert.ok(tower(0).some(s => Math.abs(s.plane - 5.6875) < 1e-6 && s.hi[0] - s.lo[0] < 0.4), 'a post stays as thin as a post');
});

test('a front of two materials keeps every window in its place', () => {
  const w = world(), r = rng(5);
  fill(w, 0, 0, 0, 31, 31, 9, STONE);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) if (r() < 0.4) w.set(x, y, 9, WINDOW);
  const front = sidesOf([[coarse(w), 0, 0, 0]]).filter(s => s.dir === 4);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const s = front.filter(q => x >= q.lo[0] && x < q.hi[0] && y >= q.lo[1] && y < q.hi[1]);
    assert.equal(s.length, 1, `one side at ${x}, ${y}`);
    assert.equal(s[0].plane, 10);
    assert.equal(shows(s[0], x, y), w.get(x, y, 9) & 1023, `the block at ${x}, ${y}`);
  }
  const plain = world();
  fill(plain, 0, 0, 0, 31, 31, 9, STONE);
  for (let y = 0; y < 32; y += 2) for (let x = 0; x < 32; x += 2) plain.set(x, y, 9, WINDOW);
  assert.equal(coarse(plain).runs[5], 1, 'a regular front is one quad');
});

test('neon shows through the glass around it, and glass alone stays glass', () => {
  const w = world();
  fill(w, 8, 8, 0, 12, 12, 31, GLASS);
  assert.ok(sidesOf([[coarse(w), 0, 0, 0]]).every(s => s.a === GLASS && s.which === 0));
  fill(w, 10, 10, 0, 10, 10, 31, NEON);
  assert.ok(sidesOf([[coarse(w), 0, 0, 0]]).filter(s => s.dir === 0).some(s => shows(s, 6.5, 10.5) === NEON));
});

test('no wall of water stands at the border of two chunks', () => {
  const w = world([2, 1, 1]);
  fill(w, 0, 0, 0, 63, 3, 31, STONE);
  fill(w, 0, 4, 0, 63, 9, 31, WATER);
  assert.equal(sidesOf([[coarse(w), 0, 0, 0]]).filter(s => s.dir === 0).length, 0);
  assert.equal(sidesOf([[coarse(w, 1), 1, 0, 0]]).filter(s => s.dir === 1).length, 0);
});

test('lamps light their surroundings from afar, across the border too, and say when they change', () => {
  const w = world([2, 1, 1]), at = (part, x, y, z) => { const c = part.glow[(x >> 2) + (z >> 2) * 8 + (y >> 2) * 64]; return [c >> 11, c >> 5 & 63, c & 31]; };
  fill(w, 0, 0, 0, 63, 3, 31, STONE);
  const dark = coarse(w);
  assert.equal(dark.glow, null, 'no lamp, no light');
  w.set(30, 5, 16, LAMP);
  const near = coarse(w), next = coarse(w, 1), reach = Math.max(...info.light.slice(LAMP * 3, LAMP * 3 + 3));
  assert.notEqual(near.lamps, dark.lamps);
  assert.ok(at(near, 29, 5, 17)[0] > 20, 'bright beside the lamp');
  assert.deepEqual(at(near, 30 - reach - 6, 5, 16), [0, 0, 0], 'dark where its light does not reach');
  assert.ok(at(next, 1, 5, 16)[0] > 15, 'the light goes on in the next chunk');
  w.set(30, 5, 16, 0);
  assert.equal(coarse(w).glow, null, 'and is gone with the lamp');
  assert.equal(coarse(w).lamps, dark.lamps);
});

test('a step in a wall knows on which side the sun never gets to it, and open land lets every sun in', () => {
  const w = world(), shutAt = part => Array.from({ length: part.quads }, (_, q) => ({ dir: part.dat[q * 16] & 15, x: Math.min(part.pos[q * 16], part.pos[q * 16 + 8]) / 16, y: part.pos[q * 16 + 1] / 16, bits: part.dat[q * 16 + 3] }));
  fill(w, 0, 0, 0, 31, 3, 31, STONE);
  assert.ok(shutAt(coarse(w)).every(s => s.bits === 0), 'nothing stands on a plain');
  fill(w, 0, 4, 0, 15, 29, 31, STONE);                                     // a wall that looks towards +x, with two steps on the way down
  fill(w, 16, 4, 0, 17, 19, 31, STONE);
  fill(w, 18, 4, 0, 19, 9, 31, STONE);
  const tops = shutAt(coarse(w)).filter(s => s.dir === 2), towards = k => 1 << k;
  for (const [x, y] of [[16, 20], [18, 10]]) {
    const step = tops.filter(s => s.x === x && s.y === y);
    assert.ok(step.length > 0 && step.every(s => (s.bits & towards(4)) !== 0), `the step at ${y} m lies in the shade of the wall behind it`);
    assert.ok(step.every(s => (s.bits & towards(0)) === 0), 'and in the sun that shines on the wall');
  }
  assert.ok(tops.filter(s => s.y === 30).every(s => s.bits === 0), 'the top of the wall sees every sun');
  assert.ok(tops.filter(s => s.y === 4).every(s => s.bits === 0), 'a large piece of ground does not go dark because one end of it does');
});

test('a coarse landscape is lighter than the fine one, ragged as it may be', () => {
  const w = landscape([1, 1, 1], 8), rough = coarse(w).quads, exact = fine(w, 0, 0, 0).quads;
  assert.ok(rough < exact * 0.75, `${rough} quads instead of ${exact}`);
});
