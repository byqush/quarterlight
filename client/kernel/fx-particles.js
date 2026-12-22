// All particles of the platform in one draw call. JavaScript only writes how a particle starts; the graphics chip works out where it is
// from its age, so thousands of them cost nothing per frame. New particles replace the oldest ones.
import * as THREE from 'three';

export const SHAPES = ['soft', 'streak', 'chip', 'glint', 'ring', 'coin', 'puff', 'plus', 'wave'];
// soft: round glow. streak: line along its flight. chip: little tumbling plate. glint: four-pointed sparkle. ring: circle facing the eye.
// coin: spinning disc. puff: lump of smoke. plus: the sign of healing. wave: ring lying on the ground.

const CAP = 8192, STRIDE = 20;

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
  if (shape < 0.5) p += extra * vec3(sin(age * 1.7 + seed * 40.0), 0.6 * sin(age * 1.1 + seed * 70.0), cos(age * 1.4 + seed * 55.0)) * min(age, 1.5);
  float landed = step(p.y, pKind.z);
  p.y = max(p.y, pKind.z);
  vec3 eye = cameraPosition - p, right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec2 c = position.xy;
  float shade = 1.0;
  if (shape > 0.5 && shape < 1.5) {                                  // streak
    vec3 along = v * (1.0 - landed) + vec3(0.0, 1e-3, 0.0);
    float speed = length(along);
    along /= speed;
    vec3 side = normalize(cross(along, eye) + vec3(1e-4, 0.0, 0.0));
    p += side * c.x * size + along * c.y * size * (1.0 + speed * extra);
  } else if ((shape > 1.5 && shape < 2.5) || (shape > 4.5 && shape < 5.5)) {     // chip and coin
    vec3 a1 = vec3(1.0, 0.0, 0.0), a2 = vec3(0.0, 0.0, 1.0);          // lying on the ground
    if (landed < 0.5) {                                               // tumbling through the air
      float turn = age * extra + seed * 6.28, a = seed * 40.0;
      a1 = shape > 4.5 ? vec3(cos(a), 0.0, sin(a)) : normalize(vec3(sin(a), 0.35, cos(a)));
      vec3 e = normalize(cross(a1, vec3(0.31, 0.9, 0.17)));
      a2 = e * cos(turn) + cross(a1, e) * sin(turn);
    }
    p += (a1 * c.x + a2 * c.y) * size + vec3(0.0, landed * 0.02, 0.0);
    vec3 n = cross(a1, a2);
    shade = 0.62 + 0.38 * abs(dot(n, uSunDir)) + (shape > 4.5 ? pow(abs(dot(n, normalize(eye))), 24.0) * 2.5 : 0.0);
  } else if (shape > 7.5) {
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
  if (shape < 0.5) { a = exp(-r * r * 4.5) - 0.012; a *= smoothstep(0.0, 0.12, k) * (1.0 - k * k); }
  else if (shape < 1.5) { a = (1.0 - abs(vAt.x)) * (1.0 - vAt.y * vAt.y) * (1.0 - k * k); }
  else if (shape < 2.5) { a = 1.0 - smoothstep(0.75, 1.0, k); }
  else if (shape < 3.5) { vec2 q = abs(vAt); a = (max(0.0, 1.0 - q.x * 9.0 - q.y) + max(0.0, 1.0 - q.y * 9.0 - q.x) + exp(-r * r * 26.0)) * sin(min(k * 1.15, 1.0) * 3.1416); }
  else if (shape < 4.5) { a = exp(-pow((r - 0.82) / 0.09, 2.0)) * (1.0 - k) * (1.0 - k); }
  else if (shape < 5.5) { a = (1.0 - smoothstep(0.92, 1.0, r)) * (1.0 - smoothstep(0.8, 1.0, k)); }
  else if (shape < 6.5) { float n = texture2D(uNoise, vAt * 0.12 + vLook.z * 0.3).r; a = smoothstep(1.0, 0.15, r + (0.5 - n) * 0.9) * smoothstep(0.0, 0.1, k) * (1.0 - k) * 0.75; }
  else if (shape < 7.5) { vec2 q = abs(vAt); a = step(min(q.x, q.y), 0.24) * step(max(q.x, q.y), 0.8) * smoothstep(0.0, 0.1, k) * (1.0 - k * k); }
  else { a = (exp(-pow((r - 0.86) / 0.07, 2.0)) + 0.25 * smoothstep(0.3, 0.86, r) * step(r, 0.86)) * (1.0 - k) * (1.0 - k); }
  a *= vLook.w;
  if (a <= 0.003) discard;
  float glow = vTint.a;                                 // light adds itself to the picture, matter covers it
  gl_FragColor = vec4(vTint.rgb * a * (1.0 + glow * 2.2), a * (1.0 - min(glow, 1.0)));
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

  let head = 0, used = 0, from = 0, fresh = 0, base = 0, lastDeath = 0;

  return {
    mesh,
    /** Adds one particle. t: engine time. Colours are linear light. */
    add(t, x, y, z, vx, vy, vz, life, r, g, b, glow, size, sizeEnd, gravity, drag, shape, floor, extra) {
      const o = head * STRIDE, birth = t - base;
      data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = birth;
      data[o + 4] = vx; data[o + 5] = vy; data[o + 6] = vz; data[o + 7] = life;
      data[o + 8] = r; data[o + 9] = g; data[o + 10] = b; data[o + 11] = glow;
      data[o + 12] = size; data[o + 13] = sizeEnd; data[o + 14] = gravity; data[o + 15] = drag;
      data[o + 16] = shape; data[o + 17] = Math.random(); data[o + 18] = floor; data[o + 19] = extra;
      if (!fresh) from = head;
      fresh = Math.min(fresh + 1, CAP);
      head = (head + 1) % CAP;
      used = Math.max(used, head || CAP);
      if (birth + life > lastDeath) lastDeath = birth + life;
    },
    update(t) {
      now.value = t - base;
      const alive = now.value < lastDeath;
      mesh.visible = alive;
      if (!alive) {                                     // nothing is flying: start over with small numbers and a short list
        if (used) { base = t; head = used = fresh = 0; lastDeath = 0; geometry.instanceCount = 0; }
        return;
      }
      geometry.instanceCount = used;
      if (!fresh) return;
      buffer.clearUpdateRanges();
      const first = Math.min(fresh, CAP - from);
      buffer.addUpdateRange(from * STRIDE, first * STRIDE);
      if (fresh > first) buffer.addUpdateRange(0, (fresh - first) * STRIDE);
      buffer.needsUpdate = true;
      fresh = 0;
    },
  };
}
