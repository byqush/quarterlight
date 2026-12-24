// Spectacles in real browsers, about two minutes:   node modules/atmos/test/shows.mjs [folder for pictures]
// Two people in two worlds see the same moment, somebody who arrives halfway is in the middle, afterwards nothing is different from before,
// a battery looks the same to everybody, and what the densest moment costs. The numbers of time are printed, not judged: they need a quiet machine.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { play } from '../../../tools/play.mjs';
import { server, sleep } from '../../../tools/testkit.mjs';
import { TELL } from '../shared/messages.js';

const out = process.argv[2] ?? '.tmp/atmos-shows';
fs.mkdirSync(out, { recursive: true });

/** What a screen shows of a spectacle: the time that the shaders use, how much there is, and the light. */
const look = async app => {
  // Whoever has just come through a door has long frames, and between two of them the picture is old: of a dozen frames the one that is least behind counts.
  let now = app.net.now(), t = null;
  for (let i = 0, least = Infinity; i < 12; i++) {
    await new Promise(done => requestAnimationFrame(done));
    const at = app.net.now(), shown = app.engine.scene.getObjectByName('atmos-aurora')?.material.uniforms.uNow.value ?? null;
    if (shown === null) break;
    if (at - shown * 1000 < least) { least = at - shown * 1000; now = at; t = shown; }
  }
  const { scene, uniforms: u, env } = app.engine, aurora = scene.getObjectByName('atmos-aurora'), rockets = scene.getObjectByName('atmos-rockets'), hex = c => c.value.toArray().map(v => +v.toFixed(4));
  return {
    now, t, kind: window.seen?.kind ?? null, name: window.seen?.name ?? null, began: window.seenAt ?? null,
    level: aurora?.visible ? aurora.material.uniforms.uLevel.value : 0, stars: rockets.visible ? rockets.geometry.instanceCount : 0,
    sign: document.querySelector('.atmos-show .banner-title')?.textContent ?? null,
    scene: scene.children.length, env: env.get(), light: [hex(u.uSunColor), hex(u.uSkyLight), hex(u.uGroundLight), hex(u.uFogColor), +u.uFogDensity.value.toFixed(6), +u.uNight.value.toFixed(4)],
  };
};
const listen = app => { app.bus.on('atmos:show', ({ show }) => { window.seen = show; window.seenAt = app.net.now(); window.shows = (window.shows ?? 0) + 1; }); };

const s = await server({ only: ['core', 'atmos'], port: 9251 }), atmos = s.kernel.use('atmos');
const other = await s.kernel.worlds.create({ name: 'Elsewhere', template: 'core:meadow', ownerId: null, visibility: 'public', env: { time: 12 } });
try {
  await play({ server: s, world: 'overglass', still: false }, async ({ page, app, second }) => {
    const shot = (p, name) => p.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 82 });
    const bob = await second('Bob', { world: other.id });
    await app(listen); await bob.app(listen);
    await sleep(1500);
    const before = await app(look), beforeBob = await bob.app(look);

    // ── the same show in two worlds ───────────────────────────────────────
    assert.equal(atmos.spectacle('quarter', { name: 'Ann', color: '#ff4f7b', text: 'found her nerve in the Chutes' }), true);
    const show = atmos.now();
    await sleep(show.at + 7300 - s.kernel.now());
    await Promise.all([shot(page, 'quarter-arc'), shot(bob.page, 'quarter-arc-noon')]);
    await sleep(show.at + 14500 - s.kernel.now());
    const [a, b] = await Promise.all([app(look), bob.app(look)]);
    for (const [who, x] of [['Ann', a], ['Bob', b]]) {
      assert.equal(x.kind, 'quarter', who);
      assert.equal(x.sign, null, `${who}: the sign has gone, the sky goes on`);
      assert.ok(Math.abs(x.now - show.at - x.t * 1000) < 150, `${who} is ${Math.round(x.now - show.at - x.t * 1000)} ms away from the shared clock`);
      assert.ok(Math.abs(x.began - show.at) < 200, `${who} began ${Math.round(x.began - show.at)} ms late`);
      assert.ok(x.level > 0.95);
    }
    assert.notDeepEqual(a.light, before.light);
    await Promise.all([shot(page, 'quarter'), shot(bob.page, 'quarter-noon')]);

    // ── somebody walks through a door in the middle of it ──────────────────
    await bob.app(app => app.travel.to('overglass'));
    await sleep(500);
    const late = await bob.app(look);
    if (s.kernel.now() < show.at + 18000) assert.ok(late.t > 14 && late.level > 0.9 && Math.abs(late.now - show.at - late.t * 1000) < 150, `arrived in the middle: ${JSON.stringify([late.t, late.level])}`);

    // ── afterwards ────────────────────────────────────────────────────────
    await sleep(show.at + show.ms + 700 - s.kernel.now());
    const after = await app(look);
    assert.deepEqual(after.env, before.env);
    assert.deepEqual(after.light, before.light);
    assert.equal(after.scene, before.scene);
    assert.deepEqual([after.stars, after.level, after.sign], [0, 0, null]);
    await bob.app((app, id) => app.travel.to(id), other.id);
    await sleep(600);
    const home = await bob.app(look);
    assert.deepEqual([home.env, home.light], [beforeBob.env, beforeBob.light]);

    // ── a battery, seen by two ─────────────────────────────────────────────
    await bob.app(app => app.travel.to('overglass'));
    const room = s.kernel.rooms.all().find(r => r.world.slug === 'overglass'), me = [...room.players.values()].find(p => p.name === 'Ann');
    const box = room.props.add({ type: 'atmos:battery', x: me.x - 3, y: me.y, z: me.z, yaw: me.yaw, data: { color: '#38d6c4', shape: 'mix', count: 12 } }, { save: false });
    await sleep(500);
    await app((app, id) => app.props.use(id), box.id);
    assert.match(await app((app, id) => app.props.use(id).catch(e => e.message), box.id), /burning already/);
    await sleep(6500);
    const [p, q] = await Promise.all([app(look), bob.app(look)]);
    assert.ok(p.stars > 200 && q.stars > 200, `${p.stars} and ${q.stars} stars`);
    await sleep(13000);
    assert.equal((await app(look)).stars, 0);
    room.props.remove(box.id);

    // ── what the densest moment costs, and the same with less motion ───────
    await bob.page.close();
    const idle = await cost(app);
    const barrage = async id => {
      s.kernel.net.toAll(TELL.show, { id, kind: 'finale', color: '#ffd27a', name: '', text: '', at: s.kernel.now() - 43500, ms: 60000, seed: 11 });
      await sleep(1500);
    };
    await barrage('dense');
    const dense = await cost(app), full = await app(look);
    await shot(page, 'finale-barrage');
    console.log(`the densest moment: ${full.stars} places for stars, frame ${dense.frame} ms (without it ${idle.frame}), JavaScript ${dense.cpu} ms (${idle.cpu}), of that atmos ${dense.own} ms (${idle.own}), graphics chip ${dense.gpu} ms (${idle.gpu}), ${dense.calls} calls (${idle.calls})`);
    assert.ok(dense.own < 0.5, 'atmos stays inside the budget of one module');
    assert.ok(dense.calls - idle.calls <= 6);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await barrage('calm');
    assert.equal(await app(() => document.querySelector('#ui').classList.contains('calm')), true);
    await shot(page, 'finale-calm');
    assert.ok((await app(look)).stars > 200, 'still beautiful');
  });
  console.log(`All right. Pictures: ${out}`);
} finally { await s.stop(); }

async function cost(app) {
  await sleep(1800);
  return app(app => { const x = app.engine.stats(), r = v => +(v ?? 0).toFixed(2); return { frame: r(x.frameMs), cpu: r(x.cpuMs), gpu: r(x.gpuMs), calls: x.calls, own: r(x.owners.find(o => o.id === 'atmos')?.ms) }; });
}
