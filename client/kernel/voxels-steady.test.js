// "Flashing light: Turn it off to keep every light steady." That holds for blocks as well: no candle flickers, and a lamp that is lit has no bright crest.
//   node tools/test.mjs client/kernel/voxels-steady.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { play } from '../../tools/play.mjs';

const CANDLE = 389;                        // 'lamp-candle' in shared/blocks.js

test('blocks and lamps keep still without flashing light, and move with it', { timeout: 240000 }, async () => {
  await play({ only: ['core', 'shell'], world: 'overglass', size: [900, 540], quality: 1, hud: false, still: false }, async ({ page, app }) => {
    await app(a => a.settings.set('ui.motion', 'full'));
    const flashing = on => app(async (a, on) => { a.settings.set('shell.flashes', on); await new Promise(done => setTimeout(done, 300)); return a.ui.root.classList.contains('calm'); }, on);

    // How much brighter than in the end a place becomes while the light of a new lamp runs over it.
    const crest = () => app(async a => {
      const at = [a.player.x, a.player.y + 1.5, a.player.z - 2], t0 = performance.now(), blue = () => a.voxels.light(...at)[2], before = blue();
      let most = 0;
      a.voxels.emitter('steady', [at[0], at[1] + 1, at[2] - 4], [0, 0, 13], { wave: true });
      while (performance.now() - t0 < 1500) { await new Promise(requestAnimationFrame); most = Math.max(most, blue()); }
      const end = blue();
      a.voxels.emitter('steady', null);
      while (blue() > before + 0.02) await new Promise(requestAnimationFrame);
      return { over: most - end, lit: end - before };
    });
    assert.equal(await flashing(true), false, 'this test needs full motion');
    const loud = await crest();
    await flashing(false);
    const still = await crest();
    assert.ok(loud.lit > 0.1 && still.lit > 0.1, 'the lamp shines');
    assert.ok(loud.over > 0.1, `the crest is ${loud.over} brighter`);
    assert.ok(still.over < 0.02, `the crest is ${still.over} brighter without flashing light`);

    // A wall of candle glass before the camera: how much the picture changes from one moment to the next, of 255.
    await app(async (a, candle) => {
      a.net.sendBinary = () => {};                                         // only in this page
      const { camera, THREE } = a.engine, d = camera.getWorldDirection(new THREE.Vector3()), [x, y, z] = [camera.position.x, camera.position.y, camera.position.z].map(Math.floor), cells = [];
      const across = Math.abs(d.x) > Math.abs(d.z), ahead = 3 * Math.sign(across ? d.x : d.z);
      for (let u = -3; u <= 3; u++) for (let v = -2; v <= 3; v++) cells.push(...(across ? [x + ahead, y + v, z + u] : [x + u, y + v, z + ahead]), candle);
      a.voxels.edit(cells);
      await new Promise(done => setTimeout(done, 2500));
    }, CANDLE);
    const change = async () => {
      const list = [];
      for (let i = 0; i < 10; i++) { list.push((await page.screenshot({ clip: { x: 350, y: 170, width: 200, height: 200 } })).toString('base64')); await page.waitForTimeout(70); }
      return page.evaluate(async list => {
        const seen = [];
        for (const png of list) {
          const img = new Image(), pen = Object.assign(document.createElement('canvas'), { width: 200, height: 200 }).getContext('2d');
          img.src = `data:image/png;base64,${png}`;
          await img.decode();
          pen.drawImage(img, 0, 0);
          seen.push(pen.getImageData(0, 0, 200, 200).data);
        }
        let sum = 0;
        for (let k = 1; k < seen.length; k++) for (let i = 1; i < seen[k].length; i += 4) sum += Math.abs(seen[k][i] - seen[k - 1][i]);
        return sum / 40000 / (seen.length - 1);
      }, list);
    };
    const steady = await change();
    await flashing(true);
    const lively = await change();
    assert.ok(lively > 1, `with flashing light the candles flicker: ${lively}`);
    assert.ok(steady < lively / 3, `without it they do not: ${steady}, ${lively} with it`);
  });
});
