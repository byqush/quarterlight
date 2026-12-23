// Slack cables and the corners around machines. All cables are one instanced shape, all corners another: the graphics chip bends them,
// so a frame costs the same few numbers with three wires and with three hundred.
import { slack } from './words.js';

const STRIDE = 16;                       // floats per instance: four vec4
const BENDS = 26;                        // pieces of a cable
const REST = -1000;                      // a light that is not running
const PICK_BENDS = 12;

const CABLE_VERT = /* glsl */`
attribute vec4 iA, iB, iC, iD;           // a + slack, b + when its light started, tint + state, length + seed + shown
uniform float uNow, uPixel, uSway;
varying vec4 vWay;                       // side -1..1, metres from the start, metres to the end, distance to the eye
varying vec4 vTint;
varying vec2 vRun;
vec3 at(float t) {
  float hang = 4.0 * t * (1.0 - t);
  return mix(iA.xyz, iB.xyz, t) + vec3(sin(uNow * 0.9 + iD.y) * uSway * hang * iA.w * 0.06, -iA.w * hang, cos(uNow * 0.7 + iD.y) * uSway * hang * iA.w * 0.06);
}
void main() {
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  if (iD.z < 0.5) return;
  float t = clamp(position.x + position.z / max(iD.x, 0.3), 0.0, 1.0);
  vec3 p = at(t), along = at(min(t + 0.01, 1.0)) - at(max(t - 0.01, 0.0)), eye = cameraPosition - p;
  float dist = length(eye), a = t * iD.x, b = (1.0 - t) * iD.x;
  float plug = smoothstep(0.17, 0.13, min(a, b));
  float r = mix(0.019, 0.048, plug) * (iC.w > 0.5 ? 1.7 : 1.0);
  r = max(r, dist * uPixel * (iC.w > 0.5 ? 2.6 : 1.5));
  p += normalize(cross(along, eye) + vec3(1e-5, 0.0, 0.0)) * position.y * r;
  p += eye / max(dist, 0.01) * 0.02;                                  // a plug lies on its machine, not in it
  vWay = vec4(position.y, a, b, dist);
  vTint = iC;
  vRun = vec2(iB.w, iD.x);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const CABLE_FRAG = /* glsl */`
uniform float uNow, uFogDensity, uHidden, uSway;
uniform vec3 uFogColor;
varying vec4 vWay;
varying vec4 vTint;
varying vec2 vRun;
void main() {
  float x = abs(vWay.x), soft = fwidth(vWay.x) + 1e-4, a = 1.0 - smoothstep(1.0 - soft * 1.2, 1.0, x);
  float state = vTint.w, dim = state < -0.5 ? 0.28 : 1.0;
  vec3 tint = vTint.rgb;
  float k = (uNow - vRun.x) / 0.55, head = k * vRun.y, behind = head - vWay.y;       // the light needs the same time for every wire
  float light = k < 0.0 || k > 2.2 ? 0.0 : (behind > 0.0 ? exp(-behind * 1.5) : exp(behind * 9.0)) * (1.0 - smoothstep(1.0, 2.2, k));
  if (uHidden > 0.5) {                                                // behind a wall: short dashes
    if (fract(vWay.y / 0.36) > 0.45) discard;
    float s = (0.3 + light) * dim * a;
    gl_FragColor = vec4(tint * s, s * 0.6);
    return;
  }
  float round = sqrt(max(0.0, 1.0 - x * x));
  vec3 c = tint * (0.24 + 0.72 * round) + vec3(0.16) * smoothstep(0.82, 1.0, round);
  float notch = fract((vWay.y - uNow * 0.55 * uSway) / 0.7);          // small beads wander towards the machine that listens
  c += tint * smoothstep(0.86, 0.9, notch) * smoothstep(1.0, 0.96, notch) * 1.5 * smoothstep(34.0, 14.0, vWay.w);
  c *= 1.0 - 0.8 * smoothstep(0.66, 0.9, x) * smoothstep(40.0, 12.0, vWay.w);         // a dark edge, readable on a bright wall
  vec3 metal = vec3(0.85, 0.72, 0.46) * (0.2 + 0.8 * round);
  if (vWay.y < 0.15) c = vWay.y > 0.115 ? tint * 1.6 : metal * 0.8;                   // a brass sleeve where it leaves
  if (vWay.z < 0.15) c = vWay.z > 0.105 ? metal : tint * (0.7 + 1.1 * round);         // a lit plug where it arrives
  c *= dim;
  if (state > 0.5) c = c * 1.25 + tint * 0.5 + 0.12;
  c += mix(tint, vec3(1.0), 0.45) * light * 5.0;
  float clear = max(0.4, exp(-pow(vWay.w * uFogDensity, 1.35)));
  c = mix(uFogColor, c, clear);
  gl_FragColor = vec4(c * a, a);
}`;

const CORNER_VERT = /* glsl */`
attribute vec3 aArm;                     // which axis the arm follows, its far end, side of the ribbon
attribute vec4 iA, iB, iC, iD;           // middle + yaw, size + 0, tint + strength, unused + shown
uniform float uPixel;
varying vec4 vTint;
varying float vSide;
void main() {
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  if (iD.z < 0.5) return;
  vec3 half3 = iB.xyz * 0.5, axis = vec3(aArm.x < 0.5, aArm.x > 0.5 && aArm.x < 1.5, aArm.x > 1.5);
  float arm = min(dot(iB.xyz, axis) * 0.3, 0.5), c = cos(iA.w), s = sin(iA.w);
  vec3 p = position * half3 - axis * position * arm * aArm.y, d = axis;
  p = vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s) + iA.xyz;
  d = vec3(d.x * c + d.z * s, d.y, d.z * c - d.x * s);
  vec3 eye = cameraPosition - p;
  p += normalize(cross(d, eye) + vec3(1e-5, 0.0, 0.0)) * aArm.z * max(0.012, length(eye) * uPixel * 1.1);
  vTint = iC;
  vSide = aArm.z;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const CORNER_FRAG = /* glsl */`
uniform float uHidden;
varying vec4 vTint;
varying float vSide;
void main() {
  float s = vTint.w * (uHidden > 0.5 ? 0.22 : 1.0);
  gl_FragColor = vec4(vTint.rgb * s, min(1.0, s) * 0.85);
}`;

/** One shape drawn many times. room for more is made when it is needed, never while a frame is drawn. */
function pool(app, name, shape, shaders, { hidden = true, order = 6 } = {}) {
  const { THREE, scene, uniforms } = app.engine;
  const own = { uNow: { value: 0 }, uPixel: { value: 0.001 }, uSway: { value: 1 }, uFogColor: uniforms.uFogColor, uFogDensity: uniforms.uFogDensity };
  const material = behind => new THREE.ShaderMaterial({
    name, ...shaders, uniforms: { ...own, uHidden: { value: behind ? 1 : 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, depthFunc: behind ? THREE.GreaterDepth : THREE.LessEqualDepth,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const mats = hidden ? [material(true), material(false)] : [material(false)];
  let geometry = null, buffer = null, meshes = [], data = new Float32Array(0);

  function grow(n) {
    let cap = Math.max(8, data.length / STRIDE);
    while (cap < n) cap *= 2;
    if (cap * STRIDE === data.length && geometry) return;
    free();
    data = new Float32Array(cap * STRIDE);
    buffer = new THREE.InstancedInterleavedBuffer(data, STRIDE);
    buffer.setUsage(THREE.DynamicDrawUsage);
    geometry = new THREE.InstancedBufferGeometry();
    for (const [key, { size, array }] of Object.entries(shape.attributes)) geometry.setAttribute(key, new THREE.BufferAttribute(array, size));
    geometry.setIndex(shape.index);
    ['iA', 'iB', 'iC', 'iD'].forEach((key, i) => geometry.setAttribute(key, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4)));
    meshes = mats.map((m, i) => {
      const mesh = new THREE.Mesh(geometry, m);
      mesh.name = name;
      mesh.frustumCulled = false;
      mesh.renderOrder = order + i;
      scene.add(mesh);
      return mesh;
    });
  }
  function free() {
    for (const m of meshes) scene.remove(m);
    geometry?.dispose();
    geometry = null;
    meshes = [];
  }
  return {
    uniforms: own, grow, free,
    get data() { return data; },
    count(n) { if (geometry) geometry.instanceCount = n; for (const m of meshes) m.visible = n > 0; },
    send() { if (buffer) buffer.needsUpdate = true; },
    /** The programs stay between two visits; this lets go of them for good. */
    dispose() { free(); data = new Float32Array(0); for (const m of mats) m.dispose(); },
  };
}

function ribbon() {
  const stops = [[0, 0], [0, 0.11], [0, 0.17]];
  for (let i = 1; i < BENDS; i++) stops.push([i / BENDS, 0]);
  stops.push([1, -0.17], [1, -0.11], [1, 0]);
  const at = [], index = [];
  stops.forEach(([t, m], i) => {
    at.push(t, -1, m, t, 1, m);
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2);
  });
  return { attributes: { position: { size: 3, array: new Float32Array(at) } }, index };
}

function corners() {
  const at = [], arm = [], index = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) for (let axis = 0; axis < 3; axis++) {
    const n = at.length / 3;
    for (const end of [0, 1]) for (const side of [-1, 1]) { at.push(x, y, z); arm.push(axis, end, side); }
    index.push(n, n + 1, n + 3, n, n + 3, n + 2);
  }
  return { attributes: { position: { size: 3, array: new Float32Array(at) }, aArm: { size: 3, array: new Float32Array(arm) } }, index };
}

export function createCables(app) {
  const { engine } = app, { THREE } = engine, colors = new Map();
  const cableShaders = { vertexShader: CABLE_VERT, fragmentShader: CABLE_FRAG }, shape = ribbon();
  const wires = pool(app, 'logic.wires', shape, cableShaders), loose = pool(app, 'logic.loose', shape, cableShaders, { hidden: false, order: 9 });
  const frames = pool(app, 'logic.frames', corners(), { vertexShader: CORNER_VERT, fragmentShader: CORNER_FRAG }, { order: 4 });
  const pools = [wires, loose, frames], slots = new Map();      // wire key -> its place
  let list = [], base = 0, hot = null, dimmed = false;

  /** Colours are read from their names once, not in every frame. */
  const colorOf = name => { let c = colors.get(name); if (!c) colors.set(name, c = new THREE.Color(name)); return c; };

  function put(data, i, a, b, floor, color, state, started, seed) {
    const o = i * STRIDE, tint = colorOf(color), length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    data[o] = a[0]; data[o + 1] = a[1]; data[o + 2] = a[2]; data[o + 3] = slack(length, a[1], b[1], floor);
    data[o + 4] = b[0]; data[o + 5] = b[1]; data[o + 6] = b[2]; data[o + 7] = started;
    data[o + 8] = tint.r; data[o + 9] = tint.g; data[o + 10] = tint.b; data[o + 11] = state;
    data[o + 12] = Math.max(0.01, length); data[o + 13] = seed; data[o + 14] = 1; data[o + 15] = 0;
  }
  const stateOf = key => (key === hot ? 1 : dimmed ? -1 : 0);
  function restate() {
    const { data } = wires;
    for (let i = 0; i < list.length; i++) data[i * STRIDE + 11] = stateOf(list[i].key);
    wires.send();
  }

  return {
    open() { base = engine.time; const calm = document.querySelector('.calm') !== null; for (const p of pools) p.uniforms.uSway.value = calm ? 0 : 1; },
    close() { for (const p of pools) p.free(); slots.clear(); list = []; hot = null; dimmed = false; },
    dispose() { for (const p of pools) p.dispose(); },

    /** next: [{ key, a, b, floor, color }]. A light that is under way keeps running. */
    set(next) {
      const running = new Map();
      for (const w of list) { const t = wires.data[slots.get(w.key) * STRIDE + 7]; if (t > REST) running.set(w.key, t); }
      wires.grow(next.length);
      slots.clear();
      list = next;
      next.forEach((w, i) => { slots.set(w.key, i); put(wires.data, i, w.a, w.b, w.floor, w.color, stateOf(w.key), running.get(w.key) ?? REST, (i * 2.4) % 6.28); });
      wires.count(next.length);
      wires.send();
    },
    /** next: [{ at, yaw, size, color, power }], at: the middle of the box. */
    frames(next) {
      frames.grow(next.length);
      const { data } = frames;
      next.forEach((m, i) => {
        const o = i * STRIDE, tint = colorOf(m.color);
        data.set([m.at[0], m.at[1], m.at[2], m.yaw, m.size[0], m.size[1], m.size[2], 0, tint.r, tint.g, tint.b, m.power, 0, 0, 1, 0], o);
      });
      frames.count(next.length);
      frames.send();
    },
    /** Lets light run along a wire. */
    flash(key) { const i = slots.get(key); if (i !== undefined) { wires.data[i * STRIDE + 7] = engine.time - base; wires.send(); } },
    hot(key) { if (key !== hot) { hot = key; restate(); } },
    dim(on) { if (on !== dimmed) { dimmed = on; restate(); } },
    has: key => slots.has(key),
    get count() { return list.length; },

    /** The cable in the hand. Called every frame: only numbers move. */
    hold(a, b, floor, color) { loose.grow(1); put(loose.data, 0, a, b, floor, color, 0, REST, 0); loose.count(1); loose.send(); },
    drop() { loose.count(0); },

    frame() {
      const cam = engine.camera, pixel = 2 * Math.tan(cam.fov * Math.PI / 360) / Math.max(1, engine.canvas.clientHeight), now = engine.time - base;
      for (let i = 0; i < pools.length; i++) { pools[i].uniforms.uNow.value = now; pools[i].uniforms.uPixel.value = pixel; }
    },

    /** The wire a line of sight touches before `far`, or null. o, d: arrays of three, d of length one. Creates nothing. */
    pick(o, d, near, far) {
      const { data } = wires;
      let best = null, bestAt = far;
      for (let i = 0; i < list.length; i++) {
        const s = i * STRIDE, ax = data[s], ay = data[s + 1], az = data[s + 2], sag = data[s + 3], bx = data[s + 4], by = data[s + 5], bz = data[s + 6], length = data[s + 12];
        // far away from the line altogether?
        const mx = (ax + bx) / 2 - o[0], my = (ay + by) / 2 - sag / 2 - o[1], mz = (az + bz) / 2 - o[2], along = mx * d[0] + my * d[1] + mz * d[2], r = length / 2 + sag;
        if (along < -r || mx * mx + my * my + mz * mz - along * along > (r + 0.6) * (r + 0.6)) continue;
        let px = ax - o[0], py = ay - o[1], pz = az - o[2];
        for (let j = 1; j <= PICK_BENDS; j++) {
          const t = j / PICK_BENDS, qx = ax + (bx - ax) * t - o[0], qy = ay + (by - ay) * t - sag * 4 * t * (1 - t) - o[1], qz = az + (bz - az) * t - o[2];
          // nearest points of the line of sight and this piece
          const ux = qx - px, uy = qy - py, uz = qz - pz, uu = ux * ux + uy * uy + uz * uz, ud = ux * d[0] + uy * d[1] + uz * d[2], pu = px * ux + py * uy + pz * uz, pd = px * d[0] + py * d[1] + pz * d[2];
          const den = uu - ud * ud, v = den > 1e-6 ? Math.max(0, Math.min(1, (pd * ud - pu) / den)) : 0;
          const x = px + ux * v, y = py + uy * v, z = pz + uz * v, at = x * d[0] + y * d[1] + z * d[2], away = Math.sqrt(Math.max(0, x * x + y * y + z * z - at * at));
          if (at > near && at < bestAt && away < 0.05 + at * 0.013) { best = list[i]; bestAt = at; }
          px = qx; py = qy; pz = qz;
        }
      }
      return best;
    },
  };
}
