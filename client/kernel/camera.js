// The eye of the player. The base view (first person or over the shoulder) follows the body; anything else, like a race camera or a
// scripted flight, is a layer above it that fades in and out. Times are milliseconds, as everywhere in the API.
import * as THREE from 'three';
import { ORDER } from '../../shared/constants.js';

const BACK = 3.3, SIDE = 0.52, RAISE = 0.14;      // where the camera stands behind the head, metres
const HIDE = 0.85;                                // closer than this the own figure would fill the picture
const AIM = 80;
const SKIP_KEYS = new Set(['Space', 'Enter', 'NumpadEnter', 'KeyE', 'Escape']);

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const soft = t => t * t * (3 - 2 * t);
const ease = (k, dt) => 1 - Math.exp(-k * dt);
const wave = (t, f) => Math.sin(t * f) * 0.6 + Math.sin(t * f * 2.17 + 1.3) * 0.4;

/** Point k between b and c on a smooth curve through a, b, c, d. */
export const curve = (a, b, c, d, k) => 0.5 * (2 * b + (c - a) * k + (2 * a - 5 * b + 4 * c - d) * k * k + (3 * b - a - 3 * c + d) * k * k * k);

export function createCamera(app) {
  const { engine, input, settings, physics } = app, eye3d = engine.camera;
  const pose = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 72 }, turn = new THREE.Euler(0, 0, 0, 'YXZ');
  const forward = new THREE.Vector3(), aim = { x: 0, y: 0, z: 0 }, layers = [];
  let mode = 'third', back = 0, side = 0, pull = 0, bob = 0, dip = 0, dipSpeed = 0, roll = 0, wide = 0, lastYaw = 0, cuts = 0, shown = null, figure = null, flight = null;
  const quake = { amount: 0, ms: 1, at: -1e9 }, kick = { add: 0, ms: 1, at: -1e9 };

  settings.define('camera.view', { label: 'View', group: 'Camera', type: 'choice', default: 'third', options: [{ value: 'third', label: 'Over the shoulder' }, { value: 'first', label: 'Through my eyes' }] });
  settings.define('camera.sensitivity', { label: 'Speed of looking around', group: 'Camera', type: 'range', default: 1, min: 0.1, max: 3, step: 0.05 });
  settings.define('camera.invert', { label: 'Turn up and down around', group: 'Camera', type: 'toggle', default: false, help: 'Pushing the mouse or the stick forward looks down.' });
  settings.define('camera.fov', { label: 'Field of view', group: 'Camera', type: 'range', default: 72, min: 55, max: 105, step: 1, help: 'How much you see at once, in degrees from top to bottom.' });
  settings.define('camera.comfort', { label: 'Calm camera', group: 'Comfort', type: 'toggle', default: false, help: 'Less nodding, tilting, shaking and widening of the picture.' });
  settings.on('camera.view', v => { mode = v; }, true);
  const calm = () => (settings.get('camera.comfort') ? 0.15 : 1);

  // ── the base view ─────────────────────────────────────────────────────
  /** Small motions of the head that tell about weight and speed. */
  function sway(dt) {
    const p = app.player, { body, feel } = p, speed = Math.hypot(p.vx, p.vz), k = calm();
    const nod = p.mode === 'walk' && p.grounded ? clamp(speed / 8.6, 0, 1) : 0;
    bob += (nod - bob) * ease(8, dt);
    if (feel.thud > 0) { dipSpeed -= clamp(feel.thud * 0.11, 0, 2.6); feel.thud = 0; }
    dipSpeed += (-dip * 190 - dipSpeed * 22) * dt;
    dip = clamp(dip + dipSpeed * dt, -0.3, 0.1);
    let change = p.yaw - lastYaw;
    lastYaw = p.yaw;
    if (Math.abs(change) > Math.PI) change -= Math.sign(change) * 2 * Math.PI;
    const lean = p.mode === 'glide' ? clamp(change / Math.max(dt, 0.004) * 0.16, -0.38, 0.38) : p.mode === 'slide' ? 0.035 : -input.move.x * 0.006 * nod;
    roll += (lean - roll) * ease(5, dt);
    const fast = Math.hypot(p.vx, p.vy * 0.6, p.vz);
    wide += (clamp((fast - 5.6) * 0.75, 0, 15) - wide) * ease(4.5, dt);
    return { k, body };
  }

  function base(dt) {
    const p = app.player, { k, body } = sway(dt), now = performance.now();
    const third = mode === 'third', space = physics._space;
    physics.colliders.seek(app.net.now());
    if (p._cuts !== cuts) { cuts = p._cuts; back = third ? BACK : 0; side = third ? SIDE : 0; roll = dip = dipSpeed = wide = 0; pull = back; }

    let shake = 0;
    if (now - quake.at < quake.ms) shake = quake.amount * (1 - (now - quake.at) / quake.ms) ** 1.5 * k;
    const s = now / 1000;
    turn.set(clamp(p.pitch + dip * 0.12 * k + wave(s, 31) * shake * 0.05, -1.57, 1.57), p.yaw + wave(s + 9, 27) * shake * 0.05, roll * k + wave(s + 4, 23) * shake * 0.05);
    pose.q.setFromEuler(turn);
    forward.set(0, 0, -1).applyQuaternion(pose.q);

    // Head, shoulder, back: three short sweeps of a small box, so there is always a free line from the head to the camera.
    const near = clamp(eye3d.near * Math.hypot(1, Math.tan(pose.fov * Math.PI / 360) * Math.hypot(1, eye3d.aspect)) + 0.02, 0.19, 0.29);
    const stand = p._eyeHeight, c = Math.cos(p.yaw), sn = Math.sin(p.yaw);
    let { x, y, z } = p;
    const low = Math.min(stand * 0.7, body.height - 0.35);
    const goal = third ? 1 : 0, reach = p.mode === 'glide' || p.mode === 'fly' || p.mode === 'zero' ? BACK * 1.3 : BACK;
    side += (SIDE * goal - side) * ease(9, dt);
    const lift = stand + RAISE * (side / SIDE) - low, head = side < 0.02 ? 1 : space.cast(x, y + low, z, near, 0, lift, 0);
    y += low + lift * head;
    if (side > 0.01) {
      const free = space.cast(x, y, z, near, c * side, 0, -sn * side);
      x += c * side * free; z -= sn * side * free;
      if (free < 1) side = Math.max(0.01, side * free + 0.02);
    }
    pull += (reach * goal - pull) * ease(8, dt);
    const open = pull < 0.02 ? 0 : pull * space.cast(x, y, z, near, -forward.x * pull, -forward.y * pull, -forward.z * pull);
    back = open < back ? open : back + (open - back) * ease(6, dt);          // in at once, out gently
    x -= forward.x * back; y -= forward.y * back; z -= forward.z * back;

    const inHead = 1 - clamp(back / 1.2, 0, 1), step = p.feel.phase * Math.PI * 2, nod = bob * k * inHead;
    const across = Math.sin(step) * 0.022 * nod;
    pose.p.set(x + c * across, y + (Math.abs(Math.cos(step)) - 0.6) * 0.045 * nod + dip * k * (0.35 + 0.65 * inHead), z - sn * across);
    let add = 0;
    if (now - kick.at < kick.ms) add = kick.add * (1 - (now - kick.at) / kick.ms) ** 2;
    pose.fov = clamp(settings.get('camera.fov') + (wide + add) * k, 20, 130);
    return back;
  }

  // ── layers ────────────────────────────────────────────────────────────
  function push(id, c, { blend = 400, priority = 0 } = {}) {
    if (typeof c?.update !== 'function') throw new Error('camera.push needs an update function.');
    for (const l of layers) if (l.id === id) l.on = false;
    const cam = new THREE.PerspectiveCamera(eye3d.fov, eye3d.aspect, eye3d.near, eye3d.far);
    cam.position.copy(eye3d.position); cam.quaternion.copy(eye3d.quaternion);
    const layer = { id, c, cam, priority, blend: Math.max(0, blend), w: blend > 0 ? 0 : 1, on: true, owner: app.owner };
    let i = layers.length;
    while (i > 0 && layers[i - 1].priority > priority) i--;
    layers.splice(i, 0, layer);
    return () => { layer.on = false; };
  }

  function stack(dt) {
    let cover = 0;
    for (let i = 0; i < layers.length; i++) {
      const l = layers[i], d = l.blend > 0 ? dt * 1000 / l.blend : 1;
      l.w = clamp(l.w + (l.on ? d : -d), 0, 1);
      if (!l.on && l.w === 0) { layers.splice(i--, 1); continue; }
      if (l.on) {
        l.cam.aspect = eye3d.aspect;
        try { l.c.update(l.cam, dt); } catch (err) { app._report(l.owner, err, `camera "${l.id}"`); l.on = false; }
      }
      const w = soft(l.w);
      pose.p.lerp(l.cam.position, w); pose.q.slerp(l.cam.quaternion, w); pose.fov += (l.cam.fov - pose.fov) * w;
      cover = Math.max(cover, w);
    }
    return cover;
  }

  function show(on) {
    const { avatar } = app.player;
    if (avatar === figure && on === shown) return;
    figure = avatar; shown = on;
    avatar?.visible(on);
  }

  /** In third person the crosshair looks past the shoulder: what it rests on is what the hands reach for. */
  function takeAim(cover, far) {
    if (cover > 0.5 || far < 0.6) { app.player._aim = null; return; }
    const o = [pose.p.x + forward.x * far, pose.p.y + forward.y * far, pose.p.z + forward.z * far];
    const t = physics.ray(o, [forward.x, forward.y, forward.z], AIM)?.t ?? AIM;
    aim.x = o[0] + forward.x * t; aim.y = o[1] + forward.y * t; aim.z = o[2] + forward.z * t;
    app.player._aim = aim;
  }

  app.engine.onUpdate(dt => {
    const far = base(dt), cover = stack(dt);
    eye3d.position.copy(pose.p);
    eye3d.quaternion.copy(pose.q);
    if (Math.abs(eye3d.fov - pose.fov) > 0.01) { eye3d.fov = pose.fov; eye3d.updateProjectionMatrix(); }
    show(cover > 0.35 || far > HIDE);
    takeAim(cover, far);
  }, ORDER.CAMERA);

  // ── scripted flights ──────────────────────────────────────────────────
  /** Flies through points { at, look, t } with t in milliseconds from the start. Resolves at the end, or when the player skips it. */
  function path(points, { skippable = true } = {}) {
    if (!Array.isArray(points) || points.length === 0) return Promise.resolve();
    const total = points[points.length - 1].t;
    if (total < 200 && points.length > 1) app.log.warn(`A camera path of ${total} ms is over at once. t is in milliseconds.`);
    flight?.end();
    return new Promise(done => {
      let t = 0;
      const look = new THREE.Vector3(), at = i => points[clamp(i, 0, points.length - 1)];
      const off = push('camera.path', {
        update(cam, dt) {
          t += dt * 1000;
          let i = 0;
          while (i < points.length - 2 && at(i + 1).t <= t) i++;
          const a = at(i), b = at(i + 1), k = b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 1;
          const mix = (key, n) => curve(at(i - 1)[key][n], a[key][n], b[key][n], at(i + 2)[key][n], k);
          cam.position.set(mix('at', 0), mix('at', 1), mix('at', 2));
          cam.lookAt(look.set(mix('look', 0), mix('look', 1), mix('look', 2)));
          if (t >= total) end();
        },
      }, { blend: 500, priority: 1000 });
      const skip = () => { if (skippable) end(); };
      const free = input.capture('camera.path', {
        key(e) { if (e.type === 'keydown' && !e.repeat && SKIP_KEYS.has(e.code)) skip(); },
        mouse(e) { if (e.type === 'mousedown') skip(); },
      });
      app.player.hold('camera.path', true);
      const hint = skippable && app.ui?.hud({ id: 'camera.skip', slot: 'bottom', order: 100, mount(el) { el.append(app.ui.h('kbd', null, 'Space'), ' Skip'); } });
      const mine = flight = { end };
      function end() {
        if (flight !== mine) return;
        flight = null;
        off(); free();
        if (hint) hint.remove();
        app.player.hold('camera.path', false);
        done();
      }
    });
  }
  app.bus.on('world:leave', () => { flight?.end(); for (const l of layers) l.on = false; });

  input.action('view', { label: 'Change the view', group: 'Moving', keys: ['KeyV'], pad: 'Down' }, { down: () => settings.set('camera.view', mode === 'third' ? 'first' : 'third') });

  return {
    get mode() { return mode; },
    set(next) { if (next !== 'first' && next !== 'third') throw new Error('camera.set takes "first" or "third".'); mode = next; },
    push, path,
    /** amount 0..1; a stronger shake is never cut short by a weaker one. */
    shake(amount, ms = 350) {
      const now = performance.now(), left = quake.amount * (1 - clamp((now - quake.at) / quake.ms, 0, 1));
      if (amount < left) return;
      quake.amount = clamp(amount, 0, 1.5); quake.ms = Math.max(1, ms); quake.at = now;
    },
    /** Widens the picture by some degrees and lets it spring back within ms. */
    fov(add, ms = 300) { kick.add = add; kick.ms = Math.max(1, ms); kick.at = performance.now(); },
  };
}
