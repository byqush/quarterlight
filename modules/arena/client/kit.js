// The arena kit in the browser: the post with its circle of light, the crate, the bell, and over each of them one line that says what it is up to or what is missing. Owner: W15.5.
// The server says it in the room state 'arena.k.<prop id>' { s, n }, see server/kit.js.
import { PROP, SIDE } from '../shared/ids.js';
import { BOSSES, KIT_LIMIT, KIT_STATE, clock } from '../shared/bosses.js';
import { FOES } from '../shared/foes.js';
import { clang, noise, tone } from './lib.js';
import { strip } from './bosses/press.js';

const NEAR = 16, CLOSE = 2.2;              // metres within which a line is shown, and from which on it steps aside
const HEIGHT = 0.3;                        // metres of a line of text
const OVER = { [PROP.post]: 3.95, [PROP.spawner]: 2.25, [PROP.bell]: 3.05 };
const RIM = { crew: ['#38d6c4', '#38d6c4'], each: ['#ff4f7b', '#ff4f7b'], teams: ['#ff7a3d', '#38d6c4'] };
const HIGH = 1.1, DEEP = 2.5;              // how far the wall of light reaches over and under the foot of the post: ground is seldom flat
const PX = 72;                             // canvas pixels per line

/** [words, 'bad' | 'ok'] or null for nothing. */
const WORDS = {
  [PROP.post]: {
    off: ['Switched off by a wire', 'ok'], many: [`Only ${KIT_LIMIT.posts} posts can work in one world`, 'bad'],
    bare: [`Nothing to fight yet. Put a machine crate or a boss bell nearby`, 'bad'], ready: ['Step into the light to fight', 'ok'],
  },
  [PROP.spawner]: {
    nopost: [`Needs an arena post within ${KIT_LIMIT.reach} m`, 'bad'], full: [`${KIT_LIMIT.machines} machines are the limit`, 'bad'],
    ready: ['Opens when somebody steps into the light', 'ok'], wired: ['Waits for its wire', 'ok'],
  },
  [PROP.bell]: { nopost: [`Needs an arena post within ${KIT_LIMIT.reach} m`, 'bad'], small: ['Needs more light: radius 10 or more', 'bad'], ready: null },
};

const VERT = /* glsl */`varying vec3 vAt; varying vec3 vWorld; void main() { vAt = position; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAG = /* glsl */`
uniform vec3 uA, uB; uniform float uTime, uOn; varying vec3 vAt; varying vec3 vWorld;
void main() {
  float turn = atan(vAt.x, vAt.z) / 6.28318 + 0.5, up = clamp((vAt.y) / ${HIGH.toFixed(2)}, 0.0, 1.0), k = vAt.y < 0.0 ? 0.55 : (1.0 - up) * (1.0 - up);
  float beads = smoothstep(0.35, 0.5, abs(fract(turn * 36.0 + uTime) - 0.5)) * 0.5 + 0.5, near = smoothstep(0.6, 3.0, distance(cameraPosition, vWorld));
  gl_FragColor = vec4(mix(uA, uB, step(0.5, fract(turn * 6.0))) * 1.25, k * beads * (0.16 + 0.5 * uOn) * near);
}`;

export function create(arena) {
  const { app } = arena, { THREE, scene } = app.engine, open = new Map();        // prop id -> what is drawn beside the model: line, rim
  const stateOf = id => app.store.get('state')?.[KIT_STATE + id] ?? null;

  const add = (name, d, make) => app.audio.define(`arena:kit-${name}`, { bus: 'sfx', volume: 0.7, near: 6, far: 60, seconds: 1, ...d, make });
  add('crate', { caption: 'A crate springs open' }, (ctx, out, at) => { noise(ctx, out, at, { f: 900, to: 260, gain: 0.7, d: 0.16 }); clang(ctx, out, at + 0.03, { f: 230, gain: 0.35, d: 0.4 }); tone(ctx, out, at, { f: 140, to: 60, gain: 0.5, d: 0.2 }); });
  add('light', { caption: 'A lamp comes on', volume: 0.5 }, (ctx, out, at) => { noise(ctx, out, at, { f: 3200, gain: 0.3, d: 0.03 }); tone(ctx, out, at + 0.02, { f: 110, to: 220, gain: 0.35, a: 0.04, d: 0.4, type: 'triangle' }); });
  add('bell', { caption: 'A heavy bell', seconds: 3.4, near: 16, far: 140, priority: 4, volume: 0.9 }, (ctx, out, at) => { [1, 2.01, 2.4, 3.02, 4.2, 5.4].forEach((k, i) => tone(ctx, out, at, { f: 147 * k, gain: 0.5 * 0.62 ** i, d: 3 / (1 + i * 0.7), type: i ? 'sine' : 'triangle' })); clang(ctx, out, at, { f: 420, gain: 0.25, d: 0.12 }); });

  // ── the line over a part ────────────────────────────────────────────────
  function paint(e, text, look) {
    const key = `${look}|${text}`;
    if (e.key === key) return;
    e.key = key;
    e.line?.material.map?.dispose(); e.line?.material.dispose(); e.line?.removeFromParent();
    e.line = null;
    if (!text) return;
    const c = document.createElement('canvas'), g = c.getContext('2d'), font = `600 ${PX * 0.56}px Barlow, sans-serif`;
    g.font = font;
    const w = c.width = Math.ceil(g.measureText(text).width + PX * 0.9), hgt = c.height = PX;
    g.fillStyle = 'rgba(13,16,32,.94)'; g.fillRect(0, 0, w, hgt);
    g.fillStyle = look === 'bad' ? '#ff7a3d' : '#38d6c4'; g.fillRect(0, 0, 8, hgt);
    g.font = font; g.textBaseline = 'middle'; g.fillStyle = '#f5ecdd'; g.fillText(text, PX * 0.45, hgt * 0.53);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    e.line = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
    e.line.scale.set(w / hgt * HEIGHT, HEIGHT, 1);
    e.line.renderOrder = 12;
    scene.add(e.line);
  }
  function entry(prop) {
    let e = open.get(prop.id);
    if (!e) open.set(prop.id, e = { line: null, key: '', rim: null, look: '', s: null, k: 0 });
    return e;
  }
  function drop(prop) {
    const e = open.get(prop.id);
    if (!e) return;
    open.delete(prop.id);
    paint(e, '', '');
    unring(e);
  }
  function show(prop) {
    const e = entry(prop), st = stateOf(prop.id), was = e.s, words = st ? WORDS[prop.type][st.s] : null, { camera } = app.engine;
    if (st?.s !== was) { e.s = st?.s ?? null; if (was !== null) change(prop, was, e.s); }
    // while one fights nobody reads what a crate waits for; what is missing stays
    const quiet = !words || (words[1] === 'ok' && arena.me().bout), x = prop.x, y = prop.y + OVER[prop.type] * (prop.scale || 1), z = prop.z;
    paint(e, quiet ? '' : words[0], words?.[1]);
    if (e.line) {
      const d = Math.hypot(camera.position.x - x, camera.position.y - y, camera.position.z - z);
      e.line.position.set(x, y, z);
      e.line.visible = d < NEAR;
      e.line.material.opacity = Math.min(1, Math.max(0, (NEAR - d) / 3), Math.max(0.15, (d - CLOSE) / 1.5));
      e.line.scale.setScalar(Math.min(1.5, Math.max(0.7, d / 7)) * HEIGHT); e.line.scale.x *= e.line.material.map.image.width / PX;
    }
    return { e, st };
  }
  function change(prop, was, now) {
    const at = [prop.x, prop.y + 1, prop.z];
    if (prop.type === PROP.spawner && now === 'out') { app.audio.play('arena:kit-crate', { at }); app.fx.burst('dust', at, { scale: 1.4 }); }
    if (prop.type === PROP.bell && now === 'out') { app.audio.play('arena:kit-bell', { at: [prop.x, prop.y + 2, prop.z] }); entry(prop).swing = performance.now(); }
    if (prop.type === PROP.post && (was === 'off' || now === 'off')) app.audio.play('arena:kit-light', { at: [prop.x, prop.y + 3, prop.z] });
  }

  // ── the post ────────────────────────────────────────────────────────────
  function ring(e, prop, r, sides) {
    const key = `${r}|${sides}`;
    if (e.look !== key) {
      unring(e);
      e.look = key;
      const geo = new THREE.CylinderGeometry(r, r, HIGH + DEEP, Math.max(36, Math.round(r * 5)), 1, true);
      geo.translate(0, (HIGH - DEEP) / 2, 0);
      e.rim = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        uniforms: { uA: { value: new THREE.Color(RIM[sides][0]) }, uB: { value: new THREE.Color(RIM[sides][1]) }, uTime: { value: 0 }, uOn: { value: 0 } } }));
      e.rim.renderOrder = 5;
      scene.add(e.rim);
    }
    e.rim.position.set(prop.x, prop.y + 0.02, prop.z);
  }
  function unring(e) { if (!e.rim) return; e.rim.removeFromParent(); e.rim.geometry.dispose(); e.rim.material.dispose(); e.rim = null; e.look = ''; }

  app.props.model(PROP.post, {
    build(kit, data, prop) {
      const steel = kit.mat({ color: '#2b2d38', rough: 0.45, metal: 0.5 }), enamel = kit.mat({ color: '#a34a2c', rough: 0.45, metal: 0.15 }), brass = kit.mat({ color: '#c9973f', rough: 0.3, metal: 0.7 });
      const lamp = kit.mat({ color: '#ffd9a0', glow: '#ffc873', glowPower: prop ? 0.2 : 2, own: true }), g = kit.group();
      g.add(kit.cyl(0.34, 0.4, 0.22, steel, [0, 0.11, 0], 18), kit.cyl(0.075, 0.1, 2.9, steel, [0, 1.6, 0], 12), kit.cyl(0.13, 0.13, 0.12, brass, [0, 1.42, 0], 14), kit.cyl(0.13, 0.13, 0.12, brass, [0, 2.86, 0], 14),
        kit.box(0.36, 0.5, 0.2, enamel, [0, 1.1, 0.12], { bevel: 0.03 }), kit.cyl(0.42, 0.16, 0.26, enamel, [0, 3.16, 0], 20), kit.ball(0.09, brass, [0, 3.36, 0]));
      for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; g.add(kit.tube([[Math.sin(a) * 0.1, 2.75, Math.cos(a) * 0.1], [Math.sin(a) * 0.36, 2.85, Math.cos(a) * 0.36], [Math.sin(a) * 0.4, 3.05, Math.cos(a) * 0.4]], 0.02, brass)); }
      const out = kit.group(kit.join(g), kit.cyl(0.36, 0.3, 0.09, lamp, [0, 3.0, 0], 20));
      const [a, b] = RIM[data.sides ?? 'crew'], lights = [a, b].map((c, i) => kit.box(0.09, 0.09, 0.03, kit.mat({ color: c, glow: true, glowPower: 1.6 }), [i ? 0.08 : -0.08, 1.22, 0.225], { bevel: 0.01 }));
      out.add(...lights, strip(kit, 0.36, 0.12, [0, 0.93, 0.225]));
      out.userData = { lamp, reach: (data.r ?? 12) + 2 };
      return out;
    },
    data(view) { view.userData.stale = true; },
    update(view, prop, dt, t) {
      const { e, st } = show(prop), d = { r: 12, sides: 'crew', ...prop.data }, on = !!st && st.s !== 'off' && st.s !== 'many';
      ring(e, prop, d.r, d.sides);
      e.k += ((on ? 1 : 0) - e.k) * Math.min(1, dt * 6);
      e.rim.material.uniforms.uOn.value = st?.s === 'fight' ? e.k : e.k * 0.65;
      e.rim.material.uniforms.uTime.value = arena.calm() ? 0 : t * 0.12 % 1;
      view.userData.lamp.glowPower = 0.15 + e.k * (st?.s === 'fight' ? 2.4 : 1.5);
    },
    dispose(view, prop) { drop(prop); },
  });

  // ── the crate ───────────────────────────────────────────────────────────
  app.props.model(PROP.spawner, {
    build(kit, data) {
      const wood = kit.mat({ color: '#6b4a34', rough: 0.85 }), plank = kit.mat({ color: '#7d5a40', rough: 0.85 }), steel = kit.mat({ color: '#3a3c48', rough: 0.45, metal: 0.5 }), inside = kit.mat({ color: '#ff4f7b', glow: true, glowPower: 1.3 });
      const g = kit.group(kit.box(1.44, 1.3, 1.44, wood, [0, 0.72, 0], { bevel: 0.02 }));
      for (const s of [-1, 1]) for (const y of [0.28, 0.72, 1.16]) g.add(kit.box(1.5, 0.36, 0.05, plank, [0, y, s * 0.735], { bevel: 0.015 }), kit.box(0.05, 0.36, 1.5, plank, [s * 0.735, y, 0], { bevel: 0.015 }));
      for (const x of [-0.72, 0.72]) for (const z of [-0.72, 0.72]) g.add(kit.box(0.14, 1.42, 0.14, steel, [x, 0.71, z], { bevel: 0.02 }));
      const lid = kit.group(kit.join(kit.group(kit.box(1.58, 0.14, 1.58, plank, [0, 0.07, 0.79], { bevel: 0.03 }), kit.box(1.6, 0.05, 0.12, steel, [0, 0.15, 0.3], { bevel: 0.01 }), kit.box(1.6, 0.05, 0.12, steel, [0, 0.15, 1.28], { bevel: 0.01 }))));
      lid.position.set(0, 1.4, -0.79);
      const glow = kit.box(1.3, 0.04, 1.3, inside, [0, 1.38, 0], { bevel: 0 });
      glow.visible = false;
      const def = FOES[data.foe] ?? FOES.meter, label = kit.sign(`${def.title.toUpperCase()} x${data.count ?? 3}`, { color: '#141020', back: '#d9a03a', size: 0.24 });
      const [w] = label.userData.size;
      label.scale.setScalar(Math.min(1, 1.2 / w)); label.position.set(0, 0.78, 0.8);
      const out = kit.group(kit.join(g), lid, glow, label, strip(kit, 1.3, 0.14, [0, 0.3, 0.765]));
      out.userData = { lid, glow, k: 0 };
      return out;
    },
    update(view, prop, dt) {
      const { st } = show(prop), u = view.userData, want = st?.s === 'out' ? 1 : 0;
      if (Math.abs(want - u.k) < 0.002 && u.k === want) return;
      u.k += (want - u.k) * Math.min(1, dt * 9);
      if (Math.abs(want - u.k) < 0.004) u.k = want;
      u.lid.rotation.x = -u.k * 1.9;
      u.glow.visible = u.k > 0.05;
    },
    dispose(view, prop) { drop(prop); },
  });

  // ── the bell ────────────────────────────────────────────────────────────
  /** Three lines of the hall: who was fastest. */
  function times(kit, top) {
    const rows = top.length ? top.map((r, i) => `${i + 1} ${r.initials || r.name.slice(0, 3).toUpperCase()} ${clock(r.ms)}`) : ['NOBODY YET'], g = kit.group();
    g.add(kit.box(1.9, 1.5, 0.08, kit.mat({ color: '#141020', rough: 0.5 }), [0, 0, 0], { bevel: 0.02 }));
    for (const x of [-0.7, 0.7]) g.add(kit.box(0.09, 0.7, 0.09, kit.mat({ color: '#2b2d38', rough: 0.45, metal: 0.55 }), [x, -0.92, -0.06], { bevel: 0.01 }));
    ['FASTEST', ...rows].forEach((text, i) => { const s = kit.sign(text, { color: i ? '#f5ecdd' : '#ff7a3d', size: i ? 0.3 : 0.26, font: i ? 'vt323' : 'bungee' }), [w] = s.userData.size; s.scale.setScalar(Math.min(1, 1.7 / w)); s.position.set(0, 0.55 - i * 0.34, 0.05); g.add(s); });
    return g;
  }
  app.props.model(PROP.bell, {
    build(kit, data, prop) {
      const iron = kit.mat({ color: '#2b2d38', rough: 0.45, metal: 0.55 }), brass = kit.mat({ color: '#b8862f', rough: 0.28, metal: 0.8 }), rope = kit.mat({ color: '#a8432f', rough: 0.9 }), g = kit.group();
      g.add(kit.box(1.5, 0.2, 1, iron, [0, 0.1, 0], { bevel: 0.04 }), kit.box(1.5, 0.14, 0.2, iron, [0, 2.5, 0], { bevel: 0.03 }));
      for (const x of [-0.62, 0.62]) g.add(kit.box(0.14, 2.4, 0.18, iron, [x, 1.3, 0], { bevel: 0.03 }), kit.tube([[x, 0.2, 0.42], [x, 1.1, 0.06]], 0.045, iron), kit.tube([[x, 0.2, -0.42], [x, 1.1, -0.06]], 0.045, iron));
      const swing = kit.join(kit.group(kit.lathe([[0, 0], [0.12, 0], [0.2, -0.08], [0.24, -0.35], [0.32, -0.6], [0.44, -0.72], [0.4, -0.76], [0.28, -0.62], [0, -0.55]], brass), kit.ball(0.1, iron, [0, -0.76, 0]), kit.tube([[0, -0.8, 0], [0, -1.3, 0]], 0.022, rope), kit.cyl(0.05, 0.06, 0.18, rope, [0, -1.38, 0], 10)));
      swing.position.y = 2.42;
      const boss = BOSSES[data.boss] ?? BOSSES.magnet, plate = kit.sign(boss.title, { color: '#f5ecdd', back: '#8a2f2a', size: 0.22 }), [w] = plate.userData.size;
      plate.scale.setScalar(Math.min(1, 1.3 / w)); plate.position.set(0, 0.46, 0.46); plate.rotation.x = -0.25;
      const out = kit.group(kit.join(g), swing, plate);
      out.userData = { swing, kit, board: null, top: null };
      if (prop && arena.inYard()) out.userData.hall = true;
      return out;
    },
    update(view, prop, dt) {
      const u = view.userData, hall = u.hall ? arena.bosses?.hall?.() : null;
      if (!u.hall) show(prop);
      else {
        const e = entry(prop), key = JSON.stringify(hall?.top ?? []);
        if (hall && hall.phase !== e.s) { if (e.s !== null && hall.phase === 'fight') { e.swing = performance.now(); app.audio.play('arena:kit-bell', { at: [prop.x, prop.y + 2, prop.z] }); } e.s = hall.phase; }
        if (hall && key !== u.top) {
          u.top = key;
          if (u.board) { u.board.removeFromParent(); app.engine.dispose(u.board); }
          view.add(u.board = times(u.kit, hall.top));
          u.board.position.set(2.1, 1.25, 0); u.board.rotation.y = -0.25;
          app.engine.lit(view);
        }
      }
      const at = open.get(prop.id)?.swing, t = at ? (performance.now() - at) / 1000 : 9;
      u.swing.rotation.z = t < 5 ? Math.sin(t * 6.5) * 0.55 * Math.exp(-t * 0.8) : 0;
    },
    async use(prop) {
      try { await arena.bosses?.ring?.(prop); app.ui.closeAll(); } catch (err) { app.ui.toast(err.message, { kind: 'warn', ms: 5000 }); }
    },
    dispose(view, prop) { drop(prop); },
  });

  app.bus.on('world:leave', () => { for (const id of [...open.keys()]) drop({ id }); });

  // ── the first step into a light of somebody's world ─────────────────────
  let wasIn = false;
  app.engine.onUpdate(() => {
    const me = arena.me(), on = me.kind === 'post';
    if (on === wasIn) return;
    wasIn = on;
    if (!on) return;
    const team = me.side === SIDE.ember ? 'You fight for ember. ' : me.side === SIDE.teal ? 'You fight for teal. ' : '';
    app.tryUse('shell')?.hint?.(team ? `arena.post.${me.side}` : 'arena.post', `${team}[[${arena.arms?.sign?.('arena.strike') ?? 'arena.strike'}]] strikes. A lit shape on the floor shows where a blow lands. Leave the light to stop.`, { once: !team });
  }, 706);
  return {};
}
