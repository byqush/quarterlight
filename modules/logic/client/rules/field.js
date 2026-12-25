// Things in the field: spark, hold point, team pad, fall zone, and the ring under the feet of everybody who is in a team.
import { ORDER } from '../../../../shared/constants.js';
import { TEAMS } from '../../shared/ports.js';
import { emit } from './cabinet.js';
import { BRASS, BULB, INK, INK_HI, ROSE, ease, glass, paint, plain, put, shine } from './parts.js';

const FLOAT = 0.92;                      // height of a spark
const NEAR = 60;

// ── spark ─────────────────────────────────────────────────────────────────
function spark(kit, data) {
  const { THREE } = kit, bad = data.points < 0, color = data.color ?? BULB, lamp = glass(kit, color, 1.6), core = [], brass = paint(kit, BRASS);
  const part = (w, h, turn = 0) => { const g = new THREE.OctahedronGeometry(1, 0); g.scale(w, h, w); if (turn) g.rotateZ(turn); g.computeVertexNormals(); return new THREE.Mesh(g, lamp); };
  if (bad) for (let i = 0; i < 6; i++) core.push(part(0.055, 0.34, i * Math.PI / 6));             // spikes: better leave it alone
  else { core.push(part(0.12, 0.4)); for (const r of [Math.PI / 4, -Math.PI / 4, Math.PI / 2]) core.push(part(0.075, 0.26, r)); }
  const star = kit.join(kit.group(...core));
  star.position.y = FLOAT;
  const foot = kit.join(kit.group(kit.cyl(0.2, 0.25, 0.05, paint(kit, INK), [0, 0.025, 0], 14), kit.cyl(0.13, 0.13, 0.02, brass, [0, 0.058, 0], 12)));
  const body = kit.group(star, foot);
  body.userData = { star, lamp, here: true, size: 1 };
  return body;
}

// ── hold point ────────────────────────────────────────────────────────────
function hold(kit, data, prop) {
  const r = data.radius ?? 2.5, ink = paint(kit, INK), brass = paint(kit, BRASS), lamp = glass(kit, BULB, 0.5), n = Math.max(12, Math.round(r * 9)), { THREE } = kit;
  const post = kit.join(kit.group(kit.cyl(0.36, 0.44, 0.14, ink, [0, 0.07, 0], 18), kit.cyl(0.3, 0.3, 0.03, brass, [0, 0.155, 0], 18), kit.cyl(0.075, 0.1, 2.5, ink, [0, 1.4, 0], 12),
    kit.cyl(0.13, 0.13, 0.05, brass, [0, 1.5, 0], 12), kit.cyl(0.2, 0.12, 0.12, brass, [0, 2.7, 0], 14), kit.cyl(0.07, 0.2, 0.1, brass, [0, 3.31, 0], 14)));
  const bulb = kit.ball(0.27, lamp, [0, 3.0, 0]), bricks = [];
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; bricks.push(put(kit.box(r * 6.283 / n * 0.62, 0.09, 0.13, lamp, undefined, plain), [Math.sin(a) * r, 0, Math.cos(a) * r], [0, a, 0])); }
  const ring = kit.join(kit.group(...bricks)), pool = new THREE.Mesh(new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: BULB, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  pool.position.y = 0.03;
  pool.castShadow = false;
  const word = prop ? put(kit.sign('CONTESTED', { color: ROSE, size: 0.8, glow: 1.5 }), [0, 3.95, 0]) : null;      // over the lamp, to be read from outside the light. Not in pictures: it would make the lamp small there
  if (word) word.visible = false;
  const body = kit.group(post, bulb, ring, pool, word);
  body.userData = { lamp, ring, pool, word, hue: BULB, out: 0 };
  return body;
}

// ── team pad ──────────────────────────────────────────────────────────────
function pad(kit, data) {
  const team = TEAMS[data.team ?? 'a'], { THREE } = kit, cap = glass(kit, team.color, 0.55), dark = paint(kit, '#14161f');
  const base = kit.join(kit.group(kit.box(1.8, 0.05, 1.8, paint(kit, INK), [0, 0.025, 0]), ...[-0.86, 0.86].flatMap(v => [kit.box(1.8, 0.08, 0.06, paint(kit, BRASS), [0, 0.04, v], plain), kit.box(0.06, 0.08, 1.8, paint(kit, BRASS), [v, 0.04, 0], plain)])));
  const plate = kit.box(1.56, 0.06, 1.56, cap), sign = [];
  // Ember is a flame that points up, Teal a ring: to be told apart without colour
  if (data.team === 'b') sign.push(new THREE.Mesh(new THREE.RingGeometry(0.2, 0.36, 28).rotateX(-Math.PI / 2), dark));
  else { const g = new THREE.CircleGeometry(0.4, 3).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2); sign.push(new THREE.Mesh(g, dark)); }
  for (const s of sign) s.position.set(0, 0.032, -0.18);
  const name = kit.sign(team.name.toUpperCase(), { color: '#14161f', size: 0.36 });
  put(name, [0, 0.034, 0.5], [-Math.PI / 2, 0, 0]);
  const top = kit.group(plate, kit.join(kit.group(...sign)), name);
  top.position.y = 0.075;
  const body = kit.group(base, top);
  body.userData = { top, cap, down: false };
  return body;
}

/** Only seen while it is carried and in the shelf; the wiring view draws its real edges. */
function zone(kit, data, prop) {
  if (prop) return kit.group();
  const { w = 8, h = 1, d = 8 } = data, t = 0.06, mat = kit.mat({ color: ROSE, glow: ROSE, glowPower: 0.8 }), parts = [];
  for (const y of [t / 2, h - t / 2]) { for (const z of [-d / 2, d / 2]) parts.push(kit.box(w, t, t, mat, [0, y, z], plain)); for (const x of [-w / 2, w / 2]) parts.push(kit.box(t, t, d, mat, [x, y, 0], plain)); }
  for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) parts.push(kit.box(t, h, t, mat, [x, h / 2, z], plain));
  parts.push(kit.box(w * 0.94, 0.03, d * 0.94, paint(kit, INK_HI), [0, 0.02, 0], plain));
  return kit.group(kit.join(kit.group(...parts)));
}

export function field(app, tools, now) {
  const { gadgets } = tools;

  gadgets.model('logic:pickup', {
    build: spark,
    update(body, prop, state, dt, t) {
      const u = body.userData, here = !state.off && !state.got?.includes(now.myId), awake = now.awake(prop), hue = (prop.x * 1.7 + prop.z) % 6.28;
      if (here !== u.here) { u.here = here; if (here && awake) app.fx.burst('glow-motes', [prop.x, prop.y + FLOAT, prop.z], { color: prop.data.color, count: 8 }); }
      u.size = ease(u.size, here ? 1 : 0, here ? 6 : 22, dt);
      u.star.visible = u.size > 0.03;
      if (!u.star.visible) return;
      u.star.scale.setScalar(u.size * (awake ? 1 : 0.72));
      u.star.position.y = ease(u.star.position.y, awake ? FLOAT + Math.sin(t * 2.2 + hue) * 0.09 : 0.5, 5, dt);
      if (awake) u.star.rotation.y = t * 1.9 + hue;
      shine(u.lamp, awake ? 1.7 + Math.sin(t * 5 + hue) * 0.3 : 0.12);
    },
  });

  const holder = (state, prop) => (state.team ? TEAMS[state.team].color : state.by ? app.players.get(state.by)?.color ?? BULB : state.on ? BULB : state.fight ? ROSE : BULB);
  gadgets.model('logic:hold', {
    build: hold,
    show(body, prop, state, first) {
      if (!prop) return;
      const hue = holder(state, prop), at = [prop.x, prop.y + 3 * (prop.scale || 1), prop.z];
      body.userData.hue = hue;
      emit(app, `logic.hold.${prop.id}`, at, hue, state.on ? 14 : 6);
      if (!first && state.on) app.audio.play('switch:flip', { at });
      if (!first && state.fight) app.audio.play('neon:buzz', { at, volume: 0.6 });
      if (!first && (state.out ?? 0) !== body.userData.out) { app.fx.burst('shock', [prop.x, prop.y + 0.4, prop.z], { color: ROSE }); app.audio.play('logic:bump', { at }); }       // it has thrown everybody out
      body.userData.out = state.out ?? 0;
    },
    place(body, prop) { emit(app, `logic.hold.${prop.id}`, [prop.x, prop.y + 3 * (prop.scale || 1), prop.z], BULB, 6); },
    dispose(body, prop) { emit(app, `logic.hold.${prop.id}`, null); },
    update(body, prop, state, dt, t) {
      const u = body.userData, on = !!state.on, blink = state.fight && Math.sin(t * 16) > 0;
      shine(u.lamp, on ? 2.1 : state.fight ? (blink ? 1.6 : 0.2) : now.awake(prop) ? 0.7 : 0.3, u.hue);
      if (u.word) {
        const eye = app.engine.camera.position;
        u.word.visible = !!state.fight;
        if (state.fight) u.word.rotation.y = Math.atan2(eye.x - prop.x, eye.z - prop.z) - prop.yaw;
      }
      u.ring.position.y = ease(u.ring.position.y, on ? 0.09 : 0.0, 9, dt);
      const beat = on && state.since ? ((app.net.now() - state.since) / 1000 / prop.data.every) % 1 : 1;       // the light on the floor counts the points
      u.pool.material.opacity = ease(u.pool.material.opacity, on ? 0.1 + 0.22 * Math.max(0, 1 - beat) ** 2 : 0, 10, dt);
      u.pool.material.color.set(u.hue);
    },
  });

  gadgets.model('logic:team-pad', {
    build: pad,
    update(body, prop, state, dt) {
      const u = body.userData, k = (prop.scale || 1) * 0.95;
      let down = false;
      for (const p of app.players.all()) if (Math.abs(p.x - prop.x) < k && Math.abs(p.z - prop.z) < k && Math.abs(p.y - prop.y) < 0.5) down = true;
      if (down && !u.down) app.audio.play('switch:flip', { at: [prop.x, prop.y, prop.z] });
      u.down = down;
      u.top.position.y = ease(u.top.position.y, down ? 0.045 : 0.075, 20, dt);
      shine(u.cap, down || (now.mine.me?.team === prop.data.team && now.owner(prop) === now.mine.id) ? 1.3 : 0.5);
    },
  });

  gadgets.model('logic:reset', { build: zone });
  rings(app, now);
}

/** A ring of light under everybody who plays in a team. One draw call for all of them. */
function rings(app, now) {
  const { THREE } = app.engine, most = 60, m = new THREE.Matrix4(), color = new THREE.Color();
  const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.InstancedMesh(new THREE.RingGeometry(0.42, 0.54, 28).rotateX(-Math.PI / 2), mat, most);
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.visible = false;
  mesh.count = 0;
  app.engine.scene.add(mesh);
  app.engine.onUpdate(() => {
    let n = 0;
    for (const game of now.games.values()) {
      if (!game.teams || game.phase === 'idle') continue;
      for (let i = 0; i < game.players.length && n < most; i++) {
        const P = game.players[i], p = P.team && P.state !== 'out' ? app.players.get(P.id) : null;
        if (!p || p.distance > NEAR) continue;
        mesh.setMatrixAt(n, m.makeTranslation(p.x, p.y + 0.04, p.z));
        mesh.setColorAt(n++, color.set(TEAMS[P.team].color));
      }
    }
    if (!n && !mesh.visible) return;
    mesh.visible = n > 0;
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, ORDER.FX);
}
