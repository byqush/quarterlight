// Sixty dressed people walking about in Overglass: what do they cost, and do they come in without a hitch?
//   node modules/avatars/test/crowd.mjs [--people 60] [--port 9440] [--out .tmp/W04.5/crowd.png] [--kernel <another version of a kernel file, under its own name>]
// One run of half a minute. The crowd comes and goes three times and every state is measured between two of the other, because this machine is
// shared: what somebody else computes meanwhile then falls on both. Prints milliseconds per frame (processor and graphics chip, names included),
// draw calls and triangles, and the slowest frame while everybody joins in the same moment, next to the slowest while nothing happens at all.
// Fails when sixty people cost 5 ms or more, when a usual join holds a frame up for more than 33 ms, or when geometry stays behind.
import path from 'node:path';
import { play } from '../../../tools/play.mjs';

const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? fallback : process.argv[i + 1]; };
const PEOPLE = Number(arg('people', 60)), OUT = arg('out', '.tmp/W04.5/crowd.png'), KERNEL = arg('kernel', null), ROUNDS = 3;

/** Runs in the page: the crowd comes in through the same door as real people do, only the server is missing. */
function prepare(app, n) {
  const A = app.avatars, items = app.reg.items.where(d => d.id.startsWith('avatars:') && d.slot && A.pieceOf(d.id)), slots = [...new Set(items.map(d => d.slot))];
  const spot = app.player, ahead = [-Math.sin(spot.yaw), -Math.cos(spot.yaw)], side = [-ahead[1], ahead[0]], men = [];
  const pick = (list, k) => list[Math.abs(k) % list.length];
  for (let i = 0; i < n; i++) {
    const look = A.random(`crowd ${i}`), worn = {};
    slots.forEach((slot, s) => {
      if ((i * 7 + s * 5) % 10 > 3 && !(slot === 'held' && i % 2 === 0)) return;
      const def = pick(items.filter(d => d.slot === slot), i * 13 + s);
      worn[slot] = { id: def.id, c: def.data.colors, f: i % 5 ? null : 'velvet' };
    });
    const row = Math.floor(i / 10), x = (i % 10 - 4.5) * 1.7 + (row % 2) * 0.8, z = 5 + row * 3.2;
    men.push({ id: `crowd-${i}`, netId: 40000 + i, name: `Guest ${i + 1}`, color: '#6aa8ff', initials: 'AAA', role: 'guest', avatar: { ...look, worn }, equipped: {}, extra: {}, cx: spot.x + ahead[0] * z + side[0] * x, cz: spot.z + ahead[1] * z + side[1] * x, y: spot.y, turn: i % 3 ? 1 : -1, r: 0.9 + (i % 4) * 0.35, stands: i % 6 === 0 });
  }
  const at = (m, t) => {
    const w = m.stands ? 0 : 1.9 / m.r * m.turn, a = m.netId + w * t, yaw = m.stands ? spot.yaw + Math.PI + (m.netId % 5 - 2) * 0.3 : -a - (m.turn > 0 ? Math.PI : 0);
    return { netId: m.netId, x: m.cx + Math.cos(a) * m.r, y: m.y, z: m.cz + Math.sin(a) * m.r, vx: -Math.sin(a) * w * m.r, vy: 0, vz: Math.cos(a) * w * m.r, yaw, pitch: 0, mode: 'walk', flags: 1 | (m.stands ? 0 : 8) };
  };
  // Every frame is timed from the outside: the whole work of the page and the time since the one before.
  const crowd = window.crowd = { work: [], span: [], keep: false }, real = window.requestAnimationFrame.bind(window);
  let last = 0;
  window.requestAnimationFrame = fn => real(t => {
    const t0 = performance.now();
    fn(t);
    if (crowd.keep) { crowd.work.push(performance.now() - t0); crowd.span.push(t - last); }
    last = t;
  });
  crowd.frames = k => new Promise(done => { let left = k; const off = app.engine.onUpdate(() => { if (--left <= 0) { off(); done(); } }, 950); });
  crowd.enter = () => {
    const t = app.net.now() / 1000;
    for (const m of men) app.players._join({ ...m, ...at(m, t) });
    crowd.beat = setInterval(() => { const now = app.net.now(); app.players._snap(men.map(m => at(m, now / 1000)), now); }, 50);
  };
  crowd.leave = () => { clearInterval(crowd.beat); for (const m of men) app.players._leaveOne(m.id, 'left'); };
  crowd.men = men;
  /** Averages over k frames. gpu is null where the browser cannot measure it. */
  crowd.measure = async k => {
    await crowd.frames(20);
    crowd.work = []; crowd.span = []; crowd.keep = true;
    let gpu = 0, calls = 0, triangles = 0;
    const off = app.engine.onUpdate(() => { const s = app.engine.stats(); gpu += s.gpuMs ?? 0; calls += s.calls; triangles += s.triangles; }, 951);          // shadows are drawn every second frame, so everything is averaged
    await crowd.frames(k);
    off(); crowd.keep = false;
    const low = list => [...list].sort((a, b) => a - b)[Math.floor(list.length * 0.3)], s = app.engine.stats();       // the frames nobody disturbed
    return { cpu: low(crowd.work), gpu: gpu / k, calls: Math.round(calls / k), triangles: Math.round(triangles / k), geometries: s.geometries, programs: app.engine.renderer.info.programs.length };
  };
  const { player } = app, back = 1.5;
  app.camera.push('crowd', { update(cam) { cam.position.set(player.x - ahead[0] * back, player.y + 3.1, player.z - ahead[1] * back); cam.lookAt(player.x + ahead[0] * 11, player.y + 0.7, player.z + ahead[1] * 11); } }, { priority: 99, blend: 0 });
}

const round = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * 100) / 100 : v]));
const mid = list => [...list].sort((a, b) => a - b)[list.length >> 1];
const say = (what, o) => console.log(what.padEnd(12), JSON.stringify(round(o)));

/** The slowest frames of ms milliseconds, with or without everybody coming in at their start. */
async function slowest({ enter, ms }) {
  const { crowd } = window;
  await crowd.frames(5);
  crowd.work = []; crowd.span = []; crowd.keep = true;
  const t0 = performance.now();
  if (enter) crowd.enter();
  const door = performance.now() - t0;
  while (performance.now() < t0 + ms) await crowd.frames(5);
  crowd.keep = false;
  return { door, work: Math.max(...crowd.work), span: Math.max(...crowd.span), frames: crowd.work.length };
}

await play({ only: ['core', 'avatars'], world: 'overglass', at: [229, 40.2, 192, 1.5708, 0], quality: 2, uncapped: true, port: Number(arg('port', 9440)) }, async ({ page, shot, wait }) => {
  const run = (fn, a) => page.evaluate(fn, a);
  if (KERNEL) {
    await page.route(`**/client/kernel/${path.basename(KERNEL)}*`, r => r.fulfill({ path: KERNEL, contentType: 'text/javascript' }));
    await page.reload({ waitUntil: 'commit' });
    await page.waitForFunction(() => window.QL_READY === true, null, { timeout: 60000 });
  }
  await run(`(${prepare})(window.app, ${PEOPLE})`);
  await wait(1200);
  const empty = [await run(() => window.crowd.measure(100))], full = [], joins = [], calm = [];
  for (let i = 0; i < ROUNDS; i++) {
    calm.push(await run(slowest, { enter: false, ms: 1500 }));
    joins.push(await run(slowest, { enter: true, ms: 2000 }));
    await wait(700);
    full.push(await run(() => window.crowd.measure(100)));
    if (i === ROUNDS - 1) await shot(OUT);
    await run(() => window.crowd.leave());
    await wait(300);
    empty.push(await run(() => window.crowd.measure(100)));
    say(`round ${i + 1}`, { empty: empty[i + 1].cpu, crowd: full[i].cpu, joinWork: joins[i].work, joinSpan: joins[i].span, calmWork: calm[i].work, calmSpan: calm[i].span });
  }
  const cost = {};
  for (const k of ['cpu', 'gpu', 'calls', 'triangles']) cost[k] = mid(full.map((f, i) => f[k] - (empty[i][k] + empty[i + 1][k]) / 2));
  const join = mid(joins.map(j => Math.max(j.work, j.door))), left = empty.at(-1).geometries - empty[1].geometries;
  say('empty', empty[0]);
  say('with crowd', full[0]);
  say('the crowd', cost);
  say('join', { slowest: join, geometriesLeft: left });
  if (KERNEL) return;                                // only a comparison
  const broken = [];
  if (PEOPLE <= 60 && cost.cpu >= 5) broken.push(`the crowd takes ${cost.cpu.toFixed(1)} ms of the processor`);
  if (PEOPLE <= 60 && cost.gpu >= 5) broken.push(`the crowd takes ${cost.gpu.toFixed(1)} ms of the graphics chip`);
  if (join > 33) broken.push(`a frame took ${join.toFixed(0)} ms while they came in`);
  if (left > 0) broken.push(`${left} geometries stayed behind`);
  if (broken.length) throw new Error(broken.join('; '));
});
