// Seven things for the face. Eyes sit at EYE_Y, 0.076 to each side; the face looks towards -Z and starts at about z -0.19.

const TAU = Math.PI * 2;
const brass = { rough: 0.3, metal: 0.65 };

/** The two arms of a pair of glasses. */
const temples = (m, y) => m.both(() => m.tube([[0.14, y + 0.01, -0.17], [0.2, y + 0.01, -0.07], [0.203, y, 0.03]], [[0.009, 0.006], [0.01, 0.006], [0.008, 0.005]], { seg: 4, side: [1, 0, 0], cap: 'none' }));
/** Points of a strap around the head from one angle to another; y is a function of the angle. */
const strap = (onSkull, from, to, count, y, off) => Array.from({ length: count }, (_, i) => { const a = from + (to - from) * i / (count - 1); return onSkull(a, y(a), off); });

export const FACE = {
  'two-tone-specs': {
    slot: 'face', any: true,
    build(m, { c }, { B, EYE_Y: y }) {
      const at = (x, yy, off) => [x, yy, -0.2 - off + Math.max(0, Math.abs(x) - 0.06) * 0.42];
      const card = (x0, x1, off) => m.sheet([y - 0.036, y + 0.038].map(yy => [0, 0.5, 1].map(t => at(x0 + (x1 - x0) * t, yy, off))));
      m.bone(B.head).paint(c[0], { rough: 0.9 });
      m.tube([-0.158, -0.08, 0, 0.08, 0.158].map(x => at(x, y, 0.002)), [[0.05, 0.007], [0.062, 0.007], [0.046, 0.007], [0.062, 0.007], [0.05, 0.007]], { seg: 6, side: [0, 0, 1] });
      temples(m, y);
      m.paint(c[1], { rough: 0.15, glow: 0.3 }); card(0.026, 0.138, 0.013);
      m.paint(c[2], { rough: 0.15, glow: 0.3 }); card(-0.026, -0.138, 0.013);
    },
  },

  loupe: {
    slot: 'face', any: true,
    build(m, { c }, { B, onSkull, darker, EYE_Y: y }) {
      m.bone(B.head).paint(c[0], { rough: 0.8 }).tube(strap(onSkull, 0.42, TAU - 0.02, 11, a => y + 0.02 + Math.sin((a - 0.42) / 2) * 0.05, 0.016), Array(11).fill([0.018, 0.006]), { seg: 4, out: [0, y, 0], cap: 'none' });
      m.tube([[0, y + 0.02, -0.2], [0.03, y + 0.034, -0.21]], [[0.016, 0.006], [0.016, 0.006]], { seg: 4, side: [0, 0, 1] });
      m.place([0.076, y, -0.2], [0.02, -0.2, 0], 1, () => {
        m.paint(darker(c[1], 0.35), brass).disc([0, 0, -0.005], 0.062, 0.04, { seg: 12 });
        m.paint(c[1], brass).disc([0, 0, -0.042], 0.05, 0.05, { seg: 12 }).disc([0, 0, -0.075], 0.066, 0.026, { seg: 12 });
        m.paint(c[2], { rough: 0.05, metal: 0.2, glow: 0.35 }).disc([0, 0, -0.088], 0.052, 0.012, { seg: 12 });
      });
    },
  },

  'brush-moustache': {
    slot: 'face', any: true, hides: ['beard'],
    build(m, { c }, { B, lighter }) {
      const y = 1.474;
      m.bone(B.head).both(() => {
        m.paint(c[1], brass).tube([[0, y, -0.206], [0.034, y - 0.002, -0.206]], [[0.021, 0.018], [0.025, 0.02]], { seg: 6, cap: 'none' });
        m.paint(lighter(c[0], 0.06), { rough: 0.95 }).tube([[0.032, y - 0.002, -0.206], [0.072, y - 0.008, -0.2], [0.112, y + 0.004, -0.178]], [[0.023, 0.018], [0.036, 0.024], [0.034, 0.022]], { seg: 6, cap: 'none' });
        m.paint(c[2], { rough: 0.25 }).tube([[0.106, y + 0.002, -0.182], [0.135, y + 0.018, -0.162], [0.168, y + 0.06, -0.142]], [[0.037, 0.025], [0.028, 0.02], 0], { seg: 6, cap: 'none' });
      });
    },
  },

  'wiper-goggles': {
    slot: 'face', any: true,
    build(m, { c }, { B, onSkull, darker, EYE_Y }) {
      const y = EYE_Y + 0.004, out = [0, y, 0], seven = [-1.05, -0.7, -0.35, 0, 0.35, 0.7, 1.05];
      m.bone(B.head).paint(darker(c[0], 0.45), { rough: 0.9 }).tube(strap(onSkull, 0.95, TAU - 0.95, 9, () => y + 0.006, 0.018), Array(9).fill([0.024, 0.007]), { seg: 4, out, cap: 'none' });
      m.paint(c[0], { rough: 0.4 }).tube(seven.map(a => onSkull(a, y, 0.022)), [[0.046, 0.018], [0.064, 0.02], [0.068, 0.02], [0.06, 0.02], [0.068, 0.02], [0.064, 0.02], [0.046, 0.018]], { seg: 8, out });
      m.paint(c[1], { rough: 0.05, metal: 0.45, glow: 0.12 }).tube(seven.map(a => onSkull(a * 0.9, y, 0.036)), [[0.03, 0.01], [0.047, 0.012], [0.05, 0.012], [0.044, 0.012], [0.05, 0.012], [0.047, 0.012], [0.03, 0.01]], { seg: 6, out });
      // The arm turns at the top middle and rests halfway across the glass.
      m.paint(darker(c[2], 0.5), brass).disc([0, y + 0.056, -0.226], 0.018, 0.02, { seg: 7 });
      m.paint(c[2], { rough: 0.4, glow: 0.1 }).tube([onSkull(0, y + 0.056, 0.054), onSkull(0.2, y + 0.016, 0.056), onSkull(0.42, y - 0.03, 0.058)], [0.006, 0.006, 0.006], { seg: 4 });
      m.tube([onSkull(0.12, y - 0.036, 0.055), onSkull(0.42, y - 0.024, 0.06), onSkull(0.68, y + 0.028, 0.055)], [[0.009, 0.006], [0.011, 0.007], [0.009, 0.006]], { seg: 4 });
    },
  },

  'dust-mask': {
    slot: 'face', any: true, hides: ['beard'],
    build(m, { c }, { B, onSkull, darker }) {
      const y = 1.452;
      m.bone(B.head).paint(darker(c[0], 0.45), { rough: 0.9 }).tube(strap(onSkull, 0.6, TAU - 0.6, 9, a => 1.47 + Math.sin((a - 0.6) / (TAU - 1.2) * Math.PI) * 0.1, 0.014), Array(9).fill([0.013, 0.005]), { seg: 4, out: [0, 1.5, 0], cap: 'none' });
      m.paint(c[0], { rough: 0.75 }).loft([[1.366, 0.05, 0.03, 0.02], [1.385, 0.1, 0.07, 0.04], [1.44, 0.122, 0.092, 0.05], [1.49, 0.09, 0.08, 0.04], [1.522, 0.038, 0.05, 0.03]].map(([h, x, f, k]) => [h, x, f, k, { z: -0.135 }]), { seg: 12, n: 2 });
      m.both(() => m.place([0.088, y - 0.02, -0.188], [0.12, -0.75, 0], 1, () => {
        m.paint(c[1], { rough: 0.32, metal: 0.5 }).disc([0, 0, -0.012], 0.054, 0.056, { seg: 10 });
        m.paint(c[2], { rough: 0.6 }).disc([0, 0, -0.038], 0.038, 0.012, { seg: 9 });
      }));
    },
  },

  'neon-specs': {
    slot: 'face', any: true,
    build(m, { c }, { B, EYE_Y: y }) {
      const z = x => -0.21 + Math.max(0, Math.abs(x) - 0.06) * 0.36, tube = { rough: 0.35, glow: 1 };
      const ring = points => { const list = [...points, points[0], points[1]]; m.tube(list.map(([x, v]) => [x, v, z(x)]), list.map(() => 0.0105), { seg: 4, side: [0, 0, 1], cap: 'none' }); };
      m.bone(B.head).paint(c[0], tube); ring(Array.from({ length: 11 }, (_, i) => [0.082 + Math.sin(i / 11 * TAU) * 0.064, y + Math.cos(i / 11 * TAU) * 0.064]));
      // A triangle with soft corners, two points to a corner.
      m.paint(c[1], tube); ring([[-0.071, 0.078], [-0.095, 0.078], [-0.158, -0.036], [-0.146, -0.056], [-0.022, -0.056], [-0.01, -0.036]].map(([x, v]) => [x, y + v]));
      m.paint(c[2], { rough: 0.4 }); temples(m, y + 0.01);
      m.tube([[-0.026, y, -0.21], [0, y + 0.014, -0.216], [0.026, y + 0.012, -0.21]], [0.008, 0.009, 0.008], { seg: 4 });
    },
  },

  'score-visor': {
    slot: 'face', any: true,
    build(m, { c }, { B, onSkull, lighter, EYE_Y }) {
      const y = EYE_Y + 0.004, out = [0, y, 0], arc = [-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2], glow = { rough: 0.4, glow: 1 };
      m.bone(B.head).paint(c[0], { rough: 0.3, metal: 0.3 }).tube(arc.map(a => onSkull(a, y, 0.022)), Array(7).fill([0.074, 0.018]), { seg: 6, out });
      m.paint('#0b0d18', { rough: 0.12, metal: 0.3 }).tube(arc.map(a => onSkull(a * 0.94, y, 0.034)), Array(7).fill([0.056, 0.012]), { seg: 6, out });
      m.paint(lighter(c[0], 0.12), { rough: 0.4 }).both(() => m.disc([0.206, y, -0.03], 0.05, 0.03, { seg: 8, turn: [0, Math.PI / 2, 0] }));
      // I D A, the initials at the top of every table. u runs to the reader's right, which is the wearer's left.
      const at = ([u, v]) => onSkull(-u, y + v, 0.05), line = (a, b) => m.tube([at(a), at(b)], [[0.0075, 0.004], [0.0075, 0.004]], { seg: 4, out });
      m.paint(c[1], glow);
      line([-0.5, -0.026], [-0.5, 0.036]);
      for (const [a, b] of [[[-0.16, -0.026], [-0.16, 0.036]], [[-0.17, 0.034], [0.04, 0.026]], [[0.09, 0.03], [0.09, -0.02]], [[-0.17, -0.024], [0.04, -0.017]]]) line(a, b);
      for (const [a, b] of [[[0.36, -0.026], [0.5, 0.038]], [[0.5, 0.038], [0.64, -0.026]], [[0.42, -0.006], [0.58, -0.006]]]) line(a, b);
      m.paint(c[2], glow).tube([-0.8, -0.4, 0, 0.4, 0.8].map(a => onSkull(a, y - 0.05, 0.043)), Array(5).fill([0.007, 0.006]), { seg: 4, out });
    },
  },
};
