// The wave of light: whatever happens while light spreads, it ends as if there were no waves. The rules of First Light are in the second half.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import registerBlocks from '../../../shared/blocks.js';
import { Registries } from '../../../shared/registry.js';
import { rng } from '../../../shared/rng.js';
import { VoxelWorld, buildBlockInfo } from '../../../shared/voxel.js';
import { SkyMap, lightBox } from '../../../client/kernel/voxels-light.js';
import { LightVolume } from '../../../client/kernel/voxels-volume.js';
import { WAVE } from '../../../client/kernel/voxels-wave.js';
import { server, sleep } from '../../../tools/testkit.mjs';
import { FIRST_LIGHT, MSG, STATE } from '../shared/ids.js';
import { CLOCK, HELD, LAMPS, NUM, STREETS } from '../shared/first-light.js';
import { TIMES, dayOf } from '../server/first-light.js';

const reg = new Registries();
registerBlocks(reg);
const info = buildBlockInfo(reg), num = id => reg.blocks.get(`core:${id}`).num;
const STONE = num('stone'), LAMP = num('lamp-sodium'), BLUE = num('neon-blue'), ROSE = num('neon-rose');

/** A graphics card that remembers what was sent to it, so that the picture can be compared with the arrays. */
function card() {
  const textures = new Map();
  let bound = null;
  const gl = {
    TEXTURE_3D: 1, RGB: 2, RG: 3, UNSIGNED_SHORT_5_6_5: 4, UNSIGNED_BYTE: 5,
    texSubImage3D(target, level, x, y, z, w, h, d, format, type, data) {
      if (type !== gl.UNSIGNED_SHORT_5_6_5) return;
      const t = textures.get(bound);
      for (let k = 0, o = 0; k < d; k++) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) t.data[x + i + (y + j) * t.w + (z + k) * t.w * t.h] = data[o++];
    },
  };
  return {
    getContext: () => gl, initTexture() {},
    properties: { get(texture) { if (!textures.has(texture)) { const { width: w, height: h, depth: d } = texture.image; textures.set(texture, { w, h, data: new Uint16Array(w * h * d) }); } return { __webglTexture: texture }; } },
    state: { bindTexture(_, handle) { bound = handle; }, pixelStorei() {} },
    seen: texture => textures.get(texture)?.data,
  };
}
const uniforms = () => ({ uVolRgb: { value: null }, uVolSd: { value: null }, uVolSize: { value: new THREE.Vector3() } });

/** A room of stone with some walls, and two volumes that are told the same: one with waves, one without. */
function stage(seed = 1) {
  const world = new VoxelWorld([2, 2, 2], info), sky = new SkyMap(world), random = rng(seed), lamps = new Map();
  for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) { world.set(x, 8, z, STONE); world.set(x, 40, z, STONE); }
  for (let n = 0; n < 60; n++) { const x = Math.floor(random() * 60), z = Math.floor(random() * 60), h = 2 + Math.floor(random() * 12); for (let y = 9; y < 9 + h; y++) for (let k = 0; k < 4; k++) world.set(x + (n & 1 ? k : 0), y, z + (n & 1 ? 0 : k), STONE); }
  for (let cy = 0; cy < 2; cy++) for (let cz = 0; cz < 2; cz++) for (let cx = 0; cx < 2; cx++) sky.chunk(cx, cy, cz);
  const gpu = card(), seen = new LightVolume(gpu, uniforms()), plain = new LightVolume(card(), uniforms());
  seen.enter(world); plain.enter(world);
  const both = (fn, light) => { fn(plain, light && { rgb: light.rgb.slice(), sd: light.sd.slice() }); fn(seen, light); };
  const chunk = i => { const [x, y, z] = world.chunkCoords(i).map(v => v * 32); both((v, l) => v.putChunk(i, l), lightBox(world, sky, lamps, x, y, z, x + 32, y + 32, z + 32)); };
  for (let i = 0; i < world.count; i++) chunk(i);
  /** Changes cells and lights them the way voxels-build.js does: one box around everything, cut to 32 cells. */
  function change(cells, wave) {
    const lo = [64, 64, 64], hi = [0, 0, 0], lit = [];
    for (const [x, y, z, cell] of cells) {
      world.set(x, y, z, cell);
      const low = sky.cell(x, y, z), n = (cell & 1023) * 3;
      if (info.light[n] || info.light[n + 1] || info.light[n + 2]) lit.push({ x, y, z, r: info.light[n], g: info.light[n + 1], b: info.light[n + 2] });
      [x, low, z].forEach((v, i) => { lo[i] = Math.min(lo[i], Math.max(0, v - 14)); });
      [x, y, z].forEach((v, i) => { hi[i] = Math.max(hi[i], Math.min(64, v + 15)); });
    }
    for (let y = lo[1]; y < hi[1]; y += 32) for (let z = lo[2]; z < hi[2]; z += 32) for (let x = lo[0]; x < hi[0]; x += 32) {
      const box = [x, y, z, Math.min(hi[0], x + 32), Math.min(hi[1], y + 32), Math.min(hi[2], z + 32)];
      both((v, l) => v.putBox(box, l, v === seen && wave && lit.length ? lit : null), lightBox(world, sky, lamps, ...box));
    }
  }
  /** Every cell, on the page and on the graphics card. */
  function equal(why) {
    for (let i = 0; i < world.count; i++) {
      const a = seen.rgb[i] ?? new Uint16Array(32768), b = plain.rgb[i] ?? new Uint16Array(32768), wrong = a.findIndex((v, k) => v !== b[k]);
      assert.equal(wrong, -1, `${why}: chunk ${i}, cell ${wrong} is ${a[wrong]} instead of ${b[wrong]}`);
      assert.deepEqual(Buffer.compare(Buffer.from((seen.sd[i] ?? new Uint8Array(65536)).buffer), Buffer.from((plain.sd[i] ?? new Uint8Array(65536)).buffer)), 0, `${why}: solid and sky`);
    }
    sameCard(why);
  }
  function sameCard(why) {
    const picture = gpu.seen(seen.texRgb);
    for (let y = 0; y < 64; y++) for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) {
      const a = seen.rgb[world.chunkIndex(x >> 5, y >> 5, z >> 5)], v = a ? a[(x & 31) | ((z & 31) << 5) | ((y & 31) << 10)] : 0;
      if (picture[x + z * 64 + y * 4096] !== v) assert.fail(`${why}: the picture at ${x} ${y} ${z} is not what the page knows`);
    }
  }
  return { world, seen, plain, change, chunk, equal, sameCard, random, lamps };
}
const light = (v, x, y, z) => v.sample(x + 0.5, y + 0.5, z + 0.5, [0, 0, 0, 0])[0];

describe('the wave of light', () => {
  test('light runs outwards with a crest and comes to rest within three quarters of a second', () => {
    const s = stage(), at = [30, 12, 30];
    for (let y = 9; y < 20; y++) for (let z = 16; z < 45; z++) for (let x = 16; x < 45; x++) s.world.set(x, y, z, 0);
    for (let i = 0; i < 8; i++) s.chunk(i);
    const before = light(s.seen, 30, 12, 38);
    s.change([[...at, LAMP]], true);
    s.seen.frame(1000);
    assert.equal(light(s.seen, 30, 12, 38), before, 'far away nothing has happened yet');
    s.seen.frame(1090);
    assert.ok(light(s.seen, 30, 12, 32) > light(s.plain, 30, 12, 32) * 0.99, 'near the lamp the light has arrived');
    assert.equal(light(s.seen, 30, 12, 41), before, 'and not farther away');
    let most = 0, t = 1090;
    for (; s.seen.waves.running && t < 3000; t += 16) { s.seen.frame(t); most = Math.max(most, light(s.seen, 30, 12, 38)); }
    assert.ok(most > light(s.plain, 30, 12, 38) * 1.25, 'the crest is clearly brighter than the light that stays');
    assert.ok(t - 1000 < 750, `it took ${t - 1000} ms`);
    s.equal('one lamp');
  });

  test('taken away, replaced and overlapping lamps leave no trace', () => {
    const s = stage(3);
    s.change([[30, 12, 30, LAMP]], true);
    s.seen.frame(0); s.seen.frame(150);
    s.change([[30, 12, 30, 0]], false);
    const dark = [];
    for (let x = 18; x < 44; x++) dark.push(light(s.seen, x, 12, 30) - light(s.plain, x, 12, 30));
    assert.ok(dark.every(v => v <= 1e-6), 'light that is taken away is gone at once');
    s.change([[30, 12, 30, BLUE]], true);
    s.seen.frame(200); s.seen.frame(260);
    s.change([[36, 12, 33, LAMP]], true);
    s.seen.frame(300);
    s.change([[30, 12, 30, ROSE], [36, 12, 33, 0]], true);
    s.change([[33, 12, 30, STONE], [33, 13, 30, STONE]], false);
    s.sameCard('in the middle of it');
    for (let t = 300; t < 1400; t += 17) s.seen.frame(t);
    assert.equal(s.seen.waves.running, 0);
    s.equal('after everything');
  });

  test('two hundred rounds of chance: the end is always the plain light', () => {
    for (const seed of [11, 12, 13, 14, 15]) {
      const s = stage(seed), r = n => Math.floor(s.random() * n), placed = [];
      let t = 0;
      for (let round = 0; round < 40; round++) {
        const cells = [];
        for (let n = 1 + r(3); n > 0; n--) {
          const old = placed.length && s.random() < 0.4 ? placed.splice(r(placed.length), 1)[0] : null;
          const at = old ?? [4 + r(56), 9 + r(20), 4 + r(56)], cell = old && s.random() < 0.6 ? 0 : [LAMP, BLUE, ROSE, STONE][r(4)];
          cells.push([...at, cell]);
          if (cell) placed.push(at);
        }
        s.change(cells, s.random() < 0.75);
        if (s.random() < 0.15) s.chunk(r(8));                 // a whole chunk is worked out anew in between
        for (let n = r(9); n > 0; n--) s.seen.frame(t += 5 + r(60));
        assert.ok(s.seen.waves.slots.length <= WAVE.most);
        if (round % 10 === 0) s.sameCard(`seed ${seed}, round ${round}`);
      }
      s.seen.frame(t + 5000); s.seen.frame(t + 10000);
      assert.equal(s.seen.waves.running, 0);
      s.equal(`seed ${seed}`);
    }
  });

  test('too many at once: the rest simply appears; leaving in the middle is harmless', () => {
    const s = stage(5);
    for (let i = 0; i < WAVE.most + 6; i++) s.change([[6 + i * 3, 12, 8 + (i % 5) * 10, LAMP]], true);
    assert.equal(s.seen.waves.running, WAVE.most);
    s.seen.frame(0); s.seen.frame(100);
    const { world } = s;
    s.seen.leave();
    s.seen.frame(200);
    s.seen.enter(world);
    assert.equal(s.seen.waves.running, 0);
  });

  test('less motion: light is there at once', () => {
    const s = stage(7);
    globalThis.document = { getElementById: () => ({ classList: { contains: name => name === 'calm' } }) };
    try { s.change([[30, 12, 30, LAMP]], true); } finally { delete globalThis.document; }
    assert.equal(s.seen.waves.running, 0);
    s.equal('calm');
  });

  test('a brush full of neon does not take long to prepare, and a frame touches little', () => {
    const cells = [];
    for (let z = 24; z < 40; z++) for (let x = 24; x < 40; x++) cells.push([x, 10, z, ROSE]);
    let s, calmest = Infinity;
    for (let run = 0; run < 3 && calmest >= 8; run++) {          // other programs run at the same time: the calmest of three runs counts
      s = stage(9);
      s.change(cells, true);
      let worst = 0;
      for (let t = 0; t < 900; t += 16) { const t0 = performance.now(); s.seen.waves.step(t, s.seen.sendRgb); worst = Math.max(worst, performance.now() - t0); }
      calmest = Math.min(calmest, worst);
    }
    assert.ok(calmest < 8, `${calmest.toFixed(1)} ms`);
    s.seen.frame(5000);
    s.equal('neon');
  });
});

// ── First Light ───────────────────────────────────────────────────────────

const REAL = { step: FIRST_LIGHT.step, wait: CLOCK.wait, ...TIMES };

describe('the rules of First Light', () => {
  let s, ann, bob;
  const room = () => s.kernel.rooms.byWorld(s.kernel.worlds.bySlug(FIRST_LIGHT.slug).id)[0];
  const streets = () => { const out = STREETS.map(() => []); for (const m of room().world.marks._lamp) out[m.data.s][m.data.i] = m; return out; };
  const body = who => room().players.get(who.me.id);
  const put = async (who, x, y, z) => { body(who).teleport(x, y, z); await sleep(30); };
  const awake = () => room().state.get(LAMPS).map(([n]) => n);
  const until = async (what, fn, ms = 6000) => { for (const end = Date.now() + ms; !fn();) { if (Date.now() > end) assert.fail(`waited in vain: ${what}`); await sleep(20); } };
  /** Stands beside a lamp and sets a spark at its foot, the way a player does. */
  const spark = async (who, lamp) => {
    const r = room(), { voxels } = r, foot = lamp.y - (lamp.data.s % 2 && lamp.data.s !== 8 || lamp.data.s === 8 ? 3 : 4);
    for (const [i, k] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) for (let y = foot + 2; y >= foot - 1; y--) {
      const x = lamp.x + i, z = lamp.z + k;
      if (voxels.get(x, y, z) || !voxels.solid(x, y - 1, z) || !r.space.fits(x + 0.5, y + 0.01, z + 0.5)) continue;
      body(who).data.terrainSparkAt = 0;
      await put(who, x + 0.5, y + 0.01, z + 0.5);
      await who.request(MSG.set, { x, y, z });
      return { x, y, z };
    }
    return assert.fail(`no room beside lamp ${lamp.data.i} of ${STREETS[lamp.data.s].name}`);
  };
  /** Wakes a whole street: one spark, and one more behind every place where the line is broken. */
  const walk = async (who, n) => {
    const list = streets()[n];
    for (const lamp of list) if (lamp.data.i === 0 || !list[lamp.data.i - 1].data.whole) await spark(who, lamp);
    await until(STREETS[n].name, () => room().state.get(STATE.streets).includes(STREETS[n].name));
    await until('the sparks to come home', () => body(who)._extra[HELD] === 3);
  };

  before(async () => {
    Object.assign(TIMES, { pause: 250, home: 40, finale: 60, floor: 20, lost: 1500, again: 300, grace: 250 });
    FIRST_LIGHT.step = 25; CLOCK.wait = 300;
    s = await server({ only: ['core', 'economy', 'terrain'] });
    ann = await s.client({ name: 'Ann' }); bob = await s.client({ name: 'Bob' });
    await ann.enter(FIRST_LIGHT.slug);
  });
  after(async () => { const { step, wait, ...times } = REAL; Object.assign(TIMES, times); FIRST_LIGHT.step = step; CLOCK.wait = wait; await s?.stop(); });

  test('the city keeps its lamps to itself and nobody may build', async () => {
    const enter = await bob.enter(FIRST_LIGHT.slug);
    assert.deepEqual(Object.keys(enter.world.marks).filter(name => name.startsWith('_')), []);
    assert.equal(enter.world.rules.build, 'none');
    assert.deepEqual((await bob.next(MSG.mine)).sparks, 3);
    assert.equal(streets().length, 9);
    for (const [n, list] of streets().entries()) assert.ok(list.length >= 7 && list.every(l => l && room().voxels.get(l.x, l.y, l.z) !== 0), STREETS[n].name);
  });

  test('one window is lit from the start: high in the clock tower, at the end of the first look, and no lamp has to wake it', () => {
    const r = room(), num = s.kernel.reg.blocks.get('terrain:window-lit').num, [sx, sy, sz] = r.world.spawn, found = [];
    for (let y = 26; y < 90; y++) for (let z = 118; z < 140; z++) for (let x = 118; x < 140; x++) if ((r.voxels.get(x, y, z) & 1023) === num) found.push([x, y, z]);
    assert.equal(found.length, 3);
    for (const [x, y, z] of found) {
      assert.ok(Math.abs(x + 0.5 - sx) < 1 && y > 44 && z < sz, `${x}, ${y}, ${z}`);
      for (let k = z + 1; k < sz - 6; k++) assert.equal(r.voxels.get(x, Math.round(y + (sy + 2 - y) * (k - z) / (sz - z)), k), 0, `something hides it at ${k}`);
    }
    const cells = r.world.marks._clock[0].data.steps.flat();
    for (let i = 0; i < cells.length; i += 4) assert.ok(!found.some(([x, y, z]) => x === cells[i] && y === cells[i + 1] && z === cells[i + 2]), 'the clock would put it to sleep afterwards');
  });

  test('sparks out of reach, inside walls, in mid-air, through walls, without stock and too fast are refused', async () => {
    const r = room(), ask = (x, y, z) => ann.request(MSG.set, { x, y, z });
    await put(ann, 128.5, 24, 147.5);
    await assert.rejects(ask(128, 24, 132), /too far/);
    await assert.rejects(ask(128, 23, 146), /no room/);
    await assert.rejects(ask(128, 26, 145), /something to sit on/);
    await assert.rejects(ann.request(MSG.set, { x: -1, y: 24, z: 3 }));
    await assert.rejects(ann.request(MSG.set, { x: 'here', y: 24, z: 3 }));
    // a wall between hand and place
    r.edit([-1, 0, 1].flatMap(i => [24, 25, 26, 27].flatMap(y => [128 + i, y, 144, STONE])), { save: false });
    await assert.rejects(ask(128, 24, 142), /wall in between/);
    r.edit([-1, 0, 1].flatMap(i => [24, 25, 26, 27].flatMap(y => [128 + i, y, 144, 0])), { save: false });
    await sleep(4100);                               // eight wishes in four seconds are enough
    // before the clock: nothing sleeps within six metres there
    assert.deepEqual(await ask(128, 24, 146), { sparks: 2, wakes: false });
    await assert.rejects(ask(127, 24, 146), /One spark at a time/);
    await sleep(270); await ask(127, 24, 146);
    await sleep(270); await ask(126, 24, 146);
    await sleep(270);
    await assert.rejects(ask(125, 24, 146), /No sparks left/);
    await assert.rejects(ask(126, 24, 146), /No sparks left|no room/);
    assert.equal(bob.cell(127, 24, 146) & 1023, NUM.spark, 'the others see it');
    await assert.rejects(bob.request(MSG.take, { x: 127, y: 24, z: 146 }), /somebody else/);
    await sleep(4100);
    for (const x of [126, 127, 128]) await ann.request(MSG.take, { x, y: 24, z: 146 });
    await assert.rejects(ann.request(MSG.take, { x: 127, y: 24, z: 146 }), /no spark/);
    assert.equal(body(ann)._extra[HELD], 3);
    const said = [];
    for (let i = 0; i < 12; i++) await ask(128, 24, 60).catch(err => said.push(err.message));
    assert.match(said.at(-1), /slower/);
    assert.ok(awake().every(n => n === 0), 'none of this woke anything');
    await sleep(4100);
  });

  test('from another world nothing reaches the city', async () => {
    await bob.enter('overglass');
    for (const [type, data] of [[MSG.set, { x: 128, y: 24, z: 146 }], [MSG.take, { x: 128, y: 24, z: 146 }], [MSG.sleep, {}]]) await assert.rejects(bob.request(type, data), /no sparks in this world/);
    await bob.enter(FIRST_LIGHT.slug);
  });

  test('one spark wakes a street lamp by lamp, gives itself back, and a broken line needs a second one', async () => {
    room(); ann.clear(); bob.clear();
    await walk(ann, 1);
    const woke = await bob.next(MSG.woke);
    assert.equal(woke.name, STREETS[1].name); assert.equal(woke.by, 'Ann'); assert.equal(woke.awake, 1);
    const list = streets()[2], cut = list.findIndex(l => !l.data.whole && l.data.i < list.length - 1);
    assert.ok(cut >= 0);
    await spark(ann, list[0]);
    await until('the first half', () => awake()[2] === cut + 1);
    await sleep(200);
    assert.equal(awake()[2], cut + 1, 'the light does not jump over the gap');
    assert.ok(!room().state.get(STATE.streets).includes(STREETS[2].name));
    for (const l of list.slice(cut + 1)) if (!list[l.data.i - 1].data.whole) await spark(bob, l);
    await until('the whole street', () => room().state.get(STATE.streets).includes(STREETS[2].name));
    await until('both to see it', () => [ann, bob].every(who => list.every(l => (who.cell(l.x, l.y, l.z) & 1023) === NUM.awake + 2)));
    await until('both sparks home', () => body(ann)._extra[HELD] === 3 && body(bob)._extra[HELD] === 3);
  });

  test('who comes late, or comes back, sees the city as it is', async () => {
    const eve = await s.client({ name: 'Eve' }), enter = await eve.enter(FIRST_LIGHT.slug);
    assert.deepEqual(enter.state[STATE.streets], [STREETS[1].name, STREETS[2].name]);
    const lamp = streets()[1][3];
    assert.equal(room().voxels.get(lamp.x, lamp.y, lamp.z) & 1023, NUM.awake + 1);
    await put(eve, 128.5, 24, 147.5);
    await eve.request(MSG.set, { x: 128, y: 24, z: 146 });
    await eve.drop(); await sleep(100); await eve.reconnect();
    const back = await eve.next(MSG.mine);
    assert.equal(back.sparks, 2, 'a torn line costs nothing');
    assert.deepEqual(back.own, [128, 24, 146], 'and she is told which spark is hers, so that she can take it back');
    assert.equal(room().voxels.get(128, 24, 146) & 1023, NUM.spark);
    await eve.close();
    await until('her sparks to leave with her', () => (room().voxels.get(128, 24, 146) & 1023) !== NUM.spark);
  });

  test('whoever finds nothing for a while is shown the nearest sleeping lamp', async () => {
    room(); ann.clear();
    const at = await ann.next('terrain.light.glint', null, 9000);
    assert.ok(streets().flat().some(l => l.x === at.x && l.y === at.y && l.z === at.z && (room().voxels.get(l.x, l.y, l.z) & 1023) === NUM.asleep));
  });

  test('nine streets light the clock; the clock lets the city sleep; every cell is as it was', async () => {
    const r = room(), told = [];
    s.kernel.bus.on('terrain:dawn', e => told.push(e.userIds));
    await assert.rejects(ann.request(MSG.sleep, {}), /still sleeps/);
    // Cy wakes one street and is there to the end. Dot only puts her spark beside a lamp that Cy's spark is about to wake.
    const [cy, dot] = [await s.client({ name: 'Cy' }), await s.client({ name: 'Dot' })], all = [ann, bob, cy, dot], coins = () => all.map(c => s.kernel.wallet.balance(c.me.id));
    for (const c of [cy, dot]) await c.enter(FIRST_LIGHT.slug);
    const before = coins(), [first] = streets()[0];
    ann.clear(); bob.clear();
    FIRST_LIGHT.step = 600;
    try { await spark(cy, first); await spark(dot, first); } finally { FIRST_LIGHT.step = 25; }
    await until('the first lamp', () => awake()[0] > 0);
    for (const l of streets()[0]) if (l !== first && l.data.i && !streets()[0][l.data.i - 1].data.whole) await spark(cy, l);
    await until(STREETS[0].name, () => r.state.get(STATE.streets).includes(STREETS[0].name));
    for (const n of [3, 4, 5, 6, 7, 8]) await walk(n % 2 ? bob : ann, n);
    const dawn = await ann.next(MSG.dawn);
    assert.deepEqual([...dawn.names].sort(), ['Ann', 'Bob', 'Cy'], 'whose spark woke a lamp');
    assert.equal(told.length, 1);
    assert.deepEqual([...told[0]].sort(), [ann, bob, cy].map(c => c.me.id).sort());
    assert.deepEqual(coins().map((n, i) => n - before[i]), [80, 80, 20, 0], 'a share for each street, and nothing for standing beside it');
    for (const c of [cy, dot]) await c.close();
    assert.ok(r.state.get(STATE.dawn) > 0);
    const steps = r.world.marks._clock[0].data.steps, last = steps.at(-1);
    await until('the top of the clock', () => (r.voxels.get(last[0], last[1], last[2]) & 1023) === NUM.dialAwake);
    await until('daylight', () => r.world.env.time > 18.8 && r.world.env.time < 19);
    await sleep(270);
    await assert.rejects(ann.request(MSG.set, { x: 128, y: 24, z: 200 }), /awake/);
    await put(ann, 128.5, 24, 200.5);
    await assert.rejects(ann.request(MSG.sleep, {}), /closer/);
    await put(ann, 128.5, 24.01, 142.5);
    await ann.request(MSG.sleep, {});
    await until('the dark', () => r.state.get(STATE.dawn) === undefined, 9000);
    assert.deepEqual(r.state.get(STATE.streets), []);
    assert.ok(awake().every(n => n === 0));
    for (const l of streets().flat()) assert.equal(r.voxels.get(l.x, l.y, l.z) & 1023, NUM.asleep);
    assert.ok(r.overlay.empty, 'nothing is left of the light');
    assert.equal(body(ann)._extra[HELD], 3);
  });

  test('the prize counts the day of this computer, from midnight to midnight, wherever it stands', () => {
    assert.equal(dayOf(new Date(2026, 11, 24, 0, 5).getTime()), '2026-12-24');
    assert.equal(dayOf(new Date(2026, 11, 24, 23, 55).getTime()), '2026-12-24');
  });

  test('once everybody has left it is dark again', async () => {
    const r = room();
    await walk(ann, 0);
    await ann.enter('overglass'); await bob.enter('overglass');
    await sleep(100);
    assert.deepEqual(r.state.get(STATE.streets), [STREETS[0].name], 'a moment of patience');
    await until('the dark', () => r.state.get(STATE.streets).length === 0, 3000);
    assert.equal((await ann.enter(FIRST_LIGHT.slug)).state[STATE.streets].length, 0);
  });
});
