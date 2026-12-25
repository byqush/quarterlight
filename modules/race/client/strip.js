// The surface of a ribbon as a model: a dark lacquered deck, a wall with a tube of light on top, and an underside that is seen just as often, because most roads hang over
// somebody. Used for the house tracks and for the pieces of builders. Owner: W14.2; name and parameters of stripGeometry stay, W14.5 uses it too.
//
// stripMaterial paints the lines of the road in the shader, so they stay sharp at arm's length. The geometry also works with any engine.material({ vertexColors: true }).

const ACROSS = [-1, -0.94, -0.75, -0.5, 0, 0.5, 0.75, 0.94, 1];
const DECK = [0.12, 0.1, 0.17], SEAM = [0.16, 0.14, 0.23], EDGE = [1, 0.48, 0.24], OPEN = [1, 0.31, 0.48], UNDER = [0.05, 0.05, 0.09], PAD = [1, 0.82, 0.48];
const THICK = 0.18, KEEL = 0.75;             // metres: the wall across, and how deep the belly hangs

/** What a point of the strip belongs to, in strip.z. The shader paints by it. From `name` on: the first, second, ... name of namesFor(). */
export const PART = { deck: 0, wall: 1, cap: 2, side: 3, belly: 4, open: 5, pad: 6, warn: 7, line: 8, name: 9 };

/**
 * stripGeometry(THREE, ribbon, { from, to, every, rim }) -> BufferGeometry in world space, with position, normal, color and road (vec2: s and u in metres).
 * from, to: metres; every: metres between two rows, a whole number; rim: height of the wall at the edges in metres. Stretches in ribbon.gaps are left out.
 * More, all optional: patches: [{ s, u, w, l, part }] painted fields a finger above the deck (pads, warnings, lines); wall(s, side) -> false: no wall there, because another road goes on;
 * deck(s, u) -> false: no surface there, because another road lies in its place.
 * The attribute strip (vec3) holds: metres above the middle of the road, place across from -1 to 1, and the PART.
 */
export function stripGeometry(THREE, ribbon, { from = 0, to = ribbon.length, every = 2, rim = 0.7, patches = [], wall = null, deck = null } = {}) {
  const pos = [], nor = [], col = [], road = [], strip = [], idx = [], f = {}, rows = Math.max(1, Math.round((to - from) / every));
  /** One corner at u across and v up in the frame f, its normal given as (across, up). */
  const put = (u, v, nr, nu, c, s, k, part) => {
    pos.push(f.x + f.rx * u + f.ux * v, f.y + f.ry * u + f.uy * v, f.z + f.rz * u + f.uz * v);
    nor.push(f.rx * nr + f.ux * nu, f.ry * nr + f.uy * nu, f.rz * nr + f.uz * nu);
    col.push(c[0], c[1], c[2]); road.push(s, u); strip.push(v, k, part);
    return pos.length / 3 - 1;
  };
  /** a, b: the row before, c, d: this row, from left to right as one looks at the face. */
  const quad = (a, b, c, d) => idx.push(a, b, c, c, b, d);
  const lean = u => { const a = f.half / 2, over = Math.abs(u) - a; return over <= 0 ? 0 : -Math.sign(u) * 2 * (ribbon.rise(f.half, f.half, f.curl)) * over / ((f.half - a) * (f.half - a)); };

  let old = null;
  for (let i = 0; i <= rows; i++) {
    const s = from + (to - from) * i / rows, row = [];
    ribbon.at(s, f);
    const open = !f.rim, part = open ? PART.open : PART.deck, top = ribbon.rise(f.half, f.half, f.curl), band = open ? OPEN : EDGE;
    for (const k of ACROSS) {
      const u = k * f.half, slope = lean(u), d = Math.hypot(1, slope);
      row.push(put(u, ribbon.rise(u, f.half, f.curl), slope / d, 1 / d, Math.abs(k) > 0.93 ? band : i % 4 ? DECK : SEAM, s, k, part));
    }
    const belly = [-1, 0, 1].map(k => put(k * (f.half + THICK), k ? top * 0.55 - 0.35 : -KEEL, k * 0.35, -0.94, UNDER, s, k, PART.belly)), sides = [];
    for (const side of [-1, 1]) {
      const e = side * f.half, o = side * (f.half + THICK), high = top + (open || wall?.(s, side) === false ? 0.02 : rim), low = top * 0.55 - 0.35;
      sides.push([
        put(e, top, -side, 0, EDGE, s, side, PART.wall), put(e, high, -side, 0, EDGE, s, side, PART.wall),
        put(e, high, 0, 1, band, s, side, open ? PART.open : PART.cap), put(o, high, 0, 1, band, s, side, open ? PART.open : PART.cap),
        put(o, high, side, 0, UNDER, s, side, PART.side), put(o, low, side, 0, UNDER, s, side, PART.side),
      ]);
    }
    const mid = s - every / 2;
    if (old && !ribbon.isGap(s) && !ribbon.isGap(mid) && !ribbon.isGap(s - every + 0.01)) {
      let whole = true;
      for (let j = 0; j < ACROSS.length - 1; j++) {
        if (deck && deck(mid, (ACROSS[j] + ACROSS[j + 1]) / 2 * f.half) === false) { whole = false; continue; }
        quad(old.row[j], old.row[j + 1], row[j], row[j + 1]);
      }
      if (whole) { quad(old.belly[1], old.belly[0], belly[1], belly[0]); quad(old.belly[2], old.belly[1], belly[2], belly[1]); }
      for (const [n, side] of [[0, -1], [1, 1]]) {
        if (wall?.(mid, side) === false) continue;
        const a = old.sides[n], b = sides[n];
        for (let j = 0; j < 6; j += 2) if (side < 0) quad(a[j + 1], a[j], b[j + 1], b[j]); else quad(a[j], a[j + 1], b[j], b[j + 1]);
      }
    }
    old = { row, belly, sides };
  }

  for (const p of patches) {
    if (p.s < from || p.s >= to) continue;
    const n = Math.max(1, Math.round(p.l)), wide = Math.max(2, Math.round(p.w / 1.2));
    let last = null;
    for (let i = 0; i <= n; i++) {
      const s = p.s + (i / n - 0.5) * p.l, line = [];
      ribbon.at(s, f);
      for (let j = 0; j <= wide; j++) { const k = j / wide * 2 - 1, u = p.u + k * p.w / 2; line.push(put(u, ribbon.rise(u, f.half, f.curl) + 0.035, 0, 1, PAD, s, k, p.part)); }
      if (last) for (let j = 0; j < wide; j++) quad(last[j], last[j + 1], line[j], line[j + 1]);
      last = line;
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('road', new THREE.Float32BufferAttribute(road, 2));
  g.setAttribute('strip', new THREE.Float32BufferAttribute(strip, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

// ── the paint ───────────────────────────────────────────────────────────────
export const WINDOWS = 10;                   // stretches of road that can lie unrolled at the same time

const VARYINGS = /* glsl */`
varying vec2 vRoad;
varying vec3 vStrip;
varying float vFresh;
`;

/**
 * Where no stretch is unrolled the road is wound up on a roll that lies on its last metres, one roll at each end of each stretch. The shape is worked out per corner from
 * the frame of the road at that end. What would lie deeper in the roll than anybody sees shrinks to a point.
 */
const UNROLL = /* glsl */`
uniform int uWindows;                        // -1: everything lies open
uniform vec2 uWindow[${WINDOWS}];
uniform vec3 uEndAt[${WINDOWS * 2}], uEndWay[${WINDOWS * 2}], uEndUp[${WINDOWS * 2}];
void unroll(inout vec3 at, inout vec3 n) {
  vFresh = 0.0;
  if (uWindows < 0) return;
  float s = road.x, out_ = 1e6, side = 1.0;
  int end = -1;
  for (int i = 0; i < ${WINDOWS}; i++) {
    if (i >= uWindows) break;
    float a = uWindow[i].x - s, b = s - uWindow[i].y, d = max(a, b);
    if (d < out_) { out_ = d; side = a > b ? -1.0 : 1.0; end = a > b ? i * 2 : i * 2 + 1; }
  }
  if (end < 0) { at = vec3(0.0, -900.0, 0.0); return; }
  if (out_ <= 0.0) { vFresh = exp(out_ / 9.0); return; }
  vec3 way = uEndWay[end] * side, up = uEndUp[end], right = cross(uEndWay[end], up), middle = uEndAt[end] + up * 3.1;
  float turn = out_ / 3.1, r = max(3.1 * (1.0 - turn * 0.05), 0.2);
  vec3 away = way * sin(turn) - up * cos(turn);
  if (turn > 10.0) { at = middle; vFresh = 1.0; return; }
  at = middle + away * r + right * road.y * (1.0 - min(turn, 1.5) * 0.04) - away * strip.x * max(0.12, 1.0 - turn * 1.4);
  float part = strip.z;
  n = part > 0.5 && part < 1.5 ? right * -strip.y : part > 2.5 && part < 3.5 ? right * strip.y : part > 3.5 && part < 4.5 ? away : -away;
  vFresh = 1.0;
}
`;

const PAINT = /* glsl */`
uniform vec3 uEdge, uBulb, uRose;
uniform vec3 uStart;                         // metres on the road over which the lamps of the start hang, how far they reach, and the length of a road that closes
uniform float uFlow;                         // 1: light runs along the edges, 0: it stays steady
float line(float x, float w) { float a = fwidth(x) + 1e-4; return (1.0 - smoothstep(w - a, w + a, abs(x))) * min(1.0, w * 2.0 / a); }
float every(float x, float step_) { return (fract(x / step_ + 0.5) - 0.5) * step_; }
/** Colour of the surface in base, light it sends out as the answer. */
vec3 paint(inout vec3 base) {                // one way out: some compilers warn about a value that is returned in the middle
  vec3 light = vec3(0.0);
  float s = vRoad.x, u = vRoad.y, k = abs(vStrip.y), part = floor(vStrip.z + 0.5), pulse = 0.0;
  float run = fract(s / 64.0 - uTime * 0.42);
  pulse = uFlow * smoothstep(0.72, 0.98, run) * (1.0 - smoothstep(0.98, 1.0, run));
  vec3 fresh = uEdge * vFresh * vFresh * 0.5;
  if (part < 0.5 || part > 4.5 && part < 5.5) {
    bool open = part > 4.5;
    vec3 edge = open ? uRose : uEdge;
    // board by board, never two the same, a little worn in the middle where everybody drives
    float board = floor(s / 3.0), shade = fract(sin(board * 91.7 + floor(u / 1.5 + 40.0) * 17.3) * 4375.5);
    base = mix(vec3(0.215, 0.180, 0.146), vec3(0.300, 0.250, 0.202), shade * 0.7 + 0.3 * (1.0 - k));      // a warm grey: the light of this evening makes everything violet, and the sky and the ground are that already
    float seam = line(every(s, 3.0), 0.025), dash = line(u, 0.09) * smoothstep(0.0, 0.05, 0.5 - abs(fract(s / 6.0) - 0.5) - 0.17);
    base *= 1.0 - 0.55 * seam;
    float d = (1.0 - k) * 6.0, band = 1.0 - smoothstep(0.24, 0.30 + fwidth(d), d);
    if (open) band *= 0.35 + 0.65 * step(0.4, fract(s / 1.6));
    float thin = line(d - 0.62, 0.035);
    // What passes by and says how fast one is: a thin pale mark across every 8 m, and studs along both edges.
    float across = line(every(s, 8.0), 0.05) * (1.0 - smoothstep(0.80, 0.84, k)), stud = line(every(s, 4.0), 0.13) * line(d - 1.05, 0.075);
    base = mix(base, vec3(0.46, 0.42, 0.40), across * 0.55);
    base = mix(base, edge * 0.5, band);
    light = edge * (band * (1.05 + pulse * 1.2) + thin * 0.4) + uBulb * dash * 0.42 + vec3(0.96, 0.92, 0.86) * (across * 0.10 + stud * 0.85) + fresh * (1.0 + 3.0 * seam);
    // under the lamps of the start the boards are warm, and get darker towards both sides
    float away = length(vec2(min(abs(s - uStart.x), abs(s + uStart.z - uStart.x)), u * 0.8)), pool = 1.0 - smoothstep(3.0, uStart.y, away);
    light += vec3(0.26, 0.17, 0.09) * pool * pool * (0.5 + 0.25 * shade) * (1.0 - 0.5 * seam);
  }
  else if (part < 1.5) { base = vec3(0.10, 0.045, 0.045); light = uEdge * 0.16 + fresh; }
  else if (part < 2.5) { base = uEdge * 0.6; light = uEdge * (1.5 + pulse * 2.2) + fresh * 2.0; }
  else if (part < 3.5) { base = vec3(0.05, 0.036, 0.075); light = uEdge * (0.17 + pulse * 0.25 + 0.5 * line(every(s, 6.0), 0.12)) + fresh; }
  else if (part < 4.5) {                          // the belly: ribs, and two tubes that show the way from below
    float rib = line(every(s, 6.0), 0.16);
    base = mix(vec3(0.040, 0.030, 0.062), vec3(0.085, 0.060, 0.115), rib);
    light = uEdge * (line(k - 0.86, 0.022) * (0.95 + pulse * 1.6) + rib * 0.05) + fresh;
  }
  else if (part < 6.5) {                          // a pad: arrows that run ahead
    float v = fract((s - abs(vStrip.y) * 1.1 - uTime * 5.0 * uFlow) / 1.75), arrow = smoothstep(0.42, 0.5, v) * (1.0 - smoothstep(0.92, 1.0, v)), rim = smoothstep(0.93, 0.96, k);
    base = vec3(0.10, 0.065, 0.03);
    light = uBulb * (max(arrow, rim) * 1.5 + 0.10);
  }
  else if (part < 7.5) {                          // here something moves across
    float v = fract((s + u) / 1.7), stripe = smoothstep(0.46, 0.5, v) * (1.0 - smoothstep(0.96, 1.0, v));
    base = mix(vec3(0.05, 0.035, 0.07), uRose * 0.4, stripe);
    light = uRose * stripe * 0.5;
  }
  NAMES
  else {                                    // the line
    float cell = mod(floor(s / 0.75) + floor(u / 0.75 + 60.0), 2.0);
    base = mix(vec3(0.03), vec3(0.86, 0.80, 0.70), cell);
    light = base * 0.35 * cell;
  }
  return light;
}
`;

// ── names on the road ───────────────────────────────────────────────────────
const NAME = { wide: 11, px: [1024, 128] };                  // metres of a name across, and the pixels it is drawn with. How long it lies on the road stands with the bend

/** Letters as long as on a real road, so that whoever drives over them at a hundred reads them. */
const letters = rows => /* glsl */`else if (part > 8.5) {
    int row = int(part) - ${PART.name};
    float far = clamp((s - uNameAt[row].x) / uNameAt[row].y + 0.5, 0.01, 0.99), ink = texture2D(uNames, vec2(vStrip.y * 0.5 + 0.5, 1.0 - (float(row) + 1.0 - far) / ${rows.toFixed(1)})).r;
    base = mix(vec3(0.235, 0.196, 0.158), vec3(0.80, 0.74, 0.66), ink);
    light = mix(uBulb, vec3(1.0), 0.35) * 0.62 * ink + fresh;
  }`;

/**
 * The names of the bends, painted on the road before them: { patches, at: [Vector2: s, long], map }. places: [{ name, paint, long }], metres on the ribbon. The patches go into stripGeometry, the whole into
 * stripMaterial. One picture for all names of a road and no draw call more; the letters come as soon as the page has them.
 */
export function namesFor(THREE, places) {
  const [w, h] = NAME.px, canvas = document.createElement('canvas'), g = canvas.getContext('2d'), map = new THREE.CanvasTexture(canvas);
  canvas.width = w; canvas.height = h * places.length;
  const paint = () => {
    g.fillStyle = '#000'; g.fillRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    places.forEach(({ name }, i) => {
      const text = name.replace(/^the /, '').toUpperCase();
      g.font = `400 ${h * 0.92}px Bungee`;
      g.save(); g.translate(w / 2, h * (i + 0.54)); g.scale(Math.min(1.7, (w - 24) / g.measureText(text).width), 1.06); g.fillText(text, 0, 0); g.restore();
    });
    map.needsUpdate = true;
  };
  map.anisotropy = 8;
  paint();
  document.fonts.load('400 38px Bungee', 'A').then(paint, () => {});
  return { at: places.map(p => new THREE.Vector2(p.paint, p.long)), map, patches: places.map((p, i) => ({ s: p.paint, u: 0, w: NAME.wide, l: p.long, part: PART.name + i })) };
}

const swap = (text, what, by) => { if (!text.includes(what)) throw new Error(`stripMaterial: the kernel's shader has changed, "${what}" is gone`); return text.replace(what, () => by); };

/**
 * The lacquer of a road, lit like everything else. edge: colour of the tubes. unroll: the material can wind the road up, see client/mile/road.js, which sets
 * uWindows, uWindow, uEndAt, uEndWay and uEndUp. names: the answer of namesFor(). start: metres on it where the lamps of a start hang, round: its length when it closes. Set material.uniforms.uFlow.value to 0 for steady light. Call it once per road, not once per piece.
 */
export function stripMaterial(app, { edge = '#ff7a3d', unroll = false, names = null, start = null, round = 1e5 } = {}) {
  const { THREE } = app.engine, m = app.engine.material({ rough: 0.36, rim: 0.15, name: 'strip' });
  Object.assign(m.uniforms, { uEdge: { value: new THREE.Color(edge) }, uBulb: { value: new THREE.Color('#ffd27a') }, uRose: { value: new THREE.Color('#ff4f7b') }, uFlow: { value: 1 }, uStart: { value: new THREE.Vector3(start ?? -1e4, 24, round) } });
  if (unroll) {
    const many = n => Array.from({ length: n }, () => new THREE.Vector3());
    Object.assign(m.uniforms, { uWindows: { value: -1 }, uWindow: { value: Array.from({ length: WINDOWS }, () => new THREE.Vector2()) }, uEndAt: { value: many(WINDOWS * 2) }, uEndWay: { value: many(WINDOWS * 2) }, uEndUp: { value: many(WINDOWS * 2) } });
  }
  let v = swap(m.vertexShader, 'void main() {', `attribute vec2 road;\nattribute vec3 strip;\n${VARYINGS}${unroll ? UNROLL : ''}void main() {`);
  v = swap(v, 'vec3 transformed = position, objectNormal = normal;', `vec3 transformed = position, objectNormal = normal;\n  vRoad = road; vStrip = strip; vFresh = 0.0;\n  ${unroll ? 'unroll(transformed, objectNormal);' : ''}`);
  if (names) Object.assign(m.uniforms, { uNames: { value: names.map }, uNameAt: { value: names.at } });
  const paint = names ? `uniform sampler2D uNames;\nuniform vec2 uNameAt[${names.at.length}];\n${PAINT.replace('NAMES', () => letters(names.at.length))}` : PAINT.replace('NAMES', '');
  let f = swap(m.fragmentShader, 'void main() {', `${VARYINGS}${paint}void main() {`);
  f = swap(f, 'vec3 glow = uGlow;', 'vec3 glow = paint(base.rgb);');
  m.vertexShader = v; m.fragmentShader = f;
  return m;
}
