// All particles of the platform in one draw call. JavaScript only writes how a particle starts; the graphics chip works out where it is
// from its age, so thousands of them cost nothing per frame. The buffer is filled in blocks: a new particle goes into the first block in which
// everything is over, so the list stays as short as what really flies. Only when all of it is taken do new ones replace living ones.
import * as THREE from 'three';

export const SHAPES = ['soft', 'streak', 'chip', 'glint', 'ring', 'coin', 'puff', 'plus', 'wave', 'bubble', 'leaf', 'bolt', 'lantern'];
// soft: round glow. streak: line along its flight. chip: little tumbling plate. glint: four-pointed sparkle. ring: circle facing the eye.
// coin: spinning disc. puff: lump of smoke. plus: the sign of healing. wave: ring lying on the ground.
// bubble: thin skin with a gleam, wanders like soft. leaf: tumbles and sways as it falls. bolt: jagged line along its flight that jumps. lantern: paper lamp
// with a flame in it, always upright. Only ever append to this list: the shader knows them by their number.

const CAP = 16384, STRIDE = 20, BLOCK = 256, BLOCKS = CAP / BLOCK;

const VERT = /* glsl */`
attribute vec4 pStart, pMove, pTint, pForm, pKind;
uniform float uNow, uFogDensity;
uniform vec2 uWind;
uniform vec3 uSunDir;
varying vec2 vAt;
varying vec4 vTint;
varying vec4 vLook;      // shape, age 0..1, seed, how clear the air is
void main() {
  float age = uNow - pStart.w, k = age / pMove.w;
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  if (age < 0.0 || k >= 1.0) return;
  float shape = pKind.x, seed = pKind.y, extra = pKind.w, drag = max(pForm.w, 0.02), slow = exp(-drag * age);
  vec3 end = vec3(uWind.x * 1.4, 0.0, uWind.y * 1.4) * step(0.9, drag) + vec3(0.0, -pForm.z / drag, 0.0);
  vec3 p = pStart.xyz + end * age + (pMove.xyz - end) * (1.0 - slow) / drag;
  vec3 v = end + (pMove.xyz - end) * slow;
  float size = mix(pForm.x, pForm.y, 1.0 - (1.0 - k) * (1.0 - k));
  if (shape < 0.5 || (shape > 8.5 && shape < 9.5)) p += extra * vec3(sin(age * 1.7 + seed * 40.0), 0.6 * sin(age * 1.1 + seed * 70.0), cos(age * 1.4 + seed * 55.0)) * min(age, 1.5);
  bool leaf = shape > 9.5 && shape < 10.5;
  if (leaf) p += vec3(sin(age * 2.3 + seed * 40.0), 0.25 * sin(age * 4.6 + seed * 80.0), cos(age * 1.9 + seed * 55.0)) * 0.22 * min(age, 1.0);
  float landed = step(p.y, pKind.z);
  p.y = max(p.y, pKind.z);
  vec3 eye = cameraPosition - p, right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec2 c = position.xy;
  float shade = 1.0;
  if ((shape > 0.5 && shape < 1.5) || (shape > 10.5 && shape < 11.5)) {     // streak and bolt
    vec3 along = v * (1.0 - landed) + vec3(0.0, 1e-3, 0.0);
    float speed = length(along);
    along /= speed;
    vec3 side = normalize(cross(along, eye) + vec3(1e-4, 0.0, 0.0));
    p += side * c.x * size + along * c.y * size * (1.0 + speed * extra);
  } else if ((shape > 1.5 && shape < 2.5) || (shape > 4.5 && shape < 5.5) || leaf) {     // chip, coin and leaf
    vec3 a1 = vec3(1.0, 0.0, 0.0), a2 = vec3(0.0, 0.0, 1.0);          // lying on the ground
    if (landed < 0.5) {                                               // tumbling through the air
      float turn = age * extra + seed * 6.28, a = seed * 40.0;
      a1 = shape > 4.5 && !leaf ? vec3(cos(a), 0.0, sin(a)) : normalize(vec3(sin(a), 0.35, cos(a)));
      vec3 e = normalize(cross(a1, vec3(0.31, 0.9, 0.17)));
      a2 = e * cos(turn) + cross(a1, e) * sin(turn);
    }
    p += (a1 * c.x + a2 * c.y) * size + vec3(0.0, landed * 0.02, 0.0);
    vec3 n = cross(a1, a2);
    shade = 0.62 + 0.38 * abs(dot(n, uSunDir)) + (shape > 4.5 && !leaf ? pow(abs(dot(n, normalize(eye))), 24.0) * 2.5 : 0.0);
  } else if (shape > 7.5 && shape < 8.5) {
    p += vec3(c.x, 0.03, c.y) * size;
  } else {
    float a = shape > 5.5 && shape < 6.5 ? seed * 6.28 + age * extra : shape > 2.5 && shape < 3.5 ? age * extra : 0.0;
    p += (right * (c.x * cos(a) - c.y * sin(a)) + up * (c.x * sin(a) + c.y * cos(a))) * size;
  }
  float dist = length(cameraPosition - p), clear = exp(-pow(dist * uFogDensity, 1.35)) * smoothstep(0.15, 0.7, dist);
  vAt = c;
  vTint = vec4(pTint.rgb * shade, pTint.a);
  vLook = vec4(shape, k, seed, clear);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const FRAG = /* glsl */`
varying vec2 vAt;
varying vec4 vTint;
varying vec4 vLook;
uniform sampler2D uNoise;
void main() {
  float shape = vLook.x, k = vLook.y, r = length(vAt), a = 0.0;
  vec3 c = vTint.rgb;
  if (shape < 0.5) { a = exp(-r * r * 4.5) - 0.012; a *= smoothstep(0.0, 0.12, k) * (1.0 - k * k); }
  else if (shape < 1.5) { a = (1.0 - abs(vAt.x)) * (1.0 - vAt.y * vAt.y) * (1.0 - k * k); }
  else if (shape < 2.5) { a = 1.0 - smoothstep(0.75, 1.0, k); }
  else if (shape < 3.5) { vec2 q = abs(vAt); a = (max(0.0, 1.0 - q.x * 9.0 - q.y) + max(0.0, 1.0 - q.y * 9.0 - q.x) + exp(-r * r * 26.0)) * sin(min(k * 1.15, 1.0) * 3.1416); }
  else if (shape < 4.5) { a = exp(-pow((r - 0.82) / 0.09, 2.0)) * (1.0 - k) * (1.0 - k); }
  else if (shape < 5.5) { a = (1.0 - smoothstep(0.92, 1.0, r)) * (1.0 - smoothstep(0.8, 1.0, k)); }
  else if (shape < 6.5) { float n = texture2D(uNoise, vAt * 0.12 + vLook.z * 0.3).r; a = smoothstep(1.0, 0.15, r + (0.5 - n) * 0.9) * smoothstep(0.0, 0.1, k) * (1.0 - k) * 0.75; }
  else if (shape < 7.5) { vec2 q = abs(vAt); a = step(min(q.x, q.y), 0.24) * step(max(q.x, q.y), 0.8) * smoothstep(0.0, 0.1, k) * (1.0 - k * k); }
  else if (shape < 8.5) { a = (exp(-pow((r - 0.86) / 0.07, 2.0)) + 0.25 * smoothstep(0.3, 0.86, r) * step(r, 0.86)) * (1.0 - k) * (1.0 - k); }
  else if (shape < 9.5) {                               // the skin of a bubble changes its colour around the rim; at the end it pops
    float pop = smoothstep(0.95, 1.0, k), rim = 0.8 + 0.18 * pop;
    a = exp(-pow((r - rim) / 0.085, 2.0)) * (0.62 + 0.38 * vAt.y) + exp(-dot(vAt - vec2(-0.34, 0.42), vAt - vec2(-0.34, 0.42)) * 60.0) * 1.3 + 0.07 * step(r, rim);
    a *= smoothstep(0.0, 0.06, k) * (1.0 - pop);
    c *= vec3(1.0) + 0.45 * cos(atan(vAt.y, vAt.x) * 2.0 + vLook.z * 20.0 + vec3(0.0, 2.1, 4.2));
  }
  else if (shape < 10.5) { float w = 0.52 * (1.0 - vAt.y * vAt.y) * (1.0 - 0.35 * vAt.y); a = (1.0 - smoothstep(w - 0.08, w, abs(vAt.x))) * (1.0 - smoothstep(0.88, 1.0, k)); c *= 0.72 + 0.4 * smoothstep(0.0, 0.1, abs(vAt.x)); }
  else if (shape < 11.5) {                              // a new way every few hundredths of a second
    float turn = floor(k * 4.0) * 0.19 + vLook.z, y = vAt.y * 0.5 + 0.5, bend = (texture2D(uNoise, vec2(y * 0.09 + turn, turn * 3.7)).g - 0.5) * 3.4 * y * (1.0 - y) * 2.2 + (texture2D(uNoise, vec2(y * 0.33 + turn, 0.4)).g - 0.5) * 0.5;
    float d = abs(vAt.x - bend);
    a = (smoothstep(0.085, 0.03, d) + 0.16 * max(exp(-d * d * 60.0) - 0.02, 0.0)) * smoothstep(1.0, 0.8, abs(vAt.y)) * (1.0 - k * k);
  }
  else {                                                // brightest above the flame, the paper darker towards its top
    float half_ = 0.36 + 0.14 * vAt.y, body = (1.0 - smoothstep(half_ - 0.05, half_, abs(vAt.x))) * step(-0.52, vAt.y) * (1.0 - smoothstep(0.52, 0.6, vAt.y + vAt.x * vAt.x));
    float flame = exp(-dot(vAt * vec2(1.5, 1.0) + vec2(0.0, 0.34), vAt * vec2(1.5, 1.0) + vec2(0.0, 0.34)) * 5.0);
    a = (body * (0.34 + 0.95 * flame) + 0.16 * max(exp(-r * r * 3.6) - 0.03, 0.0)) * smoothstep(0.0, 0.08, k) * smoothstep(1.0, 0.75, k);
  }
  a *= vLook.w;
  if (a <= 0.003) discard;
  float glow = vTint.a;                                 // light adds itself to the picture, matter covers it
  gl_FragColor = vec4(c * a * (1.0 + glow * 2.2), a * (1.0 - min(glow, 1.0)));
}`;

export function createParticles({ scene, uniforms, noise }) {
  const data = new Float32Array(CAP * STRIDE), buffer = new THREE.InstancedInterleavedBuffer(data, STRIDE);
  buffer.setUsage(THREE.DynamicDrawUsage);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  ['pStart', 'pMove', 'pTint', 'pForm', 'pKind'].forEach((name, i) => geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4)));
  geometry.instanceCount = 0;
  const now = { value: 0 };
  const material = new THREE.ShaderMaterial({
    name: 'ql-particles', vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uNow: now, uNoise: { value: noise }, uFogDensity: uniforms.uFogDensity, uWind: uniforms.uWind, uSunDir: uniforms.uSunDir },
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'particles';
  mesh.frustumCulled = false;
  mesh.renderOrder = 900;
  mesh.visible = false;
  scene.add(mesh);

  const over = new Float32Array(BLOCKS);                // when the last particle of a block has ended
  const from = new Int32Array(BLOCKS * 2 + 2), size_ = new Int32Array(BLOCKS * 2 + 2);     // what was written since the last frame, in pieces
  let head = 0, used = 0, pieces = 0, base = 0, lastDeath = 0;

  /** The next block to fill: the first one in which nothing lives any more, or else the one that follows. */
  function nextBlock(birth) {
    const after = (head / BLOCK) % BLOCKS;
    for (let i = 0; i < BLOCKS; i++) if (over[i] <= birth && (i * BLOCK !== head - BLOCK)) return i;
    return after;
  }

  return {
    mesh,
    /** Adds one particle. t: engine time. Colours are linear light. */
    add(t, x, y, z, vx, vy, vz, life, r, g, b, glow, size, sizeEnd, gravity, drag, shape, floor, extra) {
      const birth = t - base;
      if (head % BLOCK === 0) {
        const block = nextBlock(birth);
        if (!pieces || block * BLOCK !== head) { if (pieces === from.length) pieces = 1; from[pieces] = block * BLOCK; size_[pieces++] = 0; }
        head = block * BLOCK;
        over[block] = 0;
      } else if (!pieces) { from[0] = head; size_[0] = 0; pieces = 1; }
      const o = head * STRIDE, block = Math.floor(head / BLOCK), end = birth + life;
      data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = birth;
      data[o + 4] = vx; data[o + 5] = vy; data[o + 6] = vz; data[o + 7] = life;
      data[o + 8] = r; data[o + 9] = g; data[o + 10] = b; data[o + 11] = glow;
      data[o + 12] = size; data[o + 13] = sizeEnd; data[o + 14] = gravity; data[o + 15] = drag;
      data[o + 16] = shape; data[o + 17] = Math.random(); data[o + 18] = floor; data[o + 19] = extra;
      size_[pieces - 1]++;
      head++;
      if (head > used) used = head;
      if (end > over[block]) over[block] = end;
      if (end > lastDeath) lastDeath = end;
    },
    update(t) {
      now.value = t - base;
      const alive = now.value < lastDeath;
      mesh.visible = alive;
      if (!alive) {                                     // nothing is flying: start over with small numbers and a short list
        if (used) { base = t; head = used = pieces = 0; lastDeath = 0; over.fill(0); geometry.instanceCount = 0; }
        return;
      }
      while (used > BLOCK && over[Math.ceil(used / BLOCK) - 1] <= now.value) {          // the end of the list has burnt out
        used = (Math.ceil(used / BLOCK) - 1) * BLOCK;
        if (head > used) head = used;
      }
      geometry.instanceCount = used;
      if (!pieces) return;
      buffer.clearUpdateRanges();
      for (let i = 0; i < pieces; i++) if (size_[i]) buffer.addUpdateRange(from[i] * STRIDE, size_[i] * STRIDE);
      buffer.needsUpdate = true;
      pieces = 0;
    },
    /** How many places of the buffer are drawn, for tools. */
    get used() { return used; },
  };
}
