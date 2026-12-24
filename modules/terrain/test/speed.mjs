// How expensive are the blocks? One private server, one hidden browser, the same five views as tools/bench.mjs, and only what blocks cost:
//   draw calls and triangles in the picture and in the shadow map, JavaScript per frame, time per chunk in the workers,
//   how long the city takes to stand there, and how long it takes from placing a block until its pixels have changed.
//
//   node modules/terrain/test/speed.mjs                                   the kernel as it is
//   node modules/terrain/test/speed.mjs --base .tmp/W01.4/base            compares with other versions of the kernel files, in turn, within one run
//   node modules/terrain/test/speed.mjs --look .tmp/W01.4/look            also saves a picture of every view per version
//   node modules/terrain/test/speed.mjs --only-counts                     calls and triangles alone, which do not depend on the neighbours
//
// --base and --with take a folder that holds some of voxels*.js, voxel.js and blocks.js: the page gets those files instead of the ones in the project.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, TMP, isMain, main, sleep } from '../../../tools/lib-args.mjs';
import { openBrowser, openPlayer } from '../../../tools/lib-browser.mjs';
import { server as startKit } from '../../../tools/testkit.mjs';

const SPEC = {
  base: ['text', null, 'folder with older kernel files to compare with'],
  with: ['text', null, 'folder with newer kernel files to try instead of those of the project'],
  only: ['list', ['core', 'terrain'], 'modules to load'],
  world: ['text', 'overglass', 'slug of the world'],
  quality: ['number', 2, 'picture quality 0 to 3'],
  rounds: ['number', 1, 'how often each version gets its turn'],
  size: ['size', [1600, 900], 'window size'],
  look: ['text', null, 'folder for a picture of every view'],
  onlyCounts: ['flag', false, 'leave out everything that needs a quiet machine'],
  port: ['number', 9240, 'port of the private server'],
  name: ['text', 'speed', 'name of the result file in .tmp/bench'],
};
const OWN = /^(voxels[\w-]*|voxel|blocks)\.js$/;

/** A browser whose pages get some kernel files from another folder. A page asks for them with the version in front: /v/<version>/client/kernel/... */
export function patched(browser, folder) {
  if (!folder) return browser;
  const dir = path.resolve(ROOT, folder), files = new Map(fs.readdirSync(dir).filter(f => OWN.test(f)).map(f => [f, fs.readFileSync(path.join(dir, f), 'utf8')]));
  return {
    async newContext(opts) {
      const context = await browser.newContext(opts);
      await context.route(/^https?:\/\/[^/]+\/(v\/[^/]+\/)?(client\/kernel|shared)\/(voxel[\w-]*|blocks)\.js(\?.*)?$/, async route => {
        const body = files.get(new URL(route.request().url()).pathname.split('/').at(-1));
        if (body === undefined) await route.continue(); else await route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body });
      });
      return context;
    },
  };
}

/** The five cameras of tools/bench.mjs, a little higher, so that nobody looks out of the head of the own figure. */
export function viewsAround([x, y, z, yaw]) {
  const up = y + 3.4, eye = [x, up, z], ahead = (name, turn) => ({ name, eye, look: [x - Math.sin(yaw + turn) * 10, up - 0.6, z - Math.cos(yaw + turn) * 10] });
  return [
    { name: 'city', eye: [x + Math.sin(yaw) * 70, y + 50, z + Math.cos(yaw) * 70], look: [x, y, z] },
    ahead('ahead', 0), ahead('left', Math.PI / 2), ahead('behind', Math.PI), ahead('right', -Math.PI / 2),
  ];
}

// ── what runs in the page ─────────────────────────────────────────────────
export function setView(app, view) {
  window.benchCamera ??= app.camera.push('bench', { update: cam => { const v = window.benchView; cam.position.set(...v.eye); cam.lookAt(...v.look); cam.updateMatrixWorld(); } }, { blend: 0, priority: 10000 });
  window.benchView = view;
}

/** Counts what blocks draw, per picture and per shadow map, by looking over the shoulder of three.js. */
export function countBlocks(app) {
  const r = app.engine.renderer, draw = r.renderBufferDirect, root = app.engine.scene.getObjectByName('voxels');
  const sum = { solid: 0, clear: 0, shadow: 0, solidTris: 0, clearTris: 0, shadowTris: 0, ranges: 0, allCalls: 0 };
  let frames = 0, shadows = 0, pictures = 0;
  const render = r.render;
  r.render = function (scene, camera) { if (scene === app.engine.scene) pictures++; render.call(r, scene, camera); };
  return new Promise(done => {
    r.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
      const before = r.info.render.triangles;
      draw.call(r, camera, scene, geometry, material, object, group);
      sum.allCalls++;
      if (object.parent !== root) return;
      const kind = scene === null ? 'shadow' : material.transparent ? 'clear' : 'solid';
      sum[kind]++;
      sum[`${kind}Tris`] += r.info.render.triangles - before;
      if (object.isBatchedMesh && kind !== 'shadow') sum.ranges += object._multiDrawCount;
    };
    const shadow = app.engine.renderer.shadowMap, was = shadow.render;
    shadow.render = function (lights, scene, camera) { if (lights.some(l => l.castShadow && (l.shadow.autoUpdate || l.shadow.needsUpdate))) shadows++; was.call(shadow, lights, scene, camera); };
    const frame = () => {
      if (frames++ < 12) { requestAnimationFrame(frame); return; }
      r.renderBufferDirect = draw;
      shadow.render = was;
      r.render = render;
      const n = pictures, per = (v, k) => (k ? Math.round(v / k) : 0);
      done({
        solid: per(sum.solid, n), clear: per(sum.clear, n), shadow: per(sum.shadow, shadows), calls: per(sum.solid, n) + per(sum.clear, n) + per(sum.shadow, shadows),
        triangles: per(sum.solidTris + sum.clearTris, n), shadowTriangles: per(sum.shadowTris, shadows), ranges: per(sum.ranges, n), all: per(sum.allCalls, n),
      });
    };
    requestAnimationFrame(frame);
  });
}

/**
 * JavaScript of the blocks per frame. Drawing: the same view with and without the group of the blocks, changing every other frame,
 * so that a busy neighbour hurts both sides alike. Updating: the builder's own stopwatch, where the version has one.
 */
export function costOfBlocks(app, frames) {
  const r = app.engine.renderer, render = r.render, root = app.engine.scene.getObjectByName('voxels'), gl = r.getContext(), pixel = new Uint8Array(4);
  const spent = [[], []], update = [], whole = [];
  let n = 0, now = 0, last = 0;
  const middle = list => list.sort((a, b) => a - b)[list.length >> 1] ?? 0;
  return new Promise(done => {
    r.render = function (scene, camera) { const t = performance.now(); render.call(r, scene, camera); if (scene === app.engine.scene) now += performance.now() - t; };
    const frame = () => {
      const bound = gl.getParameter(gl.FRAMEBUFFER_BINDING);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);         // waits for the chip, so nothing piles up
      gl.bindFramebuffer(gl.FRAMEBUFFER, bound);
      const at = performance.now(), hidden = (n >> 2) & 1;
      if (n > 7 && (n & 3) > 1) { spent[hidden].push(now); if (!hidden) whole.push(at - last); }      // the first frames after a change do not count
      update.push(app.voxels._stats().frameMs ?? 0);
      now = 0; last = at; n++;
      root.visible = !((n >> 2) & 1);
      if (n < frames) { requestAnimationFrame(frame); return; }
      root.visible = true;
      r.render = render;
      const seen = middle(spent[0]), rest = middle(spent[1]);
      done({ draw: seen - rest, update: middle(update), others: rest, frame: middle(whole) });
    };
    requestAnimationFrame(frame);
  });
}

/** Puts a glowing block in front of the camera, again and again, and waits until the pixel in the middle has changed. The server never hears of it. */
export async function placeToSeen(app, { at, times }) {
  const { voxels, engine, net } = app, gl = engine.renderer.getContext(), send = net.sendBinary, seen = [], pixel = new Uint8Array(4);
  const read = () => {
    const bound = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    gl.bindFramebuffer(gl.FRAMEBUFFER, bound);
    return [pixel[0], pixel[1], pixel[2]];
  };
  const next = () => new Promise(requestAnimationFrame), nap = ms => new Promise(go => setTimeout(go, ms));
  net.sendBinary = () => {};
  try {
    for (let i = 0; i < times; i++) {
      const cell = i % 2 ? 0 : i % 4 ? 375 : 360;                       // a white or a rose tube, or nothing
      await next();
      const before = read(), t = performance.now();
      voxels.edit([...at, cell]);
      let ms = -1;
      while (performance.now() - t < 3000) {
        await next();
        const p = read();
        if (Math.abs(p[0] - before[0]) + Math.abs(p[1] - before[1]) + Math.abs(p[2] - before[2]) > 60) { ms = performance.now() - t; break; }
      }
      seen.push(ms);
      await nap(120);
    }
    voxels.edit([...at, 0]);
    await nap(200);
  } finally { net.sendBinary = send; }
  return seen;
}

/** Leaves for a small world and comes back. ground: from the first word of the server until the picture opens. whole: until every chunk in view stands there. */
export async function comeBack(app, { away, home }) {
  const { voxels, travel } = app, nap = ms => new Promise(go => setTimeout(go, ms)), quiet = async () => { while (travel.busy || voxels._stats().waiting > 0) await nap(4); };
  await travel.to(away);
  await quiet();
  await nap(300);
  const enter = voxels._enter, chunk = voxels._chunk;
  let entered = 0, unpack = 0;
  voxels._enter = w => { entered = performance.now(); enter(w); };
  voxels._chunk = c => { const t = performance.now(); chunk(c); unpack += performance.now() - t; };
  try {
    await travel.to(home);
    const ground = performance.now() - entered;
    await quiet();
    return { ground, whole: performance.now() - entered, unpack };
  } finally { voxels._enter = enter; voxels._chunk = chunk; }
}

// ── the run ───────────────────────────────────────────────────────────────
const middle = list => { const a = list.filter(v => v >= 0).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : -1; };

/** Everything about one version, in a browser context of its own. */
async function measure(browser, server, away, folder, opts, label) {
  const player = await openPlayer(patched(browser, folder), server, { world: opts.world, size: opts.size, quality: opts.quality, hud: false });
  try {
    const { app, shot } = player, out = { load: player.loadMs, views: {} };
    const spawn = await app(app => app.store.get('world').spawn), views = viewsAround(spawn);
    await player.wait(app => app.voxels._stats().waiting === 0, 30000);
    const s = await app(app => app.voxels._stats());
    out.jobs = s.jobs; out.mesh = s.meshMs / s.jobs; out.light = s.lightMs / s.jobs; out.worstMesh = s.worstMesh; out.worstLight = s.worstLight; out.memory = s.memory ?? null;
    for (const view of views) {
      await app(setView, view);
      await player.wait(app => app.voxels._stats().waiting === 0, 15000);
      await sleep(400);
      const v = out.views[view.name] = await app(countBlocks);
      if (!opts.onlyCounts) Object.assign(v, await app(costOfBlocks, 160));
      if (opts.look) await shot(path.resolve(ROOT, opts.look, `${label}-${view.name}.png`));
    }
    if (!opts.onlyCounts) {
      // Beside the arrival point, and in the middle of the city, where hundreds of lamps are near.
      const [x, y, z, yaw] = spawn;
      out.seen = [];
      for (const far of [6, 70]) {
        const px = Math.floor(x - Math.sin(yaw) * far), pz = Math.floor(z - Math.cos(yaw) * far), block = [px, Math.floor(y + 3), pz], centre = block.map(v => v + 0.5);
        await app(setView, { eye: [centre[0] + Math.sin(yaw) * 5 + 0.4, centre[1] + 1.2, centre[2] + Math.cos(yaw) * 5 + 0.3], look: centre });
        await sleep(500);
        out.seen.push(await app(placeToSeen, { at: block, times: 16 }));
      }
      await app(() => { window.benchCamera(); window.benchCamera = null; });
      out.arrive = [];
      for (let i = 0; i < 3; i++) out.arrive.push(await app(comeBack, { away, home: opts.world }));
      if (player.errors.length) throw new Error(player.errors.join('\n'));
    }
    return out;
  } finally { await player.close(); }
}

const num = (v, digits = 1) => (v === null || v === undefined || Number.isNaN(v) ? '?' : v.toFixed(digits));

/** One line per number, versions side by side. */
export function table(results) {
  const names = Object.keys(results), lines = [], cell = v => String(v).padStart(14);
  const row = (label, pick) => lines.push(label.padEnd(48) + names.map(n => cell(pick(results[n]))).join(''));
  lines.push(' '.repeat(48) + names.map(cell).join(''));
  const each = (runs, pick) => { const v = runs.map(pick).filter(x => x !== undefined && x !== null); return v.length ? Math.min(...v) : undefined; };       // noise only ever adds
  for (const view of Object.keys(Object.values(results)[0][0].views)) {
    const of = key => runs => each(runs, r => r.views[view][key]);
    row(`${view}: calls, picture + shadow`, r => `${of('solid')(r)}+${of('clear')(r)}+${of('shadow')(r)}=${of('calls')(r)}`);
    row(`${view}: triangles, picture`, r => of('triangles')(r).toLocaleString('en-US'));
    row(`${view}: triangles, shadow`, r => of('shadowTriangles')(r).toLocaleString('en-US'));
    if (of('draw')(Object.values(results)[0]) === undefined) continue;
    row(`${view}: js to draw blocks, ms`, r => num(of('draw')(r), 2));
    row(`${view}: js to update blocks, ms`, r => num(of('update')(r), 3));
    row(`${view}: whole frame, ms`, r => num(of('frame')(r)));
  }
  row('load to QL_READY, ms', r => num(each(r, x => x.load), 0));
  row('per job: mesh, ms', r => num(each(r, x => x.mesh), 2));
  row('per job: light, ms', r => num(each(r, x => x.light), 2));
  row('jobs until the city stood', r => num(each(r, x => x.jobs), 0));
  if (Object.values(results)[0][0].seen) {
    for (const [i, where] of ['', ', middle of the city'].entries()) {
      row(`block to screen${where}, median ms`, r => num(middle(r.flatMap(x => x.seen[i]))));
      row(`block to screen${where}, worst ms`, r => num(Math.max(...r.flatMap(x => x.seen[i]))));
    }
    row('never seen within 3 s', r => r.flatMap(x => x.seen.flat()).filter(v => v < 0).length);
    row('arrival until the picture opens, ms', r => num(middle(r.flatMap(x => x.arrive.map(a => a.ground))), 0));
    row('arrival until all is there, ms', r => num(middle(r.flatMap(x => x.arrive.map(a => a.whole))), 0));
    row('unpacking chunks on the page, ms', r => num(middle(r.flatMap(x => x.arrive.map(a => a.unpack))), 0));
  }
  return lines.join('\n');
}

if (isMain(import.meta.url)) await main('node modules/terrain/test/speed.mjs --base .tmp/W01.4/base', SPEC, async opts => {
  const versions = opts.base ? { before: opts.base, now: opts.with } : { now: opts.with }, results = {};
  const server = await startKit({ only: opts.only, port: opts.port });
  let browser = null;
  try {
    const away = (await server.kernel.worlds.create({ name: 'Next door', template: 'core:studio', ownerId: null, visibility: 'public' })).id;
    browser = await openBrowser({ uncapped: true });
    for (let round = 0; round < opts.rounds; round++) for (const [name, folder] of Object.entries(versions)) (results[name] ??= []).push(await measure(browser, server, away, folder, opts, name));
  } finally {
    await browser?.close().catch(() => {});
    await server.stop();
  }
  const file = path.join(TMP, 'bench', `${opts.name.replace(/[^\w.-]/g, '_')}.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(results, null, 2));
  console.log(table(results));
});
