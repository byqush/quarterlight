// Answers one can see and hear: lamp, chime, announcer, number screen and confetti cannon.
import { lightOf, pointOf } from '../gadgets.js';
import { BRASS, BULB, INK, INK_HI, PAPER, ROSE, STEEL, body, ease, fresh, glass, paint, put, ring, shine, solid } from './forge.js';
import { chimeSound } from './sounds.js';

const CHIME_WORDS = { bell: 'BELL', buzzer: 'BUZZER', win: 'FANFARE', fail: 'OH NO', coin: 'COIN', horn: 'HORN', cheer: 'CHEER', tick: 'RELAY' };

export function machines(app, model, steady) {
  const { audio, voxels } = app;

  // ── signal lamp ─────────────────────────────────────────────────────────
  // A brass hood sits over the globe while it is dark and slides up when it burns.
  const LIFT = 0.25;
  const lampId = prop => `logic.lamp:${prop.id}`;
  const burn = (b, prop) => { if (prop) voxels.emitter(lampId(prop), b.userData.on ? pointOf(prop, [0, 0.5, 0]) : null, lightOf(prop.data.color, prop.data.power)); };
  model('logic:lamp', {
    build(kit, data) {
      const ink = paint(kit, INK), brass = paint(kit, BRASS), globe = glass(kit, data.color, 0.03);
      const rods = [0, 1, 2].map(i => i / 3 * Math.PI * 2 + 0.5).map(a => kit.cyl(0.011, 0.011, 0.68, brass, [Math.sin(a) * 0.215, 0.56, Math.cos(a) * 0.215], 6));
      const still = solid(kit, kit.cyl(0.27, 0.29, 0.05, brass, [0, 0.025, 0], 18), kit.cyl(0.21, 0.26, 0.15, ink, [0, 0.12, 0], 18), kit.cyl(0.235, 0.235, 0.03, brass, [0, 0.21, 0], 18), kit.cyl(0.1, 0.13, 0.05, ink, [0, 0.24, 0], 12), ...rods);
      const hood = solid(kit, kit.lathe([[0.235, 0], [0.24, 0.02], [0.225, 0.1], [0.17, 0.19], [0.09, 0.235], [0.03, 0.25], [0.028, 0.29], [0, 0.3]], ink), kit.cyl(0.244, 0.244, 0.022, brass, [0, 0.012, 0], 16), kit.cyl(0.022, 0.034, 0.04, brass, [0, 0.3, 0], 8));
      const bulb = kit.ball(0.175, globe, [0, 0.42, 0]);
      hood.position.y = 0.36;
      const out = kit.group(still, hood, bulb);
      out.userData = { hood, globe, on: false };
      return out;
    },
    place: burn,
    show(b, prop, { on = false }, first) {
      const u = b.userData, was = u.on;
      u.on = on;
      shine(u.globe, on ? 2.1 : 0.03);
      if (first) { u.hood.position.y = 0.36 + (on ? LIFT : 0); if (prop) steady.forget(prop.id); burn(b, prop); return; }
      if (on === was) return;
      audio.play(on ? 'logic:lamp-on' : 'logic:lamp-off', { at: pointOf(prop, [0, 0.5, 0]) });
      steady.flip(prop.id, on, () => burn(b, prop));
    },
    update(b, prop, state, dt) {
      const { hood, on } = b.userData, y = 0.36 + (on ? LIFT : 0);
      if (hood.position.y !== y) hood.position.y = Math.abs(hood.position.y - y) < 0.001 ? y : ease(hood.position.y, y, 18, dt);
    },
    dispose(b, prop) { steady.forget(prop.id); voxels.emitter(lampId(prop), null); },
  });

  // ── chime ───────────────────────────────────────────────────────────────
  const RING = 1.1;                                              // seconds it goes on trembling
  model('logic:chime', {
    build(kit, data) {
      const ink = paint(kit, INK), hi = paint(kit, INK_HI), brass = paint(kit, BRASS), hole = paint(kit, '#0c0e16'), bulb = glass(kit, BULB, 0.04);
      const front = (m, y) => put(m, [0, y, 0.205], [Math.PI / 2, 0, 0]);
      const still = body(kit, [
        kit.box(0.58, 0.05, 0.44, brass, [0, 0.025, 0]), kit.box(0.54, 0.7, 0.4, ink, [0, 0.39, 0], { bevel: 0.03 }), kit.box(0.56, 0.022, 0.42, brass, [0, 0.745, 0]),
        front(kit.cyl(0.2, 0.2, 0.02, brass, null, 20), 0.47), front(kit.cyl(0.18, 0.18, 0.026, hole, null, 20), 0.47), front(kit.cyl(0.13, 0.13, 0.032, hi, null, 16), 0.47), front(kit.cyl(0.075, 0.075, 0.038, hole, null, 12), 0.47),
        front(kit.cyl(0.03, 0.05, 0.05, brass, null, 10), 0.47), kit.cyl(0.02, 0.02, 0.12, brass, [0.06, 0.8, 0], 8), kit.cyl(0.03, 0.045, 0.05, ink, [-0.19, 0.77, 0], 8),
      ], [{ text: CHIME_WORDS[data.sound] ?? '', w: 0.42, h: 0.1, at: [0, 0.17, 0.2015] }]);
      const gong = solid(kit, kit.lathe([[0.17, 0], [0.165, 0.03], [0.13, 0.09], [0.07, 0.125], [0, 0.135]], brass), kit.cyl(0.016, 0.026, 0.03, paint(kit, STEEL), [0, 0.142, 0], 8));
      const arm = solid(kit, kit.ball(0.05, bulb, [0, 0.14, 0]), kit.cyl(0.012, 0.016, 0.12, bulb, [0, 0.05, 0], 6));
      gong.position.set(0.06, 0.845, 0);
      arm.position.set(-0.19, 0.78, 0);
      arm.rotation.z = 0.35;
      const out = kit.group(still, gong, arm);
      out.userData = { gong, arm, bulb, n: 0, left: 0 };
      return out;
    },
    show(b, prop, { n }, first) {
      if (!fresh(b, n, first)) return;
      b.userData.left = RING;
      audio.play(chimeSound(prop.data.sound), { at: pointOf(prop, [0, 0.8, 0]) });
    },
    update(b, prop, state, dt) {
      const u = b.userData;
      if (u.left <= 0) return;
      u.left = Math.max(0, u.left - dt);
      const part = u.left / RING, shake = part * part;
      u.gong.rotation.z = Math.sin(u.left * 62) * 0.11 * shake;
      u.arm.rotation.z = part > 0.86 ? -0.5 : 0.35 - 0.85 * shake * Math.abs(Math.cos(u.left * 20));
      shine(u.bulb, u.left ? 0.3 + 1.9 * part : 0.04);
    },
  });

  // ── announcer ───────────────────────────────────────────────────────────
  const TALK = 1.6;
  model('logic:announcer', {
    build(kit) {
      const ink = paint(kit, INK), brass = paint(kit, BRASS), throat = glass(kit, BULB, 0.04);
      const still = body(kit, [
        kit.cyl(0.26, 0.3, 0.05, brass, [0, 0.025, 0], 16), kit.cyl(0.18, 0.25, 0.1, ink, [0, 0.1, 0], 16), kit.cyl(0.04, 0.055, 1.85, ink, [0, 1.05, 0], 10), kit.cyl(0.065, 0.065, 0.035, brass, [0, 1.62, 0], 10), kit.cyl(0.065, 0.065, 0.035, brass, [0, 0.6, 0], 10),
        kit.cyl(0.03, 0.055, 0.06, brass, [0, 2.0, 0], 10), kit.box(0.56, 0.17, 0.025, brass, [0, 1.36, 0.065]), kit.box(0.54, 0.15, 0.03, ink, [0, 1.36, 0.067]),
      ], [{ text: 'LISTEN', w: 0.5, h: 0.12, at: [0, 1.36, 0.0835] }]);
      const cone = kit.lathe([[0.05, 0], [0.06, 0.16], [0.095, 0.3], [0.17, 0.4], [0.27, 0.46]], paint(kit, '#b8432f')), lip = kit.cyl(0.285, 0.285, 0.022, brass, [0, 0.462, 0], 24), inner = kit.cyl(0.262, 0.262, 0.024, paint(kit, '#2a1016'), [0, 0.464, 0], 24);
      const horn = solid(kit, cone, lip, inner, kit.cyl(0.075, 0.085, 0.13, ink, [0, -0.03, 0], 12)), light = solid(kit, kit.lathe([[0.17, 0], [0.12, 0.03], [0.05, 0.075], [0, 0.085]], throat));
      light.position.y = 0.476;
      const head = put(kit.group(horn, light), [0, 1.9, 0.02], [Math.PI / 2 - 0.12, 0, 0]);
      const out = kit.group(still, head);
      out.userData = { head, throat, n: 0, left: 0 };
      return out;
    },
    show(b, prop, { n }, first) {
      if (!fresh(b, n, first)) return;
      b.userData.left = TALK;
      audio.play('logic:speak', { at: pointOf(prop, [0, 1.9, 0.4]) });
    },
    update(b, prop, state, dt) {
      const u = b.userData;
      if (u.left <= 0) return;
      u.left = Math.max(0, u.left - dt);
      const part = Math.min(1, u.left * 3), word = Math.abs(Math.sin(u.left * 13)) * part;
      u.head.scale.set(1 + word * 0.12, 1 + word * 0.2, 1 + word * 0.12);
      shine(u.throat, u.left ? 0.4 + 1.6 * word : 0.04);
    },
  });

  // ── number screen ───────────────────────────────────────────────────────
  const screenId = prop => `logic.screen:${prop.id}`;
  model('logic:screen', {
    build(kit, data) {
      const ink = paint(kit, INK), brass = paint(kit, BRASS), { THREE } = kit, canvas = document.createElement('canvas');
      canvas.width = 640; canvas.height = 352;
      const map = new THREE.CanvasTexture(canvas), mat = kit.mat({ map, color: '#ffffff', glow: '#ffffff', glowPower: 0.75, rough: 0.25, own: true });
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
      const still = solid(kit, kit.box(2.2, 1.3, 0.05, brass, [0, 0.65, 0.025]), kit.box(2.14, 1.24, 0.13, ink, [0, 0.65, 0.075], { bevel: 0.03 }),
        ...[-1, 1].flatMap(x => [-1, 1].map(y => put(kit.cyl(0.024, 0.03, 0.02, brass, null, 8), [x * 1.02, 0.65 + y * 0.57, 0.146], [Math.PI / 2, 0, 0]))));
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.96, 1.078), mat);
      face.position.set(0, 0.65, 0.1415);
      const out = kit.group(still, face);
      out.userData = { canvas, map, mat, title: data.title.toUpperCase(), color: data.color, v: null, flash: 0 };
      return out;
    },
    place(b, prop) { voxels.emitter(screenId(prop), pointOf(prop, [0, 0.65, 0.6]), lightOf(prop.data.color, 7)); },
    show(b, prop, { v = 0 }, first) {
      const u = b.userData;
      if (v === u.v) return;
      u.v = v;
      draw(u);
      if (first) return;
      u.flash = 1;
      audio.play('logic:screen', { at: pointOf(prop, [0, 0.6, 0.2]) });
    },
    update(b, prop, state, dt) {
      const u = b.userData;
      if (!u.flash) return;
      u.flash = Math.max(0, u.flash - dt * 3);
      u.mat.glowPower = 0.75 + u.flash * 0.9;
    },
    dispose(b, prop) { voxels.emitter(screenId(prop), null); },
  });

  /** Short enough for six places: 1234.5, 1.23M. */
  function digits(v) {
    const a = Math.abs(v), sign = v < 0 ? '-' : '';
    if (a >= 1e6) return `${sign}${(a / 1e6).toFixed(a >= 1e8 ? 0 : a >= 1e7 ? 1 : 2)}M`;
    if (a >= 1e5 && !Number.isInteger(a)) return `${sign}${Math.round(a)}`;
    return `${sign}${Number.isInteger(a) ? a : a.toFixed(a >= 1000 ? 1 : 2)}`;
  }
  function draw({ canvas, map, title, color, v }) {
    const pen = canvas.getContext('2d'), { width: w, height: h } = canvas, text = digits(v), places_ = Math.max(4, text.length);
    pen.fillStyle = '#05080c';
    pen.fillRect(0, 0, w, h);
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillStyle = PAPER;
    pen.font = '400 52px Bungee';
    const long = pen.measureText(title).width;
    if (long > w * 0.9) pen.font = `400 ${Math.floor(52 * w * 0.9 / long)}px Bungee`;
    pen.fillText(title, w / 2, 50);
    pen.globalAlpha = 0.35;
    pen.fillStyle = color;
    pen.fillRect(w * 0.06, 88, w * 0.88, 3);
    const top = title ? 224 : 180, size = Math.min(330, Math.floor(w * 0.92 / (places_ * 0.4)));
    pen.font = `400 ${size}px VT323`;
    pen.textAlign = 'right';
    const right = w / 2 + pen.measureText('8'.repeat(places_)).width / 2;
    pen.globalAlpha = 0.09;                                      // the segments that are not lit
    pen.fillText('8'.repeat(places_), right, top);
    pen.globalAlpha = 1;
    pen.shadowColor = color;
    pen.shadowBlur = 22;
    pen.fillText(text, right, top);
    pen.shadowBlur = 0;
    pen.fillStyle = 'rgba(0, 0, 0, 0.22)';
    for (let y = 96; y < h; y += 6) pen.fillRect(0, y, w, 2);
    map.needsUpdate = true;
  }

  // ── confetti cannon ─────────────────────────────────────────────────────
  const LEAN = 0.5, LOAD = 1.6;                                  // radians to the front, seconds until the next paper ball sits in the barrel
  model('logic:confetti', {
    build(kit) {
      const ink = paint(kit, INK), brass = paint(kit, BRASS), rose = paint(kit, ROSE), cream = paint(kit, PAPER);
      const wheel = x => [put(kit.cyl(0.2, 0.2, 0.05, ink, null, 16), [x, 0.2, 0], [0, 0, Math.PI / 2]), put(kit.cyl(0.06, 0.06, 0.07, brass, null, 8), [x, 0.2, 0], [0, 0, Math.PI / 2])];
      const still = solid(kit, ...wheel(-0.27), ...wheel(0.27), kit.box(0.06, 0.34, 0.24, ink, [-0.19, 0.3, 0]), kit.box(0.06, 0.34, 0.24, ink, [0.19, 0.3, 0]), kit.box(0.4, 0.05, 0.5, ink, [0, 0.14, -0.08]), kit.box(0.42, 0.02, 0.52, brass, [0, 0.17, -0.08]));
      const band = (y, h, mat, r = 0.145) => kit.cyl(r + 0.004, r, h, mat, [0, y, 0], 12);
      const barrel = solid(kit, kit.cyl(0.142, 0.07, 0.08, brass, [0, -0.13, 0], 12), band(-0.03, 0.14, rose), band(0.1, 0.12, cream), band(0.22, 0.12, rose), band(0.34, 0.12, cream), kit.cyl(0.175, 0.16, 0.05, brass, [0, 0.42, 0], 14), kit.cyl(0.13, 0.13, 0.056, paint(kit, '#0c0e16'), [0, 0.42, 0], 12));
      const paper = solid(kit, ...[[0, 0.46, 0, BULB], [0.06, 0.45, 0.03, '#38d6c4'], [-0.06, 0.45, 0.03, '#6aa8ff'], [0.01, 0.45, -0.065, ROSE]].map(([x, y, z, c]) => kit.cyl(0.03, 0.06, 0.06, paint(kit, c), [x, y, z], 7)));
      const gun = put(kit.group(barrel, paper), [0, 0.42, 0], [LEAN, 0, 0]);
      const out = kit.group(still, gun);
      out.userData = { gun, paper, n: 0, left: 0 };
      return out;
    },
    show(b, prop, { n }, first) {
      if (!fresh(b, n, first)) return;
      b.userData.left = LOAD;
      const from = pointOf(prop, [0, 0.42 + 0.5 * Math.cos(LEAN), 0.5 * Math.sin(LEAN)]), dir = [Math.sin(prop.yaw) * Math.sin(LEAN), Math.cos(LEAN), Math.cos(prop.yaw) * Math.sin(LEAN)];
      audio.play('logic:cannon', { at: from });
      app.fx.burst('confetti', from, { dir, count: 90, scale: 1.25 });
      app.fx.burst('smoke', from, { dir, count: 4, scale: 0.45, color: PAPER });
    },
    update(b, prop, state, dt) {
      const u = b.userData;
      if (u.left <= 0) return;
      u.left = Math.max(0, u.left - dt);
      const since = LOAD - u.left, kick = since < 0.05 ? since / 0.05 : Math.max(0, 1 - (since - 0.05) / 0.5) ** 2;
      u.gun.position.set(0, 0.42 - kick * 0.1 * Math.cos(LEAN), -kick * 0.1 * Math.sin(LEAN));
      u.gun.rotation.x = LEAN - kick * 0.12;
      const load = Math.max(0, (since - LOAD + 0.4) / 0.4);      // the next ball rises into the muzzle
      u.paper.visible = load > 0;
      u.paper.position.y = -0.1 * (1 - load);
    },
  });
}
