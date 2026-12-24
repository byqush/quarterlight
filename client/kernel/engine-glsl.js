// The one lighting model of Quarterlight. Voxels, props, characters and water all include these two strings,
// so everything in a world agrees about sun, sky, block light, wet streets and fog.
// Output is linear, scene-referred colour: tone mapping and sRGB happen once, at the end of post-processing.

/** Uniform declarations. The values live in app.engine.uniforms and are shared by reference by every material. */
export const QL_UNIFORMS = /* glsl */`
uniform float uTime;
uniform vec3 uSunDir;        // towards the sun or moon, unit length
uniform vec3 uSunColor;      // already multiplied by its power and by clouds
uniform vec3 uSkyLight;      // light arriving from above
uniform vec3 uGroundLight;   // light bounced from below
uniform vec3 uFogColor;
uniform vec3 uFogSun;        // fog colour when looking towards the sun
uniform float uFogDensity;
uniform float uFogHeight;    // fog thins out above this height, metres
uniform float uWet;          // 0 dry .. 1 soaked
uniform float uNight;        // 0 day .. 1 night
uniform float uPale;         // 0 up to a soft morning .. 1 noon: how far pale ground is held back
uniform float uDay;          // 0 from dusk to dawn .. 1 by day: how many of the lamps behind windows are out
uniform highp sampler2DShadow uShadowMap;   // compares by itself and blends four neighbours
uniform mat4 uShadowMatrix;  // world to shadow map texture space
uniform vec4 uShadowParams;  // x: 1 when shadows are on, y: one texel, z: depth bias, w: fade distance
`;

export const QL_FUNCS = /* glsl */`
// How much sun there is where the shadow map does not reach. Blocks in a world with a day know better and set it before they ask for light (voxels-glsl.js).
#ifndef DAY
const
#endif
float qlBeyond = 1.0;
float qlShadow(vec3 wp, vec3 n, vec3 eye) {
  if (uShadowParams.x < 0.5) return qlBeyond;
  float d = distance(wp, eye), fade = smoothstep(uShadowParams.w * 0.75, uShadowParams.w, d);
  if (fade >= 1.0) return qlBeyond;
  vec4 sp = uShadowMatrix * vec4(wp + n * 0.06, 1.0);
  vec3 s = sp.xyz / sp.w;
  if (s.x <= 0.0 || s.x >= 1.0 || s.y <= 0.0 || s.y >= 1.0 || s.z >= 1.0) return qlBeyond;
  vec2 rim = abs(s.xy - 0.5) * 2.0;
  fade = max(fade, smoothstep(0.88, 1.0, max(rim.x, rim.y)));       // the map follows the viewer in steps: its border must not show
  float z = s.z - uShadowParams.z, t = uShadowParams.y, lit = 0.0;
  lit += texture(uShadowMap, vec3(s.xy + vec2(-0.375, -1.125) * t, z));
  lit += texture(uShadowMap, vec3(s.xy + vec2(1.125, -0.375) * t, z));
  lit += texture(uShadowMap, vec3(s.xy + vec2(0.375, 1.125) * t, z));
  lit += texture(uShadowMap, vec3(s.xy + vec2(-1.125, 0.375) * t, z));
  return mix(lit * 0.25, qlBeyond, fade);
}

// albedo  linear surface colour        n     unit normal, world space      v    unit vector from surface to eye
// block   coloured block light 0..1+    sky   0..1 how much open sky the point sees      ao   0..1 ambient occlusion
vec3 qlLight(vec3 albedo, vec3 n, vec3 v, vec3 wp, vec3 eye, vec3 block, float sky, float ao, float rough, float metal) {
  float up = n.y * 0.5 + 0.5;
  float soaked = uWet * sky * smoothstep(0.55, 0.95, n.y);
  albedo *= 1.0 - 0.35 * soaked;
  rough = mix(rough, 0.12, soaked);
  vec3 ambient = mix(uGroundLight, uSkyLight, up) * (sky * sky * 0.92 + 0.08);
  float ndl = max(dot(n, uSunDir), 0.0);
  // Snow, sand and pale stone at noon lie on the shoulder of the tone curve, where every drift looks the same. They take a step back, and their relief counts for more.
  float noon = uPale * max(1.0 - 2.5 * uNight, 0.0);               // never in a studio: portraits and icons bring their own light and set uNight to 0.4
  float pale = noon * sky * smoothstep(0.3, 0.65, dot(albedo, vec3(0.2126, 0.7152, 0.0722)));
  albedo *= 1.0 - 0.28 * pale;
  ndl = max(ndl + 3.0 * pale * smoothstep(0.86, 0.98, n.y) * (ndl - uSunDir.y), 0.0);
  float sun = ndl > 0.0 && sky > 0.0 ? qlShadow(wp, n, eye) * smoothstep(0.35, 0.85, sky) : 0.0;
  vec3 glow = block * block * 2.4 + block * 0.25;                  // lamps fall off softly and pool near their source
  glow *= 1.0 - 0.8 * noon * sky;                                  // under an open noon sky a lamp lights nothing
  glow *= 0.86 + 0.16 * n.y + 0.07 * abs(n.x);                     // the grid does not know where a lamp hangs, but faces must stay apart
  vec3 diffuse = albedo * (1.0 - 0.7 * metal) * (ambient * ao + glow * mix(ao, 1.0, 0.35) + uSunColor * ndl * sun);
  vec3 h = normalize(uSunDir + v);
  float power = exp2(9.0 * (1.0 - rough) + 1.0), fres = pow(1.0 - max(dot(n, v), 0.0), 5.0);
  vec3 f0 = mix(vec3(0.04), albedo, metal);
  vec3 spec = f0 * uSunColor * sun * pow(max(dot(n, h), 0.0), power) * (power + 2.0) * 0.06;
  vec3 r = reflect(-v, n);
  vec3 far = mix(uFogColor, uFogSun, pow(max(dot(r, uSunDir), 0.0), 3.5)) * 1.3;
  vec3 env = mix(uGroundLight * 0.7, mix(far, uSkyLight, smoothstep(0.0, 0.7, r.y)), smoothstep(-0.3, 0.12, r.y)) * sky + glow * (0.5 + soaked);
  vec3 mirror = env * (f0 + (1.0 - f0) * fres) * (1.0 - rough) * (1.0 - rough * 0.5) * ao;
  return diffuse + spec + mirror * mix(0.8, 1.6, metal);
}

vec3 qlFog(vec3 color, vec3 wp, vec3 eye) {
  vec3 ray = wp - eye;
  float dist = length(ray);
  float fall = 0.028, y = max((max(wp.y, 0.0) + max(eye.y, 0.0)) * 0.5 - uFogHeight, 0.0);
  float amount = 1.0 - exp(-pow(dist * uFogDensity * exp(-y * fall), 1.35));
  float toSun = pow(max(dot(ray / max(dist, 0.001), uSunDir), 0.0), 3.5);
  return mix(color, mix(uFogColor, uFogSun, toSun), clamp(amount, 0.0, 1.0));
}
`;
