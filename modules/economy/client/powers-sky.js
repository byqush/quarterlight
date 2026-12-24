// W11.5: the three artifacts that touch the sky: a snowfall for one person, an evening that stays, and the one sunrise that belongs to everybody.
import { DEFAULT_ENV, ORDER } from '../../../shared/constants.js';
import { DAWN, ease } from '../shared/artifacts.js';
import { TELL } from '../shared/rules.js';

const DOME = 3.6, CLOUD = 4.1, FLAKES = 420;     // metres around the person, metres above the feet
const FIRST_LIGHT = 5.15, SUNRISE = 5.95, MORNING = 6.75;          // the hours through which the Second Dawn rises
const GOLD = { zenith: '#3a4f9c', horizon: '#ff9a62', sun: '#ffb070', fog: '#b5727a', ground: '#4a3048', sunPower: 1.7, stars: 0.35, bloom: 1.35, clouds: 0.62 };      // what the sky wears around sunrise
const NIGHTFALL = 5, WAY_BACK = 7;               // seconds from any hour to the last of the night, and from the morning back to where a world was

// The flakes stand still in the world while the dome moves through them, so walking feels like walking through snow.
const SNOW_VERT = /* glsl */`
attribute vec4 fSeed;
uniform vec3 uAt;
uniform float uNow, uPower, uFogDensity;
varying vec3 vFlake;
void main() {
  const float L = ${(DOME * 2).toFixed(1)}, H = ${CLOUD.toFixed(1)};
  float speed = 0.7 + fSeed.w * 0.55;
  vec2 sway = vec2(sin(uNow * (0.7 + fSeed.w) + fSeed.x * 40.0), cos(uNow * (0.6 + fSeed.w) + fSeed.y * 40.0)) * 0.13;
  vec3 at;
  at.xz = uAt.xz + mod(fSeed.xz * L + sway - uAt.xz, L) - L * 0.5;
  at.y = uAt.y + mod(fSeed.y * H - uNow * speed - uAt.y, H);
  float r = length(at.xz - uAt.xz) / (L * 0.5), size = (0.017 + 0.021 * fSeed.w * fSeed.w) * uPower * smoothstep(1.0, 0.86, r) * smoothstep(0.0, 0.25, at.y - uAt.y);
  vec4 view = viewMatrix * vec4(at, 1.0);
  view.xy += position.xy * size;
  vFlake = vec3(position.xy, exp(-pow(length(view.xyz) * uFogDensity, 1.35)) * smoothstep(0.25, 0.9, -view.z));
  gl_Position = projectionMatrix * view;
}`;
const SNOW_FRAG = /* glsl */`
uniform vec3 uTint;
varying vec3 vFlake;
void main() {
  float a = smoothstep(1.0, 0.35, length(vFlake.xy)) * vFlake.z;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uTint * a, a * 0.8);
}`;

export function createSkies(tools) {
  const { app, THREE, kit, scene, veil, pool, cue, draw, calm, nameOf } = tools, { engine, fx, audio, players, ui } = app, { env } = engine;

  // ── private weather ─────────────────────────────────────────────────────
  function snowfall() {
    const g = new THREE.InstancedBufferGeometry(), seed = new Float32Array(FLAKES * 4).map(() => Math.random());
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('fSeed', new THREE.InstancedBufferAttribute(seed, 4));
    g.instanceCount = FLAKES;
    const u = { uAt: { value: new THREE.Vector3() }, uNow: { value: 0 }, uPower: { value: 0 }, uTint: { value: new THREE.Color('#dcecff') }, uFogDensity: engine.uniforms.uFogDensity };
    const material = new THREE.ShaderMaterial({ name: 'economy-snow', vertexShader: SNOW_VERT, fragmentShader: SNOW_FRAG, uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    const mesh = new THREE.Mesh(g, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 895;
    scene.add(mesh);
    return { u, end() { mesh.removeFromParent(); g.dispose(); material.dispose(); } };
  }
  function cloud() {
    const wool = kit.mat({ color: '#dfe8f4', rough: 1, rim: 0.7, glow: '#8fa6cc', glowPower: 0.12 }), shade = kit.mat({ color: '#a9b6cf', rough: 1, rim: 0.5, glow: '#6f86b0', glowPower: 0.1 }), out = kit.group();
    for (const [x, y, z, r, low] of [[0, 0.1, 0, 0.85], [-0.95, 0, 0.1, 0.66], [0.98, 0.02, -0.08, 0.7], [-0.45, 0.32, -0.35, 0.62], [0.5, 0.36, 0.2, 0.6], [-1.6, -0.1, -0.1, 0.42], [1.65, -0.1, 0.1, 0.44], [0.1, -0.05, 0.75, 0.55], [-0.1, -0.05, -0.8, 0.55], [0, -0.22, 0, 1.0, 1], [-0.95, -0.2, 0, 0.62, 1], [0.95, -0.2, 0, 0.62, 1]]) { const b = kit.ball(r, low ? shade : wool, [x, y, z]); b.scale.y = low ? 0.42 : 0.72; out.add(b); }
    return kit.join(out);
  }
  draw('private-weather', u => {
    const end = u.ms / 1000, snow = snowfall(), puff = cloud(), frost = pool(DOME, '#bcd8f2', { low: 0.25 }), dome = veil(new THREE.SphereGeometry(DOME, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, CLOUD / DOME, 1), '#a9d8e6', { low: 1, high: 0.4, soft: 0 }), at = new THREE.Vector3(u.x, u.y, u.z), quiet = calm();
    const start = cue(0, () => audio.play('economy:snow', { at: [u.x, u.y + 2, u.z] }));
    dome.u.uSoft.value = 0.01;
    scene.add(puff, frost.mesh, dome.mesh);
    engine.lit(puff);
    let bell = 6;
    return {
      step(age, dt) {
        start(age);
        const p = players.get(u.by);
        if (p) at.set(p.x, p.y, p.z);
        const k = ease(0, 1.4, age) * (1 - ease(end - 1.6, end, age)), light = engine.uniforms.uSkyLight.value;
        snow.u.uAt.value.copy(at); snow.u.uNow.value = age; snow.u.uPower.value = k;
        snow.u.uTint.value.setRGB(0.5 + light.r * 0.45, 0.58 + light.g * 0.45, 0.7 + light.b * 0.42);
        puff.position.set(puff.position.x + (at.x - puff.position.x) * (age < 0.1 ? 1 : Math.min(1, dt * 5)), at.y + CLOUD + (quiet ? 0 : Math.sin(age * 0.9) * 0.07), puff.position.z + (at.z - puff.position.z) * (age < 0.1 ? 1 : Math.min(1, dt * 5)));
        puff.scale.setScalar(Math.max(0.001, k));
        frost.mesh.position.set(at.x, at.y + 0.03, at.z); dome.mesh.position.copy(at);
        frost.power = 0.3 * k; dome.power = 0.05 * k;
        if (age > bell) { bell = age + 11; audio.play('economy:snow', { at: [at.x, at.y + 2, at.z], volume: 0.35 }); }
      },
      end() { snow.end(); frost.end(); dome.end(); puff.removeFromParent(); engine.dispose(puff); },
    };
  });

  // ── the long dusk ───────────────────────────────────────────────────────
  const EVENING = { time: 18.45, cycle: 0, zenith: '#241a5c', horizon: '#ff6a2a', ground: '#2a1730', sun: '#ff9148', fog: '#6b3143', fogDensity: 0.0055, sunPower: 1.5, stars: 0.95, clouds: 0.6, bloom: 1.15 };
  draw('long-dusk', u => {
    const end = u.ms / 1000, mine = players.get(u.by)?.me, off = env.override(`economy.dusk:${u.id}`, EVENING, { priority: 20, fade: u.age > 3000 ? 0.8 : 3.5 });
    const start = cue(0, () => { audio.play('economy:dusk'); ui.banner('Long Dusk', { sub: mine ? 'The evening stays until you are done with it. One minute, that is.' : `${u.data.name} has stopped the evening here`, tone: 'ember', ms: 5200 }); });
    let since = 0;
    return {
      step(age, dt) {
        start(age);
        if (age < end - 3 && (since += dt) > 0.16) {                     // the last warm dust of the day, around whoever looks
          since = 0;
          const c = engine.camera.position, a = Math.random() * 6.28, r = 3 + Math.random() * 13;
          fx.burst('economy:motes', [c.x + Math.sin(a) * r, c.y - 1 + Math.random() * 4, c.z + Math.cos(a) * r], { color: '#ffb068', count: 2 });
        }
      },
      end: off,
    };
  });

  // ── the second dawn: in every world, through every door, once ───────────
  let dawn = null;
  /** The colours of the platform for a clear morning; those a wright has chosen come back afterwards. */
  const { music, ambience, wind, ...CLEAR } = DEFAULT_ENV;
  const sky = time => ({ ...CLEAR, time, cycle: 0, weather: 'clear', clouds: 0.5, stars: 0.8, sunPower: 1.25, bloom: 1.2, fogDensity: 0.004 });
  function paint(time, fade) {
    dawn.off = env.override('economy.dawn', { ...sky(time), ...(time === SUNRISE && GOLD) }, { priority: 1000, fade });
  }
  const ageOf = () => (app.net.now() - dawn.t) / 1000;
  /** The last of the night, the sunrise, which stays for a moment, and the morning: [seconds, hour]. */
  const STAGES = [[NIGHTFALL, FIRST_LIGHT], [24, SUNRISE], [36, SUNRISE], [DAWN.ms / 1000 - WAY_BACK, MORNING]];
  /** Brings the sky to where the sunrise is by now. Again after every journey, because a new world starts with a sky of its own. */
  function rise() {
    const before = STAGES.findLast(([at]) => at <= ageOf());
    if (before) paint(before[1], 0);
    clearTimeout(dawn.timer);
    dawn.timer = setTimeout(climb, before ? 60 : 0);                       // a picture with the earlier sky first, or there is nothing to fade from
  }
  function climb() {
    if (!dawn) return;
    const age = ageOf(), next = STAGES.find(([at]) => at > age);
    if (!next) { over(); return; }
    paint(next[1], next[0] - age);
    dawn.timer = setTimeout(climb, (next[0] - age) * 1000 + 5);
  }
  /** Back to the hour of this world, slowly. */
  function over() {
    if (!dawn) return;
    clearTimeout(dawn.timer);
    if (dawn.off) paint(MORNING, WAY_BACK);                                // the same sky once more: taking it away uses the time it was put on with
    dawn.off?.();
    dawn = null;
  }

  app.net.on(TELL.dawn, d => {
    if (dawn || app.net.now() > d.t + d.ms - WAY_BACK * 1000) return;
    dawn = { ...d, timer: 0, off: null, since: 0, bird: 9 };
    rise();
    const mine = d.name === app.store.get('me')?.name;
    ui.banner('The Second Dawn', { sub: mine ? 'You let it rise for everybody. Thank you.' : `${d.name} let it rise. For everybody.`, tone: 'bulb', ms: 7000 });
    audio.play('economy:dawn');
  });
  app.bus.on('world:enter', () => { if (dawn) rise(); });

  engine.onUpdate((dt, t) => {
    if (!dawn) return;
    const age = ageOf(), c = engine.camera.position;
    if (age > dawn.bird) { dawn.bird = age + 2.5 + Math.random() * 3.5; audio.play('economy:birds', { volume: 0.5 + Math.random() * 0.5 }); }
    if (age > 8 && (dawn.since += dt) > (calm() ? 0.4 : 0.1)) {
      dawn.since = 0;
      const a = Math.random() * 6.28, r = 2 + Math.random() * 16;
      fx.burst('economy:motes', [c.x + Math.sin(a) * r, c.y - 1.5 + Math.random() * 6, c.z + Math.cos(a) * r], { color: t % 1 > 0.5 ? '#ffd9a0' : '#ffb3a0', count: 2 });
    }
  }, ORDER.FX - 10);
}
