// Tops, outer layers and hands. shirt(x, y, off) of the kit lies on the top, onShell on a coat, behind on the back.
import { coil } from './head.js';

const TAU = Math.PI * 2;
const cloth = { rough: 0.88 }, brass = { rough: 0.3, metal: 0.65 }, lit = { rough: 0.4, glow: 1 }, print = { rough: 0.7 };

const round = (r, n, squash = 1) => Array.from({ length: n }, (_, i) => [Math.sin(i / n * TAU) * r, Math.cos(i / n * TAU) * r * squash]);
/** True when the figure wears so much that every shape has to do with fewer corners. */
export const coarse = m => m.detail < 0.6;
/** Where paint has landed: a blob that has started to run, and two drops next to it. Every seed gives its own. */
export function splash(m, r, seed, on, skin) {
  const blob = (u, v, q, n, run) => m.sign(Array.from({ length: n }, (_, i) => { const a = i / n * TAU, k = q * (1 + 0.16 * Math.sin(seed * 5 + i * 2.1)), low = i === n / 2 ? run : 1; return [u + Math.sin(a) * k, v + Math.cos(a) * k * low]; }), on, { skin });
  blob(0, 0, r, 10, 2.1);
  if (coarse(m)) return;
  blob(r * 1.5 * Math.sign(Math.sin(seed)), r * 0.7, r * 0.3, 5, 1);
  blob(-r * 1.25 * Math.sign(Math.sin(seed)), -r * 0.9, r * 0.22, 5, 1);
}
/** Behind a coat nothing may stick out of the shirt. An open cloak hides nothing in front. */
const buried = ({ covered, recipe }) => covered && recipe.outer.style !== 'cloak';

export const TOPS = {
  'bulb-tee': {
    slot: 'top', base: 'tee',
    build(m, { c }, { shirt, torsoSkin: skin, ...kit }) {
      const off = buried(kit) ? 0.003 : 0.007, on = y0 => (u, v) => shirt(u, y0 + v, off);
      m.paint(c[1], { rough: 0.5, glow: 0.45 }).sign([[0.026, -0.078], [0.03, -0.05], [0.056, -0.026], [0.068, 0.008], [0.058, 0.042], [0.03, 0.064], [0, 0.07], [-0.03, 0.064], [-0.058, 0.042], [-0.068, 0.008], [-0.056, -0.026], [-0.03, -0.05], [-0.026, -0.078]], on(1.13), { skin });
      m.paint(c[2], print).sign([[0.028, -0.016], [0.028, 0.016], [-0.028, 0.016], [-0.028, -0.016]], on(1.03), { skin }).sign([[0.018, -0.008], [0.022, 0.008], [-0.022, 0.008], [-0.018, -0.008]], on(1.0), { skin });
      m.paint(c[1], { rough: 0.5, glow: 0.45 });
      for (const a of [-1.45, -0.85, 0.85, 1.45]) {                                              // four short rays
        const s = Math.sin(a), k = Math.cos(a);
        m.sign([[s * 0.09 - k * 0.008, k * 0.09 + s * 0.008], [s * 0.125 - k * 0.006, k * 0.125 + s * 0.006], [s * 0.125 + k * 0.006, k * 0.125 - s * 0.006], [s * 0.09 + k * 0.008, k * 0.09 - s * 0.008]], on(1.138), { skin });
      }
    },
  },

  'arrow-tee': {
    slot: 'top', base: 'tee',
    build(m, { c }, { shirt, torsoSkin: skin, ...kit }) {
      const off = buried(kit) ? 0.003 : 0.007;
      const strip = list => m.sheet(list.map(([u, h]) => [-h, 0, h].map(v => shirt(u, 1.1 + v, off))), { skin });
      m.paint(c[1], print);
      strip([[-0.158, 0], [-0.13, 0.026], [-0.1, 0.053], [-0.07, 0.08], [-0.048, 0.1]]);
      strip([[-0.05, 0.042], [-0.015, 0.042], [0.02, 0.042], [0.06, 0.042], [0.1, 0.042], [0.135, 0.042]]);
    },
  },

  'relay-shirt': {
    slot: 'top', base: 'shirt',
    build(m, { c }, { b, onTorso, shirt, darker, torsoSkin: skin, ...kit }) {
      const hidden = buried(kit), ring = (y, off) => Array.from({ length: 17 }, (_, i) => onTorso(b, i / 16 * TAU, y, off)), puff = hidden ? 0.017 : 0.021;
      m.paint(c[2], cloth).sheet([ring(0.985, puff), ring(1.05, puff)], { skin });
      m.paint(c[1], { rough: 0.8 }).sign(round(0.056, 12, 0.58), (u, v) => shirt(-0.092 + u, 1.142 + v, hidden ? 0.004 : 0.009), { skin });
      m.paint(darker(c[2], 0.2), print).sheet([0.034, 0.012, -0.012, -0.034].map((u, i) => [shirt(-0.092 + u, 1.146 - (i % 2) * 0.012, 0.012), shirt(-0.092 + u, 1.138 - (i % 2) * 0.012, 0.012)]), { skin });
      if (!hidden) m.paint(darker(c[0], 0.22), cloth).sheet([[shirt(0.06, 1.1, 0.01), shirt(0.128, 1.1, 0.01)], [shirt(0.06, 1.16, 0.01), shirt(0.128, 1.16, 0.01)]], { skin });
    },
  },

  'checker-knit': {
    slot: 'top', base: 'sweater',
    build(m, { c }, { b, onTorso, torsoSkin: skin, ...kit }) {
      const off = buried(kit) ? 0.0215 : 0.027, n = 16, at = (i, y) => onTorso(b, i / n * TAU, y, off);
      m.paint(c[1], { rough: 0.95 });
      for (let i = 0; i < n; i++) { const y = i % 2 ? 1.0 : 1.075; m.sheet([[at(i, y), at(i + 1, y)], [at(i, y + 0.075), at(i + 1, y + 0.075)]], { skin }); }
    },
  },

  'usher-waistcoat': {
    slot: 'top', base: 'shirt', dye: [1, 0],
    build(m, { c }, { b, onTorso, shirt, ramp, mix, torsoSkin: skin, ...kit }) {
      const off = buried(kit) ? 0.018 : 0.027, n = 14;
      const row = y => { const gap = 0.02 + ramp(1.07, 1.28, y) * 0.66; return Array.from({ length: n + 1 }, (_, i) => onTorso(b, mix(gap, TAU - gap, i / n), y, off)); };
      m.paint(c[0], { rough: 0.6 }).sheet([0.845, 0.955, 1.06, 1.16, 1.235, 1.3].map(row), { skin });
      m.paint(c[2], brass);
      for (const x of [-0.048, 0.048]) for (const y of [0.91, 0.985, 1.06]) m.bead(shirt(x, y, off - 0.012), 0.0165, [x, 0, -0.14], skin);
    },
  },

  'neon-hoodie': {
    slot: 'top', base: 'hoodie',
    build(m, { c }, { b, onTorso, torsoSkin: skin, ...kit }) {
      const inside = buried(kit), n = 20, off = inside ? 0.024 : 0.034;
      // One bolt that runs around the chest and never finds its way out.
      m.paint(c[2], lit).tube(Array.from({ length: n + 1 }, (_, i) => onTorso(b, i / n * TAU, 1.09 + (i % n === 0 ? 0 : i % 2 ? 0.05 : -0.05), off)), Array(n + 1).fill(inside ? [0.012, 0.003] : 0.011), { seg: 4, out: [0, 1.09, 0], cap: 'none', skin });
    },
  },

  'jukebox-jumper': {
    slot: 'top', base: 'sweater',
    build(m, { c }, { shirt, darker, torsoSkin: skin, ...kit }) {
      const inside = buried(kit), off = inside ? 0 : 0.008;
      const arch = (r, color) => m.paint(color, lit).tube([[-r, 0.93], ...Array.from({ length: 9 }, (_, i) => { const a = (i / 8 - 0.5) * Math.PI; return [Math.sin(a) * r, 1.07 + Math.cos(a) * r * 1.02]; }), [r, 0.93]].map(([x, y]) => shirt(x, y, off)), Array(11).fill(inside ? [0.011, 0.003] : [0.0125, 0.01]), { seg: 4, out: [0, 1.05, 0.3], skin });
      arch(0.122, c[1]); arch(0.092, c[2]); arch(0.062, c[1]);
      m.paint(darker(c[0], 0.45), { rough: 0.5 }).sign([[-0.046, -0.07], [-0.046, 0.05], [-0.03, 0.078], [0, 0.09], [0.03, 0.078], [0.046, 0.05], [0.046, -0.07]], (u, v) => shirt(u, 1.02 + v, off * 0.6), { skin });
      m.paint(c[2], lit);
      for (const y of [0.972, 1.012, 1.052]) m.sheet([[shirt(-0.034, y, off * 0.6 + 0.004), shirt(0.034, y, off * 0.6 + 0.004)], [shirt(-0.034, y + 0.013, off * 0.6 + 0.004), shirt(0.034, y + 0.013, off * 0.6 + 0.004)]], { skin });
    },
  },
};

export const OUTERS = {
  'tram-coat': {
    slot: 'outer', base: 'coat', sleeves: { to: 0.79, puff: 0.024, trim: 1 },
    build(m, { c }, { B, b, COAT, onShell, coatSkin: skin }) {
      m.paint(c[2], brass);
      for (const y of [0.76, 0.87, 1.03, 1.13]) for (const s of [-1, 1]) { const p = onShell(b, COAT, s * (0.62 - (y - 0.76) * 0.2), y, 0.006); m.bead(p, 0.025, [p[0], 0, p[2]], skin); }
      const k = b.shoulder / 0.196;
      m.bone(B.chest).both(() => m.paint(c[1], { rough: 0.7 }).tube([[0.1, 1.312, 0], [0.17 * k, 1.3, 0], [0.225 * k, 1.272, 0]], [[0.03, 0.011], [0.04, 0.012], [0.038, 0.01]], { seg: 6, side: [0, 1, 0] }));
    },
  },

  'paint-smock': {
    slot: 'outer', base: 'worn', closed: true, flare: 0.1, bulk: 0.03, sleeves: { to: 0.88, puff: 0.032 },
    build(m, { c }, { b, shell, onShell, coatSkin: skin, darker }) {
      const cut = { puff: 0.03, flare: 0.26 };
      shell(m, b, { ...cut, low: 0.6, gap: 0.012, color: c[0], trim: darker(c[0], 0.12), extra: [{ y: 0.6, c: darker(c[0], 0.14) }, { y: 0.63, c: c[0] }, { y: 0.74 }], seg: 16 });
      m.paint(darker(c[0], 0.08), cloth).loft([[1.296, 0.1, 0.092, 0.098], [1.335, 0.098, 0.09, 0.096], [1.33, 0.078, 0.072, 0.078, { ao: 0.5 }]], { seg: 10, cap: 'none', skin });
      const spot = (a, y, r, seed, color) => splash(m.paint(color, { rough: 0.35 }), r * 0.72, seed, (u, v) => onShell(b, cut, a + u / 0.19, y + v, 0.012), skin);
      spot(0.42, 1.12, 0.062, 1, c[1]); spot(-0.5, 0.93, 0.07, 2, c[2]); spot(-0.32, 1.17, 0.034, 3, c[1]); spot(0.62, 0.8, 0.048, 4, c[2]); spot(-0.15, 0.72, 0.04, 5, c[1]);
      spot(2.7, 1.08, 0.07, 6, c[1]); spot(3.6, 0.88, 0.075, 7, c[2]);
      if (coarse(m)) return;
      spot(2.5, 0.76, 0.045, 8, c[2]); spot(1.6, 0.72, 0.05, 9, c[1]); spot(4.6, 0.8, 0.05, 10, c[1]);
    },
  },

  'canal-cape': {
    slot: 'outer', base: 'poncho',
    build(m, { c }, { B, b, torsoAt, ramp, darker }) {
      // A line of water goes round the cape, and a hood lies on the shoulders.
      const w = b.shoulder + 0.06 + 0.045 * b.limb, d = torsoAt(b, 1.0)[1], n = 24;
      const skin = (x, y) => Math.abs(x) > 0.12 ? [B.chest, x > 0 ? B.armR : B.armL, ramp(0.12, 0.3, Math.abs(x)) * 0.6] : y < 1.02 ? [B.hips, B.chest, ramp(0.86, 1.03, y)] : [B.chest, B.chest, 0];
      m.paint(c[2], { rough: 0.3, glow: 0.5 }).tube(Array.from({ length: n + 1 }, (_, i) => { const a = i / n * TAU; return [Math.sin(a) * (w + 0.043), 1.075 + (i % 2 ? 0.02 : -0.02), -Math.cos(a) * (d + 0.079)]; }), Array(n + 1).fill([0.013, 0.008]), { seg: 4, out: [0, 1.07, 0], cap: 'none', skin });
      m.bone(B.chest).paint(darker(c[0], 0.1), { rough: 0.5 }).loft([[1.225, 0.1, 0.02, 0.06, { z: 0.13 }], [1.275, 0.15, 0.07, 0.085, { z: 0.1 }], [1.335, 0.148, 0.11, 0.09, { z: 0.08 }], [1.366, 0.122, 0.1, 0.068, { z: 0.07, c: c[1] }], [1.33, 0.088, 0.08, 0.04, { z: 0.05, ao: 0.5 }]], { seg: 12, cap: 'bottom' });
    },
  },

  'ticket-vest': {
    slot: 'outer', base: 'worn', closed: true, bulk: 0.04,
    build(m, { c }, { b, onTorso, shell, coatSkin: skin, darker }) {
      shell(m, b, { low: 0.83, high: 1.314, puff: 0.02, gap: 0.012, color: c[0], trim: c[0], seg: 12 });
      m.paint(c[0], cloth).loft([[1.296, 0.094, 0.088, 0.094], [1.326, 0.094, 0.088, 0.094], [1.32, 0.076, 0.07, 0.076, { ao: 0.5 }]], { seg: 10, cap: 'none', skin });
      const plain = coarse(m), n = plain ? 13 : 16, half = Math.PI / n * 0.87;
      for (const [k, y] of [0.79, 0.872, 0.954, 1.036, 1.118, 1.2].entries()) {
        for (let i = 0; i < n; i++) {
          const a = (i + (k % 2) / 2) / n * TAU;
          if (y > 1.02 && Math.abs(Math.sin(a)) > 0.86) continue;                                // under the arms there is no room
          const low = [-half, half].map(d => onTorso(b, a + d, Math.max(y, 0.84), 0.045)), high = [-half, half].map(d => onTorso(b, a + d, y + 0.1, 0.023));
          for (const p of low) p[1] = y;
          const paper = c[1 + (i + k) % 2], cut = low.map((p, j) => p.map((v, q) => v * 0.72 + high[j][q] * 0.28));
          m.paint(paper, { rough: 0.8 }).sheet(plain ? [low, high] : [low, cut, high], { colors: [plain ? paper : darker(paper, 0.3), paper], skin });
        }
      }
    },
  },

  'repair-bomber': {
    slot: 'outer', base: 'bomber',
    build(m, { c }, { b, behind, onShell, torsoSkin: skin }) {
      const cog = Array.from({ length: 32 }, (_, i) => { const a = (i + 0.5) / 32 * TAU, r = i % 4 < 2 ? 0.105 : 0.08; return [Math.sin(a) * r, Math.cos(a) * r]; });
      const on = off => (u, v) => behind(u, 1.115 + v, off);
      m.paint(c[2], { rough: 0.6 }).sign(cog, on(0.034), { skin, rings: 2 });
      m.paint(c[1], { rough: 0.7 }).sign(round(0.05, 12), on(0.039), { skin });
      m.paint(c[2], { rough: 0.6 }).sign(round(0.021, 8), on(0.043), { skin });
      m.sign(round(0.026, 8), (u, v) => onShell(b, { puff: 0.036 }, -0.72 + u / 0.17, 1.15 + v, 0.004), { skin });
    },
  },

  'curtain-cloak': {
    slot: 'outer', base: 'cloak',
    build(m, { c }, { B, b, loaded, capeSkin, lighter, mix }) {
      const w = b.shoulder + 0.075, from = 1.2, n = 20, gold = { rough: 0.45, metal: 0.35 };
      if (!loaded) {
        // The pelmet: a short scalloped layer over the shoulders with a gold fringe.
        const row = (t, extra, drop) => Array.from({ length: n + 1 }, (_, i) => {
          const a = mix(from, TAU - from, i / n), swag = Math.abs(Math.sin(i / n * Math.PI * 5)), y = mix(1.312, 1.13, t) - swag * 0.055 * t - drop;
          return [Math.sin(a) * mix(0.125, w + 0.03, t ** 0.6) * extra, y, 0.012 - Math.cos(a) * (Math.cos(a) > 0 ? mix(0.1, 0.13, t) : mix(0.115, 0.192, t ** 0.6)) * extra];
        });
        const light = lighter(c[0], 0.08);
        m.paint(c[0], { rough: 0.7 }).sheet([row(0, 1, 0), row(0.35, 1.01, 0), row(0.7, 1.015, 0), row(1, 1.02, 0), row(1, 1.03, 0.034)], { colors: [light, light, light, c[1]], skin: capeSkin(false) });
      }
      m.bone(B.chest).both(() => {                                                               // a rope on each side with a tassel as long as a hand
        m.paint(c[1], gold).tube([[0.02, 1.292, -0.118], [0.09, 1.262, -0.128], [0.142, 1.18, -0.14 * b.depth], [0.15, 1.08, -0.152 * b.depth]], Array(4).fill(0.011), { seg: 5, cap: 'none' });
        m.loft([[0.93, 0.034], [1.03, 0.024], [1.05, 0.03], [1.078, 0.026], [1.09, 0.01]].map(([y, r]) => [y, r, r, r, { x: 0.15, z: -0.156 * b.depth }]), { seg: 7, n: 2 });
      });
    },
  },

  'bulb-coat': {
    slot: 'outer', base: 'coat', sleeves: { to: 0.79, puff: 0.022, trim: 1 },
    build(m, { c }, { b, COAT, onShell, coatSkin: skin }) {
      const bulb = (a, y) => { const p = onShell(b, COAT, a, y, 0.008); m.bead(p, 0.021, [p[0], 0, p[2]], skin); };
      m.paint(c[2], lit);
      const up = coarse(m) ? 8 : 11, along = coarse(m) ? 12 : 18;
      for (let i = 0; i < up; i++) for (const s of [-1, 1]) bulb(s * (COAT.gap + 0.09), 0.48 + i * 0.76 / (up - 1));
      for (let i = 0; i < along; i++) bulb(COAT.gap + 0.09 + (TAU - COAT.gap * 2 - 0.18) * i / (along - 1), 0.425);
    },
  },

  'skyline-coat': {
    slot: 'outer', base: 'coat', hem: [0.64, 1], sleeves: { to: 0.79, puff: 0.022, trim: 1 },   // the streets are the coat itself, only the towers are sewn on
    build(m, { c }, { b, COAT, onShell, behind, coatSkin: skin }) {
      const on = (a, y, off) => onShell(b, COAT, a, y, off), n = 13, wide = (TAU - COAT.gap * 2 - 0.1) / n;
      const tops = [0.74, 0.86, 0.72, 0.92, 0.78, 1.02, 0.74, 0.9, 0.71, 0.98, 0.76, 0.88, 0.73];
      for (let i = 0; i < n; i++) {
        const a = COAT.gap + 0.05 + i * wide, roof = tops[i], rows = [0.63, 0.7, 0.865, 0.955].filter(y => y < roof - 0.03).concat(roof);
        m.paint(c[1], { rough: 0.8 }).sheet(rows.map(y => (coarse(m) ? [0, 1] : [0, 0.5, 1]).map(t => on(a + wide * t, y, 0.013))), { skin });
        m.paint(c[2], { rough: 0.5, glow: 0.95 });
        for (let f = 0; 0.45 + f * 0.085 < roof - 0.055; f++) for (const t of [0.29, 0.71]) {
          if ((i * 7 + f * 5 + (t > 0.5 ? 3 : 0)) % 4 === 0) continue;                            // somebody has gone to bed
          const y = 0.45 + f * 0.085, q = a + wide * t;
          m.sheet([[on(q - 0.05, y, 0.019), on(q + 0.05, y, 0.019)], [on(q - 0.05, y + 0.042, 0.019), on(q + 0.05, y + 0.042, 0.019)]], { skin });
        }
      }
      m.sign(round(0.06, 14), (u, v) => behind(0.07 + u, 1.17 + v, 0.034), { skin });              // the moon, between the shoulders
    },
  },
};

export const HANDS = {
  'work-gloves': {
    slot: 'hands', glove: 0,
    build(m, { c }, { b, sleeve, armSkin, darker }) {
      m.both(side => {
        const x = b.shoulder, r = sleeve(0.82) + 0.004;
        m.paint(darker(c[0], 0.1), { rough: 0.9 }).loft([[0.762, 0.037, 0.045, 0.045, { x, c: c[1] }], [0.79, r + 0.006, r + 0.006, r + 0.006, { x }], [0.875, r + 0.022, r + 0.022, r + 0.022, { x, c: darker(c[1], 0.35) }], [0.872, r + 0.006, r + 0.006, r + 0.006, { x, ao: 0.4 }]], { seg: 9, n: 2, cap: 'none', skin: armSkin(side) });
      });
    },
  },

  'shift-clock': {
    slot: 'hands',
    build(m, { c }, { B, b, sleeve }) {
      const y = 0.845, r = sleeve(y) + 0.004, x = -b.shoulder;
      m.bone(B.foreL).paint(c[0], { rough: 0.7 }).loft([[y - 0.026, r - 0.004], [y - 0.024, r + 0.007], [y + 0.024, r + 0.007], [y + 0.026, r - 0.004]].map(([v, q]) => [v, q, q, q, { x }]), { seg: 10, n: 2, cap: 'none' });
      m.place([x - (r + 0.012) * 0.8, y, -(r + 0.012) * 0.6], [0, 0.93, 0], 1, () => {                 // turned so that others can read it too
        m.paint(c[2], brass).disc([0, 0, 0], 0.074, 0.036, { seg: 14 });
        m.paint(c[1], { rough: 0.5, glow: 0.35 }).disc([0, 0, -0.013], 0.06, 0.018, { seg: 14 });
        m.paint('#1a1622', { rough: 0.5 }).sheet([[[-0.005, -0.008, -0.024], [0.005, -0.008, -0.024]], [[-0.004, 0.046, -0.024], [0.004, 0.046, -0.024]]]).sheet([[[-0.008, -0.005, -0.0245], [-0.008, 0.005, -0.0245]], [[0.032, 0.012, -0.0245], [0.03, 0.02, -0.0245]]]);
        m.paint(c[2], brass).ball([0, 0.084, 0], [0.015, 0.014, 0.015], { seg: 5, rows: 3 });
      });
    },
  },

  'crane-mitts': {
    slot: 'hands', glove: 0,
    build(m, { c }, { B, b, sleeve, darker }) {
      m.both(side => {
        const x = b.shoulder, r = Math.max(sleeve(0.8) + 0.006, 0.058);
        m.bone(side > 0 ? B.foreR : B.foreL).paint(c[0], { rough: 0.35 }).loft([[0.768, r * 0.8], [0.776, r + 0.012], [0.83, r + 0.012, { c: darker(c[0], 0.35) }], [0.842, r + 0.006, { c: c[0] }], [0.88, r - 0.004]].map(([y, q, e]) => [y, q, q, q, { x, ...e }]), { seg: 10, n: 2, cap: 'none' });
        m.bone(side > 0 ? B.handR : B.handL).paint(c[1], { rough: 0.25, metal: 0.65 });
        for (const a of [0.4, 2.5, 4.6]) {
          const at = (q, y) => [x + Math.sin(a) * q, y, -Math.cos(a) * q];
          m.tube([at(r - 0.004, 0.785), at(r + 0.045, 0.722), at(r + 0.036, 0.625), at(0.03, 0.56)], [[0.024, 0.013], [0.028, 0.015], [0.026, 0.014], [0.014, 0.01]], { seg: 4, out: [x, 0.7, 0] });
        }
      });
    },
  },

  'coil-gauntlets': {
    slot: 'hands',
    build(m, { c }, { B, b, sleeve }) {
      m.both(side => {
        const x = b.shoulder, r = Math.max(sleeve(0.8), sleeve(0.94)) + 0.004;
        m.bone(side > 0 ? B.foreR : B.foreL).paint(c[0], { rough: 0.6 }).loft([[0.8, r], [0.802, r + 0.012], [0.95, r + 0.012], [0.952, r]].map(([y, q]) => [y, q, q, q, { x }]), { seg: 10, n: 2, cap: 'none' });
        m.paint(c[1], { rough: 0.22, metal: 0.6 }).tube(coil(x, 0, 0.828, 0.922, r + 0.018, 3, coarse(m) ? 4 : 6), Array(coarse(m) ? 13 : 19).fill([0.012, 0.012]), { seg: 3, side: [0, 1, 0] });
        m.paint(c[2], lit);
        for (const y of [0.806, 0.944]) m.loft([[y - 0.01, r + 0.01], [y, r + 0.024], [y + 0.01, r + 0.01]].map(([v, q]) => [v, q, q, q, { x }]), { seg: 10, n: 2, cap: 'none' });
      });
    },
  },
};
