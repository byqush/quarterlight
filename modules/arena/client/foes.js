// The machines in the browser: their state from frame to frame, the one lit part, their voices. Shapes and poses: foes/models.js, drawing: foes/parts.js. Owner: W15.3.
// ent.object is an invisible box of the right size: rays, cameras and fight/feel.js (which lets a struck model stand still for a moment) work with it, and what is drawn follows it.
import { ENT, RES, TELL } from '../shared/ids.js';
import { FOES } from '../shared/foes.js';
import { createParts } from './foes/parts.js';
import { defineSounds } from './foes/sounds.js';

const SIGNS = new Set(['hit', 'spit', 'charge', 'slam', 'sweep']);
const STRIDE = { meter: 4.6, till: 5.2, clamp: 5, stamp: 0, turnstile: 3 };       // radians of the walk per metre
const LIGHT_MS = 180, NEVER = 99;
const FULL_LIGHT = [0, 0, 0, 1];

export function create(arena) {
  const { app } = arena, { THREE } = app.engine, live = new Map(), broken = new Map(), parts = createParts(app);
  const matrix = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), tilt = new THREE.Quaternion(), pose = new THREE.Quaternion(), axis = new THREE.Vector3(), lamp = new THREE.Color();
  const IDLE = new THREE.Color('#f5ecdd').multiplyScalar(0.62), AMBER = new THREE.Color('#ff9d2e').multiplyScalar(1.15), ROSE = new THREE.Color('#ff2f63').multiplyScalar(1.7);
  const boxes = new Map();
  let stepAt = 0;
  defineSounds(app);

  function box(def) {
    let b = boxes.get(def.id);
    if (!b) { boxes.set(def.id, b = { g: new THREE.BoxGeometry(def.r * 2, def.h, def.r * 2).translate(0, def.h / 2, 0), m: new THREE.MeshBasicMaterial() }); b.g.userData.shared = b.m.userData.shared = true; }
    const mesh = new THREE.Mesh(b.g, b.m), group = new THREE.Group();
    mesh.visible = false;
    group.add(mesh);
    return group;
  }

  app.ents.type(ENT.foe, {
    create(ent) {
      const def = FOES[ent.state.kind] ?? FOES.meter, object = box(def);
      live.set(ent.id, {
        ent, def, object, seed: ent.netId % 17, t: 0, dt: 0, walk: ent.netId, go: 0, v: new Float32Array(8), act: null, sign: null, u: 0, since: 0, after: NEVER, did: null,
        light: [...FULL_LIGHT], goal: [...FULL_LIGHT], lookAt: 0, ground: ent.y, hurtAt: -9, hurtX: 0, hurtZ: 0, smokeAt: 0, flash: 0,
      });
      return object;
    },
    /** A new act: its sound begins with the sign. */
    state(ent, patch) {
      const s = live.get(ent.id), a = patch.act;
      if (!s || !a) return;
      if (SIGNS.has(a.n)) app.audio.play(`arena:foe-${a.n}`, { at: [ent.x, ent.y + 1, ent.z] });
      else if (a.n === 'stun') { app.audio.play('arena:foe-stun', { at: [ent.x, ent.y + 1, ent.z] }); app.fx.burst('zap', [ent.x, ent.y + s.def.h, ent.z], { color: '#ffb648' }); }
    },
    dispose(ent) {
      const s = live.get(ent.id), from = broken.get(ent.id);
      live.delete(ent.id); broken.delete(ent.id);
      if (!s) return;
      place(s);
      if (from) { parts.shatter(s.def.id, matrix, put => parts.model(s.def.id).pose(put, s), s.light, from); app.fx.burst('coin', [ent.x, ent.y + s.def.h * 0.7, ent.z], { count: 3 + s.def.worth * 2 }); }
      else if (app.store.get('mode') !== 'travel') app.fx.burst('smoke', [ent.x, ent.y + s.def.h * 0.5, ent.z], { color: '#5a5566' });
    },
  });

  app.net.on(TELL.hurt, d => {
    const s = live.get(d.to);
    if (!s) return;
    const x = d.from ? d.at[0] - d.from[0] : 0, z = d.from ? d.at[2] - d.from[2] : 0, l = Math.hypot(x, z) || 1;
    if (d.res === RES.broken) { broken.set(d.to, [x / l * 4.5, 0, z / l * 4.5]); return; }
    if (!d.n) return;
    s.hurtAt = app.engine.time; s.hurtX = x / l; s.hurtZ = z / l;
  });

  /** Where the machine stands now, tipped a little by the last blow, in `matrix`. */
  function place(s) {
    const { position, quaternion } = s.object, k = Math.max(0, 1 - (app.engine.time - s.hurtAt) / 0.28);
    pose.copy(quaternion);
    if (k > 0) pose.premultiply(tilt.setFromAxisAngle(axis.set(s.hurtZ, 0, -s.hurtX), k * k * (s.def.r > 0.8 ? 0.08 : 0.26)));
    matrix.compose(position, pose, one);
  }

  /** The one lit part: calm while it looks about, amber when the sign begins, rose before the blow, out while it is spent. */
  function lampOf(s) {
    if (s.sign) { const k = Math.min(1, Math.max(0, (s.u - 0.38) / 0.18)); lamp.copy(AMBER).lerp(ROSE, k).multiplyScalar(0.75 + s.u * 0.6); return; }
    lamp.copy(IDLE);
    if (s.act === 'spent') lamp.multiplyScalar(0.12);
    else if (s.act === 'stun') lamp.copy(AMBER).multiplyScalar(arena.flashes() && Math.sin(s.t * 16) > 0 ? 0.5 : 0.18);
    else if (s.ent.state.hp < s.ent.state.max * 0.4) lamp.multiplyScalar(arena.flashes() ? 0.55 + 0.35 * Math.sin(s.t * 7 + s.seed) : 0.5);
  }

  function advance(s, dt, t, now, clock) {
    const { ent, def } = s, { act } = ent.state;
    s.dt = dt; s.t = t;
    const speed = Math.hypot(ent.vx, ent.vz);
    s.go += (Math.min(1, speed / (def.speed * 0.7)) - s.go) * (1 - Math.exp(-9 * dt));
    if (speed < 0.25 && s.go < 0.05) s.go = 0;
    const before = s.walk;
    s.walk += speed * dt * STRIDE[def.id];
    if (def.id !== 'stamp' && Math.floor(before / Math.PI) !== Math.floor(s.walk / Math.PI) && clock - stepAt > 80 && Math.hypot(ent.x - app.player.x, ent.z - app.player.z) < 14) { stepAt = clock; app.audio.play('arena:foe-step', { at: [ent.x, ent.y, ent.z], rate: def.r > 0.8 ? 0.6 : 1 }); }

    s.act = act?.n ?? null; s.sign = act && SIGNS.has(act.n) ? act.n : null;
    s.after += dt;
    if (act) { s.u = Math.min(1, Math.max(0, (now - act.at) / (act.until - act.at))); s.since = Math.max(0, (now - act.at) / 1000); }
    if (s.sign) s.did = act; else if (s.act === 'stun') s.did = null;
    if (s.did && now >= s.did.until) {                         // the blow itself, once
      const { n } = s.did, at = [ent.x, ent.y + 0.4, ent.z];
      s.did = null; s.after = 0;
      app.audio.play(`arena:foe-did-${n}`, { at });
      if (n === 'slam') { app.fx.burst('dust', at, { count: 22, scale: 2 }); app.fx.burst('shock', [ent.x, ent.y + 0.1, ent.z], { color: '#ff7a3d', scale: 1.4 }); }
      if (n === 'charge') app.fx.burst('sparks', at, { count: 18 });
    }
    if (ent.state.hp < ent.state.max * 0.4 && clock > s.smokeAt) { s.smokeAt = clock + 500 + Math.random() * 500; app.fx.burst('smoke', [ent.x, ent.y + def.h * 0.8, ent.z], { color: '#4a4656', count: 2, scale: 0.6 }); }

    if (clock > s.lookAt) {
      s.lookAt = clock + LIGHT_MS * (0.8 + Math.random() * 0.4);
      if (app.voxels.world) {
        app.voxels.light(ent.x, ent.y + 0.8, ent.z, s.goal);
        if (def.flies) { const hit = app.voxels.world.raycast([ent.x, ent.y + 0.2, ent.z], [0, -1, 0], 20); s.ground = hit ? ent.y + 0.2 - hit.t : ent.y; }
      }
    }
    const k = 1 - Math.exp(-8 * dt);
    for (let i = 0; i < 4; i++) s.light[i] += (s.goal[i] - s.light[i]) * k;
  }

  app.engine.onUpdate((dt, t) => {
    if (!live.size && !parts.busy) { if (shown) { shown = false; parts.clear(); } return; }
    shown = true;
    const now = arena.now(), clock = performance.now(), eye = app.engine.camera.position, behind = Math.hypot(eye.x - app.player.x, eye.z - app.player.z) > 1;
    parts.begin();
    for (const s of live.values()) {
      advance(s, dt, t, now, clock);
      place(s); lampOf(s);
      const o = s.object.position;
      if (behind && Math.hypot(eye.x - o.x, eye.z - o.z) < s.def.r + 0.75 && eye.y > o.y - 0.4 && eye.y < o.y + s.def.h + 0.4) continue;       // between a person and their own camera: it would be the whole picture
      const flash = Math.max(0, 1 - (t - s.hurtAt) / 0.12), model = parts.model(s.def.id);
      parts.machine(s.def.id, matrix, s.light, 1 + flash * (arena.flashes() ? 1.6 : 0.5), lamp);
      model.pose(parts.put, s);
      const up = s.def.flies ? Math.max(0, s.object.position.y - s.ground) : 0;
      parts.shadow(s.object.position.x, s.def.flies ? s.ground : s.object.position.y, s.object.position.z, model.shadow * (1 + up * 0.12), 0.85 / (1 + up * 0.12));
    }
    parts.end(Math.min(dt, 0.05));
  }, 760);
  let shown = false;
  app.bus.on('world:leave', () => { live.clear(); broken.clear(); parts.clear(); });
  return {};
}
