// What is in the air: rain, snow, sand and embers (one draw call), the splashes and rings of rain (one), banks of fog and dust (one). Owner: W02.2.
//
// Everything lives in boxes that travel with the eye while their content stays where it is in the world: whoever walks, walks through the rain.
// There are three boxes, small, middle and large, so the air is about equally full close by and further away. JavaScript moves three numbers
// per box and frame; where a drop is, whether a roof keeps it away and which lamp it catches is worked out on the graphics chip.
import { cellBoxes } from '../../../../shared/cells.js';
import { rng } from '../../../../shared/rng.js';
import { DRAW } from '../../shared/messages.js';

const AHEAD = 0.26;                       // the boxes lie further in front of the eye than behind it, in parts of their size
const LAMP_CELL = 2, LAMP_NX = 32, LAMP_NY = 16;       // the small copy of the lamp light around the eye: metres per texel, texels
const LAMPS_A_FRAME = 110, LAMP_SEND = 1100;           // texels that are looked up again per frame, and after how many the copy is sent

/**
 * per box: size in metres [wide, high] and half the width of a drop. fall and drift: metres per second downwards, and per m/s of wind.
 * shutter: seconds of its flight that a streak shows. share: how many of `count` are there in the calm version of the kind.
 */
export const AIR = {
  rain: { look: 0, count: 7200, boxes: [[9, 9], [20, 16], [40, 26]], size: [0.0036, 0.0062, 0.0115], fall: 9.5, drift: 2.1, shutter: 0.055, opacity: 0.72, sway: 0 },
  snow: { look: 1, count: 9000, boxes: [[9, 9], [20, 16], [40, 26]], size: [0.016, 0.032, 0.062], fall: 1.25, drift: 1.3, shutter: 0, opacity: 0.95, sway: 0.28 },
  sand: { look: 2, count: 9000, boxes: [[10, 6], [22, 10], [42, 15]], size: [0.0035, 0.0075, 0.015], fall: 0.35, drift: 4.6, shutter: 0.03, opacity: 0.6, sway: 0.16 },
  embers: { look: 3, count: 3600, boxes: [[10, 9], [22, 16], [42, 26]], size: [0.016, 0.03, 0.055], fall: -0.95, drift: 0.8, shutter: 0, opacity: 1, sway: 0.5 },
};
const STORM = { fall: 12.5, drift: 2.3, shutter: 0.055, share: 1, opacity: 0.62 }, SHOWER = 0.7;       // rain is this share of what falls in a storm

const LAMP_GLSL = /* glsl */`
uniform highp sampler3D uLamps;
uniform vec3 uLampsBox;
// lamp light at a point, as bright as on a wall there; a: how much open sky there is
vec4 lampAt(vec3 p) {
  vec3 off = abs(p - cameraPosition) / uLampsBox;
  float near = 1.0 - smoothstep(0.42, 0.49, max(off.x, max(off.y, off.z)));
  vec4 l = textureLod(uLamps, p / uLampsBox, 0.0);
  return vec4((l.rgb * l.rgb * 2.4 + l.rgb * 0.25) * near, l.a);
}`;

const FALL_VERT = /* glsl */`
attribute vec4 aSeed;                 // place in its box 0..1; w: number of the box plus a number of its own
uniform vec3 uShift[3], uBox[3], uFlight[3];
uniform vec3 uAhead, uSkyLight, uGroundLight, uFogColor, uFogSun, uSunDir, uSunColor;
uniform float uSize[3];
uniform float uShutter, uOpacity, uSway, uPixel, uClock, uFogDensity, uFloor;
varying vec2 vAt;
varying vec4 vTint;
varying float vMine;
${'__COLUMNS__'}
${LAMP_GLSL}
void main() {
  int box = int(aSeed.w);
  float mine = fract(aSeed.w);
  vec3 size = uBox[box], middle = cameraPosition + uAhead * size;
  vec3 off = fract(aSeed.xyz + uShift[box] - middle / size) - 0.5;
  vec3 p = middle + off * size;
  p += uSway * vec3(sin(uClock * (0.7 + mine) + mine * 80.0) + 0.4 * sin(uClock * 2.1 + mine * 190.0), 0.35 * sin(uClock * 1.3 + mine * 130.0), cos(uClock * (0.9 + 0.6 * mine) + mine * 60.0));
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  vAt = position.xy; vTint = vec4(0.0); vMine = mine;
  if (p.y < atmosColumn(p.xz).x + 0.02) return;                         // a roof, or the ground, is in the way
  vec3 eye = cameraPosition - p;
  float dist = length(eye);
  float seen = 1.0 - smoothstep(0.36, 0.5, max(abs(off.x), max(abs(off.y), abs(off.z))));
  float wide = uSize[box] * (0.75 + 0.5 * mine), least = dist * uPixel * 0.62;
  float thin = min(wide / least, 1.0);                                   // never thinner than a pixel: fainter instead
  wide = max(wide, least);
#if LOOK == 0 || LOOK == 2
  vec3 along = uFlight[box];
  float pace = length(along);
  along /= pace;
  vec3 side = cross(along, eye);
  side /= max(length(side), 1e-3);
  float len = pace * uShutter * (0.7 + 0.6 * mine);
  vec3 q = p + side * position.x * wide - along * (position.y * 0.5 + 0.5) * len;
  seen *= smoothstep(0.5, 2.4, dist);
#else
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 q = p + (right * position.x + up * position.y) * wide;
  seen *= smoothstep(LOOK == 3 ? 1.0 : 0.3, LOOK == 3 ? 3.0 : 1.1, dist);
#endif
  vec4 lamp = lampAt(p);
  vec3 ray = -eye / dist;
  float toSun = pow(max(dot(ray, uSunDir), 0.0), 3.5);
  vec3 haze = mix(uFogColor, uFogSun, toSun);
#if LOOK == 0
  vec3 c = uSkyLight * 0.75 + haze * 0.75 + lamp.rgb * 1.5 + uSunColor * toSun * 0.35;       // water shows the sky behind you and every lamp
#elif LOOK == 1
  vec3 c = (uSkyLight * 0.95 + uGroundLight * 0.4 + uSunColor * 0.25 + lamp.rgb) * 0.92;
#elif LOOK == 2
  vec3 c = haze * 0.35 + vec3(0.74, 0.42, 0.18) * (uSkyLight * 0.75 + uSunColor * 0.32 + lamp.rgb);
  seen *= 0.25 + 0.75 * exp(-max(p.y - uFloor, 0.0) * 0.22);                                 // it runs along the ground
#else
  float hot = step(mine, 0.8), beat = 0.55 + 0.45 * sin(uClock * (0.8 + 1.7 * fract(mine * 7.0)) + mine * 300.0);
  vec3 c = mix(vec3(0.35) * (uSkyLight + lamp.rgb) + haze * 0.2, mix(vec3(5.0, 0.85, 0.1), vec3(9.0, 3.2, 0.6), fract(mine * 13.0)) * beat, hot);
#endif
  float clear = exp(-pow(dist * uFogDensity, 1.35));
  vTint = vec4(c, uOpacity * seen * mix(thin, sqrt(thin), 0.5) * clear);
#if LOOK == 3
  vMine = hot;
#endif
  gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0);
}`;

const FALL_FRAG = /* glsl */`
varying vec2 vAt;
varying vec4 vTint;
varying float vMine;
void main() {
#if LOOK == 0 || LOOK == 2
  float a = (1.0 - vAt.x * vAt.x) * smoothstep(-1.0, -0.7, vAt.y) * (1.0 - smoothstep(-0.2, 1.0, vAt.y));
  float cover = 0.75;
#elif LOOK == 1
  float a = 1.0 - smoothstep(0.35, 1.0, length(vAt)), cover = 1.0;
#else
  float r = dot(vAt, vAt), a = vMine > 0.5 ? max(exp(-r * 5.0) - 0.0067, 0.0) : 1.0 - smoothstep(0.4, 0.9, r + 0.3 * vAt.x * vAt.y), cover = 1.0 - vMine;
#endif
  a *= vTint.a;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vTint.rgb * a, a * cover);
}`;

const blend = (THREE, more) => ({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, ...more,
});
/** The uniforms of the engine that a shader of ours reads, shared by reference. */
const pick = (from, ...names) => Object.fromEntries(names.map(n => [n, from[n]]));

function quads(THREE, corners = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], index = [0, 1, 2, 0, 2, 3]) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(corners), 3));
  g.setIndex(index);
  return g;
}
function meshOf(THREE, name, geometry, material) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `atmos-${name}`;
  mesh.frustumCulled = false;                                           // the shader decides where it is
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = DRAW.weather;
  return mesh;
}

/** The lamp light around the eye as a small texture that wraps around: a texel keeps its place in the world until it leaves the box on one side and enters it on the other. */
export function createLamps(app) {
  const { THREE } = app.engine, n = LAMP_NX * LAMP_NY * LAMP_NX, data = new Uint8Array(n * 4), light = [0, 0, 0, 1];
  const t = new THREE.Data3DTexture(data, LAMP_NX, LAMP_NY, LAMP_NX);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.needsUpdate = true;
  let cursor = 0, fresh = 0;
  const nearest = (texel, many, eye) => { const e = Math.floor(eye / LAMP_CELL) - many / 2; return e + ((texel - e) % many + many) % many; };

  return {
    uniforms: { uLamps: { value: t }, uLampsBox: { value: new THREE.Vector3(LAMP_NX, LAMP_NY, LAMP_NX).multiplyScalar(LAMP_CELL) } },
    /** Looks some texels up again. count: how many. */
    look(eye, count = LAMPS_A_FRAME) {
      const { voxels } = app;
      if (!voxels.world) return;
      for (let i = 0; i < count; i++) {
        cursor = (cursor + 1229) % n;                                    // a stride without common factor: every part of the box is reached soon
        const x = cursor % LAMP_NX, y = Math.floor(cursor / LAMP_NX) % LAMP_NY, z = Math.floor(cursor / (LAMP_NX * LAMP_NY)), o = cursor * 4;
        voxels.light((nearest(x, LAMP_NX, eye.x) + 0.5) * LAMP_CELL, (nearest(y, LAMP_NY, eye.y) + 0.5) * LAMP_CELL, (nearest(z, LAMP_NX, eye.z) + 0.5) * LAMP_CELL, light);
        data[o] = light[0] * 255; data[o + 1] = light[1] * 255; data[o + 2] = light[2] * 255; data[o + 3] = light[3] * 255;
      }
      fresh += count;
      if (fresh >= LAMP_SEND) { fresh = 0; t.needsUpdate = true; }
    },
    texels: n,
    dispose() { t.dispose(); },
  };
}

/** Rain, storm, snow, sand or embers. */
export function createFall(app, a, kind, lamps) {
  const { engine } = app, { THREE, uniforms, camera } = engine, air = AIR[kind], r = rng(`atmos ${kind}`);
  const geometry = quads(THREE), seeds = new Float32Array(air.count * 4);
  for (let i = 0; i < air.count; i++) { seeds[i * 4] = r(); seeds[i * 4 + 1] = r(); seeds[i * 4 + 2] = r(); seeds[i * 4 + 3] = i % 3 + r() * 0.999; }
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  geometry.instanceCount = 0;
  const three = make => [0, 1, 2].map(make), shift = three(() => new THREE.Vector3()), flight = three(() => new THREE.Vector3(0, -1, 0));
  const own = {
    uShift: { value: shift }, uFlight: { value: flight }, uBox: { value: air.boxes.map(([w, h]) => new THREE.Vector3(w, h, w)) }, uSize: { value: air.size },
    uAhead: { value: new THREE.Vector3() }, uShutter: { value: air.shutter }, uOpacity: { value: 0 }, uSway: { value: air.sway }, uPixel: { value: 0.001 }, uClock: { value: 0 }, uFloor: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    name: `atmos-${kind}`, defines: { LOOK: air.look }, vertexShader: FALL_VERT.replace('__COLUMNS__', () => a.columns.GLSL), fragmentShader: FALL_FRAG, ...blend(THREE),
    uniforms: { ...own, ...a.columns.uniforms, ...lamps.uniforms, ...pick(uniforms, 'uSkyLight', 'uGroundLight', 'uFogColor', 'uFogSun', 'uSunDir', 'uSunColor', 'uFogDensity') },
  });
  const mesh = meshOf(THREE, kind, geometry, material), wind = uniforms.uWind.value, forward = new THREE.Vector3(), was = new THREE.Vector3().copy(camera.position), pace = new THREE.Vector3();

  return {
    mesh,
    /** s: { amount 0..1, rough 0..1 (rain turning into a storm), pixel, floor }, see index.js. */
    frame(dt, t, s) {
      const mixed = (from, to) => (kind === 'rain' ? from + (to - from) * s.rough : from);
      const fall = mixed(air.fall, STORM.fall), gust = 1 + (kind === 'sand' ? 0.3 : 0.28 * s.rough) * Math.sin(t * 0.43) * Math.sin(t * 0.17 + 1);
      let x = wind.x * mixed(air.drift, STORM.drift) * gust, z = wind.y * mixed(air.drift, STORM.drift) * gust;
      if (kind === 'sand' && x * x + z * z < 9) { const len = Math.hypot(x, z); if (len < 0.1) { x = 3; z = 0; } else { x *= 3 / len; z *= 3 / len; } }     // sand that lies still is a floor
      const flat = Math.hypot(x, z), most = kind === 'sand' ? 16 : Math.abs(fall) * 0.7;
      if (flat > most) { x *= most / flat; z *= most / flat; }
      // Moving fast makes the rain come towards you. A jump of the camera is no movement.
      const hop = camera.position.distanceTo(was);
      pace.lerp(hop < 3 && dt > 0 ? forward.copy(camera.position).sub(was).divideScalar(dt) : forward.set(0, 0, 0), Math.min(1, dt * 5));
      was.copy(camera.position);
      for (let i = 0; i < 3; i++) {
        const quick = 0.88 + i * 0.12, [w, h] = air.boxes[i], p = shift[i];
        p.set((p.x + x * dt / w * quick) % 1, (p.y - fall * dt / h * quick) % 1, (p.z + z * dt / w * quick) % 1);
        flight[i].set(x * quick - pace.x * 0.5, -fall * quick - pace.y * 0.5, z * quick - pace.z * 0.5);
      }
      own.uAhead.value.setFromMatrixColumn(camera.matrixWorld, 2).multiplyScalar(-AHEAD);
      own.uShutter.value = mixed(air.shutter, STORM.shutter);
      own.uOpacity.value = mixed(air.opacity, STORM.opacity) * Math.min(1, s.amount * 1.6);
      own.uPixel.value = s.pixel; own.uClock.value = t % 3600; own.uFloor.value = s.floor;
      geometry.instanceCount = Math.round(air.count * mixed(kind === 'rain' ? SHOWER : 1, STORM.share) * s.amount * engine.quality.get('particles'));
    },
  };
}

// ── splashes and rings ────────────────────────────────────────────────────
const SPLASHES = 1024, STRIDE = 8, REACH = 15;
const LIFE = [0.26, 0.42, 0.85];              // seconds: a crown of droplets, a ring on wet stone, a ring on water. The shader has the same numbers

const SPLASH_VERT = /* glsl */`
attribute vec4 aPlace, aLook;                  // where and when; lamp light, and kind plus a number of its own
uniform float uNow, uPixel, uFogDensity, uOpacity;
uniform vec3 uSkyLight, uFogColor;
varying vec2 vAt;
varying vec4 vTint;
varying vec3 vForm;                            // age 0..1, kind, own number
void main() {
  float kind = floor(aLook.w), mine = fract(aLook.w), k = (uNow - aPlace.w) / (kind < 0.5 ? ${LIFE[0].toFixed(2)} : kind < 1.5 ? ${LIFE[1].toFixed(2)} : ${LIFE[2].toFixed(2)});
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  vAt = position.xy; vTint = vec4(0.0); vForm = vec3(k, kind, mine);
  if (k < 0.0 || k >= 1.0) return;
  vec3 p = aPlace.xyz, eye = cameraPosition - p;
  float dist = length(eye);
  if (kind < 0.5) {
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    float size = max(0.09 + 0.06 * mine, dist * uPixel * 2.6);
    p += right * position.x * size + vec3(0.0, (position.y + 1.0) * size * 0.8, 0.0);
  } else {
    float size = (kind < 1.5 ? 0.05 + 0.07 * mine : 0.1 + 0.16 * mine) * (0.25 + 0.75 * sqrt(k));
    p += vec3(position.x * size, 0.012 + dist * 0.0012, position.y * size);
  }
  vec3 haze = uFogColor;
  float clear = exp(-pow(dist * uFogDensity, 1.35)) * (1.0 - smoothstep(10.0, 15.0, dist)) * smoothstep(0.4, 1.0, dist);
  vTint = vec4(uSkyLight * 0.55 + haze * 0.6 + aLook.rgb * 1.6, uOpacity * clear);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const SPLASH_FRAG = /* glsl */`
varying vec2 vAt;
varying vec4 vTint;
varying vec3 vForm;
void main() {
  float k = vForm.x, a = 0.0;
  if (vForm.y < 0.5) {                                                   // four droplets thrown up and out
    vec2 q = vec2(vAt.x, vAt.y * 0.5 + 0.5);
    for (int i = 0; i < 4; i++) {
      float f = float(i), way = (f - 1.5) * 0.52 + 0.3 * sin(vForm.z * 40.0 + f * 2.4), high = 0.55 + 0.4 * fract(vForm.z * 17.0 + f * 0.37);
      vec2 d = q - vec2(way * k, 0.04 + high * 4.0 * k * (1.0 - k) * 0.9);
      a += exp(-dot(d, d) * 170.0);
    }
    a = min(a, 1.0) * (1.0 - k * k * 0.6);
  } else {
    float r = length(vAt), w = mix(0.13, 0.06, k);
    a = exp(-pow((r - 0.88) / w, 2.0)) * (1.0 - k) * (vForm.y > 1.5 ? 0.5 : 0.45);
    if (vForm.y > 1.5) a += 0.22 * exp(-pow((r - 0.45) / w, 2.0)) * (1.0 - k) * (1.0 - k);
  }
  a *= vTint.a;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vTint.rgb * a, a * 0.6);
}`;

/** Drops that arrive: droplets and rings on whatever lies open to the sky around the player. */
export function createSplashes(app, a) {
  const { engine, voxels } = app, { THREE, uniforms, camera } = engine;
  const geometry = quads(THREE), data = new Float32Array(SPLASHES * STRIDE), buffer = new THREE.InstancedInterleavedBuffer(data, STRIDE);
  for (let i = 0; i < SPLASHES; i++) data[i * STRIDE + 3] = -10;
  buffer.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aPlace', new THREE.InterleavedBufferAttribute(buffer, 4, 0));
  geometry.setAttribute('aLook', new THREE.InterleavedBufferAttribute(buffer, 4, 4));
  geometry.instanceCount = 0;
  const own = { uNow: { value: 0 }, uPixel: { value: 0.001 }, uOpacity: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    name: 'atmos-splashes', vertexShader: SPLASH_VERT, fragmentShader: SPLASH_FRAG, ...blend(THREE), uniforms: { ...own, ...pick(uniforms, 'uSkyLight', 'uFogColor', 'uFogDensity') },
  });
  const mesh = meshOf(THREE, 'splashes', geometry, material), light = [0, 0, 0, 1], start = engine.time;
  let head = 0, used = 0, due = 0;

  /** Height at which a drop lands in this very spot: a slab, a step and a slope are lower than their cell. -1 when it falls through. */
  function landing(x, z, top) {
    const cx = Math.floor(x), cz = Math.floor(z), fx = x - cx, fz = z - cz;
    let best = -1;
    for (const b of cellBoxes(voxels.get(cx, top - 1, cz))) if (fx >= b[0] && fx < b[3] && fz >= b[2] && fz < b[5] && b[4] > best) best = b[4];
    return best < 0 ? -1 : top - 1 + best;
  }
  function add(x, y, z, kind, now) {
    voxels.light(x, y + 0.4, z, light);
    const o = head * STRIDE;
    data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = now;
    for (let i = 0; i < 3; i++) data[o + 4 + i] = light[i] * light[i] * 2.4 + light[i] * 0.25;
    data[o + 7] = kind + Math.random() * 0.99;
    head = (head + 1) % SPLASHES;
    used = Math.max(used, head || SPLASHES);
  }

  return {
    mesh,
    frame(dt, t, s) {
      const now = t - start, m = camera.matrixWorld.elements, eye = camera.position, flat = Math.hypot(m[8], m[10]) || 1, first = head;
      const x0 = eye.x - m[8] / flat * REACH * 0.45, z0 = eye.z - m[10] / flat * REACH * 0.45;
      due = Math.min(due + dt * (560 + 640 * s.rough) * s.amount * engine.quality.get('particles'), 24);
      let sent = 0;
      for (; due >= 1; due--) {
        const angle = Math.random() * 6.2832, far = REACH * Math.random() ** 0.62, x = x0 + Math.cos(angle) * far, z = z0 + Math.sin(angle) * far, roof = a.columns.roof(x, z);
        if (roof <= 0 || roof > eye.y + 1) continue;                        // nothing there, or a roof nobody here can look onto
        const wet = a.columns.water(x, z) === roof;
        const y = wet ? roof : landing(x, z, roof);
        if (y < 0) continue;
        add(x, y, z, wet ? 2 : Math.random() < 0.3 * uniforms.uWet.value ? 1 : 0, now);
        sent++;
      }
      if (sent) {
        const tail = Math.min(sent, SPLASHES - first);
        buffer.clearUpdateRanges();
        buffer.addUpdateRange(first * STRIDE, tail * STRIDE);
        if (sent > tail) buffer.addUpdateRange(0, (sent - tail) * STRIDE);
        buffer.needsUpdate = true;
      }
      own.uNow.value = now; own.uPixel.value = s.pixel; own.uOpacity.value = 0.8 * Math.min(1, s.amount * 1.6);
      geometry.instanceCount = used;
    },
  };
}

// ── banks of fog, clouds of dust ──────────────────────────────────────────
const BANKS = { fog: { count: 54, high: [1.3, 2.7], wide: [8, 15], drift: 1.3, least: 0.35, opacity: 0.66, dust: 0 }, sand: { count: 22, high: [1.4, 3], wide: [6, 12], drift: 3.6, least: 2.4, opacity: 0.46, dust: 0.75 } };
const BANK_BOX = 76, COLS = 12, ROWS = 4;

const BANK_VERT = /* glsl */`
attribute vec4 aSeed;
uniform vec2 uGone;
uniform vec4 uForm;                             // half a height: least, more; half a width: least, more
uniform float uFloor, uOpacity, uClock, uDust;
uniform vec3 uFogColor, uFogSun, uSkyLight, uSunColor, uSunDir;
varying vec2 vAt;
varying vec2 vCloth;
varying vec4 vTint;
${'__COLUMNS__'}
${LAMP_GLSL}
void main() {
  vec2 off = fract(aSeed.xy + uGone - cameraPosition.xz / ${BANK_BOX.toFixed(1)}) - 0.5, xz = cameraPosition.xz + off * ${BANK_BOX.toFixed(1)};
  float mine = aSeed.z, high = uForm.x + uForm.y * mine, wide = uForm.z + uForm.w * aSeed.w;
  vec2 to = normalize(cameraPosition.xz - xz + 1e-3);
  vec3 p = vec3(xz.x + to.y * position.x * wide, uFloor + (position.y * 0.98 + 0.7 + 0.35 * sin(uClock * 0.11 + mine * 50.0)) * high, xz.y - to.x * position.x * wide);
  float dist = distance(cameraPosition, p), ground = atmosColumn(p.xz).x;
  float a = smoothstep(0.0, 1.4, p.y - max(ground, uFloor - 6.0)) * smoothstep(3.0, 11.0, dist) * (1.0 - smoothstep(0.38, 0.5, max(abs(off.x), abs(off.y))));
  vec4 lamp = lampAt(p);
  float toSun = pow(max(dot((p - cameraPosition) / dist, uSunDir), 0.0), 3.5);
  vec3 mist = mix(uFogColor, uFogSun, toSun) * 1.3 + uSkyLight * 0.24 + lamp.rgb * 0.38, dust = vec3(0.7, 0.42, 0.2) * (uSkyLight * 0.75 + uSunColor * 0.22 + lamp.rgb * 0.7);
  vTint = vec4(mix(mist, dust, uDust), a * uOpacity);
  vAt = position.xy;
  vCloth = vec2(position.x * wide * 0.022, position.y * high * 0.05) + vec2(mine * 7.0 + uClock * 0.006 * (mine - 0.5), aSeed.w * 5.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const BANK_FRAG = /* glsl */`
uniform sampler2D uCloth;
varying vec2 vAt;
varying vec2 vCloth;
varying vec4 vTint;
void main() {
  float n = texture2D(uCloth, vCloth).r * 0.62 + texture2D(uCloth, vCloth * 2.7 + 0.37).r * 0.38;
  vec2 e = 1.0 - vAt * vAt;
  float a = vTint.a * e.x * e.x * e.y * e.y * 1.5 * smoothstep(0.28, 0.72, n);
  if (a < 0.004) discard;
  gl_FragColor = vec4(vTint.rgb * a, a);
}`;

/** A soft tile of noise, made once per weather. */
function cloth(THREE) {
  const n = 64, bytes = new Uint8Array(n * n), r = rng('atmos cloth'), grid = Array.from({ length: 64 }, r), at = (x, y) => grid[(x & 7) + (y & 7) * 8], soft = t => t * t * (3 - 2 * t);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / 8, v = y / 8, i = Math.floor(u), j = Math.floor(v), s = soft(u - i), t = soft(v - j);
    bytes[x + y * n] = 255 * ((at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t);
  }
  const tex = new THREE.DataTexture(bytes, n, n, THREE.RedFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Slow banks that stand on the ground, thin out towards it and towards every wall, and never come close to the eye. */
export function createBanks(app, a, kind, lamps) {
  const { engine } = app, { THREE, uniforms } = engine, form = BANKS[kind], r = rng(`atmos banks ${kind}`), corners = [], index = [];
  for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) corners.push(i / COLS * 2 - 1, j / ROWS * 2 - 1, 0);
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) { const k = i + j * (COLS + 1); index.push(k, k + 1, k + COLS + 2, k, k + COLS + 2, k + COLS + 1); }
  const geometry = quads(THREE, corners, index), seeds = Float32Array.from({ length: form.count * 4 }, r);
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  geometry.instanceCount = 0;
  const tile = cloth(THREE), wind = uniforms.uWind.value, gone = new THREE.Vector2();
  const own = {
    uGone: { value: gone }, uForm: { value: new THREE.Vector4(form.high[0], form.high[1] - form.high[0], form.wide[0], form.wide[1] - form.wide[0]) },
    uFloor: { value: 0 }, uOpacity: { value: 0 }, uClock: { value: 0 }, uCloth: { value: tile }, uDust: { value: form.dust },
  };
  const material = new THREE.ShaderMaterial({
    name: `atmos-banks-${kind}`, vertexShader: BANK_VERT.replace('__COLUMNS__', () => a.columns.GLSL), fragmentShader: BANK_FRAG, ...blend(THREE),
    uniforms: { ...own, ...a.columns.uniforms, ...lamps.uniforms, ...pick(uniforms, 'uFogColor', 'uFogSun', 'uSkyLight', 'uSunColor', 'uSunDir') },
  });
  material.addEventListener('dispose', () => tile.dispose());
  return {
    mesh: meshOf(THREE, `banks-${kind}`, geometry, material),
    frame(dt, t, s) {
      const x = wind.x * form.drift, z = wind.y * form.drift, pace = Math.hypot(x, z), k = pace < form.least ? form.least / Math.max(pace, 1e-3) : 1;
      gone.set((gone.x + (pace > 1e-3 ? x * k : form.least) * dt / BANK_BOX) % 1, (gone.y + z * k * dt / BANK_BOX) % 1);
      own.uFloor.value = s.floor; own.uOpacity.value = form.opacity * s.amount; own.uClock.value = t % 3600;
      geometry.instanceCount = Math.round(form.count * (0.4 + 0.6 * engine.quality.get('particles')));
    },
  };
}
