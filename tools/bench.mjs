// How fast is it, and did it get slower? Fixed cameras at three qualities, the time until the world is on screen,
// and the server with a room full of bots. Takes about a minute. Close other programs first, they share the graphics chip.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { TMP, main, rel, sleep } from './lib-args.mjs';
import { percentiles, runBots } from './lib-bots.mjs';
import { startServer } from './lib-server.mjs';
import { play } from './play.mjs';

const SPEC = {
  name: ['text', null, 'name of the result file (default: the world)'],
  world: ['text', 'overglass', 'slug of the world'],
  only: ['list', null, 'load only these modules'],
  bots: ['number', 30, 'how many bots, 0 skips the server part'],
  seconds: ['number', 12, 'how long the bots play'],
  size: ['size', [1600, 900], 'window size'],
};
const QUALITIES = [1, 2, 3], SETTLE = 500, SAMPLE = 1100;                      // ms per view
// Budgets of docs/CONTRACT.md, for quality 2.
const BUDGET = { p50: 16.6, p95: 22, calls: 450, triangles: 900000, tick: 4, traffic: 60000 };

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
  row('server start', result.startMs, before?.startMs, 'ms');
  row('load to QL_READY', result.loadMs, before?.loadMs, 'ms');
  lines.push('', `${'view'.padEnd(14)}${'p50 ms'.padStart(9)}${'p95 ms'.padStart(9)}${'p99 ms'.padStart(9)}${'js ms'.padStart(8)}${'gpu ms'.padStart(8)}${'calls'.padStart(8)}${'triangles'.padStart(12)}   p50 compared`);
  for (const [name, f] of Object.entries(result.frames)) {
    lines.push(`${name.padEnd(14)}${f.p50.toFixed(1).padStart(9)}${f.p95.toFixed(1).padStart(9)}${f.p99.toFixed(1).padStart(9)}${f.js.toFixed(1).padStart(8)}${(f.gpu?.toFixed(1) ?? '?').padStart(8)}${String(f.calls).padStart(8)}${f.triangles.toLocaleString('en-US').padStart(12)} ${change(f.p50, before?.frames?.[name]?.p50)}`);
    if (name.startsWith('q2')) for (const key of ['p50', 'p95', 'calls', 'triangles']) if (f[key] > BUDGET[key]) over.push(`${name}: ${key} ${f[key].toLocaleString('en-US')}, budget ${BUDGET[key].toLocaleString('en-US')}`);
  }
  if (result.crowd) {
    const c = result.crowd, b = before?.crowd;
    lines.push('', `${c.bots} bots for ${c.seconds} s`);
    for (const [name, t] of Object.entries(c.timings).filter(([n]) => /tick/.test(n))) {
      row(`${name} p50`, t.p50, b?.timings?.[name]?.p50, 'ms');
      row(`${name} p95`, t.p95, b?.timings?.[name]?.p95, 'ms', BUDGET.tick);
    }
    row('to one client', c.inPerClient, b?.inPerClient, 'B/s', BUDGET.traffic);
    row('round trip p50', c.rtt.p50, b?.rtt?.p50, 'ms');
    row('round trip p95', c.rtt.p95, b?.rtt?.p95, 'ms');
    row('server memory', c.memoryMb, b?.memoryMb, 'MB');
  }
  lines.push('', over.length ? `Over budget:\n  ${over.join('\n  ')}` : 'Everything is within the budgets of docs/CONTRACT.md.');
  return lines.join('\n');
}

await main('node tools/bench.mjs --name before', SPEC, async opts => {
  const file = path.join(TMP, 'bench', `${(opts.name ?? opts.world).replace(/[^\w-]/g, '_')}.json`);
  let before = null;
  try { before = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* the first run has nothing to compare with */ }
  // Only like is compared with like.
  if (before && (before.world !== opts.world || String(before.size) !== String(opts.size))) before = null;
  if (before?.crowd && before.crowd.bots !== opts.bots) before.crowd = null;

  const began = performance.now(), server = await startServer({ only: opts.only }), startMs = Math.round(performance.now() - began);
  let result;
  try {
    const page = await measurePage(server, opts);
    // The browser is gone before the bots come, so they measure the server alone.
    const crowd = opts.bots ? await runBots({ url: server.url, n: opts.bots, world: opts.world, seconds: opts.seconds }) : null;
    result = { at: new Date().toISOString(), world: opts.world, size: opts.size, cpu: os.cpus()[0].model.trim(), startMs, ...page, crowd };
  } finally { await server.stop(); }

  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(result, null, 2)}\n`);
  console.log(`${opts.world} at ${opts.size.join('x')} on ${result.chip}`);
  console.log(before ? `Compared with ${before.at.slice(0, 16).replace('T', ' ')} UTC\n` : 'First run under this name, nothing to compare with yet\n');
  console.log(table(result, before));
  console.log(`\nSaved in ${rel(file)}, ${Math.round((performance.now() - began) / 1000)} s`);
});
