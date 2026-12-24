// The northern light: three folded curtains that hang around the eye, one mesh, one draw call, light that only adds itself to the sky. The folds are real
// geometry, so where a curtain turns back on itself it burns brighter, as the true one does. Owner: W02.4.
import { DRAW } from '../../shared/messages.js';
import { WEST, blend } from '../../shared/shows.js';

const CURTAINS = 3, COLUMNS = 240, NOISE = 128;

const VERT = /* glsl */`
uniform float uNow, uWest;
varying vec3 vAt;       // along, up, curtain
void main() {
  float u = position.x, v = position.y, l = position.z, w = uNow * 0.055;
  float fold = sin(u * 9.0 + w + l * 2.1) * 0.9 + sin(u * 26.0 - w * 1.9 + l * 4.0) * 0.42 + sin(u * 47.0 + w * 2.6 + l) * 0.16;
  float a = uWest + (u - 0.5) * (4.3 - l * 0.5) + fold * 0.13 + (l - 1.0) * 0.35;
  float far = 940.0 - l * 170.0, r = far * (1.0 + 0.16 * sin(u * 15.0 + w * 1.6 + l * 3.0) + 0.05 * cos(u * 38.0 - w * 2.4));
  float low = far * (0.23 + 0.09 * l + 0.05 * sin(u * 8.0 + l * 3.0 + w * 1.3)), tall = far * (0.56 + 0.14 * sin(u * 12.0 + w * 1.4 + l));
  vec3 p = cameraPosition + vec3(cos(a) * r, low + v * tall, sin(a) * r);
  vAt = vec3(u, v, l);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const FRAG = /* glsl */`
uniform sampler2D uNoise;
uniform vec3 uTones[4], uTop;
uniform float uNow, uLevel, uUnroll;
varying vec3 vAt;
void main() {
  float u = vAt.x, v = vAt.y, l = vAt.z, off = abs(u - 0.5) * 2.0;
  float wide = texture2D(uNoise, vec2(u * 2.3 + l * 0.37 + uNow * 0.004, uNow * 0.006 + l * 0.2)).r;
  float rays = texture2D(uNoise, vec2(u * 17.0 - uNow * 0.012, l * 0.31 + uNow * 0.011)).r * 0.65 + texture2D(uNoise, vec2(u * 43.0 + uNow * 0.02, 0.6 + uNow * 0.017)).r * 0.35;
  float shine = smoothstep(0.22, 0.72, wide) * (0.28 + 1.5 * smoothstep(0.3, 0.8, rays));
  float body = smoothstep(0.0, 0.045, v) * exp(-v / (0.16 + 0.42 * rays)) * (1.0 - smoothstep(0.7, 1.0, v)), hem = exp(-pow((v - 0.035) / 0.03, 2.0)) * 0.55;
  float here = smoothstep(uUnroll, uUnroll - 0.22, off + (rays - 0.5) * 0.12) * (1.0 - smoothstep(0.82, 1.0, off));
  float s = fract(u * 1.6 + l * 0.27 + wide * 0.35 + uNow * 0.003) * 4.0, i = floor(s), f = smoothstep(0.0, 1.0, s - i);
  vec3 a = i < 0.5 ? uTones[0] : i < 1.5 ? uTones[1] : i < 2.5 ? uTones[2] : uTones[3], b = i < 0.5 ? uTones[1] : i < 1.5 ? uTones[2] : i < 2.5 ? uTones[3] : uTones[0];
  vec3 c = mix(mix(a, b, f), uTop, smoothstep(0.08, 0.6, v));
  gl_FragColor = vec4(c * (body + hem) * shine * here * uLevel * (1.15 - 0.22 * l), 0.0);
}`;

/** Soft noise that repeats, from a few random numbers. */
function clouds(THREE) {
  const data = new Uint8Array(NOISE * NOISE), grid = Float32Array.from({ length: 4096 }, (_, i) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); });
  const soft = t => t * t * (3 - 2 * t);
  for (let y = 0; y < NOISE; y++) for (let x = 0; x < NOISE; x++) {
    let sum = 0, all = 0;
    for (const [cells, amp] of [[8, 0.6], [16, 0.3], [32, 0.1]]) {
      const p = x / NOISE * cells, q = y / NOISE * cells, i = Math.floor(p), j = Math.floor(q), u = soft(p - i), v = soft(q - j), at = (a, b) => grid[((b % cells) * 64 + (a % cells) + cells * 7) & 4095];
      sum += amp * ((at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v);
      all += amp;
    }
    data[y * NOISE + x] = sum / all * 255;
  }
  const t = new THREE.DataTexture(data, NOISE, NOISE, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

export function createAurora(app, a) {
  const { THREE } = app.engine;
  let mesh = null, off = null;

  /** Made when the first one is seen: most evenings have none. */
  function make() {
    const at = [], index = [];
    for (let l = CURTAINS - 1; l >= 0; l--) for (let i = 0; i <= COLUMNS; i++) {
      const o = at.length / 3;
      at.push(i / COLUMNS, 0, l, i / COLUMNS, 1, l);
      if (i < COLUMNS) index.push(o, o + 1, o + 3, o, o + 3, o + 2);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    geometry.setIndex(index);
    mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      name: 'atmos-aurora', vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { uNoise: { value: clouds(THREE) }, uNow: { value: 0 }, uWest: { value: WEST }, uLevel: { value: 0 }, uUnroll: { value: 0 }, uTop: { value: new THREE.Color() }, uTones: { value: [0, 1, 2, 3].map(() => new THREE.Color()) } },
    }));
    Object.assign(mesh, { name: 'atmos-aurora', frustumCulled: false, renderOrder: DRAW.aurora, visible: false });
    off = a.add(mesh);
  }

  return {
    /** Dyes it. grand: all the colours of the four quarters instead of one. */
    dye(color, grand) {
      if (!mesh) make();
      const u = mesh.material.uniforms;
      (grand ? ['#ffd27a', '#ff4f7b', '#38d6c4', '#ff7a3d'] : [color, blend(color, '#fff2cf', 0.28), color, blend(color, '#6a5cff', 0.3)]).forEach((c, i) => u.uTones.value[i].set(c));
      u.uTop.value.set(grand ? '#6a5cd8' : blend(color, '#5a48e0', 0.62));
    },
    /** In every frame. level 0..1, unroll 0..1: how far it has opened from the west to both sides, t: seconds since it began, the same on every screen. */
    draw(level, unroll, t) {
      if (!mesh) return;
      mesh.visible = level > 0.002;
      const u = mesh.material.uniforms;
      u.uLevel.value = level;
      u.uUnroll.value = unroll;
      u.uNow.value = t;
    },
    /** Gives everything back to the graphics card until the next one. */
    end() {
      if (!mesh) return;
      mesh.material.uniforms.uNoise.value.dispose();
      off();
      mesh = off = null;
    },
  };
}
