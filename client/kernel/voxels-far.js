// The far view: beyond the drawn chunks the world goes on as coarse meshes (voxels-lod.js), so skylines and mountains stay visible.
//
//   const far = createFar({ pool, scene, looks, engine, builder, report });
//   far.enter(world), far.leave()          a world begins and ends
//   far.arrived(cx, cy, cz)                a chunk came from the server
//   far.changed(spots)                     cells changed: flat [x, y, z, low, reach, mesh, ...] as builder.changed gets it
//   far.frame(camera)                      every frame, after builder.frame
//   far.rebuild()                          the graphics context was lost
//   far.stats() -> { quads, drawn, calls, ms, waiting, gaps, jobs, jobMs }     waiting: pieces in sight that are missing or out of date; gaps: missing
// builder.fine(i) says whether chunk i stands there in full detail right now. Its coarse piece is drawn exactly when it does not.
//
// Coarse work never stands in anybody's way: a worker is only asked when it has nothing else to do, and gets one piece at a time.
import * as THREE from 'three';
import { CHUNK } from '../../shared/constants.js';
import { QL_FUNCS, QL_UNIFORMS } from './engine-glsl.js';
import { ROOM, VOXEL_FUNCS } from './voxels-glsl.js';
import { createPages } from './voxels-pages.js';
import { NORMALS } from './voxels-mesh.js';
import { LAYERS, SPAN } from './voxels-patterns.js';
import { emptyTexture, uploadBox } from './voxels-volume.js';

const REACH = [300, 450, 450, 450];    // metres the world can be seen, by quality level
const RING = 72;                       // metres inside the fine world in which coarse pieces are made ready before they are needed
const QUIET = 250, STROKE = 60;        // ms to wait for more: after a chunk arrived, after an edit
const WIDE = 150;                      // chunks on the ground from which on a world gets buffers of twice the size: fewer draw calls
const AT_ONCE = 2;                     // pieces that are being worked out at the same time
const BUDGET = 1;                      // ms per frame for putting finished pieces into the buffers
const GRID = 8;                        // cells per chunk edge of the estimated lamp light
const SPARE = 40;                      // metres beyond all that in which a piece is kept, so walking to and fro costs nothing

const glslVec = v => `vec3(${v.map(n => n.toFixed(7)).join(', ')})`;

const VERT = /* glsl */`
precision highp float;
precision highp int;
in vec4 position;
in vec4 aData;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
uniform vec3 cameraPosition;
uniform highp sampler2D uLook;
#ifdef DAY
uniform vec3 uSunDir;
flat out float vShut;          // how much of a slanting sun something nearby keeps away
#endif
out vec3 vWorld;
out vec2 vPlane;               // coordinates on the side, in metres
flat out vec3 vN;
flat out int vWhich;           // the quarters that show the second block
flat out vec4 vColor, vColor2, vSurf, vMore, vColorB, vColor2B, vSurfB, vMoreB;      // as in voxels-material.js, for both blocks
const vec3 N[6] = vec3[6](${NORMALS.slice(0, 6).map(glslVec).join(', ')});
void load(int num, int ni, out vec4 color, out vec4 color2, out vec4 surf, out vec4 more) {
  vec4 a = texelFetch(uLook, ivec2(num, 2), 0), b = texelFetch(uLook, ivec2(num, 3), 0);
  color = texelFetch(uLook, ivec2(num, 0), 0);
  color2 = texelFetch(uLook, ivec2(num, 1), 0);
  surf = vec4(a.xyz, ni == 2 ? b.y : ni == 3 ? b.z : b.x);
  more = vec4(b.w, texelFetch(uLook, ivec2(num, 4), 0).x, a.w, 0.0);
}
void main() {
  int num = int(position.w + 0.5), a = int(aData.x + 0.5), b = int(aData.y + 0.5), ni = a & 15;
  vec2 corner = vec2(float((a >> 4) & 1), float((a >> 5) & 1));
  vN = N[ni];
  vWhich = b & 15;
  vec3 U = ni < 2 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0), V = ni == 2 || ni == 3 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
  vec4 wp = modelMatrix * vec4(position.xyz, 1.0);
  vWorld = wp.xyz;
  vPlane = vec2(dot(wp.xyz, U), dot(wp.xyz, V));
  load(num, ni, vColor, vColor2, vSurf, vMore);
  if (vWhich != 0) load(int(aData.z + 0.5) | (b >> 4) << 8, ni, vColorB, vColor2B, vSurfB, vMoreB);
  else { vColorB = vColor; vColor2B = vColor2; vSurfB = vSurf; vMoreB = vMore; }
#ifdef DAY
  // Between the two of the eight directions the sun stands over. One that stands high looks over most things.
  float turn = fract(atan(uSunDir.z, uSunDir.x) / 6.2831853) * 8.0;
  int shut = int(aData.w + 0.5), k = int(turn) & 7;
  vShut = mix(float(shut >> k & 1), float(shut >> ((k + 1) & 7) & 1), fract(turn)) * (1.0 - smoothstep(0.7, 0.95, uSunDir.y));
#endif
  // Large quads meet small ones without shared corners. Growing each by a fraction of a pixel closes the pinholes between them. Walls only
  // grow downwards: at the border to the fine world their upper edge would show as a line of dots in the ground.
  wp.xyz += (U * (corner.x * 2.0 - 1.0) + V * (corner.y > 0.5 ? float(ni == 2 || ni == 3) : -1.0)) * distance(wp.xyz, cameraPosition) * 0.00035;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

// The look of voxels-material.js without everything that is smaller than a pixel from here: bevels, relief, reflections of lamps.
const FRAG = /* glsl */`
precision highp float;
precision highp int;
precision highp sampler3D;
precision mediump sampler2DArray;
#define texture2D texture
layout(location = 0) out vec4 outColor;
in vec3 vWorld;
in vec2 vPlane;
#ifdef DAY
flat in float vShut;
#endif
flat in vec3 vN;
flat in int vWhich;
flat in vec4 vColor, vColor2, vSurf, vMore, vColorB, vColor2B, vSurfB, vMoreB;
uniform vec3 cameraPosition;
uniform sampler2DArray uPaint;
uniform sampler3D uVolRgb, uVolSd, uGlow;
uniform vec3 uVolSize;
uniform float uSteady;         // 1: nothing may flicker
uniform vec2 uEdge;            // metres: where the fine world ends, and where this one does
${QL_UNIFORMS}
${QL_FUNCS}
${VOXEL_FUNCS}
const float SPAN = ${SPAN.toFixed(1)};
const float NOISE_LAYER = ${LAYERS.indexOf('noise').toFixed(1)};

// How much of a pixel lies on odd blocks, along both axes at once.
vec2 odd(vec2 p, vec2 size) {
  vec2 a = (p - size * 0.5) * 0.5, b = (p + size * 0.5) * 0.5;
  return clamp((floor(b) + max(fract(b) * 2.0 - 1.0, 0.0) - floor(a) - max(fract(a) * 2.0 - 1.0, 0.0)) / size, 0.0, 1.0);
}

struct Skin { vec3 albedo, shine; float rough, metal, hide, alpha, take; };         // take: how much lamp light stays on it

// One block as voxels-material.js colours it: its painted pattern, its two colours, what shines by itself.
Skin skin(vec4 color, vec4 color2, vec4 surf, vec4 more, vec2 dx, vec2 dy, vec3 cell, vec3 v, float facing) {
  Skin s;
  int anim = int(surf.z + 0.5), mode = int(more.x + 0.5) & ${ROOM - 1};
  vec2 uv = vPlane * more.z / SPAN, du = dx * more.z / SPAN, dv = dy * more.z / SPAN;
  vec4 px;
  if (mode == 5) {
    float t = uTime * 0.055;
    px = textureGrad(uPaint, vec3(uv + vec2(t, t * 0.6), surf.w), du, dv);
    px.r *= textureGrad(uPaint, vec3(uv.yx * 0.63 + vec2(-t * 0.8, t), surf.w), du.yx * 0.63, dv.yx * 0.63).r * 2.0;
  } else {
    if (anim == 3 && more.y > 0.0) uv.y -= uTime * more.y / SPAN;
    px = textureGrad(uPaint, vec3(uv, surf.w), du, dv);
  }
  float m = px.r, shade = px.g * 2.0, glow = color2.a;
  s.albedo = mode == 5 ? mix(color.rgb, color2.rgb, m * 0.14) * 0.5 * shade : mix(color.rgb, color2.rgb, m) * shade;
  s.rough = clamp(surf.x + (1.0 - shade) * 0.18 + m * 0.08, 0.02, 1.0);
  s.metal = surf.y;
  s.alpha = s.take = 1.0;
  if (color.a < 1.0) {                                                  // a pane or water, drawn over the dark that is behind it
    if (mode != 5) { s.albedo *= mix(0.3, 1.0, color.a) * 0.7; s.take = mix(0.2, 1.0, color.a * color.a); }
    s.alpha = clamp(color.a + (1.0 - color.a) * facing * 0.7, 0.0, 1.0);
  }
  s.shine = vec3(0.0);
  s.hide = 0.0;
#ifdef DAY
  if (more.x > ${ROOM}.0 && uDay > 0.0) {
    vec3 unlit = mode == 2 ? mix(color.rgb, PANE, m) * shade : PANE + s.albedo * 0.25;
    s.shine = windowByDay(s.albedo, s.rough, glow, unlit, mode == 2 ? m : 1.0, 1.0, cell, vPlane, v, vN, max(length(dx), length(dy)));
  }
#endif
  if (glow > 0.0) {
    float power = 1.0;
    if (anim == 1) power = 0.72 + 0.28 * sin(uTime * 1.9 + dot(cell, vec3(0.31, 0.17, 0.23)));
    else if (anim == 2 && uSteady > 0.5) power = 0.86;                  // what it is on average
    else if (anim == 2) { float h = hash13(cell + 7.0), k = hash13(vec3(floor(uTime * (7.0 + h * 6.0)), h * 91.0, 3.0)); power = k > 0.86 ? 0.35 : 0.86 + k * 0.16; }
    if (mode == 2 && more.y < -0.5) power *= 0.56;                      // running bulbs, all of them in one pixel
    vec3 light;
    if (mode == 4) { vec3 hot = mix(color.rgb, vec3(1.0), 0.25); light = hot * hot * 1.05 * shade; }
    else if (mode == 2) light = color2.rgb * m * shade;
    else if (mode == 3) light = color.rgb * (1.0 - m) * shade * shade;
    else light = s.albedo;
    if (mode != 1) s.hide = 0.7 * clamp(glow * (mode == 2 ? m : mode == 3 ? 1.0 - m : 1.0), 0.0, 1.0);
    s.shine += light * glow * power * 1.45;
  }
  return s;
}

void main() {
  vec3 toEye = cameraPosition - vWorld;
  float dist = length(toEye), flatDist = length(toEye.xz);
  // Towards the end everything first takes the colour of the air, then it dissolves grain by grain. So nothing ever appears out of the blue,
  // not even a summit that stands above the haze.
  float gone = smoothstep(uEdge.y - 40.0, uEdge.y - 2.0, flatDist);
  if (gone > 0.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < gone) discard;

  vec3 v = toEye / dist, n = vN;
  if (dot(n, v) < 0.02) n = normalize(n + v * (0.02 - dot(n, v)));
  vec3 cell = floor(vWorld - vN * 0.03);
  vec2 dx = dFdx(vPlane), dy = dFdy(vPlane);
  float facing = pow(1.0 - max(dot(n, v), 0.0), 4.0);
  Skin s = skin(vColor, vColor2, vSurf, vMore, dx, dy, cell, v, facing);
  if (vWhich != 0) {
    vec2 o = odd(vPlane, max(abs(dx) + abs(dy), vec2(0.001)));
    float w = dot(vec4(vWhich & 1, vWhich >> 1 & 1, vWhich >> 2 & 1, vWhich >> 3 & 1), vec4((1.0 - o.x) * (1.0 - o.y), o.x * (1.0 - o.y), (1.0 - o.x) * o.y, o.x * o.y));
    if (w > 0.004) {
      Skin b = skin(vColorB, vColor2B, vSurfB, vMoreB, dx, dy, cell, v, facing);
      s.albedo = mix(s.albedo, b.albedo, w); s.shine = mix(s.shine, b.shine, w);
      s.rough = mix(s.rough, b.rough, w); s.metal = mix(s.metal, b.metal, w); s.hide = mix(s.hide, b.hide, w); s.alpha = mix(s.alpha, b.alpha, w); s.take = mix(s.take, b.take, w);
    }
  }
  float drift = textureGrad(uPaint, vec3(vPlane * 0.031 + vWorld.yy * 0.013, NOISE_LAYER), dx * 0.031, dy * 0.031).r;
  s.albedo *= 0.9 + drift * 0.24;

  // Real lamp light is worked out a little further than the fine world reaches. Before that ends, the estimate of voxels-lod.js takes over.
  float known = 1.0 - smoothstep(uEdge.x + 2.0, uEdge.x + 34.0, flatDist), open = 1.0, sky = 1.0;
#ifdef DAY
  qlBeyond = 1.0 - vShut;
#endif
  vec3 at = vWorld + vN * 0.5, t = clamp(at.xzy / uVolSize.xzy, 0.0, 1.0), block = vec3(0.0);
  if (known < 1.0) block = textureLod(uGlow, t, 0.0).rgb;
  if (known > 0.0 && all(greaterThan(at, vec3(0.0))) && all(lessThan(at, uVolSize))) {
    vec2 sd = textureLod(uVolSd, t, 0.0).rg;
    float free = 1.0 - sd.r, k = 1.0 / max(free, 0.03);
    block = mix(block, textureLod(uVolRgb, t, 0.0).rgb * k, known);
    sky = mix(1.0, clamp(1.0 - sd.g * k, 0.0, 1.0), known);
    open = mix(1.0, free, known);
#ifdef DAY
    if (sky > 0.35 && dot(n, uSunDir) > 0.0) qlBeyond = mix(qlBeyond, sunBeyond(at, uShadowParams.x > 0.5 ? 5 : 3), known);
#endif
  }
  vec3 color = qlLight(s.albedo, n, v, vWorld, cameraPosition, block * s.take, sky, 0.3 + 0.7 * open, s.rough, s.metal) * s.alpha;
  color = color * (1.0 - s.hide) + s.shine + block * block * (1.0 - s.alpha) * 0.12;              // a room behind a pane
  vec3 air = mix(uFogColor, uFogSun, pow(max(dot(-v, uSunDir), 0.0), 3.5));
  outColor = vec4(mix(qlFog(color, vWorld, cameraPosition), air, 0.9 * smoothstep(uEdge.y - 110.0, uEdge.y - 25.0, flatDist)), 1.0);
}`;

export function createFar({ pool, scene, looks, engine, builder, report }) {
  const { renderer, quality } = engine;
  const root = new THREE.Group();
  root.name = 'voxels far';
  scene.add(root);
  const material = looks.material({ vertexShader: VERT, fragmentShader: FRAG }), edge = new THREE.Vector2(288, 450);
  material.name = 'voxels far';
  material.uniforms.uEdge = { value: edge };
  material.uniforms.uGlow = { value: null };
  const eye = new THREE.Vector3(), lastEye = new THREE.Vector3(Infinity, 0, 0);
  let world = null, pages = null, epoch = 0, todo = null, busy = null, after = null, shown = null, lamps = null;
  let working = 0, resting = false, wake = Infinity, ms = 0, jobs = 0, jobMs = 0;
  let ready = [], glows = new Map();                                       // chunk -> its estimated lamp light, kept for a lost graphics context
  const HIDDEN = 1, SHOWN = 2;                                             // shown[i]: 0 when there is no piece

  const viewOf = () => quality.get('view');
  const reachOf = () => Math.max(viewOf(), quality.get('far'));

  // Built in a quiet moment, so the first piece on screen costs nothing.
  engine._later([new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Uint16Array(12), 4)), material)]);

  /** Metres over the ground from the eye to a chunk, measured like the builder does. */
  function distance(i) {
    const [sx, , sz] = world.chunks, x = (i % sx) * CHUNK, z = (Math.floor(i / sx) % sz) * CHUNK;
    const dx = Math.max(Math.abs(x + 16 - eye.x) - 16, 0), dz = Math.max(Math.abs(z + 16 - eye.z) - 16, 0);
    return Math.sqrt(dx * dx + dz * dz);
  }

  // ── what has to be done ───────────────────────────────────────────────
  function mark(cx, cy, cz, wait, now) {
    if (!world.hasChunk(cx, cy, cz)) return;
    const i = world.chunkIndex(cx, cy, cz);
    if (world.data[i] === null && shown[i] === 0 && !busy[i]) return;       // air, before and after
    if (!todo[i] || wait === QUIET) after[i] = now + wait;
    todo[i] = 1;
    resting = false;
  }

  function arrived(cx, cy, cz) {
    const now = performance.now();
    mark(cx, cy, cz, QUIET, now);
    mark(cx - 1, cy, cz, QUIET, now); mark(cx + 1, cy, cz, QUIET, now);
    mark(cx, cy - 1, cz, QUIET, now); mark(cx, cy + 1, cz, QUIET, now);
    mark(cx, cy, cz - 1, QUIET, now); mark(cx, cy, cz + 1, QUIET, now);
  }

  function changed(spots) {
    const now = performance.now();
    for (let i = 0; i < spots.length; i += 6) {
      if (!spots[i + 5]) continue;                                         // a lamp without a block
      const x = spots[i], y = spots[i + 1], z = spots[i + 2], cx = x >> 5, cy = y >> 5, cz = z >> 5, lx = x & 31, ly = y & 31, lz = z & 31;
      mark(cx, cy, cz, STROKE, now);
      if (lx === 0) mark(cx - 1, cy, cz, STROKE, now); else if (lx === 31) mark(cx + 1, cy, cz, STROKE, now);
      if (ly === 0) mark(cx, cy - 1, cz, STROKE, now); else if (ly === 31) mark(cx, cy + 1, cz, STROKE, now);
      if (lz === 0) mark(cx, cy, cz - 1, STROKE, now); else if (lz === 31) mark(cx, cy, cz + 1, STROKE, now);
    }
  }

  /** The piece that is missed most: first those that are seen and out of date, then the nearest gap, then what the next steps may need. */
  function pick(now) {
    const view = viewOf(), reach = reachOf();
    let best = -1, least = Infinity;
    wake = Infinity;
    if (reach <= view) return -1;
    for (let i = 0; i < todo.length; i++) {
      if (!todo[i] || busy[i]) continue;
      const d = distance(i);
      if (d > reach + SPARE - 8 || d < view - RING) continue;
      if (now < after[i]) { wake = Math.min(wake, after[i]); continue; }
      const score = builder.fine(i) ? 2000 - d : d > reach ? d + 2000 : shown[i] !== 0 ? d - 1000 : d;
      if (score < least) { least = score; best = i; }
    }
    return best;
  }

  function work(now) {
    if (resting && now < wake) return;
    while (working < AT_ONCE) {
      const w = pool.idle(1);
      if (w < 0) return;
      const i = pick(now);
      if (i < 0) { resting = true; return; }
      ask(i, w);
    }
  }

  function ask(i, w) {
    const [cx, cy, cz] = world.chunkCoords(i), mine = epoch;
    todo[i] = 0;
    if (world.data[i] === null) { ready.push({ i, mesh: null }); return; }
    busy[i] = 1;
    working++;
    pool.ask(w, { t: 'far', cx, cy, cz }, res => {
      if (mine !== epoch) return;
      busy[i] = 0;
      working--;
      resting = false;
      if (!res) return;                                                    // the pool has reported why
      jobs++; jobMs += res.ms ?? 0;
      ready.push({ i, mesh: res.mesh });
      work(performance.now());
    });
  }

  // ── on screen ─────────────────────────────────────────────────────────
  function apply() {
    const t0 = performance.now();
    let n = 0;
    while (n < ready.length && (n === 0 || performance.now() - t0 < BUDGET)) {
      const { i, mesh } = ready[n++];
      if (mesh === null) { pages.drop(i); shown[i] = 0; continue; }
      const [cx, cy, cz] = world.chunkCoords(i);
      try { pages.put(i, mesh, cx * CHUNK, cy * CHUNK, cz * CHUNK); glow(i, cx, cy, cz, mesh.glow); } catch (err) { report(err); continue; }
      if (shown[i] === 0) shown[i] = SHOWN;
      if (lamps[i] >= 0 && lamps[i] !== mesh.lamps) around(cx, cy, cz);
      lamps[i] = mesh.lamps;
    }
    if (n) ready.splice(0, n);
  }

  /** A lamp came or went: its light reaches into the chunks around, and those have their own estimate. */
  function around(cx, cy, cz) {
    const now = performance.now();
    for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) if (x || y || z) mark(cx + x, cy + y, cz + z, STROKE, now);
  }

  function glow(i, cx, cy, cz, light) {
    if (!light && !glows.has(i)) return;
    const { uGlow } = material.uniforms, [w, h, d] = world.chunks, gl = renderer.getContext();
    uGlow.value ??= emptyTexture(THREE.Data3DTexture, w * GRID, d * GRID, h * GRID, {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, format: THREE.RGBFormat, internalFormat: 'RGB565',
    });
    uploadBox(renderer, uGlow.value, gl.TEXTURE_3D, cx * GRID, cz * GRID, cy * GRID, GRID, GRID, GRID, gl.RGB, gl.UNSIGNED_SHORT_5_6_5, light ?? new Uint16Array(GRID ** 3));
    if (light) glows.set(i, light); else glows.delete(i);
  }

  /** A coarse piece stands there exactly while the fine chunk does not. What is far from both borders is let go. */
  function swap(view, reach) {
    for (let i = 0; i < shown.length; i++) {
      if (shown[i] === 0) continue;
      const d = distance(i), want = d < reach && !builder.fine(i) ? SHOWN : HIDDEN;
      if (want === HIDDEN && (d > reach + SPARE || d < view - RING - SPARE)) { pages.drop(i); shown[i] = 0; todo[i] = 1; continue; }
      if (want !== shown[i]) { pages.show(i, want === SHOWN); shown[i] = want; }
    }
  }

  function frame(camera) {
    if (!world) return;
    const t0 = performance.now(), view = viewOf(), reach = reachOf();
    camera.getWorldPosition(eye);
    if (edge.x !== view || edge.y !== reach) { edge.set(view, reach); resting = false; }
    if (lastEye.distanceToSquared(eye) > 64) { lastEye.copy(eye); resting = false; }
    if (ready.length) apply();
    work(t0);
    swap(view, reach);
    ms += (performance.now() - t0 - ms) * 0.05;
  }

  return {
    arrived, changed, frame,
    enter(next) {
      world = next;
      const n = world.count, wide = world.chunks[0] * world.chunks[2] > WIDE;
      pages = createPages({ parent: root, material, name: 'far', castShadow: false, receiveShadow: false, page: wide ? 1 << 17 : 1 << 16 });
      todo = new Uint8Array(n); busy = new Uint8Array(n); shown = new Uint8Array(n); after = new Float64Array(n); lamps = new Float64Array(n).fill(-1);
      resting = false; wake = Infinity;
    },
    leave() {
      epoch++;
      pages?.clear();
      material.uniforms.uGlow.value?.dispose();
      material.uniforms.uGlow.value = null;
      glows.clear();
      world = pages = todo = busy = shown = after = lamps = null;
      ready = [];
      working = 0;
    },
    /** The pages keep their numbers in memory and three.js sends them again by itself. The light was sent by hand. */
    rebuild() {
      if (world) for (const [i, light] of glows) glow(i, ...world.chunkCoords(i), light);
    },
    stats() {
      const t = pages?.totals() ?? { quads: 0, drawn: 0, pages: 0 }, reach = reachOf();
      let waiting = 0, gaps = 0;
      if (world && reach > viewOf()) for (let i = 0; i < todo.length; i++) {
        if ((!todo[i] && !busy[i]) || world.data[i] === null || distance(i) >= reach || builder.fine(i)) continue;
        waiting++;
        if (shown[i] === 0) gaps++;
      }
      return { quads: t.quads, drawn: t.drawn, calls: t.pages, ms, waiting, gaps, jobs, jobMs };
    },
  };
}
