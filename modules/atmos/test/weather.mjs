// Weather in a real browser, run by hand:  node modules/atmos/test/weather.mjs [roof,twins,calm,cost,clean,sound]
// roof: a roof built in the rain keeps it off within a second. twins: two screens show the same strike at the same moment. calm: no bolt for
// whoever asked for less motion. cost: draw calls and milliseconds. clean: nothing is left afterwards. sound: every sound can be made.
import assert from 'node:assert/strict';
import path from 'node:path';
import { TMP, sleep } from '../../../tools/lib-args.mjs';
import { play } from '../../../tools/play.mjs';
import { server } from '../../../tools/testkit.mjs';

const want = process.argv[2]?.split(',') ?? ['roof', 'twins', 'calm', 'cost', 'clean', 'sound'], does = name => want.includes(name);
const picture = name => path.join(TMP, 'W02.2', `${name}.png`);

const sky = (app, env) => { window.takeBack?.(); window.takeBack = app.engine.env.override('atmos-test', env, { priority: 900, fade: 0 }); };
/** Everything of ours in the scene, and what the graphics card holds. */
const left = app => ({
  meshes: app.engine.scene.children.filter(o => o.name.startsWith('atmos-') && /rain|snow|sand|embers|splash|bank|bolt/.test(o.name)).map(o => o.name), loops: app.audio._stats().loops,
  geometries: app.engine.renderer.info.memory.geometries, here: { ...app.use('atmos').weather() },
});
/** Server times at which a bolt appears on this screen, until `until`. */
const watch = (app, until) => new Promise(done => {
  const seen = [];
  let was = false, light = app.engine.uniforms.uSkyLight.value.g, jump = 0;
  const base = light;
  (function look() {
    const now = app.net.now(), mesh = app.engine.scene.children.find(o => o.name === 'atmos-bolt'), on = mesh?.visible === true, g = app.engine.uniforms.uSkyLight.value.g;
    if (on && !was) seen.push(now);
    was = on;
    jump = Math.max(jump, g - light); light = g;
    window.brightest = Math.max(window.brightest ?? 0, g / base);
    if (now > until) done({ seen, jump: jump / base, brightest: window.brightest }); else requestAnimationFrame(look);
  })();
});

const s = await server({ only: ['core', 'atmos'] });
try {
  const world = await s.kernel.worlds.create({ name: 'Weather', template: 'core:studio', ownerId: null, visibility: 'public', env: { time: 18.6, weather: 'rain' }, rules: { build: 'everyone', fly: true } });
  await play({ server: s, world: world.slug, at: [64.5, 8, 72.5, 0, 0.05], hud: false, still: false }, async ({ app, wait, shot, second }) => {
    await wait(app => app.use('atmos').weather().amount === 1, 15000);
    await wait(1500);

    if (does('roof')) {
      const at = await app(app => ({ x: Math.floor(app.player.x), y: Math.floor(app.player.y), z: Math.floor(app.player.z), roof: app.use('atmos').weather().roof }));
      assert.equal(at.roof, 0, 'the player stands in the open');
      await shot(picture('roof-before'));
      const ms = await app(async (app, { x, y, z }) => {
        const cells = [], stone = app.reg.blocks.get('core:planks')?.num ?? 1, map = () => app.engine.scene.children.find(o => o.name === 'atmos-rain').material.uniforms.uColumns.value;
        for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) cells.push(x + i, y + 4, z + j, stone);
        for (const [i, j] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) for (let h = 0; h < 4; h++) cells.push(x + i, y + h, z + j, stone);
        const t0 = performance.now(), sent = map().version, i = (x + z * app.voxels.world.size[0]) * 2;
        app.voxels.edit(cells);
        while (performance.now() - t0 < 5000 && !(map().image.data[i] === y + 5 && map().version > sent)) await new Promise(requestAnimationFrame);
        return performance.now() - t0;
      }, at);
      console.log(`roof      the drops know about it after ${ms.toFixed(0)} ms`);
      assert.ok(ms < 1000, 'a roof works within a second');
      await wait(app => app.use('atmos').weather().roof > 0.95, 1500);
      await wait(400);
      await shot(picture('roof-after'));
    }

    if (does('cost')) {
      for (const kind of ['rain', 'storm', 'snow', 'sand', 'embers', 'fog']) {
        await app(sky, { weather: kind });
        await wait((app, k) => app.use('atmos').weather().kind === k && app.use('atmos').weather().amount === 1, 9000, kind);
        await wait(1200);
        const rounds = await app(async app => {
          const ours = app.engine.scene.children.filter(o => /^atmos-(rain|snow|sand|embers|splash|bank)/.test(o.name)), out = { on: [], off: [], calls: 0, js: 0 };
          for (let i = 0; i < 6; i++) {
            for (const o of ours) o.visible = i % 2 === 0;
            await new Promise(go => setTimeout(go, 2300));                 // the numbers of the engine cover two seconds
            const st = app.engine.stats();
            out[i % 2 ? 'off' : 'on'].push(st.gpuMs);
            out.calls += (i % 2 ? -1 : 1) * st.calls / 3;
            out.js = Math.max(out.js, st.owners.find(o => o.id === 'atmos')?.ms ?? 0);
          }
          for (const o of ours) o.visible = true;
          return { ...out, meshes: ours.length + (app.engine.scene.children.some(o => o.name === 'atmos-bolt') ? 1 : 0) };
        });
        const mid = list => [...list].sort((a, b) => a - b)[1];
        console.log(`cost      ${kind.padEnd(7)} ${rounds.meshes} draw calls at most, graphics ${(mid(rounds.on) - mid(rounds.off)).toFixed(2)} ms (${rounds.on.map(v => v.toFixed(1))} with, ${rounds.off.map(v => v.toFixed(1))} without), JavaScript of the whole module ${rounds.js.toFixed(3)} ms`);
        assert.ok(rounds.meshes <= 3);
      }
    }

    if (does('twins') || does('calm')) {
      const bob = await second('Bob');
      for (const p of [app, bob.app]) await p(sky, { weather: 'storm' });
      await wait(app => app.use('atmos').weather().kind === 'storm', 5000);
      await sleep(4500);
      if (does('twins')) {
        const until = await app(app => app.net.now() + 32000), [one, two] = await Promise.all([app(watch, until), bob.app(watch, until)]);
        const apart = one.seen.map((t, i) => Math.abs(t - two.seen[i]));
        console.log(`twins     ${one.seen.length} strikes here, ${two.seen.length} there, ${apart.map(v => v.toFixed(0))} ms apart; the sky gets ${one.brightest.toFixed(1)} times as bright`);
        assert.ok(one.seen.length >= 1 && one.seen.length === two.seen.length);
        assert.ok(Math.max(...apart) < 100);
      }
      if (does('calm')) {
        const set = await bob.app(app => { app.ui.root.classList.add('calm'); window.brightest = 0; return app.ui.root.classList.contains('calm'); });
        assert.ok(set);
        await sleep(1500);
        const until = await app(app => app.net.now() + 21000), [one, two] = await Promise.all([app(watch, until), bob.app(watch, until)]);
        console.log(`calm      ${one.seen.length} bolts on the other screen, ${two.seen.length} on the calm one; its sky gets ${two.brightest.toFixed(2)} times as bright, in steps of at most ${(two.jump * 100).toFixed(1)} %`);
        assert.ok(one.seen.length >= 1);
        assert.equal(two.seen.length, 0);
      }
      await bob.close();
    }

    if (does('clean')) {
      await app(sky, { weather: 'clear' });
      await wait(app => app.use('atmos').weather().kind === 'clear', 6000);
      await wait(800);
      const before = await app(left);
      for (const kind of ['storm', 'sand', 'fog']) {
        await app(sky, { weather: kind });
        await wait((app, k) => app.use('atmos').weather().kind === k && app.use('atmos').weather().amount > 0.4, 9000, kind);
      }
      await app(sky, { weather: 'clear' });
      await wait(app => app.use('atmos').weather().kind === 'clear', 6000);
      await wait(1000);
      const after = await app(left);
      console.log('clean     before', JSON.stringify(before), 'after', JSON.stringify(after));
      assert.deepEqual(after.meshes, []);
      assert.equal(after.here.amount, 0);
      assert.ok(after.geometries <= before.geometries);
      await app(sky, { weather: 'storm' });
      await wait(app => app.use('atmos').weather().amount > 0.5, 6000);
      await app(app => { window.takeBack(); window.takeBack = null; return app.travel.to('overglass'); });
      await wait(app => app.store.get('world')?.slug === 'overglass' && !app.travel.busy, 20000);
      await wait(1500);
      const gone = await app(left);
      console.log('clean     in the next world', JSON.stringify(gone));
      assert.deepEqual(gone.meshes, []);
    }

    if (does('sound')) {
      const list = await app(async app => {
        const out = [];
        for (const id of ['atmos:thunder', 'atmos:rumble', 'atmos:roof', 'atmos:sand']) {
          const d = app.reg.sounds.get(id), ctx = new OfflineAudioContext(2, 32000 * d.seconds, 32000), t0 = performance.now();
          d.make(ctx, ctx.destination, 0, { rnd: Math.random });
          const made = performance.now() - t0, data = (await ctx.startRendering()).getChannelData(0), parts = [];
          for (let k = 0; k < 8; k++) { let sum = 0; const n = data.length >> 3; for (let i = k * n; i < (k + 1) * n; i++) sum += data[i] * data[i]; parts.push(Math.sqrt(sum / n).toFixed(3)); }
          out.push({ id, made: Math.round(made), parts: parts.join(' ') });
        }
        return out;
      });
      for (const l of list) { console.log(`sound     ${l.id.padEnd(14)} written in ${l.made} ms, level by eighths ${l.parts}`); assert.ok(l.parts.split(' ').slice(0, 4).every(v => v > 0.001)); }
    }
  });
  console.log('All good.');
} finally { await s.stop(); }
