// Pictures of a world, taken with the engine as it is: what one sees right now, or the first look from the arrival mark.
import { COVER, MOST } from '../../shared/messages.js';

const AFTER_ALL = 950;                                       // later than the last pass of the engine: the picture is on the canvas
const EYE = 1.75, BACK = 2.7, SIDE = 1;                      // where the lens stands behind somebody who has just arrived
const TALL = Math.tan(36 * Math.PI / 180), WIDE = TALL * COVER.w / COVER.h;     // half of what it sees at one metre
const SETTLE_MS = 450;                                       // so long the far lens looks before the picture: land and lamps come up

/** The view as it is, without the interface and without my own back in it, as base64 small enough to send. */
export function photograph(app) {
  return new Promise((resolve, reject) => {
    const { engine, player } = app, body = player.avatar?.object, small = document.createElement('canvas');
    let hidden = false, off = null;
    small.width = COVER.w;
    small.height = COVER.h;
    const step = engine.onUpdate(() => { step(); if (body?.visible) { hidden = true; body.visible = false; } }, 990);
    const stop = () => { clearTimeout(late); step(); off?.(); if (hidden) body.visible = true; };
    const late = setTimeout(() => { stop(); reject(new Error('The picture did not come out. Try again.')); }, 4000);
    off = engine.pass({ id: 'worlds.keep.cover', order: AFTER_ALL, render() {
      if (body && !hidden && body.visible) return;                            // one frame too early
      const { width: w, height: h } = engine.canvas, cut = Math.min(w / COVER.w, h / COVER.h), pw = COVER.w * cut, ph = COVER.h * cut, pen = small.getContext('2d');
      pen.imageSmoothingQuality = 'high';
      pen.drawImage(engine.canvas, (w - pw) / 2, (h - ph) / 2, pw, ph, 0, 0, COVER.w, COVER.h);
      stop();
      for (const quality of [0.86, 0.72, 0.55, 0.38, 0.2]) {
        const url = small.toDataURL('image/webp', quality), data = url.slice(url.indexOf(',') + 1);
        if (data.length <= MOST.picture) { resolve(data); return; }
      }
      reject(new Error('This view has too much in it for a small picture. Try another one.'));
    } });
  });
}

/** Where the lens stands for the first look at a world: { eye, at } as [x, y, z]. free(from, way, far) -> metres that are free that way. */
export function firstLook([x, y, z, yaw = 0], free = (from, way, far) => far) {
  const sin = Math.sin(yaw), cos = Math.cos(yaw), head = [x, y + EYE, z], arm = [sin * BACK + cos * SIDE, 0.1, cos * BACK - sin * SIDE], long = Math.hypot(...arm), way = arm.map(n => n / long);
  const far = Math.max(0, Math.min(long, free(head, way, long + 0.4) - 0.4)), eye = head.map((n, i) => n + way[i] * far);
  return { eye, at: [eye[0] - sin * 10, eye[1] - 0.2, eye[2] - cos * 10] };
}

/** What is on the canvas now, laid over it: whoever plays does not see that the lens is somewhere else for a moment. Resolves with what takes it away. */
function freeze(app) {
  return new Promise(resolve => {
    const { engine } = app, still = document.createElement('canvas');
    const done = () => { clearTimeout(late); off(); resolve(() => still.remove()); }, late = setTimeout(done, 1000);
    const off = engine.pass({ id: 'worlds.freeze', order: AFTER_ALL, render() {
      still.width = engine.canvas.width; still.height = engine.canvas.height;
      still.getContext('2d').drawImage(engine.canvas, 0, 0);
      still.className = 'worlds-freeze';
      still.setAttribute('aria-hidden', 'true');
      app.ui.root.prepend(still);
      done();
    } });
  });
}

/** The first look at this world, from its arrival mark, as base64. */
export async function portrait(app) {
  const { spawn } = app.store.get('world'), { eye, at } = firstLook(spawn, (from, way, far) => app.physics.ray(from, way, far)?.t ?? far), melt = await freeze(app);
  const off = app.camera.push('worlds.portrait', { update(cam) {
    cam.position.set(...eye);
    cam.lookAt(...at);
    cam.fov = Math.atan(Math.max(TALL, WIDE / cam.aspect)) * 360 / Math.PI;        // the piece that is cut out always shows the same, whatever shape the window has
    cam.updateProjectionMatrix();
  } }, { blend: 0, priority: 950 });
  try {
    await new Promise(done => { setTimeout(done, SETTLE_MS); });
    return await photograph(app);
  } finally { off(); setTimeout(melt, 120); }
}
