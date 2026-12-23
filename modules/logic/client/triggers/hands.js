// Triggers that are touched by hand: the two buttons and the lever.
import { pointOf } from '../gadgets.js';
import { BRASS, INK, INK_HI, STEEL, TEAL, body, clamp01, ease, fill, fresh, glass, paint, put, ring, shine, solid } from './forge.js';

const TRAVEL = 0.062;                    // metres the cap goes down
const LONG_REST = 1500;                  // a rest at least this long is worth a sound when it is over

/** Collar, cap and the ring that fills up while the button rests. Stands on y = 0 and looks up. */
function pusher(kit, color, r) {
  const capGlass = glass(kit, color, 1.3), ringGlass = glass(kit, color, 1.1);
  const cap = solid(kit, kit.lathe([[r, 0], [r, 0.085], [r * 0.93, 0.112], [r * 0.62, 0.136], [0, 0.146]], capGlass));
  const rest = put(ring(kit, r + 0.045, r + 0.075, ringGlass, { seg: 48 }), [0, 0.008, 0]);
  return { cap, rest, capGlass, ringGlass, group: kit.group(cap, rest) };
}
const collar = (kit, r) => [kit.cyl(r + 0.022, r + 0.034, 0.05, paint(kit, BRASS), [0, 0.02, 0], 24), kit.cyl(r + 0.09, r + 0.09, 0.012, paint(kit, '#0c0e16'), [0, 0, 0], 24)];

function finish(kit, object, part, data) {
  object.userData = { part, rest: data.rest * 1000, until: 0, n: 0, wasResting: false, low: 0 };
  return object;
}

export function hands(app, model) {
  const { audio } = app;
  const button = {
    show(b, prop, { n = 0, until = 0 }, first) {
      const u = b.userData;
      u.until = until;
      if (fresh(b, n, first)) audio.play('logic:press', { at: pointOf(prop, [0, 0.8, 0]) });
      if (first && prop) { u.low = until > app.net.now() ? 1 : 0; u.wasResting = u.low === 1; button.update(b, prop, null, 0, 0); }
    },
    update(b, prop, state, dt, t) {
      const u = b.userData, { cap, rest, capGlass } = u.part, left = u.until - app.net.now(), resting = left > 0;
      if (!resting && u.wasResting && u.rest >= LONG_REST && dt > 0) audio.play('logic:ready', { at: pointOf(prop, [0, 0.8, 0]) });
      u.wasResting = resting;
      u.low = dt > 0 ? ease(u.low, resting ? 1 : 0, resting ? 45 : 20, dt) : u.low;
      cap.position.y = -TRAVEL * u.low;
      shine(capGlass, resting ? 0.05 : 1.15 + 0.35 * Math.sin(t * 2.4));
      fill(rest, resting ? 1 - left / u.rest : 1);
    },
  };

  model('logic:button', {
    ...button,
    build(kit, data) {
      const ink = paint(kit, INK), hi = paint(kit, INK_HI), brass = paint(kit, BRASS), r = 0.15, part = pusher(kit, data.color, r);
      const still = body(kit, [
        kit.box(0.54, 0.06, 0.54, brass, [0, 0.03, 0]), kit.box(0.48, 0.1, 0.48, ink, [0, 0.1, 0]),
        kit.box(0.34, 0.6, 0.34, ink, [0, 0.43, 0], { bevel: 0.03 }), kit.box(0.36, 0.03, 0.36, brass, [0, 0.72, 0]),
        kit.box(0.12, 0.34, 0.012, hi, [-0.075, 0.43, 0.172]), kit.box(0.12, 0.34, 0.012, hi, [0.075, 0.43, 0.172]),
        kit.box(0.54, 0.2, 0.54, ink, [0, 0.84, 0], { bevel: 0.03 }), kit.box(0.56, 0.022, 0.56, brass, [0, 0.748, 0]),
        ...collar(kit, r).map(m => put(m, [0, m.position.y + 0.945, 0])),
      ], [{ text: data.label.toUpperCase(), w: 0.46, h: 0.12, at: [0, 0.84, 0.2715] }]);
      part.group.position.y = 0.952;
      return finish(kit, kit.group(still, part.group), part, data);
    },
  });

  model('logic:button-wall', {
    ...button,
    build(kit, data) {
      const ink = paint(kit, INK), brass = paint(kit, BRASS), r = 0.13, label = data.label.toUpperCase(), y = label ? 0.35 : 0.3, part = pusher(kit, data.color, r);
      const out = object => put(object, [0, y, 0.095], [Math.PI / 2, 0, 0]);
      const screws = [[-0.19, 0.06], [0.19, 0.06], [-0.19, 0.54], [0.19, 0.54]].map(([x, h]) => put(kit.cyl(0.014, 0.018, 0.014, brass, null, 8), [x, h, 0.094], [Math.PI / 2, 0, 0]));
      const still = body(kit, [
        kit.box(0.5, 0.6, 0.035, brass, [0, 0.3, 0.018]), kit.box(0.46, 0.56, 0.07, ink, [0, 0.3, 0.054], { bevel: 0.02 }), out(kit.group(...collar(kit, r))), ...screws,
      ], [{ text: label, w: 0.34, h: 0.1, at: [0, 0.1, 0.0905] }]);
      return finish(kit, kit.group(still, out(part.group)), part, data);
    },
  });

  const LEAN = 0.62;
  model('logic:lever', {
    build(kit) {
      const ink = paint(kit, INK), brass = paint(kit, BRASS), bulb = glass(kit, TEAL, 0.04);
      const cheek = z => put(kit.cyl(0.17, 0.17, 0.035, ink, null, 18), [0, 0.8, z], [Math.PI / 2, 0, 0]), rim = z => put(kit.cyl(0.182, 0.182, 0.014, brass, null, 18), [0, 0.8, z], [Math.PI / 2, 0, 0]);
      const still = body(kit, [
        kit.box(0.6, 0.06, 0.44, brass, [0, 0.03, 0]), kit.box(0.52, 0.72, 0.34, ink, [0, 0.42, 0], { bevel: 0.03 }), kit.box(0.54, 0.025, 0.36, brass, [0, 0.79, 0]),
        cheek(-0.09), cheek(0.09), rim(-0.09), rim(0.09), put(kit.cyl(0.03, 0.03, 0.26, brass, null, 10), [0, 0.86, 0], [Math.PI / 2, 0, 0]),
        put(kit.cyl(0.066, 0.075, 0.03, brass, null, 12), [0, 0.6, 0.175], [Math.PI / 2, 0, 0]),
      ], [
        { text: 'OFF', w: 0.18, h: 0.11, at: [-0.14, 0.4, 0.1715] }, { text: 'ON', w: 0.18, h: 0.11, at: [0.14, 0.4, 0.1715] },
      ]);
      const arm = solid(kit, kit.cyl(0.02, 0.028, 0.36, paint(kit, STEEL), [0, 0.18, 0], 8), kit.cyl(0.036, 0.036, 0.03, brass, [0, 0.33, 0], 8), kit.ball(0.072, paint(kit, '#d03b56'), [0, 0.4, 0]));
      const lamp = put(kit.ball(0.056, bulb), [0, 0.6, 0.19]);
      arm.position.set(0, 0.86, 0);
      const out = kit.group(still, arm, lamp);
      out.userData = { arm, bulb, goal: LEAN, on: false };
      arm.rotation.z = LEAN;
      return out;
    },
    show(b, prop, { on = false }, first) {
      const u = b.userData;
      u.goal = on ? -LEAN : LEAN;                                // left is off, right is on
      shine(u.bulb, on ? 1.6 : 0.04);
      if (first) u.arm.rotation.z = u.goal; else if (on !== u.on) audio.play(on ? 'logic:lever-on' : 'logic:lever-off', { at: pointOf(prop, [0, 0.9, 0]) });
      u.on = on;
    },
    update(b, prop, state, dt) {
      const { arm, goal } = b.userData, way = goal - arm.rotation.z;
      if (way) arm.rotation.z = Math.abs(way) < 0.002 ? goal : arm.rotation.z + way * clamp01(dt * 16);
    },
  });
}
