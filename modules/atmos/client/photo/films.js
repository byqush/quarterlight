// What stands between the world and the picture: depth of field and exposure in linear light, the film in display colours, and small pictures of every film.
// All of it exists only while photo mode is on, and each pass only while it changes something.

const STRIP = { w: 112, h: 63 };             // one small picture
const TAPS = 32;                             // looks into the circle around a point

/**
 * mono: how much of the colour goes, weights: what grey is made of. power, gain, lift: per channel. bend: contrast, below 0 flatter. sat: colour.
 * dark, light: a tint for shadows and lights. grain, shade (darker corners), cells: height of a pixel of the old monitor, as a part of the picture.
 */
const PLAIN = { mono: 0, weights: [0.3, 0.59, 0.11], power: [1, 1, 1], gain: [1, 1, 1], lift: [0, 0, 0], bend: 0, sat: 1, dark: [0, 0, 0], light: [0, 0, 0], grain: 0, shade: 0, cells: 0 };
export const FILMS = [
  { id: 'none', title: 'No film', line: 'As it is' },
  { id: 'sodium', title: 'Sodium', line: 'Street lamps and violet shadows', gain: [1.07, 0.98, 0.84], lift: [0.03, 0.012, 0.05], bend: 0.28, sat: 1.12, dark: [0.012, -0.01, 0.045], light: [0.05, 0.015, -0.05], grain: 0.035, shade: 0.22 },
  { id: 'postcard', title: 'Postcard', line: 'Left in a sunny window for years', power: [0.86, 0.9, 0.94], gain: [0.97, 0.94, 0.85], lift: [0.105, 0.085, 0.085], bend: -0.16, sat: 0.82, light: [0.03, 0.012, -0.035], grain: 0.03, shade: 0.06 },
  { id: 'matinee', title: 'Matinee', line: 'Teal in the dark, amber in the light', bend: 0.42, sat: 1.05, dark: [-0.035, 0.02, 0.05], light: [0.07, 0.012, -0.065], grain: 0.025, shade: 0.3 },
  { id: 'night-bus', title: 'Night bus', line: 'Long past its date, green at the edges', power: [1.04, 0.9, 1.02], gain: [0.93, 1.02, 0.86], lift: [0.015, 0.05, 0.03], bend: 0.12, sat: 0.72, dark: [-0.01, 0.02, 0], grain: 0.1, shade: 0.34 },
  { id: 'silver', title: 'Silver', line: 'Black, white and a little patience', mono: 1, weights: [0.42, 0.46, 0.12], power: [0.92, 0.92, 0.92], gain: [1.03, 1.02, 0.99], lift: [0.014, 0.013, 0.018], bend: 0.5, grain: 0.075, shade: 0.24 },
  { id: 'monitor', title: 'Monitor', line: 'As the cabinet would show it', power: [0.88, 0.88, 0.88], bend: 0.2, sat: 1.35, shade: 0.3, cells: 1 / 180 },
].map(f => ({ ...PLAIN, ...f }));
export const filmOf = id => FILMS.find(f => f.id === id) ?? FILMS[0];

/** How far out of focus something is, -1 (near) .. 1 (far), at d metres when f metres are sharp. The shader has the same line. A long lens blurs more, a sharp point far away less. */
export const reachOf = (blur, focus, fov) => blur * 1.25 / (1 + focus / 16) * Math.min(1.7, Math.max(0.55, 58 / fov));
export const blurAt = (d, focus, reach) => Math.min(1, Math.max(-1, (1 - focus / d) * reach));

const FOCUS = /* glsl */`
uniform float uNear, uFar, uFocus, uReach;
float blurOf(float z) {
  float d = uNear * uFar / (uFar - z * (uFar - uNear));
  return clamp((1.0 - uFocus / d) * uReach, -1.0, 1.0);
}`;

// Half the size, with the blur of every point beside its colour. Of four depths the nearest counts, or thin things in front would get a sharp rim.
const HALVE = /* glsl */`
varying vec2 vUv;
uniform sampler2D tInput, tDepth;
uniform vec2 uTexel;
${FOCUS}
void main() {
  vec2 o = uTexel * 0.5;
  float z = min(min(texture2D(tDepth, vUv - o).r, texture2D(tDepth, vUv + o).r), min(texture2D(tDepth, vUv + vec2(o.x, -o.y)).r, texture2D(tDepth, vUv + vec2(-o.x, o.y)).r));
  gl_FragColor = vec4(min(texture2D(tInput, vUv).rgb, 14.0), blurOf(z));
}`;

// A disc of looks around every point. Something behind it may not spill over it further than it is blurred itself; something in front may.
const GATHER = /* glsl */`
varying vec2 vUv;
uniform sampler2D tInput;
uniform vec2 uRadius;
void main() {
  vec4 mid = texture2D(tInput, vUv);
  float own = abs(mid.a), near = 0.0, total = 1.0;
  vec3 sum = mid.rgb;
  for (int i = 0; i < ${TAPS}; i++) {
    float r = sqrt((float(i) + 0.5) / ${TAPS}.0), t = float(i) * 2.399963;
    vec4 s = texture2D(tInput, vUv + vec2(cos(t), sin(t)) * r * uRadius);
    float c = abs(s.a);
    if (s.a > mid.a) c = min(c, own * 2.0);
    float w = smoothstep(r - 0.14, r + 0.14, c);
    sum += mix(sum / total, s.rgb, w);
    total += 1.0;
    near += s.a < -0.03 ? w : 0.0;
  }
  gl_FragColor = vec4(sum / total, clamp(near / ${TAPS}.0 * 2.2, 0.0, 1.0));
}`;

const SHARPEN = /* glsl */`
varying vec2 vUv;
uniform sampler2D tInput, tDepth, tSoft;
uniform vec2 uSoft;
${FOCUS}
void main() {
  vec4 soft = (texture2D(tSoft, vUv + vec2(uSoft.x, uSoft.y * 0.4)) + texture2D(tSoft, vUv - vec2(uSoft.x, uSoft.y * 0.4))
    + texture2D(tSoft, vUv + vec2(-uSoft.x * 0.4, uSoft.y)) + texture2D(tSoft, vUv - vec2(-uSoft.x * 0.4, uSoft.y))) * 0.25;
  float own = abs(blurOf(texture2D(tDepth, vUv).r));
  gl_FragColor = vec4(mix(texture2D(tInput, vUv).rgb, soft.rgb, max(smoothstep(0.035, 0.2, own), soft.a)), 1.0);
}`;

const LIGHT = /* glsl */`
uniform float uGain;
void main() { gl_FragColor = vec4(vec3(uGain), 1.0); }`;

const FILM = /* glsl */`
varying vec2 vUv;
uniform sampler2D tInput;
uniform vec3 uWeights, uPower, uGain, uLift, uDark, uLight;
uniform float uMono, uBend, uSat, uGrain, uShade, uCells, uAspect, uMoment, uLines;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec2 uv = vUv, p = vUv - 0.5;
  if (uCells > 0.0) {                                                        // the bent glass of a cabinet, and one dot of light for every cell
    uv = 0.5 + p * (1.0 + dot(p, p) * 0.07);
    vec2 cell = vec2(uCells / uAspect, uCells);
    uv = (floor(uv / cell) + 0.5) * cell;
  }
  vec3 c = clamp(texture2D(tInput, uv).rgb, 0.0, 1.0);
  c = mix(c, vec3(dot(c, uWeights)), uMono);
  c = pow(c, uPower) * uGain;
  c = c + uLift * (1.0 - c);
  c = uBend >= 0.0 ? mix(c, c * c * (3.0 - 2.0 * c), uBend) : mix(c, vec3(0.5), -uBend);
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(vec3(l), c, uSat) + uDark * (1.0 - l) * (1.0 - l) * smoothstep(0.0, 0.12, l + 0.04) + uLight * l * (2.0 - l);
  if (uCells > 0.0) {
    float levels = 7.0, dither = (hash(floor(vUv / vec2(uCells / uAspect, uCells))) - 0.5) * 0.55;
    c = floor(c * levels + 0.5 + dither) / levels;
    vec2 at = fract((0.5 + p * (1.0 + dot(p, p) * 0.07)) / vec2(uCells / uAspect, uCells)) - 0.5;
    if (uLines > 0.5) c *= 1.18 - 1.5 * at.y * at.y - 0.45 * at.x * at.x;
    vec2 rim = abs(0.5 + p * (1.0 + dot(p, p) * 0.07) - 0.5);
    c *= 1.0 - smoothstep(0.494, 0.5, max(rim.x, rim.y));
  }
  float grain = hash(gl_FragCoord.xy + uMoment * 61.7) + hash(gl_FragCoord.yx + uMoment * 23.1) - 1.0;
  c += grain * uGrain * (1.0 - 0.65 * l);
  c *= 1.0 - uShade * smoothstep(0.3, 0.95, length(p * vec2(mix(1.0, uAspect, 0.5), 1.0)));
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

const value = v => ({ value: v });

/**
 * lens: { blur 0..1, focus metres, light in stops, film id }, read in every frame. calm(): grain that stands still.
 * Returns { strip(): asks for new small pictures, end() }. pictures(id, ImageData) brings them.
 */
export function createFilms(app, lens, { calm, pictures }) {
  const { engine } = app, { THREE, camera } = engine, made = [], targets = [];
  let halve, gather, sharpen, light, film, half, soft, asked = false, reading = false, over = false;

  const material = (ctx, uniforms, shader, extra) => { const m = ctx.material(uniforms, shader, extra); made.push(m); return m; };
  function target(w, h, type) {
    const t = new THREE.WebGLRenderTarget(w, h, { type, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false, stencilBuffer: false });
    targets.push(t);
    return t;
  }

  // ── what is sharp ───────────────────────────────────────────────────────
  function blurred(ctx) {
    const focus = () => ({ uNear: value(0.1), uFar: value(1000), uFocus: value(8), uReach: value(0) });
    if (!halve) {
      halve = material(ctx, { tInput: value(null), tDepth: value(null), uTexel: value(new THREE.Vector2()), ...focus() }, HALVE);
      gather = material(ctx, { tInput: value(null), uRadius: value(new THREE.Vector2()) }, GATHER);
      sharpen = material(ctx, { tInput: value(null), tDepth: value(null), tSoft: value(null), uSoft: value(new THREE.Vector2()), ...focus() }, SHARPEN);
      half = target(4, 4, THREE.HalfFloatType);
      soft = target(4, 4, THREE.HalfFloatType);
    }
    const w = Math.max(1, ctx.width >> 1), h = Math.max(1, ctx.height >> 1), reach = reachOf(lens.blur, lens.focus, camera.fov);
    if (half.width !== w || half.height !== h) { half.setSize(w, h); soft.setSize(w, h); }
    for (const { uniforms: u } of [halve, sharpen]) { u.uNear.value = camera.near; u.uFar.value = camera.far; u.uFocus.value = lens.focus; u.uReach.value = reach; }
    halve.uniforms.tInput.value = ctx.input; halve.uniforms.tDepth.value = ctx.depth; halve.uniforms.uTexel.value.set(1 / ctx.width, 1 / ctx.height);
    ctx.draw(halve, half);
    gather.uniforms.tInput.value = half.texture; gather.uniforms.uRadius.value.set(0.024 * h / w, 0.024);
    ctx.draw(gather, soft);
    sharpen.uniforms.tSoft.value = soft.texture; sharpen.uniforms.uSoft.value.set(0.75 / w, 0.75 / h);
    ctx.apply(sharpen);
  }

  function exposed(ctx) {
    light ??= material(ctx, { uGain: value(1) }, LIGHT, { blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, transparent: true });
    light.uniforms.uGain.value = 2 ** lens.light;
    ctx.blend(light);
  }

  // ── the film ────────────────────────────────────────────────────────────
  function load(ctx, f) {
    film ??= material(ctx, {
      tInput: value(null), uWeights: value(new THREE.Vector3()), uPower: value(new THREE.Vector3()), uGain: value(new THREE.Vector3()), uLift: value(new THREE.Vector3()), uDark: value(new THREE.Vector3()), uLight: value(new THREE.Vector3()),
      uMono: value(0), uBend: value(0), uSat: value(1), uGrain: value(0), uShade: value(0), uCells: value(0), uAspect: value(1.7), uMoment: value(0), uLines: value(1),
    }, FILM);
    const u = film.uniforms;
    u.uWeights.value.fromArray(f.weights); u.uPower.value.fromArray(f.power); u.uGain.value.fromArray(f.gain);
    u.uLift.value.fromArray(f.lift); u.uDark.value.fromArray(f.dark); u.uLight.value.fromArray(f.light);
    u.uMono.value = f.mono; u.uBend.value = f.bend; u.uSat.value = f.sat; u.uGrain.value = f.grain; u.uShade.value = f.shade; u.uCells.value = f.cells;
    u.uAspect.value = ctx.width / ctx.height; u.uLines.value = 1;
    u.uMoment.value = calm() ? 0 : Math.floor(ctx.time * 14) % 60;                 // grain moves like frames of a film, not like static
    return film;
  }
  const offs = [
    engine.pass({ id: 'atmos.photo.focus', order: 40, enabled: () => lens.blur > 0.005, render: blurred }),
    engine.pass({ id: 'atmos.photo.light', order: 60, enabled: () => lens.light !== 0, render: exposed }),
    engine.pass({ id: 'atmos.photo.strip', order: 240, enabled: () => asked && !reading, render: develop }),
    engine.pass({ id: 'atmos.photo.film', order: 250, enabled: () => lens.film !== 'none', render(ctx) { ctx.apply(load(ctx, filmOf(lens.film))); } }),
  ];

  // ── a small picture of what is in front of the lens on every film ───────
  let strip = null;
  function develop(ctx) {
    asked = false;
    strip ??= target(STRIP.w, STRIP.h * FILMS.length, THREE.UnsignedByteType);
    const all = strip.viewport.clone();
    FILMS.forEach((f, i) => {
      load(ctx, f);
      film.uniforms.tInput.value = ctx.input;
      if (f.cells) { film.uniforms.uCells.value = 1 / 26; film.uniforms.uLines.value = 0; }     // so small, the real cells could not be seen
      strip.viewport.set(0, i * STRIP.h, STRIP.w, STRIP.h);
      ctx.draw(film, strip);
    });
    strip.viewport.copy(all);
    const bytes = new Uint8Array(STRIP.w * STRIP.h * FILMS.length * 4);
    reading = true;
    ctx.renderer.readRenderTargetPixelsAsync(strip, 0, 0, STRIP.w, STRIP.h * FILMS.length, bytes)
      .then(() => { if (!over) FILMS.forEach((f, i) => pictures(f.id, turned(bytes, i))); }, err => app.log.warn('The small pictures of the films did not come out', err))
      .finally(() => { reading = false; if (over) free(); });
  }
  /** Pictures from the graphics card stand on their head. */
  function turned(bytes, i) {
    const row = STRIP.w * 4, out = new ImageData(STRIP.w, STRIP.h);
    for (let y = 0; y < STRIP.h; y++) { const from = (i * STRIP.h + STRIP.h - 1 - y) * row; out.data.set(bytes.subarray(from, from + row), y * row); }
    for (let k = 3; k < out.data.length; k += 4) out.data[k] = 255;
    return out;
  }

  function free() { for (const m of made) m.dispose(); for (const t of targets) t.dispose(); }
  return {
    strip() { asked = true; },
    end() { over = true; for (const off of offs) off(); if (!reading) free(); },
  };
}
export const STRIP_SIZE = STRIP;
