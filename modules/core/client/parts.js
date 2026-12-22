// Turns many small PropKit shapes into very few meshes: every shape bakes its colour into the vertices and shapes with the
// same finish are merged. A lamp of twenty shapes is then two draw calls: its body and its light.

const FINISH = {
  paint: { rough: 0.72 },
  gloss: { rough: 0.28 },
  wood: { rough: 0.85 },
  leaf: { rough: 0.95 },
  metal: { rough: 0.32, metal: 0.85 },
};

const LETTERS = 80, SMALL_PRINT = 40;          // metres, for the naked eye; a telescope brings them closer
const EYE = 72;                                // field of view of the naked eye in degrees

export class Parts {
  constructor(kit) {
    this.kit = kit;
    this.THREE = kit.THREE;
    this.bins = new Map();            // finish or glow key -> { opts, shapes }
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

  /** Adds a mesh or geometry. `finish` is a key of FINISH, or { glow: power } for something that shines. */
  add(shape, color, finish = 'paint', at, rot) {
    const { Matrix4, Vector3, Quaternion, Euler, Color } = this.THREE;
    const glow = typeof finish === 'object' ? finish.glow : 0;
    const key = glow ? `glow:${color}:${glow}` : finish;
    let bin = this.bins.get(key);
    if (!bin) this.bins.set(key, bin = { opts: glow ? { color, glow: color, glowPower: glow } : { ...FINISH[finish], vertexColors: true }, shapes: [], glow });
    const m = this.base.clone();
    if (at || rot) m.multiply(new Matrix4().compose(new Vector3(...(at ?? [0, 0, 0])), new Quaternion().setFromEuler(new Euler(...(rot ?? [0, 0, 0]))), new Vector3(1, 1, 1)));
    if (shape.isObject3D) { shape.updateMatrix(); m.multiply(shape.matrix); }
    bin.shapes.push({ geometry: shape.isObject3D ? shape.geometry : shape, matrix: m, color: new Color(color) });
    return this;
  }

  box(w, h, d, color, at, { finish, rot, bevel = 0 } = {}) { return this.add(this.kit.box(w, h, d, this.blank, undefined, { bevel }), color, finish, at, rot); }
  cyl(top, bottom, h, color, at, { finish, rot, seg = 12 } = {}) { return this.add(this.kit.cyl(top, bottom, h, this.blank, undefined, seg), color, finish, at, rot); }
  tube(points, r, color, { finish, seg = 10, sides = 6 } = {}) {
    const { CatmullRomCurve3, TubeGeometry, Vector3 } = this.THREE;
    return this.add(new TubeGeometry(new CatmullRomCurve3(points.map(p => new Vector3(...p))), seg, r, sides), color, finish);
  }
  lathe(profile, color, at, { finish, seg = 14, rot } = {}) {
    const { LatheGeometry, Vector2 } = this.THREE;
    return this.add(new LatheGeometry(profile.map(p => new Vector2(p[0], p[1])), seg), color, finish, at, rot);
  }
  ball(r, color, at, { finish, detail = [10, 7], squash = 1 } = {}) {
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

  /** One mesh per finish. */
  meshes() {
    return [...this.bins.values()].map(bin => new this.THREE.Mesh(merge(this.THREE, bin.shapes), this.kit.mat(bin.opts)));
  }
  build(...extra) { return this.kit.group(...this.meshes(), ...extra.filter(Boolean)); }
}

/** Bakes transforms and colours into one indexed geometry. */
export function merge(THREE, shapes) {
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
  const out = new THREE.BufferGeometry();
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

/** Lettering on the side nobody sees or too far away to read is not drawn. sides: { front, back, small }, lists of meshes. */
export function showSides(view, sides, prop, camera) {
  const dx = camera.position.x - prop.x, dz = camera.position.z - prop.z, front = dx * Math.sin(prop.yaw) + dz * Math.cos(prop.yaw) > 0, far = Math.hypot(dx, dz) * camera.fov / EYE / (prop.scale || 1);
  for (const m of sides.front) m.visible = front && far < LETTERS;
  for (const m of sides.back) m.visible = !front && far < LETTERS;
  if (far > SMALL_PRINT) for (const m of sides.small) m.visible = false;
}

/** '#rrggbb' as block light, scaled so that the strongest channel is `power` (0..15). */
export function lightOf(hex, power) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), top = Math.max(...c, 0.01);
  return c.map(v => Math.round(Math.pow(v / top, 1.4) * power));
}
