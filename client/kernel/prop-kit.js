// The box of parts every prop is made from: bevelled boxes, turned shapes, tubes and painted signs, all lit like the world.
// Shapes and materials are cached and shared. at is always the CENTRE of a part; put y at half its height to stand it on the ground.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const FONTS = { bungee: '400 {}px Bungee', barlow: '700 {}px Barlow', vt323: '400 {}px VT323' };
const LINE_PX = 96;                // canvas pixels per line of a sign
const MAX_PX = 2048;
const CREASE = Math.cos(Math.PI * 0.22);   // flatter joints than 40 degrees are shaded round, sharper ones keep their edge

export const fontsReady = () => (document.fonts
  ? Promise.race([Promise.all(Object.values(FONTS).map(f => document.fonts.load(f.replace('{}', '64'), 'A0'))).catch(() => {}), new Promise(done => setTimeout(done, 4000))])
  : Promise.resolve());

// ── shapes ────────────────────────────────────────────────────────────────
function geometry(position, normal, uv, index) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

/** A box whose edges are cut and shaded round, 44 triangles. The normals of the six faces blend across the cut, which catches the light like a worn edge. */
export function bevelBox(w, h, d, bevel) {
  const half = [w / 2, h / 2, d / 2], b = Math.max(0, Math.min(bevel, w / 2, h / 2, d / 2)), position = [], normal = [], uv = [], index = [];
  const signs = [-1, 1], at = (axis, s, su, sv) => (axis * 2 + (s > 0 ? 1 : 0)) * 4 + (su > 0 ? 1 : 0) + (sv > 0 ? 2 : 0);
  for (let axis = 0; axis < 3; axis++) for (const s of signs) for (const sv of signs) for (const su of signs) {
    const u = (axis + 1) % 3, v = (axis + 2) % 3, p = [0, 0, 0], n = [0, 0, 0];
    p[axis] = s * half[axis]; p[u] = su * (half[u] - b); p[v] = sv * (half[v] - b); n[axis] = s;
    position.push(...p); normal.push(...n); uv.push(p[u], p[v]);
  }
  const point = i => position.slice(i * 3, i * 3 + 3);
  const tri = (i, j, k) => {                                     // the body is convex around the origin, so outwards is away from it
    const [A, B, C] = [point(i), point(j), point(k)], e = B.map((x, m) => x - A[m]), f = C.map((x, m) => x - A[m]);
    const out = (e[1] * f[2] - e[2] * f[1]) * (A[0] + B[0] + C[0]) + (e[2] * f[0] - e[0] * f[2]) * (A[1] + B[1] + C[1]) + (e[0] * f[1] - e[1] * f[0]) * (A[2] + B[2] + C[2]);
    if (out >= 0) index.push(i, j, k); else index.push(i, k, j);
  };
  const quad = (i, j, k, l) => { tri(i, j, k); tri(i, k, l); };
  for (let axis = 0; axis < 3; axis++) for (const s of signs) quad(at(axis, s, -1, -1), at(axis, s, 1, -1), at(axis, s, 1, 1), at(axis, s, -1, 1));
  if (b > 0) {
    for (let a = 0; a < 3; a++) {                                // the edge between faces a and c runs along e; for face a its second axis is e's partner
      const c = (a + 1) % 3;
      for (const s of signs) for (const t of signs) quad(at(a, s, t, -1), at(a, s, t, 1), at(c, t, 1, s), at(c, t, -1, s));
    }
    for (const x of signs) for (const y of signs) for (const z of signs) tri(at(0, x, y, z), at(1, y, z, x), at(2, z, x, y));
  }
  return geometry(position, normal, uv, index);
}

/** Turns rings { r, y, nr, ny } around the vertical axis. Rings go from bottom to top on the outside. */
function revolve(rings, seg) {
  const position = [], normal = [], uv = [], index = [], wide = Math.max(...rings.map(r => r.r)) * Math.PI * 2;
  let along = 0;
  rings.forEach((ring, i) => {
    if (i) along += Math.hypot(ring.r - rings[i - 1].r, ring.y - rings[i - 1].y);
    for (let j = 0; j <= seg; j++) {
      const a = j / seg * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
      position.push(ring.r * s, ring.y, ring.r * c); normal.push(ring.nr * s, ring.ny, ring.nr * c); uv.push(j / seg * wide, along);
    }
  });
  for (let i = 0; i + 1 < rings.length; i++) {
    const p = rings[i], q = rings[i + 1];
    if (p.r === q.r && p.y === q.y) continue;                    // two rings at one place are only there to break the shading
    for (let j = 0; j < seg; j++) {
      const a = i * (seg + 1) + j, b = a + seg + 1;
      if (p.r > 0) index.push(a, a + 1, b + 1);
      if (q.r > 0) index.push(a, b + 1, b);
    }
  }
  return geometry(position, normal, uv, index);
}

function cylinder(top, bottom, h, seg) {
  const y = h / 2, slope = Math.hypot(h, bottom - top) || 1, nr = h / slope, ny = (bottom - top) / slope;
  const cut = Math.min(0.03, h * 0.2), bb = Math.min(cut, bottom * 0.3), bt = Math.min(cut, top * 0.3), rings = [];
  if (bottom > 0) rings.push({ r: 0, y: -y, nr: 0, ny: -1 }, { r: bottom - bb, y: -y, nr: 0, ny: -1 });
  rings.push({ r: bottom, y: -y + bb, nr, ny }, { r: top, y: y - bt, nr, ny });
  if (top > 0) rings.push({ r: top - bt, y, nr: 0, ny: 1 }, { r: 0, y, nr: 0, ny: 1 });
  return revolve(rings, seg);
}

function turned(profile, seg) {
  const pts = profile[0][1] > profile.at(-1)[1] ? [...profile].reverse() : profile, rings = [], normals = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const dr = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], l = Math.hypot(dr, dy) || 1;
    normals.push([dy / l, -dr / l]);
  }
  pts.forEach(([r, y], i) => {
    const before = normals[i - 1] ?? normals[i], after = normals[i] ?? before;
    if (before[0] * after[0] + before[1] * after[1] > CREASE) {
      const nr = before[0] + after[0], ny = before[1] + after[1], l = Math.hypot(nr, ny) || 1;
      rings.push({ r, y, nr: nr / l, ny: ny / l });
    } else rings.push({ r, y, nr: before[0], ny: before[1] }, { r, y, nr: after[0], ny: after[1] });
  });
  return revolve(rings, seg);
}

function pipe(points, r) {
  const v = points.map(p => new THREE.Vector3(...p)), closed = v.length > 2 && v[0].distanceTo(v.at(-1)) < 1e-4;
  if (closed) v.pop();
  const curve = v.length === 2 ? new THREE.LineCurve3(v[0], v[1]) : new THREE.CatmullRomCurve3(v, closed, 'centripetal');
  const tube = new THREE.TubeGeometry(curve, v.length === 2 ? 1 : (v.length - (closed ? 0 : 1)) * 5, r, 8, closed);
  if (closed) return tube;
  const cap = end => {                                            // half balls, so a neon tube does not end in a hole
    const g = new THREE.SphereGeometry(r, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2), way = curve.getTangentAt(end).multiplyScalar(end ? 1 : -1);
    return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way)).translate(...curve.getPointAt(end).toArray());
  };
  return mergeGeometries([tube, cap(0), cap(1)]);
}

/** Enough corners to look round at its size, few enough to stay cheap. */
const segments = r => Math.max(8, Math.min(28, Math.round(10 + r * 16)));

// ── signs ─────────────────────────────────────────────────────────────────
const HAZE = [0.03, 0.16];                // how bright the haze around neon letters is: a pale one, a colourful one. The picture adds a glow of its own, and pale letters drown in light of their own colour
function paint(text, { color, back, font, glow }) {
  const lines = String(text).split('\n').slice(0, 8), c = document.createElement('canvas'), g = c.getContext('2d');
  const letter = Math.round(LINE_PX * (font === 'vt323' ? 0.86 : 0.62)), face = (FONTS[font] ?? FONTS.bungee).replace('{}', letter);
  g.font = face;
  const wide = Math.max(1, ...lines.map(l => g.measureText(l).width)), margin = LINE_PX * (back ? 0.34 : 0.42);
  const w = wide + margin * 2, h = lines.length * LINE_PX + (back ? LINE_PX * 0.2 : 0), k = Math.min(1, MAX_PX / w);
  c.width = Math.max(2, Math.ceil(w * k)); c.height = Math.max(2, Math.ceil(h * k));
  g.scale(c.width / w, c.height / h);
  if (back) { g.fillStyle = back; g.fillRect(0, 0, w, h); }
  g.font = face; g.textAlign = 'center'; g.textBaseline = 'middle';
  const tint = new THREE.Color(color), lamp = `#${tint.clone().lerp(new THREE.Color('#ffffff'), 0.84).getHexString()}`;
  const pure = 1 - Math.min(tint.r, tint.g, tint.b) / Math.max(tint.r, tint.g, tint.b, 1e-4), light = Math.max(1e-4, 0.2126 * tint.r + 0.7152 * tint.g + 0.0722 * tint.b);
  const haze = `#${tint.multiplyScalar(Math.min(1, (HAZE[0] + HAZE[1] * pure * pure) / light)).getHexString()}`;
  const row = (l, i) => g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * LINE_PX + letter * 0.04);
  if (glow > 0) {                                                 // a tube: wide haze, narrow haze, then the bright gas inside
    g.fillStyle = haze; g.shadowColor = haze;
    for (const blur of [16, 5]) { g.shadowBlur = blur * k; lines.forEach(row); }
    g.shadowBlur = 0; g.strokeStyle = haze; g.lineWidth = letter * 0.07; g.lineJoin = 'round';
    lines.forEach((l, i) => g.strokeText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * LINE_PX + letter * 0.04));
    g.fillStyle = lamp;
  } else { g.fillStyle = color; if (!back) { g.shadowColor = color; g.shadowBlur = 2; } }     // colour under the soft rim, or it would look dirty
  lines.forEach(row);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.userData.shared = true;
  return { map, w: w / LINE_PX, h: h / LINE_PX };
}

// ── the kit ───────────────────────────────────────────────────────────────
const cached = (map, key, make) => { let v = map.get(key); if (v === undefined) map.set(key, v = make()); return v; };
const plain = v => (v?.isColor ? `#${v.getHexString()}` : v?.uuid ?? v);

export function createKit(app) {
  const shapes = new Map(), mats = new Map(), signs = new Map();
  const { engine } = app, reach = { value: 1e9 };          // metres after which things are not drawn, one value for all of them
  const lit = opts => { const m = engine.material(opts); m.uniforms.uReach = reach; m.userData.kit = opts; return m; };

  const shape = (key, make) => cached(shapes, key, () => { const g = make(); g.userData.shared = true; return g; });
  function mesh(geo, mat, at) {
    const m = new THREE.Mesh(geo, mat ?? kit.mat({}));
    if (at) m.position.set(at[0], at[1], at[2]);
    return m;
  }

  const kit = {
    THREE,
    /** The same options give the same material. Pass own: true for one that will be animated, or everything that shares it changes too. */
    mat({ own = false, ...opts } = {}) {
      const make = () => { const m = lit(opts); m.userData.shared = !own; return m; };
      return own ? make() : cached(mats, JSON.stringify(Object.keys(opts).sort().map(k => [k, plain(opts[k])])), make);
    },
    box(w, h, d, mat, at, { bevel = Math.min(0.03, Math.min(w, h, d) * 0.18) } = {}) {
      return mesh(shape(`b${w},${h},${d},${bevel}`, () => bevelBox(w, h, d, bevel)), mat, at);
    },
    cyl(rTop, rBottom, h, mat, at, seg = segments(Math.max(rTop, rBottom))) {
      return mesh(shape(`c${rTop},${rBottom},${h},${seg}`, () => cylinder(rTop, rBottom, h, seg)), mat, at);
    },
    ball(r, mat, at) {
      const seg = segments(r);
      return mesh(shape(`s${r}`, () => new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.6)))), mat, at);
    },
    tube: (points, r, mat) => mesh(shape(`t${r},${points.join(';')}`, () => pipe(points, r)), mat),
    lathe: (profile, mat) => mesh(shape(`l${profile.join(';')}`, () => turned(profile, segments(Math.max(...profile.map(p => p[0]))))), mat),

    /** size is the height of one line in metres. userData.size tells [width, height]. The front looks towards +Z. */
    sign(text, { color = '#f5ecdd', back = null, size = 0.5, font = 'bungee', glow = 0 } = {}) {
      const s = cached(signs, JSON.stringify([String(text), color, back, font, glow]), () => paint(text, { color, back, font, glow }));
      const w = s.w * size, h = s.h * size, face = new THREE.Mesh(shape(`p${w},${h}`, () => new THREE.PlaneGeometry(w, h)),
        kit.mat({ map: s.map, rough: 0.6, ...(glow > 0 ? { glow: '#ffffff', glowPower: glow } : {}), ...(back ? {} : { transparent: true, alphaTest: 0.02 }) }));
      const out = back ? kit.group(face, kit.box(w + 0.05, h + 0.05, 0.05, kit.mat({ color: back, rough: 0.6 }), [0, 0, -0.03], { bevel: 0.012 })) : face;
      out.userData.size = [w, h];
      return out;
    },
    /** Joins everything below an object into as few draw calls as possible. For the parts of a moving model that never move by themselves. */
    join(object) {
      const out = new THREE.Group();
      for (const { geometry: g, material } of melt(object, kit)) out.add(new THREE.Mesh(g, material));
      return out;
    },
    group(...children) { const g = new THREE.Group(); for (const c of children.flat()) if (c) g.add(c); return g; },

    _reach: reach,
    /**
     * The same material for instanced meshes. three.js looks the program of a material up again whenever it changes between instanced and single
     * meshes, in every frame, so each kind has its own.
     */
    _instanced(m) {
      if (!m.userData.kit || !m.userData.shared) return m;
      return cached(mats, `instanced|${m.uuid}`, () => { const twin = lit(m.userData.kit); twin.userData.shared = true; return twin; });
    },

    /** Signs are painted per text. Between two worlds the ones nobody looks at any more are thrown away. */
    _forget() {
      for (const s of signs.values()) s.map.dispose();
      for (const [key, m] of mats) if (m.userData.kit.map) { m.dispose(); mats.delete(key); }
      signs.clear();
    },
  };
  return kit;
}

// ── melting a model down ──────────────────────────────────────────────────
/** Everything two materials must agree on to be drawn together once their colours are moved into the vertices; null when it cannot be done. */
function family(m) {
  const k = m.userData.kit;
  if (!k || !m.userData.shared || k.map || k.vertexColors || k.transparent || k.alphaTest || (k.opacity ?? 1) < 1) return null;
  const own = k.glow === true || (k.glow && plain(new THREE.Color(k.glow)) === plain(new THREE.Color(k.color ?? '#ffffff')));
  if (k.glow && !own) return null;
  const { rough = 0.75, metal = 0, glowPower = 1, side, rim, flatShading } = k;
  return { rough: Math.round(rough * 6) / 6, metal: Math.round(metal * 4) / 4, ...(own ? { glow: true, glowPower } : {}),
    ...(side ? { side } : {}), ...(rim === undefined ? {} : { rim }), ...(flatShading ? { flatShading } : {}) };
}

/** Turns a tree of meshes into as few { geometry, material } pairs as possible, everything in the space of the root. */
export function melt(root, kit) {
  const groups = new Map(), inverse = new THREE.Matrix4();
  root.updateMatrixWorld(true);
  inverse.copy(root.matrixWorld).invert();
  root.traverse(o => {
    if (!o.isMesh || !o.visible) return;
    const material = Array.isArray(o.material) ? o.material[0] : o.material, same = family(material), key = same ? JSON.stringify(same) : material.uuid;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', ...(same ? [] : ['color'])].includes(name)) g.deleteAttribute(name);
    g.morphAttributes = {};
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld));
    if (o.matrixWorld.determinant() < 0) flip(g);
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count;
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
    if (same) {
      const c = new THREE.Color(material.userData.kit.color ?? '#ffffff'), colors = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
    let group = groups.get(key);
    if (!group) groups.set(key, group = { material: same ? kit.mat({ ...same, vertexColors: true }) : material, parts: [] });
    group.parts.push(g);
  });
  return [...groups.values()].map(({ material, parts }) => {
    const geo = parts.length === 1 ? parts[0] : mergeGeometries(parts);
    if (!geo) throw new Error('the parts of this model cannot be joined');
    geo.computeBoundingSphere();
    return { geometry: geo, material };
  });
}
/** A mirrored part has its triangles inside out. */
function flip(g) {
  for (const a of Object.values(g.attributes)) {
    const n = a.itemSize, v = a.array;
    for (let i = 0; i < v.length; i += n * 3) for (let k = 0; k < n; k++) { const t = v[i + n + k]; v[i + n + k] = v[i + n * 2 + k]; v[i + n * 2 + k] = t; }
  }
}

// ── drawing many ──────────────────────────────────────────────────────────
const NEAR_CASTER = 28;            // props this close are kept even outside the picture, because their shadows may reach into it
const planes = Array.from({ length: 6 }, () => new THREE.Vector4());

/** Reads the side planes of a camera, pointing inwards. */
export function readPlanes(camera, matrix) {
  matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const e = matrix.elements;
  for (let i = 0; i < 4; i++) {
    const row = i >> 1, s = i & 1 ? -1 : 1, p = planes[i].set(e[3] + s * e[row], e[7] + s * e[4 + row], e[11] + s * e[8 + row], e[15] + s * e[12 + row]);
    p.divideScalar(Math.hypot(p.x, p.y, p.z) || 1);
  }
}
/** True when a ball touches the picture, with some air around it because the camera moves before the next look. */
export function inPicture(x, y, z, r) {
  for (let i = 0; i < 4; i++) { const p = planes[i]; if (p.x * x + p.y * y + p.z * z + p.w < -r) return false; }
  return true;
}

/**
 * One look of a still prop and everybody who wears it, drawn with one call per material however many there are.
 * An item is { m: 16 numbers, light: 4 numbers, x, y, z, r, tall }. The buffers hold only what can be seen, so a full world costs little.
 */
export class Look {
  constructor(parts, parent) {
    this.parts = parts; this.parent = parent;
    this.items = []; this.meshes = []; this.room = 0; this.seen = 0; this.dirty = true;
  }
  add(item) { item.slot = this.items.push(item) - 1; this.dirty = true; }
  remove(item) {
    const last = this.items.pop();
    if (last !== item) { this.items[item.slot] = last; last.slot = item.slot; }
    this.dirty = true;
  }
  grow() {
    this.room = Math.max(4, this.room * 2, this.items.length);
    this.matrices = new THREE.InstancedBufferAttribute(new Float32Array(this.room * 16), 16).setUsage(THREE.DynamicDrawUsage);
    this.lights = new THREE.InstancedBufferAttribute(new Float32Array(this.room * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.free(false);
    this.meshes = this.parts.map(({ geometry: g, material }) => {
      const mesh = new THREE.InstancedMesh(g, material, 0);
      g.setAttribute('instanceLight', this.lights);
      mesh.instanceMatrix = this.matrices;
      mesh.frustumCulled = false;
      mesh.castShadow = !material.transparent;
      this.parent.add(mesh);
      return mesh;
    });
  }
  /**
   * Collects what is near enough and in the picture. Things vanish at the distance where they are only a few pixels tall.
   * shade: { far, long } of props.js. When nobody who is drawn is near enough to throw a shadow anybody sees, the look is left out of the shadow map.
   */
  draw(eye, view, reach, shade) {
    const { items } = this;
    if (!items.length) { for (const mesh of this.meshes) mesh.visible = false; return 0; }
    if (items.length > this.room) this.grow();
    let n = 0, sum = 0, casts = false;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      it.place = -1;
      const dx = it.x - eye.x, dy = it.y - eye.y, dz = it.z - eye.z, d2 = dx * dx + dy * dy + dz * dz, far = Math.min(view, Math.max(45, it.r * reach)) + it.r;
      if (d2 > far * far) continue;
      if (d2 > NEAR_CASTER * NEAR_CASTER && !inPicture(it.x, it.y, it.z, it.r + 1.5 + Math.sqrt(d2) * 0.03)) continue;
      sum = (sum * 31 + i + 1) | 0;
      it.place = n++;
      casts ||= d2 < (shade.far + it.r + it.tall * shade.long) ** 2;
    }
    for (const mesh of this.meshes) mesh.castShadow = casts && !mesh.material.transparent;
    if (sum !== this.seen || this.dirty) {
      this.seen = sum;
      this.dirty = false;
      const m = this.matrices.array, l = this.lights.array;
      let k = 0;
      for (let i = 0; i < items.length && k < n; i++) if (items[i].place === k) { m.set(items[i].m, k * 16); l.set(items[i].light, k * 4); k++; }
      for (const a of [this.matrices, this.lights]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
      for (const mesh of this.meshes) { mesh.count = n; mesh.visible = n > 0; }
    }
    return n;
  }
  free(all = true) {
    for (const mesh of this.meshes) { mesh.removeFromParent(); mesh.dispose(); }
    for (const p of this.parts) p.geometry.dispose();          // forgets the old buffers; what is still used is sent again
    if (all) this.meshes = [];
  }
}

// ── pictures for palettes ─────────────────────────────────────────────────
const STUDIO = {
  uSunDir: new THREE.Vector3(0.45, 0.65, 0.62).normalize(), uSunColor: new THREE.Color(2.3, 1.95, 1.6), uSkyLight: new THREE.Color(0.66, 0.68, 0.92), uGroundLight: new THREE.Color(0.34, 0.24, 0.28),
  uFogColor: new THREE.Color(0.2, 0.17, 0.3), uFogSun: new THREE.Color(0.5, 0.3, 0.25), uFogDensity: 0, uWet: 0, uNight: 0.4, uShadowParams: new THREE.Vector4(0, 1, 0, 1),
};
const curve = x => (x < 0.35 ? x : 0.35 + 0.65 * (1 - Math.exp(-(x - 0.35) / 0.65)));          // the shoulder of the tone curve in engine-post.js
const encode = x => 255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055);

/** One picture of a model in studio light as a data address, made at once: palettes need the address, not a promise. */
export function photo(engine, view, px, { async = false } = {}) {
  const { renderer, uniforms } = engine, scene = new THREE.Scene(), camera = new THREE.OrthographicCamera();
  const target = new THREE.WebGLRenderTarget(px, px, { type: THREE.HalfFloatType, samples: 4, stencilBuffer: false });
  const before = {}, clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(), bound = renderer.getRenderTarget(), autoShadow = renderer.shadowMap.enabled;
  view.position.set(0, 0, 0); view.rotation.set(0, 0, 0); view.scale.setScalar(1);
  scene.add(view);
  engine.lit(view);                                             // outside of the world this means: no lamps, open sky
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(view), mid = box.getCenter(new THREE.Vector3()), far = box.getSize(new THREE.Vector3()).length() + 1, p = new THREE.Vector3();
  camera.position.set(0.62, 0.5, 1).normalize().multiplyScalar(far * 2).add(mid);
  camera.lookAt(mid);
  camera.updateMatrixWorld(true);
  let half = 0.05;
  for (let i = 0; i < 8; i++) {
    p.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(camera.matrixWorldInverse);
    half = Math.max(half, Math.abs(p.x), Math.abs(p.y));
  }
  half *= 1.06;
  Object.assign(camera, { left: -half, right: half, top: half, bottom: -half, near: 0.1, far: far * 4 }).updateProjectionMatrix();

  const raw = new Uint16Array(px * px * 4);
  let coming = null;
  for (const k of Object.keys(STUDIO)) { before[k] = uniforms[k].value; uniforms[k].value = STUDIO[k]; }
  try {
    renderer.shadowMap.enabled = false;
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    if (async) coming = renderer.readRenderTargetPixelsAsync(target, 0, 0, px, px, raw);
    else renderer.readRenderTargetPixels(target, 0, 0, px, px, raw);
  } finally {
    for (const k of Object.keys(STUDIO)) uniforms[k].value = before[k];
    renderer.shadowMap.enabled = autoShadow;
    renderer.setRenderTarget(bound);
    renderer.setClearColor(clear, alpha);
    if (!coming) target.dispose();
    view.removeFromParent();
  }
  if (coming) return coming.then(() => develop(raw, px)).finally(() => target.dispose());
  return develop(raw, px);
}

/** The numbers of the graphics card as an address of a picture. */
function develop(raw, px) {
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d'), out = pen.createImageData(px, px), half16 = THREE.DataUtils.fromHalfFloat;
  canvas.width = canvas.height = px;
  for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
    const i = ((px - 1 - y) * px + x) * 4, o = (y * px + x) * 4, a = half16(raw[i + 3]);       // pictures of WebGL stand on their head
    if (a < 0.004) continue;
    for (let k = 0; k < 3; k++) out.data[o + k] = encode(curve(half16(raw[i + k]) / a));
    out.data[o + 3] = Math.min(1, a) * 255;
  }
  pen.putImageData(out, 0, 0);
  return canvas.toDataURL('image/png');
}
