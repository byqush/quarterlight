// The doorway: a small marquee theatre front. Its surface is a window: the sky and the hills of the world behind it,
// seen from where you stand, so the view shifts as you walk past. The body of a door is drawn by the batch in parts.js, all the windows of a
// world together are one more draw call.
import { Parts } from '../parts.js';
import { edgeBulbs } from './signs.js';

export const OPENING = { w: 2.36, h: 3.36 };          // clear width and height of the passage
const IRON = '#23252f';
const BRASS = '#b98a45';
const LEVELS = 6;                                      // steps of marquee brightness; steps share materials and draw calls
/** What is known about a door that leads nowhere. asks: it stands for a world that somebody has still to make. */
export const DARK = { name: '', by: '', people: 0, glow: 0, sky: null };
const LINE_INK = '#8a2b3f';

const VERTEX = /* glsl */`
attribute vec3 aAccent, aZenith, aHorizon, aGround, aSun, aMore;       // aMore: 0 dark, 0.5 waiting, 1 lit; stars; seed
varying vec3 vAt;                  // the point on the surface, in door space
varying vec3 vEye;                 // the eye, in door space
varying float vDist;
varying vec3 vAccent, vZenith, vHorizon, vGround, vSun, vMore;
void main() {
  vAt = position;
  vAccent = aAccent; vZenith = aZenith; vHorizon = aHorizon; vGround = aGround; vSun = aSun; vMore = aMore;
  mat4 place = modelMatrix * instanceMatrix;
  vEye = (inverse(place) * vec4(cameraPosition, 1.0)).xyz;
  vec4 world = place * vec4(position, 1.0);
  vDist = distance(world.xyz, cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FRAGMENT = /* glsl */`
uniform float uTime, uFogDensity;
uniform vec3 uFogColor;
varying vec3 vAt, vEye;
varying float vDist;
varying vec3 vAccent, vZenith, vHorizon, vGround, vSun, vMore;
float uSeed;
float hash(float n) { return fract(sin(n * 127.1 + uSeed) * 43758.5453); }
float noise(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(i), hash(i + 1.0), f); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + uSeed) * 43758.5453); }
void main() {
  vec3 uAccent = vAccent, uZenith = vZenith, uHorizon = vHorizon, uGround = vGround, uSun = vSun;
  float uLit = step(0.75, vMore.x), uWaits = step(0.25, vMore.x) - uLit, uStars = vMore.y;
  uSeed = floor(vMore.z + 0.5);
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
    col = vec3(0.012, 0.016, 0.034) + uAccent * (0.015 * line + 0.09 * drift * drift) * (1.0 + uWaits);
  }
  float rim = exp(-edge * 9.0) * (0.75 + 0.25 * sin(uTime * 2.2 + p.y * 3.0 + p.x * 4.0));
  col += uAccent * rim * (uLit > 0.5 ? 1.4 : 0.25 + uWaits * 0.55);
  float fog = 1.0 - exp(-pow(vDist * uFogDensity, 1.35));
  gl_FragColor = vec4(mix(col, uFogColor, clamp(fog, 0.0, 1.0)), 1.0);
}`;

const FLOATS = { aAccent: 3, aZenith: 3, aHorizon: 3, aGround: 3, aSun: 3, aMore: 3 };

/** The windows of all doors of a world as one mesh. show(prop, accent, info), hide(id), and mesh for a single one that is drawn by somebody else. */
export function createGlass(app, { room = 16, alone = false } = {}) {
  const { THREE, scene, uniforms: shared } = app.engine, doors = new Map(), color = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  const at = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3(), matrix = new THREE.Matrix4();
  const material = glassOf(app, THREE, shared);
  let mesh = null, stale = false;

  function make(n) {
    if (mesh) { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.dispose(); }
    const g = new THREE.PlaneGeometry(OPENING.w, OPENING.h);
    g.translate(0, OPENING.h / 2, 0);
    for (const [name, width] of Object.entries(FLOATS)) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(n * width), width));
    mesh = new THREE.InstancedMesh(g, material, n);
    mesh.name = 'core.batch glass';
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    if (!alone) scene.add(mesh);
  }
  function write(i, { prop, accent, info }) {
    const { attributes: a } = mesh.geometry, put = (name, hex) => color.set(hex).toArray(a[name].array, i * 3), sky = info.sky;
    mesh.setMatrixAt(i, matrix.compose(at.set(prop.x, prop.y, prop.z), turn.setFromAxisAngle(up, prop.yaw), size.setScalar(prop.scale || 1)));
    put('aAccent', accent);
    let seed = 7;
    if (sky) {
      put('aZenith', sky.zenith); put('aHorizon', sky.horizon); put('aGround', sky.ground); put('aSun', sky.sun);
      for (const ch of info.name) seed = (seed * 31 + ch.charCodeAt(0)) % 997;
    }
    a.aMore.setXYZ(i, sky ? 1 : info.asks ? 0.5 : 0, sky?.stars ?? 0.5, seed);
  }
  function draw() {
    stale = false;
    const n = doors.size;
    if (!mesh || mesh.instanceMatrix.count < n) make(Math.max(room, Math.ceil(n * 1.5)));
    let i = 0;
    for (const door of doors.values()) write(i++, door);
    mesh.count = n;
    mesh.visible = n > 0;
    mesh.instanceMatrix.needsUpdate = true;
    for (const name of Object.keys(FLOATS)) mesh.geometry.attributes[name].needsUpdate = true;
  }
  return {
    show(prop, accent, info) { doors.set(prop.id, { prop, accent, info }); stale = true; },
    hide(id) { if (doors.delete(id)) stale = true; },
    /** The place of a door has changed. */
    touch(id) { if (doors.has(id)) stale = true; },
    /** Once per frame. */
    work() { if (stale) draw(); },
    get mesh() { if (stale) draw(); return mesh; },
  };
}

let glass = null;
/** One material for every window there is. */
function glassOf(app, THREE, shared) {
  if (glass) return glass;
  glass = new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide, name: 'core-glass',
    uniforms: { uTime: shared.uTime, uFogColor: shared.uFogColor, uFogDensity: shared.uFogDensity },
  });
  glass.userData.shared = true;
  return glass;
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

/** Which of the few bodies a door wears: doors with the same key share one. */
export const bodyOf = (accent, info) => `door|${accent}|${stateOf(info)}|${levelOf(info)}`;
const stateOf = info => (info.sky ? 'lit' : info.asks ? 'asks' : 'dark');
const levelOf = info => (info.sky ? Math.round(Math.min(1, info.glow) * LEVELS) / LEVELS : 0);

const POWER = { lit: 0.8, asks: 0.62, dark: 0.12 };       // the glass of a lit marquee is dark paint with much light behind it: lamps nearby must not wash out the letters

/** Body and words. info is what the server says about the world behind the door; line replaces the small print, glass are words in the window. */
export function doorway(kit, accent = '#ff7a3d', info = DARK) {
  const state = stateOf(info), level = levelOf(info), lit = state !== 'dark', line = info.line ?? small(info);
  const p = frame(kit, accent), panel = lit ? '#d0b080' : '#3a3446';
  for (const z of [-1, 1]) {
    const back = z < 0;
    p.box(3.36, 0.9, 0.03, panel, [0, 4.1, z * 0.56], { finish: { glow: POWER[state] + level * 0.1 } });
    p.words((info.name || 'YOU\'VE GOT NEXT').toUpperCase(), 3.1, line ? 0.56 : 0.74, [0, line ? 4.2 : 4.1, z * 0.585], { color: lit ? '#1a1228' : '#b9b2c4', glow: lit ? 0 : 0.12, limit: 15, back });
    p.words(line, 3, 0.28, [0, 3.8, z * 0.585], { color: LINE_INK, font: 'barlow', limit: 60, back });
    (info.glass ?? []).forEach((text, i, all) => p.words(text, 1.9, 0.5, [0, 1.95 + ((all.length - 1) / 2 - i) * 0.44, z * 0.05], { color: '#ffd27a', font: 'vt323', glow: 0.75, limit: 99, back }));
  }
  const points = [...edgeBulbs(3.52, 1.06, 0.575, 0.25, 3.57), ...edgeBulbs(3.52, 1.06, -0.575, 0.25, 3.57)];
  const bulbs = { lit: { bright: 1.4 + level * 2.2, dim: 0.35 + level * 0.3, speed: 1.2 + level * 4 }, asks: { bright: 1.2, dim: 0.2, speed: 0.9 }, dark: { bright: 0.18, dim: 0.1, speed: 0 } };
  return p.bulbs(points, { r: 0.05, ...bulbs[state] });
}

/** A door as an object of its own, for icons and ghosts. */
export function portal(app, kit, data = {}, info = DARK) {
  const glass = createGlass(app, { room: 1, alone: true }), accent = data.accent ?? '#ff7a3d';
  glass.show({ id: 'one', x: 0, y: 0, z: 0, yaw: 0, scale: 1 }, accent, info);
  return doorway(kit, accent, info).build(glass.mesh);
}
