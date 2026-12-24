// The sky: one full-screen triangle behind everything, coloured by the direction of view.
// Gradient, afterglow, sun, half moon, stars and two layers of clouds in a single shader.
import * as THREE from 'three';

const NOISE = 256;

/** Tileable noise, four channels: r soft billows, g fine detail, b long streaks, a white noise. */
export function makeNoiseTexture() {
  let s = 0x51f15e;
  const rand = () => { s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d); s = Math.imul(s ^ (s >>> 12), 0x297a2d39); s ^= s >>> 15; return (s >>> 0) / 4294967296; };
  const table = Float32Array.from({ length: 4096 }, rand);
  const fade = t => t * t * (3 - 2 * t);
  const value = (x, y, px, py, salt) => {
    const X = Math.floor(x), Y = Math.floor(y), u = fade(x - X), v = fade(y - Y);
    const at = (i, j) => table[(((X + i) % px) * 57 + ((Y + j) % py) * 131 + salt * 977) & 4095];
    const a = at(0, 0), b = at(1, 0), c = at(0, 1), d = at(1, 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const fbm = (u, v, px, py, oct, salt) => {
    let sum = 0, amp = 0.5, n = 0;
    for (let i = 0; i < oct; i++) { sum += amp * value(u * px, v * py, px, py, salt + i); n += amp; amp *= 0.55; px *= 2; py *= 2; }
    return sum / n;
  };
  const data = new Uint8Array(NOISE * NOISE * 4);
  for (let y = 0, o = 0; y < NOISE; y++) {
    for (let x = 0; x < NOISE; x++, o += 4) {
      const u = x / NOISE, v = y / NOISE;
      data[o] = fbm(u, v, 5, 5, 5, 0) * 255;
      data[o + 1] = fbm(u, v, 17, 17, 3, 7) * 255;
      data[o + 2] = fbm(u, v, 3, 14, 4, 11) * 255;
      data[o + 3] = rand() * 255;
    }
  }
  const tex = new THREE.DataTexture(data, NOISE, NOISE, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  tex.userData.shared = true;
  return tex;
}

const VERT = /* glsl */`
varying vec3 vDir;
uniform mat4 uUnproject;
void main() {
  vec4 far = uUnproject * vec4(position.xy, 1.0, 1.0);
  vDir = far.xyz / far.w;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}`;

const FRAG = /* glsl */`
varying vec3 vDir;
uniform sampler2D uNoise;
uniform vec3 uZenith, uMid, uHorizon, uSunTint, uSunDisc, uMoonDir, uSunDir, uFogColor, uFogSun;
uniform vec2 uWind;
uniform float uTwilight, uStars, uClouds, uNight, uSunPower, uMoon, uSkyTime, uPixel, uDetail, uHaze;

float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }

vec3 stars(vec3 dir, float scale, float chance, float size) {
  vec3 cell = floor(dir * scale);
  float pick = hash(cell);
  if (pick > chance) return vec3(0.0);
  float a = hash(cell + 11.3), b = hash(cell + 27.9), c = hash(cell + 41.7);
  vec3 at = normalize(cell + 0.2 + 0.6 * vec3(a, b, c));
  float d = length(at - dir) / (uPixel * size), shine = 0.07 + 0.93 * pow(c, 7.0);
  float twinkle = 0.78 + 0.22 * sin(uSkyTime * (1.5 + 3.0 * a) + b * 40.0);
  return mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.86, 0.7), a * a) * shine * twinkle * exp(-d * d * 1.6);
}

// The moon always shows exactly half of its face, the lit half towards the sun.
vec4 moon(vec3 dir) {
  float r = 0.034, d = dot(dir, uMoonDir);
  if (d < 0.98) return vec4(0.0);
  vec3 side = normalize(uSunDisc - uMoonDir * dot(uMoonDir, uSunDisc)), up = cross(uMoonDir, side);
  vec2 p = vec2(dot(dir, side), dot(dir, up)) / r;
  float q = dot(p, p), edge = 1.0 - smoothstep(1.0 - uPixel / r * 2.0, 1.0, q);
  float seas = texture2D(uNoise, p * 0.16 + 0.37).r;
  float lit = smoothstep(-0.02, 0.35, p.x + 0.04 * (1.0 - q));
  vec3 face = vec3(1.0, 0.95, 0.86) * mix(0.5, 1.0, smoothstep(0.4, 0.6, seas));
  float halo = (exp(-sqrt(q) * 1.1) * 0.1 + exp(-sqrt(q) * 0.55) * 0.022) * smoothstep(0.98, 0.998, d);
  return vec4(face * lit * edge * 1.15 + vec3(0.7, 0.78, 1.0) * halo, edge * (0.25 + 0.75 * lit));
}

void main() {
  vec3 dir = normalize(vDir);
  float y = dir.y, t = max(y, 0.0);
  vec2 flatDir = dir.xz / max(length(dir.xz), 1e-4), flatSun = uSunDisc.xz / max(length(uSunDisc.xz), 1e-4);
  float toSun = dot(flatDir, flatSun) * 0.5 + 0.5;
  float side = mix(1.0, smoothstep(0.05, 1.0, toSun), uTwilight);

  // three colours stacked from the horizon to the zenith; at dusk the side away from the sun has already gone cold
  vec3 cold = mix(uMid, uZenith, 0.45) + uHorizon * 0.05;
  vec3 low = mix(cold, uHorizon, side * mix(1.0, side, 0.6));
  vec3 col = mix(uZenith, uMid * mix(0.55, 1.0, side), exp(-t * mix(4.2, 3.4, uTwilight)));
  col = mix(col, low, exp(-t * mix(8.0, 10.5, uTwilight)));

  // the thin burning line where the sun goes down, and the rose band with the shadow of the earth under it on the other side
  float line = exp(-t * 30.0) * uTwilight;
  col += uHorizon * line * (0.16 + 1.15 * pow(toSun, 5.0)) * side;
  float belt = exp(-pow((y - 0.15) / 0.075, 2.0)) * uTwilight * (1.0 - side);
  col += mix(uHorizon, uMid, 0.45) * belt * 0.3;

  float open = 1.0;
  float c = dot(dir, uSunDisc), night = uStars;
  if (night > 0.004 && y > -0.02) {
    vec3 s = stars(dir, 82.0, 0.034, 0.95) * 1.5 + stars(dir.zxy, 41.0, 0.028, 1.3) * 3.0;
    float band = texture2D(uNoise, vec2(dot(dir, vec3(0.6, 0.3, -0.74)) * 0.7, atan(dir.x, dir.y + 0.2) * 0.32)).r;
    float milk = exp(-pow(dot(dir, vec3(0.62, -0.42, 0.66)) * 3.4, 2.0)) * smoothstep(0.35, 0.8, band);
    s += vec3(0.5, 0.52, 0.8) * milk * 0.035;
    col += s * night * smoothstep(0.03, 0.5, t + (1.0 - side) * 0.16);      // drowned near the horizon, most of all on the sun's side
  }
  if (uMoon > 0.004) {
    vec4 m = moon(dir);
    col = mix(col, col * 0.4, m.a * uMoon) + m.rgb * uMoon;
    open = 1.0 - m.a;
  }

  float up = smoothstep(-0.035, 0.005, y);
  float disc = smoothstep(0.99955, 0.99972, c) * up;
  float shine = max(c, 0.0);
  col += uSunTint * uSunPower * (disc * mix(5.0, 2.6, uTwilight) + (pow(shine, 700.0) * 0.5 + pow(shine, 70.0) * 0.16 + pow(shine, 9.0) * 0.045) * up);

  // clouds: soft sheets that glow where they face the sun
  if (uClouds > 0.01 && y > 0.004) {
    vec2 p = dir.xz / (y + 0.16), drift = uWind * uSkyTime * 0.0022;
    float cover = uClouds, haze = smoothstep(0.004, 0.2, y);
    vec3 warm = mix(uSunTint, uHorizon, uTwilight * 0.75);
    vec3 shade = mix(mix(uMid, uFogColor, 0.35) * mix(0.9, 0.62, uTwilight), uMid * 0.75 + uZenith * 0.25, 1.0 - uTwilight);
    if (uDetail > 0.5) {                                                       // high thin streaks
      float streak = texture2D(uNoise, p * vec2(0.055, 0.085) + drift * 0.5).b * 0.7 + texture2D(uNoise, p * 0.21 + drift * 0.6).g * 0.3;
      float a = smoothstep(0.62 - cover * 0.32, 0.98 - cover * 0.2, streak) * haze * 0.6;
      vec3 lit = mix(uMid, warm, 0.25 + 0.6 * side) * mix(1.15, 0.85, uTwilight) * mix(1.0, 0.25, uNight * (1.0 - uTwilight));
      col = mix(col, lit, a);
      open *= 1.0 - a;
    }
    float big = texture2D(uNoise, p * 0.075 + drift).r, fine = texture2D(uNoise, p * 0.31 + drift * 1.7).g;
    float n = big * 0.76 + fine * 0.24, edge = 0.8 - cover * 0.56;
    float body = smoothstep(edge, edge + 0.2, n) * haze;
    if (body > 0.002) {
      float thick = smoothstep(edge, edge + 0.42, n), lit = 0.55;
      if (uDetail > 1.5) {
        float ahead = texture2D(uNoise, (p + flatSun * 0.55) * 0.075 + drift).r * 0.76 + fine * 0.24;
        lit = clamp(0.5 + (n - ahead) * 4.2, 0.0, 1.0);
      }
      vec3 bright = warm * mix(1.25, 0.25 + 1.0 * side, uTwilight) * mix(1.0, 0.1, uNight * (1.0 - uTwilight));
      bright *= mix(1.0, 0.45, smoothstep(0.65, 1.0, cover));
      vec3 cloud = mix(shade, bright, lit * (1.0 - 0.72 * thick)) + uSunTint * uSunPower * pow(shine, 24.0) * 0.1 * (1.0 - thick);
      col = mix(col, cloud, body * mix(0.86, 0.97, cover));
    }
  }

  // the air at the horizon is the same air that fades the far ground, so the end of a world melts into it
  vec3 air = mix(uFogColor, uFogSun, pow(max(dot(dir, uSunDir), 0.0), 3.5));
  // At dusk the sky away from the sun is far brighter than that air: there it needs more room to sink into it, or the horizon is a cut.
  float room = uTwilight * (1.0 - smoothstep(0.75, 1.0, toSun));
  col = mix(air, col, smoothstep(-0.05 - uHaze * 0.2 - room * 0.2, 0.085 + uHaze * 1.3 + room * 0.13, y) * (1.0 - uHaze * 0.35));
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}`;

export function createSky({ scene, noise, uniforms }) {
  const vec = () => ({ value: new THREE.Color() });
  const u = {
    uNoise: { value: noise }, uUnproject: { value: new THREE.Matrix4() },
    uZenith: vec(), uMid: vec(), uHorizon: vec(), uSunTint: vec(),
    uSunDisc: { value: new THREE.Vector3(0, 1, 0) }, uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunDir: uniforms.uSunDir, uFogColor: uniforms.uFogColor, uFogSun: uniforms.uFogSun, uWind: uniforms.uWind, uNight: uniforms.uNight,
    uTwilight: { value: 1 }, uStars: { value: 0 }, uClouds: { value: 0 }, uSunPower: { value: 1 }, uMoon: { value: 0 },
    uSkyTime: { value: 0 }, uPixel: { value: 0.001 }, uDetail: { value: 2 }, uHaze: { value: 0 },
  };
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const material = new THREE.ShaderMaterial({
    name: 'ql-sky', uniforms: u, vertexShader: VERT, depthWrite: false, depthFunc: THREE.LessEqualDepth, fragmentShader: FRAG,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'sky';
  mesh.frustumCulled = false;
  mesh.renderOrder = 10000;                     // last of the solid things: only what is still empty gets shaded
  mesh.matrixAutoUpdate = false;
  const rotation = new THREE.Matrix4();
  mesh.onBeforeRender = (renderer, scene_, camera) => {
    rotation.extractRotation(camera.matrixWorld);
    u.uUnproject.value.multiplyMatrices(rotation, camera.projectionMatrixInverse);
    material.uniformsNeedUpdate = true;
  };
  scene.add(mesh);

  return {
    mesh,
    uniforms: u,
    /** look: what engine-env.js worked out. */
    apply(look) {
      u.uZenith.value.setRGB(...look.zenith); u.uMid.value.setRGB(...look.mid);
      u.uHorizon.value.setRGB(...look.horizon); u.uSunTint.value.setRGB(...look.sun);
      u.uSunDisc.value.fromArray(look.sunDisc); u.uMoonDir.value.fromArray(look.moonDir);
      u.uTwilight.value = look.twilight;
      u.uStars.value = look.stars;
      u.uClouds.value = look.clouds;
      u.uHaze.value = Math.min(Math.max((look.fogDensity - 0.009) / 0.025, 0), 1);       // thick air swallows the sky as well
      u.uSunPower.value = Math.min(look.sunPower * 0.85, 1.7);
      u.uMoon.value = look.night * look.night * (1 - Math.max(0, look.clouds - 0.6) * 2.2);
    },
    view(camera, height, detail) {
      u.uPixel.value = camera.fov * Math.PI / 180 / Math.max(height, 1);
      u.uDetail.value = detail;
    },
  };
}
