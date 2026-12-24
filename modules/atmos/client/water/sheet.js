// The sheet: one skin of foam, glitter and rings that lies 25 mm above every open liquid near the eye. The voxels draw the water itself.
//
// The world is cut into pieces of 32 x 32 columns. buildPiece turns one of them into boxes of 32 bytes each: narrow ones along the shore, which know
// how far away it is, and wide ones where there is nothing but water. All pieces around the eye go into one buffer: one draw call.
// Everything above createSheet is plain arithmetic and is tested in Node.
import { ORDER } from '../../../../shared/constants.js';
import { cellBoxes } from '../../../../shared/cells.js';
import { DRAW } from '../../shared/messages.js';
import { MOST } from './rings.js';

export const PIECE = 32;
export const SHORE = 4;                            // metres: further away from the shore than this is simply "open"
export const OPEN = -1;                            // key of a column nobody knows or that lies outside of the world: neither water nor shore
export const BYTES = 32;                           // per box
export const SIDE = { W: 1, E: 2, N: 4, S: 8, NW: 16, NE: 32, SW: 64, SE: 128 };
/** Added to a key: here stands something narrow, a post or a fence, and the water goes on around it. The voxels leave the whole cell out, the sheet fills it. */
export const GAP = 1 << 20;
const WIDE = PIECE + 2 * SHORE;                    // a piece with everything around it that can matter
const CORNERS = PIECE + 1;
const OPEN_BOX = 8, SHORE_BOX = 4;                 // longest boxes: the light of a lamp has to fit between two corners
const REACH = 96, SPARE = 8;                       // metres around the eye, and how far it may move until the pieces are chosen again
const LIFT = 0.025;
const PAINT = 256;                                 // pixels of the painted pattern, one side
const LIGHT_BOXES = 14;                            // per frame, whose light is looked up again
const SEND_MS = 160;

/**
 * Distance from every corner of a piece to the nearest place that is no water of this kind, 0..4 m, exact for the square cells.
 * keys: WIDE x WIDE columns, the piece in their middle. out: CORNERS x CORNERS.
 */
export function shoreField(keys, key, out, flat = new Float32Array(CORNERS * WIDE)) {
  // First along x: for every row of cells, how far the nearest dry cell of that row is.
  for (let z = 0; z < WIDE; z++) {
    for (let i = 0; i < CORNERS; i++) {
      const at = z * WIDE + i + SHORE;
      let d = SHORE;
      for (let k = 0; k < SHORE; k++) {
        const e = keys[at + k], w = keys[at - 1 - k];
        if ((e !== key && e !== OPEN) || (w !== key && w !== OPEN)) { d = k; break; }
      }
      flat[z * CORNERS + i] = d;
    }
  }
  // Then across the rows.
  for (let j = 0; j < CORNERS; j++) {
    for (let i = 0; i < CORNERS; i++) {
      let best = SHORE * SHORE;
      for (let k = 0; k < SHORE; k++) {
        const s = flat[(j + SHORE + k) * CORNERS + i], n = flat[(j + SHORE - 1 - k) * CORNERS + i], d = Math.min(s, n);
        if (d < SHORE) best = Math.min(best, d * d + k * k);
      }
      out[j * CORNERS + i] = Math.sqrt(best);
    }
  }
  return out;
}

/** Which of the eight neighbours of a cell are shore, as bits of SIDE. */
function sidesOf(keys, at, key) {
  const dry = k => keys[k] !== key && keys[k] !== OPEN;
  return (dry(at - 1) ? 1 : 0) | (dry(at + 1) ? 2 : 0) | (dry(at - WIDE) ? 4 : 0) | (dry(at + WIDE) ? 8 : 0)
    | (dry(at - WIDE - 1) ? 16 : 0) | (dry(at - WIDE + 1) ? 32 : 0) | (dry(at + WIDE - 1) ? 64 : 0) | (dry(at + WIDE + 1) ? 128 : 0);
}

const keys = new Int32Array(WIDE * WIDE), gaps = new Uint8Array(WIDE * WIDE), field = new Float32Array(CORNERS * CORNERS), used = new Uint8Array(PIECE * PIECE), rows = new Float32Array(CORNERS * WIDE);

const NOTHING = [0, 0];
/** What a shaped block looks like where the surface cuts through it: how far its four sides stay inside of the cell, in sixteenths. null: it fills the cell. */
export function footprint(cell) {
  for (const b of cellBoxes(cell)) {
    if (b[1] > 0.875 || b[4] <= 0.875) continue;
    if (b[0] === 0 && b[2] === 0 && b[3] === 1 && b[5] === 1) return null;
    return [b[0] * 16 << 4 | (1 - b[3]) * 16, b[2] * 16 << 4 | (1 - b[5]) * 16];
  }
  return NOTHING;                                  // it ends below the surface
}

/**
 * keyOf(x, z): 0 where there is no open liquid, OPEN where nothing is known, otherwise height of the top of the cell | number of the liquid << 8, with GAP for a shaped
 * block in the water. styleOf(number): small number of its look. cellAt(x, y, z): only asked for gaps. Returns null when there is nothing to draw, or a Uint8Array with BYTES per box:
 *   0-3 x, z (low, high)   4 top of the cell   5 length along x   6 along z   7 look   8 SIDE bits   9-10 footprint   11 0: open water, 1: gap with that footprint, 2: gap without   12-15 distance at the corners x0z0 x1z0 x0z1 x1z1
 *   16-31 light at the same corners (red, green, blue, sky), filled in by the caller
 */
export function buildPiece(keyOf, styleOf, x0, z0, cellAt) {
  const found = new Set();
  for (let z = 0; z < WIDE; z++) {
    for (let x = 0; x < WIDE; x++) {
      const is = keyOf(x0 + x - SHORE, z0 + z - SHORE), key = is > 0 ? is & ~GAP : is;
      keys[z * WIDE + x] = key;
      gaps[z * WIDE + x] = key === is ? 0 : 1;
      if (key > 0 && x >= SHORE && z >= SHORE && x < SHORE + PIECE && z < SHORE + PIECE) found.add(key);
    }
  }
  if (!found.size) return null;
  const out = [];
  used.fill(0);
  for (const key of found) {
    shoreField(keys, key, field, rows);
    for (let z = 0; z < PIECE; z++) for (let x = 0; x < PIECE; x++) if (used[z * PIECE + x] === 0 && keys[(z + SHORE) * WIDE + x + SHORE] === key) box(out, key, styleOf(key >> 8), x0, z0, x, z, cellAt);
  }
  return Uint8Array.from(out);
}

const corner = (x, z) => field[z * CORNERS + x];
const calm = (x, z) => corner(x, z) >= SHORE && corner(x + 1, z) >= SHORE && corner(x, z + 1) >= SHORE && corner(x + 1, z + 1) >= SHORE;

/** Puts down the largest box that starts in this cell. */
function box(out, key, style, x0, z0, x, z, cellAt) {
  const at = (cx, cz) => (cz + SHORE) * WIDE + cx + SHORE, free = (cx, cz) => used[cz * PIECE + cx] === 0 && keys[at(cx, cz)] === key && gaps[at(cx, cz)] === 0;
  let w = 1, d = 1, sides = 0, foot = null;
  if (gaps[at(x, z)]) { sides = sidesOf(keys, at(x, z), key); foot = footprint(cellAt(x0 + x, (key & 255) - 1, z0 + z)) ?? NOTHING; } else if (calm(x, z)) {
    const open = (cx, cz) => free(cx, cz) && calm(cx, cz), endX = Math.min(PIECE, (x & ~(OPEN_BOX - 1)) + OPEN_BOX), endZ = Math.min(PIECE, (z & ~(OPEN_BOX - 1)) + OPEN_BOX);
    while (x + w < endX && open(x + w, z)) w++;
    grow: for (; z + d < endZ; d++) for (let i = 0; i < w; i++) if (!open(x + i, z + d)) break grow;
  } else {
    sides = sidesOf(keys, at(x, z), key);
    // Along a straight quay the next cell looks the same: the distance changes only across.
    const same = (cx, cz, a, b) => free(cx, cz) && sidesOf(keys, at(cx, cz), key) === sides && a && b;
    const lone = (sides & 48 && !(sides & SIDE.N)) || (sides & 192 && !(sides & SIDE.S)), loneZ = (sides & 80 && !(sides & SIDE.W)) || (sides & 160 && !(sides & SIDE.E));
    const n = corner(x, z), s = corner(x, z + 1), e = corner(x + 1, z);
    if (n === e && s === corner(x + 1, z + 1) && !(sides & 3) && !lone) {
      while (w < SHORE_BOX && x + w < PIECE && same(x + w, z, corner(x + w + 1, z) === n, corner(x + w + 1, z + 1) === s)) w++;
    } else if (n === s && e === corner(x + 1, z + 1) && !(sides & 12) && !loneZ) {
      while (d < SHORE_BOX && z + d < PIECE && same(x, z + d, corner(x, z + d + 1) === n, corner(x + 1, z + d + 1) === e)) d++;
    }
  }
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) used[(z + j) * PIECE + x + i] = 1;
  const X = x0 + x, Z = z0 + z, far = (cx, cz) => Math.round(corner(cx, cz) / SHORE * 255);
  out.push(X & 255, X >> 8, Z & 255, Z >> 8, key & 255, w, d, style, sides, foot ? foot[0] : 0, foot ? foot[1] : 0, !foot ? 0 : foot === NOTHING ? 2 : 1, far(x, z), far(x + w, z), far(x, z + d), far(x + w, z + d), 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255);
}

/**
 * The pattern everything here is drawn with, tileable. r, g: slope of small waves. b: lace of foam. a: the net of light on the ground of a pool.
 * One picture is meant for some metres of water.
 */
export function paintWater(size = PAINT) {
  const out = new Uint8Array(size * size * 4);
  for (const row of painting(size, out)) void row;
  return out;
}
/** The same work, one row at a time: 40 ms are too many for one frame. */
function* painting(size, out) {
  const turn = Math.PI * 2;
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  // Sums of waves whose crests fit into the picture a whole number of times. cos(a + b) is taken apart, so that a pixel costs four products per wave.
  const waves = Array.from({ length: 14 }, () => {
    const a = random() * turn, f = 2 + random() * 9, kx = Math.round(Math.cos(a) * f) || 1, kz = Math.round(Math.sin(a) * f), k = Math.hypot(kx, kz), phase = random() * turn, high = k ** -0.55;
    const table = (n, fn, shift) => Float32Array.from({ length: size }, (_, i) => fn(n * i / size * turn + shift));
    return { sx: high * kx / k, sz: high * kz / k, cu: table(kx, Math.cos, phase), su: table(kx, Math.sin, phase), cv: table(kz, Math.cos, 0), sv: table(kz, Math.sin, 0) };
  });
  const cells = n => { const p = new Float32Array(n * n * 2); for (let i = 0; i < p.length; i++) p[i] = 0.15 + random() * 0.7; return [n, p]; };
  const coarse = cells(11), fine = cells(27), net = cells(9);
  /** Distance to the border between two cells of a random mosaic, 0 on it. */
  function border([n, p], u, v) {
    const x = u * n, y = v * n, cx = Math.floor(x), cy = Math.floor(y);
    let one = 9, two = 9;
    for (let j = -1; j <= 1; j++) {
      const row = (cy + j + n) % n * n;
      for (let i = -1; i <= 1; i++) {
        const o = (row + (cx + i + n) % n) * 2, dx = cx + i + p[o] - x, dy = cy + j + p[o + 1] - y, d = dx * dx + dy * dy;
        if (d < one) { two = one; one = d; } else if (d < two) two = d;
      }
    }
    return Math.sqrt(two) - Math.sqrt(one);
  }
  const clamp = v => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0, o = 0; y < size; y++, yield y) for (let x = 0; x < size; x++, o += 4) {
    const u = x / size, v = y / size;
    let gx = 0, gy = 0;
    for (let i = 0; i < waves.length; i++) { const w = waves[i], c = w.cu[x] * w.cv[y] - w.su[x] * w.sv[y]; gx += c * w.sx; gy += c * w.sz; }
    const bend = 0.012 * Math.sin((u * 2 + v) * turn), sway = 0.012 * Math.sin((v * 3 - u) * turn);
    const lace = Math.max(0, 1 - border(coarse, u + bend, v + sway) * 3.4), bubbles = Math.max(0, 1 - border(fine, u, v) * 2.6);
    out[o] = clamp(0.5 + gx * 0.16); out[o + 1] = clamp(0.5 + gy * 0.16);
    out[o + 2] = clamp(lace * 0.68 + bubbles * 0.36);
    out[o + 3] = clamp(Math.max(0, 1 - border(net, u + bend * 2, v + sway * 2) * 1.7) ** 2.4);
  }
}

/** What a liquid looks like from above. mode 0: water, 1: molten, 2: shines by itself. */
export const modeOf = def => (def.pattern === 'lava' || (def.hurt > 0 && def.glow > 0) ? 1 : def.glow > 0 ? 2 : 0);

// ═════════ shaders ═════════

/** The haze of the kernel (qlFog in engine-glsl.js), for materials of a module. */
const HAZE = /* glsl */`
uniform vec3 uSunDir, uFogColor, uFogSun;
uniform float uFogDensity, uFogHeight;
float hazeAt(vec3 wp, float dist) {
  float y = max((max(wp.y, 0.0) + max(cameraPosition.y, 0.0)) * 0.5 - uFogHeight, 0.0);
  return exp(-pow(dist * uFogDensity * exp(-y * 0.028), 1.35));
}
vec3 hazeColor(vec3 ray) { return mix(uFogColor, uFogSun, pow(max(dot(ray, uSunDir), 0.0), 3.5)); }
`;

const VERT = /* glsl */`
in vec4 aPlace, aBox, aSides, aFar, aLight0, aLight1, aLight2, aLight3;
uniform vec4 uLiquids[16];
uniform vec3 uBodies[16];
uniform vec4 uRings[${MOST}];
uniform int uRingCount;
uniform vec4 uRingBox;
out vec3 vWorld;
out vec2 vIn;                      // metres inside the box
out vec4 vLight;
flat out vec4 vFar, vSide, vDiagonal, vLiquid;
flat out vec4 vFoot;                // sides of the thing that stands in this cell, x0 z0 x1 z1. x0 above 1: nothing reaches the surface, below 0: no gap at all
flat out vec3 vBody;
flat out vec2 vSize;
flat out uint vRings;              // which rings can touch this box at all
void main() {
  vec2 origin = vec2(aPlace.x + aPlace.y * 256.0, aPlace.z + aPlace.w * 256.0);
  vSize = aBox.yz;
  vIn = position.xz * vSize;
  vWorld = vec3(origin.x + vIn.x, aBox.x - 0.125 + ${LIFT.toFixed(3)}, origin.y + vIn.y);
  vFar = aFar * ${SHORE.toFixed(1)};
  int sides = int(aSides.x + 0.5);
  vSide = vec4((sides & 1) != 0 ? 0.0 : 9.0, (sides & 2) != 0 ? 0.0 : 9.0, (sides & 4) != 0 ? 0.0 : 9.0, (sides & 8) != 0 ? 0.0 : 9.0);
  vDiagonal = vec4((sides & 16) != 0 ? 0.0 : 9.0, (sides & 32) != 0 ? 0.0 : 9.0, (sides & 64) != 0 ? 0.0 : 9.0, (sides & 128) != 0 ? 0.0 : 9.0);
  vLight = mix(mix(aLight0, aLight1, position.x), mix(aLight2, aLight3, position.x), position.z);
  vLiquid = uLiquids[int(aBox.w + 0.5)];
  vBody = uBodies[int(aBox.w + 0.5)];
  int gap = int(aSides.w + 0.5);
  vec2 low = floor(aSides.yz / 16.0);
  vFoot = gap == 0 ? vec4(-1.0) : gap == 2 ? vec4(9.0) : vec4(low, 16.0 - (aSides.yz - low * 16.0)) / 16.0;
  vRings = 0u;
  vec2 end = origin + vSize;
  if (uRingCount > 0 && end.x > uRingBox.x && end.y > uRingBox.y && origin.x < uRingBox.z && origin.y < uRingBox.w) {
    for (int i = 0; i < uRingCount; i++) {
      vec4 r = uRings[i];
      float reach = r.z * 1.25 + 0.4;
      vec2 near = clamp(r.xy, origin, end) - r.xy;
      if (dot(near, near) < reach * reach) vRings |= 1u << uint(i);
    }
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`;

const FRAG = /* glsl */`
layout(location = 0) out vec4 outColor;
in vec3 vWorld;
in vec2 vIn;
in vec4 vLight;
flat in vec4 vFar, vSide, vDiagonal, vLiquid, vFoot;
flat in vec3 vBody;
flat in vec2 vSize;
flat in uint vRings;
uniform sampler2D uPaint;
uniform float uTime, uDetail;
uniform vec3 uSunColor, uSkyLight;
uniform vec2 uWind;
uniform vec4 uRings[${MOST}];
uniform int uRingCount;
uniform highp sampler2DShadow uShadowMap;
uniform mat4 uShadowMatrix;
uniform vec4 uShadowParams;
${HAZE}

/** One look into the shadow map of the kernel; its own surfaces take four. */
float sunAt(float dist) {
  if (uShadowParams.x < 0.5) return 1.0;
  float far = smoothstep(uShadowParams.w * 0.75, uShadowParams.w, dist);
  if (far >= 1.0) return 1.0;
  vec4 p = uShadowMatrix * vec4(vWorld + vec3(0.0, 0.06, 0.0), 1.0);
  vec3 s = p.xyz / p.w;
  if (s.x <= 0.0 || s.x >= 1.0 || s.y <= 0.0 || s.y >= 1.0 || s.z >= 1.0) return 1.0;
  return mix(texture(uShadowMap, vec3(s.xy, s.z - uShadowParams.z)), 1.0, far);
}

/** Metres to the shore: exact for the last metre, read between the corners of the box beyond it. */
float shoreAt() {
  vec2 k = vIn / vSize, back = vSize - vIn;
  vec4 straight = vec4(vIn.x, back.x, vIn.y, back.y) + vSide, across = vec4(length(vIn), length(vec2(back.x, vIn.y)), length(vec2(vIn.x, back.y)), length(back)) + vDiagonal;
  float close = min(min(min(straight.x, straight.y), min(straight.z, straight.w)), min(min(across.x, across.y), min(across.z, across.w)));
  return close < 1.0 ? close : max(mix(mix(vFar.x, vFar.y, k.x), mix(vFar.z, vFar.w, k.x), k.y), 1.0);
}

/** Slope of all rings at this point. */
vec2 rings(vec2 at) {
  vec2 sum = vec2(0.0);
  for (int i = 0; i < uRingCount; i++) {
    if ((vRings & (1u << uint(i))) == 0u) continue;
    vec4 r = uRings[i];
    vec2 o = at - r.xy;
    float d = length(o), off = d - r.z, band = 0.3 + r.z * 0.22;
    if (abs(off) >= band) continue;
    float body = 1.0 - abs(off) / band;
    sum += o / max(d, 0.05) * cos(off * 13.0 / (1.0 + r.z * 0.16)) * body * body * r.w;
  }
  return sum;
}

void main() {
  vec3 ray = vWorld - cameraPosition;
  float dist = length(ray), fade = 1.0 - smoothstep(${(REACH - 26).toFixed(1)}, ${(REACH - 4).toFixed(1)}, dist);
  ray /= max(dist, 1e-3);
  if (fade <= 0.0) discard;
  vec2 at = vWorld.xz, drift = uWind * uTime * 0.02;
  float shore = shoreAt(), t = uTime, haze = hazeAt(vWorld, dist), sky = vLight.a * vLight.a;
  vec3 lamps = vLight.rgb * vLight.rgb * 2.4 + vLight.rgb * 0.25;                  // the same curve as on every other surface
  int mode = int(vLiquid.a + 0.5);
  vec4 one = texture(uPaint, at * 0.127 + drift + vec2(t * 0.011, t * 0.017)), two = texture(uPaint, at.yx * 0.31 - drift * 1.7 + vec2(t * 0.023, -t * 0.014));
  vec2 ripple = vRings != 0u ? rings(at) : vec2(0.0);
  vec2 slope = (one.rg + two.gr - 1.0);
  vec3 add = vec3(0.0), solid = vec3(0.0);
  float cover = 0.0;

  if (mode == 1) {
    // ── molten: the crust breaks where it touches the shore ──
    float breath = 0.5 + 0.5 * sin(t * 0.7 + one.b * 5.0 + (at.x + at.y) * 0.3), wide = 0.3 + 0.5 * one.b + 0.2 * breath;
    float seam = 1.0 - smoothstep(0.0, wide, shore), heart = 1.0 - smoothstep(0.0, wide * 0.35, shore);
    add = vLiquid.rgb * seam * seam * (0.7 + 0.6 * breath) * (0.5 + two.b) + vec3(1.0, 0.62, 0.2) * heart * (0.5 + 0.5 * breath);
    add += vLiquid.rgb * abs(dot(ripple, vec2(0.7))) * 2.0;
    outColor = vec4(add * haze * fade, 0.0);
    return;
  }

  float foot = 9.0;
  if (vFoot.x >= 0.0) { vec2 o = max(max(vFoot.xy - vIn, vIn - vFoot.zw), 0.0); foot = length(o); }
  vec3 above = mix(hazeColor(vec3(ray.x, 0.0, ray.z)), uSkyLight, 0.35) * sky + lamps * 0.7;       // what a small wave shows of its surroundings
  if (cameraPosition.y < vWorld.y) {
    // ── the ceiling of the water, seen from below: daylight comes in through a round window overhead, beyond it the surface is a dark mirror ──
    vec2 bend = slope * 0.55 + ripple * 0.5;
    vec3 n = normalize(vec3(bend.x, 1.0, bend.y));
    float up = dot(ray, n), window = smoothstep(0.58, 0.8, up);
    vec3 out_ = normalize(vec3(ray.x, max(ray.y, 0.05) * 0.8, ray.z) + n * 0.45);
    float sun = pow(max(dot(out_, uSunDir), 0.0), 40.0);
    vec3 day = (uSkyLight * 0.55 + uFogColor * 0.35 + uSunColor * sun * 1.6) * sky + lamps * 0.8;
    float web = min(one.a, two.a * 1.4);
    solid = day * window * (0.75 + 0.5 * web);
    add = (uSkyLight * 0.12 + uSunColor * 0.1) * sky * web * 0.8 + above * max(dot(ripple, -ray.xz), 0.0) * 0.5;
    if (mode == 2) add += vLiquid.rgb * web * 0.4;
    cover = window * 0.85;
    outColor = vec4((solid * cover + add) * fade, cover * fade);
    return;
  }

  vec3 lit = vec3(0.0), sun = uSunColor * (sky * sunAt(dist));
  float froth = 0.0, gap = 0.0, grazing = 1.0 - max(-ray.y, 0.0), mirror = 0.12 + 0.88 * grazing * grazing * grazing, close = 1.0 - smoothstep(18.0, 60.0, dist);
  if (vFoot.x >= 0.0) {
    // ── a cell that the voxels left open because a post stands in it: water as they paint it ──
    vec3 n = normalize(vec3(-slope.x * 0.7, 1.0, -slope.y * 0.7)), r = reflect(ray, n);
    float bare = 0.05 + 0.95 * pow(1.0 - max(dot(n, -ray), 0.0), 5.0);
    vec3 far = mix(uFogColor, uFogSun, pow(max(dot(r, uSunDir), 0.0), 3.5)) * 1.3;
    solid = vBody * 0.5 * (uSkyLight * (sky * 0.92 + 0.08) + lamps + sun * max(uSunDir.y, 0.0)) + (mix(far, uSkyLight, smoothstep(0.0, 0.7, r.y)) * sky + lamps * 0.55) * bare * 0.9 + lamps * 0.03;
    solid = mix(hazeColor(ray), solid, haze);
    gap = 0.9;
  }
  // ── small waves: one side catches the sky, the other shows the dark below ──
  float face = dot(slope, -ray.xz);
  add += above * max(face - 0.1, 0.0) * mirror * 0.55 * close;
  // ── rings ──
  float lean = dot(ripple, normalize(-ray.xz + 1e-4));
  add += (above + uSkyLight * sky * 0.18) * max(lean, 0.0) * (0.5 + 1.1 * mirror) * 2.2;
  cover = clamp(max(-lean, 0.0) * 1.3, 0.0, 0.6);

  // ── sun, moon and lamps on the crests ──
  if (uDetail > 0.5) {
    vec4 fine = texture(uPaint, at * 0.93 + drift * 2.0 + vec2(-t * 0.031, t * 0.026));
    vec2 keen = slope * 0.2 + (fine.rg - 0.5) * 0.5 + ripple * 0.35;
    vec3 n = normalize(vec3(-keen.x, 1.0, -keen.y)), h = normalize(uSunDir - ray);
    float hit = max(dot(n, h), 0.0), spark = smoothstep(0.9975, 0.9997, hit) * smoothstep(0.3, 0.75, fine.b + two.b * 0.4);
    add += min(sun, vec3(3.0)) * spark * (0.35 + 1.1 * mirror) * smoothstep(-0.02, 0.06, uSunDir.y);
    add += lamps * smoothstep(0.42, 0.75, face + two.b * 0.3) * mirror * 0.5 * close;
  }

  if (mode == 2) {
    // ── a liquid with light of its own: a slow net on its skin, brighter along the edge ──
    float web = min(one.a, two.a * 1.3);
    add += vLiquid.rgb * (web * 0.35 + (1.0 - smoothstep(0.0, 0.5, shore)) * (0.16 + 0.1 * sin(t * 0.9 + one.b * 6.0)));
  } else if (shore < ${SHORE.toFixed(1)} || foot < 1.0) {
    // ── foam: a seam that breathes along the shore, and thin lines that run up to it and dissolve ──
    float breath = 0.5 + 0.5 * sin(t * 0.85 + one.r * 7.0 + (at.x - at.y) * 0.21), wide = mix(0.16, 0.5, breath) * (0.65 + 0.7 * one.b);
    float lace = smoothstep(0.2, 0.62, two.b), film = 1.0 - smoothstep(wide * 0.3, wide, shore);
    float foam = film * (0.3 + 0.7 * lace) + (1.0 - smoothstep(0.0, 0.07, shore)) * 0.35;
    if (uDetail > 0.5) {
      float round_ = t * 0.075 + one.g * 0.35 + (at.x + at.y) * 0.012, run = fract(round_), line = mix(2.9, 0.35, run);
      float thin = 1.0 - smoothstep(0.0, 0.1 + 0.16 * run, abs(shore - line + (one.b - 0.5) * 0.5));
      foam += thin * lace * sin(run * 3.14159) * 0.42;
    }
    foam += (1.0 - smoothstep(0.02, 0.1 + 0.12 * breath, foot)) * (0.35 + 0.65 * lace);
    foam = clamp(foam, 0.0, 1.0) * mix(0.45, 0.82, close) * mix(0.55, 1.0, smoothstep(0.0, 0.25, max(vLiquid.r, vLiquid.b)));
    vec3 white = mix(vLiquid.rgb, vec3(1.0), 0.72) * 0.8;
    white *= (uSkyLight * (sky * 0.85 + 0.06) + sun * max(uSunDir.y, 0.0) * 0.75 + lamps * 1.05);
    white = mix(hazeColor(ray), white, haze);
    lit = white;
    froth = foam;
  }
  // From the bottom to the top: the filled gap, the dark side of the rings, foam.
  vec3 sum = solid * gap;
  float all = gap;
  sum *= 1.0 - cover; all += cover * (1.0 - all);
  sum = sum * (1.0 - froth) + lit * froth; all += froth * (1.0 - all);
  outColor = vec4((sum + add * haze * (1.0 - froth * 0.6)) * fade, all * fade);
}`;

// ═════════ the sheet in the world ═════════

/** Lets the graphics driver make the shader of an object in the background, so that the first canal somebody digs does not cost a jolt. Never rejects. */
export async function prepare({ THREE, renderer }, object) {
  const stage = new THREE.Scene(), target = new THREE.WebGLRenderTarget(4, 4), before = renderer.getRenderTarget();
  stage.add(object);
  renderer.setRenderTarget(target);                          // the shader is a different one for the canvas
  let work = null;
  try { work = renderer.compileAsync(stage, new THREE.Camera()); } catch { /* then it is made when it is drawn */ } finally { renderer.setRenderTarget(before); }
  await work?.catch(() => {});
  target.dispose();
  stage.remove(object);
}

export function createSheet(app, a, rings) {
  const { engine, voxels } = app, { THREE, uniforms: u } = engine, { columns } = a;
  const pieces = new Map(), waiting = new Set(), eye = new THREE.Vector3(Infinity, 0, 0), light = [0, 0, 0, 1], table = new Float32Array(64), bodies = new Float32Array(48);       // four numbers for every liquid there is: colour and mode
  let world = null, mesh = null, bytes = null, buffer = null, drawn = 0, remove = null, paint = null, material = null, styles = null;
  let pixels = null, brush = null, ready = false, stale = false, relit = false, sent = 0, turn = null, turnAt = 0, turns = null;

  /** Paints on for a moment. True when the pattern is finished. Its pixels are kept for the next world, the copy on the graphics card is not. */
  function painted() {
    if (paint) return true;
    pixels ??= new Uint8Array(PAINT * PAINT * 4);
    brush ??= painting(PAINT, pixels);
    for (const t0 = performance.now(); performance.now() - t0 < 4;) if (brush.next().done) { pattern(); return true; }
    return false;
  }
  function pattern() {
    paint = new THREE.DataTexture(pixels, PAINT, PAINT, THREE.RGBAFormat, THREE.UnsignedByteType);
    paint.wrapS = paint.wrapT = THREE.RepeatWrapping;
    paint.magFilter = THREE.LinearFilter; paint.minFilter = THREE.LinearMipmapLinearFilter;
    paint.generateMipmaps = true;
    paint.anisotropy = Math.min(4, engine.renderer.capabilities.getMaxAnisotropy());
    paint.needsUpdate = true;
    brush = null;
  }
  function looks() {
    const c = new THREE.Color(), known = app.reg.blocks.where(d => d.liquid).slice(0, 16);
    known.forEach((d, i) => { c.set(d.color2 ?? d.color); table.set([c.r, c.g, c.b, modeOf(d)], i * 4); c.set(d.color); bodies.set([c.r, c.g, c.b], i * 3); });
    return new Map(known.map((d, i) => [d.num, i]));
  }
  function shader() {
    return material ??= new THREE.ShaderMaterial({
      name: 'atmos-water', glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
      uniforms: {
        uTime: u.uTime, uSunDir: u.uSunDir, uSunColor: u.uSunColor, uSkyLight: u.uSkyLight, uFogColor: u.uFogColor, uFogSun: u.uFogSun, uFogDensity: u.uFogDensity, uFogHeight: u.uFogHeight, uWind: u.uWind,
        uShadowMap: u.uShadowMap, uShadowMatrix: u.uShadowMatrix, uShadowParams: u.uShadowParams,
        uPaint: { value: paint }, uDetail: { value: engine.quality.level }, uLiquids: { value: table }, uBodies: { value: bodies }, uRings: { value: rings.data }, uRingCount: { value: 0 }, uRingBox: { value: new THREE.Vector4() },
      },
    });
  }
  engine.quality.on(level => { if (material) material.uniforms.uDetail.value = level; });

  // ── one buffer for all pieces ──
  function room(boxes) {
    if (mesh && bytes.length >= boxes * BYTES) return;
    remove?.();
    let size = 512;
    while (size < boxes) size *= 2;
    bytes = new Uint8Array(size * BYTES);
    buffer = new THREE.InstancedInterleavedBuffer(bytes, BYTES);
    buffer.setUsage(THREE.DynamicDrawUsage);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 1, 1, 0, 0]), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    ['aPlace', 'aBox', 'aSides', 'aFar', 'aLight0', 'aLight1', 'aLight2', 'aLight3'].forEach((name, i) => geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4, i > 2)));
    mesh = new THREE.Mesh(geometry, shader());
    mesh.name = 'atmos water';
    mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
    mesh.renderOrder = DRAW.water;
    mesh.raycast = () => {};
    const gone = mesh;
    if (ready) engine.scene.add(gone); else prepare(engine, gone).then(() => { ready = true; if (gone === mesh) engine.scene.add(gone); });
    remove = () => { engine.scene.remove(gone); gone.geometry.dispose(); remove = mesh = bytes = buffer = null; };
  }

  const near = p => { const dx = Math.max(p.x0 - eye.x, eye.x - p.x0 - PIECE, 0), dz = Math.max(p.z0 - eye.z, eye.z - p.z0 - PIECE, 0); return dx * dx + dz * dz < (REACH + SPARE) ** 2; };
  function gather() {
    stale = relit = false;
    let boxes = 0;
    for (const p of pieces.values()) { p.near = p.boxes !== null && near(p); if (p.near) boxes += p.boxes.length / BYTES; }
    if (boxes && !painted()) { stale = true; sent = 0; return; }
    drawn = boxes;
    if (!boxes) { if (mesh) mesh.visible = false; return; }
    room(boxes);
    let at = 0;
    for (const p of pieces.values()) if (p.near) { bytes.set(p.boxes, at); at += p.boxes.length; }
    buffer.clearUpdateRanges();
    buffer.addUpdateRange(0, at);
    buffer.needsUpdate = true;
    mesh.geometry.instanceCount = boxes;
    mesh.visible = true;
  }

  // ── light: where the lamps of the world shine on the foam ──
  /** Looks up the four corners of one box. True when it looks different now. */
  function shine(list, o) {
    const x = list[o] + list[o + 1] * 256, z = list[o + 2] + list[o + 3] * 256, y = list[o + 4] + 0.5;
    let changed = false;
    for (let k = 0; k < 4; k++) {
      voxels.light(x + (k & 1 ? list[o + 5] : 0), y, z + (k > 1 ? list[o + 6] : 0), light);
      for (let i = 0; i < 4; i++) {
        const v = Math.min(255, light[i] * 255 + 0.5) | 0, j = o + 16 + k * 4 + i;
        if (Math.abs(list[j] - v) > 1) { list[j] = v; changed = true; }
      }
    }
    return changed;
  }
  /** A few boxes per frame, round and round: a new lamp reaches the water by itself. */
  function relight() {
    for (let n = 0; n < LIGHT_BOXES; n++) {
      if (!turn || turnAt >= turn.boxes.length) {
        turnAt = 0; turn = null;
        turns ??= pieces.values();
        for (let next = turns.next(); ; next = turns.next()) { if (next.done) { turns = null; return; } if (next.value.near && next.value.boxes) { turn = next.value; break; } }
      }
      if (shine(turn.boxes, turnAt)) relit = true;
      turnAt += BYTES;
    }
  }

  // ── pieces ──
  const id = (x0, z0) => x0 / PIECE + z0 / PIECE * 1024;
  const keyOf = (x, z) => {
    if (x < 0 || z < 0 || x >= world.size[0] || z >= world.size[2] || !pieces.has(id(x & ~31, z & ~31))) return OPEN;
    return wetAt(x, z) || gapAt(x, z);
  };
  const wetAt = (x, z) => { const level = columns.water(x, z); return level < 0 ? 0 : Math.round(level + 0.125) | columns.kind(x, z) << 8; };
  /** Something narrow or low with water beside it. */
  function gapAt(x, z) {
    for (let i = 0; i < 4; i++) {
      const key = wetAt(x + (i === 0) - (i === 1), z + (i === 2) - (i === 3));
      if (key === 0) continue;
      const cell = world.get(x, (key & 255) - 1, z);
      if ((cell & 0x1c00) !== 0 && footprint(cell) !== null) return key | GAP;
    }
    return 0;
  }
  const cellAt = (x, y, z) => world.get(x, y, z);
  function build(p) {
    styles ??= looks();
    p.boxes = buildPiece(keyOf, num => styles.get(num) ?? 0, p.x0, p.z0, cellAt);
    if (p.boxes) for (let o = 0; o < p.boxes.length; o += BYTES) shine(p.boxes, o);
    if (p === turn) turn = null;
    stale = true;
  }
  /** Nearest first, one per frame. */
  function work() {
    let best = null, least = Infinity;
    for (const p of waiting) { const d = (p.x0 + 16 - eye.x) ** 2 + (p.z0 + 16 - eye.z) ** 2; if (d < least) { least = d; best = p; } }
    waiting.delete(best);
    build(best);
  }

  function clear() {
    pieces.clear(); waiting.clear();
    remove?.();
    paint?.dispose();
    turn = turns = null; drawn = 0; stale = relit = false;
    eye.set(Infinity, 0, 0);
    world = null;
  }
  function follow() { if (voxels.world !== world) { clear(); world = voxels.world; } }

  function changed(x0, z0) {
    follow();
    if (!world) return;
    const key = id(x0, z0);
    if (!pieces.has(key)) pieces.set(key, { x0, z0, boxes: null, near: false });
    for (let dz = -PIECE; dz <= PIECE; dz += PIECE) for (let dx = -PIECE; dx <= PIECE; dx += PIECE) { const p = pieces.get(id(x0 + dx, z0 + dz)); if (p && x0 + dx >= 0) waiting.add(p); }
  }
  columns.on(changed);
  columns.each(changed);
  app.bus.on('world:leave', clear);

  engine.onUpdate((dt, t) => {
    follow();
    if (!world || !pieces.size) return;
    const c = engine.camera.position;
    if (!((c.x - eye.x) ** 2 + (c.z - eye.z) ** 2 < SPARE * SPARE)) { eye.copy(c); stale = true; }
    if (waiting.size) work();
    if (drawn) relight();
    const now = performance.now();
    if ((stale || relit) && now - sent > SEND_MS) { sent = now; gather(); }
    if (!drawn) return;
    const m = material.uniforms;
    m.uRingCount.value = rings.count;
    if (rings.count) m.uRingBox.value.fromArray(rings.box);
  }, ORDER.CAMERA + 70);

  return {
    /** True while there is open liquid around the eye. */
    get here() { return drawn > 0; },
    /** The painted pattern as a texture. It exists from the moment on in which `here` is true for the first time. */
    get paint() { return paint; },
    stats: () => ({ pieces: pieces.size, waiting: waiting.size, boxes: drawn }),
  };
}
