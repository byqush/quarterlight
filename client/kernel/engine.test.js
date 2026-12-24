// What only a real page can show of the engine: steady light for whoever asks for it, a window that goes to another screen, and a graphics card that forgets everything.
//   node tools/test.mjs client/kernel/engine.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { play } from '../../tools/play.mjs';

test('flashes, a second screen and a lost graphics card', { timeout: 240000 }, async () => {
  await play({ only: ['core', 'shell'], world: 'overglass', size: [900, 540], quality: 1, hud: false }, async ({ page, app }) => {
    // The brightest the sky becomes above its calm within 500 ms after a flash.
    const flash = setup => app(async (a, setup) => {
      const sky = a.engine.uniforms.uSkyLight.value, root = a.ui.root, calm = root.classList.contains('calm'), frame = () => new Promise(requestAnimationFrame);
      root.classList.toggle('calm', setup.calm);
      a.settings.set('shell.flashes', setup.flashes);
      const before = sky.g, until = performance.now() + 500;
      let most = 0;
      a.engine.flash('#ffffff', 0.8, 1500);
      while (performance.now() < until) { await frame(); most = Math.max(most, sky.g - before); }
      while (sky.g - before > 0.001) await frame();
      root.classList.toggle('calm', calm);
      a.settings.set('shell.flashes', true);
      return most;
    }, setup);
    const full = await flash({ flashes: true, calm: false }), steady = await flash({ flashes: false, calm: false }), calm = await flash({ flashes: false, calm: true });
    assert.ok(full > 0.35, `a flash adds ${full}`);
    for (const faint of [steady, calm]) assert.ok(faint > 0.02 && faint < 0.15, `and with steady light ${faint}`);      // both together do not make it faint twice

    // A battery of rockets with steady light: the sky brightens once and fades once, it does not start anew with every burst.
    const pulses = await app(async a => {
      const sky = a.engine.uniforms.uSkyLight.value, base = sky.g, t0 = performance.now(), seen = [];
      a.settings.set('shell.flashes', false);
      for (let fired = 0, t = 0; t < 5000; t = performance.now() - t0) {
        if (fired < 10 && t >= fired * 400) a.engine.flash('#ffffff', fired++ % 2 ? 0.8 : 0.5, 520);
        await new Promise(requestAnimationFrame);
        seen.push(sky.g - base);
      }
      a.settings.set('shell.flashes', true);
      let far = seen[0], rising = true, n = 0;
      for (const v of seen) {
        if (rising ? v > far : v < far) far = v; else if (Math.abs(v - far) > 0.03) { if (!rising) n++; rising = !rising; far = v; }
      }
      return { n, most: Math.max(...seen) };
    });
    assert.ok(pulses.most > 0.02 && pulses.most < 0.15, `the glow of ten rockets: ${pulses.most}`);
    assert.equal(pulses.n, 0, 'the sky pulses');

    // The page keeps its size and only the density changes: the world and the pictures in panels follow, in both directions.
    await app(a => {
      const { THREE } = a.engine, view = window.view = a.engine.preview({ width: 60, height: 80, build(scene) { scene.add(new THREE.Mesh(new THREE.SphereGeometry(1), a.engine.material({ color: '#ff7a3d' }))); } });
      Object.assign(view.canvas.style, { position: 'fixed', left: 0, top: 0, zIndex: 9 });
      document.body.append(view.canvas);
    });
    const session = await page.context().newCDPSession(page);
    const sizes = ratio => page.waitForFunction(ratio => {
      const { canvas } = app.engine, mirror = window.view.canvas;
      if (canvas.width !== 900 * ratio || mirror.width !== 60 * ratio) return false;
      return mirror.getContext('2d').getImageData(30 * ratio, 40 * ratio, 1, 1).data[3] === 255 && mirror.style.width === '60px';
    }, ratio, { timeout: 8000 });
    for (const deviceScaleFactor of [1, 2, 1]) {
      await session.send('Emulation.setDeviceMetricsOverride', { width: 900, height: 540, deviceScaleFactor, mobile: false });
      await sizes(deviceScaleFactor);
    }
    await app(() => { window.view.stop(); window.view.canvas.remove(); });

    // The same word in the same place on the sheet, before and after the card has forgotten the sheet.
    const green = async () => {
      await app(a => {
        const { camera, THREE } = a.engine, d = camera.getWorldDirection(new THREE.Vector3()), p = camera.position;
        for (let i = 0; i < 32; i++) a.fx.label('+1', [p.x + d.x * 1.2, p.y + d.y * 1.2 - 0.1, p.z + d.z * 1.2], { color: '#00ff00', ms: 2500, rise: 0.02, size: 0.3 });
      });
      await page.waitForTimeout(600);
      const png = (await page.screenshot()).toString('base64');
      return page.evaluate(async png => {
        const img = new Image();
        img.src = `data:image/png;base64,${png}`;
        await img.decode();
        const pen = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d');
        pen.drawImage(img, 0, 0);
        const { data } = pen.getImageData(0, 0, img.width, img.height);
        let n = 0;
        for (let i = 0; i < data.length; i += 4) if (data[i + 1] > 140 && data[i] < 90 && data[i + 2] < 90) n++;
        return n;
      }, png);
    };
    const before = await green();
    await app(async a => {
      const card = a.engine.renderer.getContext().getExtension('WEBGL_lose_context'), back = new Promise(done => a.engine.canvas.addEventListener('webglcontextrestored', done, { once: true }));
      card.loseContext();
      await new Promise(done => setTimeout(done, 200));
      card.restoreContext();
      await back;
    });
    await page.waitForFunction(() => app.engine.renderer.info.programs.every(p => p.isReady()), null, { timeout: 60000 });
    await page.waitForTimeout(2500);                                       // until the first words are gone
    const after = await green();
    assert.ok(before > 40, `${before} green points before`);
    assert.ok(after > before / 2, `${after} green points afterwards, ${before} before`);
  });
});
