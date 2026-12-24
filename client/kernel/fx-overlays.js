// Beams between two points and words that float up, each kind in one draw call with a fixed pool.
import * as THREE from 'three';

const QUAD = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0];

/** A pool of instanced quads whose instances are a flat row of vec4 attributes. */
function pool({ scene, cap, names, vertexShader, fragmentShader, uniforms, name, order }) {
  const stride = names.length * 4, data = new Float32Array(cap * stride), buffer = new THREE.InstancedInterleavedBuffer(data, stride);
  buffer.setUsage(THREE.DynamicDrawUsage);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(QUAD), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  names.forEach((n, i) => geometry.setAttribute(n, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4)));
  geometry.instanceCount = cap;
  const material = new THREE.ShaderMaterial({
    name, vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(geometry, material), now = uniforms.uNow;
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  mesh.visible = false;
  scene.add(mesh);
  let head = 0, base = 0, lastDeath = 0;
  return {
    /** Fills the next instance. write(data, offset, birth) */
    put(t, life, write) {
      if (!mesh.visible) { base = t; lastDeath = 0; data.fill(0); }
      const slot = head;
      head = (head + 1) % cap;
      write(data, slot * stride, t - base);
      lastDeath = Math.max(lastDeath, t - base + life);
      buffer.needsUpdate = true;
      mesh.visible = true;
      return slot;
    },
    next: () => head,
    update(t) { now.value = t - base; if (now.value >= lastDeath) mesh.visible = false; },
  };
}

const BEAM_VERT = /* glsl */`
attribute vec4 bFrom, bTo, bTint;
uniform float uNow, uFogDensity;
varying vec3 vUse;
varying vec3 vTint;
void main() {
  float k = (uNow - bFrom.w) / max(bTo.w, 1e-3);
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  if (bTo.w <= 0.0 || k < 0.0 || k >= 1.0) return;
  vec3 along = bTo.xyz - bFrom.xyz, p = bFrom.xyz + along * (position.y * 0.5 + 0.5);
  vec3 side = normalize(cross(along, cameraPosition - p) + vec3(1e-5, 0.0, 0.0));
  p += side * position.x * bTint.w * 3.0;                         // three times as wide as the core, for the glow around it
  vUse = vec3(position.xy, k);
  vTint = bTint.rgb * exp(-pow(distance(cameraPosition, p) * uFogDensity, 1.35));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const BEAM_FRAG = /* glsl */`
varying vec3 vUse;
varying vec3 vTint;
void main() {
  float x = abs(vUse.x), fade = (1.0 - vUse.z) * (1.0 - vUse.z), core = smoothstep(0.34, 0.18, x), glow = (1.0 - x) * (1.0 - x);
  vec3 c = mix(vTint, vec3(max(max(vTint.r, vTint.g), vTint.b)), 0.45) * core * 3.4 + vTint * glow * 0.9;
  gl_FragColor = vec4(c * fade * smoothstep(1.0, 0.97, abs(vUse.y)), 0.0);
}`;

const COLS = 4, ROWS = 8, CELL_W = 256, CELL_H = 64;

const LABEL_VERT = /* glsl */`
attribute vec4 lAt, lTint, lForm;
uniform float uNow;
varying vec2 vMap;
varying vec4 vTint;
void main() {
  float age = uNow - lAt.w, k = age / max(lForm.x, 1e-3);
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  if (lForm.x <= 0.0 || k < 0.0 || k >= 1.0) return;
  vec3 p = lAt.xyz + vec3(0.0, lForm.y * (1.0 - (1.0 - k) * (1.0 - k)), 0.0);
  float dist = distance(cameraPosition, p), pop = 1.0 + 0.35 * exp(-age * 14.0) - 0.6 * exp(-age * 40.0);
  vec2 c = position.xy * vec2(${(CELL_W / CELL_H).toFixed(1)}, 1.0) * lForm.z * 0.5 * pop * max(min(1.0, dist / 3.5), dist / 11.0);      // never smaller than it is at 11 m, never larger than at 3.5 m
  float slot = lForm.w;
  vMap = (vec2(mod(slot, ${COLS}.0), floor(slot / ${COLS}.0)) + position.xy * vec2(0.5, -0.5) + 0.5) / vec2(${COLS}.0, ${ROWS}.0);
  vTint = vec4(lTint.rgb, smoothstep(1.0, 0.65, k) * smoothstep(90.0, 60.0, dist));
  vec4 view = viewMatrix * vec4(p, 1.0);
  view.xy += c;
  gl_Position = projectionMatrix * view;
}`;
const LABEL_FRAG = /* glsl */`
varying vec2 vMap;
varying vec4 vTint;
uniform sampler2D uText;
void main() {
  vec4 t = texture2D(uText, vMap);                                // red: the letters, alpha: letters and their dark rim
  float a = t.a * vTint.a;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vTint.rgb * t.r * vTint.a * 1.15 + vec3(0.006, 0.006, 0.014) * (a - t.r * vTint.a), a);
}`;

export function createBeams({ scene, uniforms }) {
  const beams = pool({
    scene, cap: 96, name: 'ql-beams', order: 905, names: ['bFrom', 'bTo', 'bTint'], vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG,
    uniforms: { uNow: { value: 0 }, uFogDensity: uniforms.uFogDensity },
  });
  return {
    update: beams.update,
    add(t, a, b, color, seconds, width) {
      beams.put(t, seconds, (d, o, birth) => {
        d[o] = a[0]; d[o + 1] = a[1]; d[o + 2] = a[2]; d[o + 3] = birth;
        d[o + 4] = b[0]; d[o + 5] = b[1]; d[o + 6] = b[2]; d[o + 7] = seconds;
        d[o + 8] = color.r; d[o + 9] = color.g; d[o + 10] = color.b; d[o + 11] = width;
      });
    },
  };
}

export function createLabels({ scene, renderer }) {
  const cap = COLS * ROWS, brush = document.createElement('canvas'), slots = new Array(cap).fill(null);
  brush.width = CELL_W;
  brush.height = CELL_H;
  const pen = brush.getContext('2d', { willReadFrequently: true }), stamp = new THREE.CanvasTexture(brush);
  const sheet = new THREE.DataTexture(new Uint8Array(COLS * CELL_W * ROWS * CELL_H * 4), COLS * CELL_W, ROWS * CELL_H);
  for (const t of [stamp, sheet]) { t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.flipY = false; t.premultiplyAlpha = false; }
  sheet.needsUpdate = true;
  document.fonts?.load(`700 44px "Barlow Condensed"`).catch(() => {});             // without it the first words use the system font
  renderer.domElement.addEventListener('webglcontextrestored', () => slots.fill(null));      // the sheet comes back empty
  const corner = new THREE.Vector2();
  const labels = pool({
    scene, cap, name: 'ql-labels', order: 910, names: ['lAt', 'lTint', 'lForm'], vertexShader: LABEL_VERT, fragmentShader: LABEL_FRAG,
    uniforms: { uNow: { value: 0 }, uText: { value: sheet } },
  });

  /** Writes a text into the cell of a slot, only when it is not already there. */
  function write(slot, text) {
    if (slots[slot] === text) return;
    slots[slot] = text;
    pen.clearRect(0, 0, CELL_W, CELL_H);
    pen.font = '700 44px "Barlow Condensed", "Arial Narrow", sans-serif';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.lineJoin = 'round';
    pen.lineWidth = 9;
    pen.strokeStyle = '#000';
    pen.fillStyle = '#fff';
    pen.strokeText(text, CELL_W / 2, CELL_H / 2 + 2, CELL_W - 14);
    pen.fillText(text, CELL_W / 2, CELL_H / 2 + 2, CELL_W - 14);
    stamp.needsUpdate = true;
    renderer.copyTextureToTexture(stamp, sheet, null, corner.set((slot % COLS) * CELL_W, Math.floor(slot / COLS) * CELL_H));
  }

  return {
    update: labels.update,
    add(t, text, at, color, seconds, rise, size) {
      const slot = labels.next();
      write(slot, text);
      labels.put(t, seconds, (d, o, birth) => {
        d[o] = at[0]; d[o + 1] = at[1]; d[o + 2] = at[2]; d[o + 3] = birth;
        d[o + 4] = color.r; d[o + 5] = color.g; d[o + 6] = color.b; d[o + 7] = 1;
        d[o + 8] = seconds; d[o + 9] = rise; d[o + 10] = size; d[o + 11] = slot;
      });
    },
  };
}
