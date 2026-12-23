// The shapes of the twelve things. They are drawn in the frame of the right hand: the origin is the middle of the fist, +Y is up, -Z ahead.
// A thing has bones of its own: whatever is drawn with m.bone(PART.x) can be turned by effects.js. Everything else stays with the hand.

/** Bones of the things themselves, any numbers from 2 on. FLAG is the first of four, one behind the other. */
export const PART = { spin: 2, sway: 3, FLAG: 4 };
/** Where the parts turn, and where the effects of a thing come from: the tip. */
export const PIVOT = { umbrella: [0, 0, 0], wheel: [0, 0.4, -0.045], string: [0, 0.03, 0], spool: [0, 0.1, -0.035], pole: [0, 0, 0] };
export const TIP = {
  'hand-lantern': [0, -0.15, 0], 'paper-fan': [0, 0.26, -0.02], 'bulb-balloon': [0, 0.98, 0], 'wind-wheel': [0, 0.4, -0.08], 'bubble-wand': [0, 0.37, -0.02], 'ticket-spool': [0, 0.1, -0.14],
  sparkler: [0, 0.46, -0.16], 'party-horn': [0, 0.07, -0.36], 'stop-umbrella': [0, 1.16, 0], megaphone: [0, 0.075, -0.34], 'signal-flag': [0, 1.12, -0.1], 'pocket-radio': [0, 0.17, -0.05],
};
export const FLAG = { length: 0.56, low: 0.66, high: 1.08, segments: 4 };

const TAU = Math.PI * 2, { sin, cos } = Math;
const brass = { rough: 0.28, metal: 0.7 }, wood = { rough: 0.75 }, paper = { rough: 0.92 }, paint = { rough: 0.4 }, lit = { rough: 0.5, glow: 1 };
const rings = list => list.map(([y, r, extra]) => [y, r, r, r, extra ?? {}]);
const AHEAD = [-Math.PI / 2, 0, 0];                                          // turns +Y to -Z: for everything that points forward

export const SHAPES = {
  'hand-lantern': {
    slot: 'held',
    build(m, { c }) {
      m.paint(c[0], { rough: 0.4, metal: 0.5 }).tube([[0, -0.02, 0.055], [0, 0.028, 0.03], [0, 0.028, -0.03], [0, -0.02, -0.055], [0, -0.07, -0.045]], [0.008, 0.01, 0.01, 0.008, 0.007], { seg: 5, side: [1, 0, 0] });
      m.tube([[0, -0.02, 0.055], [0, -0.07, 0.045]], [0.008, 0.007], { seg: 5, side: [1, 0, 0] });
      m.loft(rings([[-0.095, 0.075], [-0.075, 0.05], [-0.05, 0.022]]), { seg: 8, n: 2 });
      m.paint(c[1], lit).loft(rings([[-0.225, 0.05], [-0.16, 0.062], [-0.095, 0.052]]), { seg: 8, n: 2 });
      m.paint(c[0], { rough: 0.4, metal: 0.5 }).loft(rings([[-0.26, 0.07], [-0.225, 0.062]]), { seg: 8, n: 2, flat: true });
      for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * TAU, x = sin(a), z = cos(a); m.tube([[x * 0.062, -0.23, z * 0.062], [x * 0.071, -0.16, z * 0.071], [x * 0.062, -0.085, z * 0.062]], [0.006, 0.006, 0.006], { seg: 3 }); }
    },
  },

  'paper-fan': {
    slot: 'held',
    build(m, { c }, { darker }) {
      // Eleven folds, seen flat from the front and from behind.
      const folds = 11, wide = 1.22, at = (i, r) => { const a = (i / folds - 0.5) * 2 * wide; return [sin(a) * r, -0.05 + cos(a) * r, (i % 2 ? 0.014 : -0.014) * (r / 0.32)]; };
      const row = r => Array.from({ length: folds + 1 }, (_, i) => at(i, r));
      m.paint(c[0], paper).sheet([row(0.13), row(0.235), row(0.237), row(0.3), row(0.302), row(0.325)], { colors: [c[0], c[0], c[1], c[1], c[0]] });
      m.paint(c[2], wood);
      for (let i = 0; i <= folds; i += 1) { const [x, y, z] = at(i, 0.15); if (i % 2 === 0 || i === folds) m.tube([[0, -0.055, 0], [x, y, z]], [[0.007, 0.004], [0.009, 0.004]], { seg: 4 }); }
      for (const i of [0, folds]) m.tube([[0, -0.07, 0], at(i, 0.33)], [[0.013, 0.007], [0.011, 0.007]], { seg: 4 });
      m.paint(c[1], paint).bead([0, -0.052, -0.012], 0.014).paint(darker(c[1], 0.1), paper).tube([[0, -0.07, 0], [0.006, -0.13, 0.004], [0, -0.19, 0]], [0.004, 0.005, 0.014], { seg: 4 });
    },
  },

  'bulb-balloon': {
    slot: 'held',
    build(m, { c }, { lighter }) {
      const skin = (x, y) => [1, PART.sway, Math.min(1, Math.max(0, (y - 0.03) / 0.5))];
      m.paint(c[2], { rough: 0.8 }).tube([[0, -0.09, 0.01], [0, 0.03, 0], [0.012, 0.3, 0.006], [-0.008, 0.55, -0.004], [0, 0.74, 0]], [0.0045, 0.005, 0.0045, 0.0045, 0.0045], { seg: 3, skin });
      m.bone(PART.sway);
      // A screw cap below, a round glass above: a lamp that flies.
      m.paint(c[1], { rough: 0.3, metal: 0.6 }).loft(rings([[0.725, 0.018], [0.745, 0.05], [0.76, 0.045], [0.775, 0.056], [0.79, 0.048], [0.805, 0.06], [0.825, 0.062]]), { seg: 9, n: 2 });
      m.paint(c[0], { rough: 0.16, glow: 0.42 }).loft(rings([[0.822, 0.064], [0.88, 0.115], [0.96, 0.186], [1.05, 0.212], [1.14, 0.182], [1.205, 0.105], [1.228, 0]]), { seg: 12, n: 2, cap: 'none' });
      m.paint(lighter(c[0], 0.75), { rough: 0.2, glow: 0.7 }).place([-0.092, 1.105, -0.155], [0.5, 0.55, 0.5], [1, 1.7, 0.4], () => m.ball([0, 0, 0], [0.022, 0.026, 0.022], { seg: 6, rows: 3 }));
    },
  },

  'wind-wheel': {
    slot: 'held',
    build(m, { c }, { darker }) {
      m.paint(c[1], wood).tube([[0, -0.16, 0], [0, 0.42, 0]], [0.011, 0.009], { seg: 6 });
      for (const y of [-0.1, 0.12, 0.2, 0.28]) m.paint(c[0], paint).tube([[0, y, 0], [0, y + 0.035, 0]], [0.013, 0.013], { seg: 6, cap: 'none' });
      const [, y, z] = PIVOT.wheel;
      m.bone(PART.spin);
      // Six sails, each folded over towards the hub so that it catches the wind.
      for (let i = 0; i < 6; i++) m.place([0, y, z], [0, 0, i / 6 * TAU], 1, () => {
        const main = i % 2 ? c[2] : c[0];
        m.paint(main, { rough: 0.55 }).sheet([[[0, 0.012, 0.012], [0.012, 0.006, 0.012]], [[-0.012, 0.13, 0.012], [0.07, 0.1, -0.004]], [[0.006, 0.225, 0.008], [0.106, 0.142, -0.026]]]);
        m.paint(darker(main, 0.22), { rough: 0.55 }).sheet([[[0.106, 0.142, -0.026], [0.07, 0.1, -0.004]], [[0.075, 0.07, -0.046], [0.045, 0.05, -0.03]], [[0.008, 0.008, -0.024], [0.004, 0, -0.022]]]);
      });
      m.paint(c[1], { rough: 0.3 }).ball([0, y, z - 0.03], [0.026, 0.026, 0.018], { seg: 7, rows: 3 });
    },
  },

  'bubble-wand': {
    slot: 'held',
    build(m, { c }, { darker }) {
      m.paint(c[0], { rough: 0.25 }).tube([[0, -0.13, 0.02], [0, 0.05, 0], [0, 0.24, -0.018]], [0.015, 0.012, 0.01], { seg: 6 }).ball([0, -0.14, 0.021], [0.021, 0.021, 0.021], { seg: 6, rows: 3 });
      for (const y of [0.09, 0.125, 0.16]) m.paint(c[1], { rough: 0.25 }).tube([[0, y, -0.004 - y * 0.05], [0, y + 0.014, -0.005 - y * 0.05]], [0.018, 0.018], { seg: 6 });
      // The ring is a flower of five, so that it reads from afar.
      const n = 20, ring = Array.from({ length: n + 1 }, (_, i) => { const a = i / n * TAU, r = 0.1 + 0.017 * cos(a * 5); return [sin(a) * r, 0.36 + cos(a) * r, -0.02]; });
      m.paint(c[1], { rough: 0.25 }).tube(ring, ring.map(() => 0.0125), { seg: 5, side: [0, 0, 1], cap: 'none' });
      m.paint(darker('#bfe9f5', 0.1), { rough: 0.05, glow: 0.28 });              // the film of soap
      m.sign(ring.slice(0, n).map(([x, y]) => [x * 0.93, 0.36 + (y - 0.36) * 0.93]), (u, v) => [u, v, -0.02]);
    },
  },

  'ticket-spool': {
    slot: 'held',
    build(m, { c }, { darker }) {
      const [, y, z] = PIVOT.spool;
      m.paint(c[1], { rough: 0.5 }).tube([[0, -0.1, 0], [0, 0.03, 0]], [0.021, 0.019], { seg: 7 });
      for (const s of [-1, 1]) m.tube([[0, 0.02, 0], [s * 0.068, 0.045, -0.01], [s * 0.068, y, z]], [0.012, 0.011, 0.012], { seg: 5 });
      m.bone(PART.spin).place([0, y, z], [0, 0, Math.PI / 2], 1, () => {
        m.paint(c[0], paper).loft(rings([[-0.05, 0.1], [0.05, 0.1]]), { seg: 16, n: 2, cap: 'none' });
        for (const s of [-1, 1]) m.paint(c[1], { rough: 0.5 }).loft(rings(s < 0 ? [[-0.062, 0.12], [-0.05, 0.12]] : [[0.05, 0.12], [0.062, 0.12]]), { seg: 16, n: 2, flat: true });
      });
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; m.paint(c[2], paint).disc([s * 0.064, y + cos(a) * 0.066, z + sin(a) * 0.066], 0.02, 0.006, { seg: 6, turn: [0, Math.PI / 2, 0] }); }
      // The loose end: five tickets with a bar of ink on each.
      m.bone(1);
      const way = [[0.098, -0.075], [0.03, -0.137], [-0.05, -0.15], [-0.13, -0.14], [-0.2, -0.155], [-0.265, -0.19]].map(([dy, dz]) => [y - 0.1 + dy, dz]), rows = [], colors = [];
      way.forEach(([yy, zz], i) => { rows.push([[-0.044, yy, zz], [0.044, yy, zz]]); colors.push(i % 2 ? c[2] : c[0]); if (i && i < way.length - 1) { rows.push([[-0.044, yy - 0.001, zz], [0.044, yy - 0.001, zz]]); colors.push(i % 2 ? c[0] : c[2]); } });
      m.paint(c[0], paper).sheet(rows, { colors });
      m.paint(darker(c[1], 0.1), paper);
      for (let i = 1; i < way.length; i++) { const yy = (way[i][0] + way[i - 1][0]) / 2, zz = (way[i][1] + way[i - 1][1]) / 2 - 0.003; m.sheet([[[-0.026, yy - 0.009, zz], [0.026, yy - 0.009, zz]], [[-0.026, yy + 0.009, zz], [0.026, yy + 0.009, zz]]]); }
    },
  },

  sparkler: {
    slot: 'held',
    build(m, { c }) {
      // Leans forward, away from the hair of its owner.
      m.paint(c[2], { rough: 0.7 }).tube([[0, -0.1, 0.03], [0, 0.07, -0.022]], [0.015, 0.012], { seg: 6 });
      for (const t of [0.15, 0.5, 0.85]) m.paint(c[1], paper).tube([[0, -0.1 + t * 0.17, 0.03 - t * 0.052], [0, -0.09 + t * 0.17, 0.027 - t * 0.052]], [0.0165, 0.0165], { seg: 6, cap: 'none' });
      m.paint(c[0], { rough: 0.5, metal: 0.5 }).tube([[0, 0.06, -0.02], [0, 0.24, -0.085]], [0.0055, 0.0055], { seg: 4 });
      m.paint(c[0], { rough: 1 }).tube([[0, 0.23, -0.082], [0, 0.45, -0.157]], [0.011, 0.0095], { seg: 5 });
      m.paint(c[1], lit).ball(TIP.sparkler, [0.017, 0.022, 0.017], { seg: 6, rows: 3 });
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, d = [sin(a), cos(a) * 0.94, cos(a) * 0.32], l = i % 2 ? 0.052 : 0.08; m.tube([TIP.sparkler, TIP.sparkler.map((v, k) => v + d[k] * l)], [0.0055, 0], { seg: 3, cap: 'none' }); }
    },
  },

  'party-horn': {
    slot: 'held',
    build(m, { c }, { darker }) {
      m.place([0, 0.05, 0.13], [AHEAD[0] + 0.05, 0, 0], 1, () => {
        m.paint(c[2], paint).loft(rings([[0, 0.02], [0.03, 0.013]]), { seg: 8, n: 2 });
        const bell = [[0.03, 0.014], [0.12, 0.024], [0.2, 0.034, { c: c[1] }], [0.27, 0.045, { c: c[0] }], [0.34, 0.06, { c: c[1] }], [0.4, 0.078, { c: c[0] }], [0.45, 0.104], [0.48, 0.138]];
        m.paint(c[0], { rough: 0.3, metal: 0.35 }).loft(rings(bell), { seg: 12, n: 2, cap: 'none' });
        m.paint(darker(c[0], 0.35), { rough: 0.5 }).loft(rings([[0.48, 0.137], [0.45, 0.1], [0.36, 0.05, { ao: 0.5 }], [0.33, 0, { ao: 0.3 }]]), { seg: 12, n: 2, cap: 'none' });
        m.paint(c[2], paint).loft(rings([[0.474, 0.14], [0.487, 0.146], [0.49, 0.137]]), { seg: 12, n: 2, cap: 'none' });
      });
      m.paint(c[1], { rough: 0.9 }).tube([[0, 0.02, -0.06], [0.004, -0.05, -0.066], [0, -0.13, -0.06]], [0.005, 0.007, 0.024], { seg: 5 }).bead([0, -0.045, -0.066], 0.014);
    },
  },

  'stop-umbrella': {
    slot: 'held',
    build(m, { c }, { darker }) {
      const n = 8, top = 1.3, ring = [[top, 0.03], [top - 0.035, 0.24], [top - 0.12, 0.45], [top - 0.235, 0.6]];
      m.bone(PART.spin);
      m.paint(c[2], { rough: 0.5 }).tube([[0, -0.17, 0.055], [0, -0.2, 0.03], [0, -0.185, 0.004], [0, -0.13, 0], [0, 0.06, 0]], [0.014, 0.016, 0.016, 0.016, 0.015], { seg: 6, side: [1, 0, 0] });
      m.paint('#c6bdb6', brass).tube([[0, 0.05, 0], [0, top - 0.01, 0]], [0.0095, 0.0085], { seg: 5, cap: 'none' });
      // Eight panels, taut along the ribs and hollow at the hem between them.
      const at = (a, [y, r], sag) => [sin(a) * r * (1 - sag * 0.9), y + sag * 0.55, cos(a) * r * (1 - sag * 0.9)];
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU, b = (i + 1) / n * TAU, mid = (a + b) / 2;
        m.paint(i % 2 ? c[1] : c[0], { rough: 0.7 }).sheet(ring.map((p, k) => [at(a, p, 0), at(mid, p, [0, 0.03, 0.055, 0.11][k]), at(b, p, 0)]));
        m.paint(c[2], brass).tube([at(a, [top - 0.24, 0.595], 0), at(a, [top - 0.246, 0.622], 0)], [0.007, 0.004], { seg: 3 });
        m.paint(darker('#c6bdb6', 0.3), brass).tube([[sin(a) * 0.012, top - 0.34, cos(a) * 0.012], at(a, [top - 0.105, 0.38], 0)], [0.004, 0.004], { seg: 3, cap: 'none' });
      }
      m.paint(c[2], { rough: 0.5 }).loft(rings([[top - 0.012, 0.045], [top + 0.012, 0.03], [top + 0.075, 0.009]]), { seg: 7, n: 2 });
    },
  },

  megaphone: {
    slot: 'held',
    build(m, { c }, { darker }) {
      m.paint(darker(c[0], 0.35), { rough: 0.6 }).block([0, -0.085, 0.004], [0.034, 0.13, 0.046], 0.01);
      m.paint(c[2], paint).block([0, 0.0, -0.034], [0.018, 0.034, 0.014], 0.004);
      m.place([0, 0.075, 0.14], AHEAD, 1, () => {
        m.paint(c[1], paint).loft(rings([[0, 0.05], [0.022, 0.046], [0.04, 0.034]]), { seg: 12, n: 2 });
        m.paint(c[0], { rough: 0.35 }).loft(rings([[0.036, 0.046], [0.15, 0.052], [0.2, 0.058, { c: c[1] }], [0.245, 0.068, { c: c[0] }], [0.36, 0.108], [0.44, 0.142], [0.47, 0.166]]), { seg: 14, n: 2, cap: 'none' });
        m.paint(c[1], { rough: 0.6 }).loft(rings([[0.47, 0.164], [0.44, 0.138], [0.34, 0.09, { ao: 0.7 }], [0.25, 0.05, { ao: 0.45 }]]), { seg: 14, n: 2, cap: 'none' });
        m.paint(c[2], { rough: 0.3, metal: 0.4 }).loft(rings([[0.462, 0.169], [0.476, 0.175], [0.482, 0.165]]), { seg: 14, n: 2, cap: 'none' });
        m.paint(c[2], lit).ball([0, 0.26, 0], [0.038, 0.045, 0.038], { seg: 8, rows: 3 });
      });
      m.paint(c[2], { rough: 0.8 }).tube([[0, 0.02, 0.11], [0.01, -0.06, 0.13], [0, -0.13, 0.085], [0, -0.09, 0.03]], [0.006, 0.007, 0.007, 0.006], { seg: 4, side: [1, 0, 0] });
    },
  },

  'signal-flag': {
    slot: 'held',
    build(m, { c }, { mix }) {
      m.paint(c[2], wood).tube([[0, -0.3, 0], [0, 1.12, 0]], [0.014, 0.011], { seg: 6 });
      m.paint('#ffd27a', brass).ball([0, 1.14, 0], [0.024, 0.028, 0.024], { seg: 7, rows: 4 });
      for (const y of [FLAG.low - 0.01, FLAG.high]) m.tube([[0, y, 0], [0, y + 0.02, 0]], [0.0165, 0.0165], { seg: 6 });
      // The cloth flies backwards from the pole. Its four parts hang one behind the other, see wave() in effects.js.
      const { length, low, high, segments: n } = FLAG, steps = n * 2, z = i => 0.012 + i / steps * length;
      const skin = (x, y, zz) => { const k = Math.max(0, (zz - 0.012) / length * n), part = Math.min(n - 1, Math.floor(k - 0.5)); return part < 0 ? [1, PART.FLAG, Math.min(1, k * 2)] : [PART.FLAG + part, PART.FLAG + Math.min(n - 1, part + 1), Math.min(1, Math.max(0, k - 0.5 - part))]; };
      const bands = [low, mix(low, high, 0.32), mix(low, high, 0.68), high];
      for (let b = 0; b < 3; b++) m.paint(b === 1 ? c[1] : c[0], { rough: 0.8 }).sheet(Array.from({ length: steps + 1 }, (_, i) => [[0, bands[b], z(i)], [0, bands[b + 1], z(i)]]), { skin });
      const middle = (low + high) / 2, eye = Array.from({ length: 12 }, (_, i) => [sin(i / 12 * TAU) * 0.13, cos(i / 12 * TAU) * 0.13]);
      for (const s of [-1, 1]) m.paint(c[0], { rough: 0.8 }).sign(s < 0 ? eye : [...eye].reverse(), (u, v) => [s * 0.004, middle + v, length * 0.5 + u], { skin });
    },
  },

  'pocket-radio': {
    slot: 'held',
    build(m, { c }, { darker }) {
      // Carried upright on the palm, its face turned to the people ahead.
      m.paint(c[0], { rough: 0.35 }).block([0, 0.03, -0.01], [0.25, 0.185, 0.088], 0.022);
      m.paint(c[1], { rough: 0.55 }).block([0, 0.05, -0.0545], [0.222, 0.145, 0.012], 0.005);
      m.paint(darker(c[0], 0.45), { rough: 0.8 }).disc([0.05, 0.122, -0.064], 0.056, 0.008, { seg: 14 });
      for (const r of [0.044, 0.028]) m.paint(c[1], { rough: 0.6 }).disc([0.05, 0.122, -0.068 - (0.044 - r) * 0.12], r, 0.005, { seg: 12 });
      m.paint(darker(c[0], 0.3), { rough: 0.6 }).disc([0.05, 0.122, -0.073], 0.014, 0.008, { seg: 8 });
      m.paint(c[2], lit).block([-0.057, 0.14, -0.062], [0.076, 0.036, 0.006], 0.002);
      m.paint(c[0], paint).block([-0.066, 0.142, -0.0665], [0.005, 0.032, 0.004], 0.001);
      for (const x of [-0.082, -0.035]) m.paint(c[0], brass).disc([x, 0.092, -0.066], 0.019, 0.018, { seg: 9 });
      m.paint('#c6bdb6', brass).tube([[0.105, 0.205, 0.012], [0.17, 0.42, 0.03]], [0.0055, 0.0035], { seg: 4 }).bead([0.172, 0.425, 0.03], 0.011);
      m.paint(c[1], { rough: 0.6 }).tube([[-0.1, 0.205, -0.01], [-0.075, 0.252, -0.01], [0.055, 0.252, -0.01], [0.08, 0.205, -0.01]], [0.009, 0.009, 0.009, 0.009], { seg: 5 });
    },
  },
};
