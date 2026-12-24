// The six things to wear from the prize counter. Shapes for app.avatars.piece, one per item id; the tools are explained in client/kernel/avatars-pieces.js. Owner: W16.4.

const TAU = Math.PI * 2;
const paper = { rough: 0.92 }, velvet = { rough: 0.95 }, brass = { rough: 0.3, metal: 0.65 }, lit = { rough: 0.4, glow: 1 }, enamel = { rough: 0.4 };
const turnAt = (i, n) => { const a = i / n * TAU; return [Math.sin(a), -Math.cos(a)]; };

export const CLOTHES = {
  // A strip of tickets with a zigzag cut, closed at the back, a little too large and a little askew.
  'arcade:paper-crown': {
    slot: 'hat', covers: 0, top: 0.13,
    build(m, { c }, { B, around, darker }) {
      const n = 26, ring = (y, off, high) => Array.from({ length: n + 1 }, (_, i) => { const [s, z] = turnAt(i, n), [rx, rf, rb] = around(1.69, off); return [s * rx, typeof high === 'number' ? (i % 2 ? high : y) : y, z * (z < 0 ? rf : rb)]; });
      m.bone(B.head).place([0, 0.012, 0], [0.04, 0, -0.07], 1, () => {
        m.paint(c[0], paper).sheet([ring(1.672, 0.03), ring(1.7, 0.036), ring(1.702, 0.036), ring(1.722, 0.04), ring(1.724, 0.04), ring(1.762, 0.052, 1.885)], { colors: [c[0], c[0], c[1], c[1], c[0]] });
        for (let i = 1; i < n; i += 2) { const [s, z] = turnAt(i, n), [rx, rf, rb] = around(1.69, 0.05); m.paint(i % 4 === 1 ? c[1] : darker(c[0], 0.25), paper).bead([s * (rx + 0.004), 1.79, z * ((z < 0 ? rf : rb) + 0.004)], 0.015, [s, 0, z]); }
      });
    },
  },

  // Two rings of pleated ribbon with a button, and two tails.
  'arcade:rosette': {
    slot: 'neck',
    build(m, { c }, { B, chest, darker }) {
      const [x, y, z] = chest(0.088, 1.19, 0.014);
      m.bone(B.chest).place([x, y, z], [0, -0.34, 0], 1, () => {
        for (const [s, color] of [[-1, c[0]], [1, c[1]]]) m.paint(color, { rough: 0.6 }).sheet([[[s * 0.02 - 0.026, -0.03, 0.002], [s * 0.02 + 0.026, -0.03, 0.002]], [[s * 0.044 - 0.03, -0.165, -0.004], [s * 0.044 + 0.03, -0.185, -0.004]]]);
        const pleats = (from, to, r, color, waves) => m.paint(color, { rough: 0.55 }).place([0, 0, 0], [-Math.PI / 2, 0, 0], 1, () => m.loft([[from, r * 0.7], [(from + to) / 2, r, r, r, { c: darker(color, 0.12) }], [to, r * 0.55, r * 0.55, r * 0.55, { c: color }], [to, 0, 0]], { seg: waves * 2, exact: true, n: 2, wave: [waves, 0.09], cap: 'none' }));
        pleats(-0.004, 0.02, 0.088, c[0], 13);
        pleats(0.014, 0.034, 0.06, c[1], 11);
        m.paint(c[2], brass).disc([0, 0, -0.036], 0.029, 0.014, { seg: 10 });
      });
    },
  },

  // A brass bow, two round cups, the little trumpet to speak into and a lamp that says: line open.
  'arcade:headset': {
    slot: 'hat', covers: 0, top: 0.1,
    build(m, { c }, { B, around, darker }) {
      const [rx] = around(1.6, 0.034), bow = [];
      for (let i = 0; i <= 12; i++) { const a = (i / 12 - 0.5) * Math.PI; bow.push([Math.sin(a) * rx, 1.6 + Math.cos(a) * 0.272, 0.012]); }
      m.bone(B.head).paint(c[1], brass).tube(bow, bow.map(() => [0.024, 0.008]), { seg: 5, side: [0, 0, 1], out: [0, 1.6, 0.012] });
      m.both(() => {
        m.paint(c[0], enamel).disc([rx + 0.012, 1.595, 0.012], 0.074, 0.05, { seg: 14, turn: [0, Math.PI / 2, 0] });
        m.paint(c[1], brass).disc([rx + 0.04, 1.595, 0.012], 0.042, 0.018, { seg: 10, turn: [0, Math.PI / 2, 0] });
      });
      m.paint(c[1], brass).tube([[rx + 0.03, 1.55, -0.02], [rx + 0.012, 1.48, -0.12], [0.09, 1.45, -0.236]], [0.008, 0.008, 0.008], { seg: 4 });
      m.paint(c[0], enamel).tube([[0.1, 1.451, -0.226], [0.05, 1.447, -0.262]], [0.014, 0.034], { seg: 8 });
      m.paint(darker(c[0], 0.2), enamel).tube([[-rx - 0.012, 1.655, 0.012], [-rx - 0.012, 1.7, 0.012]], [0.02, 0.018], { seg: 6 });
      m.paint(c[2], lit).ball([-rx - 0.012, 1.722, 0.012], [0.026, 0.032, 0.026], { seg: 7, rows: 4 });
    },
  },

  // A bag of water on a string. The fish is a little thicker than the bag, so it is seen from both sides.
  'arcade:goldfish': {
    slot: 'held',
    build(m, { c }, { lighter, darker }) {
      m.paint(c[2], { rough: 0.7 }).tube([[0, 0.035, 0], [0, -0.055, 0]], [0.007, 0.007], { seg: 4 });
      m.tube([[-0.034, -0.066, 0], [0.034, -0.066, 0]], [0.015, 0.015], { seg: 5 });
      m.paint(lighter(c[1], 0.3), { rough: 0.2 }).loft([[-0.128, 0.05, 0.022, 0.022], [-0.075, 0.018, 0.012, 0.012], [-0.035, 0.052, 0.012, 0.012]], { seg: 9, n: 2, wave: [5, 0.12] });
      m.paint(c[1], { rough: 0.07, glow: 0.24 }).loft([[-0.392, 0.05, 0.026, 0.026], [-0.375, 0.104, 0.04, 0.04], [-0.29, 0.132, 0.05, 0.05], [-0.19, 0.108, 0.042, 0.042, { c: lighter(c[1], 0.45) }], [-0.126, 0.048, 0.022, 0.022]], { seg: 14, n: 2.1 });
      m.paint(c[0], { rough: 0.25, glow: 0.32 }).ball([-0.012, -0.288, 0], [0.056, 0.036, 0.064], { seg: 9, rows: 5 });
      m.tube([[0.03, -0.288, 0], [0.062, -0.286, 0], [0.1, -0.282, 0]], [[0.016, 0.052], [0.014, 0.054], [0.05, 0.054]], { seg: 6, side: [0, 1, 0] });
      for (const z of [-1, 1]) {
        m.paint('#f5ecdd', { rough: 0.3 }).ball([-0.036, -0.276, z * 0.054], [0.013, 0.013, 0.008], { seg: 6, rows: 3 });
        m.paint('#14121c', { rough: 0.2 }).bead([-0.038, -0.276, z * 0.061], 0.007, [0, 0, z]);
        m.paint(darker(c[0], 0.18), { rough: 0.35 }).sheet([[[0.0, -0.283, z * 0.066], [0.0, -0.301, z * 0.066]], [[0.03, -0.272, z * 0.07], [0.03, -0.316, z * 0.07]]]);
        for (const [x, y, r] of [[0.055, -0.225, 0.008], [0.044, -0.198, 0.006], [-0.066, -0.215, 0.006]]) m.paint('#ffffff', { rough: 0.1, glow: 0.4 }).bead([x, y, z * 0.044], r, [0, 0, z]);
      }
    },
  },

  // A whole machine, half a metre tall, on two straps: whoever walks behind you can nearly play it.
  'arcade:backpack-cabinet': {
    slot: 'back',
    build(m, { c }, { B, b, bulk, straps, torsoAt, darker, lighter }) {
      const z = torsoAt(b, 1.12)[2] + 0.012 + bulk, wood = { rough: 0.55 }, deep = darker(c[0], 0.35);
      m.bone(B.chest);
      straps(m, { color: deep, b, bulk, z });
      m.place([0, 0.82, z], null, 1, () => {
        m.paint(c[0], wood);
        for (const s of [-1, 1]) m.block([s * 0.162, 0, 0.115], [0.022, 0.6, 0.23], 0.008);
        m.paint(deep, wood).block([0, 0.01, 0.085], [0.302, 0.57, 0.16], 0.008).block([0, 0.02, 0.16], [0.302, 0.2, 0.06], 0.008);
        m.paint('#07060d', { rough: 0.3 }).block([0, 0.262, 0.166], [0.28, 0.2, 0.012], 0.004);
        m.paint(c[2], { rough: 0.3, glow: 0.75 }).block([0, 0.278, 0.172], [0.236, 0.168, 0.01], 0.006);
        m.paint('#0d2b2c', { rough: 0.4 });                                              // on the glass: three houses, a lamp and the line below them
        for (const [x, w, h] of [[-0.078, 0.05, 0.07], [-0.012, 0.05, 0.1], [0.052, 0.044, 0.056]]) m.block([x, 0.3, 0.179], [w, h, 0.006], 0.001);
        m.block([0, 0.29, 0.179], [0.21, 0.008, 0.006], 0.001);
        m.paint(c[1], lit).bead([0.088, 0.39, 0.182], 0.013, [0, 0, 1]);
        m.paint(c[1], { rough: 0.4, glow: 0.85 }).block([0, 0.482, 0.17], [0.3, 0.092, 0.05], 0.008);
        m.paint(deep, wood);
        for (const [x, w] of [[-0.09, 0.05], [-0.024, 0.05], [0.05, 0.07]]) m.block([x, 0.508, 0.198], [w, 0.04, 0.004], 0.001);
        m.paint(lighter(c[0], 0.12), wood).block([0, 0.212, 0.2], [0.302, 0.026, 0.09], 0.008);
        m.paint(c[1], brass).tube([[-0.07, 0.236, 0.205], [-0.074, 0.278, 0.21]], [0.006, 0.006], { seg: 4 });
        m.paint('#ff4f7b', enamel).ball([-0.075, 0.288, 0.211], [0.017, 0.017, 0.017], { seg: 7, rows: 4 });
        for (const [x, color] of [[0.03, '#38d6c4'], [0.08, '#ff7a3d']]) m.paint(color, { rough: 0.35, glow: 0.5 }).bead([x, 0.24, 0.206], 0.016, [0, 1, 0]);
        m.paint(c[1], brass).block([0, 0.075, 0.19], [0.07, 0.085, 0.01], 0.004);
        m.paint('#07060d', { rough: 0.5 }).block([0, 0.112, 0.197], [0.008, 0.03, 0.005], 0.001);
      });
    },
  },

  // The roof of the Tuppenny: velvet, four ribs of brass, twelve bulbs that burn and one on top.
  'arcade:house-crown': {
    slot: 'hat', covers: 1, top: 0.3,
    build(m, { c }, { B, around, darker, lighter }) {
      m.bone(B.head).paint(c[0], velvet).loft([[1.7, 0.225, 0.225, 0.225, { ao: 0.6 }], [1.79, 0.262, 0.262, 0.262], [1.88, 0.232, 0.232, 0.232], [1.95, 0.142, 0.142, 0.142], [1.985, 0.04, 0.04, 0.04], [1.99, 0, 0]], { seg: 16, n: 2, cap: 'none', wave: [8, 0.035] });
      m.paint(c[1], brass).loft([[1.652, ...around(1.652, 0.012), { ao: 0.5 }], [1.652, 0.25, 0.25, 0.25], [1.668, 0.262, 0.262, 0.262, { c: lighter(c[1], 0.2) }], [1.735, 0.262, 0.262, 0.262, { c: darker(c[1], 0.25) }], [1.75, 0.248, 0.248, 0.248], [1.752, 0.215, 0.215, 0.215]], { seg: 18, n: 2, cap: 'none' });
      for (let i = 0; i < 8; i++) {
        const [s, z] = turnAt(i, 8);
        if (i % 2 === 0) m.paint(c[1], brass).tube([[s * 0.252, 1.735, z * 0.252], [s * 0.284, 1.81, z * 0.284], [s * 0.244, 1.905, z * 0.244], [s * 0.12, 1.985, z * 0.12], [0, 2.005, 0]], [[0.016, 0.009], [0.016, 0.009], [0.015, 0.008], [0.013, 0.008], [0.012, 0.008]], { seg: 4, out: [0, 1.8, 0], cap: 'none' });
        else { m.paint(c[1], brass).tube([[s * 0.254, 1.74, z * 0.254], [s * 0.264, 1.815, z * 0.264]], [[0.034, 0.008], 0], { seg: 4, out: [0, 1.76, 0], cap: 'none' }); }
      }
      m.paint(c[2], lit);
      for (let i = 0; i < 12; i++) { const [s, z] = turnAt(i + 0.5, 12); m.ball([s * 0.272, 1.702, z * 0.272], [0.026, 0.026, 0.026], { seg: 6, rows: 3 }); }
      m.paint(c[1], brass).loft([[1.995, 0.03], [2.012, 0.042], [2.03, 0.026]].map(([y, r]) => [y, r, r, r]), { seg: 8, n: 2 });
      m.paint(c[2], lit).ball([0, 2.066, 0], [0.044, 0.05, 0.044], { seg: 8, rows: 5 });
    },
  },
};
