// Other people on platforms. They are drawn 120 ms in the past, a platform is drawn now: without help a friend would hang beside the lift
// or sink into it. Whoever stands on something that moves is therefore drawn where the same spot of the platform is at this moment.
//
// Their reports also reach us with a trembling delay. So a rider is remembered in the coordinates of the platform: their own steps are
// added there, and what the reports say is followed softly.
import { FLAGS, ORDER } from '../../../../shared/constants.js';

const DELAY = 120;                       // ms other people are drawn late, while nobody knows better
const LOOK = 5;                          // frames between two looks for something under the feet
const HIGH = 0.45, WIDE = 0.35;          // metres the reports may be off and still count as standing on it
const FOLLOW = 5, BLEND = 9, LEAVE = 8;  // per second

export function riders(app, rig) {
  let list = [], frame = 0;
  const feet = { x: 0, y: 0, z: 0 };

  const fresh = p => ({ p, slot: null, x: 0, z: 0, weight: 0, ox: 0, oy: 0, oz: 0, turn: 0 });
  function people() {
    const known = new Map(list.map(r => [r.p, r]));
    list = app.players.all().filter(p => !p.me).map(p => known.get(p) ?? fresh(p));
  }
  app.bus.on('world:enter', people);
  app.bus.on('player:join', people);
  app.bus.on('player:leave', ({ player }) => { list = list.filter(r => r.p !== player); });
  app.bus.on('world:leave', () => { list = []; });

  /** Where p is as seen from a box at time t; null when they do not stand on it. */
  function stands(p, slot, t) {
    if (!slot.on) return null;
    const q = slot.pose(t), dy = p.y - q.y - slot.h[1];
    if (dy > HIGH || dy < -HIGH) return null;
    const dx = p.x - q.x, dz = p.z - q.z, c = Math.cos(q.yaw), s = Math.sin(q.yaw);
    feet.x = dx * c - dz * s; feet.y = dy; feet.z = dx * s + dz * c;
    return Math.abs(feet.x) < slot.h[0] + WIDE && Math.abs(feet.z) < slot.h[2] + WIDE ? feet : null;
  }
  function find(p, t) {
    for (const r of rig.all()) {
      const { x, z } = r.prop;
      if (Math.abs(x - p.x) > 80 || Math.abs(z - p.z) > 80 || r.prop.type === 'logic:door' || r.prop.type === 'logic:shutter') continue;
      for (let i = 0; i < r.slots.length; i++) if (stands(p, r.slots[i], t)) return r.slots[i];
    }
    return null;
  }

  // The kernel measures its own corrections against p.x, so what is added here is taken away again before it looks.
  app.engine.onUpdate(() => {
    for (let i = 0; i < list.length; i++) { const r = list[i], { p } = r; if (r.ox || r.oy || r.oz) { p.x -= r.ox; p.y -= r.oy; p.z -= r.oz; } }
  }, ORDER.ENTITIES - 1);

  app.engine.onUpdate(dt => {
    if (!list.length) return;
    const now = app.net.now();
    frame++;
    for (let i = 0; i < list.length; i++) {
      const r = list[i], { p } = r, grounded = (p.flags & FLAGS.GROUND) !== 0, then = now - (app.players._behind?.(p) || DELAY);
      if (r.slot && !(grounded && stands(p, r.slot, then))) r.slot = null;
      if (!r.slot && grounded && p.distance < 90 && (frame + i) % LOOK === 0) {
        r.slot = find(p, then);
        if (r.slot) { r.x = feet.x; r.z = feet.z; }
      }
      if (r.slot) ride(r, dt, now, then); else if (r.weight > 0) leave(r, dt); else continue;
      p.x += r.ox; p.y += r.oy; p.z += r.oz;
      const o = p.avatar.object;
      o.position.set(p.x, p.y, p.z);
      o.rotation.y = p.yaw + r.turn;
    }
  }, ORDER.ENTITIES + 1);

  function ride(r, dt, now, then) {
    const { p, slot } = r, old = slot.pose(then), before = old.yaw, ox = old.x, oz = old.z, q = slot.pose(now), c = Math.cos(q.yaw), s = Math.sin(q.yaw);
    // The faster it goes, the more a late report is worth in metres: then their own steps are trusted more than their place.
    const way = Math.hypot(q.x - ox, q.z - oz) + Math.abs(q.yaw - before) * Math.hypot(r.x, r.z), k = 1 - Math.exp(-FOLLOW * dt / (1 + way * 8));
    r.x += (p.vx * c - p.vz * s) * dt; r.z += (p.vx * s + p.vz * c) * dt;
    if (Math.abs(feet.x - r.x) > 1.2 || Math.abs(feet.z - r.z) > 1.2) { r.x = feet.x; r.z = feet.z; }
    r.x += (feet.x - r.x) * k; r.z += (feet.z - r.z) * k;
    r.weight = Math.min(1, r.weight + BLEND * dt);
    const w = r.weight;
    r.ox = (q.x + r.x * c + r.z * s - p.x) * w; r.oy = (q.y + slot.h[1] - p.y) * w; r.oz = (q.z - r.x * s + r.z * c - p.z) * w;
    r.turn = (q.yaw - before) * w;
  }
  function leave(r, dt) {
    const k = Math.exp(-LEAVE * dt);
    r.weight = Math.max(0, r.weight - LEAVE * 0.5 * dt);
    if (r.weight === 0) { r.ox = r.oy = r.oz = r.turn = 0; return; }
    r.ox *= k; r.oy *= k; r.oz *= k; r.turn *= k;
  }

  return { of: id => list.find(r => r.p.id === id) ?? null };
}
