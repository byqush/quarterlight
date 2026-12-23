// Hair, beards and hats. Hair is a cap that follows the skull plus chunky locks; under a hat only what would really show is kept.
import { B } from './avatars-rig.js';
import { mix, ramp, darker, lighter } from './avatars-mesh.js';
import { onSkull, skullAt, HEAD_AT, CROWN } from './avatars-body.js';
import { rng } from '../../shared/rng.js';

const TAU = Math.PI * 2;
// Styles whose top is hidden by these hats; the others sit on the hair or leave it free.
const COVERS = { cap: 1, beanie: 1, bucket: 1, top: 1, wide: 1, beret: 1, helmet: 2, hard: 1 };
export const hatCovers = style => COVERS[style] ?? 0;

/** Cap of hair with an edge height that depends on the angle: forehead, ears, nape. puff: how far it stands off the skin; open: no crown, a hat is on it. */
function cap(m, { front, side, back, puff, top = puff, seg = 14, open = false, skin = null }) {
  seg = m.sides(seg);
  const edge = a => { const c = Math.cos(a); return c > 0 ? mix(side, front, ramp(0.25, 0.8, c)) : mix(side, back, ramp(0.1, 0.8, -c)); };
  const v0 = m.pos.length / 3, i0 = m.idx.length, rows = [], c = m.pen.c, strands = [c, c.map(v => v * 0.72), c.map(v => v + (255 - v) * 0.1)];     // a hint of combed strands
  for (const [t, off] of [[0, -0.006], [0.02, puff * 0.85], [0.3, puff], [0.58, mix(puff, top, 0.5)], [0.82, top]].slice(0, open ? 4 : 5)) {
    const at = m.pos.length / 3;
    for (let i = 0; i < seg; i++) {
      const a = i / seg * TAU, p = onSkull(a, mix(edge(a), CROWN - 0.012, Math.sin(t * Math.PI / 2)), off);
      m.vertex(p[0], p[1] + off * t * 0.7, p[2], skin?.(...p), t < 0.01 ? 0.45 : t < 0.1 ? 0.82 : 1, strands[i * 2 % 3]);
    }
    rows.push({ at, count: seg });
  }
  if (!open) rows.push({ at: m.vertex(0, CROWN + top, 0, null), count: 1 });
  for (let r = 0; r + 1 < rows.length; r++) m.bridge(rows[r], rows[r + 1], true);
  m.finish(v0, i0, null);
}

/** One lock lying on the skull: stops are [angle, height, distance from the skin]. */
const lock = (m, stops, widths, thick = 0.02, opts = {}) =>
  m.tube(stops.map(([a, y, off]) => onSkull(a, y, off)), widths.map((w, i) => [w, w < 0.001 ? 0 : i === widths.length - 1 ? thick * 0.5 : thick]), { seg: 5, out: HEAD_AT, ao: stops.map((_, i) => i === stops.length - 1 ? 0.55 : 0.92), ...opts });

/** Hair hanging as one piece around the back and the sides, open at the face: [height, distance from the skull, roundness]. */
function curtain(m, rows, gap) {
  m.loft(rows.map(([y, off, k]) => { const [x, f, b] = skullAt(Math.max(y, 1.47)); return [y, (x + off) * k, (f + off * 0.4) * k, (b + off) * k]; }), { seg: 14, n: 2.2, arc: [gap, TAU - gap], cap: 'none', wave: [7, 0.012] });
}

const swing = (x, y) => [B.head, B.hair, ramp(1.62, 1.42, y)];

export function hair(m, { style, color }, hat) {
  if (style === 'none' || hat === 2) return;
  const under = hat === 1, puff = under ? 0.012 : null;
  m.bone(B.head).paint(color, { rough: 0.55 });
  const tint = t => m.paint(t > 0 ? lighter(color, t) : darker(color, -t), { rough: 0.55 });
  STYLES[style]({ m, under, tint, crown: (o) => cap(m, { ...o, ...(under ? { puff: Math.min(puff, o.puff), top: puff, open: true } : null) }) });
}

const STYLES = {
  buzz: ({ crown }) => crown({ front: 1.678, side: 1.56, back: 1.44, puff: 0.013 }),
  crop({ m, under, tint, crown }) {
    crown({ front: 1.682, side: 1.55, back: 1.43, puff: 0.02, top: 0.034 });
    if (under) return;
    for (let i = 0; i < 7; i++) {
      const a = (i - 3) * 0.3, s = i % 2 ? 1 : -1;
      tint(i % 2 ? 0.07 : -0.04);
      lock(m, [[a * 0.7, 1.775, 0.03], [a * 0.95, 1.745, 0.048], [a + s * 0.12, 1.695 - (i % 3) * 0.008, 0.036]], [0.03, 0.036, 0], 0.02);
    }
  },
  sweep({ m, under, tint, crown }) {
    crown({ front: 1.68, side: 1.535, back: 1.42, puff: 0.022, top: 0.036 });
    if (under) { lock(m, [[-0.5, 1.69, 0.012], [0.1, 1.675, 0.02], [0.75, 1.62, 0.018]], [0.02, 0.03, 0], 0.014); return; }
    tint(0.06); lock(m, [[-0.75, 1.755, 0.03], [-0.1, 1.735, 0.055], [0.6, 1.69, 0.05], [1.15, 1.6, 0.026]], [0.03, 0.058, 0.055, 0], 0.026);
    tint(-0.05); lock(m, [[-0.7, 1.775, 0.034], [0.35, 1.765, 0.056], [1.1, 1.7, 0.044], [1.5, 1.6, 0.024]], [0.035, 0.06, 0.05, 0], 0.024);
    tint(0.03); lock(m, [[-0.8, 1.75, 0.028], [-1.1, 1.68, 0.036], [-1.35, 1.57, 0.02]], [0.04, 0.046, 0], 0.018);
  },
  bob({ m, under, tint, crown }) {
    crown({ front: 1.655, side: 1.5, back: 1.42, puff: 0.026, top: 0.032 });
    tint(-0.03); curtain(m, [[1.385, 0.02, 0.6], [1.392, 0.044, 0.9], [1.45, 0.056, 1], [1.54, 0.046, 1], [1.63, 0.03, 1]], 0.86);
    for (const a of under ? [] : [-0.52, -0.18, 0.18, 0.52]) { tint(a > 0 ? 0.07 : 0.02); lock(m, [[a * 0.8, 1.75, 0.034], [a, 1.69, 0.044], [a * 1.05, 1.628, 0.026]], [0.034, 0.04, 0.026], 0.018); }
  },
  long({ m, under, tint, crown }) {
    crown({ front: 1.675, side: 1.5, back: 1.42, puff: 0.026, top: 0.03 });
    const skin = (x, y) => y > 1.44 ? [B.head, B.hair, ramp(1.6, 1.45, y) * 0.5] : [B.hair, B.chest, ramp(1.42, 1.15, y) * 0.5];
    tint(-0.03);
    m.loft([[1.1, 0.12, 0.05, 0.16], [1.115, 0.15, 0.07, 0.182], [1.27, 0.176, 0.08, 0.196], [1.38, 0.198, 0.1, 0.206], [1.5, 0.214, 0.16, 0.216], [1.62, 0.208, 0.19, 0.212]], { seg: 14, n: 2.2, arc: [1.28, TAU - 1.28], cap: 'none', wave: [7, 0.022], skin });
    m.both(() => {
      tint(0.05); lock(m, under ? [[0.98, 1.66, 0.014], [1.12, 1.58, 0.026], [1.18, 1.45, 0.034], [1.12, 1.33, 0.07]] : [[0.12, 1.77, 0.03], [0.72, 1.7, 0.04], [1.12, 1.58, 0.032], [1.2, 1.45, 0.036], [1.14, 1.33, 0.07]], under ? [0.03, 0.042, 0.038, 0] : [0.03, 0.05, 0.044, 0.038, 0], 0.02);
    });
    if (!under) lock(m, [[-0.1, 1.775, 0.03], [-0.3, 1.74, 0.044], [-0.5, 1.67, 0.03]], [0.025, 0.04, 0], 0.018);
  },
  ponytail({ m, under, tint, crown }) {
    crown({ front: 1.675, side: 1.545, back: 1.44, puff: 0.017, top: 0.026 });
    const y = under ? 1.5 : 1.7, z = under ? 0.185 : 0.2;
    m.paint('#ff7a3d', { rough: 0.5 }).ball([0, y, z], [0.034, 0.034, 0.024], { seg: 6, rows: 3 });
    tint(0.04); m.tube([[0, y, z], [0, y + 0.03, z + 0.06], [0, y - 0.07, z + 0.115], [0, y - 0.22, z + 0.085], [0, y - 0.35, z + 0.05]], [0.02, [0.04, 0.046], [0.05, 0.066], [0.04, 0.052], 0], { seg: 7, side: [1, 0, 0], skin: (_, yy) => [B.head, B.hair, ramp(y + 0.02, y - 0.1, yy)] });
    if (under) return;
    m.both(s => { tint(s > 0 ? 0.08 : -0.03); lock(m, [[0.1 + s * 0.12, 1.775, 0.02], [0.6, 1.715, 0.034], [1.0, 1.6, 0.022], [1.08, 1.5, 0.018]], [0.025, 0.036, 0.022, 0], 0.014); });
  },
  bun({ m, under, tint, crown }) {
    crown({ front: 1.675, side: 1.545, back: 1.44, puff: 0.017, top: 0.026 });
    tint(0.05);
    if (under) { m.ball([0, 1.5, 0.215], [0.062, 0.055, 0.045], { seg: 8, rows: 4 }); return; }
    m.ball([0, 1.86, 0.055], [0.078, 0.064, 0.075], { seg: 9, rows: 5 });
    m.paint('#ffd27a', { rough: 0.45 }).loft([[1.8, 0.05, 0.05, 0.05, { z: 0.05 }], [1.815, 0.06, 0.06, 0.06, { z: 0.05 }], [1.83, 0.05, 0.05, 0.05, { z: 0.05 }]], { seg: 9, cap: 'none' });
    tint(-0.04); m.both(() => lock(m, [[1.15, 1.6, 0.012], [1.12, 1.52, 0.022], [1.05, 1.44, 0.014]], [0.012, 0.018, 0], 0.01));
  },
  puffs({ m, under, tint, crown }) {
    crown({ front: 1.675, side: 1.55, back: 1.44, puff: 0.015, top: 0.02 });
    const y = under ? 1.47 : 1.785;
    m.both(s => {
      m.paint('#ffd27a', { rough: 0.5 }).ball([under ? 0.17 : 0.125, y - 0.012, 0.06], [0.034, 0.034, 0.034], { seg: 6, rows: 3 });
      tint(s > 0 ? 0.05 : 0.01); m.ball([under ? 0.215 : 0.185, y + (under ? -0.03 : 0.055), 0.07], [0.1, 0.098, 0.1], { seg: 9, rows: 6 });
    });
  },
  afro({ m, under, tint, crown }) {
    crown({ front: 1.69, side: 1.5, back: 1.43, puff: 0.02 });
    tint(0.02);
    if (under) { m.both(() => m.ball([0.175, 1.52, 0.06], [0.075, 0.1, 0.12], { seg: 8, rows: 5 })); m.ball([0, 1.5, 0.15], [0.15, 0.1, 0.09], { seg: 9, rows: 5 }); return; }
    const r = rng(5), v0 = m.pos.length / 3;
    m.ball([0, 1.7, 0.045], [0.27, 0.238, 0.246], { seg: 16, rows: 10 });
    // Gentle lumps, and a hollow where the face looks out.
    for (let i = v0 * 3; i < m.pos.length; i += 3) {
      const k = 1 + (r() - 0.5) * 0.09, open = ramp(0.0, -0.16, m.pos[i + 2]) * ramp(1.72, 1.6, m.pos[i + 1]);
      m.pos[i] *= k; m.pos[i + 2] = mix(m.pos[i + 2] * k, 0.02, open); m.pos[i + 1] += open * 0.05;
    }
  },
  spikes({ m, under, tint, crown }) {
    crown({ front: 1.68, side: 1.55, back: 1.43, puff: 0.02, top: 0.026 });
    if (under) { for (const a of [-0.5, 0, 0.5]) lock(m, [[a, 1.69, 0.01], [a, 1.67, 0.034], [a * 1.2, 1.635, 0.03]], [0.03, 0.028, 0], 0.014); return; }
    const spike = (a, y, len, w, lean = 0) => { const p = onSkull(a, y, -0.02), d = [p[0], (p[1] - 1.6) * 1.25 + 0.05, p[2]], l = Math.hypot(...d); m.tube([p, p.map((v, i) => v + d[i] / l * len * 0.5 + (i === 2 ? lean * 0.3 : 0)), p.map((v, i) => v + d[i] / l * len + (i === 2 ? lean : 0))], [w * 1.35, w * 0.8, 0], { seg: 6, side: [0, 0, 1], cap: 'none' }); };
    [[0, 1.765, 0.15, 0.05, -0.05], [0.55, 1.75, 0.14, 0.05, -0.04], [-0.55, 1.75, 0.14, 0.05, -0.04], [1.25, 1.735, 0.14, 0.052, 0], [-1.25, 1.735, 0.14, 0.052, 0], [2.1, 1.74, 0.14, 0.055, 0.03], [-2.1, 1.74, 0.14, 0.055, 0.03], [3.14, 1.76, 0.15, 0.056, 0.02], [3.14, 1.67, 0.12, 0.055, 0.02], [2.45, 1.64, 0.12, 0.054, 0], [-2.45, 1.64, 0.12, 0.054, 0], [1.75, 1.63, 0.1, 0.05, 0], [-1.75, 1.63, 0.1, 0.05, 0], [3.14, 1.56, 0.1, 0.05, 0], [0, 1.79, 0.15, 0.056, 0.0]]
      .forEach((s, i) => { tint(i % 2 ? 0.08 : -0.02); spike(...s); });
  },
  mohawk({ m, under, tint, crown }) {
    tint(-0.2); crown({ front: 1.7, side: 1.58, back: 1.45, puff: 0.013 });
    if (under) return;
    // One crest from the forehead to the nape, its edge cut into points.
    const path = [0.42, 0.24, 0.06, -0.12, -0.3, -0.48, -0.66, -0.84, -1.02, -1.2, -1.38].map((a, i) => { const up = Math.PI / 2 + a, r = 0.2 + (i % 2 ? 0.045 : 0.03) + Math.sin(i / 10 * Math.PI) * 0.03; return [0, 1.6 + Math.sin(up) * r, Math.cos(up) * r]; });
    tint(0.04); m.tube(path, path.map((_, i) => [0.034, i === 0 || i === 10 ? 0.03 : i % 2 ? 0.1 : 0.085]), { seg: 6, out: [0, 1.6, 0] });
  },
  curls({ m, under, tint, crown }) {
    crown({ front: 1.68, side: 1.52, back: 1.42, puff: 0.026, top: 0.03 });
    const r = rng(11), spots = [[0.25, 1.725], [-0.3, 1.73], [0.8, 1.7], [-0.85, 1.695], [1.4, 1.64], [-1.4, 1.64], [0, 1.795], [2.0, 1.72], [-2.0, 1.72], [3.1, 1.74], [2.6, 1.6], [-2.6, 1.6], [1.75, 1.52], [-1.75, 1.52], [3.14, 1.49]];
    for (const [i, [a, y]] of spots.entries()) {
      if (under && y > 1.6) continue;
      const s = r.range(0.074, 0.09);
      tint(i % 3 === 0 ? 0.09 : i % 3 === 1 ? -0.03 : 0.03); m.ball(onSkull(a, y, 0.006), [s, s * 0.92, s], { seg: 7, rows: 4 });
    }
  },
  braids({ m, under, tint, crown }) {
    crown({ front: 1.69, side: 1.53, back: 1.44, puff: 0.016, top: 0.022 });
    m.both(() => {
      const pts = [], w = [];
      for (let i = 0; i < 8; i++) { pts.push([0.186 + (i > 5 ? -0.01 : 0), 1.49 - i * 0.044, mix(0.03, -0.105, ramp(0, 5, i))]); w.push(i === 7 ? 0.012 : i % 2 ? 0.024 : 0.037); }
      tint(0.03); m.tube(pts, w, { seg: 6, side: [0, 0, 1], skin: (_, y) => [B.head, B.chest, ramp(1.44, 1.28, y) * 0.75] });
      m.bone(B.chest).paint('#ff4f7b', { rough: 0.5 }).ball([0.178, 1.198, -0.105], [0.024, 0.015, 0.024], { seg: 6, rows: 3 }).bone(B.head);
      if (!under) { tint(-0.04); lock(m, [[0.05, 1.775, 0.018], [0.6, 1.715, 0.03], [1.2, 1.6, 0.02]], [0.03, 0.045, 0.02], 0.016); }
    });
  },
  locs({ m, under, tint, crown }) {
    crown({ front: 1.68, side: 1.53, back: 1.44, puff: 0.02, top: 0.03 });
    for (const [i, a] of [0.95, 1.4, 1.85, 2.3, 2.75, 3.2].entries()) {
      for (const s of i === 5 ? [1] : [1, -1]) {
        const p0 = onSkull(a * s, under ? 1.6 : 1.73, 0.022), p1 = onSkull(a * s, 1.56, 0.036), p2 = onSkull(a * s, 1.42, 0.05 + (a < 1.6 ? 0.02 : 0)), y = a < 1.2 ? 1.38 : a < 2 ? 1.32 : 1.27;
        tint((i + (s > 0 ? 1 : 0)) % 2 ? 0.08 : -0.04); m.tube([p0, p1, p2, [p2[0] * 1.03, y, p2[2] * 1.03]], [0.022, 0.027, 0.027, 0.015], { seg: 5, side: [0.3, 0, 1], skin: swing });
      }
    }
    if (!under) for (const a of [-0.45, 0.1, 0.5]) { tint(0.05); lock(m, [[a * 0.5, 1.785, 0.02], [a, 1.72, 0.045], [a * 1.25, 1.64, 0.034]], [0.024, 0.027, 0.014], 0.022); }
  },
  quiff({ m, under, tint, crown }) {
    tint(-0.14); crown({ front: 1.685, side: 1.555, back: 1.435, puff: 0.013, top: 0.018 });
    if (under) return;
    // Five broad strands that rise from the hairline, roll over and lie down on the crown.
    m.ball([0, 1.775, -0.04], [0.13, 0.07, 0.15], { seg: 10, rows: 4 });
    for (const [x, high, t] of [[-0.118, 0, -0.05], [0.118, -0.006, 0.02], [-0.062, 0.022, 0.1], [0.062, 0.018, 0.05], [0, 0.034, 0.14]]) {
      const [, f] = skullAt(1.7), z = -f + x * x * 3.4;
      tint(t); m.tube([[x * 0.92, 1.7, z + 0.02], [x * 1.04, 1.775 + high, z - 0.03], [x * 1.08, 1.848 + high, z + 0.035], [x * 1.02, 1.862 + high * 0.8, z + 0.14], [x * 0.8, 1.815, 0.07]], [[0.034, 0.02], [0.044, 0.034], [0.048, 0.036], [0.044, 0.03], 0], { seg: 6, out: [x * 0.6, 1.7, 0.02], ao: [0.6, 0.95, 1, 0.95, 0.7] });
    }
  },
};

export function beard(m, style, color) {
  if (style === 'none' || style === 'stubble') return;                     // stubble is painted by the face shader
  m.bone(B.head).paint(color, { rough: 0.6 });
  if (style !== 'goatee') m.both(() => m.tube([[-0.002, 1.482, -0.196], [0.032, 1.477, -0.19], [0.066, 1.456, -0.17]], [[0.014, 0.014], [0.016, 0.014], 0], { seg: 5 }));
  if (style === 'goatee') m.ball([0, 1.378, -0.13], [0.046, 0.046, 0.04], { seg: 7, rows: 4 });
  if (style !== 'full') return;
  const y = [1.5, 1.43, 1.372, 1.33];
  m.tube([-1.45, -0.95, -0.45, 0, 0.45, 0.95, 1.45].map((a, i) => { const e = Math.abs(i - 3), p = onSkull(a, [y[2], 1.378, 1.41, 1.52][e], 0.006); return p; }), [[0.012, 0.01], [0.034, 0.02], [0.046, 0.028], [0.052, 0.034], [0.046, 0.028], [0.034, 0.02], [0.012, 0.01]], { seg: 6, side: [0, 1, 0] });
}

/** Radii of a ring around the skull, `off` metres above the skin. */
export const around = (y, off) => skullAt(y).map(v => v + off);
/** Crown of a soft hat that follows the skull from y up. high: metres added on top. */
export const crownOf = (m, y, off, high = 0, seg = 14) => m.loft([
  [y - 0.004, ...around(y, off - 0.012), { ao: 0.5 }], [y, ...around(y, off)], [mix(y, 1.75, 0.55), ...around(mix(y, 1.75, 0.55), off + 0.004)],
  [1.752 + high * 0.6, ...around(1.735, off + 0.004)], [1.79 + high, ...around(1.765, off)], [1.815 + high, 0, 0],
], { seg, n: 2.2, cap: 'none' });

export function hat(m, { style, color, color2 }) {
  if (style === 'none' || style === 'worn') return;
  m.bone(B.head);
  const cloth = { rough: 0.9 }, at = around, dome = (y, off, high) => crownOf(m, y, off, high);
  switch (style) {
    case 'cap':
      m.paint(color, cloth); dome(1.655, 0.024, 0.012);
      m.paint(color2, cloth).tube([[0, 1.668, -0.16], [0, 1.672, -0.25], [0, 1.655, -0.325]], [[0.155, 0.012], [0.142, 0.01], [0.085, 0.006]], { seg: 8, side: [0, 1, 0] });
      m.ball([0, 1.83, 0], [0.018, 0.01, 0.018], { seg: 6, rows: 2 });
      break;
    case 'beanie':
      m.paint(color, cloth); dome(1.69, 0.024, 0.05);
      m.paint(color2, cloth).loft([[1.64, ...at(1.64, 0.014), { ao: 0.6 }], [1.646, ...at(1.646, 0.036)], [1.7, ...at(1.7, 0.036)], [1.708, ...at(1.708, 0.018)]], { seg: 16, cap: 'none', wave: [16, 0.012] });
      m.ball([0, 1.885, 0], [0.042, 0.04, 0.042], { seg: 8, rows: 4 });
      break;
    case 'bucket':
      m.paint(color, cloth).loft([[1.612, 0.275, 0.275, 0.285], [1.622, 0.277, 0.277, 0.287], [1.68, 0.208, 0.2, 0.21, { c: color2 }], [1.71, 0.204, 0.196, 0.205, { c: color }], [1.8, 0.178, 0.172, 0.18], [1.826, 0.15, 0.145, 0.152], [1.832, 0, 0]], { seg: 16, cap: 'none' });
      m.paint(darker(color, 0.35), cloth).loft([[1.613, 0.272, 0.272, 0.282], [1.68, 0.19, 0.184, 0.192]].reverse(), { seg: 16, cap: 'none' });
      break;
    case 'top':
      m.paint(color, { rough: 0.5 }).loft([[1.68, 0.18, 0.175, 0.182, { ao: 0.5 }], [1.682, 0.285, 0.29, 0.3, { ao: 0.6 }], [1.694, 0.285, 0.29, 0.3], [1.698, 0.192, 0.187, 0.194, { hard: true, c: color2 }], [1.745, 0.187, 0.182, 0.19, { c: color }], [1.96, 0.2, 0.195, 0.203], [1.972, 0.192, 0.187, 0.194], [1.966, 0, 0]], { seg: 16, cap: 'none', n: 2 });
      break;
    case 'wide':
      m.paint(color, cloth).loft([[1.676, 0.18, 0.175, 0.182, { ao: 0.5 }], [1.684, 0.36, 0.36, 0.37, { ao: 0.6 }], [1.696, 0.36, 0.36, 0.37], [1.694, 0.196, 0.19, 0.198, { hard: true, c: color2 }], [1.735, 0.19, 0.184, 0.192, { c: color }], [1.82, 0.165, 0.15, 0.165], [1.85, 0.12, 0.1, 0.12], [1.832, 0, 0]], { seg: 18, cap: 'none', n: 2 });
      break;
    case 'beret':
      m.place([0.03, 1.715, 0.01], [0.12, 0, -0.2], 1, () => {
        m.paint(color, cloth).loft([[-0.02, 0.17, 0.165, 0.17, { ao: 0.6 }], [0.0, 0.196, 0.19, 0.198], [0.045, 0.232, 0.222, 0.232], [0.085, 0.2, 0.19, 0.2], [0.108, 0.1, 0.1, 0.1], [0.112, 0, 0]], { seg: 14, cap: 'none', n: 2 });
        m.tube([[0, 0.105, 0], [0.004, 0.14, 0.004]], [0.01, 0.008], { seg: 5, side: [0, 0, 1] });
      });
      break;
    case 'phones':
      m.paint(color, { rough: 0.45 }).tube([[-0.205, 1.6, 0.01], [-0.19, 1.74, 0.01], [-0.11, 1.832, 0.01], [0, 1.858, 0.01], [0.11, 1.832, 0.01], [0.19, 1.74, 0.01], [0.205, 1.6, 0.01]], Array(7).fill([0.026, 0.014]), { seg: 6, out: [0, 1.6, 0.01] });
      m.both(() => {
        m.paint(color, { rough: 0.45 }).disc([0.215, 1.548, 0.01], 0.07, 0.05, { seg: 12, turn: [0, Math.PI / 2, 0] });
        m.paint(color2, { rough: 0.4, glow: 0.5 }).disc([0.243, 1.548, 0.01], 0.04, 0.014, { seg: 10, turn: [0, Math.PI / 2, 0] });
      });
      break;
    case 'crown':
      m.paint(color, { rough: 0.45, metal: 0.25 }).loft([[1.71, ...at(1.69, 0.024)], [1.77, ...at(1.69, 0.034)]], { seg: 14, cap: 'none', n: 2.1 });
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * TAU, x = Math.sin(a) * 0.206, z = -Math.cos(a) * 0.204;
        m.paint(color, { rough: 0.45, metal: 0.25 }).tube([[x, 1.762, z], [x * 1.05, 1.862, z * 1.05]], [[0.088, 0.005], [0.004, 0.004]], { seg: 4, out: [0, 1.8, 0] });
        m.paint(color2, { rough: 0.3, glow: 0.35 }).ball([x * 1.05, 1.866, z * 1.05], [0.015, 0.015, 0.015], { seg: 5, rows: 3 });
      }
      break;
    case 'helmet':
      m.paint(color, { rough: 0.55 }); dome(1.68, 0.03, 0.012);
      m.loft([[1.42, ...at(1.44, 0.014), { ao: 0.6 }], [1.44, ...at(1.46, 0.03)], [1.6, ...at(1.6, 0.03)], [1.7, ...at(1.7, 0.03)]], { seg: 14, arc: [1.02, TAU - 1.02], cap: 'none' });
      m.paint(color2, { rough: 0.7 }).both(() => m.disc([0.222, 1.54, 0.01], 0.052, 0.022, { seg: 10, turn: [0, Math.PI / 2, 0] }));
      m.tube([-1.7, -1, -0.5, 0, 0.5, 1, 1.7].map(a => onSkull(a, 1.715, 0.034)), Array(7).fill([0.012, 0.007]), { seg: 4, side: [0, 1, 0] });
      m.both(() => m.place([0.07, 1.73, -0.2], [-0.42, -0.3, 0], 1, () => {
        m.paint(color2, { rough: 0.35, metal: 0.6 }).disc([0, 0, 0], 0.054, 0.03, { seg: 10 });
        m.paint('#24304a', { rough: 0.08, metal: 0.5 }).disc([0, 0, -0.014], 0.041, 0.014, { seg: 10 });
      }));
      break;
    case 'hard':
      m.paint(color, { rough: 0.35 }).loft([[1.682, 0.18, 0.175, 0.182, { ao: 0.5 }], [1.684, 0.23, 0.275, 0.24], [1.698, 0.228, 0.27, 0.238], [1.702, 0.21, 0.204, 0.212], [1.77, 0.196, 0.19, 0.198], [1.835, 0.135, 0.13, 0.136], [1.86, 0, 0]], { seg: 16, cap: 'none', n: 2 });
      m.tube([[0, 1.71, -0.212], [0, 1.8, -0.182], [0, 1.868, -0.07], [0, 1.868, 0.07], [0, 1.8, 0.188], [0, 1.71, 0.22]], Array(6).fill([0.03, 0.014]), { seg: 5, out: [0, 1.6, 0] });
      m.paint(color2, { rough: 0.3, glow: 0.8 }).disc([0, 1.75, -0.222], 0.032, 0.03, { seg: 10 });
      break;
    default: // headband
      m.paint(color, cloth).loft([[1.668, ...at(1.668, 0.012)], [1.672, ...at(1.672, 0.03)], [1.708, ...at(1.7, 0.034)], [1.712, ...at(1.7, 0.012)]], { seg: 16, cap: 'none', n: 2.3 });
      m.paint(darker(color, 0.15), cloth).tube([[0.02, 1.69, 0.21], [0.05, 1.6, 0.25], [0.07, 1.5, 0.24]], [[0.018, 0.008], [0.026, 0.007], [0.02, 0.006]], { seg: 4, skin: swing });
      m.tube([[-0.02, 1.69, 0.21], [-0.05, 1.62, 0.25], [-0.045, 1.54, 0.25]], [[0.018, 0.008], [0.026, 0.007], [0.02, 0.006]], { seg: 4, skin: swing });
  }
}
