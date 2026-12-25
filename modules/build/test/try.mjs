// A place to try the build tools by hand or from a script: a fresh server, an empty studio that belongs to the player, and building switched on.
//
//   import { studio } from '../../modules/build/test/try.mjs';
//   await studio(async ({ app, shot, key, mouse, aim, second }) => { ... });
//
// app(fn, arg) runs fn(app, arg) in the page; mouse('left', ms) holds a button; aim([x, y, z]) looks at a point of the world;
// shot(name) writes a picture. Everybody who comes in through second() may build too.
import { play } from '../../../tools/play.mjs';
import { startServer } from '../../../tools/lib-server.mjs';
import { server as testServer } from '../../../tools/testkit.mjs';

export { startServer };

export async function studio(fn, { only = ['core', 'build'], template = 'core:studio', build = true, start = 'blocks', view = 'first', touch = false, at = [64, 8, 72, 0, -0.35], ...opts } = {}) {
  const s = await testServer({ only });
  try {
    const world = await s.kernel.worlds.create({ name: 'Studio', template, ownerId: null, visibility: 'public', rules: { build: 'everyone', fly: true } });
    return await play({ server: s, world: world.slug, at, hud: true, ...opts }, async p => {
      // The real mouse of the machine reaches a page that has locked the pointer, and would turn the view between two steps.
      await p.app(() => window.addEventListener('mousemove', e => { if (document.pointerLockElement) e.stopImmediatePropagation(); }, true));
      if (!touch) await p.look(0, 0);          // catches the mouse, which a phone does not have
      await p.app((app, v) => app.settings.set('camera.view', v), view);          // through the own eyes aim() is exact
      if (build) await p.app((app, id) => { app.use('build').start(); app.use('build').use(id); }, start);
      const mouse = async (button = 'left', ms = 60) => { await p.page.mouse.down({ button }); await p.wait(ms); await p.page.mouse.up({ button }); await p.wait(60); };
      const aim = async point => {
        await p.app((app, q) => {
          const e = app.player.eye(), dx = q[0] - e[0], dy = q[1] - e[1], dz = q[2] - e[2];
          app.player.yaw = Math.atan2(-dx, -dz); app.player.pitch = Math.atan2(dy, Math.hypot(dx, dz));
        }, point);
        await p.wait(150);
      };
      return fn({ ...p, s, world, mouse, aim });
    });
  } finally { await s.stop(); }
}
