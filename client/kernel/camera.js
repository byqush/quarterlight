// The eye of the player. The base view (first person or over the shoulder) follows the body; anything else, like a race camera or a
// scripted flight, is a layer above it that fades in and out. Times are milliseconds, as everywhere in the API.
import * as THREE from 'three';
import { ORDER } from '../../shared/constants.js';
import { createBoom } from './camera-boom.js';
import { createFade } from './camera-fade.js';
import { OVER, createRoom, frame, inFront, tilt } from './camera-room.js';

/**
 * Where the camera stands in every way of moving, all of it decided here. back: metres behind the head, side: metres beside it at most,
 * up: metres above the eyes, fov: degrees added to the player's own field of view, floor: there is ground close below, see HIGH.
 * An upright picture and a wall at the back change it, see camera-room.js.
 */
export const VIEWS = {
  walk: { back: 2.7, side: 1, up: 0.14, fov: 0, floor: true }, air: { back: 2.9, side: 1, up: 0.18, fov: 0, floor: true }, slide: { back: 2.9, side: 1, up: 0.42, fov: 3, floor: true },
  climb: { back: 3, side: 1, up: 0.3, fov: 0, floor: true }, swim: { back: 3.2, side: 1, up: 0.3, fov: 0, floor: true }, fly: { back: 3.9, side: 1.3, up: 0.3, fov: 0 },
  glide: { back: 4.9, side: 1.5, up: 0.85, fov: 4 }, grind: { back: 3.6, side: 1.25, up: 0.4, fov: 4 }, hook: { back: 4.2, side: 1.4, up: 0.35, fov: 4 },
  zero: { back: 3.8, side: 1.3, up: 0.25, fov: 0 }, seat: { back: 3.4, side: 0.8, up: 0.4, fov: 0, floor: true }, down: { back: 3.4, side: 0.7, up: 1, fov: 0 },
};
// Looking up from the ground: behind the body there is no room below, the arm would lie on the floor and look along the own legs. From the first angle to the
// second (radians) the lens comes up beside the head instead, that far behind it and at least that far to the side.
const HIGH = { from: 0.6, to: 1.1, back: 0.6, side: 0.95 };
const AIM = 80;
const HOLD = 320;                                 // ms after which a held key changes the shoulder and not the view
const FACES = 6;                                  // frames between two looks at who stands right in front
const LEAN = 0.8;                                 // how much of the lean of the body the camera takes over
const SIDES = { left: -1, middle: 0, right: 1 };
const SKIP_KEYS = new Set(['Space', 'Enter', 'NumpadEnter', 'KeyE', 'Escape']);

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const soft = t => t * t * (3 - 2 * t);
const ease = (k, dt) => 1 - Math.exp(-k * dt);
const wave = (t, f) => Math.sin(t * f) * 0.6 + Math.sin(t * f * 2.17 + 1.3) * 0.4;

/** Point k between b and c on a smooth curve through a, b, c, d. */
export const curve = (a, b, c, d, k) => 0.5 * (2 * b + (c - a) * k + (2 * a - 5 * b + 4 * c - d) * k * k + (3 * b - a - 3 * c + d) * k * k * k);

/** Changes want { side, back } for somebody who looks up from the ground, see HIGH. shoulder: -1, 0 or 1. */
export function lookUp(want, view, pitch, shoulder) {
  if (!view.floor || pitch <= HIGH.from) return;
  const k = soft(Math.min(1, (pitch - HIGH.from) / (HIGH.to - HIGH.from)));
  want.back += (HIGH.back - want.back) * k;
  want.side += (shoulder * Math.max(HIGH.side, Math.abs(want.side)) - want.side) * k;
}

export function createCamera(app) {
  const { engine, input, settings, physics } = app, eye3d = engine.camera;
  const pose = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 72 }, turn = new THREE.Euler(0, 0, 0, 'YXZ');
  const forward = new THREE.Vector3(), aim = { x: 0, y: 0, z: 0 }, layers = [];
  const boom = createBoom(), fade = createFade(app), room = createRoom(), from = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, stand: 1.6, height: 1.8 }, want = { up: 0, side: 0, back: 0 };
  let mode = 'third', chosen = 1, pressedAt = 0, stray = 0, moreFov = 0, bob = 0, dip = 0, dipSpeed = 0, roll = 0, wide = 0, lastYaw = 0, cuts = 0, shown = null, figure = null, flight = null, faced = false, looks = 0;
  const quake = { amount: 0, ms: 1, at: -1e9 }, kick = { add: 0, ms: 1, at: -1e9 };

  settings.define('camera.view', { label: 'View', group: 'Camera', type: 'choice', default: 'third', options: [{ value: 'third', label: 'Over the shoulder' }, { value: 'first', label: 'Through my eyes' }] });
  settings.define('camera.shoulder', { label: 'Shoulder', group: 'Camera', type: 'choice', default: 'right', options: [{ value: 'left', label: 'Left' }, { value: 'middle', label: 'In the middle' }, { value: 'right', label: 'Right' }], help: 'Over which shoulder you look. The page Keys names the key that changes it while you play.' });
  settings.define('camera.sensitivity', { label: 'Speed of looking around', group: 'Camera', type: 'range', default: 1, min: 0.1, max: 3, step: 0.05 });
  settings.define('camera.invert', { label: 'Turn up and down around', group: 'Camera', type: 'toggle', default: false, help: 'Pushing the mouse or the stick forward looks down.' });
  settings.define('camera.fov', { label: 'Field of view', group: 'Camera', type: 'range', default: 72, min: 55, max: 105, step: 1, help: 'How much you see at once, in degrees from top to bottom.' });
  settings.define('camera.comfort', { label: 'Calm camera', group: 'Comfort', type: 'toggle', default: false, help: 'Less nodding, tilting, shaking and widening of the picture.' });
  settings.on('camera.view', v => { mode = v; }, true);
  settings.on('camera.shoulder', v => { chosen = SIDES[v]; }, true);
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
    const lean = p.lean ? clamp(p.lean * LEAN, -0.6, 0.6) : p.mode === 'glide' ? clamp(change / Math.max(dt, 0.004) * 0.16, -0.38, 0.38) : p.mode === 'slide' ? 0.035 : -input.move.x * 0.006 * nod;
    roll += (lean - roll) * ease(5, dt);
    const fast = Math.hypot(p.vx, p.vy * 0.6, p.vz);
    wide += (clamp((fast - 5.6) * 0.75, 0, 15) - wide) * ease(4.5, dt);
    return { k, body };
  }

  /** Whether a person or a machine stands right in front of us. Only somebody in the picture makes it look down; then it stays so for those beside it too, or a fight would be a seesaw. */
  function facing(p) {
    const wide = room.over > 0 ? Infinity : Math.tan(settings.get('camera.fov') * Math.PI / 360) * eye3d.aspect;
    for (const q of app.players?.all() ?? []) if (!q.me && inFront(p, q.x, q.y, q.z, wide)) return true;
    for (const e of app.ents?.all() ?? []) if (!e.mine && e.object && inFront(p, e.x, e.y, e.z, wide)) return true;
    return false;
  }

  function base(dt) {
    const p = app.player, { k, body } = sway(dt), now = performance.now(), cut = p._cuts !== cuts;
    const third = mode === 'third', view = VIEWS[p.mode] ?? VIEWS.walk;
    physics.colliders.seek(app.net.now());
    if (cut) { cuts = p._cuts; roll = dip = dipSpeed = wide = 0; }

    // The box around the lens holds the corners of the near plane, so no wall is ever cut open.
    const near = clamp(eye3d.near * Math.hypot(1, Math.tan(pose.fov * Math.PI / 360) * Math.hypot(1, eye3d.aspect)) + 0.02, 0.19, 0.29);
    from.x = p.x; from.y = p.y; from.z = p.z; from.yaw = p.yaw; from.stand = p._eyeHeight; from.height = body.height;
    want.up = want.side = want.back = 0;
    let down = 0;
    if (third) {
      const free = !!view.floor && p.mode !== 'seat' && app.store.get('mode') === 'play';
      if (cut || looks++ % FACES === 0) faced = free && facing(p);
      frame(want, view, eye3d.aspect, settings.get('camera.fov'), 1);
      room.step(physics._space, from, want, near, chosen, free, faced, dt, cut);
      want.side *= room.shoulder;
      want.up += OVER.up * room.over;
      down = tilt(room.over, p.pitch) * k;
      lookUp(want, view, p.pitch, room.shoulder);
    }

    let shake = 0;
    if (now - quake.at < quake.ms) shake = quake.amount * (1 - (now - quake.at) / quake.ms) ** 1.5 * k;
    const s = now / 1000;
    turn.set(clamp(p.pitch - down + dip * 0.12 * k + wave(s, 31) * shake * 0.05, -1.57, 1.57), p.yaw + wave(s + 9, 27) * shake * 0.05, roll * k + wave(s + 4, 23) * shake * 0.05);
    pose.q.setFromEuler(turn);
    forward.set(0, 0, -1).applyQuaternion(pose.q);

    from.yaw = turn.y; from.pitch = turn.x;
    const inHead = 1 - clamp(Math.hypot(boom.back, boom.side) / 1.2, 0, 1), step = p.feel.phase * Math.PI * 2, nod = bob * k * inHead;
    boom.step(physics._space, from, want, near, (Math.abs(Math.cos(step)) - 0.6) * 0.045 * nod + dip * k * (0.35 + 0.65 * inHead), dt, cut);
    const across = Math.sin(step) * 0.022 * nod;
    pose.p.set(boom.x + Math.cos(p.yaw) * across, boom.y, boom.z - Math.sin(p.yaw) * across);
    stray = Math.hypot(boom.back, boom.side, boom.up);

    let add = 0;
    if (now - kick.at < kick.ms) add = kick.add * (1 - (now - kick.at) / kick.ms) ** 2;
    moreFov += ((third ? view.fov : 0) - moreFov) * ease(4, dt);
    pose.fov = clamp(settings.get('camera.fov') + (wide + add + moreFov) * k, 20, 130);
    return boom.far;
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

  /**
   * In third person the crosshair looks past the shoulder: what it rests on is what the hands reach for. The ray begins beside the head, so nothing
   * behind the body counts. People and machines count as well, or whoever stands two steps away would be missed by the width of the shoulder;
   * only builders look past them.
   */
  const start = [0, 0, 0], way = [0, 0, 0], among = { props: true, players: true, ents: ent => !ent.mine }, alone = { props: true };
  function takeAim(cover, far) {
    if (cover > 0.5 || stray < 0.3) { app.player._aim = null; return; }
    way[0] = forward.x; way[1] = forward.y; way[2] = forward.z;
    start[0] = pose.p.x + forward.x * far; start[1] = pose.p.y + forward.y * far; start[2] = pose.p.z + forward.z * far;
    const t = physics.ray(start, way, AIM, app.store.get('mode') === 'play' ? among : alone)?.t ?? AIM;
    aim.x = start[0] + forward.x * t; aim.y = start[1] + forward.y * t; aim.z = start[2] + forward.z * t;
    app.player._aim = aim;
  }

  const straight = new THREE.Vector3();
  app.engine.onUpdate(dt => {
    const far = base(dt), cover = stack(dt);
    if (pressedAt && performance.now() - pressedAt > HOLD && mode === 'third') { pressedAt = 0; swap(); }
    eye3d.position.copy(pose.p);
    eye3d.quaternion.copy(pose.q);
    if (Math.abs(eye3d.fov - pose.fov) > 0.01) { eye3d.fov = pose.fov; eye3d.updateProjectionMatrix(); }
    // The figure is there whenever somebody else holds the camera or ours is outside of the head. How much of it, fade decides.
    show(cover > 0.35 || mode === 'third' || stray > 0.35);
    takeAim(cover, far);
    fade.update(pose.p, straight.set(0, 0, -1).applyQuaternion(pose.q), far, cover, dt);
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
      const hint = skippable && app.ui?.hud({ id: 'camera.skip', slot: 'bottom', order: 100, mount(el) { el.append(...(input.device === 'touch' ? ['Tap to skip'] : [app.ui.h('kbd', null, input.device === 'pad' ? 'Start' : 'Space'), ' Skip'])); } });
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

  // ── the keys ──────────────────────────────────────────────────────────
  function swap() {
    if (room.crossed) room.insist(); else settings.set('camera.shoulder', chosen > 0 ? 'left' : 'right');
    app.audio?.play('ui:tab', { volume: 0.35 });
  }
  input.action('view', { label: 'Change the view, hold for the other shoulder', group: 'Moving', keys: ['KeyV'], pad: 'Down' }, {
    down() { pressedAt = performance.now(); },
    up(e) {
      if (pressedAt && e?.type !== 'released') settings.set('camera.view', mode === 'third' ? 'first' : 'third');       // let go of by a panel: nobody asked for it
      pressedAt = 0;
    },
  });
  input.action('shoulder', { label: 'Look over the other shoulder', group: 'Moving', keys: ['KeyX'], when: () => mode === 'third' && app.store.get('mode') === 'play' }, { down: swap });

  return {
    get mode() { return mode; },
    set(next) { if (next !== 'first' && next !== 'third') throw new Error('camera.set takes "first" or "third".'); mode = next; },
    /** Over which shoulder one looks right now: 1 right, -1 left, 0 while there is no room for one, from the middle or through the own eyes. */
    get side() { return mode === 'third' && Math.abs(boom.side) > 0.3 ? Math.sign(boom.side) : 0; },
    set side(next) { if (![-1, 0, 1].includes(next)) throw new Error('camera.side is -1 for left, 0 for the middle or 1 for right.'); settings.set('camera.shoulder', next < 0 ? 'left' : next > 0 ? 'right' : 'middle'); },
    push, path,
    /** A figure that no player moves thins out before the lens like everybody else: const off = app.camera.thins(avatar). */
    thins: avatar => fade.also(avatar),
    /** An arm that keeps a lens out of walls, for modules with a camera of their own: const arm = app.camera.boom(); arm.step(app.physics._space, from, want, near, nod, dt, cut) and then arm.x, y, z. */
    boom: createBoom,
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
