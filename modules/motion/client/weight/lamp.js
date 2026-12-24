// The gravity lamp: a glowing weight in a brass cage. How high it hangs tells how much one weighs here. Motes drift through the room it rules,
// the way things fall there, and small bulbs mark the edges of the room. Owner: W03.3.
import { ORDER } from '../../../../shared/constants.js';
import { FLOAT, boxOf } from '../../shared/defs/weight.js';

const TYPE = 'motion:gravity';
const IRON = '#3d3f50', BRASS = '#d9a24e', ENAMEL = '#6a4d96';
const LOW = 0.86, HIGH = 1.36;           // where the weight hangs at 2 g and at nothing
const MOTES = [36, 220];                 // at least, at most
const BULBS = 132;                       // along the twelve edges together
const PER_LAMP = 7;                      // block light of the brightest channel, 0..15

const VERT = /* glsl */`
attribute vec4 mSeed;                    // place in the room -1..1 and a number of its own
attribute float mKind;                   // 0 drifts, 1 marks an edge
uniform float uTime, uFogDensity, uPull, uShow;
uniform vec3 uMid, uHalf;
varying vec3 vUse;
varying float vClear;
void main() {
  float own = mSeed.w, still = step(0.5, mKind);
  // Falling: at 0.05 g and less they only wander, at 2 g they pour down.
  float fall = uPull < 0.05 ? 0.0 : 0.35 + uPull * uPull * 2.1, tall = uHalf.y * 2.0;
  vec3 p = uMid + mSeed.xyz * uHalf;
  vec3 stray = vec3(sin(uTime * (0.31 + own * 0.3) + own * 50.0), sin(uTime * (0.23 + own * 0.25) + own * 90.0), cos(uTime * (0.27 + own * 0.3) + own * 70.0)) * mix(0.75, 0.12, min(uPull, 1.0));
  float y = mod(mSeed.y * uHalf.y + uHalf.y - uTime * fall * (0.7 + own * 0.6), tall);
  p = mix(vec3(p.x, uMid.y - uHalf.y + y, p.z) + stray, p, still);
  p = clamp(p, uMid - uHalf, uMid + uHalf);
  vec3 eye = cameraPosition - p;
  float dist = length(eye), edge = smoothstep(0.0, 0.8, y) * smoothstep(tall, tall - 0.8, y);
  float size = mix(0.034 + own * 0.03, 0.075, still);
  size = max(size, dist * mix(0.002, 0.0042, still));
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float tail = (1.0 - still) * fall * 0.055;
  p += right * position.x * size + mix(up, vec3(0.0, 1.0, 0.0), step(0.05, tail)) * position.y * (size + tail);
  vUse = vec3(position.xy, still);
  // Not in the way: nothing right before the eyes, and little of it far away.
  vClear = smoothstep(1.2, 3.4, dist) * (1.0 - smoothstep(55.0, 105.0, dist)) * exp(-pow(dist * uFogDensity, 1.35)) * mix(edge * (0.45 + 0.55 * own), 0.55 + 0.45 * sin(uTime * 1.4 + own * 6.3), still) * uShow;
  gl_Position = vClear < 0.004 ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const FRAG = /* glsl */`
uniform vec3 uTint;
varying vec3 vUse;
varying float vClear;
void main() {
  float r = dot(vUse.xy, vUse.xy), a = exp(-r * 3.6) - 0.027;
  if (a <= 0.0) discard;
  // The bulbs cover a little of what is behind them, or nobody would see them before a bright sky.
  gl_FragColor = vec4((uTint * mix(1.5, 1.25, vUse.z) + 0.35 * exp(-r * 9.0)) * a * vClear, a * vClear * mix(0.3, 0.85, vUse.z));
}`;

export function createLamps(app) {
  const { engine, voxels } = app, { THREE } = engine;
  const light = prop => `motion.gravity:${prop.id}`, tint = new THREE.Color();

  function shine(prop) {
    tint.set(prop.data.color);
    const most = Math.max(tint.r, tint.g, tint.b, 0.01), part = v => Math.round(Math.sqrt(v / most) * PER_LAMP);
    voxels.emitter(light(prop), [prop.x, prop.y + 1.15 * prop.scale, prop.z], [part(tint.r), part(tint.g), part(tint.b)]);
  }
  app.bus.on('prop:update', ({ prop, patch }) => { if (prop.type === TYPE && !patch.data) shine(prop); });

  // ── the room ──────────────────────────────────────────────────────────
  function roomShape(half) {
    const [x, y, z] = half, volume = x * y * z * 8, motes = Math.round(Math.min(MOTES[1], Math.max(MOTES[0], volume * 0.05))), seeds = [], kinds = [];
    for (let i = 0; i < motes; i++) { seeds.push(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random()); kinds.push(0); }
    const total = (x + y + z) * 8, gap = Math.max(1, total / BULBS);
    for (let axis = 0; axis < 3; axis++) {
      const long = half[axis] * 2, count = Math.max(2, Math.round(long / gap));
      for (const a of [-1, 1]) for (const b of [-1, 1]) for (let i = axis ? 1 : 0; i < count + (axis ? 0 : 1); i++) {       // corners belong to the first axis
        const at = [0, 0, 0];
        at[axis] = i / count * 2 - 1; at[(axis + 1) % 3] = a; at[(axis + 2) % 3] = b;
        seeds.push(...at, Math.random()); kinds.push(1);
      }
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('mSeed', new THREE.InstancedBufferAttribute(new Float32Array(seeds), 4));
    g.setAttribute('mKind', new THREE.InstancedBufferAttribute(new Float32Array(kinds), 1));
    g.instanceCount = kinds.length;
    g.boundingSphere = new THREE.Sphere();
    return g;
  }

  /** The room stands in the world, not on the lamp: turning or growing the lamp does not change it. */
  function roomOf(prop) {
    const { uTime, uFogDensity } = engine.uniforms;
    const mesh = new THREE.Mesh(roomShape(boxOf(prop).h), new THREE.ShaderMaterial({
      name: 'motion.gravity', vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uTime, uFogDensity, uPull: { value: 0 }, uShow: { value: 1 }, uMid: { value: new THREE.Vector3() }, uHalf: { value: new THREE.Vector3() }, uTint: { value: new THREE.Color() } },
    }));
    mesh.name = 'motion.gravity';
    mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false;
    mesh.renderOrder = 8;
    return mesh;
  }
  function settle(view, prop) {
    const s = view.userData, { c, h } = boxOf(prop), u = s.room.material.uniforms;
    u.uMid.value.set(c[0], c[1], c[2]);
    u.uPull.value = prop.data.pull;
    u.uTint.value.set(prop.data.color);
    if (u.uHalf.value.x !== h[0] || u.uHalf.value.y !== h[1] || u.uHalf.value.z !== h[2]) {
      if (u.uHalf.value.x) { s.room.geometry.dispose(); s.room.geometry = roomShape(h); }
      u.uHalf.value.set(h[0], h[1], h[2]);
    }
    s.room.geometry.boundingSphere.center.copy(u.uMid.value);
    s.room.geometry.boundingSphere.radius = Math.hypot(h[0], h[1], h[2]) + 0.5;
    s.x = prop.x; s.y = prop.y; s.z = prop.z;
  }

  // ── the lamp ──────────────────────────────────────────────────────────
  function body(kit) {
    const iron = kit.mat({ color: IRON, rough: 0.35 }), brass = kit.mat({ color: BRASS, rough: 0.35, metal: 0.3 }), enamel = kit.mat({ color: ENAMEL, rough: 0.35 });
    const g = kit.group(
      kit.lathe([[0, 0], [0.44, 0], [0.44, 0.08], [0.36, 0.13], [0.31, 0.2], [0.31, 0.5], [0.36, 0.55], [0.36, 0.6], [0.2, 0.66], [0, 0.66]], iron),
      kit.cyl(0.335, 0.335, 0.05, brass, [0, 0.25, 0], 18), kit.cyl(0.325, 0.325, 0.2, enamel, [0, 0.38, 0], 18), kit.cyl(0.335, 0.335, 0.04, brass, [0, 0.5, 0], 18),
      kit.lathe([[0, 0], [0.13, 0], [0.13, 0.035], [0.05, 0.07], [0.03, 0.12], [0, 0.13]], brass),
    );
    g.children.at(-1).position.y = 1.47;
    for (let i = 0; i < 3; i++) {                                // the cage
      const a = i / 3 * Math.PI * 2 + 0.5, at = (r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
      g.add(kit.tube([at(0.2, 0.62), at(0.36, 0.84), at(0.37, 1.18), at(0.22, 1.42), at(0.07, 1.49)], 0.017, brass));
      for (const [y, r] of [[LOW, 0.355], [(LOW + HIGH) / 2, 0.37], [HIGH, 0.27]]) {      // 2, 1 and 0: the scale the weight hangs against
        const notch = kit.box(0.075, 0.014, 0.022, iron, at(r - 0.02, y), { bevel: 0 });
        notch.rotation.y = a;
        g.add(notch);
      }
    }
    return kit.join(g);
  }
  /** A plumb bob of light. */
  const bobShape = kit => kit.lathe([[0, -0.15], [0.05, -0.09], [0.125, 0.01], [0.13, 0.05], [0.09, 0.1], [0.035, 0.125], [0.03, 0.17], [0, 0.175]], null).geometry;
  const heightOf = pull => HIGH - (HIGH - LOW) * Math.min(1, pull / 2) - 0.02;

  app.props.model(TYPE, {
    build(kit, data, prop) {
      const view = kit.group(body(kit)), bob = new THREE.Mesh(bobShape(kit), kit.mat({ own: true, color: data.color, glow: data.color, glowPower: 1.7 }));
      bob.position.y = heightOf(data.pull);
      view.add(bob);
      view.userData = { bob, room: null, y: bob.position.y, x: 0, z: 0 };
      if (!prop) return view;
      const room = view.userData.room = roomOf(prop);
      view.add(room);
      settle(view, { ...prop, data });
      shine({ ...prop, data });
      return view;
    },
    update(view, prop, dt, t) {
      const s = view.userData, { bob, room } = s;
      if (!room) return;
      if (s.x !== prop.x || s.y !== prop.y || s.z !== prop.z) settle(view, prop);
      const goal = heightOf(prop.data.pull), free = prop.data.pull < FLOAT ? 0.05 : 0.018 / (0.4 + prop.data.pull);
      bob.position.y += (goal + Math.sin(t * 1.3 + prop.x) * free - bob.position.y) * Math.min(1, dt * 4);
      bob.rotation.y = t * 0.5;
      bob.rotation.z = prop.data.pull < FLOAT ? Math.sin(t * 0.7) * 0.22 : 0;
      const show = room.material.uniforms.uShow, want = prop.data.show ? 1 : app.store.get('mode') === 'build' ? 0.45 : 0;
      show.value += (want - show.value) * Math.min(1, dt * 3);
      room.visible = show.value > 0.01;
    },
    data(view, prop) {
      const { bob, room } = view.userData;
      bob.material.color.set(prop.data.color); bob.material.glow.set(prop.data.color);
      if (room) { settle(view, prop); shine(prop); }
    },
    dispose(view, prop) { voxels.emitter(light(prop), null); },
  });

  // ── what one feels on the way in and out ──────────────────────────────
  const quiet = { volume: 1 }, feet = [0, 0, 0];
  let last = null;
  app.bus.on('world:enter', () => { last = null; });
  engine.onFixed(() => {
    const { player: p } = app, now = p.here?.gravity;
    if (!Number.isFinite(now) || now === last) return;
    const before = last;
    last = now;
    if (before === null || p.mode === 'zero' || p.mode === 'fly' || p.mode === 'seat' || Math.abs(now - before) < 4) return;
    app.audio.play(now < before ? 'motion:lighter' : 'motion:heavier', quiet);
    if (now > before && p.grounded) { feet[0] = p.x; feet[1] = p.y + 0.05; feet[2] = p.z; app.fx.burst('dust', feet, { count: 8, scale: 0.8 }); }
  }, ORDER.PLAYER + 1);
}
