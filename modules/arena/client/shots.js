// Things that fly, drawn from their formula (shotAt in shared/shapes.js): one mesh per kind for all of them, and one for all tails. Owner: W15.2.
//
//   arena.shots.fire({ kind, from, dir, power })     our own shot, on the screen before the server has heard of it. When its message comes the two become one
// A shot that reaches a wall is hidden there and waits for the word of the server, so nothing is ever seen behind a wall.
import { TELL } from '../shared/ids.js';
import { KINDS, shotAt } from '../shared/shapes.js';

const MOST = 160, MINE = 24;
const EASE = 130;                         // ms in which a shot comes from the hand on the screen to its true path
const LOST = 700;                         // ms after which a shot of ours that the server never confirmed is forgotten
const SLIDE = 0.012;                      // per ms: how fast our clock of a shot goes over to that of the server
const LOOK = { coin: { size: 0.075, tail: 62, width: 0.045, spin: 0.03 }, bulb: { size: 0.11, tail: 95, width: 0.13, spin: 0.012 }, token: { size: 0.15, tail: 110, width: 0.13, spin: 0.018 }, scrap: { size: 0.2, tail: 90, width: 0.16, spin: 0.01 } };

export function create(arena) {
  const { app } = arena, { THREE, scene, camera } = app.engine, live = new Map(), waiting = [], a = [0, 0, 0], b = [0, 0, 0], start = [0, 0, 0];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), size = new THREE.Vector3(), place = new THREE.Vector3(), color = new THREE.Color();
  const from = new THREE.Vector3(), way = new THREE.Vector3(), side = new THREE.Vector3(), face = new THREE.Vector3(), eye = new THREE.Vector3();
  let serial = 0;

  // ── meshes ──────────────────────────────────────────────────────────────
  const bodies = {
    coin: () => new THREE.CylinderGeometry(1, 1, 0.24, 14),
    bulb: () => new THREE.SphereGeometry(1, 14, 10),
    token: () => new THREE.TorusGeometry(0.72, 0.3, 8, 18),
    scrap: () => new THREE.IcosahedronGeometry(1, 0),
  };
  const meshes = {}, counts = {};
  for (const kind of Object.keys(KINDS)) {
    const mesh = meshes[kind] = new THREE.InstancedMesh((bodies[kind] ?? bodies.scrap)(), new THREE.MeshBasicMaterial({ fog: false }), MOST);
    mesh.frustumCulled = false; mesh.count = 0; mesh.visible = false;
    mesh.setColorAt(0, color.set('#ffffff'));
    scene.add(mesh);
  }
  // A tail is a flat strip that turns its face to the camera: bright at the shot, nothing at its end
  const strip = new THREE.BufferGeometry();
  strip.setAttribute('position', new THREE.Float32BufferAttribute([0, -0.5, 0, 0, 0.5, 0, 1, 0, 0], 3));
  strip.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 0, 0, 0], 3));
  const tails = new THREE.InstancedMesh(strip, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), MOST);
  tails.frustumCulled = false; tails.count = 0; tails.visible = false; tails.renderOrder = 5;
  tails.setColorAt(0, color);
  scene.add(tails);

  app.fx.define('arena:bulb-burst', [
    { shape: 'glint', count: 1, color: '#fff0c8', glow: 4, life: [0.2, 0.2], size: [1.6, 1.8], grow: 1.5, speed: [0, 0], extra: 2 },
    { shape: 'ring', count: 1, color: 'tint', base: '#ffd27a', glow: 2, life: [0.34, 0.34], size: [0.5, 0.5], grow: 6, speed: [0, 0] },
    { shape: 'streak', count: 26, color: ['#fff6e0', 'tint'], base: '#ffd27a', glow: 2.4, life: [0.25, 0.6], size: [0.015, 0.03], grow: 0.3, speed: [4, 11], cone: 1, drag: 3, gravity: 7, extra: 0.07 },
    { shape: 'soft', count: 8, color: ['#ffd27a', '#ff9d42'], glow: 0.9, life: [0.3, 0.7], size: [0.3, 0.6], grow: 1.6, speed: [0.5, 2], cone: 1, drag: 3 },
  ]);

  // ── coming and going ────────────────────────────────────────────────────
  /** ms after the start at which the way ends at something solid. */
  function wall(s, def) {
    const step = def.gravity ? 90 : def.life;
    shotAt(s, s.at, a);
    for (let t = step; t <= def.life; t += step) {
      shotAt(s, s.at + t, b);
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d), hit = len > 0 && app.physics.ray(a, d, len, { solid: true });
      if (hit) return t - step + hit.t / len * step;
      a[0] = b[0]; a[1] = b[1]; a[2] = b[2];
    }
    return Infinity;
  }
  function take(s, own) {
    const def = KINDS[s.kind], hand = arena.arms?.muzzle?.(s.by, start), r = { s, def, born: performance.now(), end: wall(s, def), off: [0, 0, 0], own, goal: s.at, spin: ++serial * 1.7 };
    if (hand && Math.hypot(hand[0] - s.x, hand[1] - s.y, hand[2] - s.z) < 2) for (let i = 0; i < 3; i++) r.off[i] = hand[i] - [s.x, s.y, s.z][i];
    return r;
  }
  function fire({ kind, from: f, dir, power = 1 }) {
    const def = KINDS[kind], v = def.speed * power, s = { id: `~${++serial}`, kind, x: f[0], y: f[1], z: f[2], dx: dir[0] * v, dy: dir[1] * v, dz: dir[2] * v, at: arena.now(), by: arena.me().id };
    const r = take(s, true);
    live.set(s.id, r); waiting.push(r);
    if (waiting.length > MINE) waiting.shift();
  }

  app.net.on(TELL.shot, s => {
    if (!KINDS[s.kind]) return;
    if (s.by && s.by === arena.me().id) {
      // The nearest in direction: the five coins of one throw all come at once
      let best = -1, near = 0.9;
      waiting.forEach((r, i) => { const o = r.s, l = Math.hypot(o.dx, o.dy, o.dz) * Math.hypot(s.dx, s.dy, s.dz), cos = (o.dx * s.dx + o.dy * s.dy + o.dz * s.dz) / l; if (o.kind === s.kind && performance.now() - r.born < LOST && cos > near) { near = cos; best = i; } });
      if (best >= 0) {
        const [r] = waiting.splice(best, 1);
        live.delete(r.s.id);
        r.goal = s.at; r.s = { ...s, at: r.s.at }; r.own = false;
        live.set(s.id, r);
        return;
      }
    }
    live.set(s.id, take(s, false));
  });
  app.net.on(TELL.burst, ({ id, at, hit }) => {
    const r = live.get(id), kind = r?.s.kind;
    live.delete(id);
    if (kind === 'bulb') {
      app.fx.burst(arena.flashes() ? 'arena:bulb-burst' : 'shock', at, { color: KINDS.bulb.glow }); app.audio.play('arena:arm-burst', { at });
      if (!arena.calm()) { const d = Math.hypot(at[0] - app.player.x, at[1] - app.player.y, at[2] - app.player.z); if (d < 9) app.camera.shake(0.16 * (1 - d / 9), 160); }
    } else if (r?.def.splash) { app.fx.burst('shock', at, { color: r.def.glow }); app.audio.play('arena:arm-burst', { at, rate: 0.8 }); } else if (!hit) {
      app.fx.burst('sparks', at, { color: r?.def.glow, scale: 0.5 }); app.audio.play('arena:arm-ping', { at });
    }
  });
  app.bus.on('world:leave', () => { live.clear(); waiting.length = 0; });

  // ── every frame ─────────────────────────────────────────────────────────
  function draw(r, now, i) {
    const { s, def } = r, look = LOOK[s.kind] ?? LOOK.scrap, t = now - s.at, k = Math.max(0, 1 - t / EASE);
    shotAt(s, now, a); shotAt(s, Math.max(s.at, now - look.tail), b);
    const kb = Math.max(0, 1 - Math.max(0, t - look.tail) / EASE);
    for (let j = 0; j < 3; j++) { a[j] += r.off[j] * k; b[j] += r.off[j] * kb; }
    const mesh = meshes[s.kind], n = counts[s.kind]++, turn = r.spin + t * look.spin;
    e.set(turn, r.spin, turn * 0.6);
    mesh.setMatrixAt(n, m.compose(place.set(a[0], a[1], a[2]), q.setFromEuler(e), size.setScalar(look.size)));
    mesh.setColorAt(n, color.set(def.glow).multiplyScalar(1.7));
    from.set(a[0], a[1], a[2]); way.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    face.subVectors(eye, from).normalize(); side.crossVectors(face, way);
    const l = side.length();
    if (l > 1e-4) side.multiplyScalar(look.width * 2 / l); else side.set(0, look.width, 0);
    m.makeBasis(way, side, face).setPosition(from);
    tails.setMatrixAt(i, m);
    tails.setColorAt(i, color.set(def.glow).multiplyScalar(1.2));
  }

  app.engine.onUpdate(dt => {
    if (!live.size) { if (tails.visible) { tails.visible = false; for (const mesh of Object.values(meshes)) mesh.visible = false; } return; }
    const now = arena.now();
    eye.setFromMatrixPosition(camera.matrixWorld);
    for (const kind of Object.keys(meshes)) counts[kind] = 0;
    let i = 0;
    for (const [id, r] of live) {
      const { s, def } = r, t = now - s.at;
      if (t > def.life + 600 || (r.own && performance.now() - r.born > LOST)) { live.delete(id); continue; }
      s.at += (r.goal - s.at) * Math.min(1, dt * 1000 * SLIDE);
      if (t < 0 || t > r.end || t > def.life || i >= MOST) continue;
      draw(r, now, i++);
    }
    for (const kind of Object.keys(meshes)) {
      const mesh = meshes[kind];
      mesh.count = counts[kind]; mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    }
    tails.count = i; tails.visible = i > 0;
    if (i) tails.instanceMatrix.needsUpdate = tails.instanceColor.needsUpdate = true;
  }, 610);
  return { api: { fire } };
}
