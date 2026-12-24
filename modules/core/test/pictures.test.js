// A picture becomes a file without the page having to stand still for it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { play } from '../../../tools/play.mjs';

test('the picture is what the canvas shows at that moment, no question stops the page, and nobody waits for a picture that cannot be made', { timeout: 300000 }, async () => {
  await play({ only: ['core'], world: 'overglass', still: true, tolerate: /pictures-worker/ }, async ({ app, page }) => {
    await page.route('**/pictures-worker.js*', route => route.abort());
    const one = a => { const c = document.createElement('canvas'); c.getContext('2d').fillRect(0, 0, 9, 9); return a.use('core.pictures').blob(c).then(b => b?.type ?? null); };
    assert.equal(await app(one), null, 'the worker could not start: no picture, but an answer');
    await page.unroute('**/pictures-worker.js*');
    assert.equal(await app(one), 'image/png', 'and the next order gets a new one');

    const r = await app(async a => {
      const { blob } = a.use('core.pictures'), canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
      let stopped = 0;
      const own = HTMLCanvasElement.prototype.toBlob, address = HTMLCanvasElement.prototype.toDataURL;
      HTMLCanvasElement.prototype.toBlob = function (...args) { stopped++; return own.apply(this, args); };
      HTMLCanvasElement.prototype.toDataURL = function (...args) { stopped++; return address.apply(this, args); };
      const colourOf = async file => {
        const c = new OffscreenCanvas(1, 1).getContext('2d');
        c.drawImage(await createImageBitmap(file), 0, 0);
        return [...c.getImageData(0, 0, 1, 1).data];
      };
      canvas.width = 40; canvas.height = 30;
      pen.fillStyle = '#ff0000'; pen.fillRect(0, 0, 40, 30);
      const red = blob(canvas);
      pen.fillStyle = '#0000ff'; pen.fillRect(0, 0, 40, 30);              // drawn over before the first file is done, as the small pictures of the mirror are
      const blue = blob(canvas, 'image/webp', 0.9), files = await Promise.all([red, blue]);
      const empty = await blob(Object.assign(document.createElement('canvas'), { width: 0, height: 0 }));
      return { colours: await Promise.all(files.map(colourOf)), types: files.map(f => f.type), empty, stopped };
    });
    assert.deepEqual(r.colours[0], [255, 0, 0, 255], 'the first picture is the red one');
    assert.ok(r.colours[1][2] > 240 && r.colours[1][0] < 15, `the second one is blue: ${r.colours[1]}`);
    assert.deepEqual(r.types, ['image/png', 'image/webp']);
    assert.equal(r.empty, null);
    assert.equal(r.stopped, 0);
  });
});
