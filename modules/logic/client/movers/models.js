// How the movers look: ink-black enamel, brass edges, painted fronts and one light in the colour of their settings.
// A build function returns the body. body.userData says what is alive in it:
//   carry    objects that follow the boxes of shared/movers.js, in the same order; each is built around the middle of its box
//   many     or one instanced mesh whose pieces do
//   lamp     the material that shines, it belongs to this one body
//   the rest is moved by client/movers.js
import { ARM, DECK, DISC, LEAF, MAST, PLATFORM, TILE, slatsOf } from '../../shared/movers.js';

const INK = '#1b1f36', IRON = '#2f3345', STEEL = '#565c72', BRASS = '#bd8d46', IVORY = '#efe5d3', FLOOR = '#6f6a86';
const FLAT = { bevel: 0 }, QUARTER = Math.PI / 2;

const paint = (kit, color) => kit.mat({ color, rough: 0.34 });
const lampOf = (kit, color, power) => kit.mat({ color, glow: color, glowPower: power, rough: 0.4, own: true });
/** The same colour, darker or lighter. */
export function shade(hex, k) {
  const to = k > 1 ? 255 : 0, part = Math.abs(k - 1);
  return `#${[1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - part) + to * part).toString(16).padStart(2, '0')).join('')}`;
}
/** Melts parts of one finish into one mesh. */
function one(kit, ...parts) { const [mesh] = kit.join(kit.group(...parts)).children; mesh.removeFromParent(); return mesh; }
const turned = (mesh, x, y, z) => { mesh.rotation.set(x, y, z); return mesh; };

/** Pieces that all look the same, drawn with one call. */
export class Many {
  constructor(kit, mesh, n, reach) {
    const { THREE } = kit;
    this.mesh = new THREE.InstancedMesh(mesh.geometry, mesh.material, n);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, reach / 2, 0), reach);
    this.m = new THREE.Matrix4();
  }
  set(i, x, y, z, yaw) { this.m.makeRotationY(yaw).setPosition(x, y, z); this.mesh.setMatrixAt(i, this.m); }
  done() { this.mesh.instanceMatrix.needsUpdate = true; }
}

// ── doors ─────────────────────────────────────────────────────────────────
/** Posts and lintel of an opening w x h. lintel: its height, deep: half its depth. */
function gate(kit, w, h, { post, lintel, deep, front }) {
  const ink = paint(kit, INK), brass = paint(kit, BRASS), parts = [];
  for (const s of [-1, 1]) {
    const x = s * (w / 2 + post / 2);
    parts.push(kit.box(post, h, deep * 2 - 0.02, ink, [x, h / 2, 0]), kit.box(post + 0.05, 0.16, deep * 2 + 0.04, brass, [x, 0.08, 0]));
    for (const z of [-1, 1]) parts.push(kit.box(0.025, h - 0.3, 0.015, brass, [s * (w / 2 + 0.02), h / 2 + 0.05, z * (deep - 0.004)], FLAT));
  }
  parts.push(kit.box(w + post * 2, lintel, front * 2, ink, [0, h + lintel / 2, 0]));
  for (const y of [h + 0.02, h + lintel - 0.02]) parts.push(kit.box(w + post * 2 + 0.03, 0.03, front * 2 + 0.03, brass, [0, y, 0], { bevel: 0.008 }));
  return parts;
}
/** A row of lamps over an opening, on both sides. */
function eyes(kit, lamp, w, y, z) {
  const n = Math.max(2, Math.min(7, Math.round(w))), parts = [];
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) parts.push(kit.box(Math.min(0.5, w / n * 0.55), 0.055, 0.03, lamp, [(i - (n - 1) / 2) * w / n, y, s * z], { bevel: 0.01 }));
  return one(kit, ...parts);
}

/** One leaf, its closing edge towards +X. The other one is the same, turned round. */
function leaf(kit, w, h, color) {
  const dark = paint(kit, shade(color, 0.42)), main = paint(kit, shade(color, 0.78)), brass = paint(kit, BRASS), ink = paint(kit, INK), t = LEAF * 2, parts = [kit.box(w, h, t - 0.03, dark, undefined, { bevel: 0.012 })];
  const rows = Math.max(2, Math.round(h / 1.1)), step = (h - 0.55) / rows;
  for (const s of [-1, 1]) {
    for (let i = 0; i < rows; i++) parts.push(kit.box(w - 0.2, step - 0.1, 0.02, main, [0, -h / 2 + 0.4 + step * (i + 0.5), s * (t / 2 - 0.012)], { bevel: 0.008 }));
    parts.push(kit.box(w - 0.08, 0.26, 0.014, brass, [0, -h / 2 + 0.19, s * (t / 2 - 0.012)], { bevel: 0.004 }));
    parts.push(kit.box(0.05, Math.min(0.9, h * 0.35), 0.035, brass, [w / 2 - 0.13, -h / 2 + Math.min(1.15, h * 0.45), s * (t / 2 + 0.004)], { bevel: 0.012 }));
  }
  parts.push(kit.box(0.035, h - 0.02, t, ink, [w / 2 - 0.0175, 0, 0], { bevel: 0.006 }));
  return one(kit, ...parts);
}
export function door(kit, d, prop) {
  const lamp = lampOf(kit, d.color, 0), body = kit.group(one(kit, ...gate(kit, d.w, d.h, { post: 0.14, lintel: 0.18, deep: 0.15, front: 0.15 })), eyes(kit, lamp, d.w, d.h + 0.09, 0.15)), panel = leaf(kit, d.w / 2, d.h, d.color);
  body.userData = { lamp };
  if (prop) { const many = new Many(kit, panel, 2, d.w + d.h); many.turn = [0, Math.PI]; body.add(many.mesh); body.userData.many = many; }
  else for (const s of [-1, 1]) { const half = s < 0 ? panel : panel.clone(); half.position.set(s * d.w / 4, d.h / 2, 0); half.rotation.y = s < 0 ? 0 : Math.PI; body.add(half); }
  return body;
}

export function shutter(kit, d, prop) {
  const n = slatsOf(d), tall = d.h / n, lamp = lampOf(kit, d.color, 0), ribs = tall > 0.8 ? 6 : 4, step = tall / ribs, parts = [];
  for (let i = 0; i < ribs; i++) {
    const y = -tall / 2 + step * (i + 0.5);
    parts.push(kit.box(d.w - 0.01, step - 0.012, 0.1, paint(kit, i ? shade(d.color, i % 2 ? 0.72 : 0.6) : BRASS), [0, y, 0], { bevel: Math.min(0.035, step * 0.3) }));
  }
  const slat = one(kit, ...parts), body = kit.group(one(kit, ...gate(kit, d.w, d.h, { post: 0.12, lintel: tall, deep: 0.13, front: 0.26 })), eyes(kit, lamp, d.w, d.h + tall / 2, 0.26));
  body.userData = { lamp };
  if (prop) { const many = new Many(kit, slat, n, d.w + d.h * 2); body.add(many.mesh); body.userData.many = many; }
  else for (let i = 0; i < n; i++) { const s = i ? slat.clone() : slat; s.position.y = tall * (i + 0.5); body.add(s); }
  return body;
}

// ── floors that travel ────────────────────────────────────────────────────
/** A slab w x h x d with its middle at the origin: dark body, light top one can see at night, brass corners. */
function slab(kit, w, h, d) {
  const out = [kit.box(w, h - 0.05, d, paint(kit, INK), [0, -0.025, 0], { bevel: 0.04 }), kit.box(w - 0.16, 0.05, d - 0.16, paint(kit, FLOOR), [0, h / 2 - 0.025, 0], { bevel: 0.012 })];
  for (const x of [-1, 1]) for (const z of [-1, 1]) out.push(kit.box(0.2, h * 0.7, 0.2, paint(kit, BRASS), [x * (w / 2 - 0.09), 0, z * (d / 2 - 0.09)], { bevel: 0.03 }));
  return out;
}
/** Tubes of light around the edge of a slab. */
function rim(kit, lamp, w, h, d) {
  const y = h / 2 - 0.045, t = 0.05, parts = [];
  for (const s of [-1, 1]) parts.push(kit.box(w - 0.44, t, t, lamp, [0, y, s * (d / 2 - 0.005)], { bevel: 0.015 }), kit.box(t, t, d - 0.44, lamp, [s * (w / 2 - 0.005), y, 0], { bevel: 0.015 }));
  return parts;
}
export function lift(kit, d) {
  const lamp = lampOf(kit, d.color, 1.1), { w, h } = DECK, high = d.rise + MAST, brass = paint(kit, BRASS), iron = paint(kit, IRON), rails = [], deck = slab(kit, w, h, w);
  for (const s of [-1, 1]) {
    rails.push(kit.box(0.12, high, 0.12, iron, [s * MAST, high / 2, 0], { bevel: 0.02 }), kit.box(0.2, 0.08, 0.2, brass, [s * MAST, high + 0.02, 0]));
    for (let y = 1, step = Math.max(1, Math.ceil(d.rise / 12)); y < high; y += step) rails.push(kit.box(0.145, 0.03, 0.145, brass, [s * MAST, y, 0], FLAT));
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) deck.push(kit.box(0.92, 0.012, 1.2, paint(kit, '#837da0'), [x * 0.62, h / 2, z * 0.68], FLAT));
  // Two arrows in the floor: this goes up and down.
  const light = rim(kit, lamp, w, h, w);
  for (const s of [-1, 1]) for (const x of [-1, 1]) light.push(turned(kit.box(0.42, 0.014, 0.08, lamp, [x * 0.13, h / 2 + 0.006, s * 0.2], FLAT), 0, x * s * 0.75, 0));
  const floor = kit.group(one(kit, ...deck), one(kit, ...light)), body = kit.group(one(kit, ...rails), floor);
  floor.position.y = h / 2;
  body.userData = { lamp, carry: [floor] };
  return body;
}
export function platform(kit, d) {
  const lamp = lampOf(kit, d.color, 1.5), h = PLATFORM, parts = slab(kit, d.w, h, d.d), light = rim(kit, lamp, d.w, h, d.d), r = Math.min(d.w, d.d) * 0.24;
  parts.push(kit.cyl(r * 1.25, r * 0.8, 0.16, paint(kit, IRON), [0, -h / 2 - 0.06, 0], 12));
  light.push(kit.cyl(r * 0.7, r * 0.5, 0.06, lamp, [0, -h / 2 - 0.16, 0], 12));
  const floor = kit.group(one(kit, ...parts), one(kit, ...light)), body = kit.group(floor);
  floor.position.y = h / 2;
  body.userData = { lamp, carry: [floor] };
  return body;
}

// ── what turns ────────────────────────────────────────────────────────────
function arm(kit, d) {
  const lamp = lampOf(kit, d.color, 1.6), brass = paint(kit, BRASS), ink = paint(kit, INK), L = d.length, r = ARM.d;
  const post = kit.lathe([[0, 0], [0.42, 0], [0.42, 0.07], [0.3, 0.14], [0.22, 0.3], [0.22, 0.5], [0, 0.5]], ink), cap = kit.lathe([[0, 1.18], [0.27, 1.18], [0.25, 1.26], [0.12, 1.32], [0, 1.33]], brass);
  // A padded roller in stripes: it is meant to throw you off, not to hurt you.
  const n = Math.max(3, Math.min(6, Math.round(L / 0.7))), step = (L - 0.3) / n, bars = [kit.cyl(0.3, 0.3, 0.68, ink, undefined, 16), kit.cyl(0.315, 0.315, 0.08, brass, [0, 0.26, 0], 16), kit.cyl(0.315, 0.315, 0.08, brass, [0, -0.26, 0], 16)];
  const tips = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < n; i++) bars.push(turned(kit.cyl(r, r, step - 0.02, paint(kit, i % 2 ? IVORY : shade(d.color, 0.85)), [s * (0.24 + step * (i + 0.5)), 0, 0], 12), 0, 0, QUARTER));
    bars.push(turned(kit.cyl(r * 0.8, r * 0.8, 0.05, brass, [s * (L - 0.04), 0, 0], 12), 0, 0, QUARTER));
    tips.push(turned(kit.cyl(r * 0.55, r * 0.55, 0.05, lamp, [s * (L - 0.005), 0, 0], 12), 0, 0, QUARTER));
    for (const y of [-1, 1]) tips.push(kit.box(L - 0.6, 0.03, 0.03, lamp, [s * (0.3 + (L - 0.6) / 2), y * (r + 0.004), 0], FLAT));
  }
  const bar = kit.group(one(kit, ...bars), one(kit, ...tips)), body = kit.group(one(kit, post, cap), bar);
  bar.position.y = ARM.y;
  body.userData = { lamp, carry: [bar] };
  return body;
}
function disc(kit, d) {
  const { THREE } = kit, lamp = lampOf(kit, d.color, 1.3), R = d.length, a = Math.PI / DISC.sides, h = DISC.h, brass = paint(kit, BRASS), parts = [], light = [];
  const round = (top, bottom, high, mat, y) => turned(kit.cyl(top, bottom, high, mat, [0, y, 0], DISC.sides), 0, a, 0);
  parts.push(round(R, R, h - 0.02, paint(kit, INK), -0.01), round(R * 0.62, R * 0.2, 0.4, paint(kit, IRON), -h / 2 - 0.19));
  // Wedges like a wheel of fortune: one sees at a glance that it turns, and how fast.
  for (let i = 0; i < DISC.sides; i++) {
    const wedge = new THREE.Mesh(new THREE.CircleGeometry(R * 0.955, 1, a * (2 * i - 1), 2 * a), paint(kit, i % 2 ? '#4b4763' : shade(d.color, 0.7)));
    wedge.rotation.x = -QUARTER;
    wedge.position.y = h / 2 - 0.012;
    parts.push(wedge);
    const edge = 2 * i * a, half = R * Math.sin(a), out = R * Math.cos(a);
    parts.push(turned(kit.box(0.06, 0.04, half * 2, brass, [Math.cos(edge) * (out - 0.03), h / 2 - 0.018, -Math.sin(edge) * (out - 0.03)], FLAT), 0, edge, 0));
    light.push(turned(kit.box(0.03, 0.07, half * 1.3, lamp, [Math.cos(edge) * out, -0.01, -Math.sin(edge) * out], FLAT), 0, edge, 0));
  }
  parts.push(kit.cyl(Math.min(0.5, R * 0.3), Math.min(0.56, R * 0.34), 0.02, brass, [0, h / 2 - 0.006, 0], 20));
  const floor = kit.group(one(kit, ...parts), one(kit, ...light)), body = kit.group(floor);
  floor.position.y = h / 2;
  body.userData = { lamp, carry: [floor] };
  return body;
}
export const spinner = (kit, d) => (d.kind === 'arm' ? arm(kit, d) : disc(kit, d));

// ── what comes and goes ───────────────────────────────────────────────────
export function phase(kit, d) {
  const lamp = lampOf(kit, d.color, 1), { w, h } = TILE, brass = paint(kit, BRASS), corners = [], plate = [], parts = [kit.box(w - 0.06, h - 0.06, w - 0.06, paint(kit, INK), [0, -0.03, 0], { bevel: 0.05 })];
  // The corners stay when the tile goes, so that one sees where it will be again.
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const at = [x * (w / 2 - 0.02), 0, z * (w / 2 - 0.02)];
    corners.push(kit.box(0.07, h - 0.04, 0.07, brass, [at[0], h / 2, at[2]], { bevel: 0.015 }));
    for (const y of [0.05, h - 0.05]) corners.push(kit.box(0.34, 0.05, 0.05, brass, [at[0] - x * 0.17, y, at[2]], FLAT), kit.box(0.05, 0.05, 0.34, brass, [at[0], y, at[2] - z * 0.17], FLAT));
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) plate.push(kit.box(0.82, 0.03, 0.82, lamp, [x * 0.45, h / 2 - 0.012, z * 0.45], { bevel: 0.01 }));
  const tile = kit.group(one(kit, ...parts), one(kit, ...plate)), body = kit.group(one(kit, ...corners), tile);
  tile.position.y = h / 2;
  body.userData = { lamp, tile };
  return body;
}

export function launch(kit, d) {
  const lamp = lampOf(kit, d.color, 0.8), ink = paint(kit, INK), brass = paint(kit, BRASS), base = [kit.box(1.8, 0.1, 1.8, ink, [0, 0.05, 0], { bevel: 0.03 })], arrows = [];
  for (const x of [-1, 1]) for (const z of [-1, 1]) base.push(kit.cyl(0.085, 0.1, 0.07, brass, [x * 0.76, 0.125, z * 0.76], 10));
  const top = [kit.box(1.36, 0.05, 1.56, paint(kit, STEEL), [0, 0.13, 0], { bevel: 0.015 })];
  for (let i = 0; i < 3; i++) for (const x of [-1, 1]) arrows.push(turned(kit.box(0.6, 0.03, 0.13, lamp, [x * 0.22, 0.152, 0.48 - i * 0.4], { bevel: 0.01 }), 0, -x * 0.7, 0));
  // The plate is hinged at its front edge and kicks up behind, so it points where people fly.
  const plate = kit.group(one(kit, ...top), one(kit, ...arrows)), hinge = kit.group(plate), body = kit.group(one(kit, ...base), hinge);
  hinge.position.z = -0.76;
  plate.position.z = 0.76;
  body.userData = { lamp, hinge };
  return body;
}

export function telepad(kit, d) {
  const { THREE } = kit, lamp = lampOf(kit, d.color, 0.2), pad = [kit.lathe([[0.9, 0], [0.9, 0.05], [0.84, 0.1], [0.74, 0.12], [0, 0.12]], paint(kit, INK)), kit.lathe([[0.86, 0.085], [0.8, 0.135], [0.74, 0.135], [0.74, 0.1]], paint(kit, BRASS))];
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; pad.push(turned(kit.box(0.5, 0.012, 0.03, paint(kit, STEEL), [Math.cos(a) * 0.42, 0.122, -Math.sin(a) * 0.42], FLAT), 0, a, 0)); }
  const hoops = [0, 1, 2].map(i => {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.8 - i * 0.07, 0.028, 5, 26), lamp);
    hoop.rotation.x = QUARTER;
    hoop.position.y = 0.17;
    return hoop;
  });
  const body = kit.group(one(kit, ...pad), hoops);
  body.userData = { lamp, hoops, link: 0, rise: 0, kick: 0 };
  return body;
}
