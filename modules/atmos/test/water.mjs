// Water in a real browser: digging, rings, diving, cost, clean-up. node modules/atmos/test/water.mjs [port]
// Pictures go to .tmp/W02.3/. Every line says what was looked at; the first thing that is wrong ends it with an error.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { play } from '../../../tools/play.mjs';
import { server } from '../../../tools/testkit.mjs';

const OUT = '.tmp/W02.3', port = Number(process.argv[2]) || 9233, WATER = 460;
fs.mkdirSync(OUT, { recursive: true });
const ok = text => console.log(`ok  ${text}`);

/** Milliseconds per frame that this folder costs, with everything it calls: from the profiler of the browser. */
async function script(page, app, ms) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  await cdp.send('Profiler.start');
  await new Promise(go => setTimeout(go, ms));
  const { profile } = await cdp.send('Profiler.stop');
  const nodes = new Map(profile.nodes.map(n => [n.id, n])), mine = new Set();
  const walk = (n, inside) => { const is = inside || n.callFrame.url.includes('/atmos/client/water/'); if (is) mine.add(n.id); for (const c of n.children ?? []) walk(nodes.get(c), is); };
  walk(profile.nodes[0], false);
  let sum = 0;
  profile.samples.forEach((id, i) => { if (mine.has(id)) sum += profile.timeDeltas[i]; });
  const pictures = await app(app => app.engine.stats().fps) * ms / 1000;
  return { perFrame: sum / 1000 / Math.max(1, pictures) };
}

const s = await server({ only: ['core', 'atmos'], port });
try {
  const make = (name, template, env) => s.kernel.worlds.create({ name, template, env, ownerId: null, visibility: 'public', rules: { fly: true, build: 'everyone' } });
  const dry = await make('Dry', 'core:desert'), pier = await make('Pier', 'core:harbour', { weather: 'clear' });
  const put = (name, x, y, z, yaw) => { for (const r of s.kernel.rooms.all()) for (const p of r.players.values()) if (p.name === name) p.teleport(x, y, z, yaw); };

  await play({ server: s, world: dry.slug, still: false, mute: false, hud: false, timeout: 90000 }, async ({ app, page, key, wait, second }) => {
    const shot = name => page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 86 });
    const view = (...v) => app((app, v) => {
      app.__v = v;
      app.__off ??= app.camera.push('test', { update(c) { const v = app.__v; c.position.set(v[0], v[1], v[2]); c.lookAt(v[3], v[4], v[5]); } }, { blend: 0, priority: 2000 });
    }, v);
    const own = () => app(app => { app.__off?.(); app.__off = null; });
    /** The box of the sheet that covers a column: its SIDE bits, or -1. */
    const sides = (x, z) => app((app, [x, z]) => {
      const g = app.engine.scene.getObjectByName('atmos water')?.geometry, d = g?.getAttribute('aPlace').data.array;
      for (let o = 0; g && o < g.instanceCount * 32; o += 32) { const X = d[o] + d[o + 1] * 256, Z = d[o + 2] + d[o + 3] * 256; if (x >= X && x < X + d[o + 5] && z >= Z && z < Z + d[o + 6]) return d[o + 8]; }
      return -1;
    }, [x, z]);
    const rings = () => app(app => app.engine.scene.getObjectByName('atmos water')?.material.uniforms.uRingCount.value ?? 0);
    const until = async (what, fn, ms, t0 = Date.now()) => { while (!await fn()) { assert.ok(Date.now() - t0 < ms, `${what}: not within ${ms} ms`); await wait(25); } ok(`${what} (${Date.now() - t0} ms)`); };

    // ── a world without water, and the first canal in it ──────────────────
    await wait(2500);
    assert.equal(await app(app => ['atmos water', 'atmos motes'].filter(n => app.engine.scene.getObjectByName(n)).length), 0);
    ok('a world without water has nothing of it in the scene');
    const at = await app((app, WATER) => {
      const w = app.voxels.world, x = Math.floor(app.player.x) + 4, z = Math.floor(app.player.z), y = w.top(x, z) - 1, cells = [];
      for (let k = -1; k < 9; k++) for (let i = -1; i < 7; i++) { cells.push(x + k, y - 1, z + i, 1, x + k, y, z + i, k >= 0 && k < 6 && i >= 0 && i < 6 ? WATER : 1); for (let up = 1; up < 9; up++) cells.push(x + k, y + up, z + i, 0); }      // the dunes are different every time
      app.voxels.edit(cells);
      return { x, y, z };
    }, WATER);
    await until('the first pool has foam', async () => await sides(at.x, at.z) > 0, 4000);         // with the shader made and the pattern painted for the first time
    let t0 = Date.now();
    await app((app, { x, y, z, WATER }) => app.voxels.edit([x + 6, y, z + 2, WATER, x + 7, y, z + 2, WATER]), { ...at, WATER });
    await until('a dug canal has foam on both sides', async () => { const now = await sides(at.x + 7, at.z + 2); return now >= 0 && (now & 14) === 14; }, 1000, t0);
    t0 = Date.now();
    await app((app, { x, y, z }) => app.voxels.edit([x + 6, y, z + 2, 1, x + 7, y, z + 2, 1]), at);
    await until('a filled canal is gone, the shore closes', async () => { const edge = await sides(at.x + 5, at.z + 2); return edge >= 0 && (edge & 2) === 2 && await sides(at.x + 7, at.z + 2) === -1; }, 1000, t0);

    // ── the harbour ───────────────────────────────────────────────────────
    await app((app, id) => app.travel.to(id), pier.id);
    await wait(app => app.engine.scene.getObjectByName('atmos water')?.visible, 60000);
    await view(60, 23.6, 116, 80, 19.9, 109.5);
    await wait(6000);
    await shot('t1-quay');
    // Drawn alone, forty times in a row, nothing in front of it: the most it can cost. A whole frame says little while others use the same chip.
    const cost = await app(async app => {
      const { THREE, renderer, scene, camera } = app.engine, target = new THREE.WebGLRenderTarget(1600, 900, { type: THREE.HalfFloatType }), pixel = new Uint16Array(4), mesh = scene.getObjectByName('atmos water');
      const others = scene.children.filter(c => c !== mesh && c.visible), best = { with: Infinity, without: Infinity };
      const run = on => {
        mesh.material.visible = on;
        renderer.setRenderTarget(target);
        const t0 = performance.now();
        for (let i = 0; i < 40; i++) renderer.render(scene, camera);
        renderer.readRenderTargetPixels(target, 0, 0, 1, 1, pixel);                 // waits for the chip
        renderer.setRenderTarget(null);
        return (performance.now() - t0) / 40;
      };
      for (let k = 0; k < 6; k++) {
        for (const c of others) c.visible = false;
        run(false);                                                                  // the chip still works on the last picture of the game
        best.without = Math.min(best.without, run(false)); best.with = Math.min(best.with, run(true));
        for (const c of others) c.visible = true;
        await new Promise(go => setTimeout(go, 40));
      }
      target.dispose();
      return { ms: best.with - best.without, boxes: mesh.geometry.instanceCount };
    });
    console.log(`    graphics ${cost.ms.toFixed(2)} ms, ${cost.boxes} boxes in one call`);
    const js = await script(page, app, 3000);
    console.log(`    script ${js.perFrame.toFixed(3)} ms per frame`);
    assert.ok(cost.ms < 1.5, `graphics ${cost.ms}`);
    assert.ok(js.perFrame < 0.3, `script ${js.perFrame}`);
    ok('cheap enough');

    // ── rings ─────────────────────────────────────────────────────────────
    await own();
    put('Ann', 66, 27, 122, 0.6);
    await until('landing in the water makes rings', async () => await rings() >= 2, 4000);
    await wait(app => app.player.mode === 'swim' && Math.abs(app.player.vy) < 1, 6000);
    put('Ann', 66, 18.6, 124, -0.9);                                                   // at the surface, with the quay ahead
    await wait(4200);                                                                  // the rings of the landing are over
    const calm = await rings();
    assert.ok(calm >= 1 && calm <= 2, `treading water makes a ring now and then: ${calm}`);
    await app(app => { app.player.pitch = -0.3; });
    await key('w', 1800);
    const busy = await rings();
    assert.ok(busy >= 4, `a swimmer leaves rings: ${calm}, then ${busy}`);
    ok('a swimmer leaves rings');
    await shot('t2-swimmer');
    put('Ann', 66, 23.2, 104, 3.6);
    await until('they end by themselves', async () => await rings() === 0, 6000);
    const bob = await second('Bob', { world: pier.id, size: [640, 360], hud: false });
    put('Bob', 64, 27, 114, 0);
    await until('Ann sees the rings of Bob', async () => await rings() > 0, 5000);
    await bob.close();

    // ── below ─────────────────────────────────────────────────────────────
    const state = () => app(app => ({ motes: app.engine.scene.getObjectByName('atmos motes')?.visible === true, muffled: app.audio._stats().room.under }));
    await view(72, 21.4, 122, 80, 19.9, 110); await wait(400);
    assert.deepEqual(await state(), { motes: false, muffled: false });
    await view(72, 19.8752, 122, 80, 20.3, 110); await wait(500);
    await shot('t3-waterline');
    await view(72, 17.6, 122, 80, 18.6, 110); await wait(500);
    assert.deepEqual(await state(), { motes: true, muffled: true });
    await shot('t4-below');
    await view(72, 21.4, 122, 80, 19.9, 110); await wait(60);
    assert.deepEqual(await state(), { motes: false, muffled: false });
    ok('below there is another light and another sound, above everything is back');

    // ── gone with the world ───────────────────────────────────────────────
    await own();
    await app((app, id) => app.travel.to(id), dry.id);
    await wait(1500);
    const left = await app(app => ({ motes: !!app.engine.scene.getObjectByName('atmos motes'), boxes: app.engine.scene.getObjectByName('atmos water')?.geometry.instanceCount ?? 0 }));
    assert.equal(left.motes, false);
    assert.ok(left.boxes < 60, `${left.boxes} boxes are left`);                   // only the pool from the beginning
    ok('the harbour has left nothing behind');
  });
  console.log('All good.');
} finally { await s.stop(); }
process.exit(0);
