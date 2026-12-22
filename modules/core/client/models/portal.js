// The doorway: a small marquee theatre front. Its surface is a window: the sky and the hills of the world behind it,
// seen from where you stand, so the view shifts as you walk past.
import { Parts } from '../parts.js';
import { chaser, edgeBulbs, lettering } from './signs.js';

export const OPENING = { w: 2.36, h: 3.36 };          // clear width and height of the passage
const IRON = '#23252f';
const BRASS = '#b98a45';
const LEVELS = 6;                                      // steps of marquee brightness; steps share materials and draw calls
export const DARK = { name: '', by: '', people: 0, glow: 0, sky: null };

const VERTEX = /* glsl */`
varying vec3 vAt;                  // the point on the surface, in door space
varying vec3 vEye;                 // the eye, in door space
varying float vDist;
void main() {
  vAt = position;
  vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vDist = distance(world.xyz, cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FRAGMENT = /* glsl */`
uniform float uTime, uFogDensity, uSeed, uLit, uStars;
uniform vec3 uFogColor, uZenith, uHorizon, uGround, uSun, uAccent;
varying vec3 vAt, vEye;
varying float vDist;
float hash(float n) { return fract(sin(n * 127.1 + uSeed) * 43758.5453); }
float noise(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(i), hash(i + 1.0), f); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + uSeed) * 43758.5453); }
void main() {
  vec2 half_ = vec2(${(OPENING.w / 2).toFixed(3)}, ${OPENING.h.toFixed(3)});
  vec2 p = vAt.xy;
  float edge = min(min(half_.x - abs(p.x), p.y), half_.y - p.y);
  vec2 wob = vec2(sin(p.y * 5.0 + uTime * 1.3), cos(p.x * 6.0 - uTime * 1.1)) * 0.012;
  vec3 d = normalize(vAt - vEye);
  d.xy += wob * 1.6;
  float ahead = max(abs(d.z), 0.08);
  vec2 slope = d.xy / ahead;
  vec3 col;
  if (uLit > 0.5) {
    float up = clamp(slope.y * 0.9 + 0.12, 0.0, 1.0);
    col = mix(uHorizon, uZenith, pow(up, 0.6));
    vec2 toSun = slope - vec2(0.22, 0.16);
    col += uSun * (exp(-dot(toSun, toSun) * 26.0) * 0.55 + smoothstep(0.075, 0.06, length(toSun)) * 1.1);
    vec2 cell = floor(slope * 34.0);
    col += step(0.965, hash2(cell)) * uStars * smoothstep(0.15, 0.7, up) * (0.5 + 0.5 * sin(uTime * 2.0 + hash2(cell) * 40.0)) * 0.7;
    for (int i = 0; i < 4; i++) {
      float n = float(i), deep = 26.0 / (1.0 + n * 1.7);
      vec2 q = p + slope * deep;
      float hill = 0.55 + (noise(q.x * 0.35 / (1.0 + n * 0.1) + n * 17.0) * 2.4 + noise(q.x * 1.1 + n * 9.0) * 0.7) * (deep / 14.0 + 0.35) - n * 0.12;
      float aa = 0.03 + deep * 0.004;
      vec3 tone = mix(uHorizon, uGround, 0.35 + n * 0.2) * (0.85 - n * 0.16);
      vec2 g = q * vec2(3.6, 4.2), w = floor(g);
      float lamp = step(0.955, hash2(w + n * 31.0)) * step(q.y, hill - 0.3) * step(0.2, q.y) * smoothstep(0.34, 0.2, max(abs(fract(g.x) - 0.5), abs(fract(g.y) - 0.5)));
      col = mix(col, tone + vec3(1.0, 0.62, 0.25) * lamp * 1.3, smoothstep(hill + aa, hill - aa, q.y));
    }
    col = mix(col, col * 1.25 + uAccent * 0.05, 0.5 + 0.5 * sin(p.y * 2.0 - uTime * 0.8));
  } else {
    float line = 0.5 + 0.5 * sin(p.y * 60.0 - uTime * 3.0), drift = noise(p.x * 1.5 + uTime * 0.2) * noise(p.y * 1.2 - uTime * 0.3 + 5.0);
    col = vec3(0.012, 0.016, 0.034) + uAccent * (0.015 * line + 0.09 * drift * drift);
  }
  float rim = exp(-edge * 9.0) * (0.75 + 0.25 * sin(uTime * 2.2 + p.y * 3.0 + p.x * 4.0));
  col += uAccent * rim * (uLit > 0.5 ? 1.4 : 0.25);
  float fog = 1.0 - exp(-pow(vDist * uFogDensity, 1.35));
  gl_FragColor = vec4(mix(col, uFogColor, clamp(fog, 0.0, 1.0)), 1.0);
}`;

function surface(app, THREE, accent) {
  const shared = app.engine.uniforms;
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide,
    uniforms: {
      uTime: shared.uTime, uFogColor: shared.uFogColor, uFogDensity: shared.uFogDensity,
      uSeed: { value: 0 }, uLit: { value: 0 }, uStars: { value: 0.5 }, uAccent: { value: new THREE.Color(accent) },
      uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uGround: { value: new THREE.Color() }, uSun: { value: new THREE.Color() },
    },
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(OPENING.w, OPENING.h), material);
  mesh.geometry.translate(0, OPENING.h / 2, 0);
  return mesh;
}

/** The part that never changes: posts, steps, marquee box and crown. */
function frame(kit, accent) {
  const p = new Parts(kit);
  p.box(3.7, 0.08, 1.3, '#4a4454', [0, 0.04, 0], { bevel: 0.02 });
  for (const s of [-1, 1]) {
    p.box(0.6, 0.55, 0.78, IRON, [s * 1.5, 0.35, 0], { finish: 'gloss', bevel: 0.04 });
    p.box(0.42, 2.9, 0.56, accent, [s * 1.5, 2.05, 0], { finish: 'gloss', bevel: 0.03 });
    p.box(0.52, 0.1, 0.66, BRASS, [s * 1.5, 0.66, 0], { finish: 'gloss' });
    p.box(0.52, 0.12, 0.66, BRASS, [s * 1.5, 3.42, 0], { finish: 'gloss' });
    for (const z of [-1, 1]) for (const x of [-0.11, 0, 0.11]) p.box(0.035, 2.5, 0.03, BRASS, [s * 1.5 + x, 2.05, z * 0.285], { finish: 'gloss' });
  }
  p.box(3.72, 1.2, 1.1, accent, [0, 4.1, 0], { finish: 'gloss', bevel: 0.05 });
  for (const y of [3.48, 4.72]) p.box(3.8, 0.07, 1.18, BRASS, [0, y, 0], { finish: 'gloss' });
  p.box(2.2, 0.2, 0.7, IRON, [0, 4.84, 0], { finish: 'gloss', bevel: 0.03 });
  p.box(1.1, 0.18, 0.5, accent, [0, 5.02, 0], { finish: 'gloss', bevel: 0.03 });
  p.lathe([[0, -0.26], [0.16, -0.2], [0.26, 0], [0.16, 0.2], [0, 0.26]], BRASS, [0, 5.1, 0], { finish: 'gloss', seg: 12, rot: [Math.PI / 2, 0, 0] });
  return p;
}

const small = info => {
  const bits = [];
  if (info.by) bits.push(`BY ${info.by.toUpperCase()}`);
  if (info.people) bits.push(info.people === 1 ? '1 INSIDE' : `${info.people} INSIDE`);
  return bits.join(', ');
};

/** app is needed for the shared uniforms; info is what the server says about the world behind the door. */
export function portal(app, kit, data = {}, info = DARK) {
  const accent = data.accent ?? '#ff7a3d', lit = !!info.sky, level = lit ? Math.round(Math.min(1, info.glow) * LEVELS) / LEVELS : 0;
  const p = frame(kit, accent), panel = lit ? '#ffd9a0' : '#3a3446', power = lit ? 0.5 + level * 0.75 : 0.12;
  const sides = { front: [], back: [], small: [] };
  for (const z of [-1, 1]) {
    p.box(3.36, 0.9, 0.03, panel, [0, 4.1, z * 0.56], { finish: { glow: power } });
    const words = lettering(kit, (info.name || 'YOU\'VE GOT NEXT').toUpperCase(), 3.1, small(info) ? 0.56 : 0.74, [0, small(info) ? 4.2 : 4.1, z * 0.585], { color: lit ? '#1a1228' : '#b9b2c4', glow: lit ? 0 : 0.12 }, 15);
    const line = lettering(kit, small(info), 3, 0.28, [0, 3.8, z * 0.585], { color: '#8a2b3f', font: 'barlow', glow: 0 }, 60);
    if (z < 0) for (const m of [...words, ...line]) m.rotation.y = Math.PI;
    sides[z > 0 ? 'front' : 'back'].push(...words, ...line);
    sides.small.push(...line);
  }
  const points = [...edgeBulbs(3.52, 1.06, 0.575, 0.25, 3.57), ...edgeBulbs(3.52, 1.06, -0.575, 0.25, 3.57)];
  const bulbs = chaser(kit, points, { r: 0.05, bright: lit ? 1.4 + level * 2.2 : 0.18, dim: lit ? 0.35 + level * 0.3 : 0.1 });
  const glass = surface(app, kit.THREE, accent);
  const view = p.build(glass, ...bulbs.meshes, ...sides.front, ...sides.back);
  if (lit) {
    const u = glass.material.uniforms;
    u.uLit.value = 1; u.uStars.value = info.sky.stars;
    u.uZenith.value.set(info.sky.zenith); u.uHorizon.value.set(info.sky.horizon); u.uGround.value.set(info.sky.ground); u.uSun.value.set(info.sky.sun);
    let seed = 7;
    for (const ch of info.name) seed = (seed * 31 + ch.charCodeAt(0)) % 997;
    u.uSeed.value = seed;
  }
  view.userData.door = { bulbs, sides, lit, speed: lit ? 1.2 + level * 4 : 0 };
  return view;
}
