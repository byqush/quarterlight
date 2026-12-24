// How blocks look: one shader for every block, fed by three things. The look table (one column per block number), the painted patterns
// (voxels-patterns.js, one layer each) and the light volume (voxels-volume.js). Lighting and fog come from engine-glsl.js, like everything else.
import * as THREE from 'three';
import { QL_FUNCS, QL_UNIFORMS } from './engine-glsl.js';
import { QL_TONE } from './engine-post.js';
import { ROOM, VOXEL_FUNCS, isRoom } from './voxels-glsl.js';
import { NORMALS } from './voxels-mesh.js';
import { LAYERS, PLANTS, SIZE, SPAN, layersOf } from './voxels-patterns.js';
import { VARY, varyOf } from './voxels-vary.js';
import { emptyTexture, uploadBox } from './voxels-volume.js';

const ROWS = 5, NUMS = 1024;
const ANIMS = ['', 'pulse', 'flicker', 'scroll', 'flow'];
// How `glow` is spread over a surface.
const GLOW = { ALL: 1, MIXED: 2, LAMP: 3, NEON: 4, WATER: 5 };
const GLOW_OF = {
  neon: GLOW.NEON, lamp: GLOW.LAMP, water: GLOW.WATER, screen: GLOW.MIXED, circuit: GLOW.MIXED, bulbs: GLOW.MIXED, window: GLOW.MIXED,
  lava: GLOW.MIXED, ore: GLOW.MIXED, grid: GLOW.MIXED, vent: GLOW.MIXED, grain: GLOW.MIXED,
};
// Surfaces with a second relief of many metres, taken from the soft clouds that tint everything: drifts, dunes, walls that are not quite even.
const SWELL = { snow: 1.2, sand: 0.9, plaster: 0.2, panel: 0.15, noise: 0.2, grass: 0.2, path: 0.3, furrow: 0.3 };
/** Metres to which plants are seen: the first, and as much again as the second for every quality level. */
export const PLANTS_SEEN = [45, 25];
/** The number a ghost uses for cells that would be emptied: a plain white block. */
export const BLANK = 0;

const glslVec = v => `vec3(${v.map(n => n.toFixed(7)).join(', ')})`;

const VERT = /* glsl */`
precision highp float;
precision highp int;
in vec4 position;
in vec4 aData;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
uniform vec3 cameraPosition;
uniform highp sampler2D uLook;
uniform float uTime, uStudio, uDetail;
uniform vec2 uWind;
out vec3 vWorld;
out vec4 vUv;                  // pattern coordinates in metres, plane coordinates in metres
out vec3 vCorner;              // position inside a shaped quad 0..1, baked occlusion
flat out vec3 vN, vT, vB;
flat out vec4 vColor;          // rgb, opacity
flat out vec4 vColor2;         // rgb, glow
flat out vec4 vSurf;           // rough, metal, anim, layer
flat out vec4 vMore;           // glow mode (and ROOM), bulbs or belt speed, 1 shaped or 2 a plant, free edges
flat out vec3 vSize;           // size of a shaped quad, swell
flat out vec3 vVary;           // how the picture changes from stretch to stretch, see voxels-vary.js
const vec3 N[14] = vec3[14](${NORMALS.map(glslVec).join(', ')});
const vec3 VARIES[${LAYERS.length}] = vec3[${LAYERS.length}](${LAYERS.map((_, i) => glslVec(varyOf(i))).join(', ')});
void main() {
  int num = int(position.w + 0.5), a = int(aData.x + 0.5), b = int(aData.y + 0.5), d = int(aData.w + 0.5), ni = a & 15, turn = (b >> 4) & 3;
  vec2 corner = vec2(float((a >> 4) & 1), float((a >> 5) & 1));
  vN = N[ni];
  bool side = ni < 2 || ni == 4 || ni == 5;
  vec3 U = ni < 2 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0), V = side ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0);
  vec4 wp = modelMatrix * vec4(position.xyz, 1.0);
  vWorld = wp.xyz;
  vec4 look2 = texelFetch(uLook, ivec2(num, 2), 0), look3 = texelFetch(uLook, ivec2(num, 3), 0), look4 = texelFetch(uLook, ivec2(num, 4), 0);
  vUv.zw = vec2(dot(wp.xyz, U), dot(wp.xyz, V));
  if (!side) {                                                        // turning a block turns its floor
    if (turn == 1) { vec3 t = U; U = -V; V = t; } else if (turn == 2) { U = -U; V = -V; } else if (turn == 3) { vec3 t = U; U = V; V = -t; }
  }
  vUv.xy = vec2(dot(wp.xyz, U), dot(wp.xyz, V)) * look2.w;
  vT = normalize(U - vN * dot(U, vN));
  vB = normalize(V - vN * dot(V, vN));
  vColor = texelFetch(uLook, ivec2(num, 0), 0);
  vColor2 = texelFetch(uLook, ivec2(num, 1), 0);
  float layer = side ? look3.x : vN.y > 0.0 ? look3.y : look3.z;
  vSurf = vec4(look2.xyz, layer);
  bool shaped = (a & 64) != 0;
  vMore = vec4(look3.w, look4.x, shaped ? 1.0 : 0.0, float(b & 15));
  vSize = vec3(float(d & 15) + 1.0, float(d >> 4) + 1.0, look4.y * 16.0) / 16.0;
  vCorner = vec3(corner, aData.z / 255.0);
  vVary = VARIES[int(layer + 0.5)];
  // Grass hangs from the top of a slab or a stair as it does from a whole block, or half steps would show nothing but soil.
  if (shaped && side && int(vVary.z + 0.5) == ${VARY.HANGS}) vUv.y += fract(0.001 - wp.y - (1.0 - corner.y) * vSize.y) - 0.001;
  // Large quads meet small ones without shared corners. Growing each by a fraction of a pixel closes the pinholes between them.
  if (!shaped) wp.xyz += (vT * (corner.x * 2.0 - 1.0) * (turn == 0 || side ? 1.0 : 0.0) + vB * (corner.y * 2.0 - 1.0) * (turn == 0 || side ? 1.0 : 0.0)) * distance(wp.xyz, cameraPosition) * 0.00035;
  if ((b & 64) != 0) {
    // A plant: one of the four pictures of its layer, mirrored and shorter from cell to cell. Its top gives way to the wind in gusts that
    // run over the field, and far away it sinks into the ground before it would turn into noise.
    float gone = uStudio > 0.5 ? 0.0 : smoothstep(0.75, 1.0, distance(wp.xyz, cameraPosition) / (${PLANTS_SEEN[0].toFixed(1)} + ${PLANTS_SEEN[1].toFixed(1)} * uDetail)), seed = fract(sin(dot(floor(wp.xz), vec2(12.99, 78.23))) * 437.5);
    int tile = int(look3.y + 0.5);
    vec2 at = mix(vec2(0.01), vec2(0.99), vec2((turn & 1) == 1 ? 1.0 - corner.x : corner.x, corner.y));
    vUv.xy = vec2(float(tile & 1), float(tile >> 1)) + at;
    vSurf.w = look3.x;
    vVary = vec3(0.0);
    vMore = vec4(look3.w, 0.0, 2.0, 0.0);
    vColor.rgb *= 0.82 + 0.36 * seed;
    if (corner.y > 0.5) {
      float power = min(length(uWind), 5.0), gust = 0.5 + 0.5 * sin(uTime * 1.1 - dot(wp.xz, uWind) / (power + 0.01) * 0.35), shiver = sin(uTime * (2.3 + seed) + seed * 40.0);
      wp.xz += (uWind / (power + 0.01) * (0.05 + 0.3 * gust) * power / (power + 1.6) + vec2(shiver, -shiver) * 0.018) * look4.z * (1.0 - uStudio);
      wp.y -= (turn > 1 ? 0.14 : 0.0) * (1.0 - uStudio) + gone;
    }
  }
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FRAG = /* glsl */`
precision highp float;
precision highp int;
precision highp sampler3D;
precision mediump sampler2DArray;
#define texture2D texture
layout(location = 0) out vec4 outColor;
in vec3 vWorld;
in vec4 vUv;
in vec3 vCorner;
flat in vec3 vN, vT, vB;
flat in vec4 vColor, vColor2, vSurf, vMore;
flat in vec3 vSize, vVary;
uniform vec3 cameraPosition;
uniform sampler2DArray uPaint;
uniform sampler3D uVolRgb, uVolSd;
uniform vec3 uVolSize;
uniform float uStudio;         // 1: no world around it (icons), light comes from the uniforms alone
uniform float uDetail;         // quality level 0..3
uniform float uSteady;         // 1: nothing may flicker
uniform vec4 uTint;            // colour and strength laid over everything (ghosts)
${QL_UNIFORMS}
${QL_FUNCS}
${QL_TONE}
${VOXEL_FUNCS}
const float SPAN = ${SPAN.toFixed(1)};
const float NOISE_LAYER = ${LAYERS.indexOf('noise').toFixed(1)}, GRAIN_LAYER = ${LAYERS.indexOf('grain').toFixed(1)};

// The painted picture as the i-th stretch of a surface shows it: from another place, perhaps turned, a little lighter or darker.
vec4 stretch(float i, vec2 uv, vec2 du, vec2 dv) {
  vec4 h = fract(sin(i * vec4(12.9898, 78.233, 37.719, 53.147) + 1.7) * 4375.85);
  vec2 from = floor(h.xy * SPAN / vVary.xy) * vVary.xy / SPAN;
  bool turned = int(vVary.z + 0.5) == ${VARY.TURN} && h.z > 0.5;
  if (turned) { uv = uv.yx; du = du.yx; dv = dv.yx; }
  vec4 p = textureGrad(uPaint, vec3(uv + from, vSurf.w), du, dv);
  p.g *= 0.965 + 0.07 * h.w;
  return turned ? p.rgab : p;
}

// Lamp light (rgb) and sky (a) at a point, and how much of its surroundings is not solid.
vec4 volume(vec3 p, out float open) {
  if (uStudio > 0.5 || any(lessThan(p, vec3(0.0))) || any(greaterThan(p, uVolSize))) { open = 1.0; return vec4(0.0, 0.0, 0.0, 1.0); }
  vec3 t = p.xzy / uVolSize.xzy;
  vec2 sd = textureLod(uVolSd, t, 0.0).rg;
  open = 1.0 - sd.r;
  float k = 1.0 / max(open, 0.03);
  return vec4(textureLod(uVolRgb, t, 0.0).rgb * k, clamp(1.0 - sd.g * k, 0.0, 1.0));
}
float solidAt(vec3 p) {
  if (uStudio > 0.5 || any(lessThan(p, vec3(0.0))) || any(greaterThan(p, uVolSize))) return 0.0;
  return textureLod(uVolSd, p.xzy / uVolSize.xzy, 0.0).r;
}

// What a smooth surface sees of the lamps: a walk through the light volume along the mirrored ray, stopped by walls. The third power
// leaves only the bright heart of each lamp, so signs draw streaks on wet ground instead of a haze.
vec3 mirrored(vec3 p, vec3 dir) {
  vec3 sum = vec3(0.0);
  float clear = 1.0, open, t = 0.9;
  for (int i = 0; i < 7; i++) {
    vec3 b = volume(p + dir * t, open).rgb;
    clear *= smoothstep(0.05, 0.6, open);
    sum += b * b * b * clear * (0.35 + 0.05 * t);
    t *= 1.52;
  }
  return sum;
}

void main() {
  vec3 toEye = cameraPosition - vWorld;
  float dist = length(toEye), glow = vColor2.a, rough = vSurf.x, metal = vSurf.y, opacity = vColor.a;
  vec3 v = toEye / dist;
  int anim = int(vSurf.z + 0.5), mode = int(vMore.x + 0.5) & ${ROOM - 1};
#if defined(CLEAR)
  bool plant = vMore.z > 1.5;                                            // ghosts and pictures of the shelf
#elif defined(PLANTS)
  const bool plant = true;
#else
  const bool plant = false;                                              // no wall ever asks whether it is cut out: a discard costs it the early depth test
#endif
  bool shaped = vMore.z > 0.5;
  vec3 cell = floor(vWorld - vN * 0.03);
  float pixel = max(length(dFdx(vUv.zw)), length(dFdy(vUv.zw)));      // metres of this surface under one pixel

  // ── the pattern ──
  vec2 uv = vUv.xy;
  if (anim == 3) { if (vMore.y > 0.0) uv.y -= uTime * vMore.y; else if (mode == 2 && vMore.y > -0.5) uv.y += floor(uTime * 3.0) * 0.0625; }
  vec2 du = dFdx(vUv.xy) / SPAN, dv = dFdy(vUv.xy) / SPAN;
  if (plant) { float k = min(1.0, 0.028 / max(max(length(du), length(dv)), 1e-6)); du *= k; dv *= k; }          // smaller copies would show the picture next to it
  // Clouds of many metres need no sharp eye for flat angles: one plain look pays for the second picture below.
  float haziness = log2(max(pixel * 8.0, 1.0));
  vec4 broad = textureLod(uPaint, vec3(vUv.zw * 0.031 + vWorld.yy * 0.013, NOISE_LAYER), haziness);
  vec4 px;
  if (anim == 4) {
    float t = uTime * (mode == 5 ? 0.055 : 0.012);
    vec4 one = textureGrad(uPaint, vec3(uv / SPAN + vec2(t, t * 0.6), vSurf.w), du, dv), two = textureGrad(uPaint, vec3(uv.yx / SPAN * 0.63 + vec2(-t * 0.8, t), vSurf.w), du.yx * 0.63, dv.yx * 0.63);
    px = mode == 5 ? vec4(one.r * two.r * 2.0, (one.gba + two.gab) * 0.5) : vec4(max(one.r, two.r * 0.55), one.gba);
  } else if (vVary.z > 0.5 && opacity == 1.0) {
    // No picture is seen to repeat: every few metres another stretch of it takes over. Only where two of them meet are both read.
    bool bands = int(vVary.z + 0.5) == ${VARY.BANDS};
    if (bands) uv.y += (broad.r - 0.5) * 0.9;
    float s = broad.r * 3.0 + dot(vUv.zw, vec2(0.13, 0.17)), i = floor(s), k = smoothstep(0.4, 0.6, s - i);
    px = stretch(k < 1.0 ? i : i + 1.0, uv / SPAN, du, dv);
    if (k > 0.0 && k < 1.0) px = mix(px, stretch(i + 1.0, uv / SPAN, du, dv), k);
    if (bands) {                                                         // beds of many metres that run through every kind of rock alike
      float bed = textureLod(uPaint, vec3(vUv.z * 0.011, vUv.w * 0.09, NOISE_LAYER), haziness + 1.5).r;
      px.g *= 0.8 + 0.4 * bed;
      px.r = clamp(px.r + (0.5 - bed) * 0.35, 0.0, 1.0);
    }
  } else px = textureGrad(uPaint, vec3(uv / SPAN, vSurf.w), du, dv);
  float m = px.r, shade = px.g * 2.0;
  vec2 bump = px.ba * 2.0 - 1.0;
#if defined(CLEAR) || defined(PLANTS)
  if (plant) {
    // Thin things get thinner in every smaller copy of the picture, so less is asked of them there.
    float least = mix(0.5, 0.28, smoothstep(0.002, 0.02, max(length(du), length(dv))));
    if (px.a < (uStudio > 0.5 ? 0.02 : least)) discard;
    bump = vec2(0.0);
  }
#endif
  float near = 1.0 - smoothstep(5.0, 14.0, dist);
  if (near > 0.0 && mode != 5) shade *= 1.0 + (textureLod(uPaint, vec3(vUv.xy * 3.1, GRAIN_LAYER), 0.0).g - 0.5) * 0.5 * near * smoothstep(0.05, 0.4, rough);
  float drift = broad.r, swell = vSize.z;
  bump += (broad.ba * 2.0 - 1.0) * swell;

  // ── edges: a narrow bevel wherever the block really ends ──
  float bevel = 0.0, core = 1.0, frame = 0.0;                            // frame: where a pane meets the wall around it
  vec3 n = vN;
  float keen = clamp(0.07 / pixel - 0.35, 0.0, 1.0);
#ifdef DAY
  float narrowest = pixel;                                               // some pixels would meet a finer edge and others miss it, a row of dashes. Instead it pales
#else
  const float narrowest = 0.0;
#endif
  if (plant) n = vec3(0.0, 1.0, 0.0);
  else if (shaped) {
    int e = int(vMore.w + 0.5);
    vec4 d = vec4(vCorner.x * vSize.x, (1.0 - vCorner.x) * vSize.x, vCorner.y * vSize.y, (1.0 - vCorner.y) * vSize.y);
    d += vec4((e & 1) != 0 ? 0.0 : 9.0, (e & 2) != 0 ? 0.0 : 9.0, (e & 4) != 0 ? 0.0 : 9.0, (e & 8) != 0 ? 0.0 : 9.0);
    float wide = max(0.035, narrowest);
    vec4 g = (1.0 - smoothstep(0.0, wide, d)) * (0.035 / wide);
    n += ((g.y - g.x) * vT + (g.w - g.z) * vB) * 0.8 * keen;
    bevel = max(max(g.x, g.y), max(g.z, g.w)) * keen;
    core = smoothstep(0.0, 0.16, min(min(d.x, d.y), min(d.z, d.w)));
  } else {
    // solidAt() just under the surface runs from 1 inside a wall to 0.5 on an edge with nothing behind it.
    vec2 f = fract(vUv.zw) - 0.5;
    vec3 U = abs(vN.x) > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0), V = abs(vN.y) > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0), under = vWorld - vN * 0.5;
    if (mode == 4) {
      vec2 soft = f * abs(f) * 2.0 - f;                               // rounds the corners between cells
      core = smoothstep(0.54, 0.88, solidAt(under + U * soft.x + V * soft.y));
    } else if (keen > 0.0 && mode != 5) {
      float wide = max(0.045, narrowest);
      vec2 g = (1.0 - smoothstep(vec2(0.0), vec2(wide), 0.5 - abs(f))) * (0.045 / wide);
      if (g.x > 0.0) g.x *= 1.0 - smoothstep(0.58, 0.66, solidAt(under - V * f.y));
      if (g.y > 0.0) g.y *= 1.0 - smoothstep(0.58, 0.66, solidAt(under - U * f.x));
#ifdef CLEAR
      if (g.x > 0.0) frame = g.x * smoothstep(0.15, 0.4, solidAt(under + U * f.x * 0.6)) * keen;
      if (g.y > 0.0) frame = max(frame, g.y * smoothstep(0.15, 0.4, solidAt(under + V * f.y * 0.6)) * keen);
#endif
      if (opacity < 1.0) g *= 0.5;
      n += (U * sign(f.x) * g.x + V * sign(f.y) * g.y) * 0.8 * keen;
      bevel = max(g.x, g.y) * keen;
    }
  }
  if (int(vVary.z + 0.5) == ${VARY.HANGS}) n = normalize(n + vec3(0.0, 0.4 * (1.0 - m), 0.0));          // blades that hang over an edge still look up at the light
  float relief = mode == 5 ? 0.9 : 1.0;
  n = normalize(n + (vT * bump.x + vB * bump.y) * relief);
  if (dot(n, v) < 0.02) n = normalize(n + v * (0.02 - dot(n, v)));

  // ── colour ──
  vec3 albedo = mix(vColor.rgb, vColor2.rgb, m) * shade;
  if (mode == 5) albedo = mix(vColor.rgb, vColor2.rgb, m * 0.14) * 0.5;                // water is seen by what it mirrors
  albedo *= 0.9 + drift * 0.24 + (drift - 0.5) * swell * 0.6;
  albedo *= 1.0 + (hash13(cell) - 0.5) * 0.07 * (1.0 - smoothstep(18.0, 50.0, dist));
  albedo *= 1.0 + bevel * 0.35;
  if (plant) albedo = mix(albedo, vec3(0.88, 0.47, 0.03) * shade, px.b) * (0.45 + 0.55 * vCorner.z);
  rough = clamp(rough + (1.0 - shade) * 0.18 + m * 0.08, 0.02, 1.0);

#ifdef CLEAR
  float rim = max(bevel * 0.35, frame), thin = mode == 5 || plant ? 0.0 : 1.0 - opacity;
  if (mode != 5 && uStudio < 0.5) albedo *= mix(mix(0.3, 1.0, opacity), 1.6, rim * thin);          // clear glass scatters hardly any of the light that falls on it, but its cut edge does
#endif

  // ── light ──
  float open, open2;
  vec3 at = vWorld + vN * 0.5;
  vec4 here = volume(at, open);
  float ao = (0.3 + 0.7 * open) * vCorner.z;
  vec3 block = here.rgb;
  if (uDetail > 0.5 && !plant) {
    // A second look one metre further out, bent by the relief: surfaces that face a lamp are brighter than those that look past it.
    vec4 there = volume(at + vN * 0.9 + (n - vN) * 1.3, open2);
    vec3 lum = vec3(0.35, 0.45, 0.2);
    float toward = (dot(there.rgb, lum) - dot(here.rgb, lum)) * smoothstep(0.2, 0.7, open2);
    block *= clamp(1.0 + toward * 3.2, 0.62, 1.45);
    ao *= 0.8 + 0.2 * open2;
  }
#ifdef CLEAR
  if (mode != 5 && uStudio < 0.5) block *= mix(0.2, 1.0, opacity * opacity);           // its lamps are seen in the mirror below, not as a haze on the pane
#endif
#ifdef DAY
  vec3 inPane = vec3(0.0);
  if (vMore.x > ${ROOM}.0 && uDay > 0.0) {
    vec3 unlit = mode == 2 ? mix(vColor.rgb, PANE, m) * shade : PANE + albedo * 0.25;
    inPane = here.a * windowByDay(albedo, rough, glow, unlit, mode == 2 ? m : 1.0, smoothstep(0.05, 0.35, here.a), cell, vUv.zw, v, vN, pixel);
  }
  if (here.a > 0.35 && dot(n, uSunDir) > 0.0) {
    if (uShadowParams.x < 0.5) { if (dist > 24.0) qlBeyond = mix(1.0, sunBeyond(at, 3), smoothstep(24.0, 40.0, dist)); }          // no shadow map at all
    else if (dist > uShadowParams.w * 0.75) qlBeyond = sunBeyond(at, 5);
  }
#endif
  vec3 color = qlLight(albedo, n, plant ? n : v, vWorld, cameraPosition, block, here.a, ao, rough, metal);           // leaves are no mirror, however flat one looks at them

  float soaked = plant ? 0.0 : uWet * here.a * smoothstep(0.55, 0.95, n.y) * smoothstep(0.1, 0.95, drift + shade * 0.12), slick = mix(rough, 0.1, soaked);
  vec3 gleam = vec3(0.0);
  if (uDetail > 0.5 && slick < 0.5 && dist < 70.0) {
    vec3 calm = normalize(mix(n, vN, soaked * 0.75));
    float fres = 0.04 + 0.96 * pow(1.0 - max(dot(calm, v), 0.0), 5.0);
    vec3 f0 = mix(vec3(fres), max(albedo, vec3(fres)), metal);
    gleam = mirrored(at, reflect(-v, calm)) * f0 * pow(1.0 - slick, 2.0) * (1.0 - smoothstep(45.0, 70.0, dist)) * (mode == 5 ? 0.9 : 0.6);
  }

  // ── what shines by itself ──
  if (glow > 0.0) {
    float power = 1.0;
    if (anim == 1) power = 0.72 + 0.28 * sin(uTime * 1.9 + dot(cell, vec3(0.31, 0.17, 0.23)));
    else if (anim == 2 && uSteady > 0.5) power = 0.86;                  // what it is on average
    else if (anim == 2) { float h = hash13(cell + 7.0), k = hash13(vec3(floor(uTime * (7.0 + h * 6.0)), h * 91.0, 3.0)); power = k > 0.86 ? 0.35 : 0.86 + k * 0.16; }
    if (mode == 2 && vMore.y < -0.5) { vec2 bulb = floor(vUv.zw * 4.0); power *= fract((bulb.x + bulb.y) * 0.25 - uTime * 0.9) < 0.5 ? 1.0 : 0.12; }
    vec3 shine;
    if (mode == 4) {                                                  // a tube: white hot in the middle, pure colour at the rim
      vec3 hot = mix(vColor.rgb, vec3(1.0), 0.34 * core);
      shine = hot * hot * mix(0.62, 1.25, core) * shade;
      // From near a tube has a body: darker where it turns away, a fine joint between two blocks, and not so bright that all of it is one white patch.
      float close = (1.0 - smoothstep(4.0, 14.0, dist)) * (1.0 - uStudio);
      if (close > 0.0) {
        vec2 joint = 0.5 - abs(fract(vUv.zw) - 0.5);
        float body = (0.55 + 0.45 * max(dot(vN, v), 0.0)) * (0.84 + 0.16 * vN.y + 0.1 * abs(vN.x)) * (0.72 + 0.28 * smoothstep(0.0, 0.05, min(joint.x, joint.y)));
        shine *= mix(1.0, body * mix(0.8, 0.62, core), close);
      }
    } else if (mode == 2) shine = vColor2.rgb * m * shade;
    else if (mode == 3) shine = vColor.rgb * (1.0 - m) * shade * shade;
    else shine = albedo;
    if (mode != 1) color *= 1.0 - 0.7 * clamp(glow * (mode == 2 ? m : mode == 3 ? 1.0 - m : 1.0), 0.0, 1.0);
    color += shine * glow * power * (uStudio > 0.5 ? 0.7 : 1.45);
  }
#ifdef DAY
  color += inPane;
#endif
  color = mix(color, uTint.rgb * (0.5 + 0.5 * dot(color, vec3(0.4))), uTint.a);
  if (uStudio > 0.5) { color = qlEncode(qlTone(color + gleam)); gleam = vec3(0.0); }

#ifdef CLEAR
  float facing = pow(1.0 - max(dot(n, v), 0.0), 4.0), alpha = clamp(opacity + (1.0 - opacity) * facing * 0.7 + bevel * 0.22 + rim * thin * 0.42 + (mode == 5 ? 0.0 : m * 0.1), 0.0, 1.0);
  if (mode != 5) alpha = max(alpha, 0.97 - smoothstep(0.1, 0.4, shade));   // the lead between the panes
  if (uTint.a > 0.0) alpha *= 0.62;
  if (plant && uStudio > 0.5) alpha = smoothstep(0.1, 0.6, px.a);                       // a picture of a plant has soft edges
  color = uStudio > 0.5 ? color : qlFog(color, vWorld, cameraPosition);
  if (mode != 5 && uTint.a == 0.0) color *= 0.7;                        // a pane lets light through instead of scattering it
  // The sky lies on a standing pane in slanted streaks that glide along as one walks by. They tell a finished window from a hole.
  if (thin > 0.0 && uStudio < 0.5 && uTint.a == 0.0 && abs(vN.y) < 0.5) {
    float s = fract((vUv.z + vUv.w * 0.8 + dot(cameraPosition, vec3(0.12, 0.1, 0.12))) * 0.31), soft = 0.012 + pixel * 0.4;
    float streak = smoothstep(0.0, soft, s) * smoothstep(0.2 + soft, 0.2, s) + smoothstep(0.27 - soft, 0.27, s) * smoothstep(0.32 + soft, 0.32, s);
    gleam += (mix(uFogColor, uSkyLight, 0.4) * here.a * 0.16 + here.rgb * here.rgb * 0.12) * streak * thin * (1.0 - rough);
  }
  float haze = uStudio > 0.5 ? 1.0 : exp(-dist * uFogDensity * 1.5);
  outColor = vec4(color * alpha + gleam * haze, alpha);
#else
  color += gleam;
  outColor = vec4(uStudio > 0.5 ? color : qlFog(color, vWorld, cameraPosition), 1.0);
#endif
}`;

/** Fills one column per block. sRGB colours become linear here, once. */
export function writeLooks(data, defs) {
  const c = new THREE.Color(), put = (row, num, x, y, z, w) => { const o = (row * NUMS + num) * 4; data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = w; };
  put(0, BLANK, 1, 1, 1, 1); put(1, BLANK, 1, 1, 1, 0); put(2, BLANK, 0.8, 0, 0, 1); put(3, BLANK, 0, 0, 0, 0); put(4, BLANK, 0, 0, 0, 0);
  for (let n = 1; n < NUMS; n++) {
    const d = defs[n];
    if (!d) continue;
    c.set(d.color); put(0, n, c.r, c.g, c.b, d.opacity ?? 1);
    c.set(d.color2 ?? d.color); put(1, n, c.r, c.g, c.b, d.glow ?? 0);
    put(2, n, d.rough ?? 0.8, d.metal ?? 0, Math.max(0, ANIMS.indexOf(d.anim ?? '')), d.scale ?? 1);
    const [side, top, bottom] = layersOf(d.pattern ?? 'flat');
    put(3, n, side, top, bottom, (GLOW_OF[d.pattern] ?? GLOW.ALL) + (isRoom(d) ? ROOM : 0));
    // Above zero: speed of a moving floor. -1: the bulbs of a marquee run.
    const plant = d.form === 'plant' ? PLANTS[d.pattern] : null;
    put(4, n, d.anim !== 'scroll' ? 0 : d.pattern === 'bulbs' ? -1 : d.push ? Math.hypot(...d.push) * (d.scale ?? 1) : 0, plant ? 0 : SWELL[d.pattern] ?? 0, plant?.sway ?? 0, 0);
    if (plant) data[(3 * NUMS + n) * 4 + 3] = d.glow ? GLOW.MIXED : GLOW.ALL;
  }
}

/** Everything the voxel materials share. shared: app.engine.uniforms. */
export function createLooks(renderer, shared) {
  const table = new THREE.DataTexture(new Float32Array(NUMS * ROWS * 4), NUMS, ROWS, THREE.RGBAFormat, THREE.FloatType);
  table.needsUpdate = true;
  const paint = emptyTexture(THREE.DataArrayTexture, SIZE, SIZE, LAYERS.length, {
    format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
  });
  const volume = { uVolRgb: { value: null }, uVolSd: { value: null }, uVolSize: { value: new THREE.Vector3(1, 1, 1) } };
  const own = { uLook: { value: table }, uPaint: { value: paint }, uDetail: { value: 2 }, uSteady: { value: 0 }, ...volume };
  const gl = renderer.getContext();
  const plants = new Uint8Array(NUMS), worldly = new Set();                 // worldly: every material that stands in the world and not in a picture of its own
  let painted = 0, day = false;

  /** lights: uniforms of another sky, for icons. clear: translucent, plants too. plants: nothing but plants. Without either no plant is drawn right. */
  function material({ clear = false, plants: leafy = false, lights = shared, studio = 0, ...extra } = {}) {
    const m = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, defines: clear ? { CLEAR: 1 } : leafy ? { PLANTS: 1 } : {},
      uniforms: { ...lights, ...own, uStudio: { value: studio }, uTint: { value: new THREE.Vector4(0, 0, 0, 0) } },
      ...(clear ? { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation } : {}), ...extra,
    });
    if (lights !== shared) return m;
    if (day) m.defines.DAY = 1;
    worldly.add(m);
    m.addEventListener('dispose', () => worldly.delete(m));
    return m;
  }

  return {
    volume, detail: own.uDetail, steady: own.uSteady, material,
    /** Whether the world has a day, with windows that follow the hour and shade beyond the shadows (voxels-glsl.js). The city has none, and blocks with a shader without all that. */
    setDay(on) {
      if (on === day) return;
      day = on;
      for (const m of worldly) { if (on) m.defines.DAY = 1; else delete m.defines.DAY; m.needsUpdate = true; }           // three.js keeps the program of the other kind
    },
    /** One function per material that makes a thing with its shader for the other kind of world, so the first journey there does not have to wait for it (engine-samples.js). */
    twins() {
      const dot = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Uint16Array(12), 4));
      return [...worldly].map(({ vertexShader, fragmentShader, uniforms, defines }) => () => {
        const { DAY, ...rest } = defines;
        return new THREE.Mesh(dot, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms, defines: DAY ? rest : { ...rest, DAY: 1 } }));
      });
    },
    /** 1 for every block number that is a plant. */
    plants,
    get painted() { return painted === LAYERS.length; },
    setBlocks(defs) {
      writeLooks(table.image.data, defs);
      table.needsUpdate = true;
      for (let n = 0; n < NUMS; n++) plants[n] = defs[n]?.form === 'plant' ? 1 : 0;
    },
    setLayer(i, bytes) {
      uploadBox(renderer, paint, gl.TEXTURE_2D_ARRAY, 0, 0, i, SIZE, SIZE, 1, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      if (++painted === LAYERS.length) gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    },
    /** All layers must be sent again after the graphics context was lost. */
    forget() { painted = 0; },
  };
}
