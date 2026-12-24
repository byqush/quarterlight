// The pictures of the blocks: made quietly while the title stands, there when the shelf opens.
//   node tools/test.mjs client/kernel/voxels-preview.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { openBrowser, pageUrl } from '../../tools/lib-browser.mjs';
import { server } from '../../tools/testkit.mjs';

/** Counts who stops the page to fetch pixels: a last argument that is a number means "into a buffer, later". */
const WATCH = () => {
  const proto = WebGL2RenderingContext.prototype, own = proto.readPixels;
  window.stops = 0; window.fetched = 0;
  proto.readPixels = function (...a) { if (typeof a[6] === 'number') window.fetched++; else window.stops++; return own.apply(this, a); };
};
/** All pictures of the shelf as a list of addresses, and how often the page was stopped for them. */
const shelf = page => page.evaluate(() => {
  const { voxels } = window.app, before = window.stops;
  const urls = voxels.info.defs.filter(Boolean).map(d => voxels.icon(d.num));
  return { urls, stops: window.stops - before };
});
/** How far two lists of pictures are apart: the mean over the pixels of the worst picture, as the eye sees it, so colours count as much as they cover. And how many show anything. */
const compare = (page, a, b) => page.evaluate(async ([a, b]) => {
  const pen = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }).getContext('2d', { willReadFrequently: true });
  const pixels = async url => { const img = new Image(); img.src = url; await img.decode(); pen.clearRect(0, 0, 64, 64); pen.drawImage(img, 0, 0, 64, 64); return pen.getImageData(0, 0, 64, 64).data; };
  let most = 0, filled = 0;
  for (let i = 0; i < a.length; i++) {
    const p = await pixels(a[i]), q = await pixels(b[i]);
    let sum = 0;
    for (let k = 0; k < p.length; k++) { const a = k - k % 4 + 3; sum += k === a ? Math.abs(p[k] - q[k]) : Math.abs(p[k] * p[a] - q[k] * q[a]) / 255; }
    most = Math.max(most, sum / p.length);
    if (p.some((v, k) => k % 4 === 3 && v > 200)) filled++;
  }
  return { most, filled };
}, [a, b]);

test('the pictures of the blocks are made ahead without stopping the page, and are those that somebody in a hurry gets', { timeout: 300000 }, async () => {
  const s = await server({ only: ['core'] }), browser = await openBrowser({});
  const open = async url => {
    const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(WATCH);
    await page.goto(url);
    return { page, errors };
  };
  try {
    // on the title
    const calm = await open(s.url);
    await calm.page.getByText('PRESS START').first().waitFor({ timeout: 60000 });
    assert.equal(await calm.page.evaluate(() => window.app.voxels.icon(1)), '', 'without a world nobody stops the page for a shelf that does not exist');
    await calm.page.waitForFunction(() => window.fetched > 5, null, { timeout: 60000 });
    let last = -1;
    for (let n = 0; n !== last; n = await calm.page.evaluate(() => window.fetched)) { last = n; await calm.page.waitForTimeout(1500); }        // no more strips are coming
    assert.equal(await calm.page.evaluate(() => window.stops), 0, 'nothing has stopped the title');

    // straight into a world, where the shelf is opened before anything could be made ahead
    const busy = await open(pageUrl(s.url, { world: 'overglass' }));
    await busy.page.waitForFunction(() => window.QL_READY === true, null, { timeout: 90000 });
    const hurried = await shelf(busy.page);
    assert.ok(hurried.urls.length > 100 && hurried.stops <= 1, `${hurried.urls.length} pictures, stopped ${hurried.stops} times`);

    await calm.page.getByText('PRESS START').first().click();
    await calm.page.locator('input:visible').first().fill('Bob');
    await calm.page.getByRole('button', { name: 'PLAY', exact: true }).click();
    await calm.page.waitForFunction(() => window.QL_READY === true && window.app.store.get('world'), null, { timeout: 60000 });
    const ahead = await shelf(calm.page);
    assert.equal(ahead.stops, 0, 'the sheet was there already');
    assert.equal(ahead.urls.length, hurried.urls.length);

    const { most, filled } = await compare(busy.page, ahead.urls, hurried.urls);
    assert.ok(filled > 100, `only ${filled} pictures show something`);
    assert.ok(most < 0.3, `a picture made ahead differs by ${most} of 255 on average`);        // a few pixels at the edges may fall to the other side
    assert.deepEqual([...calm.errors, ...busy.errors], []);
  } finally { await browser.close(); await s.stop(); }
});
