// What somebody has built is not lost in silence, in a real browser: the line breaks, and the server is cut off like in a power cut.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { TMP, sleep } from '../../../tools/lib-args.mjs';
import { startServer } from '../../../tools/lib-server.mjs';
import { openBrowser, openPlayer } from '../../../tools/lib-browser.mjs';
import { Client } from '../../../tools/lib-client.mjs';

const ONLY = ['core', 'net', 'worlds'], data = path.join(TMP, 'data', `kept-${process.pid}`);
let s, browser, ann, ben, id, at;

async function open(name) {
  const p = await openPlayer(browser, { get url() { return s.url; } }, { name, quality: 0, size: [900, 560], tolerate: /WebSocket|ERR_/ });
  await p.app(a => {
    window.told = [];
    const { toast } = a.ui;
    a.ui.toast = (text, ...more) => { window.told.push(String(text)); return toast(text, ...more); };
    a.bus.on('net:back', () => { window.returns = (window.returns ?? 0) + 1; });
  });
  p.build = cells => p.app((a, c) => a.voxels.edit(c), cells);
  p.see = list => p.app((a, l) => l.map(c => a.voxels.get(...c)).join(''), list);
  p.told = () => p.page.evaluate(() => window.told.splice(0));
  let seen = 0;
  /** Waits until the line is back once more than at the last look. */
  p.back = async () => { await p.page.waitForFunction(k => (window.returns ?? 0) > k, seen, { timeout: 40000 }); seen = await p.page.evaluate(() => window.returns); };
  p.go = async () => { await p.app((a, w) => a.travel.to(w), id); await p.page.waitForFunction(() => window.QL_READY); };
  return p;
}
async function truth(list) {
  const eye = await Client.connect({ url: s.url, name: `Eye ${Date.now() % 1e6}` });
  try { await eye.enter(id); await sleep(300); return list.map(c => eye.cell(...c)).join(''); } finally { await eye.close(); }
}
const row = (n, up) => Array.from({ length: n }, (_, i) => [at[0] + i, at[1] + up, at[2]]);
const as = (list, cell) => list.flatMap(c => [...c, cell]);

before(async () => {
  fs.mkdirSync(data, { recursive: true });
  s = await startServer({ only: ONLY, data });
  browser = await openBrowser();
  ann = await open('Ann');
  ({ card: { id } } = await ann.app(a => a.net.request('worlds.create', { name: 'Yard', template: 'core:meadow', seed: 7 })));
  await ann.app((a, w) => a.net.request('world.settings', { id: w, patch: { visibility: 'public', rules: { build: 'everyone' } } }), id);
  await ann.go();
  ben = await open('Ben');
  await ben.go();
  at = await ann.app(a => [Math.floor(a.player.x) + 2, Math.floor(a.player.y) + 4, Math.floor(a.player.z)]);
});
after(async () => { await browser?.close(); await s?.stop(); fs.rmSync(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); });

test('the server is cut off right after a row of blocks and a lamp: everything is there again', async () => {
  const cells = row(12, 0), lamps = p => p.app(a => a.props.all('core:lamp-low').length), had = await lamps(ann);
  await ann.build(as(cells, 1));
  await ann.build(as(cells.slice(0, 4), 2));                 // changed once more, and taken away again
  await ann.build(as(cells.slice(4, 6), 0));
  await ann.app((a, [x, y, z]) => a.props.place({ type: 'core:lamp-low', x: x + 0.5, y: y - 4, z: z + 2.5 }), at);
  await sleep(150);
  const { port } = s;
  s.child.kill('SIGKILL');
  await s.exited;
  s = await startServer({ only: ONLY, data, port });
  await Promise.all([ann.back(), ben.back()]);
  await sleep(1500);
  const want = '222200111111';
  assert.deepEqual([await ann.see(cells), await ben.see(cells), await truth(cells)], [want, want, want]);
  assert.deepEqual([await lamps(ann), await lamps(ben)], [had + 1, had + 1]);
  assert.deepEqual(await ann.told(), [], 'nothing is missing, so nothing is said');
});

test('a friend builds on the same cells while the line is gone and the world is loaded anew: theirs stays, and the number is said', async () => {
  const cells = row(6, 2), who = await ben.app(a => a.store.get('me').id);
  await ben.page.context().setOffline(true);
  await sleep(300);
  await ben.build(as(cells, 1));
  await ann.build(as(cells.slice(0, 2), 2));
  await ann.app((a, [world, u]) => a.net.request('worlds.role', { world, who: u, role: 'editor' }), [id, who]);      // another role: the picture is built anew
  await sleep(6000);
  await ben.page.context().setOffline(false);
  await ben.back();
  await sleep(1500);
  assert.deepEqual([await ben.see(cells), await ann.see(cells), await truth(cells)], ['221111', '221111', '221111']);
  assert.deepEqual((await ben.told()).filter(t => /did not make it/.test(t)), ['2 blocks did not make it. Something else had been built there meanwhile.']);
});

test('a page that comes back with the back button does not build a second time what was taken away since', async () => {
  const [cell] = row(1, 4), leaves = (p, name) => p.page.evaluate(n => { dispatchEvent(new PageTransitionEvent(n, { persisted: true })); return sessionStorage.getItem('ql.waiting') !== null; }, name);
  await ann.page.context().setOffline(true);
  await sleep(300);
  await ann.build(as([cell], 1));
  assert.equal(await leaves(ann, 'pagehide'), true, 'it is laid aside, in case the page does not come back');
  assert.equal(await leaves(ann, 'pageshow'), false);
  await sleep(6000);
  await ann.page.context().setOffline(false);
  await ann.back();
  await sleep(1000);
  assert.equal(await truth([cell]), '1');
  await ann.build(as([cell], 0));
  await sleep(500);
  await ann.page.reload();
  await sleep(1000);
  await ann.page.waitForFunction(() => window.QL_READY && window.app.store.get('world'), null, { timeout: 40000 });
  await ann.page.evaluate(w => window.app.store.get('world').id !== w && window.app.travel.to(w), id);
  await ann.page.waitForFunction(w => window.QL_READY && window.app.store.get('world').id === w, id, { timeout: 40000 });
  await sleep(1000);
  assert.equal(await truth([cell]), '0');
});
