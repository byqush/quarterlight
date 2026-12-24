// What makes the blocks cheap must never show: shared buffers keep every piece whole, nothing that can be seen is left out,
// panes are drawn from back to front, and the short cuts of light and loading give the same world as the long way round.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import fillBlocks from '../../../shared/blocks.js';
import { SHAPE, makeCell } from '../../../shared/cells.js';
import { rleEncode } from '../../../shared/protocol.js';
import { Registries } from '../../../shared/registry.js';
import { rng } from '../../../shared/rng.js';
import { VoxelWorld, buildBlockInfo } from '../../../shared/voxel.js';
import { SkyMap, lightBox } from '../../../client/kernel/voxels-light.js';
import { NORMALS, PADDED, meshChunk, meshTable, padChunk } from '../../../client/kernel/voxels-mesh.js';
import { createPages, createPanes, give, take } from '../../../client/kernel/voxels-pages.js';
import { play } from '../../../tools/play.mjs';
import { countBlocks, placeToSeen, setView, viewsAround } from './speed.mjs';

const reg = new Registries();
fillBlocks(reg);
const info = buildBlockInfo(reg), table = meshTable(info), N = id => reg.blocks.get(`core:${id}`).num;
const STONE = N('stone'), DIRT = N('dirt'), WATER = N('water'), GLASS = N('glass'), NEON = N('neon-rose');
const material = () => new THREE.RawShaderMaterial(), renderer = { extensions: { has: () => true }, info: { render: { frame: 0 } } };

/** A part of `quads` quads whose corners all carry `mark`, somewhere in the chunk. */
function partOf(quads, mark, runs = null) {
  const pos = new Uint16Array(quads * 16), dat = new Uint8Array(quads * 16);
  for (let i = 0; i < quads * 4; i++) { pos[i * 4] = (i * 7) % 512; pos[i * 4 + 1] = (i * 3) % 512; pos[i * 4 + 2] = i % 512; pos[i * 4 + 3] = mark; dat[i * 4 + 3] = i % 251; }
  return { quads, pos, dat, min: [0, 0, 0], max: [512, 512, 512], runs, under: false };
}
/** A camera at a place that looks at another. far sees every world. */
function cameraAt(eye, look, fov = 170) {
  const c = new THREE.PerspectiveCamera(fov, 1, 0.1, 5000);
  c.position.set(...eye);
  c.lookAt(...look);
  c.updateMatrixWorld();
  return c;
}
/** All quads the meshes of a group would draw now, in their order: [mark, x, y, z of the first corner, data of the first corner]. */
function drawn(root, camera, shadow = false) {
  const out = [];
  for (const mesh of root.children) {
    if (!mesh.visible) continue;
    if (shadow) mesh.onBeforeShadow(renderer, mesh, null, camera, null, { side: THREE.BackSide }); else mesh.onBeforeRender(renderer, null, camera);
    const { position, aData } = mesh.geometry.attributes, index = mesh.geometry.index.array;
    for (let r = 0; r < mesh._multiDrawCount; r++) {
      const from = mesh._multiDrawStarts[r] / 4, n = mesh._multiDrawCounts[r];
      assert.ok(Number.isInteger(from / 6) && n % 6 === 0 && from + n <= index.length, 'a range covers whole quads of the buffer');
      for (let i = from; i < from + n; i += 6) { const v = index[i] * 4, p = position.array; out.push([p[v + 3], p[v], p[v + 1], p[v + 2], aData.array[v + 3]]); }
    }
  }
  return out;
}
const world = (chunks = [2, 2, 2]) => new VoxelWorld(chunks, info);
const meshOf = (w, cx = 0, cy = 0, cz = 0) => { const p = new Uint16Array(PADDED); padChunk(w, cx, cy, cz, p); return meshChunk(p, table); };

test('room is handed out without overlaps and comes back whole', () => {
  const r = rng(1), page = { free: [[0, 4096]] }, held = [];
  for (let i = 0; i < 6000; i++) {
    if (r.int(0, 9) < 5 && held.length) { const [from, size] = held.splice(r.int(0, held.length - 1), 1)[0]; give(page, from, size); } else {
      const size = r.int(1, 9) * 32, from = take(page, size);
      if (from >= 0) held.push([from, size]);
    }
    if (i % 200) continue;
    const all = [...held, ...page.free].sort((a, b) => a[0] - b[0]);
    let at = 0;
    for (const [from, size] of all) { assert.equal(from, at, 'no gap and no overlap'); at += size; }
    assert.equal(at, 4096);
    for (let k = 1; k < page.free.length; k++) assert.ok(page.free[k][0] > page.free[k - 1][0] + page.free[k - 1][1], 'two free places that touch are one');
  }
  for (const [from, size] of held) give(page, from, size);
  assert.deepEqual(page.free, [[0, 4096]]);
});

test('thousands of changes leave exactly the pieces that should be there, in no more room than needed', () => {
  const r = rng(2), root = new THREE.Group(), pages = createPages({ parent: root, material: material(), page: 4096 }), model = new Map(), see = cameraAt([256, 4000, 256], [256, 0, 257]);
  let mark = 0, most = 0;
  for (let i = 1; i <= 5000; i++) {
    const key = r.int(0, 60);
    if (r.int(0, 5) === 0) { assert.equal(pages.drop(key), model.has(key)); model.delete(key); } else {
      const quads = r.int(0, 3) ? r.int(1, 200) : r.int(200, 900);
      mark = mark % 1000 + 1;
      pages.put(key, partOf(quads, mark), key % 8 * 32, 0, (key >> 3) * 32);
      model.set(key, { quads, mark });
    }
    most = Math.max(most, pages.totals().room);
    if (i % 500) continue;
    const found = new Map();
    for (const [m] of drawn(root, see)) found.set(m, (found.get(m) ?? 0) + 1);
    const want = new Map();
    for (const { quads, mark: m } of model.values()) want.set(m, (want.get(m) ?? 0) + quads);
    assert.deepEqual([...found].sort((a, b) => a[0] - b[0]), [...want].sort((a, b) => a[0] - b[0]));
    assert.equal(pages.totals().quads, [...model.values()].reduce((n, p) => n + p.quads, 0));
  }
  assert.ok(most <= 4096 * 8, `${most} quads of room for at most ${61 * 900}`);
  for (const key of model.keys()) pages.drop(key);
  assert.deepEqual([pages.totals().quads, pages.totals().pages], [0, 1], 'empty pages are let go, one is kept');
  pages.clear();
  assert.equal(root.children.length, 0);
});

test('a scattered page is pushed together before a new one is made', () => {
  const root = new THREE.Group(), pages = createPages({ parent: root, material: material(), page: 3200 }), see = cameraAt([16, 4000, 16], [16, 0, 17]);
  for (let k = 0; k < 50; k++) pages.put(k, partOf(50, k + 1), 0, 0, 0);
  for (let k = 0; k < 50; k += 2) pages.drop(k);                               // every second place is free now, none is large
  pages.put('large', partOf(900, 777), 0, 0, 0);
  assert.equal(pages.totals().pages, 1);
  const marks = new Map();
  for (const [m] of drawn(root, see)) marks.set(m, (marks.get(m) ?? 0) + 1);
  assert.equal(marks.get(777), 900);
  for (let k = 1; k < 50; k += 2) assert.equal(marks.get(k + 1), 50, `piece ${k} is still whole`);
});

test('a piece keeps its place while it changes a little, and only that place is sent again', () => {
  const root = new THREE.Group(), pages = createPages({ parent: root, material: material(), page: 4096 });
  pages.put('a', partOf(300, 1), 0, 0, 0);
  pages.put('b', partOf(300, 2), 32, 0, 0);
  const { position } = root.children[0].geometry.attributes;
  position.clearUpdateRanges();
  pages.put('a', partOf(310, 3), 0, 0, 0);
  assert.deepEqual(position.updateRanges, [{ start: 0, count: 310 * 16 }]);
  pages.show('a', false);
  pages.put('a', partOf(2000, 4), 0, 0, 0);
  assert.ok(!drawn(root, cameraAt([16, 4000, 16], [16, 0, 17])).some(q => q[0] === 4), 'a hidden piece stays hidden when it moves');
});

test('the mesher counts its quads by the side they face, plants last', () => {
  const plant = { ...reg.blocks.get('core:leaves'), id: 'test:reed', num: 1000, form: 'plant', solid: false }, own = buildBlockInfo({ blocks: { all: () => [...reg.blocks.all(), plant] } }), t = meshTable(own);
  const w = new VoxelWorld([2, 2, 2], own), r = rng(4);
  for (let i = 0; i < 5000; i++) w.set(r.int(0, 33), r.int(0, 33), r.int(0, 33), r.pick([STONE, DIRT, GLASS, WATER, 1000, makeCell(STONE, r.int(1, 7), r.int(0, 3), r.int(0, 1))]));
  const p = new Uint16Array(PADDED);
  padChunk(w, 0, 0, 0, p);
  const { solid, clear } = meshChunk(p, t);
  let at = 0;
  for (let run = 0; run < 8; run++) for (let k = 0; k < solid.runs[run]; k++, at++) {
    const a = solid.dat[at * 16], b = solid.dat[at * 16 + 1], isPlant = solid.pos[at * 16 + 3] === 1000;
    assert.equal(isPlant, run === 7);
    if (run > 0 && run < 7) { assert.equal(a & 15, run - 1); assert.equal(a & 64, 0); }
    if (run === 7) assert.equal(b & 64, 64);
  }
  assert.equal(at, solid.quads);
  assert.equal(clear.runs.reduce((x, y) => x + y, 0), clear.quads);
  assert.ok(solid.runs.every(n => n > 0) && clear.under, 'every kind was there');
  let plants = 0;
  for (const v of w.getChunk(0, 0, 0)) if ((v & 1023) === 1000) plants++;
  assert.equal(solid.runs[7], plants * 4);
});

test('plants get a call of their own, and none where nobody could make one out', () => {
  const root = new THREE.Group(), plants = { material: material(), ready: false, asked: 0, wanted() { this.asked++; }, reach: () => 95 };
  const pages = createPages({ parent: root, material: material(), page: 4096, plants }), near = cameraAt([16, 60, 16], [16, 0, 17]), far = cameraAt([16, 400, 16], [16, 0, 17]);
  const kind = (camera, m) => drawn(root, camera).filter(q => q[0] === m).length;
  pages.put('bare', partOf(20, 1), 0, 0, 0);
  assert.deepEqual([root.children.length, plants.asked], [1, 0], 'a world without plants pays nothing for them');
  pages.put('green', partOf(30, 2, Uint32Array.of(0, 0, 0, 0, 0, 0, 0, 30)), 0, 0, 0);
  const [solid, leaf] = root.children;
  assert.deepEqual([leaf.material === plants.material, leaf.geometry === solid.geometry, leaf.castShadow, plants.asked], [true, true, false, 1]);
  assert.equal(leaf.visible, false, 'they wait for their shader');
  plants.ready = true;
  pages.showPlants();
  assert.deepEqual([kind(near, 1), kind(near, 2)], [20, 30]);
  assert.deepEqual([kind(far, 1), kind(far, 2)], [20, 0]);
  pages.drop('green');
  assert.equal(leaf.visible, false);
  pages.clear();
  assert.equal(root.children.length, 0);
});

test('water has no walls around a post or a plant, and a block that is only light is not drawn', () => {
  const reed = { ...reg.blocks.get('core:reeds'), num: 1000, id: 'test:reed' }, ghost = { ...reg.blocks.get('core:stone'), num: 1001, id: 'test:light', opacity: 0, solid: false, light: [9, 9, 9] };
  const own = buildBlockInfo({ blocks: { all: () => [...reg.blocks.all(), reed, ghost] } }), t = meshTable(own), faces = inner => {
    const w = new VoxelWorld([1, 1, 1], own), p = new Uint16Array(PADDED);
    for (let z = 4; z < 7; z++) for (let x = 4; x < 7; x++) { w.set(x, 1, z, STONE); w.set(x, 2, z, WATER); }
    w.set(5, 2, 5, inner);
    padChunk(w, 0, 0, 0, p);
    const { clear } = meshChunk(p, t);
    let inside = 0;                                              // quads of water that stand upright on the edge of the cell in the middle
    for (let q = 0; q < clear.quads; q++) {
      const side = clear.dat[q * 16] & 15, x = [0, 1, 2, 3].map(k => clear.pos[(q * 4 + k) * 4]), z = [0, 1, 2, 3].map(k => clear.pos[(q * 4 + k) * 4 + 2]);
      if ((side < 2 && (x[0] === 80 || x[0] === 96)) || (side > 3 && (z[0] === 80 || z[0] === 96))) inside++;
    }
    return inside;
  };
  assert.equal(faces(makeCell(STONE, SHAPE.POST)), 0);
  assert.equal(faces(1000), 0);
  assert.equal(faces(makeCell(STONE, SHAPE.SLAB)), 4, 'beside half a block one does see the water');
  for (const cell of [1001, makeCell(1001, SHAPE.POST)]) {
    const w = new VoxelWorld([1, 1, 1], own), p = new Uint16Array(PADDED);
    w.set(5, 5, 5, cell);
    padChunk(w, 0, 0, 0, p);
    assert.deepEqual(meshChunk(p, t), { solid: null, clear: null });
  }
});

test('no side that can be seen is left out, and most of the others are', () => {
  const r = rng(9), w = world([3, 2, 3]), root = new THREE.Group(), pages = createPages({ parent: root, material: material(), castShadow: true });
  for (let i = 0; i < 9000; i++) w.set(r.int(0, 95), r.int(0, 30), r.int(0, 95), r.int(0, 9) ? STONE : makeCell(DIRT, SHAPE.STAIRS, r.int(0, 3), 0));
  const all = [];
  for (let i = 0; i < w.count; i++) {
    const c = w.chunkCoords(i), part = meshOf(w, ...c).solid;
    if (!part) continue;
    pages.put(i, part, c[0] * 32, c[1] * 32, c[2] * 32);
    for (let q = 0; q < part.quads; q++) all.push([part.pos[q * 16] / 16 + c[0] * 32, part.pos[q * 16 + 1] / 16 + c[1] * 32, part.pos[q * 16 + 2] / 16 + c[2] * 32, part.dat[q * 16] & 15]);
  }
  const key = (x, y, z) => `${x} ${y} ${z}`;
  for (const [eye, look] of [[[48, 20, 48], [90, 10, 60]], [[-40, 50, -30], [40, 0, 40]], [[48, 90, 48], [48, 0, 49]], [[100, 3, 10], [0, 30, 90]]]) {
    const camera = cameraAt(eye, look, 60), seen = new Set(drawn(root, camera).map(q => key(q[1] / 16, q[2] / 16, q[3] / 16)));
    const m = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), v = new THREE.Vector4();
    for (const [x, y, z, n] of all) {
      v.set(x, y, z, 1).applyMatrix4(m);
      const inside = v.w > 0 && Math.abs(v.x) < v.w && Math.abs(v.y) < v.w && Math.abs(v.z) < v.w, facing = NORMALS[n][0] * (eye[0] - x) + NORMALS[n][1] * (eye[1] - y) + NORMALS[n][2] * (eye[2] - z) > 0;
      if (inside && facing) assert.ok(seen.has(key(x, y, z)), `a face at ${x} ${y} ${z} towards ${NORMALS[n]} is missing from ${eye}`);
    }
    assert.ok(pages.totals().drawn < all.length * 0.8, `${pages.totals().drawn} of ${all.length} quads`);
  }
  // The sun draws the sides that look away from it, and shapes completely.
  const sun = new THREE.OrthographicCamera(-200, 200, 200, -200, 0.1, 1000);
  sun.position.set(148, 200, 98); sun.lookAt(48, 0, 48); sun.updateMatrixWorld();
  const shadow = drawn(root, sun, true).length, away = all.filter(([, , , n]) => n > 5 || NORMALS[n][0] * 100 + NORMALS[n][1] * 200 + NORMALS[n][2] * 50 < 0).length;
  assert.ok(shadow >= away && shadow < all.length, `${shadow} of ${all.length}, ${away} look away`);
});

test('panes are drawn from back to front, whoever looks from where', () => {
  const root = new THREE.Group(), panes = createPanes({ parent: root, material: material() }), r = rng(6), w = world([4, 2, 4]);
  for (let i = 0; i < 2500; i++) w.set(r.int(0, 127), r.int(0, 63), r.int(0, 127), GLASS);
  let quads = 0;
  for (let i = 0; i < w.count; i++) { const c = w.chunkCoords(i), part = meshOf(w, ...c).clear; if (part) { panes.put(i, part, c[0] * 32, c[1] * 32, c[2] * 32); quads += part.quads; } }
  assert.ok(quads > 4096, 'the buffer had to grow');
  assert.equal(panes.totals().quads, quads);
  for (const [eye, look] of [[[64, 30, 64], [100, 30, 80]], [[-20, 80, -30], [64, 0, 64]], [[70, 10, 130], [60, 40, 0]]]) {
    const camera = cameraAt(eye, look, 100);
    for (let i = 0; i < 60; i++) panes.frame(camera);                          // near pieces are sorted one per frame
    const at = eye.map(v => Math.floor(v / 32)), order = [], list = drawn(root, camera);
    let chunk = '';
    for (const [, x, y, z] of list) {
      const c = [x, y, z].map((v, a) => Math.min(Math.floor(v / 512), w.chunks[a] - 1)), name = c.join(' '), far = Math.abs(c[0] - at[0]) + Math.abs(c[1] - at[1]) + Math.abs(c[2] - at[2]);
      if (name !== chunk) { order.push(far); chunk = name; }
    }
    assert.ok(list.length > 500, `${list.length} panes in view`);
    // Corners on a border belong to two chunks, so a single step may look one too large. Never more.
    let best = Infinity;
    for (const far of order) { assert.ok(far <= best + 3, `a chunk ${far} steps away comes after one ${best} steps away`); best = Math.min(best, far); }
    const depth = root.children.filter(m => m.visible).map(m => m.boundingSphere.center.clone().divideScalar(16).sub(camera.position).dot(camera.getWorldDirection(new THREE.Vector3())));
    for (let i = 1; i < depth.length; i++) assert.ok(depth[i] <= depth[i - 1] + 1e-6, 'groups stand behind one another in their own order');
    assert.ok(root.children.length <= 10, 'few calls');
  }
  const other = cameraAt([64, 30, -60], [64, 30, 64], 100);
  renderer.info.render.frame++;
  assert.ok(drawn(root, other).length > 500, 'a camera that was never announced sees them too');
});

test('light of a box does not depend on what was asked before', () => {
  const r = rng(3), w = world(), sky = new SkyMap(w);
  for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) for (let y = 0; y < 12; y++) w.set(x, y, z, STONE);
  for (let i = 0; i < 4000; i++) w.set(r.int(0, 63), r.int(12, 50), r.int(0, 63), r.int(0, 40) ? STONE : NEON);
  for (let i = 0; i < w.count; i++) sky.chunk(...w.chunkCoords(i));
  const ask = i => { const [x, y, z] = w.chunkCoords(i).map(v => v * 32); return lightBox(w, sky, new Map(), x, y, z, x + 32, y + 32, z + 32); }, first = Array.from({ length: 8 }, (_, i) => ask(i));
  for (const i of [7, 0, 3, 3, 5, 1, 6, 2, 4]) assert.deepEqual(ask(i), first[i], `chunk ${i}`);
});

test('the height of the sky stays right while chunks arrive in any order and change', () => {
  const r = rng(8), w = world([2, 3, 2]), full = world([2, 3, 2]), sky = new SkyMap(w), order = Array.from({ length: 12 }, (_, i) => i).sort(() => r.range(-1, 1));
  for (let i = 0; i < 700; i++) full.set(r.int(0, 63), r.int(0, 95), r.int(0, 63), r.pick([STONE, GLASS, makeCell(STONE, SHAPE.SLAB)]));
  const check = () => { for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) { let y = 95; while (y >= 0 && !w.opaque(x, y, z)) y--; assert.equal(sky.top[x + z * 64], y + 1, `column ${x} ${z}`); } };
  for (const i of order) { const c = full.chunkCoords(i); w.setChunk(...c, full.data[i]?.slice() ?? null); sky.chunk(...c); check(); }
  for (const i of [5, 9, 2]) { const c = w.chunkCoords(i); w.setChunk(...c, null); sky.chunk(...c); check(); }
  for (let i = 0; i < 300; i++) { const p = [r.int(0, 63), r.int(0, 95), r.int(0, 63)]; w.set(...p, r.int(0, 1) ? STONE : 0); sky.cell(...p); }
  check();
});

test('a chunk from the line is the same as one that was unpacked first', () => {
  const r = rng(5), a = world(), b = world(), cells = new Uint16Array(32768);
  for (let i = 0; i < 9000; i++) cells[r.int(0, 32767)] = r.int(0, 65535);
  cells.fill(STONE, 100, 9000);
  a.setChunk(1, 0, 1, cells.slice(), 7);
  assert.equal(b.setRuns(1, 0, 1, rleEncode(cells), 7), true);
  const i = a.chunkIndex(1, 0, 1);
  assert.deepEqual(b.data[i], a.data[i]);
  assert.deepEqual([b.filled[i], b.versions[i]], [a.filled[i], a.versions[i]]);
  b.setRuns(1, 0, 1, rleEncode(new Uint16Array(32768)));
  assert.equal(b.getChunk(1, 0, 1), null);
  assert.throws(() => b.setRuns(0, 0, 0, [1, 5]), /32768/);
  assert.throws(() => b.setRuns(0, 0, 0, [1, 60000]), /32768/);
  assert.equal(b.setRuns(9, 0, 0, [0, 32768]), false);
});

test('Overglass: few calls, a block at once, and everything back after the graphics context was lost', { timeout: 420000 }, async t => {          // most of it may be waiting for a free browser
  await play({ only: ['core', 'terrain'], world: 'overglass', hud: false, tolerate: /CONTEXT_LOST/ }, async ({ app, wait, page }) => {
    const began = performance.now(), spawn = await app(a => a.store.get('world').spawn), [x, y, z, yaw] = spawn;
    await wait(a => a.voxels._stats().waiting === 0, 30000);
    await app(setView, viewsAround(spawn)[0]);
    await wait(500);
    const n = await app(countBlocks);
    assert.ok(n.calls > 0 && n.calls < 100, `${n.calls} draw calls for blocks`);

    const at = [Math.floor(x - Math.sin(yaw) * 6), Math.floor(y + 3), Math.floor(z - Math.cos(yaw) * 6)], c = at.map(v => v + 0.5);
    await app(setView, { eye: [c[0] + Math.sin(yaw) * 5 + 0.4, c[1] + 1.2, c[2] + Math.cos(yaw) * 5 + 0.3], look: c });
    await wait(500);
    const seen = await app(placeToSeen, { at, times: 6 });
    assert.ok(seen.every(ms => ms > 0), `every block was seen: ${seen}`);

    await app(setView, viewsAround(spawn)[1]);
    await wait(700);
    // Compared in 40 x 25 fields, so that a window that flickers does not count.
    const fields = async () => { const png = (await page.screenshot()).toString('base64'); return page.evaluate(async data => {
      const image = await createImageBitmap(new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))])), canvas = new OffscreenCanvas(40, 25), ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0, 40, 25);
      return [...ctx.getImageData(0, 0, 40, 25).data];
    }, png); };
    const before = await fields();
    await app(async a => {
      const lose = a.engine.renderer.getContext().getExtension('WEBGL_lose_context'), nap = ms => new Promise(go => setTimeout(go, ms));
      lose.loseContext(); await nap(300); lose.restoreContext(); await nap(2500);
    });
    const after = await fields();
    const off = before.filter((v, i) => Math.abs(v - after[i]) > 40).length;
    assert.ok(before.some(v => v > 60 && v < 255) && off < before.length * 0.01, `${off} of ${before.length} values differ after the loss`);
    t.diagnostic(`${((performance.now() - began) / 1000).toFixed(1)} s in the browser, ${n.calls} calls, blocks seen after ${seen.map(Math.round)} ms`);
  });
});
