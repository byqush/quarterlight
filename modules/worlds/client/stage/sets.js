// Four of the six sets: the film behind the screen, the square that is a clock, the flowers in the white country, the light library.
import { ORDER } from '../../../../shared/constants.js';
import { PICTURE, CLOCK, LINES, LIBRARY, hourAt, linesFeet, linesGrow, libraryZones } from '../../shared/props-stage.js';

const TAU = Math.PI * 2;
/** The same number between 0 and 1 for the same place, everywhere. */
export const dice = (x, z, n = 0) => { let v = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(n + 1, 1274126177); v = Math.imul(v ^ (v >>> 13), 1274126177); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };

// ── sounds ────────────────────────────────────────────────────────────────
const hisses = new WeakMap();
function hiss(ctx) {
  let buffer = hisses.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = dice(i, 7) * 2 - 1;
    hisses.set(ctx, buffer);
  }
  return buffer;
}
/** A tone that is struck and dies away. */
function strike(ctx, out, t, f, gain, d, type = 'sine') {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + d + 0.02);
}
/** A breath of filtered noise that glides from one colour to another. */
function puff(ctx, out, t, { f, to = f, q = 1, gain, a = 0.005, d, from = 0 }) {
  const n = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
  n.buffer = hiss(ctx); n.loop = true;
  b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + a + d);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  n.connect(b).connect(g).connect(out);
  n.start(t, from); n.stop(t + a + d + 0.02);
}

export function defineSounds(app) {
  const define = (name, how, make) => app.audio.define(`worlds:stage-${name}`, { bus: 'sfx', ...how, make: (ctx, out, at) => { make(ctx, out, at); return null; } });
  define('projector', { bus: 'ambience', volume: 0.34, seconds: 2, loop: true, near: 6, far: 46, caption: 'a film projector' }, (ctx, out, at) => {
    for (let i = 0; i < 36; i++) {
      puff(ctx, out, at + i / 18, { f: 2100 + 500 * dice(i, 1), q: 2.5, gain: 0.5, d: 0.022, from: dice(i, 3) * 1.5 });
      puff(ctx, out, at + i / 18 + 0.021, { f: 760, q: 3, gain: 0.35, d: 0.018, from: dice(i, 4) * 1.5 });
    }
  });
  define('through', { volume: 0.5, seconds: 1.3, variants: 1, far: 40, caption: 'something gives way like silk' }, (ctx, out, at) => {
    puff(ctx, out, at, { f: 420, to: 3600, q: 1.4, gain: 0.5, a: 0.16, d: 0.5 });
    [523, 784, 1175].forEach((f, i) => strike(ctx, out, at + 0.12 + i * 0.05, f, 0.12, 0.9));
  });
  define('bell', { volume: 0.42, seconds: 3, far: 60, caption: 'the hour strikes' }, (ctx, out, at) => {
    for (const [r, g, d] of [[0.5, 0.25, 2.8], [1, 0.5, 2.4], [1.19, 0.22, 1.7], [1.5, 0.18, 1.3], [2, 0.24, 1.1], [2.74, 0.12, 0.6], [4.1, 0.06, 0.3]]) strike(ctx, out, at, 392 * r, g, d);
  });
  define('tick', { volume: 0.2, seconds: 0.09, variants: 1, jitter: 0.04, far: 12 }, (ctx, out, at) => { puff(ctx, out, at, { f: 3200, q: 5, gain: 0.6, d: 0.02 }); strike(ctx, out, at, 1450, 0.12, 0.03); });
  define('bloom', { volume: 0.3, seconds: 1.4, far: 30, caption: 'a flower opens' }, (ctx, out, at) => {
    strike(ctx, out, at, 660, 0.45, 0.9, 'triangle'); strike(ctx, out, at + 0.012, 1322, 0.14, 0.5); strike(ctx, out, at + 0.02, 2640, 0.05, 0.22);
  });
  define('giant', { volume: 0.5, seconds: 1.1, variants: 1, jitter: 0.08, far: 60, caption: 'somebody very large takes a step' }, (ctx, out, at) => {
    strike(ctx, out, at, 46, 0.9, 0.7); strike(ctx, out, at, 71, 0.3, 0.3); puff(ctx, out, at, { f: 160, to: 70, q: 0.8, gain: 0.5, d: 0.3 });
  });
  define('lighter', { volume: 0.34, seconds: 1.8, far: 40, caption: 'the air gets thinner' }, (ctx, out, at) => {
    puff(ctx, out, at, { f: 500, to: 1900, q: 0.9, gain: 0.22, a: 0.3, d: 1 });
    [392, 587, 880].forEach((f, i) => strike(ctx, out, at + 0.08 + i * 0.11, f, 0.2, 1.2));
  });
}

// ── the picture house ─────────────────────────────────────────────────────
// The film has no colour because a pass takes it away from everything that stands inside the box behind the screen, also from people.
// It works from the depth of the picture, so it is right from the seats, in the film, and while somebody is halfway through.
const FILM = /* glsl */`
varying vec2 vUv;
uniform sampler2D tInput, tDepth;
uniform mat4 uBack;
uniform vec3 uEye, uMin, uMax;
uniform vec4 uScreen;
uniform float uPlane, uTime, uStill;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec4 seen = texture2D(tInput, vUv);
  vec4 at = uBack * vec4(vec3(vUv, texture2D(tDepth, vUv).r) * 2.0 - 1.0, 1.0);
  vec3 p = at.xyz / at.w;
  if (any(lessThan(p, uMin)) || any(greaterThan(p, uMax))) { gl_FragColor = seen; return; }
  bool seats = uEye.z > uPlane;
  // where on the screen this point is seen; for those inside the film the whole picture is the screen
  vec2 on = vUv;
  if (seats) { vec3 q = mix(uEye, p, (uPlane - uEye.z) / min(p.z - uEye.z, -0.001)); on = (q.xy - uScreen.xy) / (uScreen.zw - uScreen.xy); }
  float tick = floor(uTime * 12.0);
  float l = dot(min(seen.rgb, 6.0), vec3(0.24, 0.62, 0.14));
  l = seats ? 0.028 + l * 1.75 : 0.012 + l * 1.3;
  vec2 grid = floor(on * vec2(620.0, 280.0));
  l *= 1.0 + (hash(grid + tick * 7.3) - 0.5) * (seats ? 0.3 : 0.2);
  l *= 1.0 + (hash(vec2(tick, 3.0)) - 0.5) * 0.09 * uStill;
  // scratches that stay for a few frames, and dust that is gone in one
  float slow = floor(uTime * 3.0), line = hash(vec2(slow, 1.0));
  l += smoothstep(0.0016, 0.0, abs(on.x - line - 0.002 * sin(on.y * 9.0 + tick))) * step(0.45, hash(vec2(slow, 5.0))) * 0.10 * uStill;
  vec2 dust = vec2(hash(vec2(tick, 11.0)), hash(vec2(tick, 12.0)));
  l *= 1.0 - smoothstep(0.012, 0.004, length((on - dust) * vec2(2.2, 1.0))) * 0.7 * uStill;
  vec2 e = abs(on - 0.5) * 2.0;
  float edge = pow(max(e.x, 0.0), 6.0) + pow(max(e.y, 0.0), 6.0);
  l *= seats ? 1.0 - 0.85 * smoothstep(0.55, 1.35, edge) : 1.0 - 0.45 * smoothstep(0.4, 1.8, edge);
  gl_FragColor = vec4(vec3(1.0, 0.985, 0.95) * l, 1.0);
}`;

const BEAM_VERTEX = /* glsl */`
attribute vec2 along; varying vec2 vAlong; varying vec3 vAt;
void main() { vAlong = along; vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const BEAM_FRAGMENT = /* glsl */`
varying vec2 vAlong; varying vec3 vAt; uniform float uTime, uStill;
float smoke(vec3 p) { return 0.5 + 0.5 * sin(p.x * 1.7 + sin(p.y * 2.1 + uTime * 0.23) * 1.4) * sin(p.y * 1.9 + p.z * 0.5 + uTime * 0.17); }
void main() {
  float flicker = 1.0 + 0.12 * sin(uTime * 41.0) * sin(uTime * 13.0) * uStill;
  float side = sin(3.1416 * vAlong.y), a = mix(0.11, 0.004, pow(vAlong.x, 0.4)) * (0.35 + smoke(vAt * 0.55)) * flicker * side * side;      // soft where two sides meet
  gl_FragColor = vec4(vec3(0.86, 0.93, 1.0) * a, 1.0);
}`;
const SILK_VERTEX = /* glsl */`varying vec3 vAt; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vAt = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`;
const SILK_FRAGMENT = /* glsl */`
varying vec3 vAt; uniform float uTime; uniform vec4 uHit[4];
void main() {
  float a = 0.012;
  for (int i = 0; i < 4; i++) {
    float age = uTime - uHit[i].w; if (age < 0.0 || age > 2.4) continue;
    float d = distance(vAt.xy, uHit[i].xy), r = age * 5.5;
    a += 0.55 * exp(-age * 1.7) * exp(-pow((d - r) * 2.2, 2.0)) * (0.6 + 0.4 * sin((d - r) * 14.0));
  }
  gl_FragColor = vec4(vec3(0.92, 0.96, 1.0) * max(a, 0.0), 1.0);
}`;

export function pictureHouse(s) {
  const { app, THREE } = s, { engine } = app, { screen, film, booth } = PICTURE, light = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const still = { value: 1 }, time = engine.uniforms.uTime, back = new THREE.Matrix4(), eye = new THREE.Vector3();

  // the pass
  let look = null;
  s.pass({
    id: 'worlds-stage-film', order: 40,
    render(ctx) {
      look ??= ctx.material({
        tInput: { value: null }, tDepth: { value: null }, uBack: { value: back }, uEye: { value: eye }, uMin: { value: new THREE.Vector3(...film.min) }, uMax: { value: new THREE.Vector3(...film.max) },
        uScreen: { value: new THREE.Vector4(screen.x0, screen.y0, screen.x1, screen.y1) }, uPlane: { value: screen.z }, uTime: time, uStill: still,
      }, FILM);
      back.copy(ctx.camera.matrixWorld).multiply(ctx.camera.projectionMatrixInverse);
      eye.setFromMatrixPosition(ctx.camera.matrixWorld);
      ctx.apply(look);
    },
  });
  s.end(() => look?.dispose());

  // the light from the booth: four sides of a long pyramid
  const near = [[-0.2, -0.14], [0.2, -0.14], [0.2, 0.14], [-0.2, 0.14]].map(([x, y]) => [booth[0] + x, booth[1] + y, booth[2]]);
  const far = [[screen.x0, screen.y0], [screen.x1, screen.y0], [screen.x1, screen.y1], [screen.x0, screen.y1]].map(([x, y]) => [x, y, screen.z]), position = [], along = [], index = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    for (let k = 0; k <= 8; k++) for (const n of [i, j]) { const t = k / 8; position.push(...near[n].map((v, a) => v + (far[n][a] - v) * t)); along.push(t, n === i ? 0 : 1); }
    for (let k = 0; k < 8; k++) { const o = i * 18 + k * 2; index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  }
  const cone = new THREE.BufferGeometry();
  cone.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); cone.setAttribute('along', new THREE.Float32BufferAttribute(along, 2)); cone.setIndex(index);
  s.add(new THREE.Mesh(cone, new THREE.ShaderMaterial({ ...light, side: THREE.DoubleSide, vertexShader: BEAM_VERTEX, fragmentShader: BEAM_FRAGMENT, uniforms: { uTime: time, uStill: still } })));
  const lens = s.add(new THREE.Mesh(new THREE.CircleGeometry(0.19, 20), engine.material({ color: '#ffffff', glow: '#eaf2ff', glowPower: 5 })));
  lens.position.set(booth[0], booth[1], booth[2] - 0.02); lens.rotation.y = Math.PI;

  // the silk that is not there: it only shows when somebody walks through
  const hits = [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, -99)), silk = s.add(new THREE.Mesh(new THREE.PlaneGeometry(screen.x1 - screen.x0, screen.y1 - screen.y0), new THREE.ShaderMaterial({
    ...light, side: THREE.DoubleSide, vertexShader: SILK_VERTEX, fragmentShader: SILK_FRAGMENT, uniforms: { uTime: time, uHit: { value: hits } } })));
  silk.position.set((screen.x0 + screen.x1) / 2, (screen.y0 + screen.y1) / 2, screen.z);

  // a paper moon and stars, hung on threads in front of the backdrop
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, r = i % 2 ? 0.17 : 0.42; if (i) star.lineTo(Math.sin(a) * r, Math.cos(a) * r); else star.moveTo(0, r); }
  const paper = engine.material({ color: '#fff6e0', glow: '#ffeec2', glowPower: 0.75, side: THREE.DoubleSide }), thread = engine.material({ color: '#cfc8bb', rough: 0.9 }), stars = [];
  const hang = (geometry, x, y, z) => {
    const pivot = s.add(new THREE.Group()), body = new THREE.Mesh(geometry, paper), line = new THREE.Mesh(new THREE.BoxGeometry(0.018, 26 - y, 0.018), thread);
    pivot.position.set(x, 26, z); body.position.y = y - 26; line.position.y = (y - 26) / 2;
    pivot.add(body, line);
    stars.push({ pivot, body, phase: dice(x * 10, y * 10) * TAU });
    return body;
  };
  const sheet = new THREE.ExtrudeGeometry(star, { depth: 0.03, bevelEnabled: false });
  for (let i = 0; i < 26; i++) { const x = 13 + dice(i, 60) * 38, y = 11.5 + dice(i, 61) * 9.5; if (Math.hypot(x - 37, y - 14.5) > 5) hang(sheet, x, y, 3.4 + dice(i, 62) * 5).scale.setScalar(0.7 + dice(i, 63) * 0.8); }
  const moon = hang(new THREE.CircleGeometry(3.4, 48), 37, 14.5, 4), sea = engine.material({ color: '#cbbf9f', glow: '#cbb98a', glowPower: 0.45 });
  for (const [x, y, r] of [[-1.1, 0.9, 0.75], [0.7, 1.5, 0.45], [1.3, -0.4, 0.62], [-0.5, -1.3, 0.5], [0.2, 0.2, 0.28], [-1.9, -0.6, 0.3]]) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 24), sea); m.position.set(x, y, 0.02); moon.add(m); }
  s.glow('moon', [37, 14, 5], [9, 11, 13]);
  for (const [i, x, y, z] of [[0, 23, 8, 45], [1, 41, 8, 45], [2, 24, 11, 53], [3, 40, 11, 53], [4, 32, 11, 57]]) s.glow(`stalls-${i}`, [x, y, z], [9, 6, 4]);

  s.glow('screen-a', [28, 9, 36], [6, 7, 8]); s.glow('screen-b', [36, 9, 36], [6, 7, 8]);
  s.loop('worlds:stage-projector', { at: booth, volume: 1 });

  const side = new Map();
  let next = 0;
  s.on('player:leave', ({ player }) => side.delete(player.id));
  s.update((dt, t) => {
    still.value = s.steady() ? 0 : 1;
    for (const h of stars) { h.pivot.rotation.z = Math.sin(t * 0.5 + h.phase) * 0.012; h.body.rotation.y = Math.sin(t * 0.31 + h.phase) * (h.body === moon ? 0.05 : 0.5); }
    for (const p of s.people) {
      const inside = p.z < screen.z, was = side.get(p.id);
      if (was === inside) continue;
      side.set(p.id, inside);
      if (was === undefined || p.x < screen.x0 || p.x > screen.x1 || Math.abs(p.z - screen.z) > 2) continue;
      hits[next = (next + 1) % 4].set(p.x, p.y + 1, 0, time.value);
      app.audio.play('worlds:stage-through', { at: [p.x, p.y + 1, screen.z], rate: inside ? 1 : 0.8 });
    }
  });
}

// ── once round the clock ──────────────────────────────────────────────────
const MAX_HANDS = 30;

/** A clock hand that lies on the ground and points towards -Z. */
function handShape(THREE, from, to, wide) {
  const h = new THREE.Shape(), belly = from + (to - from) * 0.72;
  h.moveTo(-wide * 0.32, from); h.lineTo(-wide * 0.24, belly); h.quadraticCurveTo(-wide * 1.7, belly + (to - belly) * 0.25, 0, to);
  h.quadraticCurveTo(wide * 1.7, belly + (to - belly) * 0.25, wide * 0.24, belly); h.lineTo(wide * 0.32, from); h.closePath();
  return new THREE.ExtrudeGeometry(h, { depth: 0.05, bevelEnabled: false, curveSegments: 8 }).rotateX(-Math.PI / 2);
}

/** The face of the clock, painted once: 2048 pixels for thirty metres. Twelve is up. */
function paintFace(size, metres) {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d'), k = size / metres, INK = '#1b2036', PAPER = '#eadfc8', BRASS = '#b98a45';
  canvas.width = canvas.height = size;
  g.translate(size / 2, size / 2); g.scale(k, k);
  const disc = (r, fill) => { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = fill; g.fill(); }, hoop = (r, wide, color) => { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.lineWidth = wide; g.strokeStyle = color; g.stroke(); };
  disc(15, BRASS); disc(14.7, INK); disc(14.45, PAPER);
  for (let i = 0; i < 5200; i++) { const a = dice(i, 80) * TAU, r = 14.4 * Math.sqrt(dice(i, 81)); g.fillStyle = ['#d8c6a6', '#c9a98c', '#f6eedd', '#b9ab98'][i % 4]; g.beginPath(); g.ellipse(Math.sin(a) * r, Math.cos(a) * r, 0.03 + dice(i, 82) * 0.07, 0.02 + dice(i, 83) * 0.05, dice(i, 84) * 3, 0, TAU); g.fill(); }
  for (let i = 0; i < 60; i++) { g.save(); g.rotate(i / 60 * TAU); g.fillStyle = i % 5 ? '#5a5668' : INK; g.fillRect(i % 5 ? -0.05 : -0.14, -14.3, i % 5 ? 0.1 : 0.28, i % 5 ? 0.55 : 0.95); g.restore(); }
  g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '2.3px Bungee';
  for (let h = 1; h <= 12; h++) { const a = h / 12 * TAU; g.save(); g.translate(Math.sin(a) * 11.75, -Math.cos(a) * 11.75 + 0.12); g.fillText(String(h), 0, 0); g.restore(); }
  hoop(10, 0.16, BRASS); disc(9.8, INK); hoop(9.35, 0.06, BRASS);
  // the middle: day on the upper half, night on the lower, as rays and stars of inlaid brass
  for (let i = 0; i < 48; i++) { g.save(); g.rotate(i / 48 * TAU); g.fillStyle = i % 2 ? '#2b3352' : '#263050'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-0.6, -9.2); g.lineTo(0.6, -9.2); g.fill(); g.restore(); }
  for (let i = 0; i < 70; i++) { const a = dice(i, 90) * TAU, r = 3.4 + dice(i, 91) * 5.6; g.save(); g.translate(Math.sin(a) * r, Math.cos(a) * r); g.rotate(dice(i, 92) * 3); g.fillStyle = i % 5 ? '#b98a45' : '#ffd27a'; const q = 0.06 + dice(i, 93) * 0.13; g.beginPath(); for (let n = 0; n < 8; n++) { const e = n / 8 * TAU, l = n % 2 ? q * 0.35 : q * 1.5; g.lineTo(Math.sin(e) * l, Math.cos(e) * l); } g.fill(); g.restore(); }
  hoop(3, 0.1, BRASS);
  return canvas;
}

export function roundTheClock(s) {
  const { app, THREE } = s, { engine, player } = app;
  const face = s.add(new THREE.Mesh(new THREE.CircleGeometry(15, 96).rotateX(-Math.PI / 2), engine.material({ color: '#ffffff', rough: 0.55 })));
  face.position.set(CLOCK.x, CLOCK.y + 0.012, CLOCK.z);
  face.castShadow = false;
  let here = true;
  s.end(() => { here = false; });
  document.fonts.load('64px Bungee', '12').catch(() => {}).then(() => {          // without its letters it would be painted in the wrong ones for good
    if (!here) return;
    const map = new THREE.CanvasTexture(paintFace(2048, 30));
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    face.material.map = map;
    s.end(() => map.dispose());
  });
  const big = s.add(new THREE.Mesh(handShape(THREE, 2.7, 10.7, 0.95), engine.material({ color: '#ff7a3d', glow: '#ff7a3d', glowPower: 0.35, rough: 0.4 })));
  big.position.set(CLOCK.x, CLOCK.y + 0.03, CLOCK.z);
  const others = s.add(new THREE.InstancedMesh(handShape(THREE, 2.7, 8.8, 0.36), engine.material({ color: '#ffffff', rough: 0.5 }), MAX_HANDS));
  others.frustumCulled = false;
  others.count = 0;
  const turn = new THREE.Object3D(), tint = new THREE.Color(), first = hourAt(player.x, player.z);

  // total counts hours, two rounds a day; whoever arrives at the six arrives in the evening
  let total = first + 12, last = first, shown = total, sent = -9, waited = 0;
  s.env({ time: total % 24 }, { fade: 0 });

  s.update(dt => {
    const away = Math.hypot(player.x - CLOCK.x, player.z - CLOCK.z);
    if (away > CLOCK.still) {
      const hour = hourAt(player.x, player.z), before = total;
      let step = hour - last;
      if (step > 6) step -= 12; else if (step < -6) step += 12;
      last = hour;
      total += step;
      if (Math.abs(step) < 1) {                                                    // a respawn is no walk through the hours
        if (Math.floor(total * 6) !== Math.floor(before * 6)) app.audio.play('worlds:stage-tick', { volume: 0.7, rate: step > 0 ? 1 : 0.86 });
        if (Math.floor(total) !== Math.floor(before)) app.audio.play('worlds:stage-bell', { at: [CLOCK.x, CLOCK.y + 3, CLOCK.z - 18], rate: [1, 1.122, 1.26, 1.498, 1.682, 2][((Math.round(total) % 6) + 6) % 6] * 0.75, volume: 1 });
      }
    }
    shown += (total - shown) * (1 - Math.exp(-dt * 12));
    big.rotation.y = -shown / 12 * TAU;
    waited += dt;
    if (waited > 0.12 && Math.abs(total - sent) > 0.03) { waited = 0; sent = total; s.env({ time: ((total % 24) + 24) % 24 }, { fade: 0.35 }); }

    let n = 0;
    for (const p of s.people) {                                                    // everybody has an hour of their own, and it shows
      if (p.me || n >= MAX_HANDS) continue;
      turn.position.set(CLOCK.x, CLOCK.y + 0.016 + n * 0.0004, CLOCK.z);
      turn.rotation.y = -hourAt(p.x, p.z) / 12 * TAU;
      turn.updateMatrix();
      others.setMatrixAt(n, turn.matrix);
      others.setColorAt(n++, tint.set(p.color));
    }
    if (n || others.count) { others.count = n; others.instanceMatrix.needsUpdate = true; if (others.instanceColor) others.instanceColor.needsUpdate = true; }
  });
}

// ── desire lines ──────────────────────────────────────────────────────────
const PETALS = ['#ff7a3d', '#ff4f7b', '#ffd27a', '#6aa8ff', '#c58bff', '#fff3e2'];
const SEE = 58, MOST = 3400, GROW = 0.95;
const TUNE = [0, 2, 4, 7, 9, 12, 14, 16];

/** Flat pieces only, both sides visible: a stem, two leaves, petals and a heart. About thirty triangles. */
function plant(THREE, petals) {
  const position = [], normal = [], color = [], c = new THREE.Color();
  const tri = (a, b, d, hex, n) => { c.set(hex); for (const p of [a, b, d]) { position.push(...p); normal.push(...n); color.push(c.r, c.g, c.b); } };
  const up = [0, 1, 0], leaf = (a, long, high, wide, hex) => {
    const x = Math.cos(a), z = Math.sin(a), n = [x * 0.4, 0.9, z * 0.4];
    tri([-z * wide, 0, x * wide], [z * wide, 0, -x * wide], [x * long, high, z * long], hex, n);
  };
  if (!petals) {
    for (let i = 0; i < 8; i++) leaf(i * 2.4, 0.07 + (i % 3) * 0.05, 0.16 + (i * 5 % 7) * 0.026, 0.022, i % 2 ? '#7fa650' : '#5f8a3f');
  } else {
    const top = 0.4;
    for (const a of [0, Math.PI / 2]) { const x = Math.cos(a) * 0.012, z = Math.sin(a) * 0.012; tri([-x, 0, -z], [x, 0, z], [x, top, z], '#4f7a37', up); tri([-x, 0, -z], [x, top, z], [-x, top, -z], '#4f7a37', up); }
    leaf(0.6, 0.15, 0.17, 0.03, '#6b9446'); leaf(3.5, 0.13, 0.22, 0.03, '#5f8a3f');
    const dark = `#${new THREE.Color(petals).multiplyScalar(0.72).getHexString()}`;
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU, at = (r, w, h) => [Math.cos(a) * r - Math.sin(a) * w, top + h, Math.sin(a) * r + Math.cos(a) * w], n = [Math.cos(a) * -0.25, 0.95, Math.sin(a) * -0.25];
      tri([0, top, 0], at(0.09, 0.05, 0.035), at(0.09, -0.05, 0.035), dark, n); tri(at(0.09, 0.05, 0.035), at(0.165, 0, 0.06), at(0.09, -0.05, 0.035), petals, n);
    }
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, b = (i + 1) / 5 * TAU; tri([Math.cos(a) * 0.036, top + 0.012, Math.sin(a) * 0.036], [Math.cos(b) * 0.036, top + 0.012, Math.sin(b) * 0.036], [0, top + 0.05, 0], petals === '#ffd27a' ? '#a5532f' : '#ffc94f', up); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return g;
}

/** Buffers for a number of plants of each kind. Kind 0 is the tuft of leaves. */
class Bed {
  constructor(s, shapes, material, most) {
    this.most = most;
    this.meshes = shapes.map((g, i) => { const m = new s.THREE.InstancedMesh(g, material, i ? most : most * 2); m.frustumCulled = false; m.count = 0; m.receiveShadow = false; s.app.engine.scene.add(m); return m; });
    s.end(() => { for (const m of this.meshes) { m.removeFromParent(); m.dispose(); } });
  }
  start() { for (const m of this.meshes) m.count = 0; }
  put(kind, x, y, z, k, yaw) {
    const m = this.meshes[kind];
    if (m.count >= m.instanceMatrix.count) return;
    const a = m.instanceMatrix.array, o = m.count++ * 16, c = Math.cos(yaw) * k, n = Math.sin(yaw) * k;
    a[o] = c; a[o + 2] = -n; a[o + 5] = k; a[o + 8] = n; a[o + 10] = c; a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
  }
  done() { for (const m of this.meshes) { m.visible = m.count > 0; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, m.count * 16); m.instanceMatrix.needsUpdate = true; } }
}

export function desireLines(s) {
  const { app, THREE } = s, { engine, player, voxels } = app, N = LINES.size;
  const stageOf = new Map(LINES.ground.map((name, i) => [app.reg.blocks.get(`core:${name}`).num, i]));
  const shapes = [plant(THREE, null), ...PETALS.map(p => plant(THREE, p))], material = engine.material({ vertexColors: true, side: THREE.DoubleSide, rough: 0.9, rim: 0.4 });
  s.end(() => { for (const g of shapes) g.dispose(); material.dispose(); });
  const old = new Bed(s, shapes, material, MOST), young = new Bed(s, shapes, material, 260);
  const stage = new Uint8Array(N * N), before = new Uint8Array(N * N), born = new Map(), feet = new Float32Array(N * N);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) feet[x + z * N] = linesFeet(x, z);

  const read = i => {
    const x = i % N, z = Math.floor(i / N);
    if (!linesGrow(x, z)) return 0;
    return stageOf.get(voxels.world.get(x, feet[i] - 0.25, z) & 1023) ?? 0;
  };
  for (let i = 0; i < stage.length; i++) stage[i] = read(i);

  /** All plants of one cell. grow runs from 0 to 1 while they come up from what the cell was before. */
  function cell(bed, i, grow) {
    const now = stage[i], was = grow < 1 ? before[i] : now, x = i % N, z = Math.floor(i / N), y = feet[i];
    if (!now) return;
    const spring = grow >= 1 ? 1 : 1 + 2.2 * (grow - 1) ** 3 + 1.2 * (grow - 1) ** 2, size = (a, b) => a + (b - a) * spring;
    const full = [0, 0.75, 0.95, 1.1, 1.3], many = [0, 2, 3, 3, 4], turn = dice(x, z) * TAU;
    bed.put(0, x + 0.3 + dice(x, z, 1) * 0.4, y, z + 0.3 + dice(x, z, 2) * 0.4, size(full[was], full[now]) * 1.05, turn);
    if (now > 2) bed.put(0, x + dice(x, z, 3), y, z + dice(x, z, 4), size(was > 2 ? full[was] : 0, full[now]), turn + 2);
    const patch = Math.sin(x * 0.17 + 1.3) + Math.sin(z * 0.21) + Math.sin((x + z) * 0.09 + 2) + dice(x, z, 5) * 1.5;        // the colours come in drifts
    const near = (x - hereX) ** 2 + (z - hereZ) ** 2 < 600;                            // further away one flower stands for its neighbours
    // Three times as many in the middle of a path, thinning out towards its edge, where some cells have few.
    const beside = (stage[i - 1] > 0) + (stage[i + 1] > 0) + (stage[i - N] > 0) + (stage[i + N] > 0), most = !near ? (beside > 1 || dice(x, z, 40) < 0.55 ? 1 : 0) : beside > 3 ? many[now] * 3 : beside > 1 ? many[now] * 2 : many[now] - (dice(x, z, 40) < 0.5 ? 1 : 0);
    for (let n = 0; n < most; n++) {
      const kind = 1 + ((Math.floor(patch * 1.1 + (n && dice(x, z, 6 + n) > 0.7 ? 1 : 0)) % PETALS.length) + PETALS.length) % PETALS.length;
      const k = (0.8 + dice(x, z, 10 + n) * 0.45) * size(was ? full[was] * (n < many[was] ? 1 : 0) : 0, full[now]);
      if (k <= 0.01) continue;
      // Some stand a little beyond the edge of the cell, as long as the ground there is as high: nothing that grows ends in a straight line.
      let fx = x + 0.5 + (dice(x, z, 20 + n) - 0.5) * 1.7, fz = z + 0.5 + (dice(x, z, 30 + n) - 0.5) * 1.7;
      if (!linesGrow(Math.floor(fx), Math.floor(fz)) || feet[Math.floor(fx) + Math.floor(fz) * N] !== y) { fx = x + 0.5 + (fx - x - 0.5) * 0.45; fz = z + 0.5 + (fz - z - 0.5) * 0.45; }
      bed.put(kind, fx, y, fz, k, turn + n * 2.1);
    }
  }

  let hereX = -99, hereZ = -99, stale = true, note = 0;
  function plantAll() {
    stale = false;
    hereX = player.x; hereZ = player.z;
    old.start();
    const x0 = Math.max(0, Math.floor(hereX - SEE)), x1 = Math.min(N - 1, Math.floor(hereX + SEE)), z0 = Math.max(0, Math.floor(hereZ - SEE)), z1 = Math.min(N - 1, Math.floor(hereZ + SEE));
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const i = x + z * N; if (stage[i] && !born.has(i)) cell(old, i, 1); }
    old.done();
  }

  s.end(voxels.onEdit(({ cells }) => {
    for (let k = 0; k < cells.length; k += 4) {
      const i = cells[k] + cells[k + 2] * N, now = read(i);
      if (now === stage[i]) continue;
      before[i] = stage[i];
      stage[i] = now;
      if (!now) { stale = true; continue; }
      born.set(i, engine.time ?? 0);
      stale = true;
      const x = i % N, z = Math.floor(i / N), d = Math.hypot(player.x - x, player.z - z);
      if (d < 26) app.audio.play('worlds:stage-bloom', { at: [x + 0.5, feet[i], z + 0.5], rate: 2 ** (TUNE[(note = (note + 1 + Math.floor(dice(x, z, 9) * 3)) % TUNE.length)] / 12) * 0.6, volume: 0.55 + now * 0.1 });
    }
  }));

  s.update(() => {
    const now = engine.time ?? 0;
    let ripe = false;
    if (born.size) {
      young.start();
      for (const [i, at] of born) { const k = (now - at) / GROW; if (k >= 1) { born.delete(i); ripe = true; } else cell(young, i, Math.max(0, k)); }
      young.done();
    }
    if (ripe || stale || Math.hypot(player.x - hereX, player.z - hereZ) > 8) plantAll();
    if (ripe && !born.size) { young.start(); young.done(); }
  });
}
// ── the light library ─────────────────────────────────────────────────────
const BOOKS = 90, DUST = 260;

/** An open book, seen from a little above: two covers and the pages between them. */
function openBook(THREE) {
  const position = [], normal = [], color = [], c = new THREE.Color();
  const quad = (a, b, d, e, hex, n) => { c.set(hex); for (const p of [a, b, d, a, d, e]) { position.push(...p); normal.push(...n); color.push(c.r, c.g, c.b); } };
  for (const s of [-1, 1]) {
    const n = [-s * 0.35, 0.93, 0], out = 0.2 * s, lift = 0.075;
    quad([0, 0, -0.15], [0, 0, 0.15], [out * 1.06, lift, 0.15], [out * 1.06, lift, -0.15], '#ffffff', n);
    quad([0, 0.03, -0.138], [0, 0.03, 0.138], [out, lift + 0.025, 0.138], [out, lift + 0.025, -0.138], '#fff3da', n);
    quad([out, lift, 0.138], [out, lift + 0.025, 0.138], [out, lift + 0.025, -0.138], [out, lift, -0.138], '#d9c9a6', [s, 0, 0]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return g;
}

/** Four metres of shelves, six metres high, as one tile. Rows differ, so floors that start in the middle of it look like other shelves. */
function paintShelves() {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d'), W = 1024, H = 1536, ROWS = 12, row = H / ROWS;
  const inks = ['#7d2338', '#2c5f7d', '#8a672a', '#2b6a52', '#5a3a70', '#3b3f63', '#99552f', '#c8b48a', '#4a2a2a', '#1f4a4f'];
  canvas.width = W; canvas.height = H;
  g.fillStyle = '#1a100d'; g.fillRect(0, 0, W, H);
  for (let r = 0; r < ROWS; r++) {
    const floor = (r + 1) * row - 14;
    for (let x = 0, n = 0; x < W;) {
      const d = i => dice(r * 97 + n, 200 + i), wide = 12 + Math.floor(d(0) * 22), high = row * (0.56 + d(1) * 0.26), ink = inks[Math.floor(d(2) * inks.length)];
      n++;
      if (d(3) < 0.05) { x += wide * 1.6; continue; }                             // somebody is reading that one
      g.fillStyle = ink; g.fillRect(x, floor - high, wide - 1, high);
      g.fillStyle = 'rgba(255,240,210,0.16)'; g.fillRect(x, floor - high, 3, high);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x + wide - 5, floor - high, 4, high);
      g.fillStyle = d(4) < 0.6 ? '#d9b25f' : '#eadfc8';
      if (d(5) < 0.75) { g.fillRect(x + 3, floor - high * 0.86, wide - 8, 3); g.fillRect(x + 3, floor - high * 0.16, wide - 8, 3); }
      if (d(6) < 0.5 && wide > 18) g.fillRect(x + 6, floor - high * 0.7, wide - 14, high * 0.22);
      x += wide;
    }
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, r * row, W, 16);
    g.fillStyle = '#5b3a28'; g.fillRect(0, floor, W, 14); g.fillStyle = '#84583a'; g.fillRect(0, floor, W, 4);
  }
  for (const x of [0, W / 2]) { g.fillStyle = '#4a2f21'; g.fillRect(x, 0, 34, H); g.fillStyle = '#7c5337'; g.fillRect(x + 4, 0, 6, H); g.fillStyle = '#b98a45'; for (let r = 0; r < ROWS; r += 4) g.fillRect(x + 12, r * row + 40, 12, 46); }
  return canvas;
}

export function lightLibrary(s) {
  const { app, THREE } = s, { engine, player } = app, { floors, roof } = LIBRARY;
  for (const [id, box, how] of libraryZones()) s.zone(id, box, how);

  // Books drift in the well of the tower: hardly in the hall, slowly and high under the dome.
  const books = s.add(new THREE.InstancedMesh(openBook(THREE), engine.material({ vertexColors: true, side: THREE.DoubleSide, rough: 0.8, glow: '#3a2c1c', glowPower: 0.5 }), BOOKS));
  books.frustumCulled = false;
  const inks = ['#c23a55', '#2f8f8a', '#d9932f', '#4d74c9', '#8a5ab0'], tint = new THREE.Color(), pose = new THREE.Object3D(), way = [];
  for (let i = 0; i < BOOKS; i++) {
    const high = 0.18 + 0.82 * dice(i, 1), y = floors[1].y + (floors[4].y + 14 - floors[1].y) * high, free = 1 + 7.5 * high;
    way.push({ a: dice(i, 2) * TAU, r: 1.2 + dice(i, 3) * free, y, turn: (dice(i, 4) - 0.5) * 0.12, bob: 0.25 + high * 1.5, tip: (dice(i, 5) - 0.5) * (0.5 + high * 2.4), phase: dice(i, 6) * TAU, size: 0.9 + dice(i, 7) * 0.9 });
    books.setColorAt(i, tint.set(inks[i % inks.length]));
  }
  engine.lit(books, { every: 1500 });
  books.castShadow = false;

  // The shelves: one painted strip per floor, cut into six so that each piece takes the light of the lamps near it.
  const map = new THREE.CanvasTexture(paintShelves());
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.wrapS = map.wrapT = THREE.RepeatWrapping;
  s.end(() => map.dispose());
  const board = engine.material({ map, rough: 0.8, side: THREE.BackSide }), WALL = 14.25, PIECES = 6;
  floors.forEach((f, i) => {
    const high = Math.min(9, (floors[i + 1]?.y ?? f.y + 9) - f.y - (i < 4 ? 1 : 0));
    for (let k = 0; k < PIECES; k++) {
      const from = k / PIECES * TAU, strip = new THREE.CylinderGeometry(WALL, WALL, high, 10, 1, true, from, TAU / PIECES), a = from + TAU / PIECES / 2, at = new THREE.Vector3(Math.sin(a) * 11.5, high / 2, Math.cos(a) * 11.5), uv = strip.attributes.uv;
      for (let n = 0; n < uv.count; n++) uv.setXY(n, (uv.getX(n) + k) * 14 / 4 + i * 0.25, uv.getY(n) * high / 6 + i * 0.5);
      strip.translate(-at.x, 0, -at.z);
      const piece = s.add(new THREE.Mesh(strip, board));
      piece.position.set(LIBRARY.x + at.x, f.y + at.y, LIBRARY.z + at.z);
      engine.lit(piece, { every: 1200 });
      piece.castShadow = false;
    }
  });

  // the night on the inside of the dome, with a few figures nobody has named yet
  const sky = s.add(new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.11, 0), engine.material({ color: '#fff3d6', glow: '#ffe2a8', glowPower: 3 }), 150)), spot = new THREE.Vector3(), figures = [];
  sky.frustumCulled = false; sky.castShadow = false;
  const onDome = (a, h, out) => { const y = 3 + h * 14, r = 15.3 * Math.sqrt(1 - (y / 19) ** 2); return out.set(LIBRARY.x + Math.sin(a) * r, LIBRARY.dome + y, LIBRARY.z + Math.cos(a) * r); };
  for (let i = 0; i < 150; i++) { pose.position.copy(onDome(dice(i, 40) * TAU, dice(i, 41), spot)); pose.rotation.set(0, 0, 0); pose.scale.setScalar(0.5 + dice(i, 42) ** 3 * 2); pose.updateMatrix(); sky.setMatrixAt(i, pose.matrix); }
  for (let f = 0; f < 7; f++) { let a = f / 7 * TAU, h = 0.1 + dice(f, 43) * 0.35; for (let n = 0; n < 5; n++) { figures.push(...onDome(a, h, spot).toArray()); a += 0.1 + dice(f, 44 + n) * 0.12; h += (dice(f, 50 + n) - 0.4) * 0.22; figures.push(...onDome(a, h, spot).toArray()); } }
  s.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(figures, 3)), new THREE.LineBasicMaterial({ color: '#a98a5a', transparent: true, opacity: 0.55 })));

  // dust in the light, one point each
  const dust = new THREE.BufferGeometry(), spots = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++) { const a = dice(i, 11) * TAU, r = Math.sqrt(dice(i, 12)) * 9.5; spots.set([LIBRARY.x + Math.sin(a) * r, floors[0].y + dice(i, 13) * 48, LIBRARY.z + Math.cos(a) * r], i * 3); }
  dust.setAttribute('position', new THREE.BufferAttribute(spots, 3));
  const motes = s.add(new THREE.Points(dust, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: engine.uniforms.uTime },
    vertexShader: `uniform float uTime; varying float vA; void main() { vec3 p = position; float n = p.x * 3.7 + p.z * 5.1; p.x += sin(uTime * 0.13 + n) * 0.8; p.z += cos(uTime * 0.11 + n) * 0.8; p.y = ${floors[0].y.toFixed(1)} + mod(p.y + uTime * (0.08 + 0.1 * fract(n)), 48.0);
      vec4 v = modelViewMatrix * vec4(p, 1.0); vA = smoothstep(40.0, 4.0, -v.z) * (0.5 + 0.5 * sin(uTime * 0.9 + n * 7.0)); gl_PointSize = clamp(46.0 / -v.z, 1.0, 5.0); gl_Position = projectionMatrix * v; }`,
    fragmentShader: 'varying float vA; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.0, 0.82, 0.5) * vA * 0.5 * smoothstep(0.5, 0.1, d), 1.0); }',
  })));
  motes.frustumCulled = false;

  // the lamp in the dome: a paper moon that whoever crosses the well passes under
  const moon = s.add(new THREE.Mesh(new THREE.SphereGeometry(1.7, 32, 20), engine.material({ color: '#ffe9c4', glow: '#ffdca0', glowPower: 0.85, rough: 0.9 })));
  moon.position.set(LIBRARY.x, floors[4].y + 14.5, LIBRARY.z);
  s.glow('moon', [LIBRARY.x, floors[4].y + 14.5, LIBRARY.z], [15, 13, 9]);
  s.glow('well', [LIBRARY.x, floors[3].y + 3, LIBRARY.z], [8, 7, 4]);

  const floorAt = y => { let i = 0; while (i + 1 < floors.length && y + 0.9 >= floors[i + 1].y) i++; return i; };
  let on = floorAt(player.y), slow = 1;
  app.tryUse('shell')?.hint?.('worlds.library', 'Hold [[jump]] and you rise higher. The higher you get, the less you weigh.', { ms: 9000 });
  if (on === 0 && Math.abs(player.pitch) < 0.01) player.pitch = 0.42;              // whoever arrives looks up, as in any tower
  s.update((dt, t) => {
    const now = floorAt(player.y);
    if (now !== on) { if (now > on) app.audio.play('worlds:stage-lighter', { rate: 0.8 + now * 0.12 }); on = now; }
    slow = s.calm() ? 0.25 : 1;
    for (let i = 0; i < BOOKS; i++) {
      const b = way[i], a = b.a + t * b.turn * slow;
      pose.position.set(LIBRARY.x + Math.sin(a) * b.r, Math.min(roof - 8, b.y + Math.sin(t * 0.3 * slow + b.phase) * b.bob), LIBRARY.z + Math.cos(a) * b.r);
      pose.rotation.set(b.tip * Math.sin(t * 0.21 * slow + b.phase), a, b.tip * Math.cos(t * 0.17 * slow + b.phase));
      pose.scale.setScalar(b.size);
      pose.updateMatrix();
      books.setMatrixAt(i, pose.matrix);
    }
    books.instanceMatrix.needsUpdate = true;
  }, ORDER.FX);
}
