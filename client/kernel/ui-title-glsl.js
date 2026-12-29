// Shaders of the title: the room and its five lamps, the glass of the tube, dust, and the fall through the screen.
// All of them write linear light; bloom and the tone curve of the engine follow.

export const ROOM_VERT = /* glsl */`
attribute vec3 aColor;
attribute vec3 aMat;            // roughness, glow, rhythm
varying vec3 vColor, vMat, vAt, vNormal3;
void main() {
  mat4 world = modelMatrix;
  vColor = aColor;
  #ifdef USE_INSTANCING
    world = modelMatrix * instanceMatrix;
  #endif
  #ifdef USE_INSTANCING_COLOR
    vColor *= instanceColor.rgb;
  #endif
  vMat = aMat;
  vec4 at = world * vec4(position, 1.0);
  vAt = at.xyz;
  vNormal3 = normalize(mat3(world) * normal);
  gl_Position = projectionMatrix * viewMatrix * at;
}`;

export const ROOM_FRAG = /* glsl */`
varying vec3 vColor, vMat, vAt, vNormal3;
uniform float uTime, uGlow, uFloorY;
uniform vec3 uLampAt[5], uLampDir[5], uLampColor[5];
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec3 at = vAt, eye = cameraPosition, n = normalize(vNormal3), albedo = vColor;
  float rough = vMat.x, alpha = 1.0;
  #ifdef MIRROR
    at.y = 2.0 * uFloorY - at.y; eye.y = 2.0 * uFloorY - eye.y; n.y = -n.y;       // lit as the upright original
    if (vAt.y > uFloorY) discard;
  #endif
  vec3 v = normalize(eye - at);
  #ifdef FLOOR
    vec2 tile = at.xz / 0.52 + vec2(0.5, 0.18), cell = floor(tile), f = abs(fract(tile) - 0.5);
    float check = mod(cell.x + cell.y, 2.0), chip = hash(floor(at.xz * 150.0)), line = smoothstep(0.482, 0.497, max(f.x, f.y));
    albedo = mix(vec3(0.03, 0.024, 0.055), vec3(0.15, 0.085, 0.11), check) + step(0.9, chip) * vec3(0.045, 0.035, 0.03);
    albedo = mix(albedo, vec3(0.008), line);
    rough = 0.22 + 0.25 * hash(cell) + 0.4 * line;
    n = normalize(n + vec3(hash(cell + 3.0) - 0.5, 0.0, hash(cell + 7.0) - 0.5) * 0.02);
  #endif
  vec3 light = vec3(0.012, 0.013, 0.026) * (0.6 + 0.4 * n.y), shine = vec3(0.0);
  float power = exp2(9.0 * (1.0 - rough) + 1.0);
  for (int i = 0; i < 5; i++) {
    vec3 l = uLampAt[i] - at;
    float d2 = dot(l, l) + 0.015, d = sqrt(d2);
    l /= d;
    float face = max(dot(-l, uLampDir[i]) * 0.72 + 0.28, 0.0), lit = max(dot(n, l) * 0.85 + 0.15, 0.0);
    vec3 e = uLampColor[i] * face / d2;
    light += e * lit;
    shine += e * pow(max(dot(n, normalize(l + v)), 0.0), power) * (power + 8.0) * 0.012 * step(0.0, dot(n, l));
  }
  float fres = pow(1.0 - max(dot(n, v), 0.0), 5.0);
  float contact = smoothstep(-0.05, 0.35, at.y - uFloorY) * 0.55 + 0.45;
  #ifdef FLOOR
    contact = 1.0;
    float under = smoothstep(0.62, 0.2, length(max(abs(at.xz - vec2(0.0, -0.05)) - vec2(0.3, 0.32), 0.0)) * 3.0);
    contact *= 1.0 - 0.6 * under;
    alpha = mix(0.86, 0.36, clamp(fres * 1.6 + 0.35 * (1.0 - rough), 0.0, 1.0));
  #endif
  vec3 c = albedo * light * contact + shine * (0.35 + fres * 2.0) * (1.0 - rough);
  float beat = vMat.z, pulse = 1.0;
  if (beat > 1.5 && beat < 2.5) pulse = 0.35 + 0.65 * smoothstep(-0.2, 0.4, sin(uTime * 5.2));            // start button
  else if (beat > 2.5 && beat < 3.5) pulse = 0.8;
  else if (beat > 3.9 && beat < 4.9) pulse = 0.3 + 0.9 * smoothstep(0.35, 0.75, sin((uTime * 0.7 + beat) * 6.2832));   // bulbs run after each other
  else if (beat > 4.95) pulse = 1.0 + 7.0 * pow(max(sin(uTime * 0.9 + dot(vAt, vec3(16.0, 9.0, 0.0))), 0.0), 60.0);     // a glint wanders over the coin
  c += vColor * vMat.y * pulse * uGlow;
  float far = distance(at, eye);
  c = mix(vec3(0.0035, 0.003, 0.008), c, exp(-max(far - 3.2, 0.0) * 0.16));
  gl_FragColor = vec4(c, alpha);
}`;

export const GLASS_VERT = /* glsl */`
varying vec2 vUv;
varying vec3 vAt, vNormal3;
void main() {
  vUv = uv;
  vec4 at = modelMatrix * vec4(position, 1.0);
  vAt = at.xyz;
  vNormal3 = normalize(mat3(modelMatrix) * normalize(vec3(position.x * 0.5, position.y * 0.5, 1.0)));
  gl_Position = projectionMatrix * viewMatrix * at;
}`;

export const GLASS_FRAG = /* glsl */`
varying vec2 vUv;
varying vec3 vAt, vNormal3;
uniform sampler2D tMap;
uniform float uTime, uPower;
void main() {
  vec2 p = vUv * 2.0 - 1.0, q = p * (1.0 + dot(p, p) * vec2(0.018, 0.022)), uv = q * 0.5 + 0.5;
  vec2 px = vec2(1.0 / 640.0, 1.0 / 480.0);
  vec3 c = texture2D(tMap, uv).rgb;
  c.r = mix(c.r, texture2D(tMap, uv + vec2(px.x * 1.1, 0.0)).r, 0.7);          // the three beams never quite meet
  c.b = mix(c.b, texture2D(tMap, uv - vec2(px.x * 1.1, 0.0)).b, 0.7);
  vec3 halo = vec3(0.0);
  for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; halo += texture2D(tMap, uv + vec2(cos(a), sin(a)) * px * 7.0).rgb; }
  c = c * 1.25 + halo * 0.06;
  float rows = uv.y * 240.0, fine = 1.0 - smoothstep(0.25, 0.7, fwidth(rows));
  c *= 1.0 - fine * 0.34 * (0.5 + 0.5 * cos(rows * 6.2832));
  float roll = fract(uv.y * 0.5 + uTime * 0.09);
  c *= 1.0 + 0.1 * smoothstep(0.9, 1.0, roll);
  c += vec3(0.0035, 0.02, 0.0165) * (1.0 - 0.6 * dot(p, p));
  vec2 edge = smoothstep(vec2(1.0), vec2(0.93), abs(q));
  vec2 corner = max(abs(p) - vec2(0.9, 0.87), 0.0) / vec2(0.1, 0.13);
  c *= edge.x * edge.y * smoothstep(1.02, 0.86, length(corner)) * uPower;
  vec3 v = normalize(cameraPosition - vAt), n = normalize(vNormal3);
  float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
  c += vec3(0.08, 0.036, 0.016) * fres + vec3(0.004, 0.0025, 0.0018) * smoothstep(0.55, 1.0, dot(reflect(-v, n), normalize(vec3(-0.35, 0.75, 0.55))));
  gl_FragColor = vec4(c, 1.0);
}`;

export const PLAIN_VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export const SHAFT_FRAG = /* glsl */`
varying vec2 vUv;
uniform float uTime;
void main() {
  float bars = smoothstep(0.0, 0.05, abs(fract(vUv.x * 3.0) - 0.0)) * smoothstep(1.0, 0.95, fract(vUv.x * 3.0));
  float a = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x) * pow(1.0 - vUv.y, 1.5) * mix(bars, 1.0, smoothstep(0.0, 0.7, vUv.y));
  a *= 0.85 + 0.15 * sin(vUv.x * 9.0 + uTime * 0.23);
  gl_FragColor = vec4(vec3(1.0, 0.42, 0.16) * a * 0.045, 1.0);
}`;

export const DUST_VERT = /* glsl */`
attribute float aSeed;
uniform float uTime, uSize, uFloorY;
uniform vec3 uLampAt[5], uLampColor[5];
varying vec3 vColor;
void main() {
  vec3 p = position;
  float t = uTime * (0.012 + 0.02 * aSeed) + aSeed * 40.0;
  p += vec3(sin(t * 3.1 + aSeed * 9.0) * 0.16, sin(t * 2.3) * 0.12, cos(t * 2.7 + aSeed * 5.0) * 0.16);
  p.y = mod(p.y - uTime * 0.008 * (0.4 + aSeed), 2.5);
  vec4 at = modelMatrix * vec4(p, 1.0);
  vec3 c = vec3(0.0);
  for (int i = 0; i < 4; i++) { vec3 l = uLampAt[i] - at.xyz; c += uLampColor[i] / (dot(l, l) + 0.12); }
  float beam = smoothstep(0.55, 0.0, abs(at.y - uFloorY - (2.2 - (p.z + 0.5) * 0.66))) * smoothstep(0.75, 0.25, abs(p.x + 1.62 - (p.z + 0.5) * 0.36)) * step(p.z, 1.9);
  vColor = c * 0.3 * (0.35 + aSeed) + vec3(0.55, 0.23, 0.08) * beam;
  vec4 view = viewMatrix * at;
  gl_Position = projectionMatrix * view;
  gl_PointSize = clamp((0.0035 + 0.004 * aSeed) * uSize * 1.6 / -view.z, 1.0, 14.0);
  vColor *= smoothstep(0.5, 1.4, -view.z);
}`;

export const DUST_FRAG = /* glsl */`
varying vec3 vColor;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(vColor * smoothstep(1.0, 0.0, d), 1.0);
}`;

// A square shaft of blocks with lamps in its walls, seen while falling. uIn: how much of it covers the room. uHole: the way out, 0 closed to 1 open.
export const WARP_FRAG = /* glsl */`
varying vec2 vUv;
uniform float uTravel, uIn, uHole, uAspect, uTwist;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 lamp(float k) {
  if (k < 0.34) return vec3(1.0, 0.36, 0.1);
  if (k < 0.62) return vec3(1.0, 0.68, 0.24);
  if (k < 0.78) return vec3(0.06, 0.72, 0.58);
  if (k < 0.9) return vec3(1.0, 0.12, 0.26);
  return vec3(0.2, 0.46, 1.0);
}
void main() {
  vec2 p = (vUv * 2.0 - 1.0) * vec2(uAspect, 1.0);
  float s = sin(uTwist), k = cos(uTwist);
  p = mat2(k, -s, s, k) * p;
  float side = max(abs(p.x), abs(p.y)), z = 1.0 / max(side, 0.004);
  bool flat_ = abs(p.y) > abs(p.x);
  float along = (flat_ ? p.x / abs(p.y) : p.y / abs(p.x)), wall = flat_ ? (p.y > 0.0 ? 0.0 : 1.0) : (p.x > 0.0 ? 2.0 : 3.0);
  vec2 grid = vec2((along + 1.0) * 4.0, z * 1.7 + uTravel), cell = floor(grid), f = fract(grid);
  float h = hash(cell + wall * 17.0), far = exp(-z * 0.2), soft = clamp(fwidth(grid.y) * 1.4, 0.02, 0.5);
  float gap = smoothstep(0.0, 0.05 + soft * 0.3, f.y) * smoothstep(1.0, 0.95 - soft * 0.3, f.y) * smoothstep(0.0, 0.045, f.x) * smoothstep(1.0, 0.955, f.x);
  vec3 c = mix(vec3(0.004, 0.004, 0.012), vec3(0.02, 0.01, 0.022), hash(cell + 5.0 + wall)) * (0.5 + gap);
  float lit = step(0.84, h);
  c += lamp(hash(cell + 9.0 + wall)) * lit * gap * (0.25 + 0.95 * hash(cell + 2.0) * hash(cell + 4.0) * 2.0);
  float rail = smoothstep(0.93, 0.985, abs(along));
  c += vec3(1.0, 0.62, 0.2) * rail * (0.06 + 0.9 * step(0.6, fract(z * 0.85 + uTravel * 0.5)));
  c *= far * 1.5;
  c += vec3(1.0, 0.5, 0.22) * exp(-side * 9.0) * 0.85;
  float open = uHole * uHole * (uAspect + 0.4), rim = exp(-abs(side - open) * 14.0) * step(0.001, uHole) * (1.0 - uHole);
  c += vec3(1.0, 0.72, 0.4) * rim * 2.0;
  float alpha = uIn * smoothstep(open - 0.02, open + 0.02, side + (uHole <= 0.0 ? 1.0 : 0.0));
  gl_FragColor = vec4(c, alpha);
}`;
