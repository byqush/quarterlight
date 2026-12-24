// Why does the start take so long? node tools/bench.mjs --why
//
// Plays the start with the profiler of the browser running and says for each stage: how many files, when the last script was there, when each step
// of the boot began, how long the page stood still because it asked the graphics card something, and which file and function used the time.
// Wall-clock times jump while others work on this machine. The number of files, the order of the steps and the self times jump less.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, TMP, rel } from './lib-args.mjs';
import { openBrowser } from './lib-browser.mjs';
import { startServer } from './lib-server.mjs';

/** Functions in which the page waits for the graphics process, by the name the profiler gives them. Three.js first asks for a program in onFirstUse. */
const WAITS = new Set(['onFirstUse', 'getProgramInfoLog', 'getShaderInfoLog', 'getProgramParameter', 'getShaderParameter', 'getActiveUniform', 'getActiveAttrib', 'isProgram', 'getError',
  'readPixels', 'WebGLRenderer.readRenderTargetPixels', 'finish', 'clientWaitSync', 'getSyncParameter', 'toBlob', 'toDataURL', 'getImageData']);
const TOP = 14;

/** /v/<version>/client/main.js and /client/main.js are the same file. */
export const short = url => url.replace(/^https?:\/\/[^/]+/, '').replace(/\?.*$/, '').replace(/^\/v\/[^/]+(?=\/)/, '');

/** Sums a CPU profile up: ms by file, by function, and the functions that wait for the graphics card. */
export function sumUp(profile) {
  const byId = new Map(profile.nodes.map(n => [n.id, n.callFrame])), files = new Map(), functions = new Map(), waits = new Map();
  const add = (map, key, ms) => map.set(key, (map.get(key) ?? 0) + ms);
  profile.samples.forEach((id, i) => {
    const { functionName, url, lineNumber } = byId.get(id), ms = (profile.timeDeltas[i] ?? 0) / 1000, name = functionName || '(anonymous)', file = short(url);
    add(files, file || name, ms);
    add(functions, file ? `${name} ${file}:${lineNumber + 1}` : name, ms);
    if (WAITS.has(name)) add(waits, name, ms);
  });
  return { files, functions, waits };
}

const top = (map, n = TOP) => [...map].sort((a, b) => b[1] - a[1]).slice(0, n).filter(([, ms]) => ms >= 1).map(([key, ms]) => `${String(Math.round(ms)).padStart(8)} ms  ${key}`);
const total = map => Math.round([...map.values()].reduce((n, ms) => n + ms, 0));
const middle = list => [...list].sort((a, b) => a - b)[list.length >> 1];

/** Notes every request of the page, for one stage after the other. */
async function watchRequests(cdp) {
  const all = new Map();
  await cdp.send('Network.enable');
  cdp.on('Network.requestWillBeSent', e => all.set(e.requestId, { url: e.request.url, type: e.type, start: e.timestamp }));
  cdp.on('Network.responseReceived', e => { const r = all.get(e.requestId); if (r) r.kept = e.response.fromDiskCache || e.response.fromPrefetchCache; });
  cdp.on('Network.requestServedFromCache', e => { const r = all.get(e.requestId); if (r) r.kept = true; });
  cdp.on('Network.loadingFinished', e => { const r = all.get(e.requestId); if (r) Object.assign(r, { end: e.timestamp, bytes: e.encodedDataLength }); });
  return () => {
    const done = [...all.values()].filter(r => r.end), from = Math.min(...done.map(r => r.start)), scripts = done.filter(r => r.type === 'Script' || /\.js$/.test(short(r.url)));
    const last = list => (list.length ? Math.round((Math.max(...list.map(r => r.end)) - from) * 1000) : 0);
    all.clear();
    return { requests: done.length, asked: done.filter(r => !r.kept).length, scripts: scripts.length, kB: Math.round(done.reduce((n, r) => n + (r.bytes ?? 0), 0) / 1024), lastScript: last(scripts), lastRequest: last(done) };
  };
}

/** One start, from a stopped server to the mirror. With a slow line or a full cache only the way to the title is of interest. */
async function oneStart({ root, only, line, again, keep }) {
  let steps = [];
  const from = performance.now(), server = await startServer({ only, file: path.join(root, 'server', 'main.js') }), serverMs = Math.round(performance.now() - from), stages = [];
  let browser = null;
  try {
    browser = await openBrowser({});
    const context = await browser.newContext({ viewport: { width: 1600, height: 900 } }), visit = async () => {
      const page = await context.newPage(), cdp = await context.newCDPSession(page);
      return { page, cdp };
    };
    const title = async page => { await page.goto(server.url); await page.getByText('PRESS START').first().waitFor({ timeout: 90000 }); };
    if (again) for (let i = 0; i < 2; i++) { const { page } = await visit(); await title(page); await page.waitForTimeout(1500); await page.close(); }      // the third visit is the one that finds compiled scripts too

    const { page, cdp } = await visit(), files = await watchRequests(cdp);
    if (line) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: line[0], downloadThroughput: line[1] * 125000, uploadThroughput: line[1] * 125000 });
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
    const stage = async (name, fn) => {
      files();
      await cdp.send('Profiler.start');
      const t = performance.now();
      await fn();
      const ms = Math.round(performance.now() - t), { profile } = await cdp.send('Profiler.stop');
      if (keep) fs.writeFileSync(`${keep}-${name.replace(/\W+/g, '-').toLowerCase()}.cpuprofile`, JSON.stringify(profile));
      stages.push({ name, ms, ...files(), ...sumUp(profile) });
    };
    await stage('page to title', () => title(page));
    const marks = () => page.evaluate(() => performance.getEntriesByType('mark').filter(m => m.name.startsWith('ql:')).map(m => [m.name.slice(3), Math.round(m.startTime)]));
    // The modules go on loading behind the title. An older copy of the project had all of them before it, and no marks.
    if ((line || again) && (await marks()).length) await stage('title to the last module', () => page.waitForFunction(() => performance.getEntriesByName('ql:signing in').length > 0, null, { timeout: 90000 }));
    if (!line && !again) {
      await page.waitForTimeout(500);
      await stage('PRESS START to the form', async () => { await page.getByText('PRESS START').first().click(); await page.getByText('WHO HAS NEXT').first().waitFor({ timeout: 20000 }); });
      await page.waitForTimeout(400);
      await page.locator('input[name=name]').fill('Ann');
      await stage('PLAY to the mirror', async () => { await page.getByRole('button', { name: 'PLAY', exact: true }).click(); await page.getByText('STEP THROUGH').first().waitFor({ timeout: 60000 }); });
    }
    steps = await marks();
  } finally { await browser?.close(); await server.stop(); }
  return { serverMs, stages, steps };
}

function tell(run) {
  const lines = run.steps.length ? ['', `steps of client/kernel/app.js, ms after the page was asked for: ${run.steps.map(([name, at]) => `${name} ${at}`).join(', ')}`] : [];
  for (const s of run.stages) {
    lines.push('', `${s.name}: ${s.ms} ms`, `  ${s.requests} files, ${s.asked} of them asked for, ${s.scripts} scripts, ${s.kB.toLocaleString('en-US')} kB, last script after ${s.lastScript} ms, last file after ${s.lastRequest} ms`);
    lines.push(`  waiting for the graphics card: ${total(s.waits)} ms`, ...top(s.waits, 6), '  by file', ...top(s.files), '  by function', ...top(s.functions));
  }
  return lines.join('\n');
}

/** Several starts, one after the other. The one in the middle is told in full. */
export async function why({ times, only, root, line, again }) {
  const base = path.resolve(root ?? ROOT), runs = [], dir = path.join(TMP, 'bench');
  fs.mkdirSync(dir, { recursive: true });
  for (let i = 0; i < times; i++) runs.push(await oneStart({ root: base, only, line, again, keep: path.join(dir, 'why') }));
  const titles = runs.map(r => r.stages[0].ms), chosen = runs[titles.indexOf(middle(titles))];
  const row = (name, list) => `${name.padEnd(26)}${String(middle(list)).padStart(7)} ms   of ${list.join(', ')}`;
  console.log([`The start of ${rel(base) || 'this folder'}${line ? ` over a line with ${line[0]} ms and ${line[1]} Mbit/s` : ''}${again ? ', third visit' : ''}`, '',
    row('server', runs.map(r => r.serverMs)), ...chosen.stages.map((s, i) => row(s.name, runs.map(r => r.stages[i].ms))), row('last script after', runs.map(r => r.stages[0].lastScript)),
    '', 'The start in the middle:', tell(chosen), '', `The profiles of the last start lie in ${rel(dir)}/why-*.cpuprofile, the browser opens them under Performance.`].join('\n'));
}
