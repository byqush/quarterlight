// Trousers, a skirt and shoes. Soles stand on y 0; the ankle bends at 0.085, the knee at 0.44.
import { coarse, splash } from './body.js';

const TAU = Math.PI * 2;
const cloth = { rough: 0.9 }, brass = { rough: 0.3, metal: 0.65 }, lit = { rough: 0.4, glow: 1 }, rubber = { rough: 0.45 };

/** A point on a trouser leg: a = 0 is the front, positive towards the outside. off: from the skin. */
const onLeg = (kit, a, y, off) => { const r = kit.legAt(kit.b, y) + off; return [kit.b.hip + Math.sin(a) * r, y, -Math.cos(a) * r]; };

export const LEGS = {
  'painter-trousers': {
    slot: 'bottom', base: 'jeans',
    build(m, { c }, kit) {
      m.both(side => {
        const skin = kit.legSkin(side), on = (a0, y0, off) => (u, v) => onLeg(kit, a0 + u / 0.08, y0 + v, off);
        m.paint(c[1], { rough: 0.95 }).sign([[-0.052, -0.06], [-0.058, 0], [-0.052, 0.06], [0, 0.068], [0.052, 0.06], [0.058, 0], [0.052, -0.06], [0, -0.068]], on(0, 0.47, 0.026), { skin });
        m.paint(c[2], { rough: 0.35 });
        for (const [a, y, r, seed] of side > 0 ? [[0.8, 0.66, 0.045, 1], [0.35, 0.27, 0.038, 2], [2.4, 0.56, 0.05, 3], [3.3, 0.24, 0.034, 4]] : [[0.5, 0.63, 0.034, 5], [1.1, 0.3, 0.046, 6], [2.9, 0.62, 0.044, 7], [2.2, 0.32, 0.036, 8]]) splash(m, r * 0.72, seed, on(a, y, 0.024), skin);
      });
    },
  },

  'line-trousers': {
    slot: 'bottom', base: 'joggers',
    build(m, { c }, kit) {
      m.both(side => {
        // Two rails and the sleepers between them, far enough round to be seen from the front.
        const skin = kit.legSkin(side), ys = [0.8, 0.68, 0.56, 0.44, 0.33, 0.24, 0.165], off = y => 0.0175 + kit.ramp(0.74, 0.12, y) * 0.013;
        for (const a of [0.74, 1.46]) m.paint(c[2], cloth).sheet(ys.map(y => [onLeg(kit, a - 0.13, y, off(y)), onLeg(kit, a + 0.13, y, off(y))]), { skin });
        m.paint(c[1], cloth);
        for (let i = 0; i < 8; i++) { const y = 0.21 + i * 0.075; m.sheet([[y, 0], [y + 0.022, 0]].map(([v]) => [0.87, 1.1, 1.33].map(a => onLeg(kit, a, v, off(v) + 0.001))), { skin }); }
      });
    },
  },

  'awning-skirt': {
    slot: 'bottom', base: 'leggings', dye: [2, 2],
    build(m, { c }, { b, torsoAt, skirtSkin, coatSkin, recipe, mix, darker }) {
      // Under something long it hangs straight and swings along, or it would come through.
      const under = recipe?.outer.style === 'coat' || recipe?.outer.closed, skin = under ? coatSkin : skirtSkin, tight = y => { const [x, f, k] = torsoAt(b, 0.87), p = 0.004 + (0.86 - y) * 0.15; return [y, x + p, f + p, k + p]; };
      const n = coarse(m) ? 12 : 16, wide = b.hip + 0.088 * mix(1, b.limb, 0.85), [x0, f0, k0] = torsoAt(b, 0.9);
      const rows = under ? [[0.905, x0 + 0.012, f0 + 0.012, k0 + 0.012], tight(0.8), tight(0.62), tight(0.5)] : [[0.905, x0 + 0.018, f0 + 0.018, k0 + 0.018], [0.8, 0.178 * b.seat + 0.022, 0.135 * b.seat + 0.02, 0.145 * b.seat + 0.022], [0.62, wide + 0.082, 0.205, 0.22], [0.5, wide + 0.118, 0.248, 0.262]];
      const at = (i, [y, x, f, k], drop = 0) => { const a = i / n * TAU, s = Math.sin(a), co = Math.cos(a); return [s * x, y - drop, -co * (co > 0 ? f : k)]; };
      for (let i = 0; i < n; i++) {
        if (recipe?.outer.style === 'coat' && Math.cos((i + 0.5) / n * TAU) < 0.3) continue;     // an open coat only shows what is in front
        const low = rows[3], hem = i % 2 ? 0.02 : 0.045;                                         // the valance of the stall, one flap long, one short
        m.paint(c[i % 2], cloth).sheet([...rows.map(r => [at(i, r), at(i + 0.5, r), at(i + 1, r)]), [at(i + 0.12, low, hem), at(i + 0.5, low, hem + 0.012), at(i + 0.88, low, hem)]], { skin });
      }
      m.paint(darker(c[0], 0.3), cloth).loft([[0.888, x0 + 0.02, f0 + 0.02, k0 + 0.02], [0.892, x0 + 0.026, f0 + 0.026, k0 + 0.026], [0.922, x0 + 0.026, f0 + 0.026, k0 + 0.026], [0.926, x0 + 0.012, f0 + 0.012, k0 + 0.012]], { seg: 14, n: 2.4, cap: 'none', skin });
    },
  },

  'string-lights': {
    slot: 'bottom', base: 'joggers',
    build(m, { c }, kit) {
      m.both(side => {
        const skin = kit.legSkin(side), n = coarse(m) ? 15 : 22, bulbs = coarse(m) ? 8 : 11, turns = 2.6, spot = (t, off) => onLeg(kit, side * t * turns * TAU + 0.4, 0.17 + t * 0.55, off + kit.ramp(0.75, 0, t) * 0.012);
        m.paint(c[1], { rough: 0.7 }).tube(Array.from({ length: n + 1 }, (_, i) => spot(i / n, 0.031)), Array(n + 1).fill(0.0065), { seg: 3, out: [kit.b.hip, 0.45, 0], cap: 'none', skin });
        m.paint(c[2], lit);
        for (let i = 0; i < bulbs; i++) { const p = spot((i + 0.5) / bulbs, 0.034); m.bead(p, 0.0215, [p[0] - kit.b.hip, 0, p[2]], skin); }
      });
    },
  },
};

/** The rings of a plain shoe, as the figure itself has them. lift: how far the foot stands above the ground. */
function shoe(m, kit, side, { lift = 0, sole = 0.032, tall = 0.124, top = 0.063, body, bottom, long = 0, neck = [] }) {
  const { B, b, mix, ramp } = kit, x = b.hip, foot = side > 0 ? B.footR : B.footL, shin = side > 0 ? B.shinR : B.shinL, k = mix(1, b.limb, 0.85), up = lift + sole;
  const skin = (_, y) => [foot, shin, ramp(0.09, 0.14, y)];
  m.paint(bottom, { rough: 0.7 }).loft([
    [lift, 0.06, 0.186 + long, 0.08, { x, ao: 0.6 }], [up, 0.067, 0.198 + long, 0.089, { x, hard: true, c: body }], [Math.max(0.068, up + 0.012), 0.063, 0.172 + long * 0.6, 0.085, { x }],
    [Math.max(0.1, up + 0.03), 0.056, 0.104, 0.08, { x }], [0.126, 0.06 * k, 0.068, 0.07, { x }], ...neck.map(([y, r, e]) => [y, r * k, r * k, r * k + 0.004, { x, ...e }]),
    ...(tall > 0.13 ? [[tall, top * k, top * k, top * k + 0.004, { x, hard: true }]] : []), [tall - 0.004, 0.036, 0.036, 0.04, { x, ao: 0.35 }],
  ], { seg: 10, n: 2.35, cap: 'bottom', skin });
  m.bone(foot);
  return { x, k, skin, foot, shin };
}

export const SHOES = {
  'canal-boots': {
    slot: 'shoes', base: 'worn', shaft: 0.32,
    build(m, { c }, kit) {
      m.both(side => {
        const { x, k, skin } = shoe(m, kit, side, { body: c[0], bottom: c[1], sole: 0.04, tall: 0.372, top: 0.092, neck: [[0.19, 0.068], [0.3, 0.083]] });
        m.paint(c[0], rubber).loft([[0.31, 0.088], [0.314, 0.099, { c: c[1] }], [0.376, 0.103, { c: c[0] }], [0.386, 0.096], [0.37, 0.07, { ao: 0.4 }]].map(([y, r, e]) => [y, r * k, r * k, r * k + 0.004, { x, ...e }]), { seg: 10, n: 2, cap: 'none', skin });
      });
    },
  },

  'curl-slippers': {
    slot: 'shoes', base: 'worn',
    build(m, { c }, kit) {
      m.both(side => {
        const { x } = shoe(m, kit, side, { body: c[0], bottom: kit.darker(c[0], 0.35), sole: 0.02 });
        m.paint(c[0], { rough: 0.6 }).tube([[x, 0.046, -0.13], [x, 0.05, -0.2], [x, 0.074, -0.256], [x, 0.122, -0.27], [x, 0.152, -0.238]], [[0.056, 0.03], [0.044, 0.028], [0.031, 0.024], [0.021, 0.018], [0.012, 0.012]], { seg: 7, side: [1, 0, 0] });
        m.paint(c[2], brass).ball([x, 0.15, -0.212], [0.027, 0.027, 0.027], { seg: 7, rows: 4 });
        m.paint(c[1], { rough: 0.6 }).loft([[0.106, 0.058, 0.076, 0.074], [0.112, 0.066, 0.084, 0.08], [0.142, 0.07, 0.082, 0.082], [0.146, 0.056, 0.06, 0.062]].map(r => [...r, { x }]), { seg: 10, n: 2.1, cap: 'none' });
      });
    },
  },

  'roller-skates': {
    slot: 'shoes', base: 'worn', shaft: 0.15,
    build(m, { c }, kit) {
      m.both(side => {
        const { x } = shoe(m, kit, side, { body: c[0], bottom: c[1], lift: 0.05, sole: 0.018, tall: 0.2, top: 0.074, neck: [[0.155, 0.068]] });
        m.paint(c[1], { rough: 0.6 }).tube([[x, 0.096, -0.176], [x, 0.118, -0.125], [x, 0.142, -0.082], [x, 0.19, -0.074]], [[0.028, 0.007], [0.024, 0.008], [0.022, 0.008], [0.024, 0.008]], { seg: 5, side: [0, 1, 0.6] });
        m.sheet([[[x + 0.069, 0.074, -0.06], [x + 0.069, 0.074, 0.03]], [[x + 0.06, 0.1, -0.035], [x + 0.06, 0.1, 0.05]], [[x + 0.0585, 0.122, -0.01], [x + 0.0585, 0.122, 0.05]]]);
        for (const z of [-0.118, 0.052]) {
          m.paint('#2a2533', { rough: 0.4, metal: 0.5 }).tube([[x, 0.036, z], [x, 0.054, z]], [[0.024, 0.018], [0.036, 0.03]], { seg: 4, side: [0, 0, 1], cap: 'none' });
          for (const s of [-1, 1]) m.paint(c[2], { rough: 0.35 }).place([x + s * 0.043, 0.036, z], [0, 0, Math.PI / 2], 1, () => m.loft([[-0.017, 0.0355], [0.017, 0.0355]].map(([y, r]) => [y, r, r, r]), { seg: 8, n: 2, flat: true }));
        }
      });
    },
  },

  footlights: {
    slot: 'shoes', base: 'platforms',
    build(m, { c }, kit) {
      m.both(side => {
        const x = kit.b.hip, n = 10;
        m.bone(side > 0 ? kit.B.footR : kit.B.footL).paint(c[2], lit);
        for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU, s = Math.sin(a), k = Math.cos(a); m.bead([x + Math.sign(s) * Math.abs(s) ** 0.85 * 0.068, 0.033, -Math.sign(k) * Math.abs(k) ** 0.85 * (k > 0 ? 0.197 : 0.089)], 0.021, [s, 0, -k]); }
      });
    },
  },

  'chute-runners': {
    slot: 'shoes', base: 'worn', shaft: 0.13,
    build(m, { c }, kit) {
      m.both(side => {
        const { x } = shoe(m, kit, side, { body: c[0], bottom: c[1], sole: 0.036, tall: 0.165, top: 0.066, long: 0.012 });
        for (const s of [-1, 1]) {                                                               // swept fins at the heel
          m.paint(c[2], { rough: 0.3, glow: 0.25 }).tube([[x + s * 0.052, 0.072, 0.03], [x + s * 0.078, 0.112, 0.105], [x + s * 0.092, 0.17, 0.19]], [[0.034, 0.01], [0.028, 0.008], [0.006, 0.004]], { seg: 5, side: [1, 0, 0] });
          m.paint(c[1], cloth).sheet([[[x + s * 0.068, 0.05, -0.1], [x + s * 0.068, 0.05, -0.04]], [[x + s * 0.0615, 0.088, -0.05], [x + s * 0.0615, 0.088, 0.01]]]);
        }
        m.paint(c[1], { rough: 0.6 }).tube([[x, 0.063, -0.196], [x, 0.09, -0.142], [x, 0.118, -0.092], [x, 0.158, -0.074]], [[0.03, 0.006], [0.024, 0.007], [0.022, 0.008], [0.024, 0.008]], { seg: 5, side: [0, 1, 0.6] });
      });
    },
  },
};
