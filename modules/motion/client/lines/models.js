// What rails and wires look like: a steel beam with two lit edges on posts, a cable with bulbs between two masts, and the trolley in a rider's hand.
// Every shape follows pathOf, the same path that carries the rider. Lengths differ from thing to thing, so each one is made for itself. Owner: W03.2.
import { pathOf } from '../../shared/defs/lines.js';

const STEEL = '#8f95a3', DARK = '#2b2636', BRASS = '#b98a45';
const POST = { least: 4.5, most: 14, deep: 12 };       // metres between posts at least, number of posts at most, how far down a post may reach
const MAST = { aside: 0.62, deep: 18, high: 0.42 };    // a mast stands this far to the left of its wire, out of the way of rider and camera, and this much higher
const BULB = { every: 2.2, most: 30, r: 0.062 };

/** The path of a thing seen from its foot, and the way at each point: { n, p: [[x, y, z]], t, s, u } (forward, right, up). */
function course(type, data) {
  const p = pathOf({ type, x: 0, y: 0, z: 0, yaw: 0, scale: 1, data }), n = p.length, t = [], s = [], u = [], far = [0];
  let rx = 1, rz = 0;
  for (let i = 0; i < n; i++) {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], len = Math.hypot(x, y, z) || 1, flat = Math.hypot(x, z);
    if (flat > 1e-3) { rx = -z / flat; rz = x / flat; }                              // straight up: keeps the side it had
    t.push([x / len, y / len, z / len]); s.push([rx, 0, rz]);
    u.push([-rz * y / len, (rz * x - rx * z) / len, rx * y / len]);
    if (i) far.push(far[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2]));
  }
  return { p, t, s, u, far, n, length: far[n - 1] };
}
/** The point at a distance from the start, with the direction there. */
function along(c, d) {
  let i = 1;
  while (i < c.n - 1 && c.far[i] < d) i++;
  const k = Math.min(1, Math.max(0, (d - c.far[i - 1]) / (c.far[i] - c.far[i - 1] || 1))), a = c.p[i - 1], b = c.p[i];
  return { at: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], t: c.t[k < 0.5 ? i - 1 : i] };
}

/** Pulls a flat outline [[right, up], ...] along the path. The outline runs against the clock, seen in the direction of the path. */
function pulled(THREE, c, outline) {
  const position = [], normal = [], index = [], m = outline.length;
  for (let k = 0; k < m; k++) {
    const a = outline[k], b = outline[(k + 1) % m], len = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / len, ny = -(b[0] - a[0]) / len, first = position.length / 3;
    for (let i = 0; i < c.n; i++) {
      const { [i]: p } = c.p, { [i]: s } = c.s, { [i]: u } = c.u;
      for (const q of [a, b]) {
        for (let d = 0; d < 3; d++) position.push(p[d] + s[d] * q[0] + u[d] * q[1]);
        for (let d = 0; d < 3; d++) normal.push(s[d] * nx + u[d] * ny);
      }
      if (i) { const o = first + i * 2; index.push(o - 2, o, o - 1, o - 1, o, o + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(position.length / 3 * 2), 2));
  g.setIndex(index);
  return g;
}
const strip = (x, y0, y1, w) => [[x - w, y1], [x - w, y0], [x + w, y0], [x + w, y1]];

const looks = (kit, color) => ({
  steel: kit.mat({ color: STEEL, rough: 0.34, metal: 0.75 }), brass: kit.mat({ color: BRASS, rough: 0.34, metal: 0.75 }),
  dark: kit.mat({ color: DARK, rough: 0.66 }), light: kit.mat({ color, glow: true, glowPower: 1.7 }),
});

/** An upright post from y0 to y1 with a foot plate. */
function post(kit, mat, x, z, y0, y1, r) {
  const h = Math.max(0.05, y1 - y0);
  return [kit.cyl(r * 0.72, r, 1, mat, [x, y0 + h / 2, z], 6), kit.cyl(r * 1.5, r * 2.5, 0.07, mat, [x, y0 + 0.035, z], 8)].map((m, i) => { if (!i) m.scale.y = h; return m; });
}

/** ground(x, y, z, deep) gives the height of the ground below a point as seen from the thing, or null when there is none within deep metres. */
export function railModel(kit, data, ground) {
  const c = course('motion:rail', data), { THREE } = kit, m = looks(kit, data.color), parts = kit.group();
  parts.add(new THREE.Mesh(pulled(THREE, c, [[0.05, -0.012], [0.03, 0], [-0.03, 0], [-0.05, -0.012], [-0.034, -0.1], [0.034, -0.1]]), m.steel));
  for (const side of [-1, 1]) parts.add(new THREE.Mesh(pulled(THREE, c, strip(side * 0.058, -0.052, -0.014, 0.013)), m.light));
  for (const end of [0, c.n - 1]) {
    const [x, y, z] = c.p[end];
    parts.add(kit.cyl(0.085, 0.085, 0.13, m.brass, [x, y - 0.055, z], 10), kit.cyl(0.05, 0.05, 0.03, m.light, [x, y + 0.022, z], 8));
  }
  const n = Math.min(POST.most, Math.max(2, Math.round(c.length / POST.least) + 1));
  for (let i = 0; i < n; i++) {
    const { at: [x, y, z] } = along(c, c.length * i / (n - 1)), foot = ground(x, y - 0.15, z, POST.deep) ?? (i ? null : Math.min(0, y - 0.3));
    if (foot === null) continue;
    parts.add(...post(kit, m.dark, x, z, foot, y - 0.09, 0.055), kit.cyl(0.05, 0.05, 0.05, m.brass, [x, y - 0.125, z], 6));
  }
  return kit.join(parts);
}

/** One end of a wire. way: 1 at the start, -1 at the end. The mast stands beside it, an arm reaches over, a lantern sits on top. */
function mast(kit, c, m, way, ground) {
  const i = way > 0 ? 0 : c.n - 1, [x, y, z] = c.p[i], [sx, , sz] = c.s[i], bx = x - sx * MAST.aside, bz = z - sz * MAST.aside, parts = [];
  const foot = ground(bx, y - 0.1, bz, MAST.deep) ?? (way > 0 ? 0 : null), top = y + MAST.high, turn = Math.atan2(-sz, sx);
  parts.push(kit.cyl(0.075, 0.075, 0.2, m.brass, [x, y, z], 10));                    // the drum the cable is wound on
  if (foot !== null && foot < y - 0.4) {
    parts.push(...post(kit, m.dark, bx, bz, foot, top, 0.1), kit.cyl(0.085, 0.085, 0.09, m.brass, [bx, foot + Math.min(1.1, (top - foot) * 0.4), bz], 8));
    const arm = kit.box(MAST.aside + 0.12, 0.09, 0.09, m.dark, [x - sx * MAST.aside / 2, y + 0.16, z - sz * MAST.aside / 2], { bevel: 0 });
    arm.rotation.y = turn;
    parts.push(arm, kit.ball(0.13, m.light, [bx, top + 0.14, bz]), kit.cyl(0.03, 0.15, 0.08, m.brass, [bx, top + 0.29, bz], 8), kit.cyl(0.11, 0.08, 0.05, m.brass, [bx, top + 0.02, bz], 8));
  } else parts.push(kit.ball(0.12, m.light, [x, y + 0.2, z]));
  return parts;
}

export function wireModel(kit, data, ground) {
  const c = course('motion:wire', data), { THREE } = kit, m = looks(kit, data.color), parts = kit.group(), r = 0.024;
  parts.add(new THREE.Mesh(pulled(THREE, c, [[r, 0], [0, r], [-r, 0], [0, -r]]), m.steel));
  parts.add(...mast(kit, c, m, 1, ground), ...mast(kit, c, m, -1, ground));
  const n = Math.min(BULB.most, Math.max(2, Math.round(c.length / BULB.every))), bulb = new THREE.OctahedronGeometry(BULB.r);
  for (let i = 1; i < n; i++) {
    const { at: [x, y, z] } = along(c, c.length * i / n), one = new THREE.Mesh(bulb, m.light);
    one.position.set(x, y + 0.07, z);
    parts.add(one);
  }
  const out = kit.join(parts);
  bulb.dispose();
  return out;
}

/** What runs along the wire above a rider: two wheels in a cheek plate, a strap that reaches the hand, and a grip. Looks along -Z, its top is the wire. */
export function trolley(kit) {
  const m = looks(kit, '#ffd27a'), head = kit.group(kit.box(0.035, 0.12, 0.3, m.brass, [0.045, 0.0, 0], { bevel: 0.008 }), kit.box(0.035, 0.12, 0.3, m.brass, [-0.045, 0.0, 0], { bevel: 0.008 }));
  for (const z of [-0.09, 0.09]) { const wheel = kit.cyl(0.055, 0.055, 0.05, m.steel, [0, 0.05, z], 10); wheel.rotation.z = Math.PI / 2; head.add(wheel); }
  head.add(kit.box(0.02, 0.03, 0.05, m.light, [0, 0.12, 0], { bevel: 0 }));
  const strap = kit.join(kit.group(kit.box(0.028, 1, 0.012, m.dark, [0, -0.5, 0], { bevel: 0 }))), grip = kit.cyl(0.02, 0.02, 0.2, m.brass, [0, 0, 0], 8);
  grip.rotation.z = Math.PI / 2;
  const out = kit.group(kit.join(head), strap, kit.join(kit.group(grip)));
  out.userData = { strap, grip: out.children[2] };
  return out;
}

