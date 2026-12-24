// The six keepsakes from the prize counter, and the ticket: models for economy.look, half a metre at most, standing on y = 0, front to +Z. Owner: W16.4.
// Few finishes on purpose, so that a whole counter of them melts into a handful of draw calls.

const TAU = Math.PI * 2;
const matt = color => ({ color, rough: 0.7 }), smooth = color => ({ color, rough: 0.33 }), BRASS = { color: '#c99a45', metal: 0.75, rough: 0.33 }, SILVER = { color: '#ccd6de', metal: 0.75, rough: 0.33 };
const shine = color => ({ color, glow: true, glowPower: 1.3 }), GLASS = { color: '#d5ecf5', opacity: 0.24, rough: 0.05, rim: 0.9 };

/** What the kit does not have: eggs, flat outlines, and numbers made of bars. */
function tools(kit) {
  const { THREE } = kit, turned = (mesh, [x = 0, y = 0, z = 0] = []) => { mesh.rotation.set(x, y, z); return mesh; };
  const egg = (r, mat, at, turn) => { const e = kit.ball(1, kit.mat(mat), at); e.geometry = new THREE.SphereGeometry(1, 12, 8); e.scale.set(...r); return turned(e, turn); };
  const flat = (points, depth, mat, at = [0, 0, 0], turn) => {
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(points.map(p => new THREE.Vector2(...p))), { depth, bevelEnabled: false }).translate(0, 0, -depth / 2), kit.mat(mat));
    m.position.set(...at);
    return turned(m, turn);
  };
  // the seven bars of a number: top, upper left, upper right, middle, lower left, lower right, foot
  const BARS = [[0, 1, 1, 0], [-0.5, 0.5, 0, 1], [0.5, 0.5, 0, 1], [0, 0, 1, 0], [-0.5, -0.5, 0, 1], [0.5, -0.5, 0, 1], [0, -1, 1, 0]], DIGITS = { 1: [2, 5], 2: [0, 2, 3, 4, 6], 7: [0, 2, 5] };
  const digit = (n, size, mat, [x, y, z]) => DIGITS[n].map(i => { const [bx, by, wide] = BARS[i], t = size * 0.2; return kit.box(wide ? size * 0.62 : t, wide ? t : size * 0.56, 0.012, kit.mat(mat), [x + bx * size * 0.5, y + by * size * 0.5, z], { bevel: 0 }); });
  return { egg, flat, digit, turned, box: (w, h, d, mat, at, turn) => turned(kit.box(w, h, d, kit.mat(mat), at), turn), can: (a, b, h, mat, at, turn, seg = 16) => turned(kit.cyl(a, b, h, kit.mat(mat), at, seg), turn), turn: (profile, mat, at = [0, 0, 0], tilt) => { const l = turned(kit.lathe(profile, kit.mat(mat)), tilt); l.position.set(...at); return l; } };
}

const MODELS = {
  squeaker(t, kit) {
    const body = smooth('#8fb8c9'), dark = smooth('#4d7388'), light = smooth('#cfe3ea'), out = [];
    out.push(t.egg([0.13, 0.12, 0.17], body, [0, 0.13, -0.02], [-0.25]), t.egg([0.082, 0.085, 0.082], dark, [0, 0.3, 0.09]), t.egg([0.07, 0.08, 0.06], light, [0, 0.2, 0.1], [0.4]));
    out.push(t.can(0, 0.03, 0.075, smooth('#ff7a3d'), [0, 0.292, 0.196], [Math.PI / 2], 8), t.box(0.13, 0.03, 0.15, dark, [0, 0.17, -0.22], [0.35]));
    for (const s of [-1, 1]) out.push(t.egg([0.035, 0.085, 0.125], light, [s * 0.115, 0.155, -0.04], [-0.3, 0, s * 0.12]), t.egg([0.024, 0.024, 0.016], matt('#f5ecdd'), [s * 0.06, 0.32, 0.144], [0, s * 0.7]), t.egg([0.011, 0.011, 0.01], matt('#14121c'), [s * 0.068, 0.32, 0.156]));
    out.push(t.can(0.045, 0.05, 0.02, BRASS, [0, 0.01, 0], undefined, 12));
    return kit.group(out);
  },

  'last-saucer'(t, kit) {
    const china = smooth('#f5ecdd'), blue = smooth('#3c6fa8'), out = [];
    out.push(t.box(0.3, 0.035, 0.16, matt('#7a4a32'), [0, 0.018, 0]), t.box(0.26, 0.03, 0.02, matt('#7a4a32'), [0, 0.05, 0.045]), t.box(0.04, 0.24, 0.02, matt('#7a4a32'), [0, 0.14, -0.075], [-0.2]));
    const dish = kit.group(t.turn([[0, 0], [0.1, 0], [0.2, 0.035], [0.2, 0.043], [0.1, 0.012], [0, 0.012]], china), t.turn([[0.176, 0.035], [0.2, 0.0445], [0.203, 0.04]], blue), t.turn([[0.09, 0.0125], [0.1, 0.0145], [0.106, 0.0165]], blue),
      ...[...t.digit(1, 0.075, blue, [-0.06, 0, 0]), ...t.digit(7, 0.075, blue, [0.026, 0, 0])].map(b => { const { x, y } = b.position; b.position.set(x, 0.018, -y); b.rotation.x = -Math.PI / 2; return b; }));
    dish.rotation.x = Math.PI / 2 - 0.2; dish.position.set(0, 0.25, -0.02);
    out.push(dish);
    return kit.group(out);
  },

  'second-cup'(t, kit) {
    const out = [t.box(0.2, 0.09, 0.2, matt('#241a38'), [0, 0.045, 0]), t.box(0.13, 0.05, 0.008, BRASS, [0, 0.045, 0.102])];
    out.push(t.turn([[0, 0], [0.07, 0], [0.066, 0.018], [0.022, 0.034], [0.016, 0.075], [0.03, 0.09], [0.1, 0.135], [0.132, 0.21], [0.138, 0.3], [0.146, 0.31], [0.13, 0.31], [0.122, 0.21], [0, 0.13]], SILVER, [0, 0.09, 0]));
    for (const s of [-1, 1]) out.push(kit.tube([[s * 0.13, 0.37, 0], [s * 0.2, 0.375, 0], [s * 0.215, 0.31, 0], [s * 0.17, 0.25, 0], [s * 0.112, 0.235, 0]], 0.012, kit.mat(SILVER)));
    out.push(t.can(0.052, 0.052, 0.012, BRASS, [0, 0.31, 0.134], [Math.PI / 2 - 0.05], 18), ...t.digit(2, 0.05, matt('#241a38'), [0, 0.31, 0.144]));
    return kit.group(out);
  },

  'moth-lamp'(t, kit) {
    const shade = smooth('#2f8f83'), wing = matt('#e8cf9f'), out = [t.turn([[0, 0], [0.11, 0], [0.105, 0.02], [0.03, 0.035], [0.014, 0.05], [0.014, 0.26], [0, 0.26]], BRASS)];
    out.push(t.turn([[0.18, 0], [0.15, 0.09], [0.06, 0.15], [0.03, 0.16], [0, 0.16]], shade, [0, 0.27, 0]), t.turn([[0.172, 0], [0.182, 0.004], [0.182, 0.014]], BRASS, [0, 0.264, 0]), t.egg([0.052, 0.06, 0.052], shine('#ffd98f'), [0, 0.268, 0]), t.can(0.166, 0.166, 0.006, shine('#ffe2a8'), [0, 0.276, 0]));
    out.push(t.egg([0.018, 0.018, 0.018], BRASS, [0, 0.44, 0]));
    const moth = kit.group(t.egg([0.014, 0.042, 0.014], matt('#6a4a3a'), [0, 0, 0.008]));                 // she sits on the shade, wings half open
    for (const s of [-1, 1]) moth.add(t.flat([[0, 0.012], [s * 0.05, 0.05], [s * 0.088, 0.044], [s * 0.074, -0.002], [s * 0.034, -0.024], [s * 0.044, -0.056], [s * 0.012, -0.046], [0, -0.02]].slice()[s > 0 ? 'reverse' : 'slice'](), 0.006, wing, [0, 0, 0.004], [0, -s * 0.3, 0]), t.can(0.01, 0.01, 0.004, matt('#a43f5f'), [s * 0.055, 0.026, 0.026], [Math.PI / 2], 8),
      kit.tube([[0, 0.036, 0.012], [s * 0.012, 0.058, 0.02], [s * 0.026, 0.066, 0.026]], 0.0022, kit.mat(matt('#6a4a3a'))));
    moth.position.set(0.012, 0.352, 0.142); moth.rotation.set(-0.62, 0.08, -0.2);
    out.push(moth);
    return kit.group(out);
  },

  'tram-bottle'(t, kit) {
    const wood = matt('#7a4a32'), red = smooth('#a5322f'), out = [t.box(0.42, 0.03, 0.17, wood, [0, 0.015, 0])];
    for (const x of [-0.12, 0.09]) out.push(t.flat([[-0.075, 0], [0.075, 0], [0.075, 0.085], [0.045, 0.045], [-0.045, 0.045], [-0.075, 0.085]], 0.02, wood, [x, 0.03, 0], [0, Math.PI / 2]));
    const y = 0.17;
    out.push(t.box(0.27, 0.012, 0.13, matt('#3a3550'), [-0.03, y - 0.058, 0]), ...[-0.028, 0.028].map(z => t.box(0.27, 0.006, 0.008, SILVER, [-0.03, y - 0.05, z])));
    out.push(t.box(0.19, 0.075, 0.066, red, [-0.03, y - 0.004, 0]), t.box(0.196, 0.012, 0.072, matt('#f5ecdd'), [-0.03, y - 0.006, 0]), t.box(0.176, 0.014, 0.058, matt('#6d2024'), [-0.03, y + 0.04, 0]), kit.tube([[-0.05, y + 0.045, 0], [-0.02, y + 0.07, 0]], 0.003, kit.mat(matt('#17142a'))));
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) out.push(t.box(0.032, 0.026, 0.004, shine('#ffdf9a'), [-0.099 + i * 0.046, y + 0.016, s * 0.034]));
    out.push(t.egg([0.009, 0.009, 0.009], shine('#fff3cf'), [0.068, y - 0.016, 0]));
    for (const x of [-0.09, 0.03]) for (const z of [-0.028, 0.028]) out.push(t.can(0.015, 0.015, 0.01, matt('#17142a'), [x, y - 0.037, z], [Math.PI / 2], 10));
    out.push(t.can(0.026, 0.022, 0.05, matt('#b98a5a'), [0.252, y, 0], [0, 0, -Math.PI / 2], 10));
    const glass = t.turn([[0, 0], [0.084, 0], [0.094, 0.012], [0.094, 0.27], [0.075, 0.32], [0.032, 0.36], [0.03, 0.42], [0.037, 0.425], [0.037, 0.44], [0.028, 0.44]], GLASS, [-0.19, y, 0], [0, 0, -Math.PI / 2]);
    out.push(glass);
    return kit.group(out);
  },

  'small-hall'(t, kit) {
    const wall = matt('#6b2040'), dark = matt('#3a1430'), bulb = shine('#ffd98f'), out = [t.box(0.48, 0.03, 0.3, matt('#3a3550'), [0, 0.015, 0]), t.box(0.44, 0.012, 0.06, matt('#5b5670'), [0, 0.036, 0.12])];
    out.push(t.box(0.42, 0.2, 0.2, wall, [0, 0.13, -0.02]), t.box(0.17, 0.29, 0.23, wall, [0, 0.175, -0.01]), t.box(0.44, 0.016, 0.215, BRASS, [0, 0.236, -0.02]), t.box(0.19, 0.016, 0.25, BRASS, [0, 0.326, -0.01]));
    out.push(t.box(0.1, 0.09, 0.01, shine('#ffb765'), [0, 0.077, 0.107]), t.box(0.006, 0.09, 0.014, dark, [0, 0.077, 0.108]), t.box(0.2, 0.034, 0.06, dark, [0, 0.146, 0.128]), t.box(0.17, 0.02, 0.005, shine('#ff4f7b'), [0, 0.146, 0.16]));
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) out.push(t.box(0.036, 0.06, 0.008, shine('#ffdf9a'), [s * (0.118 + i * 0.056), 0.17, 0.082]), t.box(0.036, 0.05, 0.008, shine('#8ff5df'), [s * (0.118 + i * 0.056), 0.075, 0.082]));
    out.push(t.box(0.05, 0.08, 0.008, shine('#ffdf9a'), [0, 0.245, 0.107]));
    out.push(t.turn([[0.082, 0], [0.09, 0.02], [0.084, 0.05], [0.05, 0.084], [0.012, 0.1], [0, 0.102]], matt('#2f8f83'), [0, 0.334, -0.01]), t.egg([0.013, 0.015, 0.013], bulb, [0, 0.45, -0.01]));
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; out.push(t.egg([0.0095, 0.0095, 0.0095], bulb, [Math.sin(a) * 0.092, 0.35, -0.01 + Math.cos(a) * 0.092])); }
    for (let i = 0; i < 8; i++) if (i < 3 || i > 4) out.push(t.egg([0.008, 0.008, 0.008], bulb, [-0.203 + i * 0.058, 0.25, 0.088]));
    return kit.group(out);
  },

  /** Three tickets that hang together, one of them bent up. */
  ticket(t, kit) {
    const pink = matt('#ff4f7b'), print = matt('#ffd9e2'), out = [], bite = [[-0.15, -0.075], [0.15, -0.075], [0.15, -0.026], [0.128, 0], [0.15, 0.026], [0.15, 0.075], [-0.15, 0.075], [-0.15, 0.026], [-0.128, 0], [-0.15, -0.026]];
    for (const [x, y, z, r] of [[-0.05, 0.1, -0.03, 0.2], [0.02, 0.19, 0, 0.05], [0.05, 0.3, 0.03, -0.16]]) out.push(t.flat(bite, 0.012, pink, [x, y, z], [0, 0, r]), t.box(0.17, 0.05, 0.004, print, [x, y, z + 0.009], [0, 0, r]), t.box(0.17, 0.05, 0.004, print, [x, y, z - 0.009], [0, 0, r]));
    return kit.group(out);
  },
};

/** The parts of a model, not joined yet, so that they can melt into a counter. */
export const keepsake = (kit, name) => MODELS[name](tools(kit), kit);
export const KEEPSAKES = Object.keys(MODELS);
