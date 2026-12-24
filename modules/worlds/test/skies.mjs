// Every land of the maker under every sky that can be chosen, at a place without a single lamp: is the ground there to be seen, and the own figure on it?
//
//   node modules/worlds/test/skies.mjs .tmp/x                          all skies: a page of pictures and a table of brightness
//   node modules/worlds/test/skies.mjs .tmp/x --skies midnight,rain    only these. 'own' is the light a land is made with
//   node modules/worlds/test/skies.mjs .tmp/x --lands meadow,snow
//
// The numbers are the brightness (0 to 100, as the eye sees it) of the lower half of the picture: the tenth darkest, the middle, and how far light and dark
// parts are apart. A picture whose middle is below 10 looks switched off; the note beside the number says so.
import { MOODS } from '../shared/moods.js';
import fs from 'node:fs';
import path from 'node:path';
import { play } from '../../../tools/play.mjs';
import { server } from '../../../tools/testkit.mjs';

const args = process.argv.slice(2), value = name => { const i = args.indexOf(`--${name}`); return i < 0 ? null : args[i + 1].split(','); };
const out = args[0] && !args[0].startsWith('--') ? args[0] : '.tmp/skies', W = 240, H = 135, DARK = 10;

/** Finds open ground under a free sky, away from every lamp. */
const darkSpot = app => {
  const w = app.voxels.world, [sx, , sz] = w.size, s = app.store.get('world').spawn, light = [0, 0, 0, 0];
  let best = null;
  for (let x = 8; x < sx - 8; x += 3) for (let z = 8; z < sz - 8; z += 3) {
    const far = Math.hypot(x - s[0], z - s[2]), y = w.top(x, z);
    if (far > 90 || y < 2 || !w.solid(x, y - 1, z) || w.get(x, y, z)) continue;
    app.voxels.light(x, y + 1, z, light);
    if (light[3] < 0.95) continue;
    const lamp = Math.max(light[0], light[1], light[2]);
    let flat = 0;
    for (const [dx, dz] of [[4, 0], [-4, 0], [0, 4], [0, -4], [0, 8], [0, 12]]) flat += Math.min(3, Math.abs(w.top(x + dx, z + dz) - y));
    const cost = lamp * 200 + flat * 3 + Math.abs(far - 45) * 0.1;
    if (!best || cost < best.cost) best = { cost, x: x + 0.5, y, z: z + 0.5, lamp };
  }
  return best;
};

/** Puts the skies over the land one after the other. Returns their numbers and a strip of pictures. */
const look = async (app, { ids, own, W, H }) => {
  const { engine } = app, all = [{ id: 'own', title: 'Its own light', env: own }, ...moods(app)], sheet = Object.assign(document.createElement('canvas'), { width: W * ids.length, height: H }), pen = sheet.getContext('2d', { willReadFrequently: true });
  const wait = ms => new Promise(r => { setTimeout(r, ms); }), rows = [];
  function moods(a) { const skies = a.tryUse('atmos')?.skies?.() ?? []; return [...window.worldsMoods, ...skies]; }
  for (const [i, id] of ids.entries()) {
    const sky = all.find(m => m.id === id), off = sky.id === 'own' ? () => {} : engine.env.override('skies.look', { cycle: 0, ...sky.env }, { priority: 90, fade: 0 });
    await wait(700);
    await new Promise(done => { const stop = engine.pass({ id: 'skies.look', order: 950, render() { stop(); pen.drawImage(engine.canvas, i * W, 0, W, H); done(); } }); });
    const { data } = pen.getImageData(i * W, H / 2, W, H / 2), v = [];
    for (let p = 0; p < data.length; p += 4) v.push((data[p] * 0.2126 + data[p + 1] * 0.7152 + data[p + 2] * 0.0722) / 2.55);
    v.sort((a, b) => a - b);
    const at = q => Math.round(v[Math.floor(v.length * q)] * 10) / 10;
    rows.push({ id, low: at(0.1), mid: at(0.5), apart: Math.round((at(0.9) - at(0.1)) * 10) / 10 });
    off();
  }
  return { rows, strip: sheet.toDataURL('image/jpeg', 0.82) };
};

const s = await server({ only: ['core', 'terrain', 'atmos', 'worlds'] });
await play({ server: s, world: 'overglass', size: [960, 540], quality: 2, hud: false, mute: true, timeout: 60000 }, async ({ app }) => {
  const { templates, moods } = await app(async (a, own) => {
    window.worldsMoods = own;
    return { templates: (await a.net.request('worlds.templates', {})).templates.map(t => t.id), moods: [...window.worldsMoods, ...(a.tryUse('atmos')?.skies?.() ?? [])].map(m => m.id) };
  }, MOODS);
  const ids = value('skies') ?? ['own', ...moods], lands = templates.filter(t => !value('lands') || value('lands').some(l => t.endsWith(l))), table = {}, strips = [];
  for (const land of lands) {
    const own = await app(async (a, template) => {
      const { card } = await a.net.request('worlds.create', { name: `Land ${template.split(':')[1]}`, template, seed: 7 }, { timeout: 60000 });
      await a.travel.to(card.id);
      return a.store.get('world').env;
    }, land);
    await app(async a => { for (let i = 0; i < 100 && !a.voxels.ready; i++) await new Promise(r => { setTimeout(r, 100); }); await new Promise(r => { setTimeout(r, 1500); }); });
    const spot = await app(darkSpot), me = await app(a => [a.store.get('me').id, a.store.get('world').id]);
    await s.kernel.rooms.send(me[0], me[1], { at: [spot.x, spot.y, spot.z, Math.PI] });
    await app(() => new Promise(r => { setTimeout(r, 1200); }));
    const { rows, strip } = await app(look, { ids, own, W, H });
    const at = await app(a => { const { x, y, z } = a.player, l = a.voxels.light(Math.floor(x), Math.floor(y) + 1, Math.floor(z)); return { x, y, z, lamp: Math.max(l[0], l[1], l[2]), sky: l[3] }; });
    table[land] = { rows };
    console.log(`${land}: wanted ${spot.x} ${spot.y} ${spot.z} (lamp ${spot.lamp.toFixed(3)}), stood at ${at.x.toFixed(1)} ${at.y.toFixed(1)} ${at.z.toFixed(1)}, lamp ${at.lamp.toFixed(3)}, sky ${at.sky.toFixed(2)}`);
    strips.push(strip);
  }
  const page64 = await app(async (a, { strips, W, H, n }) => {
    const sheet = Object.assign(document.createElement('canvas'), { width: W * n, height: H * strips.length }), pen = sheet.getContext('2d');
    for (const [i, src] of strips.entries()) { const img = new Image(); img.src = src; await img.decode(); pen.drawImage(img, 0, i * H); }
    return sheet.toDataURL('image/jpeg', 0.84);
  }, { strips, W, H, n: ids.length });
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'skies.jpg'), Buffer.from(page64.split(',')[1], 'base64'));
  console.log(`middle brightness of the ground (tenth darkest / apart), pictures: ${path.join(out, 'skies.jpg')}, columns: ${ids.join(', ')}`);
  console.log(['sky'.padEnd(18), ...lands.map(l => l.split(':')[1].padEnd(15))].join(''));
  for (const [i, id] of ids.entries()) console.log([id.replace('atmos:', '').padEnd(18), ...lands.map(l => { const r = table[l].rows[i]; return `${r.mid}${r.mid < DARK ? '!' : ''} (${r.low}/${r.apart})`.padEnd(15); })].join(''));
}).finally(() => s.stop());
