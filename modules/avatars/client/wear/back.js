// Five things for the back. They hang from two straps on the chest bone; z is where the clothes behind end.

import { coarse } from './body.js';

const TAU = Math.PI * 2;
const cloth = { rough: 0.85 }, brass = { rough: 0.3, metal: 0.65 }, lit = { rough: 0.4, glow: 1 };
const behind = ({ torsoAt, b, bulk }) => torsoAt(b, 1.12)[2] + 0.012 + bulk;
const round = (r, n) => Array.from({ length: n }, (_, i) => [Math.sin(i / n * TAU) * r, Math.cos(i / n * TAU) * r]);

export const BACK = {
  'ticket-roll': {
    slot: 'back',
    build(m, { c }, kit) {
      const { B, b, bulk, straps, darker } = kit, z = behind(kit), r = 0.165, at = z + r + 0.012;
      m.bone(B.chest);
      straps(m, { color: c[0], b, bulk, z });
      m.place([0, 1.08, at], [0, 0, Math.PI / 2], 1, () => {
        m.paint(c[1], { rough: 0.9 }).loft([[-0.1, r], [0.1, r]].map(([y, q]) => [y, q, q, q]), { seg: 16, n: 2, cap: 'none' });
        for (const s of [-1, 1]) m.paint(c[0], { rough: 0.5 }).loft([[s * 0.1, r + 0.022], [s * 0.118, r + 0.022]].sort((p, q) => p[0] - q[0]).map(([y, q]) => [y, q, q, q]), { seg: 16, n: 2, flat: true });
      });
      m.both(() => m.paint(c[2], { rough: 0.6 }).disc([0.12, 1.08, at], 0.05, 0.014, { seg: 9, turn: [0, Math.PI / 2, 0] }));
      // Tickets hang from the roll, perforated every ten centimetres, and trail when their owner runs.
      const skin = (_, y) => [B.cape, B.chest, Math.max(0, 1.05 - y) * 1.1], rows = [], colors = [];
      const out = at + r + 0.006;
      for (const [y, color] of [[1.1, c[1]], [0.98, c[2]], [0.968, c[1]], [0.86, c[2]], [0.848, c[1]], [0.74, c[2]], [0.728, c[1]], [0.63, c[1]]]) { rows.push([-0.085, 0, 0.085].map(x => [x, y, out - (y > 1.05 ? 0 : (1.05 - y) * 0.06)])); colors.push(color); }
      m.paint(c[1], { rough: 0.9 }).sheet(rows, { colors, skin });
      m.paint(darker(c[1], 0.45), { rough: 0.9 });
      for (const y of [1.03, 0.914, 0.794, 0.68]) m.sheet([[[-0.05, y - 0.013, out + 0.004 - Math.max(0, 1.05 - y) * 0.06], [0.05, y - 0.013, out + 0.004 - Math.max(0, 1.05 - y) * 0.06]], [[-0.05, y + 0.013, out + 0.004 - Math.max(0, 1.05 - y) * 0.06], [0.05, y + 0.013, out + 0.004 - Math.max(0, 1.05 - y) * 0.06]]], { skin });
    },
  },

  'lamp-ladder': {
    slot: 'back',
    build(m, { c }, kit) {
      const { B, b, bulk, straps, darker } = kit, z = behind(kit) + 0.05;
      m.bone(B.chest);
      straps(m, { color: c[1], b, bulk, z: z - 0.05 });
      m.paint(c[1], cloth).block([0, 0.98, z - 0.045], [0.13, 0.15, 0.04], 0.012);
      // Carried slantwise, so that it passes the head on the right.
      m.place([-0.02, 1.06, z], [0.16, 0, -0.8], 1, () => {
        const low = -0.36, high = 0.84;
        for (const x of [-0.088, 0.088]) {
          m.paint(c[0], { rough: 0.8 }).tube([[x, low, 0], [x, high, 0]], [[0.018, 0.015], [0.016, 0.014]], { seg: 4, cap: 'none' });
          m.paint(c[1], { rough: 0.4, metal: 0.4 }).tube([[x, low - 0.012, 0], [x, low + 0.05, 0]], [[0.023, 0.02], [0.023, 0.02]], { seg: 4 }).tube([[x, high - 0.03, 0], [x, high + 0.03, 0], [x, high + 0.055, -0.035], [x, high + 0.02, -0.06]], [0.018, 0.015, 0.014, 0.011], { seg: 4 });
        }
        m.paint(darker(c[0], 0.14), { rough: 0.8 });
        for (let i = 0; i < 6; i++) m.tube([[-0.088, low + 0.13 + i * 0.19, 0], [0.088, low + 0.13 + i * 0.19, 0]], [[0.013, 0.013], [0.013, 0.013]], { seg: 4, side: [0, 0, 1], cap: 'none' });
      });
      // A small lamp hangs from the low end.
      m.paint(c[1], { rough: 0.4, metal: 0.4 }).loft([[0.862, 0.012], [0.852, 0.04], [0.836, 0.042]].reverse().map(([y, r]) => [y, r, r, r, { x: -0.2, z: z + 0.045 }]), { seg: 7, n: 2 }).loft([[0.74, 0.036], [0.752, 0.038]].map(([y, r]) => [y, r, r, r, { x: -0.2, z: z + 0.045 }]), { seg: 7, n: 2 });
      m.paint(c[2], lit).ball([-0.2, 0.794, z + 0.045], [0.034, 0.044, 0.034], { seg: 7, rows: 4 });
    },
  },

  'plush-moth': {
    slot: 'back',
    build(m, { c }, kit) {
      const { B, b, bulk, straps, darker, lighter } = kit, z = behind(kit) + 0.075, plush = { rough: 1 };
      m.bone(B.chest);
      straps(m, { color: darker(c[2], 0.2), b, bulk, z: z - 0.075 });
      m.paint(c[0], plush).ball([0, 1.0, z], [0.082, 0.13, 0.078], { seg: 9, rows: 5 });
      m.paint(lighter(c[0], 0.35), plush).loft([[1.1, 0.06], [1.12, 0.098], [1.15, 0.096], [1.17, 0.056]].map(([y, r]) => [y, r, r * 0.9, r * 0.9, { z }]), { seg: 10, n: 2, cap: 'none' });
      m.paint(c[0], plush).ball([0, 1.215, z + 0.004], [0.08, 0.072, 0.074], { seg: 9, rows: 5 });
      m.both(() => {
        m.paint('#14121c', { rough: 0.15 }).ball([0.036, 1.222, z + 0.066], [0.02, 0.024, 0.016], { seg: 6, rows: 3 });
        m.paint(c[2], plush).tube([[0.024, 1.27, z], [0.05, 1.33, z + 0.015], [0.1, 1.365, z + 0.03]], [0.008, [0.02, 0.008], [0.026, 0.006]], { seg: 4 });
        // Stuffed wings, a large one above and a small one below, with an eye on each.
        m.place([0.05, 1.1, z + 0.012], [0, -0.42, 0], 1, () => {
          m.paint(c[1], plush).tube([[0, 0, 0], [0.1, 0.05, 0], [0.22, 0.085, 0], [0.315, 0.1, 0]], [[0.03, 0.02], [0.092, 0.026], [0.11, 0.024], [0.05, 0.014]], { seg: 7, side: [0, 0, 1] });
          m.tube([[0, -0.04, -0.012], [0.08, -0.105, -0.012], [0.17, -0.165, -0.012], [0.225, -0.2, -0.012]], [[0.03, 0.016], [0.07, 0.022], [0.075, 0.02], [0.034, 0.012]], { seg: 7, side: [0, 0, 1] });
          m.paint(c[2], plush).sign(round(0.047, 10), (u, v) => [0.2 + u, 0.08 + v, 0.03]).sign(round(0.03, 8), (u, v) => [0.15 + u, -0.15 + v, 0.014]);
          m.paint(c[0], plush).sign(round(0.021, 8), (u, v) => [0.2 + u, 0.08 + v, 0.034]);
        });
      });
    },
  },

  'here-sign': {
    slot: 'back', top: 0.6,
    build(m, { c }, kit) {
      const { B, b, bulk, straps, lighter } = kit, z = behind(kit), y0 = 2.1, steel = { rough: 0.4, metal: 0.4 };
      m.bone(B.chest);
      straps(m, { color: c[0], b, bulk, z });
      m.paint(c[0], steel).block([0, 0.98, z + 0.03], [0.14, 0.22, 0.06], 0.016);
      m.tube([[0, 1.05, z + 0.045], [0, 1.4, z + 0.16], [0, 1.9, z + 0.19], [0, 2.28, z + 0.13], [0, 2.38, 0.03]], [0.026, 0.023, 0.021, 0.021, 0.021], { seg: 5, side: [1, 0, 0] });
      // The arrow points straight down at whoever carries it. Outline of its right half, from the tip up.
      const half = [[0, 0], [0.205, 0.185], [0.095, 0.185], [0.095, 0.4]], line = [...half, ...half.slice(1).reverse().map(([x, y]) => [-x, y])];
      const grow = k => line.map(([x, y]) => [x * k, 0.21 + (y - 0.21) * k]);
      for (const [s, front] of [[-1, -0.028], [1, 0.028]]) {
        m.paint(c[0], steel).sign(grow(1.16), (u, v) => [u, y0 + v, front]);
        m.paint(c[1], { rough: 0.5, glow: 0.8 }).sign(grow(0.86), (u, v) => [u, y0 + v, front + s * 0.004]);
      }
      const rim = grow(1.16);
      m.paint(lighter(c[0], 0.1), steel).sheet([-0.028, 0.028].map(q => [...rim, rim[0]].map(([x, y]) => [x, y0 + y, q])));
      m.paint(c[2], lit);
      const edge = grow(1.02);
      for (let i = 0; i < edge.length; i++) {
        const p = edge[i], q = edge[(i + 1) % edge.length], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / (coarse(m) ? 0.11 : 0.075)));
        for (let k = 0; k < n; k++) for (const s of [-1, 1]) m.bead([p[0] + (q[0] - p[0]) * k / n, y0 + p[1] + (q[1] - p[1]) * k / n, s * 0.032], 0.019, [0, 0, s]);
      }
    },
  },

  'neon-wings': {
    slot: 'back',
    build(m, { c }, kit) {
      const { B, b, bulk, straps } = kit, z = behind(kit), neon = { rough: 0.35, glow: 1 };
      m.bone(B.chest);
      straps(m, { color: c[0], b, bulk, z });
      m.paint(c[0], { rough: 0.35, metal: 0.4 }).block([0, 1.0, z + 0.028], [0.15, 0.24, 0.056], 0.016);
      m.paint(c[2], neon).disc([0, 1.12, z + 0.06], 0.026, 0.01, { seg: 8 });
      m.both(() => m.place([0.05, 1.13, z + 0.045], [0, -0.42, 0], 1, () => {
        const bend = (r, list) => m.tube(list.map(([x, y]) => [x * 1.24, y * 1.34, 0.03 + x * x * 0.14]), Array(list.length).fill(r), { seg: 4, side: [0, 0, 1], cap: 'none' });
        // One long tube bent into the outline of a wing with four feathers, a second one inside it.
        m.paint(c[1], neon); bend(0.0155, coarse(m) ? [[0, 0.02], [0.18, 0.265], [0.5, 0.325], [0.44, 0.215], [0.46, 0.14], [0.36, 0.09], [0.36, 0.01], [0.25, -0.02], [0.22, -0.11], [0.03, -0.05], [0, 0.02]] : [[0, 0.02], [0.08, 0.16], [0.2, 0.275], [0.36, 0.33], [0.5, 0.325], [0.53, 0.29], [0.44, 0.215], [0.47, 0.16], [0.45, 0.13], [0.36, 0.09], [0.375, 0.03], [0.35, 0.0], [0.25, -0.02], [0.245, -0.085], [0.21, -0.115], [0.12, -0.105], [0.03, -0.05], [0, 0.02]]);
        m.paint(c[2], neon); bend(0.0125, [[0.055, 0.03], [0.17, 0.19], [0.37, 0.277]]); bend(0.0125, [[0.075, 0.0], [0.17, 0.095], [0.33, 0.15]]); bend(0.0125, [[0.085, -0.04], [0.17, 0.01], [0.25, 0.035]]);
        if (coarse(m)) return;
        m.paint(c[0], { rough: 0.4, metal: 0.5 });                                               // the brackets that hold the glass
        m.tube([[-0.02, 0.03, 0.01], [0.13, 0.1, 0.02], [0.28, 0.2, 0.026]], [0.012, 0.01, 0.008], { seg: 3, side: [0, 0, 1], cap: 'none' }).tube([[-0.02, -0.03, 0.01], [0.13, 0.0, 0.02], [0.24, 0.03, 0.026]], [0.012, 0.01, 0.008], { seg: 3, side: [0, 0, 1], cap: 'none' });
      }));
    },
  },
};
