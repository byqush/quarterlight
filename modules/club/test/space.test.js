// Sound tells the room: what the ear works out about the place (in Node), and what then really comes out of the mixer (rendered offline in a browser).
import test from 'node:test';
import assert from 'node:assert/strict';
import blocks from '../../../shared/blocks.js';
import { Registries } from '../../../shared/registry.js';
import { VoxelWorld, buildBlockInfo } from '../../../shared/voxel.js';
import { createSpace, dulled, through } from '../../../client/kernel/audio-space.js';
import { play } from '../../../tools/play.mjs';

const reg = new Registries();
blocks(reg);
const info = buildBlockInfo(reg), num = id => reg.blocks.get(`core:${id}`).num;
const TILE = num('stone'), GRASS = num('grass'), GLASS = num('glass'), LEAVES = num('leaves'), WATER = num('water');

/** A world of 96 m with grass up to y = 8, and what `build` puts there. box: a wall one cell thick around the inside given. */
function world(build = () => {}) {
  const w = new VoxelWorld([3, 3, 3], info);
  const fill = (x0, y0, z0, x1, y1, z1, c) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) w.set(x, y, z, c); };
  fill(0, 0, 0, 95, 7, 95, GRASS);
  build({ w, fill, box(x0, y0, z0, x1, y1, z1, c) { fill(x0 - 1, y0 - 1, z0 - 1, x1 + 1, y1 + 1, z1 + 1, c); fill(x0, y0, z0, x1, y1, z1, 0); } });
  return w;
}
const PLACES = {
  room: b => b.box(46, 8, 46, 49, 10, 49, TILE),
  hall: b => b.box(30, 8, 26, 64, 21, 68, TILE),
  street: b => { b.fill(0, 7, 0, 95, 7, 95, TILE); b.fill(30, 8, 0, 41, 30, 95, TILE); b.fill(54, 8, 0, 65, 30, 95, TILE); },
  field: () => {},
};
const EAR = [48, 9.6, 48];
function listen(w, [x, y, z] = EAR, looks = 12) {
  const space = createSpace({ voxels: { world: w }, engine: {} });
  space.probe(x, y, z, 14 * looks);
  return space;
}

test('a small tiled room, a hall, a street and a field are told apart', () => {
  const heard = Object.fromEntries(Object.entries(PLACES).map(([name, build]) => [name, listen(world(build)).room]));
  const { room, hall, street, field } = heard;
  assert.equal(room.open, 0); assert.equal(hall.open, 0);
  assert.ok(room.seconds > 0.35 && room.seconds < 1.1, `the small room rings ${room.seconds.toFixed(2)} s`);
  assert.ok(hall.seconds > 2, `the hall rings ${hall.seconds.toFixed(2)} s`);
  assert.ok(room.wet > 0.25 && hall.wet > 0.25, 'both can be heard');
  assert.ok(field.wet < 0.01, `the field is dry (${field.wet.toFixed(3)})`);
  assert.ok(street.wet < room.wet * 0.45, `the street is much drier than a room (${street.wet.toFixed(2)})`);
  assert.ok(hall.size > room.size * 4);
});

test('soft walls swallow the room', () => {
  const soft = listen(world(b => b.box(46, 8, 46, 49, 10, 49, num('hay')))).room, hard = listen(world(PLACES.room)).room;
  assert.ok(soft.seconds < hard.seconds * 0.75 && soft.wet < hard.wet * 0.7);
});

test('what stands in the way: nothing, glass, leaves, one wall, two, a corner', () => {
  const wall = (c, thick) => createSpace({ voxels: { world: world(b => b.fill(20, 8, 50, 76, 20, 49 + thick, c)) }, engine: {} });
  const across = s => { s.tick(); return s.shade(48, 9.6, 45, 48, 9.6, 58); };
  assert.equal(across(createSpace({ voxels: { world: world() }, engine: {} })), 0);
  const one = across(wall(TILE, 1)), two = across(wall(TILE, 2)), glass = across(wall(GLASS, 1)), leaves = across(wall(LEAVES, 1));
  assert.ok(Math.abs(one - 1) < 0.01 && Math.abs(two - 2) < 0.01, `${one} ${two}`);
  assert.ok(leaves > 0 && leaves < glass && glass < one * 0.6);
  assert.ok(through(two) < through(one) && dulled(18000, two) < 2000 && dulled(18000, 0) === 18000);
  // A wall that ends: the nearer one comes to its edge, the more gets round it.
  const corner = createSpace({ voxels: { world: world(b => b.fill(20, 8, 50, 48, 20, 51, TILE)) }, engine: {} });
  const steps = [46.5, 48.6, 49.5].map(x => { corner.tick(); return corner.shade(x, 9.6, 45, x, 9.6, 58); });
  assert.ok(steps[0] > steps[1] && steps[1] > steps[2] && steps[2] === 0, steps.join(' '));
});

test('the cells of the ear and of the source do not count, and nothing strange breaks it', () => {
  const s = createSpace({ voxels: { world: world(b => { b.fill(48, 9, 45, 48, 9, 45, TILE); b.fill(48, 9, 55, 48, 9, 55, TILE); }) }, engine: {} });
  s.tick();
  assert.equal(s.shade(48.5, 9.5, 45.5, 48.5, 9.5, 55.5), 0, 'a source inside its own block, an ear inside another');
  assert.equal(s.shade(48, 9, 48, 48, 9, 48), 0); assert.equal(s.shade(NaN, 9, 48, 40, 9, 48), 0);
  assert.ok(Number.isFinite(s.shade(-500, 900, 48, 48, 9, 48)), 'from far outside');
  const buried = listen(world(), [48, 4.5, 48]).room;
  assert.ok(Number.isFinite(buried.seconds) && buried.wet < 0.3, 'inside the ground nothing rings');
  const nowhere = createSpace({ voxels: { world: null }, engine: {} });
  nowhere.probe(1, 2, 3, 30); nowhere.tick();
  assert.equal(nowhere.room.wet, 0); assert.equal(nowhere.shade(0, 0, 0, 9, 9, 9), 0);
});

test('under water, and out of it, and into another world', () => {
  const voxels = { world: world(b => b.box(40, 5, 40, 56, 14, 56, TILE)) }, space = createSpace({ voxels, engine: {} });
  for (let x = 40; x <= 56; x++) for (let y = 5; y <= 8; y++) for (let z = 40; z <= 56; z++) voxels.world.set(x, y, z, WATER);
  space.probe(48, 7, 48); assert.equal(space.room.under, true);
  space.probe(48, 10, 48, 40); assert.equal(space.room.under, false);
  assert.ok(space.room.wet > 0.2);
  space.forget(); assert.equal(space.room.wet, 0);
  voxels.world = null; space.probe(48, 7, 48); assert.equal(space.room.under, false);
});

test('at most 8 rays for walls in one frame, and all of it far below 0.15 ms', () => {
  let reads = 0;
  const w = world(PLACES.hall), get = w.get.bind(w), space = createSpace({ voxels: { world: w }, engine: {} });
  for (let y = 8; y < 20; y++) for (let x = 31; x < 64; x++) w.set(x, y, 55, TILE);
  w.get = (x, y, z) => { reads++; return get(x, y, z); };
  space.tick();
  const cost = [];
  for (let i = 0; i < 20; i++) { reads = 0; space.shade(48, 9.6, 48, 48, 9.6, 60); cost.push(reads > 0); }
  assert.ok(cost.filter(Boolean).length <= 8 && !cost.at(-1), 'after the budget is spent nobody looks any more');
  w.get = get;
  const times = [];
  for (let i = 0; i < 3000; i++) { const t = performance.now(); space.tick(); space.probe(48, 9.6, 48); for (let k = 0; k < 8; k++) space.shade(48, 9.6, 30, 48, 9.6, 66); times.push(performance.now() - t); }
  times.sort((a, b) => a - b);
  assert.ok(times[1500] < 0.15, `${times[1500].toFixed(4)} ms in the middle`);
});

/** Runs in the page: real mixer, real voices, real reverb, on an offline context. */
async function render(app, { places, tile, grass }) {
  const [{ createMixer }, { createSpace }, { createVoices }, { bake }, { VoxelWorld }] = await Promise.all(['client/kernel/audio.js', 'client/kernel/audio-space.js', 'client/kernel/audio-voices.js', 'client/kernel/audio-bake.js', 'shared/voxel.js'].map(f => import(`/${f}`)));
  const RATE = 48000, info = app.voxels.info ?? app.blockInfo;
  const make = build => {
    const w = new VoxelWorld([3, 3, 3], info);
    const fill = (x0, y0, z0, x1, y1, z1, c) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) w.set(x, y, z, c); };
    fill(0, 0, 0, 95, 7, 95, grass);
    for (const [kind, ...n] of build) if (kind === 'fill') fill(...n, tile); else { const [x0, y0, z0, x1, y1, z1] = n; fill(x0 - 1, y0 - 1, z0 - 1, x1 + 1, y1 + 1, z1 + 1, tile); fill(...n, 0); }
    return w;
  };
  const elements = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 48, 9.6, 48, 1];
  const fake = w => ({ engine: { camera: { matrixWorld: { elements } }, onUpdate: () => () => {} }, voxels: { world: w }, log: console });
  const db = v => 10 * Math.log10(v + 1e-14), out = { tails: {} };

  // One and the same step in every place. Tail: from the step until 99.9 % of what one hears has arrived.
  const step = (await bake(new OfflineAudioContext(1, 1, RATE), app.reg.sounds.get('step:stone')))[0];
  for (const [name, build] of Object.entries(places)) {
    const ctx = new OfflineAudioContext(2, RATE * 5, RATE), mixer = createMixer(ctx), space = createSpace(fake(make(build)));
    space.probe(48, 9.6, 48, 14 * 12);
    await space.open(ctx, mixer.lanes.sfx, mixer.deep, mixer.deep);
    const src = ctx.createBufferSource();
    src.buffer = step; src.connect(mixer.lanes.sfx); src.start(0.1);
    const d = (await ctx.startRendering()).getChannelData(0);
    let sum = 0, first = 0, run = 0, end = 0;
    for (const v of d) sum += v * v;
    for (let i = 0; i < d.length; i++) { run += d[i] * d[i]; if (!first && run > sum * 0.001) first = i; if (run > sum * 0.999) { end = i; break; } }
    let dry = 0, late = 0;
    for (let i = 0; i < d.length; i++) if (i < RATE * 0.35) dry += d[i] * d[i]; else late += d[i] * d[i];
    out.tails[name] = { ms: Math.round((end - first) / RATE * 1000), late: Math.round(db(late / dry) * 10) / 10 };
  }

  // A hissing loop, the ear behind two cells of stone; after a second it walks round the corner, two metres in 0.7 s.
  const hiss = { id: 'test:hiss', module: 'test', bus: 'sfx', seconds: 2, loop: true, near: 3, far: 60, make(c, to, at) { const b = c.createBuffer(1, RATE, RATE), d = b.getChannelData(0); for (let i = 0; i < RATE; i++) d[i] = Math.random() - 0.5; const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(to); s.start(at); } };
  const sounds = { get: () => hiss, all: () => [] };
  const real = performance.now.bind(performance), begin = real();
  async function walk(xAt, seconds) {
    const ctx = new OfflineAudioContext(1, RATE * seconds, RATE), mixer = createMixer(ctx), space = createSpace(fake(make([['fill', 20, 8, 50, 48, 20, 51]])));
    await space.open(ctx, ctx.createGain(), mixer.deep, mixer.deep);
    const voices = createVoices(fake(null), sounds, () => {}, space);
    await voices.open(ctx, mixer.lanes);
    await voices.prepare(hiss);
    elements[12] = xAt(0); elements[14] = 47;
    voices.loop('test:hiss', { at: [48, 9.6, 56] });
    let time = 0;
    performance.now = () => begin + time * 1000;          // the walls are looked at again by the clock on the wall
    const frame = () => { elements[12] = xAt(time); for (let i = 0; i < 4; i++) { space.tick(0.016); voices.update(); } };
    frame();
    for (let t = 0.064; t < seconds; t += 0.064) { const at = Math.round(t * RATE / 128) * 128 / RATE; ctx.suspend(at).then(() => { time = at; frame(); ctx.resume(); }); }
    try { return await ctx.startRendering(); } finally { performance.now = real; }
  }
  async function above2k(buffer) {
    const c = new OfflineAudioContext(1, buffer.length, RATE), s = c.createBufferSource(); let n = s;
    s.buffer = buffer;
    for (const Q of [0.54, 1.31]) { const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2000; f.Q.value = 20 * Math.log10(Q); n = n.connect(f); }
    n.connect(c.destination); s.start();
    const d = (await c.startRendering()).getChannelData(0), size = RATE / 20, list = [];
    for (let i = 0; i + size <= d.length; i += size) { let e = 0; for (let k = i; k < i + size; k++) e += d[k] * d[k]; list.push(db(e / size)); }
    return list;
  }
  const mean = (a, i, j) => a.slice(i, j).reduce((x, y) => x + y, 0) / (j - i);
  const wall = await above2k(await walk(() => 46, 1.5)), free = await above2k(await walk(() => 51, 1.5));
  out.behind = mean(wall, 12, 28); out.free = mean(free, 12, 28);
  const round = await above2k(await walk(t => 46 + 5 * Math.min(1, Math.max(0, (t - 1) / 1.4)), 3.6));
  out.round = round.map(v => Math.round(v * 10) / 10);
  return out;
}

test('rendered: the tail follows the room, a wall takes the highs, a corner glides', async () => {
  const places = { room: [['box', 46, 8, 46, 49, 10, 49]], hall: [['box', 30, 8, 26, 64, 21, 68]], field: [] };
  const got = await play({ only: ['core', 'club'], world: 'overglass', size: [640, 400], quality: 0, still: true, mute: true }, h => h.app(render, { places, tile: TILE, grass: GRASS }));
  const { room, hall, field } = got.tails;
  console.log('tail in ms and energy after 0.25 s in dB:', JSON.stringify(got.tails), ` above 2 kHz: free ${got.free.toFixed(1)} dB, behind two cells ${got.behind.toFixed(1)} dB`);
  assert.ok(field.ms < 250, `field ${field.ms} ms`);
  assert.ok(room.ms > field.ms * 1.3 && room.ms < 700, `room ${room.ms} ms, field ${field.ms} ms`);
  assert.ok(hall.ms > room.ms * 2 && hall.ms > 700, `hall ${hall.ms} ms`);
  assert.ok(hall.late > room.late + 10 && room.late > field.late, 'what is left after a quarter of a second');
  assert.ok(got.free - got.behind >= 6, `behind two cells it is ${(got.free - got.behind).toFixed(1)} dB quieter above 2 kHz`);
  const rise = got.round.slice(1).map((v, i) => v - got.round[i]).slice(14), last = got.round.slice(-8);
  assert.ok(Math.max(...rise) < 8, `no jump round the corner, where at once it would be ${(got.free - got.behind).toFixed(0)}: at most ${Math.max(...rise).toFixed(1)} dB in 50 ms`);
  assert.ok(Math.min(...last) > got.behind + 6, 'and at its end the sound is free');
});
