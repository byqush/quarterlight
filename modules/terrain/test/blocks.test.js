// The blocks a builder missed: numbers for ever, honest plants, patterns that join at their edges.
import test from 'node:test';
import assert from 'node:assert/strict';
import registerBlocks, { PATTERNS } from '../../../shared/blocks.js';
import { Registries } from '../../../shared/registry.js';
import { SOUNDS, VoxelWorld, buildBlockInfo } from '../../../shared/voxel.js';
import { PADDED, meshChunk, meshTable, padChunk } from '../../../client/kernel/voxels-mesh.js';
import { isRoom } from '../../../client/kernel/voxels-glsl.js';
import { LAYERS, PLANTS, PLANT_SHEETS, SIZE, SPAN, layersOf, paintLayer } from '../../../client/kernel/voxels-patterns.js';
import { VARY, varyOf } from '../../../client/kernel/voxels-vary.js';

// Worlds are saved as numbers. This is every number that was in use before, written down once and never to be edited.
const BEFORE = `
1 stone, 2 dirt, 3 grass, 4 grass-dry, 5 grass-autumn, 6 grass-frost, 7 grass-dusk, 8 moss, 9 mud, 10 clay, 11 gravel, 12 sand, 13 sand-red,
14 sand-black, 15 snow, 16 snow-old, 17 ice, 18 ice-blue, 19 bedrock, 20 basalt, 21 limestone, 22 sandstone, 23 redrock, 24 slate, 25 granite,
26 chalk, 27 ember-rock, 28 coral, 29 coral-blue, 30 leaves, 31 leaves-spring, 32 leaves-blossom, 33 leaves-white, 34 leaves-gold, 35 leaves-red,
36 leaves-pine, 37 leaves-frost, 38 leaves-night, 39 hedge, 40 hay, 41 thatch, 42 mushroom, 43 mushroom-glow, 44 cactus, 50 ore-coal, 51 ore-copper,
52 ore-iron, 53 ore-silver, 54 ore-gold, 55 ore-ruby, 56 ore-emerald, 57 ore-sapphire, 58 ore-star, 60 crystal-rose, 61 crystal-amber,
62 crystal-teal, 63 crystal-violet, 64 crystal-clear, 100 cobble, 101 cobble-moss, 102 cobble-dark, 103 stone-brick, 104 stone-brick-dark,
105 stone-smooth, 106 brick-red, 107 brick-brown, 108 brick-cream, 109 brick-soot, 110 brick-white, 111 brick-teal, 112 brick-ink, 113 brick-rose,
114 brick-ochre, 115 marble-white, 116 marble-black, 117 marble-rose, 118 marble-green, 119 marble-floor, 120 flagstone, 121 concrete,
122 concrete-dark, 123 concrete-warm, 124 sandstone-brick, 125 roof-clay, 126 roof-slate, 127 roof-teal, 128 roof-plum, 150 plank-oak,
151 plank-birch, 152 plank-pine, 153 plank-walnut, 154 plank-cherry, 155 plank-ebony, 156 log-oak, 157 log-birch, 158 log-pine, 159 log-walnut,
160 log-cherry, 161 log-ebony, 162 plywood, 163 parquet, 164 crate, 165 shingle, 166 driftwood, 167 deck, 168 plank-white, 169 plank-teal,
170 plank-red, 180 steel, 181 steel-dark, 182 steel-brushed, 183 iron, 184 copper, 185 copper-old, 186 brass, 187 bronze, 188 gold, 189 chrome,
190 rust, 191 tread, 192 tread-brass, 193 plate-red, 194 plate-teal, 195 plate-cream, 196 plate-ash, 210 asphalt, 211 asphalt-old, 212 road-white,
213 road-yellow, 214 paving, 215 paving-dark, 216 kerb, 217 terrazzo, 218 terrazzo-rose, 219 terrazzo-teal, 220 terrazzo-night, 221 tile-white,
222 tile-teal, 223 tile-ink, 224 tile-rose, 225 tile-mustard, 226 tile-moss, 227 floor-diner, 228 floor-arcade, 229 plaster-cream,
230 plaster-ochre, 231 plaster-rose, 232 plaster-teal, 233 plaster-grey, 234 plaster-dusk, 235 corrugated, 236 corrugated-rust, 237 corrugated-teal,
238 corrugated-red, 239 shutter, 240 vent, 241 grate, 242 grate-brass, 243 hazard, 244 barrier, 245 window-warm, 246 window-rose, 247 window-cool,
248 window-dark, 270 glass, 271 glass-smoke, 272 glass-rose, 273 glass-ember, 274 glass-amber, 275 glass-green, 276 glass-teal, 277 glass-sky,
278 glass-violet, 279 glass-frost, 280 glass-ribbed, 300 paint-paper, 301 paint-bone, 302 paint-fog, 303 paint-ash, 304 paint-slate, 305 paint-soot,
306 paint-ink, 307 paint-dusk, 308 paint-plum, 309 paint-mauve, 310 paint-rose, 311 paint-blush, 312 paint-brick, 313 paint-rust, 314 paint-ember,
315 paint-apricot, 316 paint-mustard, 317 paint-bulb, 318 paint-olive, 319 paint-fern, 320 paint-pine, 321 paint-teal, 322 paint-harbour,
323 paint-sky, 324 enamel-paper, 325 enamel-bone, 326 enamel-fog, 327 enamel-ash, 328 enamel-slate, 329 enamel-soot, 330 enamel-ink,
331 enamel-dusk, 332 enamel-plum, 333 enamel-mauve, 334 enamel-rose, 335 enamel-blush, 336 enamel-brick, 337 enamel-rust, 338 enamel-ember,
339 enamel-apricot, 340 enamel-mustard, 341 enamel-bulb, 342 enamel-olive, 343 enamel-fern, 344 enamel-pine, 345 enamel-teal, 346 enamel-harbour,
347 enamel-sky, 360 neon-rose, 361 neon-red, 362 neon-ember, 363 neon-amber, 364 neon-bulb, 365 neon-lemon, 366 neon-lime, 367 neon-green,
368 neon-mint, 369 neon-teal, 370 neon-cyan, 371 neon-sky, 372 neon-blue, 373 neon-violet, 374 neon-magenta, 375 neon-white, 380 lamp-sodium,
381 lamp-warm, 382 lamp-cool, 383 lamp-paper, 384 lamp-rose, 385 bulbs, 386 bulbs-chase, 387 bulbs-rose, 388 bulbs-teal, 389 lamp-candle,
390 lamp-old, 400 screen-off, 401 screen-amber, 402 screen-green, 403 screen-sky, 404 screen-rose, 405 screen-static, 406 circuit-green,
407 circuit-ink, 408 circuit-ember, 409 circuit-gold, 410 machine-panel, 411 machine-vent, 412 machine-coil, 413 machine-core, 430 velvet-red,
431 velvet-teal, 432 velvet-plum, 433 velvet-ink, 434 velvet-gold, 435 cloth-paper, 436 cloth-rose, 437 cloth-ember, 438 cloth-moss, 439 cloth-teal,
440 cloth-navy, 441 cloth-soot, 442 awning-red, 443 awning-teal, 444 awning-ink, 445 carpet-arcade, 446 carpet-night, 447 carpet-theatre,
448 leather-brown, 449 leather-red, 460 water, 461 lava, 462 ink, 463 tonic, 470 bouncy, 471 slick, 472 net, 473 rungs, 474 ivy, 475 conveyor,
476 conveyor-fast, 477 cloud, 478 cloud-dusk, 479 hot-plate`;

const reg = new Registries();
registerBlocks(reg);
const all = reg.blocks.all(), old = new Map(BEFORE.trim().split(/,\s*/).map(e => { const [num, name] = e.split(' '); return [Number(num), `core:${name}`]; }));
const fresh = all.filter(b => b.id.startsWith('core:') && !old.has(b.num)), plants = all.filter(b => b.form === 'plant');

test('every number that was in use still means the same block', () => {
  assert.equal(old.size, 298);
  for (const [num, id] of old) assert.equal(reg.blocks.get(id)?.num, num, `${id} was number ${num}`);
});

test('there are at least forty new blocks, each with a free number, a title, words to find it by and a sound', () => {
  assert.ok(fresh.length >= 40, `${fresh.length} new blocks`);
  assert.equal(new Set(all.map(b => b.num)).size, all.length);
  assert.equal(new Set(all.map(b => b.title.toLowerCase())).size, all.length);
  for (const b of fresh) {
    assert.ok(b.num >= 500 && b.num <= 599, `${b.id} has the number ${b.num}, 600 and up belong to somebody else`);
    assert.ok(b.title && b.category && b.tags?.length >= 3, `${b.id} is hard to find on the shelf`);
    assert.ok(SOUNDS.includes(b.sound), `${b.id} sounds like ${b.sound}`);
    assert.ok(PATTERNS.includes(b.pattern), `${b.id} has the unknown pattern ${b.pattern}`);
  }
  const looks = fresh.map(b => `${b.pattern} ${b.color} ${b.color2}`);
  assert.equal(new Set(looks).size, looks.length, 'two new blocks look the same');
});

test('only what stands for a room behind glass follows the hour: no lamp, no neon, no screen, no paper wall', () => {
  assert.deepEqual(all.filter(isRoom).map(b => b.id).sort(), ['core:leaded-lit', 'core:window-cool', 'core:window-dark', 'core:window-rose', 'core:window-warm']);
  assert.equal(isRoom({ pattern: 'window', sound: 'glass', room: false }), false, 'a definition has the last word');
  assert.equal(isRoom({ pattern: 'lamp', sound: 'glass', room: true }), true);
});

test('plants stand in their cell, stop nobody and use one of the plant pictures', () => {
  assert.ok(plants.length >= 10);
  const info = buildBlockInfo(reg);
  for (const b of plants) {
    assert.equal(info.solid[b.num], 0, `${b.id} stops people`);
    assert.ok(PLANTS[b.pattern], `${b.id} has no plant picture`);
    assert.equal(layersOf(b.pattern)[0], LAYERS.indexOf(PLANTS[b.pattern].sheet));
  }
  for (const b of all) if (b.form !== 'plant') assert.ok(!PLANTS[b.pattern], `${b.id} is a cube with the picture of a plant`);
  assert.deepEqual(Object.keys(PLANTS).filter(p => !plants.some(b => b.pattern === p)), [], 'a picture nobody uses');
});

test('a plant is two crossed pictures and leaves the ground below it whole', () => {
  const info = buildBlockInfo(reg), table = meshTable(info), ground = reg.blocks.get('core:grass').num;
  const quads = plant => {
    const w = new VoxelWorld([1, 1, 1], info), padded = new Uint16Array(PADDED);
    w.set(5, 5, 5, ground);
    if (plant) w.set(5, 6, 5, plant.num);
    padChunk(w, 0, 0, 0, padded);
    const { solid } = meshChunk(padded, table);
    let marked = 0;
    for (let v = 0; v < solid.quads * 4; v++) if (solid.dat[v * 4 + 1] & 64) marked++;
    return { all: solid.quads, plant: marked / 4 };
  };
  const bare = quads(null);
  assert.equal(bare.plant, 0);
  for (const b of plants) {
    const q = quads(b);
    assert.equal(q.all - q.plant, bare.all, `${b.id} changes the faces of its ground`);
    assert.equal(q.plant, 4, `${b.id} has ${q.plant} quads, two pictures seen from both sides are four`);
  }
});

test('at most thirteen layers were added, and every pattern has one', () => {
  assert.ok(LAYERS.length <= 53 + 13, `${LAYERS.length} layers`);
  for (const p of PATTERNS) for (const layer of layersOf(p)) assert.ok(layer >= 0 && layer < LAYERS.length, `${p} has no layer`);
});

test('pictures of plants have clean margins and enough to see', () => {
  const half = SIZE / 2;
  for (const sheet of PLANT_SHEETS) {
    const px = paintLayer(LAYERS.indexOf(sheet));
    for (let tile = 0; tile < 4; tile++) {
      const at = (x, y) => px[((y + (tile >> 1) * half) * SIZE + x + (tile & 1) * half) * 4 + 3];
      let seen = 0, rim = 0;
      for (let y = 0; y < half; y++) for (let x = 0; x < half; x++) { const a = at(x, y); if (a > 127) seen++; if (a && (x < 6 || x >= half - 6 || y >= half - 6)) rim++; }
      assert.equal(rim, 0, `${sheet} ${tile} touches the picture next to it`);
      assert.ok(seen > half * half * 0.05 && seen < half * half * 0.7, `${sheet} ${tile} covers ${(seen / half / half).toFixed(2)}`);
    }
  }
});

test('the new and the reworked surfaces join at their edges and keep their average', () => {
  for (const name of ['snow', 'sand', 'plaster', 'panel', 'bands', 'books', 'timber', 'herringbone', 'wallpaper', 'leaded', 'mosaic', 'rubble', 'fans', 'star-board']) {
    const px = paintLayer(LAYERS.indexOf(name)), at = (x, y) => px[(y * SIZE + x) * 4 + 1];
    const step = (get, i) => { let sum = 0; for (let k = 0; k < SIZE; k++) sum += Math.abs(get(i, k) - get((i + 1) % SIZE, k)); return sum / SIZE; };
    for (const get of [(i, k) => at(i, k), (i, k) => at(k, i)]) {
      let worst = 0;
      for (let i = 0; i < SIZE - 1; i++) worst = Math.max(worst, step(get, i));
      assert.ok(step(get, SIZE - 1) <= worst + 1, `${name} has a seam: ${step(get, SIZE - 1).toFixed(1)} against ${worst.toFixed(1)}`);
    }
    let light = 0;
    for (let i = 1; i < px.length; i += 4) light += px[i] / 128;
    light /= SIZE * SIZE;
    if (['snow', 'sand', 'plaster', 'panel'].includes(name)) assert.ok(Math.abs(light - 1) < 0.06, `${name} is ${light.toFixed(3)} times as bright as its colour`);
  }
});

test('grass hangs over more than half of a step, so a hill is green and not striped with soil', () => {
  const px = paintLayer(LAYERS.indexOf('grass-side')), half = SIZE / 2;
  const green = (from, to) => { let n = 0, all = 0; for (let y = 0; y < SIZE; y++) { const deep = 1 - (y % half + 0.5) / half; if (deep < from || deep >= to) continue; for (let x = 0; x < SIZE; x++) { all++; if (px[(y * SIZE + x) * 4] < 64) n++; } } return n / all; };
  assert.ok(green(0, 1) > 0.5 && green(0, 1) < 0.8, `${green(0, 1).toFixed(2)} of the side is grass`);
  assert.ok(green(0, 0.5) > 0.85, 'half steps, which show the upper half, are not nearly all green');
  assert.ok(green(0.92, 1) < 0.05, 'no soil is left at the foot');
  assert.equal(varyOf(LAYERS.indexOf('grass-side'))[2], VARY.HANGS, 'the grass of a slab no longer starts at its top');
});

test('a picture moved to another place fits on itself: joints of bricks, tiles and slabs stay where they are', () => {
  for (const [name, m] of [['brick', 200], ['tile', 200], ['slab', 200], ['roof', 128], ['checker', 128], ['plate', 200], ['plank', 200]]) {
    const layer = LAYERS.indexOf(name), px = paintLayer(layer), [du, dv] = varyOf(layer), sx = Math.round(du / SPAN * SIZE), sy = Math.round(dv / SPAN * SIZE);
    // Joints are where the second colour is strong. Moved by one step they must fall on joints again.
    let joints = 0, kept = 0;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      if (px[(y * SIZE + x) * 4] < m) continue;
      joints++;
      if (px[((y + sy) % SIZE * SIZE + (x + sx) % SIZE) * 4] >= m * 0.6) kept++;
    }
    assert.ok(joints > 500, `${name} shows ${joints} texels of joint`);
    assert.ok(kept / joints > 0.9, `${name}: only ${(kept / joints).toFixed(2)} of the joints fit after a step`);
  }
  for (let i = 0; i < LAYERS.length; i++) { const [du, dv, kind] = varyOf(i); assert.ok(du > 0 && dv > 0 && Number.isInteger(kind), `${LAYERS[i]}: ${du} ${dv} ${kind}`); }
  for (const b of all.filter(b => ['redrock', 'sandstone', 'clay'].includes(b.id.slice(5)))) assert.equal(b.pattern, 'bands', `${b.id} looks like planks again`);
});
