// W11.3: what the toys look and sound like, registered with eco.use.on().
//
// The server says where, when and with which seed. Everything here is a function of the age of an effect, never of the frames that were drawn: two
// browsers show the same shell at the same height, and somebody who comes in later finds the lantern already far up.
// Each effect is one object with step(age, dt) and end(). end() is called once, when its time is over or the world is left, and gives back every
// mesh, lamp, sound and held thing.
import { ORDER } from '../../../shared/constants.js';
import { rng } from '../../../shared/rng.js';
import { soundsOf } from './synth.js';

const SOUND = 340;                               // metres per second
const LATE = 0.45;                               // seconds after which a missed sound is not made up for
const LIT = 60;                                  // metres from the eye within which toys throw light on the street
const TAU = Math.PI * 2;

// ── sounds ────────────────────────────────────────────────────────────────
function defineSounds(audio) {
  const def = soundsOf(audio);
  def('fizz', { volume: 0.34, seconds: 2.4, loop: true, near: 2, far: 26 }, k => {
    k.noise({ type: 'highpass', f: 4800, gain: 0.16 });
    k.grains(70, 0, 3, (t, r) => k.noise({ f: 3200 + r * 5200, q: 3, gain: 0.2 + r * 0.35, a: 0.001, d: 0.012 + r * 0.02, t }));
  });
  def('launch', { volume: 0.55, seconds: 1.7, jitter: 0.05, near: 9, far: 150, priority: 1 }, k => {
    k.noise({ f: 500, to: 2600, q: 0.8, gain: 0.75, a: 0.02, d: 1.2 });
    k.tone({ f: 620, to: 2100, gain: 0.13, a: 0.06, d: 1.4, vib: [23, 26], type: 'triangle' });
    k.tone({ f: 130, to: 48, gain: 0.55, a: 0.003, d: 0.2 });
  });
  def('burst', { volume: 0.85, seconds: 2.3, variants: 2, jitter: 0.05, near: 45, far: 340, priority: 3 }, k => {
    k.tone({ f: 105, to: 34, gain: 1, a: 0.002, d: 0.65 });
    k.noise({ type: 'lowpass', f: 2600, to: 140, gain: 0.85, a: 0.002, d: 1.15 });
    k.noise({ type: 'highpass', f: 1800, gain: 0.22, a: 0.001, d: 0.07 });
    k.grains(26, 0.35, 1.1, (t, r) => k.noise({ f: 2400 + r * 4000, q: 2, gain: 0.05 + r * 0.09, a: 0.001, d: 0.025, t }));
  });
  def('great-burst', { volume: 1, seconds: 5.2, near: 60, far: 420, priority: 4 }, k => {
    k.tone({ f: 78, to: 24, gain: 1, a: 0.003, d: 1.5 });
    k.tone({ f: 156, to: 44, gain: 0.4, a: 0.002, d: 0.5 });
    k.noise({ type: 'lowpass', f: 1900, to: 80, gain: 1, a: 0.003, d: 2.4 });
    k.noise({ type: 'lowpass', f: 420, to: 90, gain: 0.35, a: 0.4, d: 2.6, t: 0.5 });              // it rolls back from the houses
    k.grains(150, 1.9, 2.2, (t, r) => k.noise({ f: 2600 + r * 5000, q: 2.4, gain: 0.07 + r * 0.16, a: 0.001, d: 0.02 + r * 0.02, t }));
  });
  def('pop', { volume: 0.6, seconds: 0.7, jitter: 0.08, near: 4, far: 50 }, k => {
    k.tone({ f: 420, to: 90, gain: 0.7, a: 0.001, d: 0.09 });
    k.noise({ f: 1700, q: 0.6, gain: 0.75, a: 0.001, d: 0.08 });
    k.grains(24, 0.06, 0.5, (t, r) => k.noise({ f: 3000 + r * 3500, q: 3, gain: 0.05 + r * 0.06, a: 0.002, d: 0.03, t }));
  });
  def('bubbles', { volume: 0.4, seconds: 2.3, near: 2.5, far: 28 }, k => {
    k.noise({ f: 700, to: 1100, q: 0.6, gain: 0.16, a: 0.3, d: 1.5 });
    k.grains(20, 0.15, 1.8, (t, r) => { const f = 420 + r * 900; k.tone({ f, to: f * 1.75, glide: 0.06, gain: 0.07 + r * 0.1, a: 0.004, d: 0.07, t }); });
  });
  def('smoke', { volume: 0.4, seconds: 5, near: 2.5, far: 30 }, k => {
    k.tone({ f: 1500, to: 900, gain: 0.25, a: 0.001, d: 0.07, type: 'triangle' });
    k.noise({ f: 2600, to: 900, q: 0.6, gain: 0.4, a: 0.05, d: 4.6, t: 0.05 });
  });
  def('lantern', { volume: 0.45, seconds: 1.6, near: 2.5, far: 26 }, k => {
    k.noise({ type: 'lowpass', f: 260, to: 900, gain: 0.7, a: 0.12, d: 0.9 });
    [523.3, 784, 1046.5].forEach((f, i) => k.tone({ f, gain: 0.07, a: 0.05, d: 0.9, t: 0.18 + i * 0.13, type: 'triangle' }));
  });
  def('horn', { volume: 0.75, seconds: 1.4, jitter: 0.02, near: 9, far: 130, priority: 2 }, k => {
    for (const [t, long, low] of [[0, 0.16, 233], [0.3, 0.55, 233]]) for (const [f, gain, type] of [[low, 0.4, 'sawtooth'], [low * 1.26, 0.34, 'sawtooth'], [low * 2.01, 0.12, 'square']]) k.tone({ f: f * 0.93, to: f, glide: 0.05, gain, a: 0.014, hold: long, d: 0.09, t, type });
  });
}

function defineEffects(fx) {
  fx.define('economy:sparkle', [
    { shape: 'streak', count: 5, color: ['tint', '#fff3cf', '#ffb648'], base: '#ffd27a', glow: 2.8, life: [0.2, 0.5], size: [0.009, 0.015], grow: 0.3, speed: [1.2, 3.4], cone: 1, gravity: 5, drag: 2.5, extra: 0.35 },
    { shape: 'glint', count: 1, color: '#fff8e2', glow: 2.4, life: [0.09, 0.14], size: [0.12, 0.2], speed: [0, 0], extra: 5 },
  ]);
  fx.define('economy:ink', { shape: 'soft', count: 1, color: 'tint', base: '#ffc861', glow: 2.1, life: [1.15, 1.3], size: [0.055, 0.06], grow: 0.4, speed: [0, 0] });
  fx.define('economy:comet', [
    { shape: 'soft', count: 2, color: ['#ffd27a', '#ffb050'], glow: 2.2, life: [0.35, 0.9], size: [0.06, 0.13], grow: 0.3, speed: [0.2, 1], cone: 0.4, gravity: 1.6, drag: 1.5, extra: 0.1 },
    { shape: 'puff', count: 1, color: '#8d8799', life: [0.9, 1.7], size: [0.14, 0.24], grow: 3, speed: [0.1, 0.5], cone: 1, drag: 1.4, extra: 0.6 },
  ]);
  fx.define('economy:flash', { shape: 'soft', count: 1, color: 'tint', base: '#fff3cf', glow: 0.42, life: [0.3, 0.3], size: [7, 7], grow: 1.25, speed: [0, 0] });
  fx.define('economy:colour', [
    { shape: 'puff', count: 1, color: 'tint', base: '#38d6c4', life: [2.8, 5.4], size: [0.16, 0.34], grow: 4.6, speed: [0.5, 1.7], cone: 0.34, lift: 0.8, radius: 0.12, gravity: -0.22, drag: 0.8 },
  ]);
  fx.define('economy:honk', { shape: 'ring', count: 1, color: 'tint', base: '#ffd27a', glow: 0.8, life: [0.34, 0.4], size: [0.12, 0.14], grow: 5, speed: [1.6, 1.8], cone: 0 });
}

// ── stars of a shell ──────────────────────────────────────────────────────
// One draw call per shell. Every star is a thin strip that is bent along the way it has just flown, so a trail follows its fall. The graphics chip
// works all of it out from the age.
const STRIP = 7;                                 // points along a trail
const STAR_VERT = /* glsl */`
attribute vec3 sMove, sTint;
attribute vec4 sForm;                            // delay, life, length of the trail in seconds, how much it glitters
uniform float uAge, uDrag, uFall, uWide, uFogDensity;
varying vec4 vStar;
varying vec2 vOn;
vec3 way(float t) { float s = (1.0 - exp(-uDrag * t)) / uDrag; return sMove * s + vec3(0.0, -uFall / uDrag * (t - s), 0.0); }
void main() {
  float age = uAge - sForm.x, k = age / sForm.y;
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  if (age <= 0.0 || k >= 1.0) return;
  float back = position.y * min(sForm.z, age), t = age - back;
  vec3 at = (modelMatrix * vec4(way(t), 1.0)).xyz, dir = way(t + 0.02) - way(max(t - 0.02, 0.0)), eye = cameraPosition - at;
  float far = length(eye), head = 1.0 - position.y;
  vec3 side = normalize(cross(dir + vec3(0.0, 1e-4, 0.0), eye) + vec3(1e-5, 0.0, 0.0));
  at += side * position.x * max(uWide * (0.35 + 0.65 * head), far * 0.0013);
  float fade = smoothstep(0.0, 0.04, k) * (1.0 - smoothstep(0.55, 1.0, k)), seed = fract(sMove.x * 7.13 + sMove.z * 3.71);
  float glitter = mix(1.0, step(0.45, fract(sin(floor(uAge * 17.0) * 12.9898 + seed * 78.233) * 43758.5453)) * 1.7, sForm.w * smoothstep(0.35, 0.6, k));
  vec3 hot = mix(vec3(1.0, 0.93, 0.78), sTint, smoothstep(0.02, 0.2, k));
  vOn = vec2(position.x, position.y);
  vStar = vec4(hot * (0.5 + 2.4 * head * head), fade * glitter * exp(-pow(far * uFogDensity, 1.35)));
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
}`;
const STAR_FRAG = /* glsl */`
varying vec4 vStar;
varying vec2 vOn;
void main() {
  float a = (1.0 - vOn.x * vOn.x) * (1.0 - vOn.y) * vStar.a;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vStar.rgb * a * 1.9, 0.0);
}`;

// A bubble is a picture that always faces the eye: a thin shining edge in the colours of oil, and the window mirrored in it.
const BUBBLE_VERT = /* glsl */`
attribute vec4 bMove;                            // direction and speed, birth
attribute vec4 bForm;                            // size, life, seed, height it climbs per second
uniform float uAge, uFogDensity;
uniform vec2 uDrift;
varying vec2 vOn;
varying vec3 vKind;                              // seed, how solid, bursting
void main() {
  float age = uAge - bMove.w, k = age / bForm.y;
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  if (age <= 0.0 || k >= 1.0) return;
  float s = 1.0 - exp(-1.7 * age), pop = smoothstep(0.985, 1.0, k), seed = bForm.z * 6.2832;
  vec3 at = (modelMatrix * vec4(bMove.xyz * s, 1.0)).xyz + vec3(uDrift.x, 0.0, uDrift.y) * age + vec3(0.0, bForm.w * age, 0.0);
  at += vec3(sin(age * 0.9 + seed), 0.5 * sin(age * 1.3 + seed * 2.0), cos(age * 0.8 + seed * 1.7)) * 0.16 * min(age, 1.0);
  float size = bForm.x * smoothstep(0.0, 0.25, age) * (1.0 + pop * 0.5), far = length(cameraPosition - at);
  vec2 wobble = vec2(1.0 + 0.05 * sin(age * 5.0 + seed), 1.0 - 0.05 * sin(age * 5.0 + seed));
  vec4 view = viewMatrix * vec4(at, 1.0);
  view.xy += position.xy * size * wobble;
  vOn = position.xy;
  vKind = vec3(bForm.z + age * 0.05, exp(-pow(far * uFogDensity, 1.35)) * smoothstep(0.2, 0.6, far), pop);
  gl_Position = projectionMatrix * view;
}`;
const BUBBLE_FRAG = /* glsl */`
varying vec2 vOn;
varying vec3 vKind;
void main() {
  float r = length(vOn);
  if (r > 1.0) discard;
  float edge = pow(r, 5.0) * (1.0 - smoothstep(0.94, 1.0, r)), swirl = vKind.x * 6.2832 + vOn.y * 2.6 + r * 3.0;
  vec3 oil = 0.55 + 0.45 * cos(vec3(0.0, 2.1, 4.2) + swirl);
  float window = smoothstep(0.16, 0.05, length((vOn - vec2(-0.42, 0.46)) * vec2(1.0, 0.75))) + 0.45 * smoothstep(0.1, 0.03, length(vOn - vec2(0.45, -0.5)));
  float a = (edge * 1.25 + 0.055) * vKind.y * (1.0 - vKind.z);
  gl_FragColor = vec4((oil * a + vec3(1.0, 0.95, 0.86) * window * 0.9 * vKind.y * (1.0 - vKind.z)), a * 0.25);
}`;

// ── shells: which stars fly where ─────────────────────────────────────────
const COLOURS = ['#ff4f7b', '#ffb13d', '#38d6c4', '#6aa8ff', '#d58bff', '#ff7a3d', '#8ff06a', '#fff3cf'];

/** Evenly spread directions with a little disorder. */
function ball(r, n, i) {
  const y = 1 - (i + 0.5) * 2 / n, a = i * 2.39996 + r() * 0.25, s = Math.sqrt(Math.max(0, 1 - y * y));
  return [Math.cos(a) * s, y, Math.sin(a) * s];
}
/** The stars of a rocket: [{ move, color, delay, life, trail, glitter }], and how they fall. */
export function rocketStars(seed) {
  const r = rng(seed), kind = r.pick(['peony', 'ring', 'willow', 'heart', 'double']), first = r.pick(COLOURS), second = r.pick(COLOURS.filter(c => c !== first)), stars = [];
  const add = (dir, speed, color, more = {}) => stars.push({ move: dir.map(v => v * speed), color, delay: 0, life: r.range(1.5, 2.1), trail: 0.3, glitter: 0, ...more });
  if (kind === 'willow') { for (let i = 0; i < 90; i++) add(ball(r, 90, i), r.range(9, 15), r.chance(0.8) ? '#ffc861' : first, { life: r.range(2.1, 2.9), trail: 0.85, glitter: 0.6 }); return { kind, color: '#ffc861', stars, drag: 1.5, fall: 5 }; }
  if (kind === 'ring') {
    const tilt = r.range(0.3, 1.1), turn = r() * TAU, on = (a, s) => { const x = Math.cos(a) * s, z = Math.sin(a) * s, y = z * Math.sin(tilt), flat = z * Math.cos(tilt); return [x * Math.cos(turn) + flat * Math.sin(turn), y, flat * Math.cos(turn) - x * Math.sin(turn)]; };
    for (let i = 0; i < 64; i++) add(on(i / 64 * TAU, 1), 22, first);
    for (let i = 0; i < 46; i++) add(ball(r, 46, i), r.range(6, 9), second, { glitter: 1 });
  } else if (kind === 'heart') {
    const turn = r() * TAU;                      // it is flat, and stands upright
    for (let i = 0; i < 84; i++) {
      const a = i / 84 * TAU, x = Math.sin(a) ** 3, y = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16;
      add([x * Math.cos(turn), y + 0.1, x * Math.sin(turn)], 19, i % 7 ? '#ff4f7b' : '#ffd27a', { trail: 0.2, life: r.range(1.9, 2.3) });
    }
    return { kind, color: '#ff4f7b', stars, drag: 2.1, fall: 3 };
  } else {
    const n = kind === 'double' ? 96 : 130;
    for (let i = 0; i < n; i++) add(ball(r, n, i), r.range(19, 22), first);
    if (kind === 'double') for (let i = 0; i < 44; i++) add(ball(r, 44, i), r.range(9, 11), second, { delay: 0.12, glitter: 1 });
  }
  return { kind, color: first, stars, drag: 1.9, fall: 4.5 };
}
/** The big one: gold that opens slowly, a coloured heart, and tips that crackle at the end. */
export function chrysanthemumStars(seed) {
  const r = rng(seed), tint = r.pick(['#ff4f7b', '#d58bff', '#38d6c4', '#6aa8ff']), heart = r.pick(COLOURS.filter(c => c !== tint && c !== '#fff3cf')), stars = [];
  for (let i = 0; i < 250; i++) stars.push({ move: ball(r, 250, i).map(v => v * r.range(37, 41)), color: i % 3 ? '#ffc45a' : tint, delay: 0, life: r.range(4.4, 5.8), trail: 2, glitter: i % 3 ? 0.55 : 1 });
  for (let i = 0; i < 120; i++) stars.push({ move: ball(r, 120, i).map(v => v * r.range(19, 23)), color: tint, delay: 0.1, life: r.range(2.6, 3.4), trail: 0.45, glitter: 0 });
  for (let i = 0; i < 44; i++) stars.push({ move: ball(r, 44, i).map(v => v * r.range(8, 10)), color: heart, delay: 0.2, life: r.range(2, 2.6), trail: 0.3, glitter: 0 });
  return { kind: 'chrysanthemum', color: '#ffc45a', second: tint, stars, drag: 1.45, fall: 3.4 };
}

/** How far up a shell is, 0..1: fast at first, nearly standing still when it opens. */
export const climb = u => 1 - (1 - Math.min(1, Math.max(0, u))) ** 1.8;
/** Where a lantern is after so many seconds: [x, y, z]. */
export function lanternAt({ at, drift, seed }, t, long, out = [0, 0, 0]) {
  const part = Math.min(1, t / long), up = 64 / (long - 1.6) * (t - 1.6 * (1 - Math.exp(-t / 1.6))), sway = Math.min(1, t / 6), a = seed % 628 / 100;
  out[0] = at[0] + drift[0] * part + Math.sin(t * 0.5 + a) * 0.45 * sway;
  out[1] = at[1] + up;
  out[2] = at[2] + drift[1] * part + Math.cos(t * 0.42 + a * 1.7) * 0.45 * sway;
  return out;
}

export function create(eco) {
  const { app, use, looks } = eco, { engine, fx, audio, voxels, players } = app, { THREE, scene, uniforms, camera } = engine, { kit } = app.props;
  const live = new Set();
  defineSounds(audio);
  defineEffects(fx);

  /** Hard flashes are left out for people who switched them off or asked for less movement. */
  const steady = () => app.settings.get('shell.flashes') === false || app.ui.root.classList.contains('calm');
  const away = p => Math.hypot(p[0] - camera.position.x, p[1] - camera.position.y, p[2] - camera.position.z);

  engine.onUpdate(dt => {
    if (!live.size) return;
    const now = app.net.now();
    for (const e of live) {
      try { e.step(Math.max(0, now - e.t) / 1000, dt); } catch (err) { finish(e); app.log.error(`the effect of ${e.item} broke off`, err); }
    }
  }, ORDER.FX - 20);
  function finish(e) { if (live.delete(e)) e.end(); }

  /** Registers a toy: make(use) returns { step(age, dt), end() }. */
  function toy(name, make) {
    use.on(`economy:${name}`, u => {
      const e = make(u);
      e.t = u.t; e.item = u.item;
      live.add(e);
      return () => finish(e);
    });
  }

  /** Something that happens once at a certain age, and not at all for people who come much later. */
  function cue(at, fn) {
    let done = false;
    return age => { if (done || age < at) return; done = true; if (age < at + LATE) fn(); };
  }

  // ── lamps ───────────────────────────────────────────────────────────────
  const rgb = new THREE.Color();
  /** Lamps of one effect. set(i, at, colour, power 0..15); end() puts all of them out. */
  function lamps(id) {
    const on = new Set();
    return {
      set(i, at, color, power) {
        const key = `economy.toy:${id}:${i}`;
        if (!at || power < 1 || away(at) > LIT) { if (on.delete(key)) voxels.emitter(key, null); return; }
        rgb.set(color).convertLinearToSRGB();
        const k = power / Math.max(rgb.r, rgb.g, rgb.b, 0.01);
        voxels.emitter(key, at, [rgb.r * k, rgb.g * k, rgb.b * k]);
        on.add(key);
      },
      end() { for (const key of on) voxels.emitter(key, null); on.clear(); },
    };
  }

  // ── things in the hand ──────────────────────────────────────────────────
  const hands = new Map();                       // 'user hand' -> what is carried there, the newest last
  /** Puts an object into somebody's hand for as long as an effect lasts, also when that person comes back or gets a new figure. */
  function carry(userId, object, hand = 'R') {
    const key = `${userId} ${hand}`, pile = hands.get(key) ?? [], mine = { object };
    let figure = null;
    hands.set(key, pile);
    pile.push(mine);
    return {
      object,
      /** The figure that holds it now, or null while nobody is there to hold it. */
      step() {
        const next = players.get(userId)?.avatar ?? null;
        if (next !== figure || (next && pile.at(-1) === mine && !object.parent)) { figure = next; if (figure && pile.at(-1) === mine) figure.hold(object, hand); }
        return figure;
      },
      end() {
        pile.splice(pile.indexOf(mine), 1);
        if (!pile.length) hands.delete(key);
        const held = !!object.parent, below = pile.at(-1);
        if (held && figure && players.get(userId)?.avatar === figure) figure.hold(below?.object ?? null, hand);
        object.removeFromParent();
        engine.dispose(object);
      },
    };
  }

  // ── one drawing per shell ───────────────────────────────────────────────
  const additive = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const starMaterial = new THREE.ShaderMaterial({ name: 'economy-stars', vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, ...additive, uniforms: { uAge: { value: -1 }, uDrag: { value: 1 }, uFall: { value: 1 }, uWide: { value: 0.1 }, uFogDensity: uniforms.uFogDensity } });
  const bubbleMaterial = new THREE.ShaderMaterial({ name: 'economy-bubbles', vertexShader: BUBBLE_VERT, fragmentShader: BUBBLE_FRAG, ...additive, uniforms: { uAge: { value: -1 }, uDrift: { value: new THREE.Vector2() }, uFogDensity: uniforms.uFogDensity } });

  /** A mesh of many copies of one small shape with a value of its own in every named attribute. */
  function many(shape, index, count, attributes, prototype, own) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(shape, 3));
    g.setIndex(index);
    for (const [name, size, fill] of attributes) {
      const data = new Float32Array(count * size);
      for (let i = 0; i < count; i++) data.set(fill(i), i * size);
      g.setAttribute(name, new THREE.InstancedBufferAttribute(data, size));
    }
    g.instanceCount = count;
    const material = prototype.clone(), mesh = new THREE.Mesh(g, material);       // the prototype stays, so the program is compiled once
    for (const [name, value] of Object.entries(own)) material.uniforms[name] = { value };
    material.uniforms.uFogDensity = uniforms.uFogDensity;
    mesh.frustumCulled = false;
    mesh.renderOrder = 901;
    scene.add(mesh);
    return { mesh, age(v) { material.uniforms.uAge.value = v; }, end() { mesh.removeFromParent(); g.dispose(); material.dispose(); } };
  }
  const ribbon = [], ribbonIndex = [];
  for (let i = 0; i < STRIP; i++) { ribbon.push(-1, i / (STRIP - 1), 0, 1, i / (STRIP - 1), 0); if (i) ribbonIndex.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); }

  function shell(at, { stars, drag, fall }, wide, calm) {
    const c = new THREE.Color(), out = many(ribbon, ribbonIndex, stars.length, [
      ['sMove', 3, i => stars[i].move], ['sTint', 3, i => { c.set(stars[i].color); return [c.r, c.g, c.b]; }],
      ['sForm', 4, i => [stars[i].delay, stars[i].life, stars[i].trail, calm ? 0 : stars[i].glitter]],
    ], starMaterial, { uAge: -1, uDrag: drag, uFall: fall, uWide: wide });
    out.mesh.position.fromArray(at);
    return out;
  }

  // ── rocket and chrysanthemum ────────────────────────────────────────────
  const UP = new THREE.Vector3(0, 1, 0), way = new THREE.Vector3();
  /** Where the light of a shell falls on the street: around the place it was launched from. */
  function lightPlaces(at, ring) {
    const out = [[at[0], at[1] + 2.5, at[2]]];
    for (let i = 0; i < ring; i++) {
      const a = i / ring * TAU + 0.5, x = at[0] + Math.cos(a) * 12, z = at[2] + Math.sin(a) * 12, hit = voxels.world?.raycast([x, at[1] + 7, z], [0, -1, 0], 14);
      if (hit && hit.t > 0.5) out.push([x, at[1] + 7 - hit.t + 2.5, z]);
    }
    return out;
  }

  function firework(u, { item, stars: plan, wide, size, ring, glow, sound, flash }) {
    const { at, to, fuse, rise, seed } = u.data, calm = steady(), body = looks.build(item), burst = shell(to, plan, wide, calm), light = lamps(u.id), places = lightPlaces(at, ring);
    const start = fuse / 1000, long = rise / 1000, open = start + long, fizz = audio.loop('economy:fizz', { at, volume: 0.8 });
    let last = 0, power = -1, gone = false, lit = true;
    way.set(to[0] - at[0], to[1] - at[1], to[2] - at[2]).normalize();
    body.scale.setScalar(size);
    body.position.fromArray(at);
    engine.lit(body);
    scene.add(body);
    const here = [...at], tail = [-way.x, -way.y, -way.z];
    const cues = [
      cue(start, () => audio.play('economy:launch', { at })),
      cue(start, () => fx.burst('smoke', at, { count: 9, color: '#a79fb0' })),
      cue(open, () => { if (!calm) fx.burst('economy:flash', to, { scale: flash, color: plan.color }); }),
      cue(open + away(to) / SOUND, () => audio.play(sound, { at: to })),
    ];
    return {
      step(age, dt) {
        for (const c of cues) c(age);
        if (age < start) {
          if ((last += dt) > 0.05) { last = 0; fx.burst('economy:sparkle', [at[0] + 0.09 * size, at[1] + 0.12 * size, at[2] + 0.03]); }
          return;
        }
        if (lit) { lit = false; fizz.stop(200); }
        if (age < open) {
          const u01 = climb((age - start) / long);
          for (let i = 0; i < 3; i++) here[i] = at[i] + (to[i] - at[i]) * u01;
          body.position.fromArray(here);
          body.quaternion.setFromUnitVectors(UP, way.set(-tail[0], -tail[1], -tail[2]));
          const dist = (to[1] - at[1]) * u01;
          for (let n = 0; last + 0.55 < dist && n < 5; n++) { last = Math.max(last + 0.55, dist - 2.6); const k = last / (to[1] - at[1]); fx.burst('economy:comet', [at[0] + (to[0] - at[0]) * k, at[1] + last, at[2] + (to[2] - at[2]) * k], { dir: tail, scale: size * 0.75 }); }
          return;
        }
        if (!gone) { gone = true; body.removeFromParent(); }
        burst.age(age - open);
        // Bright at once, then slower and slower into the dark. In calm mode it swells instead.
        const t = age - open, next = Math.round(calm ? glow * 0.5 * Math.min(1, t / 0.8) * Math.max(0, 1 - Math.max(0, t - 0.8) / 2.2) : glow * Math.max(0, 1 - t / (glow * 0.2)) ** 1.3 / 2) * (calm ? 1 : 2);
        if (next !== power) { power = next; places.forEach((p, i) => light.set(i, p, i % 2 && plan.second ? plan.second : plan.color, power)); }
      },
      end() { fizz.stop(80); light.end(); burst.end(); body.removeFromParent(); engine.dispose(body); },
    };
  }
  toy('rocket', u => firework(u, { item: 'economy:rocket', stars: rocketStars(u.data.seed), wide: 0.1, size: 1.5, ring: 0, glow: 12, sound: 'economy:burst', flash: 1 }));
  toy('chrysanthemum', u => firework(u, { item: 'economy:chrysanthemum', stars: chrysanthemumStars(u.data.seed), wide: 0.2, size: 1.7, ring: 4, glow: 15, sound: 'economy:great-burst', flash: 2.6 }));

  // ── sky lanterns: all of them are one drawing ───────────────────────────
  const flock = { list: [], meshes: [], parts: null, room: 0 }, pose = new THREE.Matrix4(), turn = new THREE.Quaternion(), tilt = new THREE.Euler(), size3 = new THREE.Vector3(), at3 = new THREE.Vector3();
  const LANTERN = 1.7;                           // the model is half a metre, a real one reaches to the chest
  function flockRoom(n) {
    if (n <= flock.room && flock.meshes.length) return;
    dropFlock();
    flock.room = Math.max(8, n * 2);
    flock.parts = looks.build('economy:sky-lantern');
    flock.parts.updateMatrixWorld(true);
    const light = new THREE.InstancedBufferAttribute(new Float32Array(flock.room * 4).map((_, i) => [0.5, 0.3, 0.14, 1][i % 4]), 4);
    flock.parts.traverse(o => {
      if (!o.isMesh) return;
      const mesh = new THREE.InstancedMesh(o.geometry, o.material, flock.room);
      o.geometry.setAttribute('instanceLight', light);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.name = 'economy-lantern';
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
      flock.meshes.push(mesh);
    });
  }
  function dropFlock() {
    for (const m of flock.meshes) { m.removeFromParent(); m.dispose(); }
    if (flock.parts) engine.dispose(flock.parts);
    flock.meshes = []; flock.parts = null; flock.room = 0;
  }
  function drawFlock() {
    flock.list.forEach((l, i) => {
      turn.setFromEuler(tilt.set(Math.sin(l.age * 0.7 + l.turn) * 0.05, l.turn + l.age * 0.12, Math.cos(l.age * 0.6 + l.turn) * 0.05));
      pose.compose(at3.fromArray(l.at), turn, size3.setScalar(LANTERN * l.size));
      for (const m of flock.meshes) m.setMatrixAt(i, pose);
    });
    for (const m of flock.meshes) { m.count = flock.list.length; m.instanceMatrix.needsUpdate = true; }
  }
  toy('sky-lantern', u => {
    const long = u.ms / 1000, me = { at: [...u.data.at], age: 0, size: 1, turn: u.data.seed % 628 / 100 }, light = lamps(u.id), start = cue(0, () => audio.play('economy:lantern', { at: u.data.at }));
    let height = -1;
    flock.list.push(me);
    flockRoom(flock.list.length);
    return {
      step(age) {
        start(age);
        me.age = age;
        lanternAt(u.data, age, long, me.at);
        me.size = Math.min(1, 0.55 + age) * Math.min(1, Math.max(0.001, (long - age) / 2.5));                 // at the end the flame goes out, far up
        const metre = Math.floor(me.at[1] - u.data.at[1]);
        if (metre !== height) { height = metre; light.set(0, metre < 16 ? me.at : null, '#ff9a4d', 12 - metre / 3); }
        if (flock.list[0] === me) drawFlock();
      },
      end() {
        light.end();
        flock.list.splice(flock.list.indexOf(me), 1);
        if (flock.list.length) drawFlock(); else dropFlock();
      },
    };
  });

  // ── sparkler: a pen that writes in the air ──────────────────────────────
  const STICK = 0.4, COAT = 0.27;
  function sparklerStick() {
    const wire = kit.cyl(0.006, 0.006, STICK, kit.mat({ color: '#9aa3ad', metal: 0.7, rough: 0.4 }), [0, STICK / 2 - 0.06, 0], 6);
    const coat = kit.cyl(0.013, 0.013, 1, kit.mat({ color: '#5a5663', rough: 0.95 }), [0, 0, 0], 7), tip = kit.ball(0.02, kit.mat({ color: '#fff3cf', glow: '#ffd98a', glowPower: 3 }), [0, 0, 0]);
    const stick = kit.group(wire, coat, tip), out = kit.group(stick);
    stick.rotation.x = -0.35;                    // away from the face
    return { out, tip, burn(k) { const left = COAT * (1 - k) + 0.02, low = STICK - 0.06 - COAT; coat.scale.y = left; coat.position.y = low + left / 2; tip.position.y = low + left; } };
  }
  const right = new THREE.Vector3(), front = new THREE.Vector3(), tipAt = new THREE.Vector3();
  function sparkler(u) {
    const long = u.ms / 1000, stick = sparklerStick(), hand = carry(u.by, stick.out, 'R'), light = lamps(u.id), pen = [0, 0, 0], tint = ['#ffc861', '#ff8f6a', '#8fd9ff', '#ff9ad5'][u.data.seed % 4], fizz = audio.loop('economy:fizz', { at: [u.x, u.y + 1, u.z], volume: 0 });
    let since = 0, glowed = 1, drawn = false, own = false;
    const quiet = () => { fizz.set({ volume: 0 }); light.end(); drawn = false; };
    return {
      step(age, dt) {
        const figure = hand.step(), view = players.get(u.by), eyes = !!view?.me && !!figure && !figure.object.visible;
        if (!figure || age > long - 0.5) { quiet(); stick.tip.visible = age < long - 0.5; return; }
        stick.burn(age / long);
        if (eyes !== own) { own = eyes; drawn = false; }                     // the pen jumps from the hand to the eyes, that is not a line
        if (figure.object.visible) { stick.tip.updateWorldMatrix(true, false); tipAt.setFromMatrixPosition(stick.tip.matrixWorld); }
        else if (eyes) {                      // through one's own eyes the hand is not to be seen: the pen follows the look
          camera.getWorldDirection(front); right.setFromMatrixColumn(camera.matrixWorld, 0);
          tipAt.copy(camera.position).addScaledVector(front, 0.95).addScaledVector(right, 0.3);
          tipAt.y -= 0.12;
        } else { quiet(); return; }
        const now = [tipAt.x, tipAt.y, tipAt.z], far = away(now);
        if (far > 70) { quiet(); return; }
        const moved = drawn ? Math.hypot(now[0] - pen[0], now[1] - pen[1], now[2] - pen[2]) : 0, size = eyes ? 0.4 : 1, steps = moved > 3 ? 0 : Math.min(18, Math.floor(moved / (eyes ? 0.014 : 0.03)));
        for (let i = 1; i <= steps; i++) fx.burst('economy:ink', now.map((v, a) => pen[a] + (v - pen[a]) * i / steps), { color: tint, scale: size });
        if (steps || !drawn || moved > 3) { pen[0] = now[0]; pen[1] = now[1]; pen[2] = now[2]; drawn = true; }
        if ((since += dt) > 0.045) { since = 0; fx.burst('economy:sparkle', now, { color: tint, scale: eyes ? 0.55 : 1 }); }
        if ((glowed += dt) > 0.22) { glowed = 0; light.set(0, far < 32 ? now : null, '#ffc070', 11); fizz.set({ at: now, volume: 1 }); }
      },
      end() { fizz.stop(250); light.end(); hand.end(); },
    };
  }
  toy('sparkler', sparkler);
  toy('last-sparkler', sparkler);                // the one out of a present

  // ── pocket horn, confetti ───────────────────────────────────────────────
  toy('pocket-horn', u => {
    const model = looks.build(u.item), out = kit.group(model), hand = carry(u.by, out, 'L'), look = [-Math.sin(u.yaw), 0.12, -Math.cos(u.yaw)], mouth = [u.x + look[0] * 0.75, u.y + 1.3, u.z + look[2] * 0.75];
    model.position.set(0, -0.12, 0);
    model.rotation.y = Math.PI / 2;              // the bell looks where the person looks
    const rings = [0, 0.3, 0.42, 0.54, 0.66].map(at => cue(at, () => fx.burst('economy:honk', mouth, { dir: look }))), start = cue(0, () => audio.play('economy:horn', { at: mouth }));
    return {
      step(age) {
        hand.step();
        start(age);
        for (const r of rings) r(age);
        const press = (age < 0.17 || (age > 0.3 && age < 0.86)) ? 1 : 0;
        model.scale.set(1 + press * 0.06, 1 - press * 0.08, 1 + press * 0.06);
      },
      end() { hand.end(); },
    };
  });
  toy('popper', u => {
    const out = kit.group(looks.build(u.item)), hand = carry(u.by, out, 'L'), { at, dir } = u.data;
    out.children[0].position.y = -0.08;
    const pop = cue(0, () => {
      audio.play('economy:pop', { at });
      fx.burst('confetti', at, { dir, count: 95, scale: 1.05 });
      fx.burst('smoke', at, { dir, count: 4, scale: 0.4, color: '#e8dccb' });
    });
    return { step(age) { hand.step(); pop(age); }, end() { hand.end(); } };
  });

  // ── bubbles ─────────────────────────────────────────────────────────────
  toy('bubble-tin', u => {
    const { at, dir, wind, seed } = u.data, r = rng(seed), n = 54, side = [-dir[1], dir[0]], out = kit.group(looks.build(u.item)), hand = carry(u.by, out, 'L');
    out.children[0].position.y = -0.1;
    const cloud = many([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], [0, 1, 2, 0, 2, 3], n, [
      ['bMove', 4, i => { const a = r.range(-0.5, 0.5), s = r.range(0.7, 2.9); return [(dir[0] + side[0] * a) * s, r.range(-0.1, 0.55), (dir[1] + side[1] * a) * s, i / n * 2.4 + r() * 0.1]; }],
      ['bForm', 4, () => [r.range(0.04, 0.09) + (r.chance(0.16) ? r.range(0.05, 0.1) : 0), r.range(4, 10), r(), r.range(0.1, 0.36)]],
    ], bubbleMaterial, { uAge: -1, uDrift: new THREE.Vector2(wind[0] * 0.3, wind[1] * 0.3) });
    cloud.mesh.position.fromArray(at);
    const blow = cue(0, () => audio.play('economy:bubbles', { at }));
    let holding = true;
    return {
      step(age) {
        blow(age);
        cloud.age(age);
        if (holding) { if (age < 2.8) hand.step(); else { holding = false; hand.end(); } }
      },
      end() { if (holding) hand.end(); cloud.end(); },
    };
  });

  // ── coloured smoke ──────────────────────────────────────────────────────
  toy('smoke-tin', u => {
    const { at, seed } = u.data, long = u.ms / 1000, color = ['#38d6c4', '#ff4f7b', '#ffb13d', '#6aa8ff', '#d58bff', '#ff7a3d'][seed % 6], shades = ['#ffffff', color, '#241a38', color].map((c, i) => `#${new THREE.Color(color).lerp(new THREE.Color(c), i % 2 ? 0 : 0.3).getHexString()}`), tin = looks.build(u.item), mouth = [at[0], at[1] + 0.2, at[2]], open = cue(0.1, () => audio.play('economy:smoke', { at }));
    let since = 0, puffs = 0;
    tin.position.fromArray(at);
    tin.rotation.y = seed % 628 / 100;
    engine.lit(tin);
    scene.add(tin);
    return {
      step(age, dt) {
        open(age);
        tin.scale.setScalar(Math.min(1, age * 6 + 0.01, Math.max(0.01, (long - age) * 2)));
        if (age < long - 5.6 && (since += dt) > 0.13) { since = 0; fx.burst('economy:colour', mouth, { color: shades[puffs++ % 4] }); }
      },
      end() { tin.removeFromParent(); engine.dispose(tin); },
    };
  });

  return {
    toy, cue, carry,                             // for the presents, whose things are let off the same way
    /** For tests: what is still there. */
    stats: () => ({ live: live.size, hands: hands.size, lanterns: flock.list.length, flock: flock.meshes.length }),
  };
}
