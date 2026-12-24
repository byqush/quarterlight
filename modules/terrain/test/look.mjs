// A sample wall of blocks, to be looked at: everything that belongs to the matter of this squad, by day, at dusk and by lamp light.
//
//   node modules/terrain/test/look.mjs                                three sheets in .tmp/look: day.jpg, dusk.jpg, lamp.jpg
//   node modules/terrain/test/look.mjs --light day --rows plants      only one light, only the rows whose name contains the word
//   node modules/terrain/test/look.mjs --blocks snow,sand,wheat       rows of one's own
//   node modules/terrain/test/look.mjs --far                          the reworked blocks as large walls, 1, 10 and 60 m away
//   node modules/terrain/test/look.mjs --shelf                        the pictures of the shelf as well
//
// Every sample is a wall of three by three metres with the same block as the floor before it; plants stand in a bed on the ground they like.
import path from 'node:path';
import fs from 'node:fs';
import { isMain, main, rel, sleep } from '../../../tools/lib-args.mjs';
import { play } from '../../../tools/play.mjs';
import { server } from '../../../tools/testkit.mjs';

const SPEC = {
  out: ['text', '.tmp/look', 'folder for the pictures'],
  light: ['list', ['day', 'dusk', 'lamp'], 'which lights: day (afternoon), noon, dusk, lamp'],
  rows: ['text', null, 'only rows whose title contains this'],
  blocks: ['list', null, 'names of blocks to show instead'],
  far: ['flag', false, 'large walls from 1, 10 and 60 m instead of the samples'],
  shelf: ['flag', false, 'also the pictures of the shelf'],
  port: ['number', 9250, 'port of the private server'],
  quality: ['number', 2, 'picture quality 0 to 3'],
};

/** Everything that is new or was painted again. A name without a block is left out, so that older versions can be compared. */
const ROWS = [
  ['Plants 1', ['grass-tuft', 'grass-tall', 'grass-tall-dry', 'grass-tall-frost', 'fern', 'reeds']],
  ['Plants 2', ['wheat', 'daisies', 'poppies', 'asters', 'lavender', 'sunflowers']],
  ['Plants 3', ['toadstools', 'glowcaps', 'shrub-dead', 'brambles', 'nightbells', 'foxgloves']],
  ['Rooms 1', ['books', 'books-old', 'books-paper', 'wallpaper-rose', 'wallpaper-green', 'wallpaper-night']],
  ['Rooms 2', ['tin-ceiling', 'chalkboard', 'corkboard', 'wicker', 'screen-paper', 'crate']],
  ['Walls 1', ['timber-cream', 'timber-ochre', 'rubble', 'rubble-warm', 'herringbone', 'herringbone-dark']],
  ['Walls 2', ['herringbone-brick', 'mosaic-sea', 'mosaic-ember', 'mosaic-gold', 'path', 'leaf-litter']],
  ['Stage', ['leaded-sunset', 'leaded-sea', 'leaded-lit', 'fans-red', 'fans-night', 'fans-tile']],
  ['Signs', ['star-red', 'star-ink', 'star-cream', 'glass-brick', 'field', 'ember-rock']],
  ['Reworked 1', ['snow', 'snow-old', 'sand', 'sand-red', 'sand-black', 'grass']],
  ['Reworked 2', ['plaster-cream', 'plaster-rose', 'plaster-dusk', 'concrete', 'concrete-dark', 'concrete-warm']],
  ['Reworked 3', ['paint-paper', 'brick-red', 'brick-cream', 'plank-oak', 'steel', 'gold']],
];
const FAR = ['snow', 'sand', 'plaster-cream', 'concrete', 'brick-red', 'plank-oak', 'steel', 'neon-teal'];
const GROUND = { reeds: 'mud', wheat: 'field', 'shrub-dead': 'sand', 'grass-tall-frost': 'snow', 'grass-tall-dry': 'grass-dry', toadstools: 'leaf-litter', glowcaps: 'moss', fern: 'moss', nightbells: 'grass-dusk' };
const LIGHTS = {
  day: { time: 15.4, clouds: 0.25, fogDensity: 0.002 },
  dusk: { time: 18.6, clouds: 0.4, fogDensity: 0.0032 },
  noon: { time: 12.3, clouds: 0.25, fogDensity: 0.002 },
  lamp: { time: 23.5, clouds: 0.3, fogDensity: 0.0032 },
};
const DEFAULTS = { zenith: '#0b1030', horizon: '#ff8a5c', ground: '#1b1530', sun: '#ffb27a', sunPower: 1, ambient: 0.55, fog: '#3a2746', stars: 0.7, wind: [1.2, 0.5] };
const PER_ROW = 6, STEP = 4, FLOOR = 8;

/** Where the samples of a row stand: two columns of rows, all facing -Z, where noon and evening light both reach. */
const place = row => ({ x: row % 2 ? 72 : 20, z: 24 + (row >> 1) * 17 });

/** The camera looks along +Z, so the first sample stands at the largest x. */
const left = (x, i) => x + (PER_ROW - 1 - i) * STEP;

function buildRows(blocks, rows) {
  const cells = [], num = name => blocks.get(`core:${name}`)?.num ?? 0, plant = name => blocks.get(`core:${name}`)?.form === 'plant';
  const box = (x0, y0, z0, x1, y1, z1, c) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) cells.push(x, y, z, c); };
  rows.forEach(([, names], r) => {
    const { x, z } = place(r), bed = names.some(plant);
    box(x - 1, FLOOR, z + (bed ? 3 : 1), x + PER_ROW * STEP - 1, FLOOR + 4, z + (bed ? 3 : 1), num('paint-slate'));
    names.forEach((name, i) => {
      const at = left(x, i);
      if (plant(name)) {
        box(at, FLOOR - 1, z - 2, at + 2, FLOOR - 1, z + 2, num(GROUND[name]) || num('grass'));
        for (let k = 0; k < 15; k++) if (k % 7 !== 3) cells.push(at + k % 3, FLOOR, z - 2 + Math.floor(k / 3), num(name));
      } else if (num(name)) {
        box(at, FLOOR, z, at + 2, FLOOR + 2, z, num(name));
        box(at, FLOOR - 1, z - 3, at + 2, FLOOR - 1, z - 1, num(name));
      }
    });
  });
  return cells;
}
/** Lamps that hang before the samples, for the night. */
function lampCells(blocks, rows, on) {
  const cells = [], lamp = on ? blocks.get('core:lamp-warm').num : 0;
  rows.forEach((_, r) => { const { x, z } = place(r); for (let i = 0; i < PER_ROW; i += 2) cells.push(x + i * STEP + 3, FLOOR + 4, z - 3, lamp); });
  return cells;
}
function buildFar(blocks) {
  const cells = [];
  FAR.forEach((name, i) => { const c = blocks.get(`core:${name}`).num; for (let y = 0; y < 12; y++) for (let x = 0; x < 11; x++) cells.push(20 + i * 11 + x, FLOOR + y, 104, c); });
  return cells;
}

// ── in the page ───────────────────────────────────────────────────────────
function setCamera(app, view) {
  window.lookCamera ??= app.camera.push('look', { update: cam => { const v = window.lookView; cam.position.set(...v.eye); cam.lookAt(...v.look); cam.fov = v.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); } }, { blend: 0, priority: 10000 });
  window.lookView = view;
}
async function setLabels(app, labels) {
  document.getElementById('look-labels')?.remove();
  for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
  const layer = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'look-labels' })), p = new app.engine.THREE.Vector3();
  layer.style.cssText = 'position:fixed;inset:0;z-index:99999;pointer-events:none;font:600 17px Barlow,sans-serif;color:#fff';
  for (const { text, at } of labels) {
    p.set(...at).project(app.engine.camera);
    const tag = layer.appendChild(Object.assign(document.createElement('span'), { textContent: text }));
    tag.style.cssText = `position:absolute;white-space:nowrap;transform:translate(-50%,0);background:#0d1020;padding:1px 7px;left:${(p.x + 1) * 50}%;top:${(1 - p.y) * 50}%`;
  }
}
function setLight(app, env) { window.lookEnv?.(); window.lookEnv = app.engine.env.override('look', env, { priority: 1000, fade: 0 }); }

/** All strips of one light on one page. */
async function sheet(browser, files, target, { columns = 2, width = 1100 } = {}) {
  const page = await browser.newPage({ viewport: { width: columns * width, height: 400 } });
  const html = files.map(f => `<img src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}" style="width:${width}px;display:block">`).join('');
  await page.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${columns},${width}px);background:#0d1020">${html}</body>`);
  await page.screenshot({ path: target, fullPage: true, type: 'jpeg', quality: 86 });
  await page.close();
  for (const f of files) fs.rmSync(f);
  return target;
}

export async function look(opts) {
  const out = path.resolve(opts.out), rows = opts.blocks
    ? Array.from({ length: Math.ceil(opts.blocks.length / PER_ROW) }, (_, i) => [`Row ${i + 1}`, opts.blocks.slice(i * PER_ROW, (i + 1) * PER_ROW)])
    : ROWS.filter(([title]) => !opts.rows || title.toLowerCase().includes(opts.rows.toLowerCase()));
  fs.mkdirSync(out, { recursive: true });
  const s = await server({ only: ['core', 'terrain'], port: opts.port }), made = [];
  try {
    const { kernel } = s, { blocks } = kernel.reg;
    const world = await kernel.worlds.create({ name: 'Sample wall', template: 'core:studio', ownerId: null, size: [4, 2, 4], env: { ...DEFAULTS, ...LIGHTS.day }, visibility: 'public' });
    const room = await kernel.rooms.open(world.id, { keep: true });
    room.edit(opts.far ? buildFar(blocks) : buildRows(blocks, rows));
    await play({ server: s, world: world.slug ?? world.id, hud: false, quality: opts.quality }, async ({ app, page, browser, wait }) => {
      const settled = async () => { await sleep(250); await wait(a => a.voxels._stats().waiting === 0, 30000); await sleep(350); };
      const strip = async (name, clip) => { const file = path.join(out, `~${name}.png`); await page.screenshot({ path: file, clip }); return file; };
      if (opts.shelf) {
        const names = [...new Set(ROWS.flatMap(r => r[1]))].filter(n => blocks.has(`core:${n}`)), nums = names.map(n => [n, blocks.get(`core:${n}`).num]);
        await app((a, list) => {
          const wall = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'look-shelf' }));
          wall.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#0d1020;display:grid;grid-template-columns:repeat(13,1fr);align-content:start;color:#f5ecdd;font:14px Barlow;text-align:center;padding:12px';
          for (const [name, num] of list) wall.append(Object.assign(document.createElement('div'), { innerHTML: `<img width="96" height="96" src="${a.voxels.icon(num)}"><br>${name}` }));
        }, nums);
        await sleep(200);
        made.push(path.join(out, 'shelf.jpg'));
        await page.screenshot({ path: made.at(-1), type: 'jpeg', quality: 88 });
        await app(() => document.getElementById('look-shelf').remove());
      }
      for (const name of opts.light) {
        await app(setLight, { ...DEFAULTS, ...LIGHTS[name] });
        if (!opts.far) room.edit(lampCells(blocks, rows, name === 'lamp'));
        const files = [];
        if (opts.far) {
          for (const [i, block] of FAR.entries()) for (const metres of [1, 10]) {
            await app(setCamera, { eye: [25.5 + i * 11, FLOOR + 3 + metres * 0.12, 104 - metres], look: [25.5 + i * 11 + 0.4 * metres, FLOOR + 3, 104], fov: 60 });
            await settled();
            await app(setLabels, [{ text: `${block}, ${metres} m`, at: [25.5 + i * 11 + 0.4 * metres, FLOOR + 3 - metres * 0.3, 104] }]);
            files.push(await strip(`${name}-${i}-${metres}`, { x: 500, y: 200, width: 600, height: 500 }));
          }
          for (const x of [42, 86]) {
            await app(setCamera, { eye: [x, FLOOR + 5, 44], look: [x, FLOOR + 5, 104], fov: 45 });
            await settled();
            await app(setLabels, []);
            files.push(await strip(`${name}-60-${x}`, { x: 200, y: 200, width: 1200, height: 500 }));
          }
          made.push(await sheet(browser, files, path.join(out, `far-${name}.jpg`), { columns: 4, width: 540 }));
          continue;
        }
        for (const [r, [title, names]] of rows.entries()) {
          const { x, z } = place(r), mid = x + PER_ROW * STEP / 2 - 0.5;
          await app(setCamera, { eye: [mid, FLOOR + 3.8, z - 13.4], look: [mid, FLOOR + 0.8, z], fov: 53 });
          await settled();
          await app(setLabels, names.filter(n => blocks.has(`core:${n}`)).map(n => ({ text: n, at: [left(x, names.indexOf(n)) + 1.5, FLOOR + (names.some(m => blocks.get(`core:${m}`)?.form === 'plant') ? 2.3 : 3.75), z] })));
          files.push(await strip(`${name}-${r}-${title.replace(/\W/g, '')}`, { x: 0, y: 190, width: 1600, height: 520 }));
        }
        made.push(await sheet(browser, files, path.join(out, `${name}.jpg`), rows.length < 3 ? { columns: 1, width: 1600 } : {}));
      }
    });
  } finally { await s.stop(); }
  return made;
}

if (isMain(import.meta.url)) await main('node modules/terrain/test/look.mjs [--light day,dusk,lamp] [--rows plants] [--far] [--shelf]', SPEC, async opts => { for (const f of await look(opts)) console.log(rel(f)); });
