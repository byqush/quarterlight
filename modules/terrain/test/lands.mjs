// The lands as a newcomer sees them: every template from its arrival place, at noon and at dusk, and what judges stumbled over close up.
//
//   node modules/terrain/test/lands.mjs                               one sheet per light in .tmp/lands
//   node modules/terrain/test/lands.mjs --base .tmp/L01/cure/base     older kernel files beside the ones of the project, left and right
//   node modules/terrain/test/lands.mjs --only meadow,glass           only these views
//
// --base and --with take a folder with some of voxels*.js, as speed.mjs does.
import fs from 'node:fs';
import path from 'node:path';
import { isMain, main, rel, sleep } from '../../../tools/lib-args.mjs';
import { openBrowser, openPlayer } from '../../../tools/lib-browser.mjs';
import { server as startKit } from '../../../tools/testkit.mjs';
import { patched, setView } from './speed.mjs';

const SPEC = {
  out: ['text', '.tmp/lands', 'folder for the sheets'],
  base: ['text', null, 'folder with older kernel files to compare with'],
  with: ['text', null, 'folder with newer kernel files to try instead of those of the project'],
  only: ['list', null, 'names of views: studio, meadow, islands, harbour, canyon, snow, desert, void, country, hill, cliff, glass, pane, walls, walls2, plaster, rock'],
  light: ['list', ['noon', 'dusk'], 'which lights'],
  quality: ['number', 2, 'picture quality 0 to 3'],
  width: ['number', 800, 'width of one picture on the sheet'],
  port: ['number', 9242, 'port of the private server'],
};
const LIGHTS = { noon: { time: 12.5 }, dusk: { time: 18.6 }, day: { time: 15.4 }, night: { time: 23 } };
const LANDS = ['core:studio', 'core:meadow', 'core:islands', 'core:harbour', 'core:canyon', 'core:snow', 'core:desert', 'core:void', 'terrain:country'];
const WALLS = ['plaster-cream', 'concrete', 'paint-bone', 'brick-red', 'plank-oak', 'stone', 'redrock', 'marble-white'];
const FLOOR = 8;

/** A house front with nine panes of glass beside nine holes, and a row of walls, 16 metres wide and 12 high. */
function sampleCells(blocks) {
  const cells = [], num = name => blocks.get(`core:${name}`).num;
  const box = (x0, y0, z0, x1, y1, z1, c) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) cells.push(x, y, z, c); };
  box(30, FLOOR, 40, 50, FLOOR + 6, 40, num('plaster-dusk'));
  for (const [x, name] of [[32, null], [37, 'glass'], [42, 'glass-rose'], [46, 'glass-frost']]) box(x, FLOOR + 2, 40, x + 2, FLOOR + 4, 40, name ? num(name) : 0);
  WALLS.forEach((name, i) => box(i % 4 * 26 + 10, FLOOR, i < 4 ? 80 : 112, i % 4 * 26 + 34, FLOOR + 13, i < 4 ? 80 : 112, num(name)));
  return cells;
}

const eyeAt = ([x, y, z, yaw = 0], up = 1.7, turn = 0, drop = 1) => ({ eye: [x, y + up, z], look: [x - Math.sin(yaw + turn) * 10, y + up - drop, z - Math.cos(yaw + turn) * 10] });

/** name -> { world, view }. The last ones stand where something was wrong. */
function viewsOf(worlds) {
  const views = {};
  for (const [name, w] of Object.entries(worlds)) if (name !== 'sample') views[name] = { world: w, view: null };            // the camera of the game itself
  if (worlds.meadow) views.hill = { world: worlds.meadow, view: eyeAt(worlds.meadow.spawn, 3, Math.PI * 0.6, 0.6) };
  if (worlds.canyon) views.cliff = { world: worlds.canyon, view: eyeAt(worlds.canyon.spawn, 3, Math.PI * 0.75, 0) };
  if (worlds.sample) {
    views.glass = { world: worlds.sample, view: { eye: [40.5, FLOOR + 3, 30], look: [40.5, FLOOR + 3, 40] } };
    views.pane = { world: worlds.sample, view: { eye: [37, FLOOR + 3, 36], look: [38.5, FLOOR + 3.4, 40] } };
    views.walls = { world: worlds.sample, view: { eye: [60, FLOOR + 6, 48], look: [60, FLOOR + 6, 80] } };
    views.walls2 = { world: worlds.sample, view: { eye: [60, FLOOR + 6, 84], look: [60, FLOOR + 6, 112] } };
    views.plaster = { world: worlds.sample, view: { eye: [22, FLOOR + 3, 70], look: [25, FLOOR + 5, 80] } };
    views.rock = { world: worlds.sample, view: { eye: [74, FLOOR + 3, 103], look: [76, FLOOR + 5, 112] } };
  }
  return views;
}

async function picture(browser, server, folder, views, opts, label) {
  const first = Object.values(views)[0].world, player = await openPlayer(patched(browser, folder), server, { world: first.slug ?? first.id, size: [1600, 900], quality: opts.quality, hud: false });
  const made = {};
  try {
    let here = first.id;
    for (const [name, { world, view }] of Object.entries(views)) {
      if (world.id !== here) { await player.app((app, id) => app.travel.to(id), world.id); await player.wait(app => !app.travel.busy, 40000); here = world.id; }
      await player.app(() => { window.benchCamera?.(); window.benchCamera = null; });      // travelling takes foreign cameras away without a word
      if (view) await player.app(setView, view);
      for (const light of opts.light) {
        await player.app((app, env) => { window.landEnv?.(); window.landEnv = app.engine.env.override('lands', env, { priority: 1000, fade: 0 }); }, LIGHTS[light]);
        await sleep(300);
        // A wide land on a busy machine is never quite done in the distance. The picture is good enough then.
        await player.wait(app => app.voxels._stats().waiting === 0, 15000).catch(() => {});
        await sleep(500);
        const file = path.join(opts.out, `~${label}-${name}-${light}.jpg`);
        await player.page.screenshot({ path: file, type: 'jpeg', quality: 88 });
        (made[light] ??= {})[name] = file;
      }
    }
    if (player.errors.length) throw new Error(player.errors.join('\n'));
  } finally { await player.close(); }
  return made;
}

/** One row per view, one column per version. */
async function sheet(browser, runs, light, opts) {
  const names = Object.keys(runs[0].made[light]), w = opts.width, page = await browser.newPage({ viewport: { width: runs.length * w * (runs.length > 1 ? 1 : 2), height: 400 } });
  const cell = (file, text) => `<figure style="margin:0;position:relative"><img src="data:image/jpeg;base64,${fs.readFileSync(file).toString('base64')}" style="width:${w}px;display:block"><figcaption style="position:absolute;left:6px;top:6px;background:#0d1020;color:#fff;font:600 16px sans-serif;padding:1px 7px">${text}</figcaption></figure>`;
  await page.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${runs.length > 1 ? runs.length : 2},${w}px);gap:2px;background:#0d1020">${names.flatMap(n => runs.map(r => cell(r.made[light][n], `${n}, ${r.label}`))).join('')}</body>`);
  const target = path.join(opts.out, `${light}.jpg`);
  await page.screenshot({ path: target, fullPage: true, type: 'jpeg', quality: 85 });
  await page.close();
  return target;
}

export async function lands(options) {
  const opts = { ...options, out: path.resolve(options.out) }, wanted = name => !opts.only || opts.only.includes(name);
  fs.mkdirSync(opts.out, { recursive: true });
  const server = await startKit({ only: ['core', 'terrain'], port: opts.port });
  let browser = null;
  try {
    const { kernel } = server, worlds = {};
    for (const template of LANDS) {
      const name = template.split(':')[1];
      if (!wanted(name) && !(name === 'meadow' && wanted('hill')) && !(name === 'canyon' && wanted('cliff'))) continue;
      worlds[name] = await kernel.worlds.create({ name: `Land ${name}`, template, seed: 7, ownerId: null, visibility: 'public' });
    }
    if (['glass', 'pane', 'walls', 'walls2', 'plaster', 'rock'].some(wanted)) {
      worlds.sample = await kernel.worlds.create({ name: 'Sample front', template: 'core:studio', ownerId: null, size: [4, 2, 4], visibility: 'public' });
      const room = await kernel.rooms.open(worlds.sample.id, { keep: true });
      room.edit(sampleCells(kernel.reg.blocks));
    }
    for (const [name, w] of Object.entries(worlds)) { const s = kernel.worlds.get?.(w.id)?.spawn ?? w.spawn; worlds[name] = { id: w.id, slug: w.slug, spawn: Array.isArray(s) ? s : [s.x, s.y, s.z, s.yaw] }; }
    const views = Object.fromEntries(Object.entries(viewsOf(worlds)).filter(([name]) => wanted(name)));
    browser = await openBrowser({});
    const runs = [];
    for (const [label, folder] of opts.base ? [['before', opts.base], ['now', opts.with]] : [['now', opts.with]]) runs.push({ label, made: await picture(browser, server, folder, views, opts, label) });
    const sheets = [];
    for (const light of opts.light) sheets.push(await sheet(browser, runs, light, opts));
    return sheets;
  } finally {
    await browser?.close().catch(() => {});
    await server.stop();
  }
}

if (isMain(import.meta.url)) await main('node modules/terrain/test/lands.mjs [--base folder] [--only meadow,glass] [--light noon,dusk]', SPEC, async opts => { for (const f of await lands(opts)) console.log(rel(f)); });
