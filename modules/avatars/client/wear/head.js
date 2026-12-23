// Fourteen hats. Heights are metres in the bind pose: the brim of a hat sits at about 1.67, the crown of the head is at 1.795.

const TAU = Math.PI * 2;
const cloth = { rough: 0.88 }, brass = { rough: 0.3, metal: 0.65 }, lit = { rough: 0.4, glow: 1 };

/** An admission ticket standing in the plane u, v around a point: paper with a darker stub. */
export function ticket(m, paper, { at, turn = [0, 0, 0], w = 0.07, h = 0.13 }, darker, opts) {
  m.paint(paper, { rough: 0.85 }).place(at, turn, 1, () => {
    const x = w / 2, y = h / 2, cut = y * 0.45;
    m.sheet([[[-x, -y, 0], [x, -y, 0]], [[-x, cut, 0], [x, cut, 0]], [[-x, cut + 0.012, 0], [x, cut + 0.012, 0]], [[-x, y, 0], [x, y, 0]]], { colors: [paper, darker(paper, 0.55), paper], ...opts });
  });
}

/** Points of a coil that climbs from y0 to y1 around the upright axis at x, z. */
export const coil = (x, z, y0, y1, r, turns, steps = 6) =>
  Array.from({ length: Math.round(turns * steps) + 1 }, (_, i) => { const t = i / Math.round(turns * steps), a = t * turns * TAU; return [x + Math.sin(a) * r, y0 + (y1 - y0) * t, z - Math.cos(a) * r]; });

export const HEAD = {
  'lamp-cap': {
    slot: 'hat', base: 'cap', covers: 1, top: 0.06,
    build(m, { c }, { B }) {
      m.bone(B.head).paint('#8a6a3a', { rough: 0.35, metal: 0.6 }).disc([0, 1.725, -0.206], 0.048, 0.034, { seg: 9 });
      m.paint(c[2], lit).ball([0, 1.725, -0.238], [0.036, 0.036, 0.028], { seg: 8, rows: 4 });
    },
  },

  'ticket-visor': {
    slot: 'hat', covers: 0, top: 0.05,
    build(m, { c }, { B, around, darker }) {
      m.bone(B.head).paint(c[0], cloth).loft([[1.652, ...around(1.652, 0.012), { ao: 0.6 }], [1.656, ...around(1.656, 0.034)], [1.706, ...around(1.7, 0.036)], [1.71, ...around(1.7, 0.014)]], { seg: 16, cap: 'none', n: 2.3 });
      m.paint(darker(c[0], 0.12), { rough: 0.5 }).tube([[0, 1.672, -0.17], [0, 1.672, -0.27], [0, 1.64, -0.36]], [[0.17, 0.01], [0.17, 0.008], [0.1, 0.005]], { seg: 8, side: [0, 1, 0] });
      ticket(m, c[1], { at: [0.142, 1.785, -0.182], turn: [0.14, -0.6, -0.22], w: 0.115, h: 0.23 }, darker);
    },
  },

  'paint-beret': {
    slot: 'hat', base: 'beret', covers: 1, top: 0.09,
    build(m, { c }, { B }) {
      m.bone(B.head).paint(c[1], { rough: 0.18 }).place([0.03, 1.715, 0.01], [0.12, 0, -0.2], 1, () => {
        m.loft([[0.066, 0.226, 0.216, 0.226], [0.09, 0.206, 0.197, 0.206], [0.115, 0.105, 0.105, 0.105], [0.121, 0, 0]], { seg: 14, cap: 'none', n: 2 });
        for (const [a, low, w] of [[-0.75, -0.03, 0.026], [-0.2, 0.025, 0.022], [0.3, -0.07, 0.03], [0.95, 0.0, 0.026], [1.7, -0.02, 0.028], [2.6, 0.01, 0.026], [3.5, -0.05, 0.03], [4.6, 0.02, 0.024]]) {
          const at = (r, y) => [Math.sin(a) * r, y, -Math.cos(a) * r * 0.97];
          m.tube([at(0.218, 0.08), at(0.238, 0.045), at(low < 0 ? 0.222 : 0.236, (low + 0.045) / 2), at(low < 0 ? 0.205 : 0.226, low)], [[w * 1.5, 0.008], [w, 0.009], [w * 0.8, 0.01], [w * 0.95, 0.013]], { seg: 5, out: [0, 0, 0], cap: 'end' });
        }
      });
    },
  },

  'tram-cap': {
    slot: 'hat', covers: 1, top: 0.05,
    build(m, { c }, { B, around, darker }) {
      m.bone(B.head).paint(c[0], cloth).loft([
        [1.652, ...around(1.652, 0.01), { ao: 0.5, c: c[1] }], [1.655, ...around(1.655, 0.028)], [1.712, ...around(1.69, 0.03), { c: c[0] }], [1.718, ...around(1.69, 0.034)],
        [1.782, 0.262, 0.262, 0.25], [1.802, 0.262, 0.262, 0.25, { c: darker(c[0], 0.3) }], [1.812, 0.25, 0.25, 0.238, { c: c[0] }], [1.822, 0, 0],
      ], { seg: 18, cap: 'none', n: 2 });
      m.paint('#17141f', { rough: 0.15, metal: 0.2 }).tube([[0, 1.662, -0.17], [0, 1.65, -0.25], [0, 1.618, -0.295]], [[0.17, 0.01], [0.15, 0.009], [0.09, 0.006]], { seg: 8, side: [0, 1, 0] });
      m.paint(c[2], brass).disc([0, 1.752, -0.254], 0.052, 0.03, { seg: 10, turn: [-0.42, 0, 0] });
    },
  },

  'paper-boat': {
    slot: 'hat', covers: 1, top: 0.17,
    build(m, { c }, { B, darker }) {
      m.bone(B.head).paint(c[0], { rough: 0.95 }).loft([[1.7, 0.225, 0.17, 0.18, { ao: 0.6 }], [1.77, 0.275, 0.13, 0.135, { n: 1.5 }], [1.985, 0.008, 0.01, 0.01]], { seg: 12, n: 1.8, cap: 'none' });
      // The folded brim runs out to a point over each ear; the print goes all the way round.
      const ring = (y, t, e) => [y, 0.215 + t * 0.125, 0.202 - t * 0.012, 0.212 - t * 0.012, { n: 2 - t * 0.75, ...e }];
      m.loft([ring(1.652, 0), ring(1.675, 0.2, { c: c[1] }), ring(1.7, 0.42, { c: c[0] }), ring(1.714, 0.55, { c: c[1] }), ring(1.722, 0.62, { c: c[0] }), ring(1.736, 0.74, { c: c[1] }), ring(1.744, 0.8, { c: c[0] }), ring(1.772, 1)], { seg: 16, cap: 'none' });
      m.paint(darker(c[0], 0.18), { rough: 0.95 }).tube([[0, 1.76, -0.138], [0, 1.975, -0.013]], [[0.006, 0.003], [0.004, 0.003]], { seg: 3, side: [0, 0, 1], cap: 'none' });
    },
  },

  'coil-beanie': {
    slot: 'hat', covers: 1, top: 0.26,
    build(m, { c }, { B, around, crownOf, ramp }) {
      m.bone(B.head).paint(c[0], cloth);
      crownOf(m, 1.69, 0.024, 0.03);
      m.paint(c[1], cloth).loft([[1.635, ...around(1.635, 0.014), { ao: 0.6 }], [1.642, ...around(1.642, 0.036)], [1.7, ...around(1.7, 0.036)], [1.708, ...around(1.708, 0.018)]], { seg: 16, cap: 'none', wave: [16, 0.012] });
      const skin = (_, y) => [B.head, B.hair, ramp(1.86, 2.0, y) * 0.3];                       // the coil lags behind the head
      m.paint(c[1], { rough: 0.25, metal: 0.8 }).tube(coil(0, 0, 1.835, 1.995, 0.05, 3.5), Array(22).fill(0.011), { seg: 3, side: [0, 1, 0], skin });
      m.bone(B.head, B.hair, 0.3).paint(c[2], { rough: 0.35 }).ball([0, 2.035, 0], [0.062, 0.062, 0.062], { seg: 9, rows: 5 });
    },
  },

  'awning-hat': {
    slot: 'hat', covers: 1, top: 0.16,
    build(m, { c }, { B, around, darker }) {
      m.bone(B.head).paint(darker(c[0], 0.3), cloth).loft([[1.665, ...around(1.665, 0.014), { ao: 0.6 }], [1.72, ...around(1.7, 0.024)], [1.8, 0.15, 0.15, 0.15]], { seg: 12, cap: 'none' });
      for (let i = 0; i < 14; i++) {
        const a = i / 14 * TAU, hang = i % 2 ? 1.668 : 1.652;
        m.paint(c[i % 2], cloth).loft([[hang, 0.375], [1.718, 0.372], [1.8, 0.24], [1.9, 0.05], [1.905, 0]].map(([y, r]) => [y, r, r, r]), { seg: 2, exact: true, n: 2, arc: [a, a + TAU / 14], cap: 'none' });
      }
      m.paint(c[2], brass).ball([0, 1.925, 0], [0.034, 0.034, 0.034], { seg: 7, rows: 4 });
    },
  },

  'bell-hat': {
    slot: 'hat', covers: 1, top: 0.23,
    build(m, { c }, { B, darker, lighter }) {
      m.bone(B.head).paint(c[0], { rough: 0.22, metal: 0.6 }).loft([
        [1.655, 0.21, 0.206, 0.212, { ao: 0.5 }], [1.628, 0.318, 0.318, 0.322, { c: darker(c[0], 0.35) }], [1.65, 0.322, 0.322, 0.326, { c: lighter(c[0], 0.2) }], [1.672, 0.29, 0.288, 0.292, { c: c[0] }], [1.715, 0.238, 0.232, 0.24],
        [1.79, 0.21, 0.206, 0.212, { c: darker(c[0], 0.35) }], [1.806, 0.207, 0.203, 0.209, { c: c[0] }], [1.89, 0.186, 0.184, 0.186], [1.945, 0.13, 0.13, 0.13], [1.965, 0, 0],
      ], { seg: 16, cap: 'none', n: 2 });
      m.paint(darker(c[0], 0.3), brass).tube([[-0.05, 1.945, 0], [-0.058, 2.005, 0], [0, 2.045, 0], [0.058, 2.005, 0], [0.05, 1.945, 0]], Array(5).fill(0.017), { seg: 5 });
      const skin = (_, y) => [B.head, B.hair, y < 1.7 ? 0.6 : 0];
      m.paint(c[1], { rough: 0.7 }).tube([[0.02, 2.025, 0.01], [0.13, 1.985, 0.05], [0.235, 1.83, 0.09], [0.325, 1.66, 0.11], [0.33, 1.46, 0.115]], Array(5).fill(0.013), { seg: 4, skin });
      m.loft([[1.36, 0.036], [1.44, 0.026], [1.462, 0.034], [1.485, 0.012]].map(([y, r]) => [y, r, r, r, { x: 0.33, z: 0.115 }]), { seg: 7, n: 2, skin });
    },
  },

  'pigeon-hat': {
    slot: 'hat', covers: 1, top: 0.24,
    build(m, { c }, { B, darker, lighter }) {
      m.bone(B.head).paint(c[0], { rough: 0.8 }).loft([
        [1.672, 0.18, 0.175, 0.182, { ao: 0.5 }], [1.692, 0.285, 0.27, 0.285, { ao: 0.7 }], [1.706, 0.288, 0.272, 0.288], [1.692, 0.2, 0.196, 0.203, { hard: true, c: c[1] }],
        [1.74, 0.198, 0.194, 0.2, { c: c[0] }], [1.8, 0.182, 0.178, 0.184], [1.838, 0.13, 0.13, 0.13], [1.852, 0, 0],
      ], { seg: 16, cap: 'none', n: 2 });
      // The tenant, looking roughly where its landlord looks.
      const dark = darker(c[2], 0.35);
      m.place([0, 1.845, 0.01], [0, 0.35, 0], 1, () => {
        m.paint(c[2], { rough: 0.75 }).ball([0, 0.058, 0.02], [0.074, 0.068, 0.108], { seg: 9, rows: 5 });
        m.paint(dark, { rough: 0.45, metal: 0.2 }).ball([0, 0.128, -0.075], [0.044, 0.05, 0.046], { seg: 8, rows: 4 });
        m.paint(c[2], { rough: 0.7 }).tube([[0, 0.07, -0.05], [0, 0.11, -0.072]], [0.05, 0.036], { seg: 6, cap: 'none' });
        m.paint('#ffb45a', { rough: 0.5 }).tube([[0, 0.128, -0.112], [0, 0.118, -0.152]], [0.015, 0], { seg: 4, cap: 'none' });
        m.paint(dark, { rough: 0.8 }).tube([[0, 0.07, 0.1], [0, 0.082, 0.21]], [[0.03, 0.01], [0.05, 0.006]], { seg: 4, side: [0, 1, 0] });
        m.both(() => {
          m.paint(lighter(c[2], 0.22), { rough: 0.75 }).tube([[0.062, 0.078, -0.03], [0.076, 0.064, 0.04], [0.05, 0.07, 0.125]], [[0.012, 0.03], [0.014, 0.046], 0], { seg: 5, side: [0, 1, 0] });
          m.paint('#ff7a3d', { rough: 0.3 }).bead([0.039, 0.138, -0.088], 0.013, [1, 0.1, -0.5]);
        });
      });
    },
  },

  'slot-topper': {
    slot: 'hat', base: 'top', covers: 1, top: 0.29,
    build(m, { c }, { B, darker }) {
      m.bone(B.head).paint('#0f0d16', { rough: 0.6 }).block([0, 1.96, 0], [0.27, 0.016, 0.055], 0.006);
      m.paint(darker(c[2], 0.25), brass).disc([0, 1.985, 0], 0.115, 0.036, { seg: 16 });
      m.paint(c[2], { rough: 0.24, metal: 0.55 }).disc([0, 1.985, 0], 0.09, 0.05, { seg: 14 });
      m.paint(darker(c[2], 0.5), { rough: 0.4, metal: 0.4 });                                    // three pillars struck into both faces
      const bar = (x0, x1, y0, y1) => { for (const z of [-0.027, 0.027]) m.sheet([[[x0, y0, z], [x1, y0, z]], [[x0, y1, z], [x1, y1, z]]]); };
      bar(-0.052, -0.03, 1.99, 2.045); bar(-0.011, 0.011, 1.985, 2.06); bar(0.03, 0.052, 1.99, 2.045);
    },
  },

  periscope: {
    slot: 'hat', covers: 1, top: 0.26,
    build(m, { c }, { B, around, crownOf, darker }) {
      m.bone(B.head).paint(c[0], { rough: 0.45 });
      crownOf(m, 1.68, 0.028, 0.012);
      m.paint(darker(c[0], 0.3), { rough: 0.6 }).loft([[1.648, ...around(1.648, 0.012), { ao: 0.6 }], [1.655, ...around(1.655, 0.036)], [1.69, ...around(1.69, 0.038)], [1.695, ...around(1.69, 0.024)]], { seg: 14, cap: 'none' });
      m.paint(c[1], brass).loft([[1.79, 0.1], [1.83, 0.092], [1.835, 0.064], [1.86, 0.06]].map(([y, r]) => [y, r, r, r]), { seg: 10, n: 2 });
      m.tube([[0, 1.82, 0.01], [0, 1.94, 0.01], [0, 1.995, -0.005], [0, 2.012, -0.06], [0, 2.012, -0.15]], [0.05, 0.05, 0.053, 0.053, 0.053], { seg: 8, side: [1, 0, 0] });
      m.paint(darker(c[1], 0.3), brass).disc([0, 2.012, -0.155], 0.074, 0.045, { seg: 12 });
      m.paint(c[2], { rough: 0.1, glow: 0.7 }).disc([0, 2.012, -0.178], 0.055, 0.016, { seg: 12 });
      m.both(() => {
        m.paint(darker(c[1], 0.3), brass).tube([[0.045, 1.885, 0.01], [0.15, 1.885, 0.01]], [0.012, 0.012], { seg: 4 });
        m.paint(c[0], { rough: 0.5 }).tube([[0.1, 1.885, 0.01], [0.17, 1.885, 0.01]], [0.024, 0.024], { seg: 6 });
      });
    },
  },

  'fuse-hat': {
    slot: 'hat', covers: 1, top: 0.24,
    build(m, { c }, { B, darker }) {
      const steel = { rough: 0.24, metal: 0.65 }, dark = darker(c[0], 0.35);
      m.bone(B.head).paint(c[0], steel).loft([[1.655, 0.19, 0.186, 0.192, { ao: 0.5 }], [1.657, 0.232, 0.228, 0.234, { c: dark }], [1.675, 0.232, 0.228, 0.234, { c: c[0] }], [1.68, 0.218, 0.214, 0.22], [1.765, 0.216, 0.212, 0.218], [1.772, 0.19, 0.19, 0.19]], { seg: 16, cap: 'none', n: 2 });
      m.paint(c[1], { rough: 0.06, metal: 0.1, glow: 0.22 }).loft([[1.768, 0.184], [1.945, 0.184]].map(([y, r]) => [y, r, r, r]), { seg: 16, cap: 'none', n: 2 });
      m.paint(c[0], steel).loft([[1.94, 0.19], [1.946, 0.216], [2.0, 0.216, { c: dark }], [2.012, 0.216, { c: c[0] }], [2.026, 0.2], [2.03, 0]].map(([y, r, e]) => [y, r, r, r, e]), { seg: 16, cap: 'none', n: 2 });
      // The wire belongs inside the glass; drawn just outside it, so that it can be seen from everywhere.
      m.paint(c[2], lit).tube(Array.from({ length: 17 }, (_, i) => { const a = i / 16 * TAU, r = 0.19; return [Math.sin(a) * r, i % 2 ? 1.915 : 1.8, -Math.cos(a) * r]; }), Array(17).fill(0.0125), { seg: 4, out: [0, 1.86, 0], cap: 'none' });
    },
  },

  'marquee-hat': {
    slot: 'hat', covers: 1, top: 0.3,
    build(m, { c }, { B, crownOf, darker }) {
      m.bone(B.head).paint(darker(c[0], 0.25), cloth);
      crownOf(m, 1.672, 0.026, 0, 12);
      m.paint(c[0], { rough: 0.35 }).block([0, 1.79, -0.02], [0.5, 0.235, 0.12], 0.02).block([0, 2.015, -0.02], [0.24, 0.05, 0.12], 0.016);
      const round = (r, n) => Array.from({ length: n }, (_, i) => [Math.sin(i / n * TAU) * r, Math.cos(i / n * TAU) * r]);
      for (const z of [-0.082, 0.042]) {
        const k = z < 0 ? -1 : 1, face = z + k * 0.003, ink = z + k * 0.006, board = { rough: 0.6, glow: 0.55 };
        m.paint(c[1], board).sheet([[[-0.195, 1.838, face], [0.195, 1.838, face]], [[-0.195, 1.972, face], [0.195, 1.972, face]]]);
        m.paint(darker(c[0], 0.5), { rough: 0.8 });                                              // two arrows and a coin: that way in
        for (const s of [-1, 1]) m.sheet([[[s * 0.165, 1.945, ink], [s * 0.125, 1.945, ink]], [[s * 0.125, 1.905, ink], [s * 0.085, 1.905, ink]], [[s * 0.165, 1.865, ink], [s * 0.125, 1.865, ink]]]);
        m.sign(round(0.05, 10), (u, v) => [u, 1.905 + v, ink]);
        m.paint(c[1], board).sign(round(0.026, 8), (u, v) => [u, 1.905 + v, ink + k * 0.003]);
        m.paint(c[2], lit);
        for (let i = 0; i < 7; i++) for (const y of [1.814, 1.998]) m.bead([(i - 3) * 0.074, y, z], 0.019, [0, 0, k]);
        for (const s of [-1, 1]) for (const y of [1.875, 1.937]) m.bead([s * 0.222, y, z], 0.019, [0, 0, k]);
        for (const x of [-0.07, 0, 0.07]) m.bead([x, 2.042, z], 0.019, [0, 0, k]);
      }
    },
  },

  'lamp-crown': {
    slot: 'hat', covers: 0, top: 0.25,
    build(m, { c }, { B, around }) {
      const iron = { rough: 0.4, metal: 0.5 };
      m.bone(B.head).paint(c[0], iron).loft([
        [1.674, ...around(1.674, 0.014), { ao: 0.6 }], [1.676, ...around(1.676, 0.04)], [1.694, ...around(1.68, 0.044), { c: c[2] }], [1.722, ...around(1.68, 0.044), { c: c[0] }], [1.74, ...around(1.68, 0.042)], [1.742, ...around(1.68, 0.02)],
      ], { seg: 18, cap: 'none', n: 2.1 });
      for (let i = 0; i < 5; i++) {                                                             // the first stands over the forehead and is the tallest
        const a = i / 5 * TAU, s = Math.sin(a), k = -Math.cos(a), h = i === 0 ? 1.955 : i === 1 || i === 4 ? 1.905 : 1.87, at = (r, y) => [s * r, y, k * r];
        m.paint(c[0], iron).tube([at(0.226, 1.725), at(0.236, 1.77), at(0.24, h - 0.045)], [0.021, 0.011, 0.011], { seg: 5, cap: 'none' });
        const [x, y, z] = at(0.241, h);
        m.loft([[h - 0.052, 0.012], [h - 0.04, 0.03], [h - 0.032, 0.028]].map(([q, r]) => [q, r, r, r, { x, z }]), { seg: 6, n: 2, cap: 'none' });
        m.paint(c[1], lit).ball([x, y, z], [0.04, 0.043, 0.04], { seg: 8, rows: 4 });
        m.paint(c[2], iron).loft([[h + 0.026, 0.034], [h + 0.05, 0.016], [h + 0.066, 0]].map(([q, r]) => [q, r, r, r, { x, z }]), { seg: 6, n: 2, cap: 'none' });
      }
    },
  },
};
