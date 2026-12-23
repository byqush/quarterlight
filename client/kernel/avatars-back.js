// Things worn on the back.
import { B } from './avatars-rig.js';
import { darker, lighter } from './avatars-mesh.js';
import { torsoAt } from './avatars-body.js';

/** bulk: how far a thick outer layer or a suit already stands off the body. */
export function back(m, { style, color, color2 }, b, bulk = 0) {
  if (!ITEMS[style]) return;                                               // none, or a piece that brings its own shape
  m.bone(B.chest);
  ITEMS[style](m, { color, color2, b, bulk, z: torsoAt(b, 1.12)[2] + 0.012 + bulk });
}

const cloth = { rough: 0.85 }, steel = { rough: 0.32, metal: 0.7 }, paint = { rough: 0.4, metal: 0.15 };

/** Two flat straps that lie on the clothes all the way: over the shoulder, down the chest and back under the arm. */
export function straps(m, { color, b, bulk, z }) {
  const off = bulk + 0.01;
  const on = (x, y, front) => {
    const [rx, f, k] = torsoAt(b, y), w = Math.min(x, rx + off), deep = (1 - (w / (rx + off)) ** 2.5) ** 0.4;
    return [w, y, front ? -deep * (f + off) : deep * (k + off)];
  };
  const wide = y => torsoAt(b, y)[0] + off, rows = [[[0.075, 1.15, z], [0.112, 1.15, z]]];
  for (const y of [1.2, 1.25, 1.285]) rows.push([on(0.078, y, false), on(0.116, y, false)]);
  rows.push([[0.078, 1.324 + bulk * 0.5, 0.004], [0.116, 1.306 + bulk * 0.5, 0.004]]);
  for (const y of [1.285, 1.25, 1.2, 1.14]) rows.push([on(0.08, y, true), on(0.118, y, true)]);
  rows.push([on(0.084, 1.105, true), on(0.122, 1.118, true)], [on(0.098, 1.07, true), on(0.132, 1.095, true)], [on(wide(1.02) * 0.8, 1.02, true), on(wide(1.05) * 0.88, 1.05, true)]);
  rows.push([[wide(0.985), 0.985, 0], [wide(1.02), 1.02, 0]], [on(wide(0.975) * 0.93, 0.975, false), on(wide(1.01) * 0.93, 1.01, false)], [on(wide(0.965) * 0.8, 0.965, false), on(wide(1.0) * 0.8, 1.0, false)], [[0.06, 0.95, z], [0.06, 0.985, z]]);
  m.paint(darker(color, 0.3), cloth).both(() => m.sheet(rows));
}

const ITEMS = {
  pack(m, o) {
    const { color, color2, z } = o;
    straps(m, o);
    m.paint(color, cloth).block([0, 0.89, z + 0.072], [0.28, 0.33, 0.15], 0.045);
    m.paint(lighter(color, 0.14), cloth).block([0, 0.915, z + 0.165], [0.2, 0.15, 0.06], 0.022);
    m.paint(darker(color, 0.12), cloth).block([0, 1.17, z + 0.084], [0.272, 0.085, 0.176], 0.036);
    m.paint(color2, { rough: 0.45, metal: 0.4 }).both(() => m.tube([[0.07, 1.19, z + 0.174], [0.07, 1.09, z + 0.156]], [[0.014, 0.005], [0.014, 0.005]], { seg: 4 }));
    m.paint(color2, cloth).place([0, 1.31, z + 0.075], [0, 0, Math.PI / 2], 1, () => m.loft([[-0.175, 0.042], [-0.168, 0.056], [0.168, 0.056], [0.175, 0.042]], { seg: 9, n: 2 }));
  },
  tubes(m, o) {
    const { color, color2, z } = o;
    straps(m, o);
    m.paint(darker(color, 0.15), cloth).block([0, 0.94, z + 0.03], [0.24, 0.2, 0.06], 0.02);
    for (const [x, tilt, h, c, d] of [[-0.075, 0.12, 0.56, color, 0], [0.0, 0.02, 0.64, lighter(color2, 0.1), 0.045], [0.075, -0.1, 0.5, lighter(color, 0.3), 0]]) {
      m.place([x, 0.9, z + 0.07 + d], [0.06, 0, tilt], 1, () => {
        m.paint(c, { rough: 0.7 }).loft([[0, 0.034, 0.034, 0.034, { c: darker(c, 0.35) }], [0.03, 0.038, 0.038, 0.038, { hard: true, c }], [h - 0.035, 0.036, 0.036, 0.036, { hard: true, c: darker(c, 0.35) }], [h - 0.034, 0.041, 0.041, 0.041], [h, 0.039, 0.039, 0.039]], { seg: 8, n: 2 });
      });
    }
  },
  wings(m, o) {
    const { color, color2, z } = o;
    straps(m, o);
    m.paint(darker(color, 0.1), steel).block([0, 1.04, z + 0.022], [0.12, 0.19, 0.05], 0.018);
    m.paint(color2, { rough: 0.3, glow: 0.45 }).disc([0, 1.135, z + 0.05], 0.03, 0.014, { seg: 9 });
    m.both(() => m.place([0.045, 1.15, z + 0.03], [0, -0.5, 0], 1, () => {
      for (const [i, [angle, length, width]] of [[1.15, 0.5, 0.05], [0.78, 0.47, 0.052], [0.4, 0.41, 0.05], [0.02, 0.34, 0.046], [-0.38, 0.26, 0.04]].entries()) {
        const c = Math.cos(angle), s = Math.sin(angle), at = t => [c * length * t, s * length * t - t * t * 0.05, i * 0.007 + t * t * 0.04];
        m.paint(i % 2 ? lighter(color, 0.22) : color, steel).tube([at(0.04), at(0.45), at(0.85), at(1)], [[width * 0.45, 0.005], [width, 0.006], [width * 0.8, 0.005], [width * 0.2, 0.003]], { seg: 5, side: [0, 0, 1] });
      }
      m.paint(color2, steel).tube([[0, 0, -0.008], [0.09, 0.14, -0.006], [0.2, 0.3, 0.004]], [0.017, 0.014, 0.007], { seg: 5 });
    }));
  },
  jets(m, o) {
    const { color, color2, z } = o;
    straps(m, o);
    m.paint(darker(color, 0.3), steel).block([0, 0.99, z + 0.03], [0.13, 0.19, 0.06], 0.02);
    m.both(() => {
      m.paint(color, paint).loft([
        [0.86, 0.03, 0.03, 0.03, { c: '#2a2533' }], [0.862, 0.047, 0.047, 0.047], [0.905, 0.03, 0.03, 0.03, { c: darker(color, 0.45) }], [0.93, 0.05, 0.05, 0.05, { hard: true, c: color }], [0.95, 0.062, 0.062, 0.062],
        [1.09, 0.064, 0.064, 0.064, { c: color2 }], [1.125, 0.062, 0.062, 0.062, { c: color }], [1.2, 0.052, 0.052, 0.052], [1.245, 0.03, 0.03, 0.03], [1.262, 0, 0],
      ].map(([y, x, f, k, e]) => [y, x, f, k, { x: 0.083, z: z + 0.07, ...e }]), { seg: 10, n: 2 });
      m.paint('#ffb45a', { rough: 0.6, glow: 1 }).disc([0.083, 0.861, z + 0.07], 0.028, 0.006, { seg: 8, turn: [Math.PI / 2, 0, 0] });
      m.paint(color2, paint).tube([[0.14, 1.03, z + 0.08], [0.205, 0.95, z + 0.1], [0.215, 0.89, z + 0.105]], [[0.05, 0.006], [0.034, 0.006], [0.016, 0.004]], { seg: 5, side: [0, 0, 1] });
    });
  },
  guitar(m, { color, color2, b, bulk, z }) {
    m.paint(darker(color, 0.45), cloth).tube([[-0.15, 1.27, z - 0.02], [-0.1, 1.31 + bulk * 0.5, -0.02], [-0.03, 1.2, -torsoAt(b, 1.2)[1] - 0.012 - bulk], [0.07, 1.04, -torsoAt(b, 1.04)[1] - 0.012 - bulk], [0.172 * b.waist + bulk, 0.93, -0.02], [0.14 * b.waist, 0.9, z]], Array(6).fill([0.02, 0.008]), { seg: 4, out: [0, 1.1, 0] });
    m.place([0.045, 0.98, z + 0.05], [0, 0, 0.62], 1, () => {
      m.paint(darker(color, 0.35), { rough: 0.35 }).tube([[0, -0.185, 0], [0, -0.13, 0], [0, -0.05, 0], [0, 0.03, 0], [0, 0.1, 0], [0, 0.155, 0]], [[0.09, 0.034], [0.142, 0.04], [0.128, 0.04], [0.092, 0.04], [0.104, 0.04], [0.06, 0.034]], { seg: 10, side: [0, 0, 1] });
      m.paint(color, { rough: 0.28 }).tube([[0, -0.178, 0.02], [0, -0.13, 0.02], [0, -0.05, 0.02], [0, 0.03, 0.02], [0, 0.1, 0.02], [0, 0.148, 0.02]], [[0.08, 0.02], [0.13, 0.026], [0.116, 0.026], [0.081, 0.026], [0.092, 0.026], [0.05, 0.02]], { seg: 10, side: [0, 0, 1] });
      m.paint('#1d1a26', { rough: 0.5 }).disc([0, 0.0, 0.043], 0.036, 0.01, { seg: 10 });
      m.paint(darker(color, 0.55), { rough: 0.4 }).block([0, 0.05, 0.036], [0.04, 0.4, 0.022], 0.006).block([0, -0.1, 0.044], [0.075, 0.02, 0.014], 0.004);
      m.paint(color2, { rough: 0.35, metal: 0.3 }).block([0, 0.445, 0.032], [0.062, 0.1, 0.02], 0.008);
    });
  },
  radio(m, o) {
    const { color, color2, z } = o;
    straps(m, o);
    m.paint(color, paint).block([0, 0.955, z + 0.055], [0.38, 0.23, 0.11], 0.024);
    m.paint(lighter(color, 0.35), steel).block([0, 1.115, z + 0.1], [0.3, 0.032, 0.03], 0.008);
    m.both(() => {
      m.paint('#1f1b28', { rough: 0.7 }).disc([0.108, 1.04, z + 0.11], 0.064, 0.014, { seg: 12 });
      m.paint(color2, { rough: 0.5, glow: 0.35 }).disc([0.108, 1.04, z + 0.118], 0.03, 0.014, { seg: 9 });
    });
    m.paint(color2, { rough: 0.4, glow: 0.7 }).block([0, 1.055, z + 0.108], [0.056, 0.03, 0.014], 0.004);
    m.paint(darker(color, 0.4), steel).tube([[-0.13, 1.18, z + 0.055], [-0.12, 1.25, z + 0.055], [0.12, 1.25, z + 0.055], [0.13, 1.18, z + 0.055]], [0.012, 0.014, 0.014, 0.012], { seg: 5 });
    m.tube([[0.165, 1.18, z + 0.03], [0.24, 1.46, z + 0.03]], [0.005, 0.004], { seg: 4 });
  },
  coin(m, o) {
    const { color2, z } = o, tone = color2;
    straps(m, o);
    m.paint(darker(tone, 0.12), { rough: 0.3, metal: 0.75 }).disc([0, 1.08, z + 0.045], 0.235, 0.05, { seg: 22 });
    m.paint(lighter(tone, 0.1), { rough: 0.26, metal: 0.7 }).disc([0, 1.08, z + 0.06], 0.196, 0.036, { seg: 20 });
    m.paint(darker(tone, 0.4), { rough: 0.4, metal: 0.6 }).block([0, 0.985, z + 0.08], [0.036, 0.19, 0.012], 0.004);
    m.both(() => m.place([0.07, 1.08, z + 0.08], [0, 0, 0], 1, () => m.block([0, -0.06, 0], [0.026, 0.12, 0.012], 0.004)));
  },
};
