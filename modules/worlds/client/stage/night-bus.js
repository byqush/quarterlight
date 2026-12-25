// The Night Bus. The bus stands still and the city drives past. Every house, lamp and car belongs to a number along an endless road and
// is thrown with the dice of that number, so nothing repeats, nothing has a seam, and everybody on board sees the same corner.
import { ORDER } from '../../../../shared/constants.js';
import { BUS, busWay, busSpeed } from '../../shared/props-stage.js';
import { dice } from './sets.js';

const MID = (BUS.x0 + BUS.x1) / 2, HERE = (BUS.z0 + BUS.z1) / 2, ROAD = BUS.road;
const KERB = 8.5, FRONT = 12.5;             // metres from the middle of the bus to the kerbs and to the fronts of the houses
const HOUSE = { every: 13, back: 7, ahead: 13 }, LAMP = { every: 18, back: 5, ahead: 9 }, CAR = { every: 15, back: 6, ahead: 10 }, TREE = { every: 18, back: 5, ahead: 8 };
const WRAP = 4680;                          // metres after which the pattern of the road may start again: a multiple of 13, 18, 15, 6
const SIGNS = [['NOODLES', '#ff4f7b'], ['OPEN LATE', '#ffd27a'], ['PIANOS', '#6aa8ff'], ['LAUNDRY', '#38d6c4'], ['TEA', '#ff7a3d'], ['HOTEL', '#ff4f7b'], ['BATHS', '#38d6c4'], ['TUBES', '#ffd27a']];
const STOPS = ['FERRY STAIRS', 'OLD GASWORKS', 'TWO BRIDGES', 'UMBRELLA STREET', 'THE LONG WALL', 'NIGHT MARKET', 'NOBODY GETS OFF HERE', 'PIANO FACTORY', 'SLEEPERS\' HILL', 'LAST BUT ONE'];
const STOP_S = 24;
const STRAP = { gone: 1, whole: 1.5 };      // metres from the lens
const RAIL = { x: 1.69, y: 2.82 };         // the handrails run over the middle of the double seats, close under the ceiling: the lens of somebody in the aisle travels a metre beside them, and what hangs there would cut through the picture
const PAINT = ['#8f2138', '#2f6f8f', '#c9b48a', '#2b2f3f', '#d9d3c6', '#3f6b4f'];

const FOG = /* glsl */`
uniform vec3 uFogColor; uniform float uFogDensity;
vec3 fog(vec3 c, vec3 at) { return mix(c, uFogColor, 1.0 - exp(-pow(distance(at, cameraPosition) * uFogDensity, 1.35))); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`;

// ── houses: one box each, everything on their fronts is painted by the shader ──
const HOUSE_VERTEX = /* glsl */`
attribute vec4 look; varying vec3 vAt, vLocal, vN; varying vec4 vLook; varying vec3 vSize;
void main() {
  vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vLocal = position * vSize; vN = normal; vLook = look;
  vec4 at = modelMatrix * instanceMatrix * vec4(position, 1.0); vAt = at.xyz;
  gl_Position = projectionMatrix * viewMatrix * at;
}`;
const HOUSE_FRAGMENT = /* glsl */`
varying vec3 vAt, vLocal, vN; varying vec4 vLook; varying vec3 vSize; uniform float uTime;
${FOG}
vec3 pick(float k) { return k < 0.2 ? vec3(0.20, 0.09, 0.07) : k < 0.4 ? vec3(0.24, 0.14, 0.07) : k < 0.6 ? vec3(0.09, 0.09, 0.15) : k < 0.8 ? vec3(0.19, 0.10, 0.15) : vec3(0.08, 0.13, 0.14); }
void main() {
  float along = abs(vN.x) > 0.5 ? vLocal.z + vSize.z * 0.5 : vLocal.x + vSize.x * 0.5, wide = abs(vN.x) > 0.5 ? vSize.z : vSize.x, y = vLocal.y;
  vec3 wall = pick(vLook.x);
  float street = exp(-y * 0.16);
  vec3 c = wall * (0.24 + 1.7 * street * vec3(1.0, 0.66, 0.36));
  c *= 0.92 + 0.08 * step(0.12, fract(y * 3.0)) ;
  if (abs(vN.y) < 0.5) {
    if (y < 3.7) {                                                                  // the shop: a wide lit window, a dark door, a band for the sign
      float door = step(abs(along - wide * (0.2 + 0.6 * vLook.y)), 0.65) * step(y, 2.5);
      float pane = step(0.55, y) * step(y, 2.75) * step(0.7, along) * step(along, wide - 0.7) * (1.0 - step(abs(fract(along / 2.6) - 0.5), 0.02) );
      float open = step(0.38, vLook.z);
      vec3 inside = mix(vec3(1.0, 0.62, 0.28), vLook.w > 0.66 ? vec3(0.45, 0.85, 0.9) : vLook.w > 0.4 ? vec3(1.0, 0.45, 0.4) : vec3(1.0, 0.74, 0.4), 0.7);
      float good = hash(floor(vec2(along * 2.6, y * 1.25)) + vLook.xy * 91.0), up = fract(y * 1.25), wide = abs(fract(along * 2.6) - 0.5);      // goods stand dark before a lit back wall
      float shelf = (1.0 - 0.6 * step(up, 0.2 + 0.55 * good) * step(wide, 0.2 + 0.2 * fract(good * 7.0))) * (0.35 + 0.65 * smoothstep(0.0, 0.1, up)) * (0.6 + 0.16 * y);
      c = mix(c, open > 0.5 ? inside * (1.25 * shelf + 0.16) * vec3(0.95, 0.72, 0.55) : vec3(0.03, 0.035, 0.05), pane);
      c = mix(c, open > 0.5 ? inside * 0.5 : wall * 0.25, door);
      c *= 1.0 - 0.6 * step(2.9, y) * step(y, 3.6);
    } else {
      vec2 cell = vec2(along / 2.1, (y - 3.7) / 3.0), id = floor(cell), f = fract(cell);
      float pane = step(0.24, f.x) * step(f.x, 0.76) * step(0.22, f.y) * step(f.y, 0.78), bar = max(step(abs(f.x - 0.5), 0.025), step(abs(f.y - 0.5), 0.02));
      float h = hash(id + vLook.xy * 173.0), lit = step(0.6, h) * step(cell.x, floor(wide / 2.1));
      vec3 lamp = h > 0.93 ? vec3(0.4, 0.62, 0.95) : h > 0.74 ? vec3(1.0, 0.66, 0.3) : vec3(0.95, 0.5, 0.24);
      if (h > 0.93) lamp *= 0.75 + 0.25 * sin(uTime * 3.0 + h * 400.0) * sin(uTime * 7.1);              // somebody is watching something
      c = mix(c, mix(vec3(0.025, 0.03, 0.06), lamp * (0.95 + 0.6 * f.y), lit), pane * (1.0 - bar));
      c += wall * 0.35 * step(f.y, 0.2) * step(0.16, f.y) * step(0.18, f.x) * step(f.x, 0.82);
    }
  }
  gl_FragColor = vec4(fog(c, vAt), 1.0);
}`;

const GROUND_VERTEX = /* glsl */`varying vec3 vAt; void main() { vec4 at = modelMatrix * vec4(position, 1.0); vAt = at.xyz; gl_Position = projectionMatrix * viewMatrix * at; }`;
const GROUND_FRAGMENT = /* glsl */`
varying vec3 vAt; uniform float uWay, uTime;
${FOG}
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float x = vAt.x - ${MID.toFixed(1)}, z = ${HERE.toFixed(1)} + uWay - vAt.z, side = abs(x);
  float walk = step(${KERB.toFixed(1)}, side);
  float grain = noise(vec2(x, z) * 9.0), wet = smoothstep(0.35, 0.75, noise(vec2(x * 0.5, z * 0.16) + 7.0));
  vec3 c = mix(vec3(0.030, 0.030, 0.045), vec3(0.075, 0.066, 0.085), walk) * (0.75 + 0.5 * grain);
  c *= 1.0 - 0.3 * walk * (step(fract(z / 1.5), 0.03) + step(fract(side / 1.5), 0.03));
  c = mix(c, vec3(0.16, 0.14, 0.15), step(abs(side - ${KERB.toFixed(1)}), 0.13));
  float dash = step(fract(z / 6.0), 0.45) * step(abs(side - 4.6), 0.08);
  c = mix(c, vec3(0.42, 0.40, 0.36), dash * (0.6 + 0.4 * grain));
  // lamps: a pool of light under each, and its long reflection in the wet street
  float d = (fract(z / 18.0 + 0.5) - 0.5) * 18.0, pool = exp(-(d * d) / 22.0 - pow(side - 7.2, 2.0) / 9.0);
  c += vec3(1.0, 0.52, 0.2) * pool * (0.26 + 0.42 * wet) * (0.7 + 0.6 * grain);
  c += vec3(1.0, 0.55, 0.22) * exp(-d * d * 1.6) * exp(-pow(side - 5.6, 2.0) / 7.0) * wet * 0.95 * (0.5 + noise(vec2(x * 1.3, z * 14.0)));
  // shop windows on the pavement
  c += vec3(1.0, 0.6, 0.3) * walk * exp(-(${FRONT.toFixed(1)} - side) * 0.5) * 0.4 * step(0.3, hash(vec2(floor(z / 13.0), sign(x))));
  gl_FragColor = vec4(fog(c, vAt), 1.0);
}`;

const GLASS_FRAGMENT = /* glsl */`
varying vec2 vUv; uniform vec2 uSize; uniform float uTime, uWay, uBack;
${FOG}
float drops(vec2 p, float n) {
  vec2 cell = floor(p), f = fract(p) - 0.5; float h = hash(cell + n), k = hash(cell * 1.7 + n + 4.0);
  vec2 at = (vec2(h, k) - 0.5) * 0.6; float r = 0.07 + 0.16 * hash(cell + n + 9.0);
  return smoothstep(r, r * 0.35, length((f - at) * vec2(1.0, 0.8))) * step(0.5, h);
}
void main() {
  vec2 p = vUv * uSize; p.x *= uBack;
  float still = drops(p * 11.0, 1.0) * 0.32 + drops(p * 23.0, 5.0) * 0.2, run = 0.0;
  for (int i = 0; i < 2; i++) {                                                     // drops that the wind pushes along the glass, each with its trail
    float n = float(i), lane = p.y * (9.0 + n * 5.0) + sin(p.x * 2.3 + n) * 0.5 - p.x * 0.9, id = floor(lane), f = fract(lane) - 0.5;
    float speed = 0.35 + 0.7 * hash(vec2(id, n)), s = p.x * 0.55 - uTime * speed * 0.55 + hash(vec2(id, n + 3.0)) * 9.0, u = fract(-s);
    float head = smoothstep(0.022, 0.012, length(vec2((u - 0.016) * 1.8, f / (9.0 + n * 5.0)))), thin = 0.17 * (1.0 - u / 0.5);
    run += (0.9 * head + 0.3 * step(0.016, u) * smoothstep(thin, thin * 0.3, abs(f)) * smoothstep(0.5, 0.0, u)) * step(0.35, hash(vec2(id, floor(-s) + n)));
  }
  float a = clamp(still + run, 0.0, 1.0);
  gl_FragColor = vec4(mix(vec3(0.34, 0.36, 0.5), vec3(1.0, 0.72, 0.45), hash(floor(p * 5.0)) * 0.6) * (0.35 + a), a * 0.4);
}`;
const PLANE_VERTEX = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const RAIN_VERTEX = /* glsl */`
attribute vec4 seed; uniform float uTime, uWay; varying float vA;
void main() {
  float side = seed.x < 0.5 ? -1.0 : 1.0, x = ${MID.toFixed(1)} + side * (3.0 + fract(seed.x * 2.0) * 9.0);
  float y = ${(ROAD).toFixed(1)} + mod(seed.y * 9.0 - uTime * (9.0 + seed.w * 3.0), 9.0), z = ${HERE.toFixed(1)} - 20.0 + mod(seed.z * 40.0 + uWay, 40.0);
  vec3 p = vec3(x, y, z) + vec3(position.x * 0.012, position.y * 0.55, position.y * 0.42);
  vA = 0.5 + 0.5 * seed.w; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

/** Several boxes as one shape: [w, h, d, x, y, z, colour]. */
function boxes(THREE, list) {
  const position = [], normal = [], color = [], c = new THREE.Color();
  for (const [w, h, d, x, y, z, hex] of list) {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed().translate(x, y, z);
    position.push(...g.attributes.position.array); normal.push(...g.attributes.normal.array);
    c.set(hex);
    for (let i = 0; i < g.attributes.position.count; i++) color.push(c.r, c.g, c.b);
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return out;
}

export function nightBus(s) {
  const { app, THREE } = s, { engine } = app, { kit } = app.props, { uTime, uFogColor, uFogDensity } = engine.uniforms, uWay = { value: 0 }, m = new THREE.Matrix4(), tint = new THREE.Color();
  const air = { uTime, uFogColor, uFogDensity, uWay }, city = s.add(new THREE.Group()), rows = [];
  city.name = 'worlds-stage-city';

  /**
   * Things that stand along the road, one per `every` metres on each side. place(n, side, i) is called when number n comes into use as copy i.
   * The row itself moves less than one step; then all copies take the next number, which nobody can see.
   */
  function row({ every, back, ahead }, meshes, place, pace = 1) {
    const group = new THREE.Group(), each = back + ahead + 1;
    for (const mesh of meshes) { mesh.frustumCulled = false; group.add(mesh); }
    city.add(group);
    rows.push({ group, every, pace, first: null, fill(base) { for (let k = 0; k < each; k++) for (const side of [0, 1]) place(base + k - back, side, k * 2 + side, -(k - back) * every); for (const mesh of meshes) if (mesh.isInstancedMesh) { mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; } } });
    return each * 2;
  }
  const many = (g, material, how) => new THREE.InstancedMesh(g, material, (how.back + how.ahead + 1) * 2);

  // ── the street ──────────────────────────────────────────────────────────
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(FRONT * 2 + 30, 340).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ vertexShader: GROUND_VERTEX, fragmentShader: GROUND_FRAGMENT, uniforms: air }));
  ground.position.set(MID, ROAD, HERE - 60);
  city.add(ground);

  const block = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), count = (HOUSE.back + HOUSE.ahead + 1) * 2, looks = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  block.setAttribute('look', looks);
  const houses = many(block, new THREE.ShaderMaterial({ vertexShader: HOUSE_VERTEX, fragmentShader: HOUSE_FRAGMENT, uniforms: air }), HOUSE);
  const boards = SIGNS.map(([text, color]) => kit.sign(text, { color, size: 1, font: 'bungee', glow: 2.8 })), signs = Array.from({ length: count }, () => { const o = new THREE.Mesh(boards[0].geometry, boards[0].material); o.visible = false; return o; });
  row(HOUSE, [houses, ...signs], (n, side, i, z) => {
    const a = side ? 1 : -1, alley = dice(n, side, 1) < 0.16, high = 8 + dice(n, side, 2) * 17, wide = HOUSE.every - (dice(n, side, 3) < 0.3 ? 1.6 : 0.02);
    houses.setMatrixAt(i, m.makeScale(10, alley ? 2.2 : high, wide).setPosition(MID + a * (FRONT + 5 + (alley ? 3 : dice(n, side, 4) * 0.8)), ROAD, z));
    looks.setXYZW(i, dice(n, side, 5), dice(n, side, 6), alley ? 0 : dice(n, side, 7), dice(n, side, 8));
    looks.needsUpdate = true;
    const sign = signs[i], which = Math.floor(dice(n, side, 9) * SIGNS.length);
    sign.visible = !alley && dice(n, side, 7) > 0.38 && dice(n, side, 10) > 0.3;
    if (!sign.visible) return;
    sign.geometry = boards[which].geometry; sign.material = boards[which].material;
    sign.position.set(MID + a * (FRONT - 0.12), ROAD + 3.25, z); sign.rotation.y = -a * Math.PI / 2; sign.scale.setScalar(1.05);
  });

  const post = many(boxes(THREE, [[0.12, 5.4, 0.12, 0, 2.7, 0, '#23252f'], [1.5, 0.08, 0.08, -0.7, 5.4, 0, '#23252f'], [0.3, 0.5, 0.3, 0, 0.25, 0, '#1b1c25'], [0.5, 0.14, 0.3, -1.4, 5.38, 0, '#1b1c25']]), engine.material({ vertexColors: true, rough: 0.5 }), LAMP);
  const heads = many(new THREE.BoxGeometry(0.42, 0.07, 0.24).translate(-1.4, 5.28, 0), engine.material({ color: '#ffb35c', glow: '#ff9d42', glowPower: 8 }), LAMP);
  row(LAMP, [post, heads], (n, side, i, z) => { m.makeRotationY(side ? 0 : Math.PI).setPosition(MID + (side ? 1 : -1) * (KERB + 0.7), ROAD, z); post.setMatrixAt(i, m); heads.setMatrixAt(i, m); });

  const crown = new THREE.IcosahedronGeometry(1, 1);
  const leaves = many(crown, engine.material({ color: '#33452f', rough: 0.95, flatShading: true }), TREE), trunks = many(new THREE.CylinderGeometry(0.09, 0.14, 2.6, 6).translate(0, 1.3, 0), engine.material({ color: '#3a2c28', rough: 0.9 }), TREE);
  row(TREE, [leaves, trunks], (n, side, i, z) => {
    const there = dice(n, side, 30) < 0.6 ? 1 : 0.0001, x = MID + (side ? 1 : -1) * (KERB + 1.4), k = (1 + dice(n, side, 31) * 0.5) * there;
    leaves.setMatrixAt(i, m.makeScale(k, k * 1.15, k).setPosition(x, ROAD + 3.3, z + 9)); trunks.setMatrixAt(i, m.makeScale(there, there, there).setPosition(x, ROAD, z + 9));
  });

  // Cars are parked along both kerbs; on the far side of the middle line some come towards us.
  const body = [[1.7, 0.55, 4.1, 0, 0.62, 0, '#ffffff'], [1.5, 0.5, 2.1, 0, 1.12, 0.15, '#ffffff']], dark = [[1.52, 0.36, 1.9, 0, 1.13, 0.15, '#10131d'], [1.74, 0.5, 0.62, 0, 0.32, -1.25, '#0b0c12'], [1.74, 0.5, 0.62, 0, 0.32, 1.3, '#0b0c12'], [1.2, 0.03, 1.5, 0, 1.38, 0.15, '#2a2c38']];
  const glowing = front => boxes(THREE, [[0.3, 0.16, 0.05, -0.6, 0.68, front ? -2.06 : 2.06, front ? '#fff1cf' : '#ff3a2c'], [0.3, 0.16, 0.05, 0.6, 0.68, front ? -2.06 : 2.06, front ? '#fff1cf' : '#ff3a2c']]);
  const paint = () => engine.material({ vertexColors: true, rough: 0.25 }), shine = power => engine.material({ color: '#ffffff', vertexColors: true, glow: true, glowPower: power });
  const parked = many(boxes(THREE, body), paint(), CAR), glass = many(boxes(THREE, dark), paint(), CAR);
  row(CAR, [parked, glass], (n, side, i, z) => {
    const k = dice(n, side, 40) < 0.55 ? 1 : 0.0001;
    m.makeRotationY(side ? 0 : Math.PI).scale(tmp.set(k, k, k)).setPosition(MID + (side ? 1 : -1) * (KERB - 1.15), ROAD, z + dice(n, side, 41) * 3);
    parked.setMatrixAt(i, m); glass.setMatrixAt(i, m); parked.setColorAt(i, tint.set(PAINT[Math.floor(dice(n, side, 42) * PAINT.length)]));
  });
  const FAR = { every: 41, back: 2, ahead: 4 }, moving = many(boxes(THREE, body), paint(), FAR), panes = many(boxes(THREE, dark), paint(), FAR), front = many(glowing(true), shine(4), FAR), rear = many(glowing(false), shine(2.4), FAR);
  row(FAR, [moving, panes, front, rear], (n, side, i, z) => {
    const k = !side && dice(n, 5, 50) < 0.6 ? 1 : 0.0001;
    m.makeRotationY(Math.PI).scale(tmp.set(k, k, k)).setPosition(MID - 5.6 + 0.4, ROAD, z + dice(n, 5, 51) * 16);
    for (const o of [moving, panes, front, rear]) o.setMatrixAt(i, m);
    moving.setColorAt(i, tint.set(PAINT[Math.floor(dice(n, 5, 52) * PAINT.length)]));
  }, 1.9);

  // ── rain and glass ──────────────────────────────────────────────────────
  const streak = new THREE.InstancedBufferGeometry(), seeds = new Float32Array(420 * 4);
  streak.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  for (let i = 0; i < seeds.length; i++) seeds[i] = dice(i, 77);
  streak.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
  streak.instanceCount = 420;
  const rain = s.add(new THREE.Mesh(streak, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: air, vertexShader: RAIN_VERTEX, fragmentShader: 'varying float vA; void main() { gl_FragColor = vec4(0.62, 0.66, 0.85, 0.2 * vA); }' })));
  rain.frustumCulled = false;
  const long = BUS.z1 - BUS.z0, wide = BUS.x1 - BUS.x0;
  for (const [w, x, z, yaw, back] of [[long, BUS.x0 - 0.14, HERE, -Math.PI / 2, 1], [long, BUS.x1 + 0.14, HERE, Math.PI / 2, -1], [wide, MID, BUS.z0 - 0.14, Math.PI, 1]]) {
    const pane = s.add(new THREE.Mesh(new THREE.PlaneGeometry(w, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: PLANE_VERTEX, fragmentShader: GLASS_FRAGMENT, uniforms: { ...air, uSize: { value: new THREE.Vector2(w, 1) }, uBack: { value: back } } })));
    pane.position.set(x, BUS.y + 1.5, z); pane.rotation.y = yaw;
  }

  // ── inside ──────────────────────────────────────────────────────────────
  const inside = [], chrome = '#c9ccd6', rubber = '#15151d', cream = '#e6dcc4';
  for (const x of [BUS.x0 + 0.03, BUS.x1 - 0.03]) {
    inside.push([0.07, 0.09, long, x, BUS.y + 1, HERE, rubber], [0.07, 0.09, long, x, BUS.y + 2, HERE, rubber], [0.09, 0.05, long, x, BUS.y + 0.9, HERE, chrome]);
    for (let z = BUS.z0; z <= BUS.z1; z += 3) inside.push([0.09, 1, 0.16, x, BUS.y + 1.5, z, cream], [0.1, 1, 0.03, x, BUS.y + 1.5, z - 0.095, rubber], [0.1, 1, 0.03, x, BUS.y + 1.5, z + 0.095, rubber]);
  }
  for (const y of [1, 2]) inside.push([wide, 0.09, 0.07, MID, BUS.y + y, BUS.z0 + 0.03, rubber]);
  inside.push([0.09, 1, 0.08, MID, BUS.y + 1.5, BUS.z0 + 0.03, rubber]);
  for (const x of [MID - RAIL.x, MID + RAIL.x]) {
    inside.push([0.045, 0.045, long - 2.6, x, BUS.y + RAIL.y, HERE, chrome]);
    for (let z = BUS.z0 + 4.4; z < BUS.z1 - 1; z += 4.65) inside.push([0.045, 3, 0.045, x, BUS.y + 1.5, z + 0.6, chrome]);
  }
  // the driver's place. Somebody has left a jacket over nothing in particular; the wheel turns all the same
  inside.push([wide, 0.8, 0.5, MID, BUS.y + 0.4, BUS.z0 + 0.3, '#2a1f33'], [wide, 0.06, 0.6, MID, BUS.y + 0.82, BUS.z0 + 0.34, '#3a2c46'], [0.05, 1.5, 1.5, MID - 0.62, BUS.y + 0.75, BUS.z0 + 1.7, '#5e2230'], [1.9, 1.5, 0.05, MID - 1.55, BUS.y + 0.75, BUS.z0 + 2.5, '#5e2230'], [0.6, 0.14, 0.55, MID - 1.5, BUS.y + 0.5, BUS.z0 + 1.55, '#2f7a78'], [0.6, 0.75, 0.12, MID - 1.5, BUS.y + 0.9, BUS.z0 + 1.85, '#2f7a78'], [0.2, 0.5, 0.2, MID - 1.5, BUS.y + 0.25, BUS.z0 + 1.55, rubber]);
  const fittings = s.add(new THREE.Mesh(boxes(THREE, inside).translate(-MID, -BUS.y - 1, -HERE), engine.material({ vertexColors: true, rough: 0.4 })));
  fittings.position.set(MID, BUS.y + 1, HERE);                     // its light is measured where it stands
  engine.lit(fittings);
  fittings.castShadow = false;
  const wheel = s.add(new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.025, 8, 28), engine.material({ color: rubber, rough: 0.4 }))), spoke = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.04, 0.02), wheel.material);
  wheel.add(spoke);
  wheel.position.set(MID - 1.5, BUS.y + 1.05, BUS.z0 + 0.82);
  const dials = s.add(new THREE.Mesh(boxes(THREE, [-1.9, -1.6, -1.3, -1.05].map((x, i) => [i < 2 ? 0.2 : 0.07, i < 2 ? 0.12 : 0.05, 0.02, MID + x + 0.05, BUS.y + 0.93, BUS.z0 + 0.45, ['#7dffd6', '#ffd27a', '#ff4f4f', '#7dffd6'][i]])), shine(1.3)));
  dials.name = 'dials';

  const strap = boxes(THREE, [[0.025, 0.26, 0.05, 0, -0.13, 0, '#7a4a2f'], [0.02, 0.12, 0.02, -0.05, -0.32, 0, cream], [0.02, 0.12, 0.02, 0.05, -0.32, 0, cream], [0.12, 0.02, 0.02, 0, -0.38, 0, cream], [0.12, 0.02, 0.02, 0, -0.26, 0, cream]]), straps = s.add(new THREE.InstancedMesh(strap, engine.material({ vertexColors: true, rough: 0.6 }), 22));
  straps.frustumCulled = false;
  engine.lit(straps, { every: 4000 });
  straps.castShadow = false;

  // light that the lamps outside throw through the windows: warm patches that wander from the front to the back
  const patch = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: {}, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vUv; void main() { vec2 e = smoothstep(0.0, 0.5, vUv) * smoothstep(1.0, 0.5, vUv); gl_FragColor = vec4(vec3(1.0, 0.5, 0.17) * e.x * e.y * 0.34, 1.0); }' }), 4);
  patch.frustumCulled = false;
  s.add(patch);

  // the board over the windscreen
  const holder = s.add(new THREE.Group());
  holder.position.set(MID, BUS.y + 2.5, BUS.z0 + 0.16);
  const case_ = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.42, 0.14), engine.material({ color: '#101018', rough: 0.4 }));
  case_.position.z = -0.08;
  holder.add(case_);
  let stop = null, board = null;
  function announce(n) {
    stop = n;
    board?.removeFromParent();
    board = kit.sign(`NEXT  ${STOPS[Math.floor(dice(n, 3) * STOPS.length)]}`, { color: '#ffb347', size: 0.36, font: 'vt323', glow: 1.4 });
    const room = 3.5 / board.userData.size[0];
    if (room < 1) board.scale.setScalar(room);
    holder.add(board);
  }
  s.end(() => board?.removeFromParent());                          // the letters belong to the kit

  s.end(() => { for (const b of signs) b.removeFromParent(); });
  // Whoever sits down looks out: through their own eyes, turned towards the window beside them. Getting up gives the old view back.
  let sat = false, was = null;
  const upAgain = () => { if (was && app.camera.mode === 'first') app.camera.set(was); was = null; };
  s.end(upAgain);
  function sitting() {
    const now = app.player.mode === 'seat';
    if (now === sat) return;
    sat = now;
    if (!now) { upAgain(); return; }
    if (app.camera.mode !== 'first') { was = app.camera.mode; app.camera.set('first'); }
    app.player.yaw = (app.player.x < MID ? 1 : -1) * 1.12;                          // a little ahead of straight out, the way the bus goes
    app.player.pitch = -0.06;
  }
  const motor = s.loop('engine:loop', { at: [MID, BUS.y - 0.5, BUS.z1], volume: 0.3, rate: 0.62 });
  let way = null;
  s.update((dt, t) => {
    sitting();
    const clock = app.net.now(), goal = busWay(clock), speed = busSpeed(clock), calm = s.calm();
    way = way === null || Math.abs(goal - way) > 4 ? goal : way + speed * dt;
    way += (goal - way) * Math.min(1, dt * 1.5);
    uWay.value = ((way % WRAP) + WRAP) % WRAP;
    for (const r of rows) {
      const w = way * r.pace, base = Math.floor(w / r.every);
      if (base !== r.first) { r.first = base; r.fill(base); }
      r.group.position.z = HERE + (w - base * r.every);
    }
    // the street moves a little under us instead of us above it: one feels the road and nobody gets sick
    const rough = calm ? 0 : 1;
    city.position.y = (Math.sin(way * 0.9) * 0.012 + Math.sin(way * 0.23) * 0.02) * rough;
    city.rotation.z = Math.sin(way * 0.11) * 0.0014 * rough;
    wheel.rotation.set(-0.5, 0, Math.sin(way * 0.021) * 0.5 + Math.sin(way * 0.13) * 0.06);

    const lens = engine.camera.position, behind = app.camera.mode !== 'first';
    for (let i = 0; i < 22; i++) {
      const swing = (Math.sin(t * 2.1 + i * 0.37) * 0.07 + Math.sin(way * 0.23 + i * 0.2) * 0.09) * rough;
      const x = MID + (i % 2 ? RAIL.x : -RAIL.x), y = BUS.y + RAIL.y - 0.02, z = BUS.z0 + 4 + Math.floor(i / 2) * 1.2;
      // one that hangs right before the lens draws itself up to the rail, or it would cover whoever stands there
      const k = behind ? Math.min(1, Math.max(0.001, (Math.hypot(x - lens.x, y - 0.2 - lens.y, z - lens.z) - STRAP.gone) / (STRAP.whole - STRAP.gone))) : 1;
      m.makeRotationZ(swing).scale(tmp.set(k, k, k)).setPosition(x, y, z);
      straps.setMatrixAt(i, m);
    }
    straps.instanceMatrix.needsUpdate = true;

    const over = way - Math.floor(way / LAMP.every) * LAMP.every;
    for (let i = 0; i < 4; i++) {
      const z = HERE + over - (Math.floor(i / 2)) * LAMP.every, on = z > BUS.z0 + 0.9 && z < BUS.z1 - 0.9 ? 1 : 0;
      m.makeScale(1.9 * on + 0.0001, 1, 1.8).setPosition(MID + (i % 2 ? 0.75 : -0.75), BUS.y + 0.02, z);
      patch.setMatrixAt(i, m);
    }
    patch.instanceMatrix.needsUpdate = true;
    const n = Math.floor(clock / 1000 / STOP_S);
    if (n !== stop) announce(n);
    motor?.set?.({ rate: 0.5 + speed * 0.011 });
  }, ORDER.CAMERA - 10);
}
const tmp = { x: 1, y: 1, z: 1, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };
