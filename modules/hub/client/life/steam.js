// Warm air from below: some grates in the pavements breathe out a little steam, one after the other. Only the few that are near cost anything.
import { ORDER } from '../../../../shared/constants.js';

const NEAR = 38;                                          // metres from which a grate is seen breathing
const EVERY = 0.45;                                       // seconds between two breaths of the street
const G = 40, M = 192, REACH = 112;                       // height of the pavement, the middle of the city, how far out grates are looked for

export function createSteam(hub) {
  const { app } = hub;
  app.fx.define('hub:steam', [
    { shape: 'puff', count: 3, color: 'tint', base: '#d9d3e2', life: [1.8, 3.4], size: [0.12, 0.2], grow: 6, speed: [0.5, 1.1], cone: 0.05, lift: 0.3, radius: 0.32, gravity: -0.35, drag: 0.9, extra: 0.5 },
  ]);

  hub.whileInCity(() => {
    const grate = app.reg.blocks.get('core:grate')?.num;
    let grates = null, wait = 0, turn = 0;
    const at = [0, 0, 0];
    /** Every grate under the open sky. */
    function look(world) {
      grates = [];
      for (let z = M - REACH; z < M + REACH; z++) for (let x = M - REACH; x < M + REACH; x++) if ((world.get(x, G - 1, z) & 1023) === grate && !world.get(x, G, z) && !world.get(x, G + 4, z)) grates.push([x + 0.5, z + 0.5]);
    }
    return app.engine.onUpdate(dt => {
      wait -= dt;
      const { world } = app.voxels;
      if (wait > 0 || !world) return;
      wait = EVERY * (hub.calm() ? 2 : 1);
      if (!grates) look(world);
      const eye = app.engine.camera.position;
      if (eye.y > G + 14) return;
      for (let i = 0; i < grates.length; i++) {            // the next one in line that is near
        const g = grates[turn = (turn + 1) % grates.length];
        if (Math.abs(g[0] - eye.x) > NEAR || Math.abs(g[1] - eye.z) > NEAR) continue;
        at[0] = g[0]; at[1] = G + 0.05; at[2] = g[1];
        app.fx.burst('hub:steam', at);
        return;
      }
    }, ORDER.FX);
  });
}
