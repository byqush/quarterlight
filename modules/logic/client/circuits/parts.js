// What the six circuits are put together from: an enamel case with brass edges, white lettering, and one part that moves.
// A circuit is three draw calls: the case (one shape per type, shared by all of them), the lettering (one sheet of letters for
// all, only the corners of the little squares differ) and the moving part, whose material belongs to it because it lights up.

export const INK = '#1b1f36';
export const IRON = '#262936';
export const BRASS = '#bd8d46';
export const IVORY = '#efe5d3';
export const ASH = '#6d6878';
export const PAPER = [0.96, 0.92, 0.86];
const BLACK = [0, 0, 0];
export const DIM = [0.3, 0.29, 0.33];
export const LIGHT = { pulse: '#ffd27a', level: '#38d6c4', number: '#6aa8ff' };

export const TILT = -0.3;                        // the face leans back, so that somebody who stands in front of it can read it
export const FACE = { w: 0.72, h: 0.6, d: 0.24, y: 0.52 };

// ── the sheet of letters ──────────────────────────────────────────────────
const SHEET = [1024, 512], GLYPHS = '0123456789/.', CELL = [64, 100];
const WORDS = ['GATE', 'DELAY', 'CLOCK', 'COUNTER', 'MEMORY', 'DICE', 'ALL', 'ANY', 'ONE', 'NONE', 'ON', 'OFF', 'SEC'];
const FONTS = ['86px VT323', '44px Bungee'];

/** Draws the sheet and returns where everything is on it: name -> [x, y, w, h] in pixels. */
function drawSheet(g) {
  const at = new Map();
  g.fillStyle = '#000'; g.fillRect(0, 0, ...SHEET);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '400 112px VT323';
  [...GLYPHS].forEach((ch, i) => { g.fillText(ch, (i + 0.5) * CELL[0], CELL[1] * 0.5); at.set(ch, [i * CELL[0], 0, ...CELL]); });
  g.font = '400 44px Bungee';
  let x = 0, y = 104;
  for (const word of WORDS) {
    const w = Math.ceil(g.measureText(word).width) + 12;
    if (x + w > SHEET[0]) { x = 0; y += 56; }
    g.fillText(word, x + w / 2, y + 28);
    at.set(word, [x, y, w, 54]);
    x += w + 4;
  }
  at.set('dial', [0, 280, 224, 224]);
  drawDial(g, 112, 392);
  g.fillRect(960, 440, 60, 60);
  at.set('white', [980, 460, 20, 20]);
  return at;
}
function drawDial(g, cx, cy) {
  g.save();
  g.translate(cx, cy);
  g.strokeStyle = '#fff'; g.lineWidth = 5;
  g.beginPath(); g.arc(0, 0, 105, 0, Math.PI * 2); g.stroke();
  for (let i = 0; i < 60; i++) {
    const big = i % 5 === 0;
    g.save(); g.rotate(i / 60 * Math.PI * 2);
    g.fillStyle = big ? '#fff' : '#777';
    g.fillRect(big ? -4 : -1.5, -96, big ? 8 : 3, big ? 24 : 10);
    g.restore();
  }
  g.restore();
}

let sheet = null;
/** The one material of all lettering, and the places on it. Made when the first circuit is built. */
function letters(app) {
  if (sheet) return sheet;
  const { THREE } = app.engine, canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = SHEET;
  const g = canvas.getContext('2d'), map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.userData.shared = true;
  const mat = app.engine.material({ map, vertexColors: true, glow: '#ffffff', glowPower: 0.55, rough: 0.5, name: 'logic-letters' });
  mat.userData.shared = true;
  sheet = { mat, at: drawSheet(g) };
  if (!FONTS.every(f => document.fonts.check(f, '0A'))) {                      // too early: draw it again once the letters are there
    Promise.all(FONTS.map(f => document.fonts.load(f, '0A'))).then(() => { drawSheet(g); map.needsUpdate = true; }, () => {});
  }
  return sheet;
}

/** Lettering of one circuit: little squares cut out of the sheet, tinted. Call clear(), then draw again, then done(). */
export class Print {
  constructor(app, room = 24) {
    const { THREE } = app.engine, { mat, at } = letters(app), n = room * 4, index = [];
    this.at = at; this.room = room; this.count = 0; this.fixed = 0;
    this.pos = new Float32Array(n * 3); this.uv = new Float32Array(n * 2); this.col = new Float32Array(n * 3);
    const normal = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) normal[i * 3 + 2] = 1;
    for (let i = 0; i < room; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    const geo = this.geo = new THREE.BufferGeometry();
    for (const [name, array, size] of [['position', this.pos, 3], ['normal', normal, 3], ['uv', this.uv, 2], ['color', this.col, 3]]) geo.setAttribute(name, new THREE.BufferAttribute(array, size));
    geo.setIndex(index);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.7);
    this.mesh = new THREE.Mesh(geo, mat);
  }
  /** One square with its middle at x, y. */
  put(name, x, y, w, h, tint, z = 0) {
    if (this.count >= this.room) return this;
    const [px, py, pw, ph] = this.at.get(name), i = this.count++ * 4, u0 = px / SHEET[0], u1 = (px + pw) / SHEET[0], v0 = 1 - (py + ph) / SHEET[1], v1 = 1 - py / SHEET[1];
    this.pos.set([x - w / 2, y - h / 2, z, x + w / 2, y - h / 2, z, x + w / 2, y + h / 2, z, x - w / 2, y + h / 2, z], i * 3);
    this.uv.set([u0, v0, u1, v0, u1, v1, u0, v1], i * 2);
    for (let k = 0; k < 4; k++) this.col.set(tint, (i + k) * 3);
    return this;
  }
  /** A black pane behind letters, so that they stand in a window and not in patches of their own. */
  pane(x, y, w, h) { return this.put('white', x, y, w, h, BLACK, -0.002); }
  /** A word of the sheet, h metres high, never wider than max. */
  word(name, x, y, h, tint, max = 1) {
    const [, , w, ph] = this.at.get(name), wide = w / ph * h, k = Math.min(1, max / wide);
    return this.put(name, x, y, wide * k, h * k, tint);
  }
  /** Digits, h metres high, never wider than max. */
  digits(text, x, y, h, tint, max = 1) {
    const step = h * 0.52, k = Math.min(1, max / (step * text.length));
    for (let i = 0; i < text.length; i++) this.put(text[i], x + (i - (text.length - 1) / 2) * step * k, y, step * k, h * k, tint);
    return this;
  }
  /** What was drawn so far stays when the rest is cleared. */
  keep() { this.fixed = this.count; return this; }
  clear() { this.count = this.fixed; return this; }
  done() {
    this.pos.fill(0, this.count * 12);                                            // unused squares have no size
    for (const name of ['position', 'uv', 'color']) this.geo.attributes[name].needsUpdate = true;
    return this;
  }
}

// ── the case ──────────────────────────────────────────────────────────────
const cases = new Map();
/** A shape that all circuits of a type share. make returns the parts; they must use enamel() so that they melt into one. */
export function still(kit, key, make) {
  let mesh = cases.get(key);
  if (!mesh) {
    [mesh] = kit.join(kit.group(...make())).children;
    mesh.geometry.userData.shared = true;
    cases.set(key, mesh);
  }
  return mesh.clone();
}
export const enamel = (kit, color) => kit.mat({ color, rough: 0.3 });

/** Foot and neck of the circuits with a leaning face. */
export function stand(kit) {
  const brass = enamel(kit, BRASS), iron = enamel(kit, IRON);
  const foot = kit.lathe([[0, 0], [0.27, 0], [0.27, 0.035], [0.2, 0.06], [0.075, 0.09], [0.06, 0.24], [0, 0.24]], iron);
  foot.scale.x = 1.15;
  const ring = kit.cyl(0.085, 0.095, 0.035, brass, [0, 0.12, 0], 14);
  return [foot, ring];
}
/** The face plate: an ink box, a brass rim, studs at the sides where wires would go in and out. */
export function head(kit, { w = FACE.w, h = FACE.h, d = FACE.d, ins = 1, outs = 1 } = {}) {
  const ink = enamel(kit, INK), brass = enamel(kit, BRASS), t = 0.028, parts = [kit.box(w, h, d, ink, undefined, { bevel: 0.03 })];
  for (const s of [-1, 1]) {
    parts.push(kit.box(w + 0.012, t, 0.03, brass, [0, s * (h - t) / 2, d / 2], { bevel: 0.006 }), kit.box(t, h - t, 0.03, brass, [s * (w - t) / 2, 0, d / 2], { bevel: 0.006 }));
    const n = s < 0 ? ins : outs;
    for (let i = 0; i < n; i++) {
      const stud = kit.cyl(0.03, 0.038, 0.05, brass, [s * (w / 2 + 0.02), (i - (n - 1) / 2) * -0.13, 0], 10);
      stud.rotation.z = s * -Math.PI / 2;
      parts.push(stud);
    }
  }
  const lean = kit.group(...parts);
  lean.position.y = FACE.y;
  lean.rotation.x = TILT;
  return lean;
}
/** A group that lies on the front of a leaning face: x to the right, y up, z out of it. */
export function face(kit, d = FACE.d) {
  const lean = kit.group(), front = kit.group();
  lean.position.y = FACE.y;
  lean.rotation.x = TILT;
  front.position.z = d / 2 + 0.004;
  lean.add(front);
  return { lean, front };
}

/** Material of a moving part: dark and calm, or lit in one colour. */
export const lamp = kit => kit.mat({ color: ASH, glow: LIGHT.level, glowPower: 0, rough: 0.35, own: true });
export function shine(mat, color, power) {
  mat.color.set(power ? color : ASH);
  mat.glow.set(color);
  mat.glowPower = power;
}
/** Moves a value towards its goal, soft at the end. Returns the new value, exactly the goal when it is near. */
export function glide(from, to, dt, speed = 12) {
  const v = from + (to - from) * Math.min(1, dt * speed);
  return Math.abs(v - to) < 0.002 ? to : v;
}
export const tint = hex => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
