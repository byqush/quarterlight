// What moves, shines or is a window: the doorways of the memories, the shutter, the washing machines, the van in the rain, the quarter. Owner: W13.3.
import { ROOMS } from '../../shared/defs/memory.js';

const flat = { bevel: 0 };
const VERTEX = /* glsl */`
varying vec2 vAt; varying float vFar;
void main() { vAt = uv; vec4 at = modelMatrix * vec4(position, 1.0); vFar = distance(at.xyz, cameraPosition); gl_Position = projectionMatrix * viewMatrix * at; }`;

// ── the doorway: one walks through the screen of a cabinet ────────────────
const CURTAIN = /* glsl */`
uniform vec3 uColor; uniform float uTime, uCalm;
varying vec2 vAt; varying float vFar;
void main() {
  float line = 0.5 + 0.5 * sin(vAt.y * 190.0 - uTime * 2.0 * uCalm), roll = smoothstep(0.12, 0.0, abs(fract(vAt.y + uTime * 0.09 * uCalm) - 0.5));
  vec2 e = min(vAt, 1.0 - vAt);
  float rim = exp(-min(e.x * 2.9, e.y * 3.0) * 7.0);
  float a = (0.05 + 0.05 * line + 0.05 * roll + 0.34 * rim) * smoothstep(0.8, 4.0, vFar);
  gl_FragColor = vec4(uColor * a, 1.0);
}`;
export function screenDoor(kit, app, { title, color }) {
  const { THREE } = kit, ink = kit.mat({ color: '#1a1726', rough: 0.4 }), paint = kit.mat({ color: '#5a2f3a', rough: 0.4 }), brass = kit.mat({ color: '#c89b4a', rough: 0.3, metal: 0.7 }), tube = kit.mat({ color, glow: true, glowPower: 2.2 });
  const g = kit.group(kit.box(4.1, 1.1, 0.6, paint, [0, 3.75, 0.26]), kit.box(4.2, 0.07, 0.68, brass, [0, 3.18, 0.27]), kit.box(4.2, 0.07, 0.68, brass, [0, 4.32, 0.27]), kit.box(3.7, 0.84, 0.03, kit.mat({ color: '#ffe3b4', glow: true, glowPower: 0.62 }), [0, 3.75, 0.57]));      // a lit board with dark letters, like every doorway of the city
  for (const s of [-1, 1]) {
    g.add(kit.box(0.5, 3.15, 0.5, paint, [s * 1.78, 1.58, 0.2]), kit.box(0.09, 3.02, 0.6, ink, [s * 1.5, 1.52, 0.18]), kit.box(0.035, 2.94, 0.035, tube, [s * 1.45, 1.49, 0.46], flat), kit.box(0.56, 0.09, 0.56, brass, [s * 1.78, 0.045, 0.2]), kit.box(0.3, 0.05, 0.02, tube, [s * 1.78, 2.6, 0.46], flat));
    g.add(kit.box(0.42, 0.06, 0.3, ink, [s * 1.8, 1.02, 0.55]), kit.cyl(0.035, 0.035, 0.03, tube, [s * 1.8, 1.06, 0.6], 8));
  }
  g.add(kit.box(2.92, 0.035, 0.035, tube, [0, 2.96, 0.46], flat));
  const still = kit.join(g), sign = kit.sign(title, { color: '#1a1228', size: 0.62 }), k = Math.min(1, 3.4 / sign.userData.size[0]);
  sign.scale.setScalar(k);
  sign.position.set(0, 3.75, 0.595);
  // one bulb after the other around the sign: dim until somebody has been inside
  const dots = kit.group(), lamp = kit.mat({ color: '#ffd27a', glow: true, glowPower: 0.35 }), points = [];
  for (let i = 0; i <= 14; i++) points.push([-1.96 + i * 0.28, 4.24], [-1.96 + i * 0.28, 3.26]);
  for (let i = 1; i < 4; i++) points.push([-1.96, 3.26 + i * 0.245], [1.96, 3.26 + i * 0.245]);
  for (const [x, y] of points) dots.add(kit.box(0.055, 0.055, 0.05, lamp, [x, y, 0.58], flat));
  const bulbs = kit.join(dots);
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(2.92, 2.96), new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: CURTAIN, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(color) }, uTime: app.engine.uniforms.uTime, uCalm: { value: 1 } },
  }));
  curtain.position.set(0, 1.48, 0.1);
  curtain.castShadow = false;
  const view = kit.group(still, sign, bulbs, curtain);
  view.userData.door = { bulbs, curtain, lit: null };
  return view;
}
/** lit: this player has been in there. */
export function dressDoor(kit, view, lit, calm) {
  const d = view.userData.door;
  d.curtain.material.uniforms.uCalm.value = calm ? 0 : 1;
  if (d.lit === lit) return;
  d.lit = lit;
  const mat = kit.mat({ glow: true, glowPower: lit ? 2.4 : 0.35, vertexColors: true, rough: 0.5 });
  d.bulbs.traverse(o => { if (o.isMesh) o.material = mat; });
}

// ── the shutter ───────────────────────────────────────────────────────────
function lampsOf(kit) {
  return ROOMS.map((r, i) => kit.box(0.34, 0.34, 0.05, kit.mat({ color: '#17151f', rough: 0.3 }), [-0.78 + i * 0.52, 3.55, 0.3]));
}
export function shutter(kit, up) {
  const ash = kit.mat({ color: '#77727f', rough: 0.55, metal: 0.2 }), slat = kit.mat({ color: '#8d8799', rough: 0.5, metal: 0.25 }), dark = kit.mat({ color: '#4a4654', rough: 0.6 }), g = kit.group(kit.box(4.6, 0.72, 0.46, ash, [0, 3.55, 0.05]), kit.box(4.66, 0.05, 0.5, dark, [0, 3.17, 0.05]));
  for (const s of [-1, 1]) g.add(kit.box(0.24, 3.2, 0.3, ash, [s * 2.16, 1.6, 0.02]));
  if (!up) for (let i = 0; i < 12; i++) g.add(kit.box(4.1, 0.235, 0.06, slat, [0, 0.14 + i * 0.262, -0.02 + (i % 2) * 0.01], { bevel: 0.025 }));
  if (!up) g.add(kit.box(0.7, 0.09, 0.08, dark, [0, 0.32, 0.06]));
  for (let i = 0; i < 4; i++) g.add(kit.box(0.4, 0.4, 0.04, dark, [-0.78 + i * 0.52, 3.55, 0.28], flat));
  const view = kit.group(kit.join(g)), lamps = lampsOf(kit);
  if (!up) { const plate = kit.join(kit.sign('INVENTORY ROOM\nVISITS BY APPOINTMENT', { back: '#c4c0cc', color: '#23212b', font: 'barlow', size: 0.36 })); plate.position.set(0, 1.85, 0.075); view.add(plate); }
  view.add(...lamps);
  view.userData.lamps = lamps;
  return view;
}
/** A small window for every memory, in the light of its doorway once one has been there. */
export function dressShutter(kit, view, seen) {
  view.userData.lamps.forEach((lamp, i) => { lamp.material = kit.mat(seen.has(ROOMS[i].id) ? { color: ROOMS[i].color, glow: true, glowPower: 1.7 } : { color: '#17151f', rough: 0.3 }); });
}

// ── a washing machine ─────────────────────────────────────────────────────
export function washer(kit) {
  const white = kit.mat({ color: '#e6dfd0', rough: 0.3 }), chrome = kit.mat({ color: '#cfd4da', rough: 0.15, metal: 0.8 }), dark = kit.mat({ color: '#223039', rough: 0.4 }), ring = kit.cyl(0.33, 0.33, 0.05, chrome, [0, 0.72, 0.4], 24), well = kit.cyl(0.28, 0.28, 0.054, kit.mat({ color: '#1f8f8a', glow: true, glowPower: 0.75 }), [0, 0.72, 0.402], 24);
  ring.rotation.x = well.rotation.x = Math.PI / 2;
  const still = kit.join(kit.group(kit.box(0.98, 1.24, 0.78, white, [0, 0.64, 0]), kit.box(0.96, 0.26, 0.6, dark, [0, 1.37, -0.08]), ring, well, kit.box(0.06, 0.12, 0.04, chrome, [0.34, 0.72, 0.42]), kit.box(0.2, 0.09, 0.02, chrome, [-0.3, 1.38, 0.225], flat),
    kit.box(0.05, 0.05, 0.02, kit.mat({ color: '#ffd27a', glow: true, glowPower: 2 }), [0.32, 1.38, 0.225], flat), kit.box(0.9, 0.05, 0.7, dark, [0, 0.025, 0], flat)));
  const wash = kit.group();
  [['#ff7a6d', 0.12, 0.1], ['#ffd27a', -0.1, 0.12], ['#f5ecdd', 0.02, -0.14], ['#6aa8ff', 0.15, -0.06]].forEach(([c, x, y]) => { const b = kit.ball(0.09, kit.mat({ color: c, rough: 0.9 }), [x, y, 0]); b.scale.set(1.25, 0.8, 0.16); wash.add(b); });
  const load = kit.join(wash);
  load.position.set(0, 0.72, 0.434);
  const view = kit.group(still, load);
  view.userData.load = load;
  return view;
}
export function turnWasher(view, prop, t, calm) { view.userData.load.rotation.z = -(t * (calm ? 0.4 : 2.1) + prop.data.phase); }

// ── the van ───────────────────────────────────────────────────────────────
const RAIN = /* glsl */`
uniform float uTime, uCalm, uWide; uniform vec2 uSize;
varying vec2 vAt; varying float vFar;
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float glow(vec2 p, vec2 at, float r) { float d = length(p - at) / r; return smoothstep(1.0, 0.72, d) * 0.8 + exp(-d * d * 1.2) * 0.35; }
void main() {
  vec2 p = vAt * uSize, bent = p;
  float t = uTime * mix(0.15, 1.0, uCalm), wet = 0.0, shine = 0.0;
  for (int i = 0; i < 3; i++) {
    float n = float(i), wide = 0.055 + n * 0.03, col = floor(p.x / wide + n * 0.37), h = hash(col + n * 57.0), y = fract(p.y * 0.55 + t * (0.10 + 0.22 * h) + h * 7.0), x = fract(p.x / wide + n * 0.37) - 0.5 + 0.18 * sin(p.y * 9.0 + h * 40.0);
    float on = step(0.45, h), drop = smoothstep(0.30, 0.0, abs(x)) * smoothstep(0.045, 0.0, abs(y - 0.05)) * on, tail = smoothstep(0.17, 0.0, abs(x)) * smoothstep(0.55, 0.05, y) * step(0.05, y) * on;
    bent.x += (drop * 0.16 + tail * 0.05) * sign(x); bent.y += drop * 0.12;
    wet += tail * 0.25; shine += drop;
  }
  vec3 c = mix(vec3(0.030, 0.036, 0.085), vec3(0.075, 0.055, 0.12), smoothstep(uSize.y, 0.0, p.y));
  float across = uWide > 0.5 ? 1.0 : 0.6;
  for (int i = 0; i < 7; i++) {
    float n = float(i), h = hash(n * 3.7 + uSize.x), at = uSize.x * (0.08 + 0.14 * n + 0.05 * h);
    vec3 lamp = i == 2 ? vec3(0.95, 0.22, 0.30) : i == 5 ? vec3(0.25, 0.72, 0.70) : vec3(1.0, 0.58, 0.24);
    c += lamp * glow(bent, vec2(at, uSize.y * (0.42 + 0.3 * hash(n + 9.0))), (0.07 + 0.08 * h) * (uWide > 0.5 ? 1.5 : 1.0)) * 0.75 * across;
    c += lamp * 0.10 * exp(-abs(bent.x - at) * 9.0) * smoothstep(uSize.y * 0.4, 0.0, p.y);
  }
  c += vec3(0.35, 0.42, 0.55) * (shine * 0.35 + wet * 0.10);
  gl_FragColor = vec4(c, 1.0);
}`;
function pane(kit, app, w, h, wide = false) {
  const { THREE } = kit, mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: RAIN, uniforms: { uTime: app.engine.uniforms.uTime, uCalm: { value: app.ui.root.classList.contains('calm') ? 0 : 1 }, uWide: { value: wide ? 1 : 0 }, uSize: { value: new THREE.Vector2(w, h) } } }));
  mesh.castShadow = false;
  return mesh;
}
export function rainWindow(kit, app) {
  const rim = kit.mat({ color: '#2b2a33', rough: 0.5 }), glass = pane(kit, app, 1.86, 0.86), g = kit.group();
  for (const s of [-1, 1]) g.add(kit.box(2, 0.07, 0.07, rim, [0, 0.5 + s * 0.46, 0.035]), kit.box(0.07, 1, 0.07, rim, [s * 0.96, 0.5, 0.035]));
  glass.position.set(0, 0.5, 0.02);
  return kit.group(kit.join(g), glass);
}
export function vanCab(kit, app) {
  const dash = kit.mat({ color: '#33303d', rough: 0.6 }), cream = kit.mat({ color: '#d9ccae', rough: 0.4 }), seat = kit.mat({ color: '#8b3b34', rough: 0.7 }), dark = kit.mat({ color: '#17151f', rough: 0.5 }), chrome = kit.mat({ color: '#cfd4da', rough: 0.2, metal: 0.8 });
  const g = kit.group(kit.box(5, 0.34, 0.62, dash, [0, 0.98, -0.72], { bevel: 0.06 }), kit.box(5, 0.82, 0.4, cream, [0, 0.41, -0.84]), kit.box(0.6, 0.12, 0.03, kit.mat({ color: '#ffb46a', glow: true, glowPower: 1.2 }), [-1.2, 1.04, -0.4], flat), kit.box(0.5, 0.12, 0.03, dark, [0.35, 1.02, -0.4], flat), kit.box(0.2, 0.02, 0.01, kit.mat({ color: '#38d6c4', glow: true, glowPower: 2 }), [0.35, 1.03, -0.38], flat));
  for (const x of [-2.42, 2.42]) g.add(kit.box(0.16, 1.9, 0.14, cream, [x, 2.05, -0.98]));
  g.add(kit.box(0.09, 1.8, 0.1, cream, [0, 2.05, -0.98]), kit.box(5, 0.28, 0.16, cream, [0, 2.88, -0.98]));
  for (const x of [-1.2, 1.2]) g.add(kit.box(0.66, 0.2, 0.62, seat, [x, 0.52, 0.42], { bevel: 0.06 }), kit.box(0.64, 0.72, 0.17, seat, [x, 0.98, 0.76], { bevel: 0.06 }), kit.box(0.5, 0.42, 0.5, dark, [x, 0.21, 0.42]), kit.box(0.36, 0.2, 0.13, seat, [x, 1.44, 0.78], { bevel: 0.05 }));
  const wheel = new kit.THREE.Mesh(new kit.THREE.TorusGeometry(0.24, 0.022, 8, 24), dark);
  wheel.position.set(-1.2, 1.2, -0.24); wheel.rotation.x = -0.9;
  g.add(wheel, kit.box(0.44, 0.03, 0.03, dark, [-1.2, 1.2, -0.24]), kit.tube([[-1.2, 1.2, -0.24], [-1.2, 0.98, -0.5]], 0.03, dark));
  for (const x of [-1.2, 1.1]) { const w = kit.box(0.02, 0.95, 0.02, chrome, [x + 0.3, 1.6, -0.93], flat); w.rotation.z = -0.85; g.add(w); }
  const glass = pane(kit, app, 4.8, 1.68, true);
  glass.position.set(0, 1.92, -0.99);
  return kit.group(kit.join(g), glass);
}

// ── the light of Amalgam, and what lies there at the end ──────────────────
export function tube(kit) {
  const lamp = kit.box(2.2, 0.05, 0.06, kit.mat({ color: '#dfe8f2', glow: true, glowPower: 1.7, own: true }), [0, -0.05, 0], flat);
  const view = kit.group(kit.box(2.4, 0.07, 0.2, kit.mat({ color: '#8d8799', rough: 0.5 }), [0, 0.02, 0]), lamp);
  view.userData.lamp = lamp;
  return view;
}
export function leftQuarter(kit) {
  const { THREE } = kit, gold = kit.mat({ color: '#d9a24a', rough: 0.25, metal: 0.7 }), r = 0.2, body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.04, 14, 1, false, 0, Math.PI / 2), gold), g = kit.group(body);
  // the two cut sides, and the pane that burns
  g.add(kit.box(0.012, 0.04, r, gold, [0.004, 0, r / 2], flat), kit.box(r, 0.04, 0.012, gold, [r / 2, 0, 0.004], flat), kit.box(0.078, 0.05, 0.078, kit.mat({ color: '#ffd27a', glow: true, glowPower: 2.6 }), [0.07, 0, 0.07], flat));
  const coin = kit.join(g);
  coin.rotation.set(Math.PI / 2, Math.PI, 0);
  const turning = kit.group(coin);
  coin.position.set(-0.08, 0.02, 0);
  const view = kit.group(turning);
  view.userData.turning = turning;
  return view;
}
