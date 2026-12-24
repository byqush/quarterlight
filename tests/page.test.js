// The page and its files: every script is named in it, one version stands in every address, and the title is there before the modules are.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createKernel } from '../server/kernel/index.js';
import { importsOf, resolveImport } from '../server/kernel/http-files.js';
import { openBrowser } from '../tools/lib-browser.mjs';
import { short, sumUp } from '../tools/bench-why.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
mkdirSync(join(ROOT, '.tmp'), { recursive: true });
const TMP = mkdtempSync(join(ROOT, '.tmp', 'page-test-'));
test.after(() => rmSync(TMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

let folders = 0;
const folder = () => join(TMP, `f${++folders}`);
function put(dir, files) {
  for (const [name, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, name)), { recursive: true }); writeFileSync(join(dir, name), text); }
}
/** A folder of modules: { race: { 'client/index.js': text } }. */
function modules(defs) {
  const dir = folder();
  mkdirSync(dir, { recursive: true });
  for (const [id, files] of Object.entries(defs)) put(join(dir, id), { 'module.json': JSON.stringify({ id, title: id.toUpperCase() }), ...files });
  return dir;
}
async function start(t, opts) {
  const kernel = await createKernel({ port: 0, dataDir: folder(), quiet: true, ...opts }), url = `http://127.0.0.1:${kernel.config.port}`;
  t.after(() => kernel.close());
  const get = async (path, headers = {}) => { const r = await fetch(url + path, { headers }); return { status: r.status, cache: r.headers.get('cache-control'), tag: r.headers.get('etag'), policy: r.headers.get('content-security-policy'), text: await r.text() }; };
  return { kernel, url, get };
}
const versionOf = page => /src="\/v\/([^/]+)\/client\/main\.js"/.exec(page.text)?.[1];
/** The named scripts without their version: those of the kernel, and those of the modules, which wait in the template. */
function namesIn(page) {
  const [, before, waiting] = /^([\s\S]*)<template id="modules">([\s\S]*?)<\/template>/.exec(page.text);
  const names = html => [...html.matchAll(/<link rel="modulepreload" href="([^"]+)"/g)].map(m => short(m[1]));
  return { kernel: names(before), modules: names(waiting) };
}

test('imports are found however they are written, and nothing else', () => {
  assert.deepEqual(importsOf(`import a from './a.js';\nimport {\n  b,\n  c as d,\n} from "../b.js";\nimport './c.js';\nexport { x } from './d.js';\nexport * from './e.js';
    const later = { f: () => import('./f.js') };\nimport T, { g } from 'three';`), ['./a.js', '../b.js', './c.js', './d.js', './e.js', './f.js', 'three']);
  assert.deepEqual(importsOf('export const from = 1, text = `./x.js`;\nexport function go(id) { return import(`./games/${id}.js`); }\nconst s = "taken from the shelf";'), []);
  const map = { three: '/vendor/three/build/three.module.js', 'three/addons/': '/vendor/three/examples/jsm/' }, at = name => resolveImport(name, '/modules/race/client/index.js', map);
  assert.deepEqual(['./car.js', '../shared/ids.js', '/shared/bus.js', 'three', 'three/addons/x/y.js', 'lodash'].map(at),
    ['/modules/race/client/car.js', '/modules/race/shared/ids.js', '/shared/bus.js', '/vendor/three/build/three.module.js', '/vendor/three/examples/jsm/x/y.js', null]);
});

test('the page names every script of the kernel first, then those of the modules that are on', async t => {
  const modulesDir = modules({
    one: { 'shared/index.js': `import './ids.js';\nexport default () => {};`, 'shared/ids.js': '', 'client/index.js': `import './deep.js';\nimport './gone.js';\nexport default {};`, 'client/deep.js': `import '../shared/ids.js';`, 'client/unused.js': '', 'server/index.js': 'export default {}; // secret' },
    two: { 'client/index.js': 'export default {};' }, off: { 'client/index.js': 'export default {};' },
  });
  const { get } = await start(t, { modulesDir, only: ['one', 'two'] }), page = await get('/'), names = namesIn(page);
  assert.deepEqual(names.modules, ['/modules/one/shared/index.js', '/modules/one/client/index.js', '/modules/two/client/index.js', '/modules/one/shared/ids.js', '/modules/one/client/deep.js']);
  assert.equal(names.kernel[0], '/client/main.js');
  for (const part of ['/client/kernel/app.js', '/client/kernel/engine.js', '/client/kernel/modules.js', '/shared/voxel.js', '/vendor/three/build/three.module.js', '/vendor/three/build/three.core.js']) assert.ok(names.kernel.includes(part), part);
  for (const [path] of [...page.text.matchAll(/\/v\/[^"]+\.(?:js|css)/g)]) assert.equal((await get(path)).status, 200, path);
  assert.ok(page.text.indexOf('importmap') < page.text.indexOf('modulepreload'), 'browsers take no import map after the first module');
});

test('an address with a version never changes its meaning, and an update brings other addresses', async t => {
  const modulesDir = modules({ one: { 'client/index.js': 'export default {}; // first' } }), file = join(modulesDir, 'one', 'client', 'index.js'), first = readFileSync(file);
  const { get } = await start(t, { modulesDir }), before = await get('/'), a = versionOf(before), at = v => `/v/${v}/modules/one/client/index.js`;
  assert.match((await get(at(a))).cache, /immutable/); assert.equal(before.cache, 'no-cache');
  assert.equal((await get('/', { 'if-none-match': before.tag })).status, 304); assert.equal(versionOf(await get('/')), a);

  writeFileSync(file, 'export default {}; // second');
  const early = await get(at(a));
  assert.ok(early.text.includes('first'), 'until somebody asks for the page, the old version is whole');
  const b = versionOf(await get('/')), now = await get(at(b)), old = await get(at(a));
  assert.notEqual(b, a); assert.ok(now.text.includes('second')); assert.match(now.cache, /immutable/);
  assert.ok(old.text.includes('second')); assert.equal(old.cache, 'no-cache', 'a page from before the update gets what is there, but must not keep it under the old address');
  assert.equal((await get(`/v/${a}/vendor/three/build/three.module.js`)).cache, 'no-cache');

  const looks = Array.from({ length: 20 }, () => get('/'));
  assert.deepEqual([...new Set((await Promise.all(looks)).map(versionOf))], [b], 'twenty visitors at once');
  writeFileSync(file, first);
  assert.equal(versionOf(await get('/')), a, 'the same contents are the same version, whatever the clock says'); assert.ok((await get(at(a))).text.includes('first'));
  const again = await start(t, { modulesDir });
  assert.equal(versionOf(await again.get('/')), a, 'also after a restart');
});

test('a version opens no door that is closed without it', async t => {
  const modulesDir = modules({ one: { 'client/index.js': 'export default {};', 'server/index.js': 'export default {}; // secret', 'client/server/x.js': '// secret' } });
  const { get } = await start(t, { modulesDir }), v = versionOf(await get('/'));
  for (const path of [`/v/${v}/modules/one/server/index.js`, `/v/${v}/modules/one/client/server/x.js`, `/v/${v}/package.json`, `/v/${v}/server/main.js`, `/v/${v}/client/..%2fserver/main.js`, `/v/${v}/vendor/ws/index.js`, `/v/${v}`, `/v/${v}/`, '/v/x/api/boot', `/v/${v}/v/${v}/client/main.js`]) {
    const r = await get(path); assert.equal(r.status, 404, path); assert.ok(!r.text.includes('secret'));
  }
});

test('in the browser: the title does not wait for the modules, a broken one is named, and a second visit asks for no script', { timeout: 120000 }, async t => {
  const modulesDir = modules({
    slow: { 'client/index.js': 'export default { setup: () => new Promise(done => { window.letGo = done; }) };' },
    torn: { 'client/index.js': `import './half.js';\nexport default {};`, 'client/half.js': 'let x = ;' }, gap: { 'client/index.js': `import './gone.js';\nexport default {};` },
    good: { 'client/index.js': `import { word } from './word.js';\nexport default { start(app) { window.word = word + app.url('x.css'); } };`, 'client/word.js': `export const word = 'hello ';` },
    zest: { 'client/index.js': `export default { setup(app) { app.settings.define('zest.hat', { label: 'Hat', group: 'Zest', type: 'toggle', default: false }); } };` },
  });
  const { url, get } = await start(t, { modulesDir }), browser = await openBrowser({});
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1000, height: 640 } }), named = namesIn(await get('/')), v = versionOf(await get('/'));
  async function visit() {
    const page = await context.newPage(), scripts = [];
    page.on('response', r => { if (/\.js$/.test(r.url())) scripts.push({ path: short(r.url()), plain: !r.url().includes(`/v/${v}/`) }); });
    await page.goto(url);
    await page.getByText('PRESS START').first().waitFor({ timeout: 60000 });
    await page.waitForFunction(() => typeof window.letGo === 'function', null, { timeout: 30000 });          // the title stands there, and a module is still being set up
    assert.equal(await page.evaluate(() => window.word), undefined);
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.evaluate(() => window.letGo());
    await page.waitForFunction(() => window.word, null, { timeout: 30000 });
    await page.getByRole('button', { name: 'Zest' }).waitFor({ timeout: 5000 });                           // settings opened that early learn about those of the modules
    const files = await page.evaluate(() => performance.getEntriesByType('resource').filter(e => /\.js$/.test(e.name)).map(e => ({ url: e.name, early: e.startTime < performance.getEntriesByName('ql:loading the modules')[0].startTime, bytes: e.transferSize })));
    return { page, scripts, asked: files.filter(f => f.bytes > 0).map(f => short(f.url)), early: files.filter(f => f.early).map(f => short(f.url)) };
  }
  const one = await visit(), all = [...named.kernel, ...named.modules];
  assert.equal(await one.page.evaluate(() => window.word), `hello /v/${v}/modules/good/client/x.css`);
  const failed = await one.page.evaluate(() => window.app.modules.all().filter(m => m.failed).map(m => m.id));
  assert.deepEqual(failed.sort(), ['gap', 'torn'], 'both are named, everybody else runs');
  const unnamed = one.scripts.filter(s => !all.includes(s.path) && !/voxels-|gone\.js/.test(s.path));               // the worker thread asks for its own files
  assert.deepEqual(unnamed, []); assert.deepEqual(one.scripts.filter(s => s.plain), [], 'one file under two addresses would run twice');
  assert.deepEqual(all.filter(path => !one.early.includes(path)), [], 'the page asks for all of them by name, before the first module is imported');
  assert.ok(one.asked.length > 50);
  await one.page.close();
  const two = await visit();
  assert.deepEqual(two.asked.filter(path => !path.endsWith('gone.js')), [], 'only the missing file is asked for again');
  await two.page.close();
  writeFileSync(join(modulesDir, 'good', 'client', 'word.js'), "export const word = 'changed ';");
  assert.match(await (await visit()).page.evaluate(() => window.word), /^changed /, 'after an update nobody plays with the old file out of the cache');
});

test('the profile of tools/bench.mjs --why: time by file, whatever its version, and what waited for the graphics card', () => {
  const frame = (id, functionName, url) => ({ id, callFrame: { functionName, url, lineNumber: 4 } });
  const { files, functions, waits } = sumUp({ nodes: [frame(1, 'go', 'http://127.0.0.1:1/v/aa/client/main.js'), frame(2, 'go', 'http://127.0.0.1:1/client/main.js?x'), frame(3, 'getProgramInfoLog', '')], samples: [1, 2, 3], timeDeltas: [1000, 2000, 5000] });
  assert.deepEqual([...files], [['/client/main.js', 3], ['getProgramInfoLog', 5]]); assert.deepEqual([...functions][0], ['go /client/main.js:5', 3]); assert.deepEqual([...waits], [['getProgramInfoLog', 5]]);
});
