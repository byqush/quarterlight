// The glider and its wing, updrafts and boost rings in the browser. Parts in client/air/. Owner: W03.1.
import { MSG } from '../shared/ids.js';
import { hoopOf } from '../shared/defs/air.js';
import { glideMode, ringWatch } from './air/mode.js';
import { createThings } from './air/things.js';
import { createWings } from './air/wing.js';
import { sounds } from './air/sounds.js';

const HEARD = 26, FANS = 2;               // metres, and fans one can hear at once
const LISTEN = 0.5;                       // seconds between two looks for the nearest fans

export function air(app, motion) {
  const mode = glideMode(app, motion), things = createThings(app), { bus, player } = app;
  motion.modes.set('glide', mode);
  createWings(app);
  sounds(app);

  // ── rings ─────────────────────────────────────────────────────────────
  app.fx.define('motion:ring', [
    { shape: 'streak', count: 26, color: ['tint', '#fff2d2'], base: '#ffd27a', glow: 2.2, life: [0.25, 0.6], size: [0.018, 0.035], grow: 0.3, speed: [9, 20], cone: 0.24, radius: 1.5, drag: 1.6, extra: 0.09 },
    { shape: 'glint', count: 12, color: 'tint', base: '#ffd27a', glow: 1.8, life: [0.3, 0.8], size: [0.08, 0.17], speed: [1.5, 6], cone: 1.2, radius: 1.6, drag: 2 },
  ]);
  const hoop = {}, spot = [0, 0, 0], sent = { color: '', dir: [0, 0, 0] };
  function show(ring, side) {
    hoopOf(ring, hoop);
    spot[0] = hoop.x; spot[1] = hoop.y; spot[2] = hoop.z;
    sent.color = ring.data.color; sent.dir[0] = hoop.dx * side; sent.dir[1] = hoop.dy * side; sent.dir[2] = hoop.dz * side;
    things.flash(ring.id);
    app.fx.burst('motion:ring', spot, sent);
    app.audio.play('motion:ring', { at: spot });
  }
  const watch = ringWatch(app, mode, (ring, side) => {
    show(ring, side);
    motion.rumble(0.5, 0.7, 180);
    if (!motion.calm()) app.camera.fov(7, 420);
  });
  app.net.on(MSG.ring, ({ id, user }) => {
    const ring = app.props.get(id), who = app.players.get(user);
    if (!ring) return;
    hoopOf(ring, hoop);
    show(ring, who && who.vx * hoop.dx + who.vy * hoop.dy + who.vz * hoop.dz < 0 ? -1 : 1);
  });

  // ── the hum of fans ───────────────────────────────────────────────────
  const hums = new Map();                                             // prop -> loop
  let wait = 0;
  const far = u => Math.hypot(u.x - player.x, u.z - player.z, Math.max(0, u.y - player.y, player.y - u.y - u.data.height));
  app.engine.onUpdate(dt => {
    if ((wait -= dt) > 0) return;
    wait = LISTEN;
    const all = app.props.all('motion:updraft');
    if (!all.length && !hums.size) return;
    const near = all.filter(u => far(u) < HEARD).sort((a, b) => far(a) - far(b)).slice(0, FANS);
    for (const [u, loop] of hums) if (!near.includes(u)) { loop.stop(400); hums.delete(u); }
    for (const u of near) {
      const at = [u.x, Math.min(u.y + u.data.height, Math.max(u.y, player.y)), u.z], loop = hums.get(u), how = { at, volume: 0.5 + 0.3 * u.data.power, rate: 0.8 + 0.25 * u.data.power };
      if (loop) loop.set(how); else { const next = app.audio.loop('motion:updraft', how); if (next) hums.set(u, next); }
    }
  });
  bus.on('world:leave', () => { for (const loop of hums.values()) loop.stop(150); hums.clear(); watch.clear(); });
}
