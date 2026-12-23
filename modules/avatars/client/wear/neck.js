// What sits around the neck. chest(x, y, off) of the kit is the front of whatever is worn there, so these lie on coats as well as on skin.

const TAU = Math.PI * 2;
const wool = { rough: 0.95 };

export const NECK = {
  'coin-scarf': {
    slot: 'neck',
    build(m, { c }, { B, chest, mix }) {
      m.bone(B.chest).paint(c[1], { rough: 0.8 });
      m.both(() => m.tube([[0, 1.318, 0.1], [0.078, 1.322, 0.05], [0.1, 1.31, -0.03], [0.1, 1.276, -0.088], chest(0.088, 1.235, 0.006)], Array(5).fill(0.007), { seg: 4, cap: 'none' }));
      for (let i = 0; i < 6; i++) {
        const x = mix(-0.098, 0.098, i / 5), y = 1.182 + (x / 0.098) ** 2 * 0.05;
        m.paint(c[0], { rough: 0.3, metal: 0.6 }).disc(chest(x, y, 0.014 + (i % 2) * 0.005), 0.027, 0.01, { seg: 9, turn: [0.1, -x * 3, 0] });
      }
    },
  },

  'tram-scarf': {
    slot: 'neck',
    build(m, { c }, { B, chest, loaded, bulk, capeSkin, torsoAt, torsoSkin, b, ramp }) {
      const k = Math.max(0, bulk - 0.01) * 0.6;
      m.bone(B.chest).paint(c[0], wool).loft([[1.27, 0.1, 0.098, 0.1, { ao: 0.7 }], [1.286, 0.136 + k, 0.13 + k, 0.134 + k], [1.306, 0.142 + k, 0.136 + k, 0.14 + k, { c: c[1] }], [1.33, 0.134 + k, 0.128 + k, 0.132 + k, { c: c[0] }], [1.356, 0.108, 0.104, 0.108], [1.342, 0.076, 0.072, 0.076, { ao: 0.5 }]], { seg: 14, n: 2, cap: 'none' });
      /** A tail of stripes, 7 cm each, with a fringe. */
      const tail = (x, from, to, zAt, skin) => {
        const n = Math.round((from - to) / 0.07), rings = [];
        for (let i = 0; i <= n; i++) { const y = to + (from - to) * i / n; rings.push([y, 0.047, 0.012, 0.012, { x, z: zAt(y), c: c[i % 2] }]); }
        m.paint(c[0], wool).loft(rings, { seg: 6, n: 3, skin });
        for (const s of [-0.03, 0, 0.03]) m.paint(c[1], wool).tube([[x + s, to + 0.005, zAt(to)], [x + s * 1.15, to - 0.045, zAt(to - 0.045)]], [[0.011, 0.006], [0.009, 0.004]], { seg: 3, skin, cap: 'none' });
      };
      const front = x => y => Math.min(chest(x, Math.min(y, 1.235), 0.02)[2], y > 1.24 ? -0.118 : 0);
      tail(0.075, 1.3, 0.87, front(0.075), torsoSkin);
      if (loaded) tail(-0.065, 1.3, 0.95, front(-0.065), torsoSkin);
      else tail(-0.07, 1.3, 0.8, y => 0.115 + bulk + (torsoAt(b, 1.12)[2] - 0.07) * ramp(1.3, 1.16, y) + ramp(1.1, 0.8, y) * 0.03, capeSkin(false));
    },
  },

  'usher-bow': {
    slot: 'neck',
    build(m, { c }, { B, chest, lighter }) {
      const y = 1.262, z = Math.min(chest(0, 1.225, 0.02)[2], -0.128);
      m.bone(B.chest).both(() => {
        m.paint(c[0], { rough: 0.5 }).tube([[0.012, y, z - 0.006], [0.06, y + 0.004, z - 0.012], [0.125, y + 0.008, z + 0.002], [0.142, y + 0.008, z + 0.01]], [[0.024, 0.016], [0.044, 0.024], [0.066, 0.022], [0.062, 0.008]], { seg: 7, side: [0, 0, 1] });
        m.paint(lighter(c[0], 0.2), { rough: 0.5 }).tube([[0.034, y + 0.004, z - 0.029], [0.116, y + 0.012, z - 0.019]], [[0.004, 0.004], [0.016, 0.005]], { seg: 4, side: [0, 0, 1] });
        m.paint(c[0], { rough: 0.6 }).tube([[0.09, 1.3, -0.06], [0.1, 1.31, 0], [0.06, 1.32, 0.085], [0, 1.322, 0.1]], Array(4).fill([0.014, 0.008]), { seg: 4, out: [0, 1.31, 0], cap: 'none' });
      });
      m.paint(c[1], { rough: 0.35, metal: 0.4 }).block([0, y - 0.03, z - 0.012], [0.046, 0.062, 0.05], 0.014);
    },
  },

  'ticket-boa': {
    slot: 'neck',
    build(m, { c }, { B, chest, torsoSkin, bulk }) {
      const paper = { rough: 0.85 }, k = Math.max(0, bulk - 0.01);
      // A concertina of tickets twice around, standing up like feathers.
      for (const [y, r, turn] of [[1.29, 0.158, 0], [1.335, 0.14, 0.17]]) {
        const n = 18, low = [], high = [];
        for (let i = 0; i <= n; i++) {
          const a = i / n * TAU + turn, q = r + k + (i % 2 ? 0.032 : -0.012), s = Math.sin(a), co = -Math.cos(a);
          low.push([s * (q - 0.03), y - 0.028, co * (q - 0.032)]); high.push([s * q, y + 0.022, co * (q - 0.004)]);
        }
        const middle = high.map((p, i) => [(p[0] + low[i][0]) / 2, y - 0.003, (p[2] + low[i][2]) / 2]);
        m.bone(B.chest).paint(c[0], paper).sheet([low, middle, high], { colors: turn ? [c[1], c[0]] : [c[0], c[1]], ao: 0.92 });
      }
      for (const [x, low] of [[0.082, 0.86], [-0.075, 0.97]]) {
        const n = Math.round((1.27 - low) / 0.042), rows = [], colors = [];
        for (let i = 0; i <= n; i++) { const y = 1.27 - i * 0.042, z = chest(x, Math.min(y, 1.225), i % 2 ? 0.05 : 0.014)[2]; rows.push([[x - 0.044, y, z], [x + 0.044, y, z]]); colors.push(c[i % 2]); }
        m.paint(c[0], paper).sheet(rows, { colors, skin: torsoSkin });
      }
    },
  },

  'tape-pendant': {
    slot: 'neck',
    build(m, { c }, { B, chest, lighter }) {
      const y = 1.09, z = chest(0, y, 0.02)[2], flat = (x0, x1, y0, y1, off) => m.sheet([[[-x0, y0, off], [x0, y0, off]], [[-x1, y1, off], [x1, y1, off]]]);
      m.bone(B.chest).paint(c[2], { rough: 0.7 }).both(() => m.tube([[0, 1.322, 0.104], [0.084, 1.33, 0.05], [0.106, 1.322, -0.03], chest(0.096, 1.27, 0.014), chest(0.084, 1.21, 0.012), [0.068, y + 0.062, z]], Array(6).fill([0.014, 0.007]), { seg: 4, out: [0, 1.15, 0.02], cap: 'none' }));
      m.place([0, y, z - 0.004], [0.03, 0, 0], 1, () => {
        m.paint(c[0], { rough: 0.35 }).block([0, -0.058, 0], [0.19, 0.122, 0.034], 0.01);
        m.paint(c[1], { rough: 0.85 }); flat(0.076, 0.076, -0.018, 0.048, -0.019);
        m.paint(c[2], { rough: 0.8 }); flat(0.076, 0.076, 0.036, 0.044, -0.0205);
        m.both(() => { m.paint(lighter(c[0], 0.08), { rough: 0.4 }).disc([0.04, 0.008, -0.02], 0.023, 0.008, { seg: 9 }); m.paint(c[1], { rough: 0.6 }).bead([0.04, 0.008, -0.024], 0.01); });
        m.paint(lighter(c[0], 0.2), { rough: 0.4 }); flat(0.05, 0.042, -0.052, -0.03, -0.019);
      });
    },
  },

  'bellows-ruff': {
    slot: 'neck',
    build(m, { c }, { B, bulk, b }) {
      const k = Math.max(0, bulk - 0.01), n = m.detail < 0.6 ? 18 : 26, wide = 0.245 + k + (b.chest - 1) * 0.06;
      const row = (r, y, swing) => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * TAU; return [Math.sin(a) * r, y + (i % 2 ? swing : -swing), -Math.cos(a) * r * 0.94]; });
      // One folded sheet, wavy at its edge, with a coloured hem that shows every fold from afar.
      m.bone(B.chest).paint(c[0], { rough: 0.9 }).sheet([row(0.078, 1.325, 0.006), row(wide * 0.62, 1.308, 0.03), row(wide - 0.03, 1.298, 0.046), row(wide, 1.296, 0.05)], { colors: [c[0], c[0], c[1]] });
      m.paint(c[1], { rough: 0.6 }).loft([[1.32, 0.088, 0.082, 0.088], [1.34, 0.094, 0.088, 0.094], [1.36, 0.088, 0.082, 0.088], [1.352, 0.072, 0.068, 0.072, { ao: 0.5 }]], { seg: 12, cap: 'none' });
    },
  },
};
