// Turns many small PropKit shapes into very few meshes: every shape bakes its colour into the vertices and shapes with the
// same finish are merged. A lamp of twenty shapes is then two draw calls: its body and its light.
//
// Doors, signs and clocks go one step further: createBatch puts all of them, wherever they stand, into one picture. The body of a thing
// is copied into the shape of its part of the world, all words lie in one more shape, and what differs from thing to thing (finish, glow,
// the turn of the bulbs, the light it stands in) travels with the vertices.
import { ORDER } from '../../../shared/constants.js';

const FINISH = {
  paint: { rough: 0.72 },
  gloss: { rough: 0.28 },
  wood: { rough: 0.85 },
  leaf: { rough: 0.95 },
  metal: { rough: 0.32, metal: 0.85 },
};

/** On while a thing is put into the batch whose body is there already: the same door with another name. Then only its words are of interest, and no shape is made. */
let wordsOnly = false;

export class Parts {
  constructor(kit) {
    this.wordsOnly = wordsOnly;
    this.kit = kit;
    this.THREE = kit.THREE;
    this.bins = new Map();            // finish or glow key -> { opts, shapes, surf }
    this.lines = [];                  // words, one entry per line
    this.base = new kit.THREE.Matrix4();
    this.blank = kit.mat({ color: '#ffffff' });
  }

  /** Runs fn with everything it adds moved by `at`, turned by `rot` and scaled. */
  within({ at = [0, 0, 0], rot = [0, 0, 0], scale = 1 }, fn) {
    const { Matrix4, Vector3, Quaternion, Euler } = this.THREE, before = this.base;
    const s = Array.isArray(scale) ? scale : [scale, scale, scale];
    this.base = before.clone().multiply(new Matrix4().compose(
      new Vector3(...at), new Quaternion().setFromEuler(new Euler(...rot)), new Vector3(...s)));
    fn();
    this.base = before;
    return this;
  }

  /**
   * Adds a mesh or geometry. `finish` is a key of FINISH, or { glow: power } for something that shines. With { glow, dim, speed, set } it takes
   * turns between both powers, `speed` times a second, and shapes of set 1 shine while those of set 0 rest.
   */
  add(shape, color, finish = 'paint', at, rot) {
    if (this.wordsOnly) return this;
    const { Matrix4, Vector3, Quaternion, Euler, Color } = this.THREE;
    const { glow = 0, dim = 0, speed = 0, set = 0 } = typeof finish === 'object' ? finish : {}, now = set ? dim : glow;
    const key = glow ? `glow:${color}:${glow}:${dim}:${speed}:${set}` : finish;
    let bin = this.bins.get(key);
    if (!bin) {
      const { rough = 0.75, metal = 0 } = glow ? {} : FINISH[finish];
      this.bins.set(key, bin = { opts: glow ? { color, glow: color, glowPower: now } : { ...FINISH[finish], vertexColors: true }, shapes: [], surf: [rough, metal, speed ? glow : now, dim, speed, set] });
    }
    const m = this.base.clone();
    if (at || rot) m.multiply(new Matrix4().compose(new Vector3(...(at ?? [0, 0, 0])), new Quaternion().setFromEuler(new Euler(...(rot ?? [0, 0, 0]))), new Vector3(1, 1, 1)));
    if (shape.isObject3D) { shape.updateMatrix(); m.multiply(shape.matrix); }
    bin.shapes.push({ geometry: shape.isObject3D ? shape.geometry : shape, matrix: m, color: new Color(color) });
    return this;
  }

  box(w, h, d, color, at, { finish, rot, bevel = 0 } = {}) { return this.wordsOnly ? this : this.add(this.kit.box(w, h, d, this.blank, undefined, { bevel }), color, finish, at, rot); }
  cyl(top, bottom, h, color, at, { finish, rot, seg = 12 } = {}) { return this.wordsOnly ? this : this.add(this.kit.cyl(top, bottom, h, this.blank, undefined, seg), color, finish, at, rot); }
  tube(points, r, color, { finish, seg = 10, sides = 6 } = {}) {
    if (this.wordsOnly) return this;
    const { CatmullRomCurve3, TubeGeometry, Vector3 } = this.THREE;
    return this.add(new TubeGeometry(new CatmullRomCurve3(points.map(p => new Vector3(...p))), seg, r, sides), color, finish);
  }
  lathe(profile, color, at, { finish, seg = 14, rot } = {}) {
    if (this.wordsOnly) return this;
    const { LatheGeometry, Vector2 } = this.THREE;
    return this.add(new LatheGeometry(profile.map(p => new Vector2(p[0], p[1])), seg), color, finish, at, rot);
  }
  ball(r, color, at, { finish, detail = [10, 7], squash = 1 } = {}) {
    if (this.wordsOnly) return this;
    const g = new this.THREE.SphereGeometry(r, detail[0], detail[1]);
    if (squash !== 1) g.scale(1, squash, 1);
    return this.add(g, color, finish, at);
  }
  /** A small light bulb: eight triangles that shade round. */
  bulb(r, color, at, power = 2) { return this.add(this.bulbShape(r), color, { glow: power }, at); }
  bulbShape(r) {
    const g = new this.THREE.OctahedronGeometry(r, 0);
    g.setAttribute('normal', g.attributes.position.clone());
    g.normalizeNormals();
    return g;
  }

  /** Bulbs that take turns, every second one lit. */
  bulbs(points, { r = 0.05, color = '#ffd27a', bright = 2.6, dim = 0.5, speed = 2.4 } = {}) {
    if (this.wordsOnly) return this;
    const shape = this.bulbShape(r);
    points.forEach((at, i) => this.add(shape, color, { glow: bright, dim, speed, set: i % 2 }, at));
    return this;
  }
  /** Words that fill a box of w x h around `at`, in one or two lines; back: they look towards -Z. opts as for kit.sign, a glow makes them tubes. */
  words(text, w, h, at, { back = false, limit = 14, ...opts } = {}) {
    if (!text) return this;
    const lines = breakLines(text, limit), each = h / lines.length;
    lines.forEach((line, i) => this.lines.push({ text: line, w, h: each * 0.9, at: [at[0], at[1] + ((lines.length - 1) / 2 - i) * each, at[2]], back, opts: { font: 'bungee', color: '#f5ecdd', glow: 0, ...opts } }));
    return this;
  }

  /** One mesh per finish. */
  meshes() {
    return [...this.bins.values()].map(bin => new this.THREE.Mesh(merge(this.THREE, bin.shapes), this.kit.mat(bin.opts)));
  }
  /** Everything as an object of its own: for icons, ghosts and whatever stands still by the hundred. */
  build(...extra) { return this.kit.group(...this.meshes(), ...this.lines.map(l => written(this.kit, l)), ...extra.filter(Boolean)); }
  /** Everything as bare numbers for createBatch. */
  bake() { return bake(this.THREE, [...this.bins.values()]); }
}

/** One line of words as a mesh of the kit. */
function written(kit, { text, w, h, at, back, opts }) {
  const mesh = fit(kit.THREE, kit.sign(text, { size: 0.5, ...opts }), w, h, at);
  if (back) mesh.rotation.y = Math.PI;
  return mesh;
}

/** One or two lines, broken near the middle when the text is long. */
export function breakLines(text, limit) {
  if (text.length <= limit || !text.includes(' ')) return [text];
  let best = -1;
  for (let i = text.indexOf(' '); i >= 0; i = text.indexOf(' ', i + 1)) if (best < 0 || Math.abs(i - text.length / 2) < Math.abs(best - text.length / 2)) best = i;
  return [text.slice(0, best), text.slice(best + 1)];
}

/** Bakes transforms and colours of shapes into arrays. */
function gather(THREE, shapes) {
  let verts = 0, tris = 0;
  for (const { geometry: g } of shapes) { verts += g.attributes.position.count; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; }
  const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), col = new Float32Array(verts * 3), idx = new (verts > 65535 ? Uint32Array : Uint16Array)(tris * 3);
  const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
  let at = 0, it = 0;
  for (const { geometry: g, matrix, color } of shapes) {
    const p = g.attributes.position, q = g.attributes.normal, own = g.attributes.color, flip = matrix.determinant() < 0;
    nm.getNormalMatrix(matrix);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(matrix).toArray(pos, (at + i) * 3);
      n.fromBufferAttribute(q, i).applyMatrix3(nm).normalize().toArray(nor, (at + i) * 3);
      col[(at + i) * 3] = color.r * (own ? own.getX(i) : 1);
      col[(at + i) * 3 + 1] = color.g * (own ? own.getY(i) : 1);
      col[(at + i) * 3 + 2] = color.b * (own ? own.getZ(i) : 1);
    }
    const count = g.index ? g.index.count : p.count;
    for (let i = 0; i < count; i += 3) {
      const a = g.index ? g.index.getX(i) : i, b = g.index ? g.index.getX(i + 1) : i + 1, c = g.index ? g.index.getX(i + 2) : i + 2;
      idx[it++] = at + a; idx[it++] = at + (flip ? c : b); idx[it++] = at + (flip ? b : c);
    }
    at += p.count;
  }
  return { pos, nor, col, idx };
}

/** Bakes transforms and colours into one indexed geometry. */
export function merge(THREE, shapes) {
  const { pos, nor, col, idx } = gather(THREE, shapes), out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}

/** Scales a sign down until it fits; returns it, placed at `at`. */
export function fit(THREE, sign, width, height, at = [0, 0, 0]) {
  const size = new THREE.Box3().setFromObject(sign).getSize(new THREE.Vector3());
  const k = Math.min(width / Math.max(size.x, 0.001), height / Math.max(size.y, 0.001));
  sign.scale.multiplyScalar(k);
  sign.position.set(...at);
  return sign;
}

/** '#rrggbb' as block light, scaled so that the strongest channel is `power` (0..15). */
export function lightOf(hex, power) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), top = Math.max(...c, 0.01);
  return c.map(v => Math.round(Math.pow(v / top, 1.4) * power));
}


// ── many things in one picture ────────────────────────────────────────────
/** The body of a model as arrays, with everything the shader needs to know about its finish. */
function bake(THREE, bins) {
  const parts = bins.map(bin => gather(THREE, bin.shapes)), sum = key => parts.reduce((n, p) => n + p[key].length, 0), n = sum('pos') / 3;
  const out = { n, pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), col: new Float32Array(n * 3), surf: new Float32Array(n * 4), turn: new Float32Array(n * 2), idx: new Uint32Array(sum('idx')), reach: 0 };
  let v = 0, t = 0;
  parts.forEach((p, k) => {
    const [rough, metal, glow, dim, speed, set] = bins[k].surf, count = p.pos.length / 3;
    out.pos.set(p.pos, v * 3); out.nor.set(p.nor, v * 3); out.col.set(p.col, v * 3);
    for (let i = v; i < v + count; i++) { out.surf[i * 4] = rough; out.surf[i * 4 + 1] = metal; out.surf[i * 4 + 2] = glow; out.surf[i * 4 + 3] = dim; out.turn[i * 2] = speed; out.turn[i * 2 + 1] = set; }
    for (let i = 0; i < p.idx.length; i++) out.idx[t++] = v + p.idx[i];
    v += count;
  });
  for (let i = 0; i < out.pos.length; i += 3) out.reach = Math.max(out.reach, Math.hypot(out.pos[i], out.pos[i + 1], out.pos[i + 2]));
  return out;
}

// Words are kept as distances: every texel says how far away the edge of the nearest letter is. So they stay sharp from an arm's length to the
// far side of the city, need a quarter of the texels of a painted sign, and one drawing serves every colour.
const LINE = 64, WIDE = 2048, TALL = 4096;     // texels: a line of words, and the picture that holds all of them
const OUT = 20, IN = 8;                        // texels around and inside the letters whose distance is known
const FACES = { bungee: ['400 {}px Bungee', 0.62], barlow: ['700 {}px Barlow', 0.62], vt323: ['400 {}px VT323', 0.86] };       // as in client/kernel/prop-kit.js
const MARGIN = 0.42;                           // of a line, left and right of the words
const FAR = 1e10;

/** Squared distances to the nearest zero along one row or column. */
function sweep(f, from, step, n, d, v, z) {
  // Most rows and columns lie outside of the letters: whatever is the same from end to end stays as it is.
  let same = 1;
  while (same < n && f[from + same * step] === f[from]) same++;
  if (same === n && (f[from] === 0 || f[from] === FAR)) return;
  let k = 0;
  v[0] = 0; z[0] = -FAR; z[1] = FAR;
  for (let q = 0; q < n; q++) d[q] = f[from + q * step];
  for (let q = 1; q < n; q++) {
    let s;
    do { const r = v[k]; s = (d[q] - d[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k >= 0);
    v[++k] = q; z[k] = s; z[k + 1] = FAR;
  }
  for (let q = 0, i = 0; q < n; q++) { while (z[i + 1] < q) i++; const r = v[i]; f[from + q * step] = d[r] + (q - r) * (q - r); }
}

class Ink {
  constructor(THREE) {
    this.THREE = THREE;
    this.tiles = new Map();                    // font and text -> { x, y, w, uses }
    this.pen = null;
    this.clear();
  }
  clear() {
    this.tiles.clear();
    this.rows = [];                            // how full every row is
    this.data = new Uint8Array(WIDE * 256);
    this.fresh = true;
    this.texture?.dispose();
    this.texture = this.upload(null);
  }
  upload(old) {
    const { THREE } = this, t = new THREE.DataTexture(this.data, WIDE, this.data.length / WIDE, THREE.RedFormat, THREE.UnsignedByteType);
    old?.dispose();
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  }
  /** Finds or draws a line of words. null when there is no room left. */
  take(text, font) {
    const key = `${font}|${text}`;
    let tile = this.tiles.get(key);
    if (!tile) {
      const art = this.draw(text, font), at = this.place(art.w);
      if (!at) return null;
      tile = { ...at, w: art.w, uses: 0 };
      for (let y = 0; y < LINE; y++) this.data.set(art.px.subarray(y * art.w, (y + 1) * art.w), (at.y + y) * WIDE + at.x);
      this.tiles.set(key, tile);
      this.fresh = true;
    }
    tile.uses++;
    return tile;
  }
  place(w) {
    for (let r = 0; ; r++) {
      if (r === this.rows.length) {
        if ((r + 1) * (LINE + 2) > this.data.length / WIDE && !this.grow()) return this.tidy() ? this.place(w) : null;
        this.rows.push(0);
      }
      if (this.rows[r] + w <= WIDE) { const x = this.rows[r]; this.rows[r] += w + 2; return { x, y: r * (LINE + 2) }; }
    }
  }
  grow() {
    if (this.data.length >= WIDE * TALL) return false;
    const more = new Uint8Array(this.data.length * 2);
    more.set(this.data);
    this.data = more;
    this.texture = this.upload(this.texture);
    return true;
  }
  /** Throws out what nobody shows any more. The next clean picture has everything in a new place. */
  tidy() {
    const kept = [...this.tiles].filter(([, t]) => t.uses);
    if (kept.length === this.tiles.size) return false;
    const old = this.data.slice();
    this.data.fill(0); this.rows = []; this.tiles.clear();
    for (const [key, t] of kept.sort((a, b) => b[1].w - a[1].w)) {
      const { x, y } = t;
      Object.assign(t, this.place(t.w));
      for (let i = 0; i < LINE; i++) this.data.set(old.subarray((y + i) * WIDE + x, (y + i) * WIDE + x + t.w), (t.y + i) * WIDE + t.x);
      this.tiles.set(key, t);
    }
    this.moved = this.fresh = true;
    return true;
  }
  draw(text, font) {
    const [face, share] = FACES[font] ?? FACES.bungee;
    if (!this.pen) this.pen = Object.assign(document.createElement('canvas'), { width: WIDE, height: LINE }).getContext('2d', { willReadFrequently: true });
    const g = this.pen, margin = MARGIN * LINE;
    let px = share * LINE;
    g.font = face.replace('{}', px);
    const wide = g.measureText(text).width, k = Math.min(1, (WIDE - 4 - margin * 2) / wide), w = Math.max(8, Math.ceil(wide * k + margin * 2));
    if (k < 1) { px *= k; g.font = face.replace('{}', px); }
    g.clearRect(0, 0, WIDE, LINE);
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, LINE / 2 + px * 0.04);
    const seen = g.getImageData(0, 0, w, LINE).data, n = w * LINE, outer = new Float64Array(n), inner = new Float64Array(n), out = new Uint8Array(n), size = Math.max(w, LINE);
    for (let i = 0; i < n; i++) { const a = seen[i * 4 + 3] / 255; outer[i] = a === 1 ? 0 : a === 0 ? FAR : Math.max(0, 0.5 - a) ** 2; inner[i] = a === 1 ? FAR : a === 0 ? 0 : Math.max(0, a - 0.5) ** 2; }
    const d = new Float64Array(size), v = new Uint16Array(size), z = new Float64Array(size + 1);
    for (const f of [outer, inner]) { for (let x = 0; x < w; x++) sweep(f, x, w, LINE, d, v, z); for (let y = 0; y < LINE; y++) sweep(f, y * w, 1, w, d, v, z); }
    for (let i = 0; i < n; i++) out[i] = Math.max(0, Math.min(255, Math.round((Math.sqrt(inner[i]) - Math.sqrt(outer[i]) + OUT) / (OUT + IN) * 255)));
    return { w, px: out };
  }
}

/** Teaches the material of the kit to read finish, glow, light and turn from the vertices. Null when the kernel has changed it beyond recognition. */
function manyFinishes(material, uniforms, words) {
  const swap = (which, pairs) => {
    let text = material[which];
    for (const [from, to] of pairs) { if (!text.includes(from)) return false; text = text.replace(from, () => to); }
    material[which] = text;
    return true;
  };
  const ok = swap('vertexShader', [
    ['uniform vec4 uLight;', `uniform vec4 uLight; uniform float uTime, uFast; uniform highp sampler2D uLamps;
      attribute vec4 aSurf; attribute vec3 aItem; varying vec4 vSurf;${words ? ' attribute vec2 aTile; varying vec2 vTile;' : ''}`],
    ['vLight = uLight;', `int own = int(aItem.x + 0.5);
      vLight = texelFetch(uLamps, ivec2(own & 255, own >> 8), 0);
      vSurf = aSurf;${words ? ' vTile = aTile;' : ' if (aItem.y > 0.0 && mod(floor(uTime * min(aItem.y, uFast)) + aItem.z, 2.0) > 0.5) vSurf.z = aSurf.w;'}`],
  ]) && swap('fragmentShader', [
    ['varying vec4 vLight;', `varying vec4 vLight; varying vec4 vSurf;${words ? ' uniform sampler2D uInk; varying vec2 vTile;' : ''}`],
    ['vec3 glow = uGlow;', 'vec3 glow = vec3(vSurf.z * 1.9);'],
    ['vLight.a, 1.0, uRough, uMetal)', 'vLight.a, 1.0, vSurf.x, vSurf.y)'],
    ...(words ? [['if (base.a < uCut) discard;', `
      float d = texture2D(uInk, vTile / vec2(textureSize(uInk, 0))).r * ${(OUT + IN).toFixed(1)} - ${OUT.toFixed(1)};      // texels to the edge of a letter, inside is positive
      vec2 grain = fwidth(vTile);
      float soft = max(max(grain.x, grain.y), 0.001), ink = clamp(d / soft + 0.5, 0.0, 1.0);
      if (vSurf.w > 0.5) {                                                                                                // a tube: haze, glass, then the bright gas inside
        float glass = clamp((d + 1.8) / soft + 0.5, 0.0, 1.0), haze = 0.62 * exp(d * 0.28) * smoothstep(${(-OUT).toFixed(1)}, ${(-OUT * 0.55).toFixed(1)}, d);
        // The picture adds a glow of its own, and pale letters drown in light of their own colour: the paler they are, the darker the haze. As in client/kernel/prop-kit.js.
        float pure = 1.0 - min(min(base.r, base.g), base.b) / max(max(max(base.r, base.g), base.b), 0.0001);
        vec3 dark = base.rgb * min(1.0, (0.03 + 0.16 * pure * pure) / max(dot(base.rgb, vec3(0.2126, 0.7152, 0.0722)), 0.0001));
        base.rgb = mix(dark, mix(base.rgb, vec3(1.0), 0.84), ink);
        glow = base.rgb * vSurf.z * 1.9;
        base.a = max(glass, haze);
      } else base.a = ink;
      if (base.a < uCut) discard;`]] : []),
  ]);
  if (!ok) return null;
  Object.assign(material.uniforms, uniforms);
  material.needsUpdate = true;
  return material;
}

const CELL = 128;                // metres: things in one square of this size are one shape
const LIT_PER_FRAME = 24;        // things whose light is measured each frame
const CALM_TURNS = 1.8;          // turns of the bulbs per second for whoever wants steady light
const WAIT = 0.25;               // seconds a square waits for more while things are still coming in
const NOTHING = [];
const batches = new WeakMap();

/** The one batch of the page. put(prop, parts, key) shows a model, drop(id) takes it away, move(prop) follows it. */
export function batchOf(app) {
  let b = batches.get(app);
  if (!b) batches.set(app, b = createBatch(app));
  return b;
}

function createBatch(app) {
  const { engine, props: { kit } } = app, { THREE, scene } = engine;
  const items = new Map(), cells = new Map(), shapes = new Map(), slots = [], ink = new Ink(THREE);
  const lamps = { value: null }, inkOf = { value: ink.texture }, fast = { value: 99 }, shared = { uLamps: lamps, uInk: inkOf, uFast: fast, uTime: engine.uniforms.uTime };
  const solid = manyFinishes(kit.mat({ own: true, vertexColors: true, name: 'core-batch' }), shared, false);
  const letters = manyFinishes(kit.mat({ own: true, vertexColors: true, transparent: true, alphaTest: 0.02, name: 'core-words' }), shared, true);
  let light = new Float32Array(256 * 4), top = 0, cursor = 0, added = 0, time = 0, sheet = null, wordsChanged = false;
  const easing = new Set();
  if (!solid || !letters) app.log.error('The material of the kernel has changed: doors and signs are drawn one by one until modules/core/client/parts.js knows it again.');
  else Object.assign(letters, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6 });       // words lie a finger above their board: too little for the depth of a whole city

  // ── the light a thing stands in ───────────────────────────────────────
  function lampTexture() {
    lamps.value?.dispose();
    lamps.value = new THREE.DataTexture(light, 256, light.length / 1024, THREE.RGBAFormat, THREE.FloatType);
    lamps.value.needsUpdate = true;
  }
  lampTexture();
  function measure(it, now) {
    const { prop } = it, l = app.voxels.light(prop.x, prop.y + 0.7, prop.z) ?? null;
    for (let i = 0; i < 4; i++) it.goal[i] = l ? l[i] : i === 3 ? 1 : 0;
    if (now) { light.set(it.goal, it.slot * 4); lamps.value.needsUpdate = true; } else if (!easing.has(it)) for (let i = 0; i < 4; i++) if (Math.abs(light[it.slot * 4 + i] - it.goal[i]) > 0.004) { easing.add(it); break; }
  }
  function ease(dt) {
    if (!easing.size) return;
    const k = 1 - Math.exp(-dt * 9);
    for (const it of easing) {
      const o = it.slot * 4;
      let left = 0;
      for (let i = 0; i < 4; i++) { const d = it.goal[i] - light[o + i]; left = Math.max(left, Math.abs(d)); light[o + i] += d * k; }
      if (left < 0.004) easing.delete(it);
    }
    lamps.value.needsUpdate = true;
  }
  function slot() {
    if (slots.length) return slots.pop();
    if ((top + 1) * 4 > light.length) { const more = new Float32Array(light.length * 2); more.set(light); light = more; lampTexture(); }
    return top++;
  }

  // ── bodies ────────────────────────────────────────────────────────────
  function shapeOf(key, parts) {
    let s = shapes.get(key);
    if (!s) shapes.set(key, s = { ...parts.bake(), key, uses: 0 });
    s.uses++;
    return s;
  }
  function cellOf(prop) {
    const cx = Math.floor(prop.x / CELL), cz = Math.floor(prop.z / CELL), key = `${cx},${cz}`;
    let c = cells.get(key);
    if (!c) cells.set(key, c = { key, x: (cx + 0.5) * CELL, z: (cz + 0.5) * CELL, items: new Set(), dirty: false, since: 0, mesh: null });
    return c;
  }
  function touch(c) { if (!c.dirty) { c.dirty = true; c.since = time; } }

  /** Writes the places and normals of one thing into the arrays of its square. */
  function stand(c, it, pos, nor) {
    const { prop, shape: { n, pos: p, nor: q }, from } = it, cos = Math.cos(prop.yaw), sin = Math.sin(prop.yaw), k = prop.scale || 1, x = prop.x - c.x, z = prop.z - c.z;
    for (let i = 0, o = from * 3; i < n * 3; i += 3, o += 3) {
      pos[o] = x + (p[i] * cos + p[i + 2] * sin) * k; pos[o + 1] = prop.y + p[i + 1] * k; pos[o + 2] = z + (p[i + 2] * cos - p[i] * sin) * k;
      nor[o] = q[i] * cos + q[i + 2] * sin; nor[o + 1] = q[i + 1]; nor[o + 2] = q[i + 2] * cos - q[i] * sin;
    }
  }
  function bound(c) {
    const box = new THREE.Box3(), a = new THREE.Vector3();
    for (const { prop, shape } of c.items) { const r = shape.reach * (prop.scale || 1); box.expandByPoint(a.set(prop.x - c.x - r, prop.y - r, prop.z - c.z - r)); box.expandByPoint(a.set(prop.x - c.x + r, prop.y + r, prop.z - c.z + r)); }
    c.mesh.geometry.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  }
  function buildCell(c) {
    c.dirty = false;
    if (!c.items.size) { cells.delete(c.key); if (c.mesh) { c.mesh.removeFromParent(); c.mesh.geometry.dispose(); } return; }
    let n = 0, m = 0;
    for (const { shape } of c.items) { n += shape.n; m += shape.idx.length; }
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), surf = new Float32Array(n * 4), own = new Float32Array(n * 3), idx = new (n > 65535 ? Uint32Array : Uint16Array)(m);
    let v = 0, t = 0;
    for (const it of c.items) {
      const { shape } = it;
      it.from = v;
      stand(c, it, pos, nor);
      col.set(shape.col, v * 3); surf.set(shape.surf, v * 4);
      for (let i = 0; i < shape.n; i++) { const o = (v + i) * 3; own[o] = it.slot; own[o + 1] = shape.turn[i * 2]; own[o + 2] = shape.turn[i * 2 + 1]; }
      for (let i = 0; i < shape.idx.length; i++) idx[t++] = v + shape.idx[i];
      v += shape.n;
    }
    const g = new THREE.BufferGeometry(), put = (name, array, size) => g.setAttribute(name, new THREE.BufferAttribute(array, size));
    put('position', pos, 3); put('normal', nor, 3); put('color', col, 3); put('aSurf', surf, 4); put('aItem', own, 3);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    if (c.mesh) { c.mesh.geometry.dispose(); c.mesh.geometry = g; } else {
      c.mesh = new THREE.Mesh(g, solid);
      c.mesh.name = 'core.batch';
      c.mesh.castShadow = true;
      c.mesh.position.set(c.x, 0, c.z);
      c.mesh.updateMatrix();
      c.mesh.matrixAutoUpdate = false;
      scene.add(c.mesh);
    }
    bound(c);
  }

  // ── words ─────────────────────────────────────────────────────────────
  function buildWords() {
    wordsChanged = ink.moved = false;
    let n = 0;
    for (const it of items.values()) n += it.words.length;
    sheet?.geometry.dispose();
    if (!n) { sheet?.removeFromParent(); sheet = null; return; }
    const pos = new Float32Array(n * 12), nor = new Float32Array(n * 12), col = new Float32Array(n * 12), surf = new Float32Array(n * 16), own = new Float32Array(n * 12), tile = new Float32Array(n * 8), idx = new (n > 16000 ? Uint32Array : Uint16Array)(n * 6);
    let q = 0;
    for (const it of items.values()) {
      const { prop } = it, cos = Math.cos(prop.yaw), sin = Math.sin(prop.yaw), k = prop.scale || 1;
      for (const w of it.words) {
        const side = w.back ? -1 : 1, hw = w.width / 2 * k, hh = w.height / 2 * k, x = prop.x + (w.at[0] * cos + w.at[2] * sin) * k, y = prop.y + w.at[1] * k, z = prop.z + (w.at[2] * cos - w.at[0] * sin) * k;
        for (let i = 0; i < 4; i++) {
          const u = i & 1 ? 1 : -1, v = i & 2 ? 1 : -1, o = q * 4 + i;
          pos[o * 3] = x + u * hw * cos * side; pos[o * 3 + 1] = y + v * hh; pos[o * 3 + 2] = z - u * hw * sin * side;
          nor[o * 3] = sin * side; nor[o * 3 + 2] = cos * side;
          w.color.toArray(col, o * 3);
          surf[o * 4] = 0.6; surf[o * 4 + 2] = w.glow; surf[o * 4 + 3] = w.glow > 0 ? 1 : 0;
          own[o * 3] = it.slot;
          tile[o * 2] = w.tile.x + (u + 1) / 2 * w.tile.w; tile[o * 2 + 1] = w.tile.y + (1 - v) / 2 * LINE;
        }
        idx.set([q * 4, q * 4 + 1, q * 4 + 3, q * 4, q * 4 + 3, q * 4 + 2], q * 6);
        q++;
      }
    }
    const g = new THREE.BufferGeometry(), put = (name, array, size) => g.setAttribute(name, new THREE.BufferAttribute(array, size));
    put('position', pos, 3); put('normal', nor, 3); put('color', col, 3); put('aSurf', surf, 4); put('aItem', own, 3); put('aTile', tile, 2);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    if (sheet) { sheet.geometry = g; return; }
    sheet = new THREE.Mesh(g, letters);
    sheet.name = 'core.batch words';
    sheet.frustumCulled = false;
    sheet.matrixAutoUpdate = false;
    sheet.renderOrder = -1;                            // before water, glass and haze, which may lie in front of them
    scene.add(sheet);
  }
  /** The words of a model; those that find no room come back as `rest`. */
  function write(lines) {
    const words = [], rest = [];
    for (const l of lines) {
      const tile = ink.take(l.text, l.opts.font);
      if (!tile) { rest.push(l); continue; }
      const height = Math.min(l.h, l.w * LINE / tile.w);
      words.push({ tile, at: l.at, back: l.back, height, width: height * tile.w / LINE, color: new THREE.Color(l.opts.color), glow: l.opts.glow });
    }
    return { words, rest };
  }

  // ── what doors and signs call ─────────────────────────────────────────
  function drop(id) {
    const it = items.get(id);
    if (!it) return;
    items.delete(id);
    it.cell.items.delete(it);
    touch(it.cell);
    if (!--it.shape.uses) shapes.delete(it.shape.key);
    for (const w of it.words) w.tile.uses--;
    if (it.words.length) wordsChanged = true;
    easing.delete(it);
    slots.push(it.slot);
  }
  /** Shows a model where a prop stands. parts() makes it; models with the same key share one body. Returns what the view of the prop has to hold: usually nothing. */
  function put(prop, parts, key) {
    drop(prop.id);
    let model;
    wordsOnly = shapes.has(key);
    try { model = parts(); } finally { wordsOnly = false; }
    if (!solid || !letters) return model.build();
    const { words, rest } = write(model.lines), it = { prop, slot: slot(), goal: [0, 0, 0, 1], shape: shapeOf(key, model), words, cell: cellOf(prop), from: 0 };
    items.set(prop.id, it);
    it.cell.items.add(it);
    touch(it.cell);
    added = time;
    if (words.length) wordsChanged = true;
    measure(it, true);
    return kit.group(rest.map(l => written(kit, l)));
  }
  /** The prop has another place, turn or size. */
  function move(prop) {
    const it = items.get(prop.id);
    if (!it) return;
    const c = cellOf(prop);
    it.prop = prop;
    if (it.words.length) wordsChanged = true;
    measure(it, true);
    if (c !== it.cell) { it.cell.items.delete(it); touch(it.cell); it.cell = c; c.items.add(it); touch(c); return; }
    if (c.dirty || !c.mesh) return;
    const { position, normal } = c.mesh.geometry.attributes;
    stand(c, it, position.array, normal.array);
    for (const a of [position, normal]) { a.addUpdateRange(it.from * 3, it.shape.n * 3); a.needsUpdate = true; }
    bound(c);
  }

  const calm = () => { fast.value = app.settings.get('shell.flashes') === false ? CALM_TURNS : 99; };
  let turn = 0, ids = NOTHING;
  engine.onUpdate((dt, t) => {
    time = t;
    const coming = t - added < 0.05;
    for (const c of cells.values()) if (c.dirty && !(coming && t - c.since < WAIT)) buildCell(c);
    if (wordsChanged || ink.moved) buildWords();
    if (ink.fresh) { ink.fresh = false; ink.texture.needsUpdate = true; inkOf.value = ink.texture; }
    if (!items.size) { if (ink.tiles.size) ink.clear(); return; }
    if (turn++ % 60 === 0) { calm(); ids = [...items.values()]; hide(); }
    for (let n = Math.min(LIT_PER_FRAME, ids.length); n > 0; n--) { const it = ids[cursor = (cursor + 1) % ids.length]; if (items.get(it.prop.id) === it) measure(it, false); }
    ease(dt);
  }, ORDER.FX + 1);
  /** Squares beyond the end of the drawn world cost nothing. */
  function hide() {
    const { x, z } = engine.camera.position, view = (engine.quality.get('view') ?? 288) + CELL * 0.75;
    for (const c of cells.values()) if (c.mesh) c.mesh.visible = Math.hypot(c.x - x, c.z - z) < view;
  }

  app.bus.on('prop:update', ({ prop, patch }) => { if ('x' in patch || 'y' in patch || 'z' in patch || 'yaw' in patch || 'scale' in patch) move(prop); });
  return { put, drop, move, has: id => items.has(id), stats: () => ({ things: items.size, cells: cells.size, words: sheet ? sheet.geometry.index.count / 6 : 0, tiles: ink.tiles.size, ink: ink.data.length }) };
}
