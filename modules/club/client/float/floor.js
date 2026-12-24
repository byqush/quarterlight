// The lit dance floor: one disc, one shader. Rings of glass tiles that burn on the beat, flare under a good jump, mirror the bulbs above, and at a
// full ring shrink away one after the other until people float over the stars. Owner: W17.3.
import { GLOBE } from '../../shared/defs/float.js';
import { COLORS, HASH, NIGHT, RING } from './glsl.js';

export const RINGS = 10, WIDE = GLOBE.disc / RINGS, ACROSS = 64;       // rings of tiles, width of one, columns of the little texture
const BEAMS = 8;                          // spots on the floor

/** Tiles in a ring: about as long as they are wide. The middle is one round tile. */
const tilesIn = ring => (ring === 0 ? 1 : ring * 6);
/** Which tile lies at a place relative to the middle: index into the texture, -1 beside the floor. */
export function tileAt(x, z) {
  const ring = Math.floor(Math.hypot(x, z) / WIDE);
  if (ring >= RINGS) return -1;
  const n = tilesIn(ring), turn = Math.atan2(z, x) / (Math.PI * 2) + 0.5;
  return ring * ACROSS + Math.min(n - 1, Math.floor(turn * n));
}

const VERT = /* glsl */`
varying vec3 vWorld;
varying vec2 vAt;
void main() {
  vec4 at = modelMatrix * vec4(position, 1.0);
  vWorld = at.xyz;
  vAt = position.xz;
  gl_Position = projectionMatrix * viewMatrix * at;
}`;

const FRAG = /* glsl */`
uniform sampler2D uTiles;
uniform float uTime, uStep, uPulse, uGroove, uDensity, uWave, uWaveAt, uHeart, uHeartFar, uRose, uWash, uShock, uOpen, uBulbs, uStars, uBeams, uSpill;
uniform vec4 uSpots[${BEAMS}];            // x, z, strength, 0 teal .. 1 rose
varying vec3 vWorld;
varying vec2 vAt;
${COLORS}${HASH}${NIGHT}${RING}
const float W = ${WIDE.toFixed(4)}, R = ${GLOBE.disc.toFixed(1)}, TURN = 6.2831853;

/** What one sees where a tile is gone: down a round shaft with rings of light, and at its end the night. */
vec3 below(vec3 dir, float wide) {
  vec2 d = dir.xz;
  float a = max(dot(d, d), 1e-5), b = dot(vAt, d), c = dot(vAt, vAt) - R * R, far = (-b + sqrt(max(b * b - a * c, 0.0))) / a, depth = -dir.y * far;
  vec3 deep = night(dir, wide, uTime) * uStars * 1.25;
  if (depth > 26.0) return deep;
  float line = abs(fract(depth / 6.5) - 0.5) * 6.5, fade = exp(-depth * 0.085);
  vec3 wall = vec3(0.004, 0.005, 0.011) + mix(TEAL, ROSE, step(13.0, depth)) * (exp(-(3.25 - line) * (3.25 - line) * 60.0) * 1.6 + exp(-(3.25 - line) * 2.2) * 0.07);
  return mix(deep, wall * fade, smoothstep(26.0, 21.0, depth));
}

void main() {
  float r = length(vAt);
  if (r > R) discard;
  float ring = floor(r / W), n = ring < 0.5 ? 1.0 : ring * 6.0, turn = (atan(vAt.y, vAt.x) / TURN + 0.5) * n, tile = min(floor(turn), n - 1.0);
  // place inside the tile, in metres from its middle, and the distance to its edge
  vec2 q = ring < 0.5 ? vAt : vec2((fract(r / W) - 0.5) * W, (fract(turn) - 0.5) / n * TURN * r);
  float wideTile = ring < 0.5 ? 0.0 : TURN * r / n;
  float edge = ring < 0.5 ? W - r : min(W * 0.5 - abs(q.x), wideTile * 0.5 - abs(q.y));
  float px = max(fwidth(r), 0.0005), own = hash2(vec2(ring * 7.0 + 3.0, tile));

  vec3 eye = vWorld - cameraPosition;
  float dist = length(eye);
  vec3 dir = eye / dist;

  // full ring: the tiles draw together and are gone, from the middle outwards
  float gone = smoothstep(0.0, 0.34, uOpen * 1.36 - ring / 10.0 * 0.8 - own * 0.2), keep = (ring < 0.5 ? W + 0.01 : 0.8) * gone;
  if (uOpen > 0.001 && edge < keep) {
    float rim = exp(-(keep - edge) * 14.0) * (1.0 - gone) * step(0.01, gone);
    gl_FragColor = vec4(below(dir, px / dist) + mix(BULB, TEAL, gone) * rim * 0.9, 1.0);
    return;
  }

  vec4 data = texture2D(uTiles, vec2((tile + 0.5) / ${ACROSS}.0, (ring + 0.5) / ${RINGS}.0));
  float seam = smoothstep(0.03, 0.03 + px * 1.5, edge), frame = smoothstep(0.1, 0.03, edge) * seam;
  float lamp = 0.34 + 0.66 * exp(-dot(q, q) * 2.2);                        // the bulb under the middle of the glass
  vec3 house = mix(TEAL, ROSE, smoothstep(0.5 - 0.5 * uRose, 0.5 - 0.5 * uRose + 0.02, 1.0 - hash2(vec2(tile + 1.7, ring + uStep))) * step(0.01, uRose));

  vec3 light = house * step(hash2(vec2(ring + uStep * 1.37, tile + uStep * 0.61)), uDensity) * uPulse * uGroove * 0.85;
  light += TEAL * data.g * (0.1 + 0.75 * uPulse) * (1.0 - uHeart * 0.6);                             // everybody has a tile
  float run = ring - uWaveAt;
  light += duo(uRose) * uWave * exp(-run * run * 1.6) * 0.5;
  light += ROSE * uHeart * smoothstep(uHeartFar + 1.5, uHeartFar - 4.0, (ring + 0.5) * W) * (0.5 + 0.35 * own);
  float drift = sin(vAt.x * 0.31 + uTime * 0.5) + sin(vAt.y * 0.27 - uTime * 0.41) + sin((vAt.x + vAt.y) * 0.17 + uTime * 0.23);
  light += duo(0.5 + 0.3 * drift) * uWash * (0.1 + 0.16 * own);
  if (uShock >= 0.0) { float s = (ring + 0.5) * W - uShock * 15.0; light += mix(TEAL, vec3(1.0), 0.45) * exp(-s * s * 0.16) * exp(-uShock * 1.2) * 2.2; }
  light += mix(BULB, vec3(1.0, 0.9, 0.7), data.r * 0.5) * data.r * 1.9;
  vec3 col = light * lamp * seam;

  // the glass itself: nearly black, a little chrome between the tiles, and a mirror for whoever looks along it
  vec3 up = reflect(dir, vec3(0.0, 1.0, 0.0));
  float fres = 0.05 + 0.95 * pow(1.0 - max(-dir.y, 0.0), 4.0), t = ${(GLOBE.ring.y - GLOBE.floor - GLOBE.ring.h / 2).toFixed(2)} / max(up.y, 0.02);
  vec2 hit = vAt + up.xz * t;
  float miss = length(hit) - ${GLOBE.ring.r.toFixed(2)}, soft = 0.22 + t * 0.012, burns = smoothstep(uBulbs + 0.004, uBulbs - 0.004, ringOrder(hit)) * step(0.004, uBulbs);
  float beads = 0.55 + 0.45 * cos(atan(hit.x, -hit.y) * ${GLOBE.ring.bulbs}.0);
  col += BULB * exp(-miss * miss / (soft * soft)) * burns * mix(beads, 0.6, smoothstep(12.0, 40.0, t)) * fres * 2.2 * seam;
  col += BULB * uBulbs * 0.012 * exp(-abs(r - ${GLOBE.ring.r.toFixed(1)}) * 0.25);                   // what the bulbs throw down
  col += (vec3(0.0055, 0.0065, 0.013) + vec3(0.012, 0.016, 0.03) * fres) * (0.6 + 0.4 * own) * seam;
  col += (vec3(0.02, 0.026, 0.036) + duo(uRose) * uSpill * 0.05) * frame;
  for (int i = 0; i < ${BEAMS}; i++) {
    vec2 d = vAt - uSpots[i].xy;
    col += mix(TEAL, ROSE, uSpots[i].w) * uSpots[i].z * uBeams * exp(-dot(d, d) * 0.5) * (0.1 + 0.9 * seam);
  }
  gl_FragColor = vec4(col, 1.0);
}`;

export function createFloor({ THREE, uniforms }) {
  const bytes = new Uint8Array(ACROSS * RINGS * 4), tiles = new THREE.DataTexture(bytes, ACROSS, RINGS, THREE.RGBAFormat);
  tiles.magFilter = tiles.minFilter = THREE.NearestFilter;
  tiles.needsUpdate = true;
  const spots = Array.from({ length: BEAMS }, () => new THREE.Vector4());
  const material = new THREE.ShaderMaterial({ name: 'club.floor', vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...uniforms, uTiles: { value: tiles }, uSpots: { value: spots } } });
  const geometry = new THREE.CircleGeometry(GLOBE.disc + 0.05, 72).rotateX(-Math.PI / 2), mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'club.floor';
  mesh.position.set(GLOBE.x, GLOBE.floor + 0.02, GLOBE.z);

  const heat = new Float32Array(ACROSS * RINGS), aim = new Float32Array(ACROSS * RINGS), burning = new Set(), stood = new Set(), now = new Set();
  let changed = false;

  /** A tile takes fire and gives half of it to its neighbours. Without flashes it glows up instead of jumping. */
  function kindle(i, strength, flashes) {
    if (i < 0) return;
    if (flashes) heat[i] = Math.max(heat[i], strength); else aim[i] = Math.max(aim[i], strength);
    burning.add(i);
  }
  return {
    mesh, spots,
    flare(x, z, strength, flashes) {
      const dx = x - GLOBE.x, dz = z - GLOBE.z;
      kindle(tileAt(dx, dz), strength, flashes);
      for (let a = 0; a < 6; a++) kindle(tileAt(dx + Math.cos(a * 1.047) * WIDE, dz + Math.sin(a * 1.047) * WIDE), strength * 0.34, flashes);
    },
    /** people: whoever stands on the floor, called a few times a second. */
    stand(people) {
      now.clear();
      for (const p of people) if (p.y > GLOBE.floor - 0.5 && p.y < GLOBE.floor + 2.4) { const i = tileAt(p.x - GLOBE.x, p.z - GLOBE.z); if (i >= 0) now.add(i); }
      for (const i of stood) if (!now.has(i)) { bytes[i * 4 + 1] = 0; stood.delete(i); changed = true; }
      for (const i of now) if (!stood.has(i)) { bytes[i * 4 + 1] = 255; stood.add(i); changed = true; }
    },
    update(dt, flashes) {
      const cool = Math.exp(-(flashes ? 3 : 0.9) * dt), warm = 1 - Math.exp(-1.6 * dt);
      for (const i of burning) {
        if (aim[i] > heat[i] + 0.02) heat[i] += (aim[i] - heat[i]) * warm; else { aim[i] = 0; heat[i] *= cool; }
        if (heat[i] < 0.01 && !aim[i]) { heat[i] = 0; burning.delete(i); }
        bytes[i * 4] = Math.min(255, heat[i] * 255);
        changed = true;
      }
      if (changed) { tiles.needsUpdate = true; changed = false; }
    },
    dispose() { geometry.dispose(); material.dispose(); tiles.dispose(); },
  };
}
