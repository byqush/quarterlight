// The room of the title: a closed arcade at the end of the day. One cabinet is lit, its neighbours sleep, a small high window lets
// the last light in. Everything is made of a few hundred shapes here in code, lit by five lamps in one small shader of its own.
import { createAttract } from './ui-title-screen.js';
import { ROOM_VERT, ROOM_FRAG, GLASS_VERT, GLASS_FRAG, DUST_VERT, DUST_FRAG, SHAFT_FRAG, PLAIN_VERT } from './ui-title-glsl.js';

const BASE_Y = -1900;             // far below every world, so nothing of the next one gets into the picture
const HALF = 0.32;                // half the inner width of a cabinet
const GLASS_W = 0.5, GLASS_H = 0.375;
// Outline of a cabinet from the side, as [z, y] in metres: z towards the player.
const OUTLINE = [[-0.4, 0.04], [0.28, 0.04], [0.3, 0.1], [0.3, 0.74], [0.47, 0.86], [0.47, 0.96], [0.24, 1.04], [0.07, 1.5], [0.3, 1.57], [0.33, 1.84], [-0.3, 1.92], [-0.4, 1.84]];
const SLOPE = { a: [0.205, 1.035], b: [0.045, 1.49] };       // the plane the tube sits in
const INK = '#141629', DARK = '#0a0b15', PLUM = '#2c1f45', STEEL = '#5a5b68';
// The sign of the house, the same as on the coin over the city: a window of four panes under an arch, the lower right one lit.
// Left, bottom, width and height of each pane in units of the coin's radius; the first is the lit one.
const PANES = [[0.03, -0.4, 0.27, 0.4], [-0.3, -0.4, 0.27, 0.4], [-0.3, 0.05, 0.27, 0.3], [0.03, 0.05, 0.27, 0.3]], ARCH = { up: 0.4, r: 0.3 };
const EMBER = '#ff7a3d', BULB = '#ffd27a', ROSE = '#ff4f7b', TEAL = '#38d6c4';

/** Collects shapes into one geometry: colour, roughness, glow and a rhythm number travel with every corner. */
class Shapes {
  constructor(THREE) { this.T = THREE; this.pos = []; this.nor = []; this.col = []; this.mat = []; this.m = new THREE.Matrix4(); }
  add(geo, color, { at = [0, 0, 0], turn = [0, 0, 0], basis = null, rough = 0.6, glow = 0, beat = 0 } = {}) {
    const T = this.T, flat = geo.index ? geo.toNonIndexed() : geo, m = this.m;
    if (basis) m.copy(basis); else m.makeRotationFromEuler(new T.Euler(...turn));
    m.setPosition(...at);
    flat.applyMatrix4(m);
    const p = flat.attributes.position, n = flat.attributes.normal, c = new T.Color(color);
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      this.col.push(c.r, c.g, c.b);
      this.mat.push(rough, glow, beat);
    }
    geo.dispose();
    flat.dispose();
    return this;
  }
  box(w, h, d, color, opts) { return this.add(new this.T.BoxGeometry(w, h, d), color, opts); }
  /** A flat strip between two points of the side view, facing outwards. */
  strip(a, b, x0, x1, color, { rough = 0.6, glow = 0, beat = 0 } = {}) {
    const c = new this.T.Color(color), l = Math.hypot(b[0] - a[0], b[1] - a[1]), ny = -(b[0] - a[0]) / l, nz = (b[1] - a[1]) / l;
    for (const [x, p] of [[x0, a], [x1, a], [x1, b], [x0, a], [x1, b], [x0, b]]) {
      this.pos.push(x, p[1], p[0]); this.nor.push(0, ny, nz); this.col.push(c.r, c.g, c.b); this.mat.push(rough, glow, beat);
    }
    return this;
  }
  geometry() {
    const { T } = this, g = new T.BufferGeometry();
    for (const [name, list] of [['position', this.pos], ['normal', this.nor], ['aColor', this.col], ['aMat', this.mat]]) g.setAttribute(name, new T.Float32BufferAttribute(list, 3));
    g.computeBoundingSphere();
    return g;
  }
}

/** The outline with softened corners. */
function rounded(points, r) {
  const out = [];
  points.forEach((p, i) => {
    const a = points.at(i - 1), b = points[(i + 1) % points.length], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), k = Math.min(r, la / 2, lb / 2);
    const from = [p[0] + (a[0] - p[0]) / la * k, p[1] + (a[1] - p[1]) / la * k], to = [p[0] + (b[0] - p[0]) / lb * k, p[1] + (b[1] - p[1]) / lb * k];
    for (let s = 0; s <= 4; s++) { const t = s / 4, u = 1 - t; out.push([u * u * from[0] + 2 * u * t * p[0] + t * t * to[0], u * u * from[1] + 2 * u * t * p[1] + t * t * to[1]]); }
  });
  return out;
}

function cabinet(T) {
  const s = new Shapes(T), line = rounded(OUTLINE, 0.035);
  const sideways = new T.Matrix4().makeBasis(new T.Vector3(0, 0, 1), new T.Vector3(0, 1, 0), new T.Vector3(-1, 0, 0));
  const flat = (points, depth, color, x, opts) => s.add(new T.ExtrudeGeometry(new T.Shape(points.map(([z, y]) => new T.Vector2(z, y))), { depth, bevelEnabled: false }), color, { at: [x, 0, 0], basis: sideways, ...opts });
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

  // the two sides, their painted bands and the coloured edge that runs all around
  flat(line, 0.03, PLUM, HALF + 0.03, { rough: 0.42 });
  flat(line, 0.03, PLUM, -HALF, { rough: 0.42 });
  for (const x of [HALF + 0.032, -HALF - 0.03]) {
    [[EMBER, 0], [BULB, 0.075], [ROSE, 0.15]].forEach(([color, k]) => flat([[-0.385, 0.2 + k], [0.285, 0.42 + k], [0.285, 0.47 + k], [-0.385, 0.25 + k]], 0.002, color, x, { rough: 0.5 }));
    const ring = (r0, r1, from, to) => { const p = []; for (let i = 0; i <= 28; i++) { const a = from + (to - from) * i / 28; p.push([-0.12 + Math.cos(a) * r1, 1.24 + Math.sin(a) * r1]); } for (let i = 28; i >= 0; i--) { const a = from + (to - from) * i / 28; p.push([-0.12 + Math.cos(a) * r0, 1.24 + Math.sin(a) * r0]); } return p; };
    flat(ring(0.135, 0.165, 0, Math.PI * 1.999), 0.002, BULB, x, { rough: 0.4 });
    const R = 0.19, right = x > 0 ? -1 : 1, at = (u, v) => [-0.12 + right * u * R, 1.24 + v * R], arch = [];           // seen from the other side, right is left
    PANES.forEach(([u, v, pw, ph], i) => flat([at(u, v), at(u + pw, v), at(u + pw, v + ph), at(u, v + ph)], 0.002, i ? BULB : EMBER, x, { rough: 0.4 }));
    for (let i = 0; i <= 14; i++) { const a = Math.PI * i / 14; arch.push(at(Math.cos(a) * ARCH.r, ARCH.up + Math.sin(a) * ARCH.r)); }
    flat(arch, 0.002, BULB, x, { rough: 0.4 });
  }
  // Each corner moves out along the mean of its two sides, so the edge has no gaps where it bends.
  const edge = line.map((p, i) => {
    const a = line.at(i - 1), b = line[(i + 1) % line.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [p[0] + (b[1] - a[1]) / l * 0.006, p[1] - (b[0] - a[0]) / l * 0.006];
  });
  for (const [x0, x1] of [[HALF - 0.004, HALF + 0.034], [-HALF - 0.034, -HALF + 0.004]]) edge.forEach((p, i) => s.strip(p, edge[(i + 1) % edge.length], x0, x1, EMBER, { rough: 0.3, glow: 0.05 }));

  // front, control deck, hood
  const w = HALF;
  s.strip([0.28, 0.06], [0.28, 0.74], -w, w, INK, { rough: 0.55 }).strip([0.28, 0.74], [0.45, 0.86], -w, w, DARK).strip([0.45, 0.86], [0.45, 0.955], -w, w, PLUM, { rough: 0.45 });
  s.strip([0.45, 0.955], [0.235, 1.03], -w, w, '#1d2038', { rough: 0.35 }).strip([0.235, 1.03], SLOPE.a, -w, w, DARK).strip(SLOPE.a, SLOPE.b, -w, w, '#07080f', { rough: 0.3 });
  s.strip(SLOPE.b, [0.29, 1.572], -w, w, DARK).strip([0.29, 1.572], [0.318, 1.835], -w, w, '#1b1a2a', { rough: 0.3 }).strip([0.318, 1.835], [-0.3, 1.905], -w, w, INK);
  for (let i = 0; i < 9; i++) s.box(0.034, 0.004, 0.012, '#020308', { at: [-0.2 + i * 0.05, 1.53, 0.16], turn: [-0.35, 0, 0] });

  // frame around the tube
  const tilt = -Math.atan2(SLOPE.a[0] - SLOPE.b[0], SLOPE.b[1] - SLOPE.a[1]), mid = lerp(SLOPE.a, SLOPE.b, 0.5);
  const onSlope = (x, up, out) => [x, mid[1] + up * Math.cos(tilt) - out * Math.sin(tilt), mid[0] + up * Math.sin(tilt) + out * Math.cos(tilt)];
  for (const k of [-1, 1]) {
    s.box(GLASS_W + 0.05, 0.026, 0.03, '#15172a', { at: onSlope(0, k * (GLASS_H / 2 + 0.018), 0.01), turn: [tilt, 0, 0], rough: 0.35 });
    s.box(0.03, GLASS_H + 0.06, 0.03, '#15172a', { at: onSlope(k * (GLASS_W / 2 + 0.02), 0, 0.01), turn: [tilt, 0, 0], rough: 0.35 });
  }

  // joystick, three buttons, the start button in the front edge
  const deck = Math.atan2(1.03 - 0.955, 0.45 - 0.235), onDeck = (x, t, out) => { const p = lerp([0.45, 0.955], [0.235, 1.03], t); return [x, p[1] + out * Math.cos(deck), p[0] + out * Math.sin(deck)]; };
  s.add(new T.CylinderGeometry(0.035, 0.035, 0.006, 20), DARK, { at: onDeck(-0.17, 0.5, 0.003), turn: [deck, 0, 0], rough: 0.3 });
  s.add(new T.CylinderGeometry(0.0065, 0.0065, 0.075, 8), STEEL, { at: onDeck(-0.168, 0.5, 0.04), turn: [deck - 0.1, 0, 0.08], rough: 0.2 });
  s.add(new T.SphereGeometry(0.024, 18, 12), ROSE, { at: onDeck(-0.172, 0.55, 0.086), rough: 0.18 });
  [[0.08, 0.38, EMBER], [0.145, 0.52, BULB], [0.21, 0.58, TEAL]].forEach(([x, t, c]) => {
    s.add(new T.CylinderGeometry(0.027, 0.027, 0.006, 20), DARK, { at: onDeck(x, t, 0.003), turn: [deck, 0, 0], rough: 0.3 });
    s.add(new T.CylinderGeometry(0.019, 0.021, 0.018, 20), c, { at: onDeck(x, t, 0.01), turn: [deck, 0, 0], rough: 0.22, glow: 0.06 });
  });
  s.add(new T.CylinderGeometry(0.024, 0.024, 0.012, 24), DARK, { at: [0, 0.908, 0.452], turn: [Math.PI / 2, 0, 0], rough: 0.3 });
  s.add(new T.CylinderGeometry(0.018, 0.018, 0.02, 24), BULB, { at: [0, 0.908, 0.455], turn: [Math.PI / 2, 0, 0], rough: 0.4, glow: 1.6, beat: 2 });

  // coin door: steel frame, two lit slots, a lock
  s.box(0.34, 0.4, 0.012, STEEL, { at: [0, 0.4, 0.284], rough: 0.32 }).box(0.3, 0.36, 0.014, '#23252f', { at: [0, 0.4, 0.287], rough: 0.4 });
  for (const x of [-0.07, 0.07]) {
    s.box(0.085, 0.12, 0.012, '#3a3c48', { at: [x, 0.47, 0.294], rough: 0.3 }).box(0.052, 0.052, 0.012, ROSE, { at: [x, 0.485, 0.299], rough: 0.4, glow: 1.1, beat: 3 });
    s.box(0.005, 0.034, 0.014, '#060308', { at: [x, 0.485, 0.3], rough: 0.4 }).box(0.06, 0.07, 0.01, '#0c0d14', { at: [x, 0.3, 0.294], rough: 0.5 });
  }
  s.add(new T.CylinderGeometry(0.012, 0.012, 0.012, 14), STEEL, { at: [0, 0.38, 0.297], turn: [Math.PI / 2, 0, 0], rough: 0.2 });

  // marquee: two rails of bulbs that run after each other
  for (const [a, y] of [[0.305, 1.592], [0.328, 1.822]]) for (let i = 0; i < 13; i++) s.add(new T.SphereGeometry(0.0095, 8, 6), BULB, { at: [-0.3 + i * 0.05, y, a], rough: 0.5, glow: 3.2, beat: 4 + (i % 3) / 3 });
  return { geometry: s.geometry(), tilt, glassAt: onSlope(0, 0, 0.004), coinAt: onSlope(0.172, -GLASS_H / 2 + 0.036, 0.022) };
}

function room(T) {
  const s = new Shapes(T);
  s.box(16, 3.4, 0.1, '#1a1526', { at: [0, 1.7, -0.62], rough: 0.9 }).box(16, 0.9, 0.04, '#120f1d', { at: [0, 0.45, -0.56], rough: 0.5 }).box(16, 0.05, 0.07, '#33213a', { at: [0, 0.92, -0.55], rough: 0.4 });
  for (let x = -7.5; x < 8; x += 0.5) s.box(0.02, 0.86, 0.05, '#1d1829', { at: [x, 0.45, -0.55], rough: 0.5 });
  s.box(16, 0.06, 0.06, '#241d33', { at: [0, 2.62, -0.53], rough: 0.4 }).add(new T.CylinderGeometry(0.035, 0.035, 16, 10), '#2c2836', { at: [0, 2.78, -0.48], turn: [0, 0, Math.PI / 2], rough: 0.35 });
  s.box(0.1, 3.4, 9, '#15111f', { at: [-6, 1.7, 3], rough: 0.9 }).box(0.1, 3.4, 9, '#15111f', { at: [6, 1.7, 3], rough: 0.9 }).box(16, 0.1, 9, '#0b0913', { at: [0, 3.3, 3], rough: 0.95 });
  // the small window: a frame, two bars, and the sky behind it
  const [x, y, w, h] = WINDOW;
  s.box(w + 0.1, 0.05, 0.12, '#2a2030', { at: [x, y + h / 2 + 0.025, -0.53] }).box(w + 0.14, 0.05, 0.16, '#3a2a36', { at: [x, y - h / 2 - 0.025, -0.52] });
  for (const k of [-0.5, -1 / 6, 1 / 6, 0.5]) s.box(0.028, h, 0.1, '#241b2b', { at: [x + w * k, y, -0.53] });
  // a cable on the floor that keeps one machine alive
  const path = new T.CatmullRomCurve3([[-0.3, 0.012, -0.42], [-0.62, 0.012, -0.3], [-0.55, 0.012, 0.35], [-0.95, 0.012, 0.62], [-1.9, 0.012, 0.5], [-3.2, 0.012, 0.72]].map(p => new T.Vector3(...p)));
  s.add(new T.TubeGeometry(path, 40, 0.011, 6), '#07070c', { rough: 0.35 });
  return s.geometry();
}
const WINDOW = [-1.62, 2.2, 1.05, 0.42];

/** The lit front of the marquee and the label somebody stuck under the glass. paint() needs the letters, everything else does not. */
function signs(T) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 512;
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  function paint() {
    const g = canvas.getContext('2d');
    const face = g.createLinearGradient(0, 0, 0, 384);
    face.addColorStop(0, '#ffdf9a'); face.addColorStop(0.55, '#ffc465'); face.addColorStop(1, '#ff9a4a');
    g.fillStyle = face; g.fillRect(0, 0, 1024, 384);
    g.fillStyle = 'rgba(255, 79, 123, 0.9)'; g.fillRect(0, 318, 1024, 14); g.fillStyle = '#7a2a3a'; g.fillRect(0, 338, 1024, 8);
    g.font = '134px Bungee, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const fit = Math.min(1, 930 / g.measureText('QUARTERLIGHT').width);
    g.save(); g.translate(512, 176); g.scale(fit, 1.32);
    g.lineJoin = 'round'; g.lineWidth = 20; g.strokeStyle = '#3a1022'; g.strokeText('QUARTERLIGHT', 0, 6); g.fillStyle = '#fff6df'; g.fillText('QUARTERLIGHT', 0, 0);
    g.restore();
    g.fillStyle = '#e9dcc0'; g.fillRect(0, 392, 420, 120); g.fillStyle = '#2a2233'; g.textAlign = 'left'; g.font = '46px VT323, monospace';
    g.fillText('NOT BROKEN. LEAVE ON.', 26, 432); g.fillText('THANK YOU.       I.A.', 26, 478);
    map.needsUpdate = true;
  }
  const part = (w, h, u0, v0, u1, v1) => { const p = new T.PlaneGeometry(w, h), uv = p.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) ? u1 : u0, uv.getY(i) ? v1 : v0); return p; };
  const material = glow => new T.MeshBasicMaterial({ map, color: new T.Color(glow, glow, glow), toneMapped: false });
  const marquee = new T.Mesh(part(0.62, 0.2, 0, 0.25, 1, 1), material(1.5)), label = new T.Mesh(part(0.098, 0.028, 0, 0, 0.41, 0.234), material(0.34));
  marquee.position.set(0, 1.707, 0.3205);
  marquee.rotation.x = -Math.atan2(0.028, 0.263);
  return { marquee, label, map, paint };
}

const smooth = t => t * t * (3 - 2 * t), rush = t => t * t * t;

/** The room is ready to be made as soon as there is an engine. open() puts it into the picture. */
export function createStage(app) {
  const { THREE: T, scene, camera } = app.engine, group = new T.Group(), attract = createAttract();
  group.position.y = BASE_Y;
  const cab = cabinet(T), normal = new T.Vector3(0, -Math.sin(cab.tilt), Math.cos(cab.tilt)), glassAt = new T.Vector3(...cab.glassAt);
  const color = (hex, k) => new T.Color(hex).multiplyScalar(k), v = (...a) => new T.Vector3(...a);
  const lamps = [
    { at: glassAt.clone().addScaledVector(normal, 0.1), dir: normal, color: color('#8ff5df', 0.5) },
    { at: v(0, 1.72, 0.42), dir: v(0, -0.35, 0.94), color: color('#ffbe6a', 1.25) },
    { at: v(0, 0.48, 0.36), dir: v(0, 0, 1), color: color(ROSE, 0.05) },
    { at: v(WINDOW[0], WINDOW[1], -0.4), dir: v(0.35, -0.5, 0.79).normalize(), color: color('#ff8a4a', 1.5) },
    { at: v(3.4, 2.9, 3.4), dir: v(-0.6, -0.4, -0.7).normalize(), color: color('#5a78c8', 1.1) },
  ];
  const base = lamps.map(l => l.color.clone());
  const shared = { uTime: { value: 0 }, uFloorY: { value: BASE_Y }, uLampAt: { value: lamps.map(l => l.at.clone().add(group.position)) }, uLampDir: { value: lamps.map(l => l.dir) }, uLampColor: { value: lamps.map(l => l.color) } };
  const material = (defines, uniforms, extra) => new T.ShaderMaterial({ defines, uniforms: { ...shared, uGlow: { value: 1 }, ...uniforms }, vertexShader: ROOM_VERT, fragmentShader: ROOM_FRAG, ...extra });

  const map = new T.CanvasTexture(attract.canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = T.LinearFilter;
  const glass = { tMap: { value: map }, uTime: shared.uTime, uPower: { value: 1 } }, roomGeo = room(T), art = signs(T);
  const tube = new T.PlaneGeometry(GLASS_W, GLASS_H, 20, 16), tubePos = tube.attributes.position;
  for (let i = 0; i < tubePos.count; i++) tubePos.setZ(i, 0.013 * (1 - (tubePos.getX(i) / GLASS_W * 2) ** 2 * 0.5 - (tubePos.getY(i) / GLASS_H * 2) ** 2 * 0.5));
  const coinShapes = new Shapes(T).add(new T.CylinderGeometry(0.03, 0.03, 0.005, 36), BULB, { turn: [Math.PI / 2, 0, 0], rough: 0.14, glow: 0.16, beat: 5 })
    .add(new T.TorusGeometry(0.0275, 0.0022, 6, 36), '#ffe3a8', { at: [0, 0, 0.0025], rough: 0.12, glow: 0.22, beat: 5 });
  PANES.forEach(([u, v, w, h], i) => coinShapes.add(new T.PlaneGeometry(w * 0.027, h * 0.027), i ? '#80551f' : '#fff0c4', { at: [(u + w / 2) * 0.027, (v + h / 2) * 0.027, 0.0029], rough: 0.25, glow: i ? 0.04 : 1.1 }));
  coinShapes.add(new T.CircleGeometry(ARCH.r * 0.027, 16, 0, Math.PI), '#80551f', { at: [0, ARCH.up * 0.027, 0.0029], rough: 0.25, glow: 0.04 });
  const coinGeo = coinShapes.geometry();
  const skyGeo = new T.PlaneGeometry(WINDOW[2], WINDOW[3]);

  /** Everything that stands in the room, once upright and once more upside down as the reflection in the floor. */
  function contents(mirror) {
    const part = new T.Group(), defs = mirror ? { MIRROR: 1 } : {};
    const lit = material(defs), dead = material({ ...defs, ASLEEP: 1 }, { uGlow: { value: 0 } });
    const hero = new T.Group(), screen = new T.Mesh(tube, new T.ShaderMaterial({ uniforms: glass, vertexShader: GLASS_VERT, fragmentShader: GLASS_FRAG }));
    screen.position.copy(glassAt);
    screen.rotation.x = cab.tilt;
    const coin = new T.Mesh(coinGeo, lit);
    coin.position.set(...cab.coinAt);
    coin.rotation.set(cab.tilt - 0.12, 0, -0.22);
    const marquee = mirror ? art.marquee.clone() : art.marquee, label = mirror ? art.label.clone() : art.label;
    label.position.set(-0.15, 1.0505, 0.2115);
    label.rotation.set(-1.0, 0, 0.03);
    hero.add(new T.Mesh(cab.geometry, lit), screen, coin, marquee, label);

    const places = [];
    for (const side of [-1, 1]) for (let i = 1; i < 6; i++) places.push([side * (0.18 + i * 0.86), (i * 7 % 3 - 1) * 0.03, side * (i % 2 ? 0.02 : -0.03)]);
    places.push([-2.15, 2.75, Math.PI + 0.18], [2.75, 2.5, Math.PI - 0.12], [3.65, 2.6, Math.PI]);
    const others = new T.InstancedMesh(cab.geometry, dead, places.length), m = new T.Matrix4(), tint = new T.Color();
    places.forEach(([x, z, turn], i) => { others.setMatrixAt(i, m.makeRotationY(turn).setPosition(x, 0, z)); others.setColorAt(i, tint.setHSL((0.62 + i * 0.137) % 1, 0.35, 0.62)); });
    others.computeBoundingSphere();

    const sky = new T.Mesh(skyGeo, new T.ShaderMaterial({ uniforms: shared, vertexShader: PLAIN_VERT, fragmentShader: 'varying vec2 vUv; void main() { gl_FragColor = vec4(mix(vec3(2.2, 0.72, 0.24), vec3(0.42, 0.13, 0.3), smoothstep(0.05, 1.0, vUv.y)), 1.0); }' }));
    sky.position.set(WINDOW[0], WINDOW[1], -0.56);
    part.add(hero, others, new T.Mesh(roomGeo, lit), sky);
    if (mirror) part.scale.y = -1;
    return part;
  }

  const floor = new T.Mesh(new T.PlaneGeometry(16, 10).rotateX(-Math.PI / 2), material({ FLOOR: 1 }, {}, { transparent: true, depthWrite: false }));
  const fillAttr = () => { const g = floor.geometry, n = g.attributes.position.count; g.setAttribute('aColor', new T.Float32BufferAttribute(new Array(n * 3).fill(0.02), 3)); g.setAttribute('aMat', new T.Float32BufferAttribute(new Array(n * 3).fill(0).map((_, i) => (i % 3 ? 0 : 0.3)), 3)); };
  fillAttr();
  floor.position.set(0, 0, 3);
  group.add(contents(true), floor, contents(false));

  // light from the window, standing in the dust
  const shaft = new T.Group(), shaftMat = new T.ShaderMaterial({ uniforms: shared, vertexShader: PLAIN_VERT, fragmentShader: SHAFT_FRAG, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide });
  for (let i = 0; i < 4; i++) {
    const g = new T.BufferGeometry(), y0 = WINDOW[1] - WINDOW[3] / 2 + i * WINDOW[3] / 3, x = WINDOW[0], w = WINDOW[2] / 2, reach = 2.3;
    g.setAttribute('position', new T.Float32BufferAttribute([x - w, y0, -0.5, x + w, y0, -0.5, x + w + 0.95, y0 - 1.5, -0.5 + reach, x - w + 0.75, y0 - 1.5, -0.5 + reach], 3));
    g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    shaft.add(new T.Mesh(g, shaftMat));
  }
  const motes = 340, at = new Float32Array(motes * 3), seeds = new Float32Array(motes);
  for (let i = 0; i < motes; i++) { at[i * 3] = Math.random() * 5.4 - 2.9; at[i * 3 + 1] = Math.random() * 2.5; at[i * 3 + 2] = Math.random() * 3.6 - 0.4; seeds[i] = Math.random(); }
  const dustGeo = new T.BufferGeometry();
  dustGeo.setAttribute('position', new T.BufferAttribute(at, 3));
  dustGeo.setAttribute('aSeed', new T.BufferAttribute(seeds, 1));
  const dustSize = { value: 800 };
  const dust = new T.Points(dustGeo, new T.ShaderMaterial({ uniforms: { ...shared, uSize: dustSize }, vertexShader: DUST_VERT, fragmentShader: DUST_FRAG, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
  dust.frustumCulled = false;
  group.add(shaft, dust);
  const built = app.engine._order(group);

  // ── camera ────────────────────────────────────────────────────────────
  const FOV = 34, tan = Math.tan(FOV * Math.PI / 360);
  const views = {
    room(aspect) { const d = Math.max(4.45, 1.25 / (tan * aspect)); return { pos: v(d * 0.27, 1.3, d * 0.963), look: v(0, 0.97, 0.1), fov: FOV, sway: 1 }; },
    glass(aspect) { const d = aspect < 1.25 ? GLASS_H / 2 / tan * 0.92 : Math.max(GLASS_H / 0.84, GLASS_W / (0.94 * aspect)) / 2 / tan; return { pos: glassAt.clone().addScaledVector(normal, d), look: glassAt.clone(), fov: FOV, sway: 0 }; },
    inside() { return { pos: glassAt.clone().addScaledVector(normal, 0.1), look: glassAt.clone().addScaledVector(normal, -1), fov: 62, sway: 0 }; },
  };
  let oldFov = 0, stop = null, release = null, over = false;
  let name = 'room', from = views.room(camera.aspect), to = from, begun = 0, length = 0, ease = smooth, time = 0, lastDraw = -1, idle = true, flash = 0;
  const now = { pos: from.pos.clone(), look: from.look.clone(), fov: FOV, sway: 1 }, pointer = { x: 0, y: 0, sx: 0, sy: 0 }, probe = new T.PerspectiveCamera();
  const onMove = e => { pointer.x = e.clientX / innerWidth * 2 - 1; pointer.y = e.clientY / innerHeight * 2 - 1; };

  function place(cam, dt) {
    if (name !== 'inside') to = views[name](cam.aspect);
    const k = length ? Math.min(1, (time - begun) / length) : 1, e = ease(k);
    now.pos.lerpVectors(from.pos, to.pos, e);
    now.look.lerpVectors(from.look, to.look, e);
    now.fov = from.fov + (to.fov - from.fov) * e;
    now.sway = from.sway + (to.sway - from.sway) * e;
    const calm = app.ui._calm() ? 0 : now.sway, soft = 1 - Math.exp(-dt * 3);
    pointer.sx += (pointer.x - pointer.sx) * soft;
    pointer.sy += (pointer.y - pointer.sy) * soft;
    cam.position.set(now.pos.x + (Math.sin(time * 0.21) * 0.07 + pointer.sx * 0.16) * calm, now.pos.y + (Math.sin(time * 0.17 + 1) * 0.03 - pointer.sy * 0.08) * calm + BASE_Y, now.pos.z);
    cam.up.set(0, 1, 0);
    cam.lookAt(now.look.x, now.look.y + BASE_Y, now.look.z);
    if (cam.fov !== now.fov) { cam.fov = now.fov; cam.updateProjectionMatrix(); }
  }

  function frame(dt) {
    time += dt;
    shared.uTime.value = time;
    dustSize.value = app.engine.canvas.clientHeight || 800;
    flash = Math.max(0, flash - dt * 2.2);
    if (time - lastDraw > 1 / 16) { lastDraw = time; const light = attract.draw(time, idle); map.needsUpdate = true; lamps[0].color.copy(base[0]).multiplyScalar(light * 1.35); }
    const flicker = app.ui._calm() ? 1 : 1 - 0.05 * Math.max(0, Math.sin(time * 37) * Math.sin(time * 2.3)) - (Math.sin(time * 0.9) > 0.996 ? 0.35 : 0);
    lamps[1].color.copy(base[1]).multiplyScalar(flicker);
    art.marquee.material.color.setScalar(1.5 * flicker);
    glass.uPower.value = 1 + flash * 2.5;
  }

  function enter() {
    art.paint();
    from = to = views[name](camera.aspect);
    oldFov = camera.fov;
    scene.add(group);
    window.addEventListener('pointermove', onMove);
    release = app.camera.push('title', { update: place }, { blend: 0, priority: 1000 });
    stop = app.engine.onUpdate(frame, 0);
    app.engine._curtain(false);
  }

  return {
    /** Puts the room into the picture when its shaders are ready, and leaves it dark until then. The words over it are there already. */
    open() {
      app.engine._curtain(true);
      return new Promise(done => {
        const look = () => {
          if (!over && !built()) { setTimeout(look, 16); return; }
          if (!over) enter();
          done();
        };
        look();
      });
    },
    /** Moves the camera to a view: 'room', 'glass' or 'inside'. */
    go(next, seconds) { from = { pos: now.pos.clone(), look: now.look.clone(), fov: now.fov, sway: now.sway }; name = next; to = views[next](camera.aspect); begun = time; length = app.ui._calm() && next !== 'inside' ? 0.01 : seconds; ease = next === 'inside' ? rush : smooth; },
    /** The attract pages run only while nobody has pressed start. */
    idle(on) { idle = on; lastDraw = -1; },
    flash() { flash = 1; },
    /** Where the glass will lie on the page in the glass view, in CSS pixels. */
    rect() {
      const w = innerWidth, h = innerHeight, view = views.glass(w / h);
      probe.fov = view.fov; probe.aspect = w / h; probe.position.copy(view.pos); probe.lookAt(view.look); probe.updateProjectionMatrix(); probe.updateMatrixWorld();
      const side = v(GLASS_W / 2, 0, 0), up = v(0, Math.cos(cab.tilt), Math.sin(cab.tilt)).multiplyScalar(GLASS_H / 2);
      const p = glassAt.clone().add(side).add(up).project(probe), left = Math.max(0, (1 - p.x) / 2 * w), top = Math.max(0, (1 - p.y) / 2 * h);
      return { left, top, width: w - left * 2, height: h - top * 2 };
    },
    dispose() {
      over = true;
      if (stop) {
        stop();
        release();
        window.removeEventListener('pointermove', onMove);
        camera.fov = oldFov;
        camera.updateProjectionMatrix();
      }
      app.engine.dispose(group);
      group.removeFromParent();
      map.dispose();
      art.map.dispose();
    },
  };
}
