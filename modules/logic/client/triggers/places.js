// Triggers that notice you by themselves: plate, zone, beam and the arrival bell.
import { pointOf } from '../gadgets.js';
import { BRASS, INK, INK_HI, PAPER, STEEL, TEAL, body, clamp01, ease, fill, fresh, glass, paint, put, ring, shine, solid } from './forge.js';

const BEAM_Y = 0.6;                      // as in server/triggers.js

/** The twelve edges of a box, or only its eight corners when arm is shorter than an edge. */
function edges(kit, w, h, d, t, mat, arm = Infinity) {
  const out = [];
  for (const [len, across] of [[w, 0], [h, 1], [d, 2]]) {
    const size = [t, t, t], half = [w / 2, h / 2, d / 2], [a, b] = [0, 1, 2].filter(i => i !== across), short = Math.min(arm, len * 0.3);
    size[across] = arm === Infinity ? len + t : short;
    for (const sa of [-1, 1]) for (const sb of [-1, 1]) for (const s of arm === Infinity ? [0] : [-1, 1]) {
      const at = [0, 0, 0];
      at[a] = sa * half[a]; at[b] = sb * half[b]; at[across] = s * (len - short) / 2;
      at[1] += h / 2;
      out.push(kit.box(...size, mat, at, { bevel: 0 }));
    }
  }
  return out;
}

export function places(app, model, tools) {
  const { audio } = app, { THREE } = app.engine;

  // ── pressure plate ──────────────────────────────────────────────────────
  const UP = 0.055, DOWN = 0.022;
  model('logic:plate', {
    build(kit, data) {
      const ink = paint(kit, INK), brass = paint(kit, BRASS), hi = paint(kit, INK_HI), sole = paint(kit, PAPER), light = glass(kit, data.color, 1.5);
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => kit.cyl(0.03, 0.036, 0.018, brass, [x * 0.71, 0.05, z * 0.71], 8));
      const still = solid(kit, kit.box(1.6, 0.03, 1.6, brass, [0, 0.015, 0]), kit.box(1.55, 0.045, 1.55, ink, [0, 0.0235, 0]), ...corners);
      const foot = x => [kit.box(0.1, 0.008, 0.17, sole, [x, 0.0285, -0.06], { bevel: 0.004 }), kit.box(0.085, 0.008, 0.08, sole, [x, 0.0285, 0.095], { bevel: 0.004 })];
      const disc = solid(kit, kit.cyl(0.7, 0.72, 0.05, hi, [0, 0, 0], 28), kit.cyl(0.62, 0.62, 0.004, paint(kit, '#0c0e16'), [0, 0.0255, 0], 28), kit.cyl(0.46, 0.46, 0.008, hi, [0, 0.0255, 0], 24), ...foot(-0.1), ...foot(0.1));
      const lit = ring(kit, 0.485, 0.6, light, { gaps: data.people, seg: 64 });
      const top = kit.group(disc, put(lit, [0, 0.031, 0]));
      top.position.y = UP;
      const out = kit.group(still, top);
      out.userData = { top, lit, light, part: 0, goal: 0, on: false, n: 0 };
      fill(lit, 0);
      return out;
    },
    show(b, prop, { n = 0, on = false }, first) {
      const u = b.userData, before = u.n, was = u.on;
      u.n = n; u.on = on;
      u.goal = prop ? clamp01(n / prop.data.people) : 0;
      shine(u.light, on ? 1.9 : 0.75);
      if (first) { u.part = u.goal; u.top.position.y = on ? DOWN : UP; fill(u.lit, u.part); return; }
      if (on !== was) audio.play(on ? 'logic:plate-down' : 'logic:plate-up', { at: [prop.x, prop.y, prop.z] });
      else if (n > before) audio.play('logic:plate-one', { at: [prop.x, prop.y, prop.z] });
    },
    update(b, prop, state, dt) {
      const u = b.userData, y = u.on ? DOWN : u.n ? (UP + DOWN) / 2 : UP;
      if (Math.abs(u.top.position.y - y) > 0.0003) u.top.position.y = ease(u.top.position.y, y, 24, dt);
      if (u.part !== u.goal) { u.part = Math.abs(u.part - u.goal) < 0.01 ? u.goal : ease(u.part, u.goal, 14, dt); fill(u.lit, u.part); }
    },
  });

  // ── trigger zone ────────────────────────────────────────────────────────
  // Nobody sees it in a game. Builders do while the wires are shown, and everybody when the wright wants it.
  const wiresShown = () => app.store.get('role') !== 'visitor' && Boolean(tools.wiring?.on ?? app.store.get('logic.wires'));
  model('logic:zone', {
    build(kit, data, prop) {
      const { w, h, d } = data, t = Math.min(0.05, Math.min(w, h, d) * 0.08), line = glass(kit, TEAL, 0.9);
      const mist = kit.mat({ color: TEAL, glow: TEAL, glowPower: 0.12, opacity: 0.1, side: THREE.DoubleSide, own: true });
      const corners = solid(kit, ...edges(kit, w, h, d, t, line, 0.6)), frame = solid(kit, ...edges(kit, w, h, d, t * 0.8, line));
      const air = new THREE.Mesh(new THREE.BoxGeometry(w - t, h, d - t), mist);
      air.position.y = h / 2 + 0.01;
      air.renderOrder = 4;
      const out = kit.group(corners, frame, air);
      out.userData = { corners, frame, mist, line, n: 0 };
      if (prop) out.visible = false;
      return out;
    },
    show(b, prop, { n = 0 }, first) {
      const u = b.userData;
      u.corners.visible = !n;
      u.frame.visible = n > 0;                                   // the box closes around whoever is inside
      shine(u.line, n ? 1.6 : 0.8);
      u.mist.opacity = n ? 0.2 : 0.08;
      if (!first && n > u.n && b.visible) audio.play('logic:zone', { at: pointOf(prop, [0, 1, 0]) });
      u.n = n;
    },
    update(b, prop) { b.visible = prop.data.show || wiresShown(); },
  });

  // ── light beam ──────────────────────────────────────────────────────────
  // The first post stands where the gadget stands, the second one to its right, `length` metres away.
  const farPost = prop => `logic.beam:${prop.id}`;
  model('logic:beam', {
    build(kit, data) {
      const ink = paint(kit, INK), brass = paint(kit, BRASS), light = glass(kit, data.color, 1.6), l = data.length;
      const post = (x, way) => [
        kit.cyl(0.15, 0.18, 0.06, brass, [x, 0.03, 0], 16), kit.cyl(0.075, 0.085, 1.02, ink, [x, 0.56, 0], 14), kit.cyl(0.1, 0.085, 0.05, brass, [x, 1.09, 0], 14),
        kit.lathe([[0.1, 1.11], [0.085, 1.15], [0, 1.19]], ink).translateX(x), kit.box(0.2, 0.2, 0.2, ink, [x, BEAM_Y, 0]),
        put(kit.cyl(0.062, 0.074, 0.03, brass, null, 14), [x + way * 0.105, BEAM_Y, 0], [0, 0, -way * Math.PI / 2]),
      ];
      const still = solid(kit, ...post(0, 1), ...post(l, -1)), eyes = solid(kit, kit.ball(0.045, light, [0.115, BEAM_Y, 0]), kit.ball(0.045, light, [l - 0.115, BEAM_Y, 0]));
      const ray = kit.cyl(0.011, 0.011, 1, light, null, 6), way = kit.group(ray);
      ray.rotation.z = -Math.PI / 2;
      ray.position.x = 0.5;
      way.position.set(0.12, BEAM_Y, 0);
      way.scale.x = l - 0.24;
      const out = kit.group(still, eyes, way);
      out.userData = { ray: way, light, full: l - 0.24, goal: l - 0.24, on: false, off: false };
      return out;
    },
    place(b, prop) {
      const { yaw, scale: s } = prop, l = prop.data.length;
      app.physics.colliders.set(farPost(prop), [{ c: pointOf(prop, [l, 0.6, 0]), h: [0.14 * s, 0.6 * s, 0.14 * s], yaw }], { kind: 'prop', id: prop.id });
    },
    show(b, prop, { on = false, at = 0, off = false }, first) {
      const u = b.userData, was = u.on;
      u.on = on; u.off = off;
      u.goal = off ? 0 : on ? Math.max(0.02, Math.min(u.full, at / (prop?.scale || 1) - 0.36)) : u.full;       // up to the skin, not to the bones
      shine(u.light, off ? 0.03 : on ? 2.6 : 1.5);
      if (first) { u.ray.scale.x = Math.max(u.goal, 0.001); u.ray.visible = u.goal > 0; return; }
      if (on && !was) {
        const p = pointOf(prop, [u.goal + 0.12, BEAM_Y, 0]);
        audio.play('logic:beam-cut', { at: p });
        app.fx.burst('sparks', p, { color: prop.data.color, count: 8, scale: 0.5 });
      } else if (was && !on && !off) audio.play('logic:beam-back', { at: pointOf(prop, [0, BEAM_Y, 0]) });
    },
    update(b, prop, state, dt) {
      const u = b.userData, { scale } = u.ray;
      if (scale.x === u.goal) return;
      scale.x = u.goal < scale.x || Math.abs(u.goal - scale.x) < 0.02 ? Math.max(u.goal, 0.001) : ease(scale.x, u.goal, 16, dt);       // it breaks at once and comes back quickly
      u.ray.visible = u.goal > 0;
    },
    dispose(b, prop) { app.physics.colliders.remove(farPost(prop)); },
  });

  // ── arrival bell ────────────────────────────────────────────────────────
  const SWING = 2.6;                                             // seconds
  model('logic:arrival', {
    build(kit) {
      const ink = paint(kit, INK), brass = paint(kit, BRASS);
      const still = body(kit, [
        kit.cyl(0.2, 0.24, 0.05, brass, [0, 0.025, 0], 16), kit.cyl(0.14, 0.19, 0.08, ink, [0, 0.09, 0], 16), kit.cyl(0.035, 0.045, 1.2, ink, [0, 0.7, 0], 10), kit.cyl(0.052, 0.052, 0.03, brass, [0, 0.98, 0], 10),
        kit.tube([[0, 1.28, 0], [0, 1.4, 0], [0, 1.48, 0.07], [0, 1.48, 0.17], [0, 1.44, 0.22]], 0.022, ink), kit.cyl(0.036, 0.036, 0.03, brass, [0, 1.28, 0], 8),
        kit.box(0.34, 0.15, 0.025, brass, [0, 0.8, 0.05]), kit.box(0.32, 0.13, 0.03, ink, [0, 0.8, 0.052]),
      ], [{ text: 'HELLO', w: 0.29, h: 0.1, at: [0, 0.8, 0.0685] }]);
      const bell = solid(kit, kit.lathe([[0.15, -0.23], [0.135, -0.2], [0.1, -0.13], [0.085, -0.06], [0.05, -0.022], [0, -0.012]], brass), kit.cyl(0.135, 0.15, 0.012, paint(kit, '#6d4c20'), [0, -0.226, 0], 14),
        kit.cyl(0.01, 0.01, 0.06, paint(kit, STEEL), [0, -0.25, 0], 6), kit.cyl(0.02, 0.03, 0.045, paint(kit, STEEL), [0, -0.27, 0], 8), kit.cyl(0.016, 0.016, 0.04, brass, [0, 0, 0], 8));
      bell.position.set(0, 1.42, 0.22);
      const out = kit.group(still, bell);
      out.userData = { bell, n: 0, left: 0 };
      return out;
    },
    show(b, prop, { n }, first) {
      if (!fresh(b, n, first)) return;
      b.userData.left = SWING;
      audio.play('logic:arrival', { at: pointOf(prop, [0, 1.2, 0.2]) });
    },
    update(b, prop, state, dt) {
      const u = b.userData;
      if (u.left <= 0) return;
      u.left = Math.max(0, u.left - dt);
      u.bell.rotation.z = Math.sin((SWING - u.left) * 11) * 0.62 * (u.left / SWING) ** 1.6;
    },
  });
}
