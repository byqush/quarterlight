// Pieces of shader that several lights of the Float share. Colours are linear: teal, rose and the yellow of a bulb. Owner: W17.3.

export const COLORS = /* glsl */`
const vec3 TEAL = vec3(0.039, 0.672, 0.552);
const vec3 ROSE = vec3(1.0, 0.078, 0.198);
const vec3 BULB = vec3(1.0, 0.645, 0.195);
const vec3 INK = vec3(0.004, 0.0052, 0.0144);
vec3 duo(float k) { return mix(TEAL, ROSE, smoothstep(0.36, 0.64, k)); }
`;

export const HASH = /* glsl */`
float hash1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float hash3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
`;

/** The night around the globe: two sizes of stars, a faint band, and at the bottom the last quarter of daylight. wide: size of a pixel in radians. */
export const NIGHT = /* glsl */`
vec3 starLayer(vec3 dir, float scale, float chance, float size, float wide, float t) {
  vec3 cell = floor(dir * scale);
  float pick = hash3(cell);
  if (pick > chance) return vec3(0.0);
  float a = hash3(cell + 11.3), b = hash3(cell + 27.9), c = hash3(cell + 41.7);
  vec3 at = normalize(cell + 0.2 + 0.6 * vec3(a, b, c));
  float d = length(at - dir) / (max(wide, 0.0006) * size), shine = 0.1 + 0.9 * pow(c, 5.0);
  return mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.8, 0.6), a * a) * shine * (0.8 + 0.2 * sin(t * (0.8 + a) + b * 40.0)) * exp(-d * d * 1.5);
}
vec3 night(vec3 dir, float wide, float t) {
  vec3 col = INK * (0.55 + 0.35 * dir.y);
  float across = dot(dir, vec3(0.55, 0.62, 0.56));
  float milk = exp(-across * across * 11.0), cloud = sin(dir.x * 7.0 + 2.0 * sin(dir.z * 5.0)) * sin(dir.y * 9.0 + 1.7 * sin(dir.x * 4.0));
  col += vec3(0.016, 0.013, 0.03) * milk * (0.75 + 0.45 * cloud);
  col += starLayer(dir, 70.0, 0.05 + 0.06 * milk, 0.95, wide, t) * 1.5 + starLayer(dir.zxy, 32.0, 0.035, 1.35, wide, t) * 3.2;
  return col;
}
`;

/** How far a direction on the ring is from the place where the bulbs begin to burn (the north), 0..1. */
export const RING = /* glsl */`
float ringOrder(vec2 p) { return abs(atan(p.x, -p.y)) / 3.14159265; }
`;
