// The world seen from below the surface: a pass over the finished picture that lets the liquid swallow what is far away, lets daylight fall in in
// slow shafts and draws its net on the ground, and a cloud of motes around the eye. Every pixel decides for itself on which side of the surface it
// is, so an eye right at the waterline sees both halves.
//
// The sound needs nothing from here: the kernel closes its filter under water and opens it again (audio-space.js, sink).
import { ORDER } from '../../../../shared/constants.js';
import { modeOf, prepare } from './sheet.js';

const PASS_ORDER = 80;                       // after everything that belongs to the solid world, before the bloom at 100
const NEAR = 0.14;                           // metres above the surface at which the lower edge of the picture may already be under it
const SURFACE = 0.875;
const MOTES = 420, BOX = 9;                  // how many, and the edge of the cube around the eye in which they drift

/** What the eye is in. num 0: nothing. surface: height of the top of the liquid above this point. lid: something solid lies on it. */
export function liquidAt(world, x, y, z, out = {}) {
  out.num = 0; out.surface = 0; out.lid = false;
  const cx = Math.floor(x), cz = Math.floor(z), { liquid, solid } = world.info;
  let cy = Math.floor(y);
  const num = world.get(cx, cy, cz) & 1023;
  if (num === 0 || liquid[num] !== 1) return out;
  while (liquid[world.get(cx, cy + 1, cz) & 1023] === 1) cy++;
  out.lid = solid[world.get(cx, cy + 1, cz) & 1023] === 1;
  const surface = cy + (out.lid ? 1 : SURFACE);
  if (y >= surface) return out;
  out.num = num; out.surface = surface;
  return out;
}

/**
 * How a liquid looks from inside, from the colours of its block (linear light, 0..1).
 * fade: how much of each colour is lost per metre. cloud: the colour it has where one sees no ground any more.
 */
export function depthsOf(def, color, color2) {
  const mode = modeOf(def), thick = 0.17 * (1 + Math.max(0, (def.opacity ?? 1) - 0.84) * 14);
  if (mode === 1) return { mode, fade: [2.1, 2.6, 3.4], cloud: [color2[0], color2[1] * 0.8, color2[2] * 0.5] };
  return {
    mode,
    fade: color2.map(c => thick * (0.32 - Math.log(Math.max(c, 0.03)))),
    cloud: color.map((c, i) => c * 0.42 + color2[i] * 0.05),
  };
}

const VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAG = /* glsl */`
varying vec2 vUv;
uniform sampler2D tInput, tDepth, uPaint;
uniform vec2 uTexel, uLens;                   // uLens: near and far end of the camera
uniform vec3 uEye, uRight, uUp, uAhead;       // the last three span the picture one metre in front of the eye
uniform float uSurface, uTime, uWobble, uSky, uLit, uNight;
uniform int uSteps, uMode;
uniform vec3 uFade, uCloud, uGlow, uSunDir, uSunColor, uSkyLight;

float net(vec2 at, float t) { return min(texture2D(uPaint, at * 0.11 + vec2(t * 0.012, t * 0.007)).a, texture2D(uPaint, at.yx * 0.148 - vec2(t * 0.009, -t * 0.013)).a); }

void main() {
  vec2 q = vUv * 2.0 - 1.0;
  vec3 ray = uAhead + uRight * q.x + uUp * q.y;
  float over = uEye.y + ray.y * uLens.x - uSurface, line = over / (length(uUp) * uLens.x * uTexel.y * 2.0);      // the second one in pixels
  if (over > 0.0) {
    vec3 c = texture2D(tInput, vUv).rgb;
    gl_FragColor = vec4(c * (1.0 - 0.45 * (1.0 - smoothstep(0.0, 7.0, line))), 1.0);                          // the water climbs up the glass a little
    return;
  }
  // The picture sways, but never across the waterline.
  vec2 sway = vec2(sin(q.y * 9.0 + uTime * 1.3) + 0.5 * sin(q.y * 21.0 - uTime * 1.9), cos(q.x * 8.0 + uTime * 1.1)) * 0.0022 * uWobble * smoothstep(0.0, 60.0, -line);
  vec2 uv = clamp(vUv + sway, uTexel, 1.0 - uTexel);
  vec3 color = texture2D(tInput, uv).rgb;
  float z = texture2D(tDepth, uv).r, depth = uLens.x * uLens.y / (uLens.y - z * (uLens.y - uLens.x)), stretch = length(ray);
  vec3 dir = ray / stretch;
  float far = depth * stretch, top = dir.y > 1e-4 ? (uSurface - uEye.y) / dir.y : 1e4;
  bool ground = far < top;
  float way = min(far, top);

  vec3 sun = normalize(vec3(uSunDir.x, max(uSunDir.y, 0.45), uSunDir.z));                                   // light bends towards the vertical when it enters
  vec3 day = (uSkyLight * 0.7 + uSunColor * 0.45 * smoothstep(-0.05, 0.4, uSunDir.y)) * uSky * mix(1.0, 0.8, uNight);
  if (ground && uMode != 1) {
    vec3 hit = uEye + dir * way;
    float under = uSurface - hit.y;
    float web = net(hit.xz + sun.xz / sun.y * under, uTime) * exp(-under * 0.16);
    color *= 0.8 + web * 2.6 * uSky;
  }

  vec3 left = exp(-uFade * way);
  float up = dir.y * 0.5 + 0.5;
  vec3 cloud = uCloud * (day * mix(0.25, 1.5, up * up) * exp(-(uSurface - uEye.y) * 0.05) + uLit) + uGlow;
  if (uMode == 1) {                                                                                          // nothing but heat, slowly turning
    float crust = texture2D(uPaint, q * vec2(0.34, 0.2) + dir.xz * 0.2 + vec2(uTime * 0.006, uTime * 0.01)).b, veins = net(q * 2.2 + dir.xz * 3.0, uTime * 0.8);
    cloud = uGlow * (0.42 + crust * 0.5 + veins * 1.1);
  }
  color = color * left + cloud * (1.0 - left);

  if (uSteps > 0) {
    // Shafts: along the way of the eye, how much light the waves above let through.
    float reach = min(way, 15.0), hop = reach / float(uSteps), sum = 0.0;
    for (int i = 0; i < 10; i++) {
      if (i >= uSteps) break;
      float d = (float(i) + 0.5) * hop;
      vec3 p = uEye + dir * d;
      float under = uSurface - p.y;
      float beam = texture2DLodEXT(uPaint, (p.xz + sun.xz / sun.y * under) * 0.052 + uTime * vec2(0.0045, 0.003), 3.0).a;     // a soft copy: sharp ones break into dots
      sum += beam * beam * 1.6 * exp(-under * 0.09 - d * 0.1);
    }
    color += (day * 0.7 + 0.02 * uSky) * mix(uCloud, vec3(0.3, 0.7, 0.66), 0.3) * sum * hop * 0.42;
  }
  else if (uMode != 1) color += (day * 0.7 + 0.02 * uSky) * mix(uCloud, vec3(0.3, 0.7, 0.66), 0.3) * (1.0 - exp(-min(way, 15.0) * 0.1)) * exp(-(uSurface - uEye.y) * 0.09) * 0.55;      // without shafts their light all the same
  float skin = 1.0 - smoothstep(0.0, 3.0, -line);
  color += day * skin * 0.35;                                                                                // the bright rim of the waterline
  gl_FragColor = vec4(color, 1.0);
}`;

const MOTE_VERT = /* glsl */`
uniform vec3 uEye;
uniform float uTime, uSurface, uPixels, uDrift;
varying float vShow;
void main() {
  vec3 seed = position, slow = vec3(sin(uTime * 0.13 + seed.y * 40.0), 0.35 * sin(uTime * 0.21 + seed.x * 50.0) - uTime * 0.05, cos(uTime * 0.11 + seed.z * 60.0)) * uDrift;
  vec3 p = mod(seed * ${BOX.toFixed(1)} + slow - uEye, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)};         // the cube travels with the eye, the motes stay where they are
  float d = length(p);
  vShow = smoothstep(0.35, 0.9, d) * (1.0 - smoothstep(${(BOX * 0.3).toFixed(1)}, ${(BOX / 2).toFixed(1)}, d)) * step(uEye.y + p.y, uSurface - 0.05) * (0.35 + 0.65 * fract(seed.x * 91.0));
  gl_Position = vShow > 0.02 ? projectionMatrix * viewMatrix * vec4(uEye + p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = clamp(uPixels * (0.012 + 0.02 * fract(seed.y * 77.0)) * sqrt(vShow) / max(d, 0.3), 1.0, 7.0);
}`;
// Solid specks, so that they stand in the depth of the picture and the pass takes them for as near as they are.
const MOTE_FRAG = /* glsl */`
uniform vec3 uTint;
varying float vShow;
void main() {
  if (length(gl_PointCoord * 2.0 - 1.0) > 1.0) discard;
  gl_FragColor = vec4(uTint * (0.4 + 0.6 * vShow), 1.0);
}`;

export function createBelow(app, a, sheet) {
  const { engine, voxels } = app, { THREE, camera, uniforms: u } = engine, { bus } = app;
  const here = {}, light = [0, 0, 0, 1], axis = new THREE.Vector3(), tints = new Map(), vec = () => ({ value: new THREE.Vector3() });
  let on = false, material = null, motes = null, dropMotes = null, asked = false, now = null;

  const uniforms = {
    tInput: { value: null }, tDepth: { value: null }, uPaint: { value: null }, uTexel: { value: new THREE.Vector2() }, uLens: { value: new THREE.Vector2() },
    uEye: vec(), uRight: vec(), uUp: vec(), uAhead: vec(), uSurface: { value: 0 }, uTime: u.uTime, uNight: u.uNight, uWobble: { value: 1 }, uSky: { value: 1 }, uLit: { value: 0 },
    uSteps: { value: 6 }, uMode: { value: 0 }, uFade: vec(), uCloud: vec(), uGlow: vec(), uSunDir: u.uSunDir, uSunColor: u.uSunColor, uSkyLight: u.uSkyLight,
  };

  function make() {
    if (material) return;
    uniforms.uPaint.value = sheet.paint;
    material = new THREE.ShaderMaterial({ name: 'atmos-below', uniforms, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false });
  }
  /** As soon as there is water somewhere near, long before anybody dives. */
  function getReady() {
    asked = true;
    make();
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(), material);
    prepare(engine, plate).then(() => plate.geometry.dispose());
  }

  function cloudOfMotes() {
    if (motes) return;
    const seeds = new Float32Array(MOTES * 3);
    for (let i = 0; i < MOTES; i++) { seeds[i * 3] = i * 0.8191725134 % 1; seeds[i * 3 + 1] = i * 0.6710436067 % 1; seeds[i * 3 + 2] = i * 0.5497004779 % 1; }      // evenly spread without a pattern
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
    motes = new THREE.Points(geometry, new THREE.ShaderMaterial({
      name: 'atmos-motes', vertexShader: MOTE_VERT, fragmentShader: MOTE_FRAG,
      uniforms: { uEye: uniforms.uEye, uTime: u.uTime, uSurface: uniforms.uSurface, uPixels: { value: 900 }, uDrift: { value: 1 }, uTint: { value: new THREE.Color() } },
    }));
    motes.name = 'atmos motes';
    motes.frustumCulled = false; motes.raycast = () => {};
    dropMotes = a.add(motes);
  }

  function looksOf(num) {
    let l = tints.get(num);
    if (l) return l;
    const def = voxels.info.defs[num], c = new THREE.Color(), rgb = hex => c.set(hex).toArray();
    l = depthsOf(def, rgb(def.color), rgb(def.color2 ?? def.color));
    l.tone = rgb(def.color2 ?? def.color);
    l.shine = l.mode === 0 ? [0, 0, 0] : rgb(def.color2 ?? def.color).map((v, i) => v * (l.mode === 1 ? [1.5, 1.1, 0.8][i] : 0.22 * def.glow));
    tints.set(num, l);
    return l;
  }

  function surface() {
    on = false; now = null;
    if (motes) motes.visible = false;
  }

  function dive(p) {
    const l = looksOf(here.num), calm = a.calm(), v = uniforms;
    if (!on) { on = true; make(); cloudOfMotes(); }
    if (now !== here.num) { now = here.num; v.uFade.value.fromArray(l.fade); v.uCloud.value.fromArray(l.cloud); v.uGlow.value.fromArray(l.shine); v.uMode.value = l.mode; }
    v.uEye.value.copy(p);
    v.uSurface.value = here.surface;
    v.uLens.value.set(camera.near, camera.far);
    const high = Math.tan(camera.fov * Math.PI / 360) / camera.zoom;
    v.uRight.value.copy(axis.set(1, 0, 0).applyQuaternion(camera.quaternion)).multiplyScalar(high * camera.aspect);
    v.uUp.value.copy(axis.set(0, 1, 0).applyQuaternion(camera.quaternion)).multiplyScalar(high);
    v.uAhead.value.copy(axis.set(0, 0, -1).applyQuaternion(camera.quaternion));
    v.uWobble.value = calm ? 0 : 1;
    v.uSteps.value = l.mode === 1 ? 0 : [0, 5, 7, 10][engine.quality.level];
    voxels.light(p.x, Math.min(p.y, here.surface - 0.5), p.z, light);
    const lamps = Math.max(light[0], light[1], light[2]);
    v.uSky.value = light[3] * light[3];
    v.uLit.value = lamps * lamps * 0.9 + 0.03;                       // and never quite black
    motes.visible = l.mode !== 1;
    const m = motes.material.uniforms, sky = u.uSkyLight.value, k = 1.1 * v.uSky.value, lit = v.uLit.value;
    const pale = (sky.r + sky.g + sky.b) / 3 * k + lit * 1.6;
    m.uTint.value.setRGB(pale * (0.45 + 0.55 * l.tone[0]), pale * (0.45 + 0.55 * l.tone[1]), pale * (0.45 + 0.55 * l.tone[2]));
    m.uPixels.value = engine.renderer.domElement.height / high / 2;
    m.uDrift.value = calm ? 0.3 : 1;
  }

  engine.onUpdate(() => {
    const world = voxels.world;
    if (!world) { if (on) surface(); return; }
    if (!asked && sheet.here) getReady();
    const p = camera.position;
    if (liquidAt(world, p.x, p.y - NEAR, p.z, here).num) dive(p); else if (on) surface();
  }, ORDER.LATE);

  engine.pass({ id: 'atmos:below', order: PASS_ORDER, enabled: () => on, render: ctx => ctx.apply(material) });
  bus.on('world:leave', () => { surface(); dropMotes?.(); motes = dropMotes = null; });

  return {
    /** Number of the liquid the eye is in or touches, 0 when it is dry. */
    get liquid() { return on ? here.num : 0; },
    /** True while the eye itself is below the surface, not only the lower edge of the picture. */
    get deep() { return on && camera.position.y < here.surface; },
  };
}
