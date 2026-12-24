// Takes the reference pictures of the image pipeline and counts what is drawn into them, always from the same places.
//
//   node modules/atmos/test/picture.mjs .tmp/x                                 every view, one sheet
//   node modules/atmos/test/picture.mjs .tmp/x --views terrace,neon            only these
//   node modules/atmos/test/picture.mjs .tmp/x --engine .tmp/copy              with the kernel files of another folder in place of the real ones
//   node modules/atmos/test/picture.mjs .tmp/x --count                         counts calls into the shadow map: standing, turning, walking
//   node modules/atmos/test/picture.mjs --compare .tmp/before .tmp/after       how far two folders of pictures are apart
import fs from 'node:fs';
import path from 'node:path';
import { server } from '../../../tools/testkit.mjs';
import { launch, openPlayer, takeTurn } from '../../../tools/lib-browser.mjs';

const NOON = { time: 12.6, zenith: '#3478cc', horizon: '#c4dcec', ground: '#66645e', sun: '#fff6e6', fog: '#a4c2d8', fogDensity: 0.0026, stars: 0, clouds: 0.22 };
const NEON = 360, TEAL = 9, ROSE = 0;

// eye: [x, y, z, to x, to y, to z]. Without it the picture is the one a player sees after arriving, from behind his shoulder. 'first': from before his eyes, so nobody is in it.
export const VIEWS = {
  terrace: { world: 'overglass' },
  dusk: { world: 'overglass', eye: 'first' },
  city: { world: 'overglass', eye: [226, 46, 191.5, 180, 38, 191.5] },
  glass: { world: 'overglass', eye: [219, 41.7, 205, 180, 37, 184] },
  street: { world: 'overglass', eye: [231, 40.5, 226, 196, 43, 262] },
  pit: { world: 'overglass', eye: [208, 27, 203, 176, 30, 185] },
  pitlow: { world: 'overglass', eye: [212, 17, 206, 176, 27, 184] },
  pitedge: { world: 'overglass', eye: [204, 32.5, 211, 176, 31, 184] },
  pitaway: { world: 'overglass', eye: [176, 19, 184, 208, 27, 201] },
  snow: { world: { name: 'Snow', template: 'core:snow' } },
  snownoon: { world: { name: 'Snow at noon', template: 'core:snow', env: { ...NOON, fogDensity: 0.003 } } },
  desire: { world: 'desire-lines' },
  nolamp: { world: { name: 'No lamp', template: 'core:meadow', env: { time: 0.5, zenith: '#02030a', horizon: '#0f1330', ground: '#05060f', sun: '#8fa2e8', sunPower: 0.5, ambient: 0.35, weather: 'clear', clouds: 0 } } },
  noon: { world: { name: 'Noon', template: 'core:meadow', env: NOON } },
  neon: { world: { name: 'Neon', template: 'core:studio', neon: true }, eye: 'neon' },
};

const args = process.argv.slice(2), flag = name => args.includes(`--${name}`), value = name => { const i = args.indexOf(`--${name}`); return i < 0 ? null : args[i + 1]; };

/** A wall of teal neon with a step, a hole and a lone tube, and a rose one beside it, two metres before the eye. */
function neonWall(room) {
  const { voxels } = room, [sx, , sz] = voxels.size, x = sx >> 1, z = sz >> 1, y = voxels.top(x, z) + 1, cells = [];
  const put = (dx, dy, dz, block) => cells.push(x + dx, y + dy, z + dz, block);
  for (let i = -3; i <= 0; i++) for (let h = 0; h < 4; h++) if (!(i === -2 && h === 2)) put(i, h, i < -1 ? 0 : -1, NEON + TEAL);
  for (let h = 0; h < 4; h++) put(2, h, -1, NEON + TEAL);
  for (let i = 3; i <= 5; i++) for (let h = 0; h < 2; h++) put(i, h, -1, NEON + ROSE);
  room.edit(cells, { save: false });
  return [x + 0.9, y + 1.7, z + 2.6, x - 0.2, y + 1.55, z - 0.5];
}

/** Holds the camera at a place until it is let go. */
const hold = (app, v) => {
  window.pictureAt = v;
  window.pictureOff ??= app.camera.push('picture', { update: cam => { const p = window.pictureAt; if (!p) return; cam.position.set(p[0], p[1], p[2]); cam.lookAt(p[3], p[4], p[5]); cam.updateMatrixWorld(); } }, { blend: 0, priority: 10000 });
};

/** Counts for so many frames what goes into the main picture and into the shadow map. move: 'stand', 'turn' or 'walk'. */
const count = async (app, { move, frames }) => {
  const { renderer, scene, camera } = app.engine, sun = scene.getObjectByName('sun').shadow.camera, draw = renderer.renderBufferDirect, by = {}, start = [...window.pictureAt];
  let shadow = 0, main = 0, most = 0, now = 0, busy = 0;
  renderer.renderBufferDirect = function (cam, s, g, m, o, group) {
    if (cam === sun) { now++; const name = (o.name || o.parent?.name || o.type).replace(/[-\d]+/g, '#').slice(0, 24); by[name] = (by[name] ?? 0) + 1; } else if (cam === camera) main++;
    return draw.call(this, cam, s, g, m, o, group);
  };
  try {
    await new Promise(done => {
      let n = 0;
      const step = () => {
        shadow += now; most = Math.max(most, now); if (now) busy++; now = 0;
        if (++n > frames) { done(); return; }
        const p = window.pictureAt, a = n / 60;
        if (move === 'turn') { p[3] = start[0] + (start[3] - start[0]) * Math.cos(a) - (start[5] - start[2]) * Math.sin(a); p[5] = start[2] + (start[3] - start[0]) * Math.sin(a) + (start[5] - start[2]) * Math.cos(a); }
        if (move === 'walk') { const l = Math.hypot(start[3] - start[0], start[5] - start[2]), k = n / 60 * 6 / l; for (const [i, j] of [[0, 3], [2, 5]]) { const d = (start[j] - start[i]) * k; p[i] = start[i] + d; p[j] = start[j] + d; } }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  } finally { renderer.renderBufferDirect = draw; window.pictureAt = start; }
  const s = app.engine.stats();
  return { move, shadowPerFrame: +(shadow / frames).toFixed(1), mostInOneFrame: most, framesWithShadow: busy, mainPerFrame: Math.round(main / frames), cpuMs: +s.cpuMs.toFixed(2), gpuMs: s.gpuMs && +s.gpuMs.toFixed(2), frameMs: +s.frameMs.toFixed(1), top: Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ${(v / frames).toFixed(1)}`) };
};

/** Lets the pages load the kernel files of another folder, as far as there are any with the same name. */
function instead(browser, folder) {
  const open = browser.newContext.bind(browser);
  browser.newContext = async opts => {
    const context = await open(opts);
    await context.route(/\/client\/kernel\/[\w-]+\.js/, route => {
      const file = path.join(folder, path.basename(new URL(route.request().url()).pathname));
      if (fs.existsSync(file)) route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(file, 'utf8') }); else route.continue();
    });
    return context;
  };
}

export async function sheet(browser, files, out, columns = 2) {
  const w = 800, page = await (await browser.newContext({ viewport: { width: columns * w, height: 400 } })).newPage();
  await page.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(${columns},1fr);background:#000;gap:4px}figure{margin:0}img{width:100%;display:block}figcaption{font:14px sans-serif;color:#fff}</style>`
    + files.map(f => `<figure><img src="data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}"><figcaption>${path.basename(path.dirname(f))} / ${path.basename(f)}</figcaption></figure>`).join(''));
  await page.waitForTimeout(200);
  await page.screenshot({ path: out, fullPage: true, type: 'jpeg', quality: 82 });
}

/** Mean and largest difference of two pictures, in steps of 255, and the share of pixels that differ by more than 6. */
async function compare(browser, a, b) {
  const page = await browser.newPage(), load = f => `data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}`;
  return page.evaluate(async ([one, two]) => {
    const read = async src => { const i = new Image(); i.src = src; await i.decode(); const c = new OffscreenCanvas(i.width / 2, i.height / 2), p = c.getContext('2d'); p.drawImage(i, 0, 0, c.width, c.height); return p.getImageData(0, 0, c.width, c.height).data; };
    const x = await read(one), y = await read(two);
    let sum = 0, far = 0, signed = 0;
    for (let i = 0; i < x.length; i += 4) { const d = (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2])) / 3; sum += d; signed += (y[i] + y[i + 1] + y[i + 2] - x[i] - x[i + 1] - x[i + 2]) / 3; if (d > 6) far++; }
    return { mean: +(sum / (x.length / 4)).toFixed(2), brighter: +(signed / (x.length / 4)).toFixed(2), farPercent: +(far / (x.length / 4) * 100).toFixed(2) };
  }, [load(a), load(b)]);
}

async function takePictures(out) {
  const names = value('views')?.split(',') ?? Object.keys(VIEWS), engine = value('engine'), s = await server({}), release = await takeTurn(), files = [];
  fs.mkdirSync(out, { recursive: true });
  let browser = null;
  try {
    browser = await launch({});
    if (engine) instead(browser, path.resolve(engine));
    const groups = new Map();
    for (const n of names) { const k = JSON.stringify(VIEWS[n].world); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(n); }
    for (const views of groups.values()) {
      const def = VIEWS[views[0]].world;
      const world = typeof def === 'string' ? def : (await s.kernel.worlds.create({ seed: 7, ownerId: null, visibility: 'public', name: def.name, template: def.template, env: def.env })).slug;
      const p = await openPlayer(browser, s, { world, hud: false, name: 'Ann' });
      let neon = null;
      if (def.neon) { neon = neonWall([...s.kernel.rooms.all()].find(r => r.world.slug === world)); await p.wait(700); }
      await p.app(app => app.camera.set('third'));
      await p.wait(2500);
      for (const n of views) {
        const { eye } = VIEWS[n], file = path.join(out, `${n}.jpg`);
        const from = eye === 'neon' ? neon : eye === 'first' ? await p.app(({ player: { x, y, z } }) => [x - 3, y + 1.7, z, x - 30, y - 0.5, z]) : eye;
        if (from) { await p.app(hold, from); await p.wait(1200); }
        await p.page.screenshot({ path: file, type: 'jpeg', quality: 90 });
        files.push(file);
        if (flag('count') && eye) for (const move of ['stand', 'turn', 'walk']) console.log(n, JSON.stringify(await p.app(count, { move, frames: 240 })));
      }
      console.log(world, JSON.stringify(await p.app(app => { const u = app.engine.uniforms, k = c => c.value.toArray().map(v => +v.toFixed(3)); return { sun: k(u.uSunColor), up: k(u.uSkyLight), down: k(u.uGroundLight), fog: k(u.uFogColor), density: +u.uFogDensity.value.toFixed(5) }; })));
      if (p.errors.length) console.log(world, 'ERRORS', p.errors.join('\n'));
      await p.close();
    }
    await sheet(browser, files, path.join(out, 'sheet.jpg'));
    console.log(path.join(out, 'sheet.jpg'));
  } finally { await browser?.close().catch(() => {}); release(); await s.stop(); }
}

if (process.argv[1] && path.basename(process.argv[1]) === 'picture.mjs') {
  if (flag('compare')) {
    const [a, b] = args.filter(x => !x.startsWith('--')), browser = await launch({});
    try { for (const f of fs.readdirSync(a)) if (f.endsWith('.jpg') && f !== 'sheet.jpg' && fs.existsSync(path.join(b, f))) console.log(f.padEnd(16), JSON.stringify(await compare(browser, path.join(a, f), path.join(b, f)))); } finally { await browser.close(); }
  } else await takePictures(path.resolve(args[0] ?? '.tmp/pictures'));
  process.exit(0);
}
