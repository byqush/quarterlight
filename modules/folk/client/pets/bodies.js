// The six machines: each is one shape and one draw call. Every corner knows the part it belongs to and the hinge of that part, so legs, ears and wings
// move on the graphics card and a pose is nothing but a few numbers. Front looks along -Z like every body, feet stand on y = 0; the two that fly have
// their middle there. Owner: W19.3.

export const KINDS = ['mutt', 'moth', 'kettle', 'radio', 'crab', 'kite'];
const PARTS = 8, TAU = Math.PI * 2;

/** tall: metres to its top, above the feet. hover: metres above the ground at which it flies. wide: half its width, to keep clear of walls and people. */
export const BUILD = {
  mutt: { tall: 0.86, hover: 0, wide: 0.3, warm: '#ffb27a' },
  moth: { tall: 0.3, hover: 1.4, wide: 0.42, warm: '#ffd27a' },
  kettle: { tall: 0.72, hover: 0, wide: 0.3, warm: '#8ef0e3' },
  radio: { tall: 0.92, hover: 0, wide: 0.28, warm: '#ffb13d' },
  crab: { tall: 0.62, hover: 0, wide: 0.42, warm: '#ff7093' },
  kite: { tall: 0.45, hover: 1.55, wide: 0.42, warm: '#8fd0ff' },
};

/** Where the small copies stand on the bench, in metres from the foot of it, and how much smaller they are. The two that fly hang a little higher. */
export const MINI = 0.4;
export const slotOf = kind => { const i = KINDS.indexOf(kind); return [(i - 2.5) * 0.34, 0.93 + (BUILD[kind].hover ? 0.24 : 0), 0.04]; };

// ── shader ────────────────────────────────────────────────────────────────
const HEAD = /* glsl */`
uniform vec4 uPart[${PARTS * 2}];       // two for each part: turn around x, y, z and size, then a shift
uniform vec4 uBody;                     // the whole machine: turn around x, y, z and how tall it is pulled
uniform float uWave;
attribute vec4 aHinge;                  // hinge x, y, z and number of the part
mat3 petTurn(vec3 a) {
  vec3 s = sin(a), c = cos(a);
  return mat3(c.y, 0.0, -s.y, 0.0, 1.0, 0.0, s.y, 0.0, c.y) * mat3(1.0, 0.0, 0.0, 0.0, c.x, s.x, 0.0, -s.x, c.x) * mat3(c.z, s.z, 0.0, -s.z, c.z, 0.0, 0.0, 0.0, 1.0);
}
void petPose(inout vec3 p, inout vec3 n, float flutter) {
  int i = int(aHinge.w + 0.5) * 2;
  vec4 r = uPart[i];
  mat3 m = petTurn(r.xyz);
  p.xy += vec2(sin(uWave + p.z * 7.0), cos(uWave * 0.8 + p.z * 5.0) * 0.6) * flutter;
  p = m * ((p - aHinge.xyz) * r.w) + aHinge.xyz + uPart[i + 1].xyz;
  m = petTurn(uBody.xyz) * m;
  n = m * n;
  float w = 1.0 / sqrt(uBody.w);
  p = petTurn(uBody.xyz) * (p * vec3(w, uBody.w, w));
}
`;
const BODY = `  vec3 transformed = position, objectNormal = normal;
  petPose(transformed, objectNormal, aFinish.z);
  vFinish = aFinish.xy;`;

/** Teaches the material of the engine to bend, to shine per corner and to be brass here and paper there. */
function reshape(material, uniforms) {
  const swap = (key, from, to) => {
    if (!material[key].includes(from)) throw new Error(`the shader of the engine has changed: "${from}" is gone`);
    material[key] = material[key].replace(from, () => to);
  };
  swap('vertexShader', 'void main() {', `${HEAD}attribute vec3 aFinish;\nvarying vec2 vFinish;\nvoid main() {`);
  swap('vertexShader', '  vec3 transformed = position, objectNormal = normal;', BODY);
  swap('fragmentShader', 'void main() {', 'uniform float uShine;\nvarying vec2 vFinish;\nvoid main() {');
  swap('fragmentShader', 'base *= vTint;', 'base.rgb *= vTint.rgb;');
  swap('fragmentShader', 'glow *= vTint.rgb;', 'glow = vTint.rgb * vTint.a * uShine;');
  swap('fragmentShader', 'uRough, uMetal)', 'vFinish.x, vFinish.y)');
  Object.assign(material.uniforms, uniforms);
  return material;
}

// ── shaping ───────────────────────────────────────────────────────────────
const PAPER = '#f0e2c6', BRASS = '#c99a45', TIN = '#a9b0bd', INK = '#1c1826';
const METAL = { rough: 0.32, metal: 0.7 }, ENAMEL = { rough: 0.28, metal: 0.05 };

/** Collects pieces into one geometry. hinges: part -> [x, y, z]. */
function clay(THREE, kit, hinges = {}) {
  const position = [], normal = [], color = [], hinge = [], finish = [], index = [];
  const tint = new THREE.Color(), m = new THREE.Matrix4(), n3 = new THREE.Matrix3(), e = new THREE.Euler(), q = new THREE.Quaternion(), v = new THREE.Vector3();

  /** at, turn, size place the piece. part: what it moves with. glow: light of its own. wave: how far cloth flutters, a number or a function of z. */
  function add(geometry, paint, { at = [0, 0, 0], turn = [0, 0, 0], size = 1, part = 0, glow = 0, rough = 0.7, metal = 0, wave = 0 } = {}) {
    const first = position.length / 3, p = geometry.attributes.position, n = geometry.attributes.normal, h = hinges[part] ?? [0, 0, 0], s = Array.isArray(size) ? size : [size, size, size];
    m.compose(v.set(...at), q.setFromEuler(e.set(...turn)), new THREE.Vector3(...s));
    n3.getNormalMatrix(m);
    tint.set(paint);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      position.push(v.x, v.y, v.z);
      finish.push(rough, metal, typeof wave === 'function' ? wave(v.z) : wave);
      v.fromBufferAttribute(n, i).applyMatrix3(n3).normalize();
      normal.push(v.x, v.y, v.z);
      color.push(tint.r, tint.g, tint.b, glow);
      hinge.push(...h, part);
    }
    if (geometry.index) for (const i of geometry.index.array) index.push(first + i); else for (let i = 0; i < p.count; i++) index.push(first + i);
    if (!geometry.userData.shared) geometry.dispose();
  }
  const can = (top, bottom, h, seg = 10, open = false) => new THREE.CylinderGeometry(top, bottom, h, seg, 1, open);
  return {
    add,
    /** Tin with cut edges, 44 triangles, the box of the kit. */
    box: (w, h, d, paint, o) => add(kit.box(w, h, d, null, null, { bevel: Math.min(w, h, d) * 0.2 }).geometry, paint, o),
    slab: (w, h, d, paint, o) => add(new THREE.BoxGeometry(w, h, d), paint, o),
    ball: (r, paint, o = {}) => add(new THREE.SphereGeometry(r, o.seg ?? 10, o.rings ?? 7), paint, o),
    can: (top, bottom, h, paint, o = {}) => add(can(top, bottom, h, o.seg, o.open), paint, o),
    /** A flat round piece, seen from both sides. It lies on the ground until it is turned. */
    disc: (r, paint, o = {}) => add(new THREE.CircleGeometry(r, o.seg ?? 8).rotateX(-Math.PI / 2), paint, o),
    cone: (r, h, paint, o = {}) => add(new THREE.ConeGeometry(r, h, o.seg ?? 4), paint, o),
    ring: (r, thick, paint, o = {}) => add(new THREE.TorusGeometry(r, thick, 3, o.seg ?? 12, o.arc ?? TAU), paint, o),
    turned: (profile, paint, o = {}) => add(new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), o.seg ?? 14), paint, o),
    wire: (points, r, paint, o = {}) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), o.along ?? 8, r, o.around ?? 5), paint, o),
    /** A flat piece of paper: corners around its middle, seen from both sides. */
    sheet(points, paint, o) {
      const g = new THREE.BufferGeometry(), flat = [];
      for (let i = 1; i + 1 < points.length; i++) flat.push(...points[0], ...points[i], ...points[i + 1]);
      g.setAttribute('position', new THREE.Float32BufferAttribute(flat, 3));
      g.computeVertexNormals();
      add(g, paint, o);
    },
    done() {
      const g = new THREE.BufferGeometry(), set = (name, list, size) => g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
      set('position', position, 3); set('normal', normal, 3); set('color', color, 4); set('aHinge', hinge, 4); set('aFinish', finish, 3);
      g.setIndex(index);
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.35, 0), 1.6);           // it moves: a little more than it needs
      return g;
    },
  };
}

// ── the six ───────────────────────────────────────────────────────────────
const SHAPES = {
  mutt(c) {
    const RED = '#d2502a', EAR = '#5a2a22';
    c.can(0.155, 0.155, 0.4, RED, { at: [0, 0.4, 0.02], turn: [Math.PI / 2, 0, 0], seg: 12, ...ENAMEL });
    for (const z of [-0.15, 0.19]) c.can(0.163, 0.163, 0.035, PAPER, { at: [0, 0.4, z], turn: [Math.PI / 2, 0, 0], seg: 12, open: true, ...ENAMEL });
    for (const x of [-1, 1]) { c.can(0.05, 0.05, 0.014, BRASS, { at: [x * 0.155, 0.42, 0.02], turn: [0, 0, Math.PI / 2], seg: 6, ...METAL }); c.slab(0.012, 0.045, 0.014, INK, { at: [x * 0.16, 0.417, 0.02] }); }
    // head
    c.box(0.25, 0.2, 0.2, RED, { at: [0, 0.62, -0.28], part: 1, ...ENAMEL });
    c.can(0.075, 0.09, 0.15, PAPER, { at: [0, 0.57, -0.43], turn: [-Math.PI / 2, 0, 0], part: 1, seg: 8, ...ENAMEL });
    c.ball(0.036, INK, { at: [0, 0.605, -0.505], part: 1, seg: 6, rings: 4, rough: 0.2 });
    for (const x of [-0.072, 0.072]) { c.can(0.05, 0.05, 0.014, INK, { at: [x, 0.66, -0.383], turn: [Math.PI / 2, 0, 0], part: 1, seg: 8 }); c.ball(0.03, '#ffd27a', { at: [x, 0.66, -0.387], size: [1, 1, 0.6], part: 1, seg: 6, rings: 4, glow: 1.5 }); }
    c.slab(0.045, 0.22, 0.13, EAR, { at: [-0.15, 0.62, -0.26], turn: [0.15, 0, -0.18], part: 1, rough: 0.6 });
    c.cone(0.085, 0.2, EAR, { at: [0.085, 0.8, -0.26], turn: [0, Math.PI / 4, -0.2], part: 1, rough: 0.6 });
    c.can(0.1, 0.11, 0.05, '#2f8f88', { at: [0, 0.505, -0.2], turn: [-0.75, 0, 0], seg: 8, rough: 0.5 });
    c.can(0.035, 0.035, 0.012, '#ffc24d', { at: [0, 0.44, -0.235], turn: [1.2, 0, 0], seg: 6, glow: 0.25, ...METAL });
    [[-0.095, -0.13, 2], [0.095, -0.13, 3], [-0.095, 0.17, 4], [0.095, 0.17, 5]].forEach(([x, z, part]) => {
      c.can(0.036, 0.03, 0.26, TIN, { at: [x, 0.19, z], part, seg: 6, open: true, ...METAL });
      c.can(0.044, 0.056, 0.075, PAPER, { at: [x, 0.037, z - 0.012], size: [1, 1, 1.25], part, seg: 6, ...ENAMEL });
    });
    const spring = Array.from({ length: 13 }, (_, i) => [Math.sin(i * 1.4) * 0.032, 0.47 + i * 0.016, 0.22 + i * 0.006 + Math.cos(i * 1.4) * 0.03]);
    c.wire(spring, 0.009, TIN, { part: 6, along: 18, around: 3, ...METAL });
    c.ball(0.036, PAPER, { at: [0, 0.69, 0.3], part: 6, seg: 6, rings: 4, ...ENAMEL });
  },

  moth(c) {
    const FUR = '#f3dfb6', WING = '#e2a95c', RIM = '#7d3f33';
    c.ball(0.085, '#8a5a42', { at: [0, 0, 0.08], size: [1, 0.95, 1.9], seg: 9 });
    for (const z of [0.07, 0.14]) c.can(0.088, 0.086, 0.022, FUR, { at: [0, 0, z], turn: [Math.PI / 2, 0, 0], seg: 9, open: true });
    c.ball(0.115, FUR, { at: [0, 0.012, -0.08], size: [1.05, 0.95, 0.9], seg: 9, rings: 6, rough: 1 });
    c.ball(0.078, '#b97d57', { at: [0, 0.03, -0.19], seg: 8, rings: 6, rough: 0.9 });
    for (const x of [-1, 1]) {
      c.ball(0.036, INK, { at: [x * 0.056, 0.045, -0.225], seg: 6, rings: 4, rough: 0.12 });
      c.wire([[x * 0.03, 0.09, -0.21], [x * 0.09, 0.19, -0.27], [x * 0.18, 0.23, -0.29]], 0.009, FUR, { along: 5, around: 3 });
      for (const [k, w] of [[0.35, 0.05], [0.65, 0.045], [0.95, 0.03]]) c.sheet([[x * (0.03 + k * 0.15), 0.1 + k * 0.13, -0.22 - k * 0.07], [x * (0.03 + k * 0.15 + w), 0.1 + k * 0.13 + w, -0.21 - k * 0.07], [x * (0.03 + k * 0.15 + w * 0.4), 0.1 + k * 0.13 + w * 1.5, -0.21 - k * 0.07]], FUR);
      const part = x < 0 ? 1 : 2, up = [[0, 0.03, -0.1], [0.14, 0.03, -0.27], [0.33, 0.03, -0.33], [0.46, 0.03, -0.28], [0.44, 0.03, -0.12], [0.3, 0.03, 0.02], [0.02, 0.03, 0.03]], low = [[0, 0.02, 0], [0.26, 0.02, 0.03], [0.34, 0.02, 0.17], [0.25, 0.02, 0.3], [0.13, 0.02, 0.27], [0.02, 0.02, 0.1]];
      const side = list => (x < 0 ? list.map(([a, y, z]) => [-a, y, z]).reverse() : list), inner = (list, k, y) => { const mx = list.reduce((s, p) => s + p[0], 0) / list.length, mz = list.reduce((s, p) => s + p[2], 0) / list.length; return list.map(([a, b, z]) => [mx + (a - mx) * k, b + y, mz + (z - mz) * k]); };
      for (const [list, k] of [[up, 0.8], [low, 0.78]]) {
        c.sheet(side(list), RIM, { part, rough: 0.85 });
        for (const y of [-0.005, 0.005]) c.sheet(side(inner(list, k, y)), WING, { part, rough: 0.85, glow: 0.22 });
      }
      for (const y of [-0.011, 0.011]) {
        c.disc(0.055, INK, { at: [x * 0.31, 0.03 + y, -0.2], part, seg: 10 });
        c.disc(0.034, '#ffe0a0', { at: [x * 0.31, 0.03 + y * 1.3, -0.2], part, seg: 8, glow: 1.3 });
        c.disc(0.026, '#ff8f5a', { at: [x * 0.21, 0.02 + y, 0.17], part, seg: 8, glow: 0.8 });
      }
    }
    // the lamp it carries
    c.can(0.004, 0.004, 0.16, INK, { at: [0, -0.14, 0.02], part: 3, seg: 4, open: true });
    c.cone(0.07, 0.05, BRASS, { at: [0, -0.225, 0.02], part: 3, seg: 7, ...METAL });
    c.can(0.045, 0.052, 0.09, '#ffcf70', { at: [0, -0.29, 0.02], part: 3, seg: 7, glow: 2.1 });
    for (let i = 0; i < 3; i++) c.slab(0.01, 0.1, 0.01, BRASS, { at: [Math.sin(i * TAU / 3) * 0.054, -0.29, 0.02 + Math.cos(i * TAU / 3) * 0.054], part: 3, ...METAL });
    c.can(0.058, 0.05, 0.022, BRASS, { at: [0, -0.345, 0.02], part: 3, seg: 7, ...METAL });
  },

  kettle(c) {
    const TEAL = '#2a8c86', COPPER = '#c8713d';
    c.turned([[0, 0.1], [0.17, 0.1], [0.235, 0.19], [0.235, 0.27], [0.19, 0.38], [0.11, 0.435]], TEAL, { at: [0, 0, 0.03], seg: 13, ...ENAMEL });
    c.can(0.241, 0.241, 0.024, COPPER, { at: [0, 0.23, 0.03], seg: 13, open: true, ...METAL });
    c.can(0.1, 0.13, 0.03, COPPER, { at: [0, 0.445, 0.03], part: 7, seg: 9, ...METAL });
    c.ball(0.032, INK, { at: [0, 0.485, 0.03], part: 7, seg: 6, rings: 4, rough: 0.3 });
    c.ring(0.17, 0.017, INK, { at: [0, 0.41, 0.03], turn: [0, Math.PI / 2, 0], arc: Math.PI, seg: 8, rough: 0.4 });
    // head
    c.ball(0.15, TEAL, { at: [0, 0.42, -0.25], size: [1.1, 0.92, 0.92], part: 1, seg: 11, rings: 6, ...ENAMEL });
    c.ball(0.065, PAPER, { at: [0, 0.375, -0.365], size: [1.25, 0.8, 0.7], part: 1, seg: 7, rings: 4, ...ENAMEL });
    c.cone(0.02, 0.025, COPPER, { at: [0, 0.412, -0.408], turn: [Math.PI, 0, 0], part: 1, seg: 4, ...METAL });
    for (const x of [-1, 1]) {
      c.cone(0.075, 0.15, TEAL, { at: [x * 0.095, 0.57, -0.24], turn: [0, Math.PI / 4, -x * 0.25], part: 1, ...ENAMEL });
      c.cone(0.042, 0.1, COPPER, { at: [x * 0.093, 0.56, -0.266], turn: [0, Math.PI / 4, -x * 0.25], part: 1, ...METAL });
      c.ball(0.038, '#d9ff9a', { at: [x * 0.07, 0.455, -0.368], size: [0.85, 1.1, 0.45], part: 1, seg: 6, rings: 4, glow: 1.2 });
      c.slab(0.012, 0.062, 0.012, INK, { at: [x * 0.07, 0.455, -0.384], part: 1 });
      for (const y of [-0.012, 0.014]) c.sheet([[x * 0.07, 0.374 + y, -0.4], [x * 0.07, 0.383 + y, -0.4], [x * 0.2, 0.38 + y * 3.4, -0.37]], PAPER, { part: 1, glow: 0.1 });
    }
    [[-0.11, -0.1, 2], [0.11, -0.1, 3], [-0.11, 0.15, 4], [0.11, 0.15, 5]].forEach(([x, z, part]) => { c.can(0.045, 0.036, 0.13, TEAL, { at: [x, 0.085, z], part, seg: 6, open: true, ...ENAMEL }); c.can(0.05, 0.055, 0.04, COPPER, { at: [x, 0.02, z - 0.008], part, seg: 6, ...METAL }); });
    // the spout is the tail
    c.wire([[0, 0.24, 0.23], [0, 0.29, 0.36], [0, 0.42, 0.41], [0, 0.55, 0.38], [0, 0.64, 0.42]], 0.036, TEAL, { part: 6, along: 8, around: 6, ...ENAMEL });
    c.can(0.05, 0.04, 0.035, COPPER, { at: [0, 0.645, 0.425], turn: [0.4, 0, 0], part: 6, seg: 8, ...METAL });
  },

  radio(c) {
    const WOOD = '#7c4224', SHOE = '#d9542b';
    c.box(0.46, 0.31, 0.2, WOOD, { at: [0, 0.53, 0], part: 1, rough: 0.45 });
    c.slab(0.41, 0.26, 0.016, PAPER, { at: [0, 0.53, -0.104], part: 1, rough: 0.5 });
    c.disc(0.095, INK, { at: [-0.095, 0.53, -0.115], turn: [-Math.PI / 2, 0, 0], part: 1, seg: 12 });
    for (const r of [0.095, 0.062]) c.ring(r, 0.007, BRASS, { at: [-0.095, 0.53, -0.122], part: 4, seg: 12, ...METAL });
    c.ball(0.03, BRASS, { at: [-0.095, 0.53, -0.12], size: [1, 1, 0.5], part: 4, seg: 6, rings: 4, ...METAL });
    // the lit dial is its face
    c.slab(0.17, 0.12, 0.02, INK, { at: [0.105, 0.57, -0.113], part: 1, rough: 0.3 });
    c.slab(0.145, 0.095, 0.012, '#ffb13d', { at: [0.105, 0.57, -0.12], part: 1, glow: 1.1 });
    for (const x of [-0.036, 0.036]) c.slab(0.02, 0.045, 0.008, INK, { at: [0.105 + x, 0.575, -0.127], part: 1 });
    c.slab(0.05, 0.01, 0.008, INK, { at: [0.105, 0.536, -0.127], part: 1 });
    for (const x of [0.06, 0.15]) c.can(0.025, 0.028, 0.03, BRASS, { at: [x, 0.455, -0.122], turn: [-Math.PI / 2, 0, 0], part: 1, seg: 6, ...METAL });
    c.wire([[-0.15, 0.68, 0], [-0.14, 0.75, 0], [0.14, 0.75, 0], [0.15, 0.68, 0]], 0.014, INK, { part: 1, along: 7, around: 4, rough: 0.5 });
    c.can(0.005, 0.008, 0.34, TIN, { at: [0.19, 0.85, 0.06], part: 5, seg: 4, open: true, ...METAL });
    c.ball(0.022, '#ff4f7b', { at: [0.19, 1.02, 0.06], part: 5, seg: 6, rings: 4, glow: 1.4 });
    [[-0.11, 2], [0.11, 3]].forEach(([x, part]) => {
      c.can(0.02, 0.02, 0.17, TIN, { at: [x, 0.31, -0.02], turn: [0.22, 0, 0], part, seg: 6, open: true, ...METAL });
      c.ball(0.032, BRASS, { at: [x, 0.23, -0.04], part, seg: 6, rings: 4, ...METAL });
      c.can(0.018, 0.018, 0.17, TIN, { at: [x, 0.145, -0.022], turn: [-0.22, 0, 0], part, seg: 6, open: true, ...METAL });
      c.box(0.105, 0.065, 0.2, SHOE, { at: [x, 0.034, -0.04], part, ...ENAMEL });
    });
  },

  crab(c) {
    const ROSE = '#b8324f', DARK = '#6d1f3a';
    c.box(0.52, 0.17, 0.36, ROSE, { at: [0, 0.235, 0.02], ...ENAMEL });
    c.slab(0.54, 0.026, 0.38, BRASS, { at: [0, 0.225, 0.02], ...METAL });
    c.box(0.4, 0.13, 0.22, ROSE, { at: [0, 0.365, 0.07], turn: [-0.28, 0, 0], ...ENAMEL });
    for (let i = 0; i < 6; i++) c.slab(0.055, 0.03, 0.05, i === 5 ? '#ffd27a' : PAPER, { at: [-0.12 + (i % 3) * 0.12, 0.425 - (i > 2 ? 0.022 : 0), 0.03 - (i > 2 ? 0.072 : 0)], turn: [-0.28, 0, 0], rough: 0.35, glow: i === 5 ? 0.7 : 0 });
    // the price flag
    c.box(0.2, 0.12, 0.05, INK, { at: [0, 0.5, 0.17], ...ENAMEL });
    c.ring(0.036, 0.009, '#ffd27a', { at: [0, 0.5, 0.142], seg: 9, glow: 1.4 });
    c.disc(0.014, '#ffd27a', { at: [0, 0.5, 0.142], turn: [-Math.PI / 2, 0, 0], seg: 6, glow: 1.4 });
    // the drawer, always a little open
    c.box(0.36, 0.085, 0.14, BRASS, { at: [0, 0.235, -0.19], part: 5, ...METAL });
    c.slab(0.3, 0.012, 0.1, INK, { at: [0, 0.279, -0.185], part: 5 });
    for (const [x, z, r] of [[-0.1, -0.19, 0.042], [0.005, -0.18, 0.048], [0.1, -0.19, 0.042]]) c.can(r, r, 0.016, '#ffc24d', { at: [x, 0.29, z], turn: [0.16, 0, x], part: 5, seg: 7, glow: 0.45, ...METAL });
    for (const x of [-1, 1]) {
      c.can(0.012, 0.014, 0.13, DARK, { at: [x * 0.13, 0.37, -0.12], turn: [-0.25, 0, -x * 0.2], part: 6, seg: 5, open: true });
      c.ball(0.046, PAPER, { at: [x * 0.145, 0.45, -0.138], part: 6, seg: 8, rings: 5, glow: 0.45 });
      c.disc(0.026, INK, { at: [x * 0.145, 0.452, -0.184], turn: [-Math.PI / 2, 0, 0], part: 6, seg: 7, rough: 0.15 });
      const part = x < 0 ? 1 : 2;
      c.can(0.03, 0.036, 0.16, DARK, { at: [x * 0.31, 0.22, -0.13], turn: [Math.PI / 2 - 0.7, 0, x * 0.75], part, seg: 6, open: true, ...ENAMEL });
      c.ball(0.1, ROSE, { at: [x * 0.38, 0.3, -0.21], size: [0.75, 0.95, 1.1], part, seg: 8, rings: 5, ...ENAMEL });
      c.cone(0.06, 0.17, ROSE, { at: [x * 0.39, 0.37, -0.33], turn: [-Math.PI / 2 + 0.35, 0, -x * 0.1], size: [0.8, 1, 1], part, seg: 6, ...ENAMEL });
      c.cone(0.045, 0.14, BRASS, { at: [x * 0.37, 0.265, -0.33], turn: [-Math.PI / 2 - 0.1, 0, 0], part, seg: 5, ...METAL });
      [-0.09, 0.05, 0.17].forEach((z, i) => {                                 // three legs on each side, moved in two groups: one always stands
        const p = (i + (x > 0 ? 1 : 0)) % 2 ? 3 : 4;
        c.can(0.018, 0.022, 0.15, DARK, { at: [x * 0.31, 0.215, z], turn: [0, 0, x * -1.15], part: p, seg: 5, open: true, ...ENAMEL });
        c.can(0.02, 0.008, 0.25, ROSE, { at: [x * 0.41, 0.125, z], turn: [0, 0, x * 0.26], part: p, seg: 5, open: true, ...ENAMEL });
      });
    }
  },

  kite(c) {
    const SEA = '#6fb3cf', LAND = '#a8bd7d', ROAD = '#d9542b';
    const nose = [0, 0.02, -0.46], tail = [0, 0.02, 0.44], mid = [0, 0.05, -0.08];
    for (const x of [-1, 1]) {
      const tip = [x * 0.42, -0.03, -0.08], a = (p, q, k) => p.map((v, i) => v + (q[i] - v) * k), face = pts => (x < 0 ? pts : pts.toReversed());
      c.sheet(face([nose, mid, a(mid, tip, 0.5), a(nose, tip, 0.55)]), x < 0 ? PAPER : SEA, { rough: 0.9, glow: 0.1 });
      c.sheet(face([a(nose, tip, 0.55), a(mid, tip, 0.5), tip]), x < 0 ? SEA : LAND, { rough: 0.9, glow: 0.1 });
      c.sheet(face([mid, tail, a(tail, tip, 0.45), a(mid, tip, 0.5)]), x < 0 ? LAND : PAPER, { rough: 0.9, glow: 0.1 });
      c.sheet(face([a(mid, tip, 0.5), a(tail, tip, 0.45), tip]), x < 0 ? PAPER : SEA, { rough: 0.9, glow: 0.1 });
      for (const [p, q] of [[nose, tip], [tip, tail]]) c.wire([p, a(p, q, 0.5), q], 0.009, '#8a5636', { along: 2, around: 4 });
      for (const y of [-0.012, 0.012]) {                                       // somebody's route, drawn in red
        const dots = [[0.05, 0.27], [0.1, 0.18], [0.17, 0.12], [0.2, 0.03], [0.14, -0.05], [0.12, -0.15]];
        if (x > 0) for (const [dx, dz] of dots) c.disc(0.013, ROAD, { at: [dx, 0.05 - dx * 0.19 - Math.max(0, (Math.abs(dz + 0.08) - 0.02) * 0.06) + y, dz], seg: 5, rough: 0.9 });
      }
      for (const y of [-0.02, 0.022]) { c.disc(0.034, INK, { at: [x * 0.085, 0.032 + y, -0.24], turn: [0, 0, -x * 0.1], seg: 9, rough: 0.2 }); c.disc(0.012, PAPER, { at: [x * 0.078, 0.034 + y * 1.1, -0.25], seg: 5, glow: 1 }); }
    }
    c.wire([nose, mid, tail], 0.011, '#8a5636', { along: 3, around: 4 });
    for (const y of [-0.004, 0.066]) {                                         // the rose of a compass: it always knows where up is
      for (let i = 0; i < 4; i++) { const t = i * Math.PI / 2, s = Math.sin(t), k = Math.cos(t); c.sheet([[s * 0.088, y, -0.06 + k * 0.088], [k * 0.02, y, -0.06 - s * 0.02], [-k * 0.02, y, -0.06 + s * 0.02]], '#ffd27a', { glow: 1.1 }); }
    }
    const ribbon = z => Math.min(0.1, (z - 0.44) * 0.11);
    for (let i = 0; i < 9; i++) { const z = 0.44 + i * 0.1; c.sheet([[-0.013, 0.02, z], [0.013, 0.02, z], [0.013, 0.02, z + 0.1], [-0.013, 0.02, z + 0.1]], PAPER, { part: 1, wave: ribbon, glow: 0.12 }); }
    [['#ff4f7b', 0.62], ['#ffd27a', 0.86], ['#38d6c4', 1.1], ['#ff7a3d', 1.32]].forEach(([paint, z], i) => { for (const x of [-1, 1]) c.sheet([[0, 0.02, z], [x * (0.095 - i * 0.01), 0.055, z - 0.04], [x * (0.095 - i * 0.01), -0.015, z + 0.045]], paint, { part: 1, wave: () => ribbon(z), glow: 0.3 }); });
  },
};

const HINGES = {
  mutt: { 1: [0, 0.52, -0.2], 2: [-0.095, 0.31, -0.13], 3: [0.095, 0.31, -0.13], 4: [-0.095, 0.31, 0.17], 5: [0.095, 0.31, 0.17], 6: [0, 0.46, 0.21] },
  moth: { 1: [-0.03, 0.03, 0], 2: [0.03, 0.03, 0], 3: [0, -0.06, 0.02] },
  kettle: { 1: [0, 0.36, -0.16], 2: [-0.11, 0.15, -0.1], 3: [0.11, 0.15, -0.1], 4: [-0.11, 0.15, 0.15], 5: [0.11, 0.15, 0.15], 6: [0, 0.25, 0.22], 7: [0, 0.43, 0.1] },
  radio: { 1: [0, 0.39, 0], 2: [-0.11, 0.39, 0], 3: [0.11, 0.39, 0], 4: [-0.095, 0.53, -0.12], 5: [0.19, 0.68, 0.06] },
  crab: { 1: [-0.26, 0.22, -0.07], 2: [0.26, 0.22, -0.07], 3: [0, 0.2, 0.04], 4: [0, 0.2, 0.04], 5: [0, 0.235, 0], 6: [0, 0.32, -0.1] },
  kite: { 1: [0, 0.02, 0.44] },
};

// ── poses ─────────────────────────────────────────────────────────────────
// p: { gait, pace, sit, sleep, joy, point, beat, look, nod, air, t }   gait: radians walked, pace 0 standing .. 1 running, look: where the head turns,
// nod: up or down, joy: being stroked or dancing, beat: 1 on the beat and fading, air: in a jump, t: seconds. All but gait, look and t from 0 to 1.
const POSES = {
  mutt(p, set, body) {
    const a = Math.sin(p.gait) * 0.75 * Math.min(1, p.pace * 1.6), wag = Math.sin(p.t * (7 + p.joy * 12)) * (0.18 + p.joy * 0.6 + p.pace * 0.2) * (1 - p.sleep), d = p.sleep, s = p.sit * (1 - d);
    const down = -0.2 * d, rump = down - 0.12 * s, bob = Math.abs(Math.cos(p.gait)) * 0.03 * p.pace;
    set(0, 0, 0, 0, 1, 0, rump + bob, 0);
    set(1, p.nod * 0.5 - 0.35 * s - 0.35 * d + p.point * 0.1 + p.beat * 0.16, p.look, Math.sin(p.t * 1.7) * 0.05 + p.joy * 0.22 * Math.sin(p.t * 5), 1, 0, rump + bob - 0.1 * d, 0);
    const reach = 0.5 * p.air + 1.25 * d;
    set(2, a + reach - 0.5 * s + p.point * 1.0, 0, 0, 1, 0, down * 0.75 - 0.06 * s, 0);
    set(3, -a + reach - 0.5 * s, 0, 0, 1, 0, down * 0.75 - 0.06 * s, 0);
    set(4, -a - reach + 1.0 * s, 0, -0.25 * s, 1, 0, down * 0.75 - 0.12 * s, -0.02 * s);
    set(5, a - reach + 1.0 * s, 0, 0.25 * s, 1, 0, down * 0.75 - 0.12 * s, -0.02 * s);
    set(6, -0.25 - 0.4 * p.point + 0.6 * d, 0, wag, 1, 0, rump + bob, 0);
    body.set(0.5 * s + 0.16 * p.air, 0, 0, 1 + 0.07 * p.air - 0.05 * p.beat);
  },
  moth(p, set, body) {
    const calm = 1 - p.sleep, f = p.t * (9 + p.pace * 9 + p.joy * 8), flap = (0.18 + Math.sin(f) * 0.62) * calm + 1.15 * p.sleep;
    set(0, 0, 0, 0, 1);
    set(1, 0, 0, -flap, 1);
    set(2, 0, 0, flap, 1);
    set(3, 0.35 * p.pace + Math.sin(p.t * 2.1) * 0.12, 0, Math.sin(p.t * 1.6) * 0.14 + p.joy * 0.3 * Math.sin(p.t * 6), 1);
    body.set(0.32 + p.nod * 0.3 - p.pace * 0.35, 0, Math.sin(p.t * 1.3) * 0.08, 1 + p.beat * 0.06);
  },
  kettle(p, set, body) {
    const a = Math.sin(p.gait) * 0.7 * Math.min(1, p.pace * 1.6), d = p.sleep, s = p.sit * (1 - d), down = -0.04 * d - 0.03 * s, bob = Math.abs(Math.cos(p.gait)) * 0.022 * p.pace, boil = p.joy * 0.7 + p.beat * 0.5;
    set(0, 0, 0, 0, 1, 0, down + bob, 0);
    set(1, p.nod * 0.4 - 0.22 * s - 0.3 * d, p.look, p.joy * 0.25 * Math.sin(p.t * 3), 1, 0, down + bob - 0.09 * d, 0.03 * d);
    set(2, a + 0.6 * p.air + 1.1 * d + p.point * 0.9, 0, 0, 1, 0, down - 0.035 * s, 0); set(3, -a + 0.6 * p.air + 1.1 * d, 0, 0, 1, 0, down - 0.035 * s, 0);
    set(4, -a - 0.6 * p.air + 0.7 * s - 1.1 * d, 0, 0, 1, 0, down + 0.05 * s, 0); set(5, a - 0.6 * p.air + 0.7 * s - 1.1 * d, 0, 0, 1, 0, down + 0.05 * s, 0);
    set(6, 0.12 * Math.sin(p.t * 1.4) + 0.5 * d, 0, Math.sin(p.t * (1.8 + p.joy * 3)) * (0.18 + p.joy * 0.25), 1, 0, down + bob, 0);
    set(7, -Math.abs(Math.sin(p.t * 17)) * 0.3 * boil, 0, 0, 1, 0, down + bob + Math.abs(Math.sin(p.t * 21)) * 0.03 * boil, 0);
    body.set(0.3 * s + 0.14 * p.air, 0, 0, 1 + 0.06 * p.air - 0.05 * p.beat + 0.015 * Math.sin(p.t * 2) * (1 + d));
  },
  radio(p, set, body) {
    const a = Math.sin(p.gait) * 0.62 * Math.min(1, p.pace * 1.7), d = Math.max(p.sleep, p.sit * 0.96), k = 0.37 * d, sway = Math.sin(p.gait) * 0.07 * p.pace + Math.sin(p.t * 5) * 0.1 * p.joy;
    const y = -k - 0.035 * p.beat + Math.abs(Math.cos(p.gait)) * 0.03 * p.pace;
    set(0, 0, 0, 0, 1);
    set(1, -0.1 * p.pace + p.nod * 0.35 - 0.3 * p.sleep + 0.08 * p.sit, p.look * 0.6, sway, 1, 0, y, 0.05 * d);
    set(2, a + 1.5 * d + 0.45 * p.air + p.point * 0.9, 0, 0, 1, 0, -k * 0.9, 0);
    set(3, -a + 1.5 * d - 0.3 * p.air + 0.32 * p.beat * (1 - d), 0, 0, 1, 0, -k * 0.9, 0);
    // the speaker and the aerial sit on the case: they get its turn, too, as good as it goes
    set(4, -0.1 * p.pace + p.nod * 0.35, p.look * 0.6, sway, 1 + 0.2 * p.beat + 0.05 * Math.sin(p.t * 9) * p.joy, Math.sin(p.look * 0.6) * -0.1, y, Math.sin(p.look * 0.6) * 0.09 + 0.05 * d);
    set(5, -0.18 * p.pace, p.look * 0.6, sway * 1.5 - 0.22 + Math.sin(p.t * 3) * 0.03, 1, (Math.cos(p.look * 0.6) - 1) * 0.19, y, -Math.sin(p.look * 0.6) * 0.19 + 0.05 * d);
    body.set(0.1 * p.air, 0, 0, 1 + 0.06 * p.air);
  },
  crab(p, set, body) {
    const a = Math.sin(p.gait) * 0.3 * Math.min(1, p.pace * 1.8), b = Math.max(0, Math.cos(p.gait)) * 0.05 * p.pace, d = p.sleep, low = -0.14 * Math.max(d * 0.8, p.sit), clap = p.joy * Math.abs(Math.sin(p.t * 7)) * 0.7 + p.beat * 0.35;
    set(0, 0, 0, 0, 1, 0, low, 0);
    set(1, 0.18 + clap + p.point * 0.55 - 0.3 * d, clap * 0.4 - 0.2 * p.look, 0, 1, 0, low, 0);
    set(2, 0.18 + clap - 0.3 * d, -clap * 0.4 - 0.2 * p.look, 0, 1, 0, low, 0);
    set(3, 0, a * 0.35, a, 1, 0, b + low * 0.15, 0);
    set(4, 0, -a * 0.35, -a, 1, 0, Math.max(0, -Math.cos(p.gait)) * 0.05 * p.pace + low * 0.15, 0);
    set(5, 0, 0, 0, 1, 0, low, 0.05 * d - 0.045 * p.beat - 0.05 * p.joy);
    set(6, 0.3 * d - p.nod * 0.4, p.look * 0.4, 0, 1 - 0.25 * d, 0, low - 0.05 * d, 0);
    body.set(0.05 * p.air, 0, Math.sin(p.t * 4) * 0.05 * p.joy, 1 + 0.08 * p.air - 0.05 * p.beat);
  },
  kite(p, set, body) {
    const d = p.sleep;
    set(0, 0, 0, 0, 1);
    set(1, -0.5 + 0.55 * p.pace, 0, 0, 1);
    body.set(0.95 + p.nod * 0.3 - 0.5 * p.pace - 0.5 * d, 0, Math.sin(p.t * 0.9) * 0.14 + Math.sin(p.t * 4) * 0.35 * p.joy, 1 + 0.05 * p.beat);
  },
};

export const stillPose = () => ({ gait: 0, pace: 0, sit: 0, sleep: 0, joy: 0, point: 0, beat: 0, look: 0, nod: 0, air: 0, t: 0 });

export function createBodies({ engine, props }) {
  const { THREE } = engine, shapes = new Map();

  /** The shape of a kind, made once and kept: six of them weigh less than one avatar. */
  function shape(kind) {
    let g = shapes.get(kind);
    if (!g) {
      const c = clay(THREE, props.kit, HINGES[kind]);
      SHAPES[kind](c);
      g = c.done();
      g.userData.shared = true;
      shapes.set(kind, g);
    }
    return g;
  }
  const looks = () => ({ uPart: { value: new Float32Array(PARTS * 8) }, uBody: { value: new THREE.Vector4(0, 0, 0, 1) }, uWave: { value: 0 }, uShine: { value: 1 } });
  function surface(u) { return reshape(engine.material({ vertexColors: true, side: THREE.DoubleSide, rim: 0.32, name: 'folk-pet' }), u); }
  function shadow(u) {
    return new THREE.ShaderMaterial({
      name: 'folk-pet-shadow', side: THREE.DoubleSide, uniforms: u, fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
      vertexShader: `${HEAD}attribute vec3 aFinish;\nvoid main() { vec3 p = position, n = normal; petPose(p, n, aFinish.z); gl_Position = projectionMatrix * modelViewMatrix * vec4(p + n * 1e-6, 1.0); }`,
    });
  }

  return {
    has: kind => Object.hasOwn(SHAPES, kind),
    triangles: kind => shape(kind).index.count / 3,
    shape,
    /** One machine: { mesh, pose(p), dispose() }. Its shape is shared, its numbers are its own. */
    make(kind) {
      const u = looks(), list = u.uPart.value, body = u.uBody.value, act = POSES[kind], mesh = new THREE.Mesh(shape(kind), surface(u));
      for (let i = 0; i < PARTS; i++) list[i * 8 + 3] = 1;
      const set = (part, x, y, z, size = 1, sx = 0, sy = 0, sz = 0) => { const o = part * 8; list[o] = x; list[o + 1] = y; list[o + 2] = z; list[o + 3] = size; list[o + 4] = sx; list[o + 5] = sy; list[o + 6] = sz; };
      mesh.name = `folk.pet ${kind}`;
      mesh.customDepthMaterial = shadow(u);
      mesh.castShadow = true;
      mesh.onBeforeRender = () => { mesh.material.uniformsNeedUpdate = true; };
      return {
        kind, mesh,
        pose(p) { act(p, set, body); u.uWave.value = p.t * (4 + p.pace * 5); u.uShine.value = 1 - 0.85 * p.sleep; },
        dispose() { mesh.removeFromParent(); mesh.material.dispose(); mesh.customDepthMaterial.dispose(); },
      };
    },
    /** A little figure that never moves by itself, for pictures of the item: nothing of it is shared but the shape. */
    figure(kind) { const f = this.make(kind), p = stillPose(); p.look = 0.35; p.sit = 0; f.pose(p); return f.mesh; },
    dispose() { for (const g of shapes.values()) g.dispose(); shapes.clear(); },
  };
}
