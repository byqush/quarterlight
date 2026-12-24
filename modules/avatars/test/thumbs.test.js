// The small pictures in the mirror: they let the large figure go first, and then none of them stays empty.
import test from 'node:test';
import assert from 'node:assert/strict';
import { play } from '../../../tools/play.mjs';

test('the small pictures wait for the figure, then every one of them comes, and each shows its own look', { timeout: 300000 }, async () => {
  await play({ only: ['core', 'avatars'], world: 'overglass', still: true }, async ({ app }) => {
    const r = await app(async a => {
      const { createThumbs } = await import(performance.getEntriesByType('resource').find(e => e.name.includes('/mirror/editor.js')).name);
      const nap = ms => new Promise(done => setTimeout(done, ms)), stage = Promise.withResolvers(), own = HTMLCanvasElement.prototype.toBlob;
      let stopped = 0, there = 0;
      HTMLCanvasElement.prototype.toBlob = function (...args) { stopped++; return own.apply(this, args); };
      const thumbs = createThumbs(a, document.body, stage.promise), kinds = ['cat', 'robot', 'cat'], colours = ['#e79a4b', '#7788aa', '#222222'];
      const urls = kinds.map((kind, i) => thumbs.get({ kind, skin: colours[i] }, 'body').then(url => { there++; return url; }));
      await nap(1200);
      const early = there;
      stage.resolve();
      const all = await Promise.race([Promise.all(urls), nap(60000).then(() => null)]);
      const pen = Object.assign(document.createElement('canvas'), { width: 60, height: 60 }).getContext('2d', { willReadFrequently: true }), covered = [], shown = new Set();
      for (const url of all ?? []) {
        const img = new Image();
        img.src = url;
        await img.decode();
        pen.clearRect(0, 0, 60, 60); pen.drawImage(img, 0, 0, 60, 60);
        const { data } = pen.getImageData(0, 0, 60, 60);
        covered.push(data.filter((v, i) => i % 4 === 3 && v > 200).length / 3600);
        shown.add(data.join());
      }
      const again = await thumbs.get({ kind: 'cat', skin: colours[0] }, 'body') === all?.[0];
      thumbs.dispose();
      HTMLCanvasElement.prototype.toBlob = own;
      return { early, covered, different: shown.size, again, stopped };
    });
    assert.equal(r.early, 0, 'the large figure had not been seen yet');
    assert.equal(r.covered.length, 3, 'some pictures never came');
    for (const part of r.covered) assert.ok(part > 0.08, `a picture is nearly empty: ${part}`);
    assert.equal(r.different, 3);
    assert.ok(r.again, 'a look that was drawn before is not drawn again');
    assert.equal(r.stopped, 0);
  });
});
