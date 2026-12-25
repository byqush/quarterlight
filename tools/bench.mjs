// How fast is it, and did it get slower? Takes some minutes. Close other programs first, they share the graphics chip.
//
//   frames   fixed cameras at three qualities, and the time until the world is on screen
//   start    from a stopped server to the title, from PRESS START into the city, from MAKE IT into a new world
//   block    one block placed: when it is visible to me and to a friend, read from the pixels of both
//   memory   the page before and after ten world changes
//   loss     blocks that are gone after the server was stopped, and after it was killed
//   crowd    the server with a room full of bots
//
// With --why it measures nothing of this and says instead where the time of the start goes, see bench-why.mjs.
//
// A run without --name, --only and another --world is an official one: it measures all of it and is kept in tests/results/bench.json, together
// with the machine and whether that was busy. Every other run compares frames and crowd with the last one of its name, unless --parts asks for more.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { TMP, main, rel, sleep } from './lib-args.mjs';
import { percentiles, runBots } from './lib-bots.mjs';
import { startServer } from './lib-server.mjs';
import { listen, machine, saveRun, worse } from './lib-report.mjs';
import { makeWorld, openStage, openTheDoors } from './journeys/kit.mjs';
import { play } from './play.mjs';
import { why } from './bench-why.mjs';
import { OP } from '../shared/protocol.js';

const SPEC = {
  name: ['text', null, 'name of the result file (default: the world)'],
  world: ['text', 'overglass', 'slug of the world'],
  only: ['list', null, 'load only these modules'],
  bots: ['number', 40, 'how many bots, 0 skips the server part'],
  seconds: ['number', 12, 'how long the bots play'],
  size: ['size', [1600, 900], 'window size'],
  parts: ['list', null, 'measure only these: frames, start, block, memory, loss, crowd'],
  port: ['number', null, 'port of the private server (default: a free one)'],
  why: ['flag', false, 'only the start, with a profile: files, steps, waits for the graphics card, time by file and function'],
  times: ['number', 3, 'with --why: how many starts'],
  line: ['numbers', null, 'with --why: a slow line to the title, as ms,Mbit/s: --line 20,20'],
  again: ['flag', false, 'with --why: the way to the title for somebody who was here before'],
  root: ['text', null, 'with --why: another copy of the project, to compare with'],
};
const LIMIT_MS = 6000;                   // title, city and a new world
const PARTS = ['frames', 'start', 'block', 'memory', 'loss', 'crowd'];
const QUALITIES = [1, 2, 3], SETTLE = 500, SAMPLE = 1100;                      // ms per view
// Budgets of docs/CONTRACT.md, for quality 2. The tick may take 4 ms with up to 30 bots and 8 ms with 40, which is what docs/BENCHMARKS.md asks for.
const BUDGET = { p50: 16.6, p95: 22, calls: 450, triangles: 900000, tick: bots => (bots > 30 ? 8 : 4), traffic: 60000 };

/** Runs in the page: the same cameras every time, all placed around the spawn. */
function setView(app, view) {
  window.benchCamera ??= app.camera.push('bench', { update: cam => { const v = window.benchView; cam.position.set(...v.eye); cam.lookAt(...v.look); cam.updateMatrixWorld(); } }, { blend: 0, priority: 10000 });
  window.benchView = view;
}

/**
 * Runs in the page: how long whole frames take, JavaScript and drawing together. Without a frame limit the browser hands out
 * new frames before the chip has drawn the old ones, so every frame ends with reading one pixel, which waits for the chip.
 */
function measure(app, ms) {
  return new Promise(done => {
    const gl = app.engine.renderer.getContext(), pixel = new Uint8Array(4), times = [];
    let begin = 0, last = 0, calls = 0, triangles = 0;
    const frame = () => {                                    // asked for after the engine's own frame, so it runs after it
      const bound = gl.getParameter(gl.FRAMEBUFFER_BINDING);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      gl.bindFramebuffer(gl.FRAMEBUFFER, bound);
      const now = performance.now(), s = app.engine.stats();
      if (begin) times.push(now - last); else begin = now;
      last = now;
      calls = Math.max(calls, s.calls);
      triangles = Math.max(triangles, s.triangles);
      if (now - begin < ms || times.length < 10) requestAnimationFrame(frame); else done({ times, calls, triangles, js: s.cpuMs, gpu: s.gpuMs });
    };
    requestAnimationFrame(frame);
  });
}

const tenths = v => Math.round(v * 10) / 10;

function viewsAround([x, y, z, yaw]) {
  const eye = [x, y + 1.62, z], ahead = (name, turn) => ({ name, eye, look: [x - Math.sin(yaw + turn) * 10, y + 1.62, z - Math.cos(yaw + turn) * 10] });
  return [
    ahead('ahead', 0), ahead('left', Math.PI / 2), ahead('behind', Math.PI), ahead('right', -Math.PI / 2),
    { name: 'above', eye: [x + Math.sin(yaw) * 70, y + 50, z + Math.cos(yaw) * 70], look: [x, y, z] },
  ];
}

async function measurePage(server, opts) {
  return play({ server, world: opts.world, size: opts.size, hud: true, uncapped: true }, async ({ app, page, loadMs }) => {
    const chip = await page.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2'), e = gl?.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown'; });
    const views = viewsAround(await app(app => app.store.get('world').spawn)), frames = {};
    for (const q of QUALITIES) {
      await app((app, q) => app.engine.quality.set(q), q);
      await sleep(1500);
      for (const view of views) {
        await app(setView, view);
        await sleep(SETTLE);
        const { times, js, gpu, calls, triangles } = await app(measure, SAMPLE);
        frames[`q${q} ${view.name}`] = { ...percentiles(times), js: tenths(js), gpu: gpu === null ? null : tenths(gpu), calls, triangles };
      }
    }
    return { loadMs, chip, frames };
  });
}

// ── what a person waits for ─────────────────────────────────────────────
const CRYSTAL = 369;                     // teal neon: brighter than any ground
const BLOCKS = 15, CHANGES = 10, EVERY = 100;

/** Runs in the page: looks straight down on one place, and notes when the pixel in the middle becomes another one. */
function watchPlace(app, [x, y, z]) {
  const gl = app.engine.renderer.getContext(), pixel = new Uint8Array(4);
  app.camera.push('bench', { update: cam => { cam.position.set(x + 0.5, y + 7, z + 0.6); cam.lookAt(x + 0.5, y, z + 0.5); cam.updateMatrixWorld(); } }, { blend: 0, priority: 10000 });
  const w = window.benchWatch = { base: null, at: null, armed: false };
  const frame = () => {
    const bound = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);       // waits until the chip has drawn
    gl.bindFramebuffer(gl.FRAMEBUFFER, bound);
    if (w.armed) {
      if (!w.base) w.base = [...pixel];
      else if (Math.abs(pixel[0] - w.base[0]) + Math.abs(pixel[1] - w.base[1]) + Math.abs(pixel[2] - w.base[2]) > 60) { w.at = performance.timeOrigin + performance.now(); w.armed = false; }
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** Places a block again and again in front of two people in the same browser, whose clocks are therefore the same one. */
async function measureBlock(ann, bob) {
  // Four metres beside the arrival point, on the ground, where nobody stands.
  const place = await ann.see(app => {
    const { spawn } = app.store.get('world'), x = Math.floor(spawn[0]) + 4, z = Math.floor(spawn[2]) + 4;
    let y = Math.floor(spawn[1]) + 6;
    while (y > 1 && !app.voxels.get(x, y - 1, z)) y--;
    return [x, y, z];
  }), both = [ann, bob], times = { me: [], friend: [] };
  for (const p of both) await p.see(watchPlace, place);
  await sleep(1500);
  for (let i = 0; i < BLOCKS; i++) {
    for (const p of both) await p.see(() => { Object.assign(window.benchWatch, { base: null, at: null, armed: true }); });
    await sleep(120 + Math.random() * 40);                              // not always at the same moment of a frame
    const from = await ann.see((app, cell) => { const t = performance.timeOrigin + performance.now(); app.voxels.edit(cell); return t; }, [...place, CRYSTAL]);
    const [me, friend] = await Promise.all(both.map(p => p.sees('the block that was placed', () => window.benchWatch.at, { within: 5000 })));
    times.me.push(me - from);
    times.friend.push(friend - from);
    await ann.see((app, cell) => { app.voxels.edit(cell); }, [...place, 0]);
    await sleep(350);
  }
  return { me: percentiles(times.me), friend: percentiles(times.friend), n: BLOCKS };
}

/** What JavaScript holds in this page after tidying up, and what lies on the graphics chip. */
async function heap(person) {
  const cdp = await person.page.context().newCDPSession(person.page);
  try {
    for (let i = 0; i < 3; i++) { await cdp.send('HeapProfiler.collectGarbage'); await sleep(200); }
    const u = await cdp.send('Runtime.getHeapUsage'), { geometries, textures } = await person.see(app => app.engine.renderer.info.memory);
    return { mb: tenths((u.usedSize + (u.embedderHeapUsedSize ?? 0) + (u.backingStorageSize ?? 0)) / 1048576), geometries, textures };
  } finally { await cdp.detach().catch(() => {}); }
}

/** Overglass, nine other worlds or as many as there are, and Overglass again. */
async function measureMemory(ann, stage) {
  await ann.arrives('overglass');
  await sleep(4000);
  const first = await heap(ann), all = stage.truth.all("SELECT slug FROM worlds WHERE owner_id IS NULL AND visibility = 'public' AND slug <> 'overglass' ORDER BY slug").map(w => w.slug), way = [];
  if (!all.length) throw new Error('There is no second world to travel to.');
  for (let i = 0; i < CHANGES; i++) {
    const to = i === CHANGES - 1 ? 'overglass' : all[i % all.length] === way.at(-1) ? 'overglass' : all[i % all.length];
    await ann.see((app, to) => { app.travel.to(to); }, to);
    await ann.arrives(to, 45000);
    way.push(to);
    await sleep(1200);
  }
  await sleep(4000);
  const last = await heap(ann);
  return { first, last, times: Math.round(last.mb / first.mb * 100) / 100, way };
}

/** Runs in the page: places one block after the other in the sky and remembers which of them the server has confirmed, and when they were placed. */
function buildOn(app, { at: [x, y, z], cell, every, frame }) {
  const sent = new Map(), done = [], me = app.players.get(app.store.get('me').id).netId;
  const off = app.net.binary(frame, bytes => { if (bytes.getUint16(2, true) !== me) return; const id = bytes.getUint32(4, true), b = sent.get(id); if (b) { sent.delete(id); done.push(b); } });
  let i = 0;
  const timer = setInterval(() => { const b = [x + i % 24, y, z + Math.floor(i / 24)]; i++; sent.set(app.voxels.edit([...b, cell]), { b, at: Date.now() }); }, every);
  window.benchBuild = () => { clearInterval(timer); if (typeof off === 'function') off(); return done; };
}

/** Somebody builds without a pause while the server ends, once politely and once like in a power cut. */
async function measureLoss(ann, stage, world) {
  const [sx, sy, sz] = world.spawn.map(Math.floor), out = {};
  for (const [i, how] of ['stopped', 'killed'].entries()) {
    await ann.sees('the line to the server', app => app.store.get('online') === true, { within: 30000 });
    await ann.arrives(world.id, 30000);
    await sleep(1500);
    await ann.see(buildOn, { at: [sx - 12, sy + 14 + i * 2, sz - 6], cell: CRYSTAL, every: EVERY, frame: OP.EDITS });
    await sleep(6000);
    const ended = Date.now();
    await stage.server[how === 'stopped' ? 'stop' : 'kill']();
    const placed = await ann.see(() => window.benchBuild()), gone = placed.filter(({ b }) => stage.truth.block(world.id, ...b) !== CRYSTAL);
    if (placed.length < 20) throw new Error(`Only ${placed.length} blocks were confirmed before the server was ${how}, that is too few to say anything.`);
    out[how] = { placed: placed.length, lost: gone.length, lostSeconds: gone.length ? tenths((ended - Math.min(...gone.map(g => g.at))) / 1000) : 0 };
    await stage.server.start();
  }
  return out;
}

/** The parts that need people. Each is tried on its own: what cannot be measured is named and stays empty. */
async function measureLife(opts, wants, wrong) {
  const out = {}, stage = await openStage({ id: 'bench', only: opts.only, size: opts.size, port: opts.port }), clock = async fn => { const t = performance.now(); await fn(); return Math.round(performance.now() - t); };
  const part = async (name, fn) => { if (!wants(name)) return; console.error(`measuring ${name} ...`); try { out[name] = await fn(); } catch (err) { wrong.push(`${name}: ${err.message.split('\n')[0]}`); } };
  try {
    // The data folder is there already, like on every evening but the first.
    await stage.server.stop();
    await stage.server.start();
    const { serverMs, browserMs } = stage.took, start = { serverMs, browserMs };
    let ann;
    const pageMs = await clock(async () => { ann = await stage.person('Ann'); await ann.do('until "PRESS START" 30000'); });
    start.titleMs = serverMs + browserMs + pageMs;
    start.formMs = await clock(() => ann.do('press "PRESS START"', 'until "WHO HAS NEXT" 10000'));
    await sleep(400);
    await ann.write('YOUR NAME', 'Ann');
    start.mirrorMs = await clock(() => ann.do('press PLAY', 'until "STEP THROUGH" 40000'));
    await sleep(1200);
    start.cityMs = await clock(async () => {
      await ann.do('press "STEP THROUGH"');
      await ann.arrives('overglass');
      await ann.sees('the open curtain', () => window.QL_READY === true && !document.querySelector('.is-warping'), { within: 30000 });      // we stand there before it opens
    });
    start.standMs = start.formMs + start.mirrorMs + start.cityMs;
    await part('memory', () => measureMemory(ann, stage));
    if (wants('start') || wants('block') || wants('loss')) {
      await makeWorld(ann, 'Meadow', 'Bench', ms => { start.worldMs = ms; });
      const world = stage.truth.world('Bench');
      if (wants('start')) out.start = start;
      await part('block', async () => {
        await openTheDoors(ann);
        await ann.clear();
        const bob = await stage.person('Bob', { as: true, world: world.slug });
        await bob.arrives(world.id);
        const got = await measureBlock(ann, bob);
        await bob.leaves();
        return got;
      });
      await part('loss', () => measureLoss(ann, stage, world));
    }
  } catch (err) { wrong.push(`${PARTS.filter(p => ['start', 'block', 'memory', 'loss'].includes(p) && wants(p) && !out[p]).join(', ')}: ${err.message.split('\n')[0]}`); } finally { await stage.close(); }
  return out;
}

const change = (now, was) => {
  if (was === undefined || was === null || !was) return '';
  const p = (now - was) / was * 100;
  return Math.abs(p) < 8 ? '  same' : `  ${p > 0 ? '+' : ''}${p.toFixed(0)}%`;
};

function table(result, before) {
  const lines = [], over = [];
  const row = (label, value, was, unit, budget) => {
    const text = `${label.padEnd(22)}${String(value.toLocaleString('en-US')).padStart(11)} ${unit}`.padEnd(42) + change(value, was);
    lines.push(text);
    if (budget !== undefined && value > budget) over.push(`${label}: ${value.toLocaleString('en-US')} ${unit}, budget ${budget.toLocaleString('en-US')}`);
  };
  if (result.startMs !== undefined) row('server start', result.startMs, before?.startMs, 'ms');
  if (result.loadMs !== undefined) row('load to QL_READY', result.loadMs, before?.loadMs, 'ms');
  if (result.frames) lines.push('', `${'view'.padEnd(14)}${'p50 ms'.padStart(9)}${'p95 ms'.padStart(9)}${'p99 ms'.padStart(9)}${'js ms'.padStart(8)}${'gpu ms'.padStart(8)}${'calls'.padStart(8)}${'triangles'.padStart(12)}   p50 compared`);
  for (const [name, f] of Object.entries(result.frames ?? {})) {
    lines.push(`${name.padEnd(14)}${f.p50.toFixed(1).padStart(9)}${f.p95.toFixed(1).padStart(9)}${f.p99.toFixed(1).padStart(9)}${f.js.toFixed(1).padStart(8)}${(f.gpu?.toFixed(1) ?? '?').padStart(8)}${String(f.calls).padStart(8)}${f.triangles.toLocaleString('en-US').padStart(12)} ${change(f.p50, before?.frames?.[name]?.p50)}`);
    if (name.startsWith('q2')) for (const key of ['p50', 'p95', 'calls', 'triangles']) if (f[key] > BUDGET[key]) over.push(`${name}: ${key} ${f[key].toLocaleString('en-US')}, budget ${BUDGET[key].toLocaleString('en-US')}`);
  }
  if (result.crowd) {
    const c = result.crowd, b = before?.crowd;
    lines.push('', `${c.bots} bots for ${c.seconds} s`);
    for (const [name, t] of Object.entries(c.timings).filter(([n]) => /tick/.test(n))) {
      row(`${name} p50`, t.p50, b?.timings?.[name]?.p50, 'ms');
      row(`${name} p95`, t.p95, b?.timings?.[name]?.p95, 'ms', BUDGET.tick(c.bots));
    }
    row('to one client', c.inPerClient, b?.inPerClient, 'B/s', BUDGET.traffic);
    row('round trip p50', c.rtt.p50, b?.rtt?.p50, 'ms');
    row('round trip p95', c.rtt.p95, b?.rtt?.p95, 'ms');
    row('server memory', c.memoryMb, b?.memoryMb, 'MB');
  }
  const { start, block, memory, loss } = result;
  if (start) {
    lines.push('');
    row('to the title', start.titleMs, before?.start?.titleMs, 'ms', LIMIT_MS);
    row('PRESS START to city', start.standMs, before?.start?.standMs, 'ms', LIMIT_MS);
    row('into a new world', start.worldMs, before?.start?.worldMs, 'ms', LIMIT_MS);
  }
  if (block) {
    lines.push('');
    row('block, to me p50', block.me.p50, before?.block?.me.p50, 'ms', 50);
    row('block, to a friend p50', block.friend.p50, before?.block?.friend.p50, 'ms', 150);
  }
  if (memory) lines.push('', `page memory             ${memory.first.mb} MB, after ${memory.way.length} world changes ${memory.last.mb} MB: ${memory.times} times`);
  if (memory?.times >= 1.3) over.push(`page memory: ${memory.times} times the first, budget 1.3`);
  if (loss) {
    lines.push('', `server stopped          ${loss.stopped.lost} of ${loss.stopped.placed} blocks lost`, `server killed           ${loss.killed.lost} of ${loss.killed.placed} blocks lost, the oldest ${loss.killed.lostSeconds} s old`);
    if (loss.stopped.lost) over.push(`blocks lost on a normal stop: ${loss.stopped.lost}, budget 0`);
    if (loss.killed.lostSeconds > 2) over.push(`blocks lost on a kill: up to ${loss.killed.lostSeconds} s old, budget 2 s`);
  }
  lines.push('', over.length ? `Over budget:\n  ${over.join('\n  ')}` : 'Everything that was measured is within the budgets of docs/CONTRACT.md and docs/BENCHMARKS.md.');
  return lines.join('\n');
}

await main('node tools/bench.mjs --name before', SPEC, async opts => {
  if (opts.why) return why(opts);
  const official = !opts.name && !opts.only && opts.world === 'overglass', parts = opts.parts ?? (official ? PARTS : ['frames', 'crowd']);
  for (const p of parts) if (!PARTS.includes(p)) throw new Error(`There is no part "${p}". There are: ${PARTS.join(', ')}`);
  const wants = p => parts.includes(p) && (p !== 'crowd' || opts.bots > 0), wrong = [];
  const file = path.join(TMP, 'bench', `${(opts.name ?? opts.world).replace(/[^\w-]/g, '_')}.json`);
  let before = null;
  try { before = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* the first run has nothing to compare with */ }
  // Only like is compared with like.
  if (before && (before.world !== opts.world || String(before.size) !== String(opts.size))) before = null;
  if (before?.crowd && before.crowd.bots !== opts.bots) before.crowd = null;

  const began = performance.now(), quiet = await listen();
  if (quiet.busy) console.error(`This machine is busy: ${quiet.why}. The run is marked as such.`);
  let result = { at: new Date().toISOString(), world: opts.world, size: opts.size, cpu: os.cpus()[0].model.trim() };
  if (wants('frames') || wants('crowd')) {
    const from = performance.now(), server = await startServer({ only: opts.only, port: opts.port });
    result.startMs = Math.round(performance.now() - from);
    try {
      if (wants('frames')) result = { ...result, ...await measurePage(server, opts) };
      // The browser is gone before the bots come, so they measure the server alone.
      result.crowd = wants('crowd') ? await runBots({ url: server.url, n: opts.bots, world: opts.world, seconds: opts.seconds }) : null;
    } finally { await server.stop(); }
  }
  if (['start', 'block', 'memory', 'loss'].some(wants)) Object.assign(result, await measureLife(opts, wants, wrong));
  result.machine = { ...machine(), chip: result.chip ?? null, ...worse(quiet, await listen()) };
  if (wrong.length) result.wrong = wrong;

  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(result, null, 2)}\n`);
  if (official) saveRun('bench', result);
  console.log(`${opts.world} at ${opts.size.join('x')}${result.chip ? ` on ${result.chip}` : ''}`);
  console.log(before ? `Compared with ${before.at.slice(0, 16).replace('T', ' ')} UTC\n` : 'First run under this name, nothing to compare with yet\n');
  console.log(table(result, before));
  if (result.machine.busy) console.log(`\nTHE MACHINE WAS BUSY: ${result.machine.why}. Do not compare with these numbers, measure again when it is quiet.`);
  if (wrong.length) console.log(`\nNOT MEASURED:\n  ${wrong.join('\n  ')}`);
  console.log(`\nSaved in ${rel(file)}${official ? ' and tests/results/bench.json' : ''}, ${Math.round((performance.now() - began) / 1000)} s`);
  return wrong.length ? 1 : 0;
}, { words: false });
