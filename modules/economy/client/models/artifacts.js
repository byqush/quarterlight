// W11.5: the twelve things Ida made for herself. One model serves the picture in the bag, the turntable, the hand and the show case.
// Every model stands on y = 0, fits into half a metre, looks towards +Z and has at most 1,200 triangles. All of them share her handwriting:
// warm brass, dark walnut, one colour that glows.

const BRASS = { color: '#d2a04a', metal: 0.8, rough: 0.3 }, OLD = { color: '#94703a', metal: 0.7, rough: 0.5 }, WALNUT = { color: '#5a3524', rough: 0.65 }, INK = { color: '#262238', rough: 0.7 };
const PAPER = { color: '#f5ecdd', rough: 0.85 }, GLASS = { color: '#cfe8f5', rough: 0.05, opacity: 0.26, rim: 1.5 };
const TAU = Math.PI * 2, HALF = Math.PI / 2;

function shapes(kit) {
  const { THREE } = kit, put = (o, at = [0, 0, 0], turn = [0, 0, 0]) => { o.position.set(...at); o.rotation.set(...turn); return o; };
  const mesh = (geo, opts, at, turn) => put(new THREE.Mesh(geo, kit.mat(opts)), at, turn), flat = list => list.map(p => new THREE.Vector2(...p));
  return {
    put,
    can: (top, bottom, h, opts, at, turn, seg = 14, open = false) => mesh(new THREE.CylinderGeometry(top, bottom, h, seg, 1, open), opts, at, turn),
    box: (w, h, d, opts, at, turn) => mesh(new THREE.BoxGeometry(w, h, d), opts, at, turn),
    block: (w, h, d, opts, at, bevel) => kit.box(w, h, d, kit.mat(opts), at, bevel && { bevel }),
    ball: (r, opts, at, wide = 12, high = 8) => mesh(new THREE.SphereGeometry(r, wide, high), opts, at),
    ring: (r, thick, opts, at, turn, around = 6, along = 24, arc = TAU) => mesh(new THREE.TorusGeometry(r, thick, around, along, arc), opts, at, turn),
    turn: (profile, opts, at, turn, seg = 20) => mesh(new THREE.LatheGeometry(flat(profile), seg), opts, at, turn),
    wire: (points, r, opts, along = 12, around = 5) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), along, r, around), opts),
    /** A flat outline with thickness, its back at z = 0. */
    plate(points, depth, opts, at, turn) { return mesh(new THREE.ExtrudeGeometry(new THREE.Shape(flat(points)), { depth, bevelEnabled: false }), opts, at, turn); },
    /** point(u, v) -> [x, y, z], seen from both sides. */
    cloth(point, across, down, opts) {
      const position = [], index = [], geo = new THREE.BufferGeometry();
      for (let j = 0; j <= down; j++) for (let i = 0; i <= across; i++) position.push(...point(i / across, j / down));
      for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) { const a = j * (across + 1) + i, b = a + across + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
      geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      geo.setIndex(index);
      geo.computeVertexNormals();
      return mesh(geo, { ...opts, side: THREE.DoubleSide });
    },
  };
}
const star = (n, long, short) => Array.from({ length: n * 2 }, (_, i) => { const a = i / n * Math.PI + HALF, r = i % 2 ? short : long; return [Math.cos(a) * r, Math.sin(a) * r]; });
/** A low turned foot, on which most of them stand. */
const foot = (s, r, opts = WALNUT) => s.turn([[0, 0], [r, 0], [r, 0.018], [r * 0.9, 0.034], [r * 0.86, 0.05], [0, 0.05]], opts, undefined, undefined, 16);

/** The coin alone: heads a sun on +Z, tails a moon on -Z, both struck a second time a little beside. With `won` that side is on both faces: whoever stands
 *  behind the coin that is as tall as a door has to read the same answer as everybody else. */
export function coinFace(kit, r, won = null) {
  const s = shapes(kit), t = r * 0.085, shine = { color: '#ffe2a0', metal: 0.7, rough: 0.22 }, ghost = { color: '#b98636', metal: 0.75, rough: 0.4 }, face = t * 0.55;
  const body = s.turn([[0, -t * 0.55], [r * 0.82, -t * 0.55], [r * 0.86, -t], [r * 0.97, -t], [r, -t * 0.7], [r, t * 0.7], [r * 0.97, t], [r * 0.86, t], [r * 0.82, t * 0.55], [0, t * 0.55]], BRASS, undefined, [HALF, 0, 0], 28);
  const crescent = [];
  for (let i = 0; i <= 12; i++) { const a = -1.9 + i / 12 * 3.8; crescent.push([-Math.cos(a) * r * 0.52, Math.sin(a) * r * 0.52]); }
  for (let i = 0; i <= 10; i++) { const a = 1.72 - i / 10 * 3.44; crescent.push([r * 0.16 - Math.cos(a) * r * 0.46, Math.sin(a) * r * 0.46]); }
  const sides = {
    heads: () => kit.group(s.plate(star(12, r * 0.68, r * 0.4), t * 0.16, ghost, [r * 0.06, -r * 0.045, face], [0, 0, 0.09]), s.plate(star(12, r * 0.68, r * 0.4), t * 0.3, shine, [0, 0, face]), s.can(r * 0.27, r * 0.3, t * 0.45, BRASS, [0, 0, face + t * 0.36], [HALF, 0, 0], 20)),
    tails: () => kit.group(s.plate(crescent, t * 0.16, ghost, [r * 0.05, -r * 0.05, face], [0, 0, 0.08]), s.plate(crescent, t * 0.3, shine, [0, 0, face]), s.plate(star(5, r * 0.17, r * 0.07), t * 0.3, shine, [r * 0.24, r * 0.05, face])),
  };
  return kit.group(body, sides[won ?? 'heads'](), s.put(sides[won ?? 'tails'](), [0, 0, 0], [0, Math.PI, 0]));
}

const MODELS = {
  'twice-struck-coin': (s, kit) => kit.group(foot(s, 0.13), s.box(0.13, 0.03, 0.07, OLD, [0, 0.06, 0]), s.put(coinFace(kit, 0.19), [0, 0.25, 0], [-0.1, 0.12, 0])),

  // A brass striker with the one match that is left, burning.
  'lamplighters-match'(s, kit) {
    const match = kit.group(s.box(0.026, 0.27, 0.026, { color: '#e8c48c', rough: 0.9 }, [0, 0.135, 0]), s.ball(0.031, { color: '#8a2c22', rough: 0.9 }, [0, 0.275, 0], 10, 7),
      s.turn([[0, 0], [0.04, 0.03], [0.05, 0.065], [0.034, 0.12], [0.012, 0.17], [0, 0.19]], { color: '#ff8a34', glow: '#ff6a1c', glowPower: 0.6 }, [0, 0.25, 0], undefined, 12),
      s.turn([[0, 0], [0.026, 0.02], [0.03, 0.045], [0, 0.11]], { color: '#fff3cf', glow: '#ffe9b0', glowPower: 1.1 }, [0, 0.262, 0.028], undefined, 8));
    return kit.group(foot(s, 0.14), s.turn([[0.03, 0.05], [0.05, 0.075], [0.075, 0.11], [0.1, 0.17], [0.108, 0.2], [0.096, 0.2], [0.085, 0.165], [0, 0.13]], BRASS, undefined, undefined, 16),
      ...[0.115, 0.135, 0.155].map((y, i) => s.ring(0.079 + i * 0.0085, 0.004, INK, [0, y, 0], [HALF, 0, 0], 4, 16)), s.put(match, [-0.035, 0.12, 0], [0, 0, -0.2]));
  },

  // A little storm turns inside; the tag says when it has to be back.
  'borrowed-gale'(s, kit) {
    const swirl = (from, wide, turns, color, power) => s.wire(Array.from({ length: 22 }, (_, i) => { const t = i / 21, a = from + t * turns * TAU, r = 0.025 + t * wide; return [Math.cos(a) * r, 0.075 + t * 0.22, Math.sin(a) * r]; }), 0.0085, { color, glow: true, glowPower: power }, 28, 3);
    return kit.group(foot(s, 0.13), swirl(0, 0.085, 2.4, '#8fc4ff', 0.75), swirl(2.1, 0.075, 2.1, '#eaf5ff', 0.5), swirl(4.2, 0.09, 1.8, '#5f9dff', 0.6),
      s.turn([[0.105, 0.05], [0.135, 0.08], [0.142, 0.2], [0.13, 0.27], [0.07, 0.325], [0.062, 0.36]], GLASS, undefined, undefined, 20), s.ring(0.064, 0.01, BRASS, [0, 0.35, 0], [HALF, 0, 0], 5, 18), s.can(0.066, 0.052, 0.075, { color: '#b98352', rough: 0.95 }, [0, 0.385, 0], undefined, 12),
      s.wire([[0.06, 0.345, 0.03], [0.1, 0.32, 0.07], [0.12, 0.27, 0.1]], 0.004, { color: '#a8323f' }, 6, 4), s.box(0.075, 0.1, 0.005, PAPER, [0.12, 0.215, 0.115], [-0.12, 0.35, 0.12]), s.box(0.045, 0.007, 0.008, INK, [0.122, 0.225, 0.116], [-0.12, 0.35, 0.12]));
  },

  // An umbrella that brings its weather along.
  'private-weather'(s, kit) {
    const ribs = 8, top = 0.45, dome = (a, v) => { const sag = 1 - 0.09 * Math.abs(Math.sin(a * ribs / 2)) ** 0.6 * v, r = 0.235 * Math.sin(v * 1.35) / Math.sin(1.35) * sag; return [Math.cos(a) * r, top - 0.15 * (1 - Math.cos(v * 1.35)) - 0.012 * (1 - sag) * 10 * v, Math.sin(a) * r]; };
    const out = kit.group(foot(s, 0.11), s.can(0.008, 0.008, 0.41, BRASS, [0, 0.245, 0], undefined, 8), s.can(0, 0.012, 0.035, BRASS, [0, 0.465, 0], undefined, 8), s.turn([[0, 0.05], [0.02, 0.05], [0.016, 0.075], [0.012, 0.11]], WALNUT, undefined, undefined, 10),
      s.cloth((u, v) => dome(u * TAU, v), 32, 4, { color: '#79b9d6', rough: 0.7, rim: 0.8 }));
    for (let i = 0; i < ribs; i++) { const a = i / ribs * TAU; out.add(s.wire([dome(a, 0.05), dome(a, 0.5), dome(a, 1)].map(p => [p[0], p[1] + 0.003, p[2]]), 0.0038, BRASS, 4, 3), s.ball(0.008, BRASS, dome(a, 1.02), 4, 3)); }
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.06 + (i * 37 % 13) / 13 * 0.12; out.add(s.ball(0.014 + i % 3 * 0.004, { color: '#ffffff', glow: '#dff4ff', glowPower: 0.55 }, [Math.cos(a) * r, 0.085 + i * 0.024, Math.sin(a) * r], 5, 4)); }
    out.add(s.turn([[0, 0.066], [0.05, 0.064], [0.088, 0.05]], { color: '#f4fbff', rough: 0.9, rim: 0.6 }, undefined, undefined, 14));
    return out;
  },

  // A jointed figure in the middle of its bow, hand up, a rose collar and no face: that is what it borrows.
  understudy(s, kit) {
    const wood = { color: '#dba66c', rough: 0.55, rim: 0.5 }, joint = { color: '#8a5636', rough: 0.6 }, velvet = { color: '#7d3fb8', rough: 0.9 };
    const limb = (a, b, r) => { const d = a.map((v, i) => b[i] - v), long = Math.hypot(...d), o = s.can(r, r * 0.8, long, wood, a.map((v, i) => v + d[i] / 2), undefined, 6); o.quaternion.setFromUnitVectors(new kit.THREE.Vector3(0, -1, 0), new kit.THREE.Vector3(...d).normalize()); return o; };
    const ball = (p, r) => s.ball(r, joint, p, 6, 4);
    return kit.group(foot(s, 0.16), s.can(0.137, 0.137, 0.006, velvet, [0, 0.053, 0], undefined, 16), limb([0.035, 0.22, 0], [0.045, 0.14, 0.012], 0.02), limb([0.045, 0.14, 0.012], [0.05, 0.065, 0], 0.017), limb([-0.035, 0.22, 0], [-0.05, 0.145, 0.03], 0.02), limb([-0.05, 0.145, 0.03], [-0.052, 0.065, 0.012], 0.017),
      s.box(0.036, 0.018, 0.06, wood, [0.05, 0.065, 0.012]), s.box(0.036, 0.018, 0.06, wood, [-0.052, 0.065, 0.024]), s.can(0.046, 0.05, 0.05, wood, [0, 0.225, 0], undefined, 10), s.can(0.058, 0.04, 0.095, wood, [0, 0.302, 0], undefined, 10), ball([0, 0.253, 0], 0.036),
      limb([0.068, 0.335, 0], [0.125, 0.375, 0.01], 0.015), limb([0.125, 0.375, 0.01], [0.118, 0.45, 0.02], 0.013), s.ball(0.02, wood, [0.117, 0.468, 0.022], 6, 5), limb([-0.068, 0.335, 0], [-0.105, 0.265, 0.02], 0.015), limb([-0.105, 0.265, 0.02], [-0.055, 0.235, 0.055], 0.013), s.ball(0.018, wood, [-0.045, 0.235, 0.06], 6, 5),
      ...[[0.068, 0.335, 0], [-0.068, 0.335, 0], [0.125, 0.375, 0.01], [-0.105, 0.265, 0.02], [0.045, 0.14, 0.012], [-0.05, 0.145, 0.03]].map(p => ball(p, 0.018)), s.can(0.016, 0.018, 0.03, joint, [0, 0.36, 0], undefined, 8),
      s.turn([[0, -0.052], [0.03, -0.042], [0.046, -0.01], [0.046, 0.025], [0.028, 0.05], [0, 0.056]], wood, [0, 0.417, 0], [0, 0, -0.12], 10), s.ring(0.034, 0.013, { color: '#ff4f7b', glow: true, glowPower: 0.15 }, [0, 0.364, 0], [HALF, 0, 0], 4, 10));
  },

  // Two gloves on brass rods over a box of red velvet. Press the button and they mean it.
  ovation(s, kit) {
    const glove = { color: '#fbf6ec', rough: 0.8, rim: 0.5 }, red = { color: '#b3244a', rough: 0.95, rim: 0.7 };
    const hand = side => {
      const out = kit.group(s.block(0.045, 0.1, 0.095, glove, [0, 0.05, 0], 0.018), s.can(0.033, 0.042, 0.032, glove, [0, -0.012, 0], undefined, 12), s.ring(0.034, 0.008, { color: '#ff4f7b' }, [0, -0.002, 0], [HALF, 0, 0], 3, 10));
      for (let i = 0; i < 4; i++) out.add(s.put(kit.group(s.can(0.0125, 0.0145, 0.075 - Math.abs(i - 1.4) * 0.012, glove, [0, 0.035, 0], undefined, 5), s.ball(0.0128, glove, [0, 0.071 - Math.abs(i - 1.4) * 0.006, 0], 5, 4)), [0, 0.092, 0.035 - i * 0.0235], [(1.5 - i) * 0.09, 0, side * 0.12]));
      out.add(s.can(0.0125, 0.016, 0.065, glove, [side * 0.005, 0.06, 0.06], [0.75, 0, 0], 5), s.ball(0.013, glove, [side * 0.005, 0.084, 0.083], 5, 4));
      return s.put(out, [-side * 0.082, 0.275, 0], [0, 0, side * 0.32]);
    };
    return kit.group(s.block(0.35, 0.13, 0.22, red, [0, 0.077, 0], 0.02), s.block(0.37, 0.024, 0.24, BRASS, [0, 0.012, 0]), s.block(0.365, 0.02, 0.235, BRASS, [0, 0.147, 0]), s.can(0.034, 0.034, 0.02, OLD, [0, 0.078, 0.115], [HALF, 0, 0], 14), s.can(0.024, 0.026, 0.02, { color: '#ffd27a', glow: true, glowPower: 0.7 }, [0, 0.078, 0.127], [HALF, 0, 0], 14),
      ...[-1, 1].flatMap(e => [s.wire([[e * 0.07, 0.15, 0], [e * 0.095, 0.2, 0], [e * 0.087, 0.262, 0]], 0.009, BRASS, 4, 5), hand(-e)]));
  },

  // Off its hook for the first time in years.
  'pocket-moon'(s, kit) {
    const rock = { color: '#d9d2ee', glow: '#b9b0e6', glowPower: 0.26, rough: 0.9, rim: 0.5 }, dim = { color: '#857da6', glow: '#6f6894', glowPower: 0.16, rough: 1 }, c = [0.03, 0.235, 0], r = 0.125, { Vector3 } = kit.THREE;
    const out = kit.group(foot(s, 0.13), s.wire([[-0.105, 0.045, 0], [-0.15, 0.2, 0], [-0.13, 0.36, 0], [-0.05, 0.445, 0], [0.03, 0.44, 0]], 0.0105, BRASS, 13, 5), s.ball(0.017, BRASS, [0.03, 0.44, 0], 6, 4), s.wire([[0.03, 0.43, 0], [0.03, 0.36, 0]], 0.003, PAPER, 1, 4), s.can(0.014, 0.018, 0.018, BRASS, [0.03, 0.363, 0], undefined, 8), s.ball(r, rock, c, 16, 10));
    for (const [yaw, tilt, size] of [[0.3, 0.45, 0.034], [-0.5, 0.1, 0.026], [0.62, -0.25, 0.04], [-0.12, -0.52, 0.03], [1.7, 0.3, 0.04], [3.2, 0.1, 0.046]]) {
      const n = new Vector3(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt)), at = k => n.clone().multiplyScalar(k).add(new Vector3(...c));
      const crater = s.can(size, size, 0.004, dim, at(Math.sqrt(r * r - size * size) + 0.001).toArray(), undefined, 9), lip = s.ring(size, 0.0055, rock, at(Math.sqrt(r * r - size * size) + 0.002).toArray(), undefined, 3, 9);
      crater.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), n); lip.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), n);
      out.add(crater, lip);
    }
    return out;
  },

  // A clock whose numbers run the wrong way, and the crank that makes it do so.
  'rewind-crank'(s, kit) {
    const teal = { color: '#38d6c4', glow: true, glowPower: 0.65 }, out = kit.group(s.block(0.3, 0.3, 0.17, WALNUT, [-0.03, 0.19, 0], 0.025), s.block(0.33, 0.04, 0.2, OLD, [-0.03, 0.02, 0]), s.can(0.122, 0.122, 0.02, BRASS, [-0.03, 0.195, 0.09], [HALF, 0, 0], 26), s.can(0.106, 0.106, 0.006, { color: '#10282c', rough: 0.4 }, [-0.03, 0.195, 0.101], [HALF, 0, 0], 26));
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; out.add(s.box(0.007, i % 3 ? 0.012 : 0.024, 0.004, PAPER, [-0.03 + Math.sin(a) * 0.09, 0.195 + Math.cos(a) * 0.09, 0.105], [0, 0, -a])); }
    out.add(s.ring(0.055, 0.0075, teal, [-0.03, 0.195, 0.107], [0, 0, -0.7], 5, 20, 4.6), s.plate([[0, 0.026], [-0.03, -0.012], [0.03, -0.012]], 0.008, teal, [-0.03 + Math.cos(3.9) * 0.055, 0.195 + Math.sin(3.9) * 0.055, 0.104], [0, 0, 3.9]), s.ball(0.012, BRASS, [-0.03, 0.195, 0.108], 8, 6));
    out.add(s.can(0.032, 0.032, 0.03, BRASS, [0.13, 0.195, 0], [0, 0, HALF], 14), s.can(0.013, 0.013, 0.05, BRASS, [0.15, 0.195, 0], [0, 0, HALF], 8), s.box(0.018, 0.15, 0.028, BRASS, [0.178, 0.255, 0.028], [0.42, 0, 0]), s.can(0.009, 0.009, 0.07, BRASS, [0.2, 0.32, 0.057], [0, 0, HALF], 8), s.turn([[0, -0.035], [0.017, -0.03], [0.023, 0], [0.018, 0.028], [0, 0.034]], { color: '#38a99c', rough: 0.4 }, [0.228, 0.32, 0.057], [0, 0, HALF], 12));
    out.add(...[-1, 1].map(e => s.ball(0.02, BRASS, [-0.03 + e * 0.13, 0.345, 0], 8, 6)));
    return out;
  },

  // Cast from the old bell of the tram depot, with a yoke of walnut.
  'bell-of-here'(s, kit) {
    const metal = { color: '#e2a746', metal: 0.8, rough: 0.27, rim: 0.5 };
    return kit.group(s.block(0.4, 0.035, 0.17, WALNUT, [0, 0.0175, 0]), ...[-1, 1].flatMap(e => [s.block(0.035, 0.39, 0.07, WALNUT, [e * 0.175, 0.225, 0]), s.can(0.022, 0.022, 0.045, OLD, [e * 0.175, 0.385, 0], [0, 0, HALF], 8), s.ball(0.016, BRASS, [e * 0.2, 0.385, 0], 6, 4)]),
      s.block(0.32, 0.045, 0.05, WALNUT, [0, 0.385, 0]), s.can(0.02, 0.026, 0.04, OLD, [0, 0.352, 0], undefined, 10), s.box(0.05, 0.05, 0.058, BRASS, [0, 0.385, 0]),
      s.turn([[0.118, 0.105], [0.137, 0.1], [0.142, 0.112], [0.118, 0.15], [0.1, 0.2], [0.092, 0.26], [0.08, 0.305], [0.045, 0.335], [0, 0.34]], metal, undefined, undefined, 20), s.turn([[0.118, 0.105], [0.09, 0.2], [0.07, 0.29], [0, 0.31]], { color: '#5a3a18', metal: 0.4, rough: 0.6, glow: '#ff9a2e', glowPower: 0.25, side: kit.THREE.BackSide }, undefined, undefined, 14),
      s.ring(0.1, 0.0055, BRASS, [0, 0.207, 0], [HALF, 0, 0], 4, 18), s.ring(0.0935, 0.0045, BRASS, [0, 0.262, 0], [HALF, 0, 0], 4, 18), s.can(0.006, 0.006, 0.16, OLD, [0, 0.18, 0], undefined, 6), s.ball(0.03, { color: '#ffce7a', glow: '#ffb13d', glowPower: 0.5, metal: 0.4 }, [0, 0.095, 0], 8, 6));
  },

  // Four folds of paper, one of them a door. The light behind it is real.
  'paper-door'(s, kit) {
    const out = kit.group(s.block(0.46, 0.022, 0.2, WALNUT, [0, 0.011, 0])), edges = [[-0.21, -0.045], [-0.105, 0.045], [0, -0.03], [0.105, 0.045], [0.21, -0.045]], h = 0.43, line = { color: '#c98a5a', rough: 0.9 };
    for (let i = 0; i < 4; i++) {
      const [ax, az] = edges[i], [bx, bz] = edges[i + 1], long = Math.hypot(bx - ax, bz - az), fold = kit.group(), white = { ...PAPER, color: i % 2 ? '#fff7ea' : '#ecdfcb' };
      if (i === 1) {                                                     // the opening, the light in it, and the leaf that stands ajar
        const m = long / 2, hole = 0.036;
        fold.add(s.box(m - hole, h, 0.006, white, [-(m + hole) / 2, h / 2, 0]), s.box(m - hole, h, 0.006, white, [(m + hole) / 2, h / 2, 0]), s.box(hole * 2, h - 0.25, 0.006, white, [0, (h + 0.25) / 2, 0]), s.box(hole * 2, 0.25, 0.003, { color: '#ffe2a0', glow: '#ffc861', glowPower: 1.1 }, [0, 0.125, -0.006]));
        const leaf = kit.group(s.box(0.07, 0.246, 0.005, { color: '#fffaf0', rough: 0.8 }, [0.035, 0.125, 0]), s.box(0.045, 0.075, 0.007, line, [0.035, 0.185, 0]), s.box(0.036, 0.066, 0.009, white, [0.035, 0.185, 0]), s.box(0.045, 0.075, 0.007, line, [0.035, 0.075, 0]), s.box(0.036, 0.066, 0.009, white, [0.035, 0.075, 0]), s.ball(0.0075, { color: '#ff7a3d', glow: true, glowPower: 0.5 }, [0.061, 0.13, 0.007], 8, 6));
        fold.add(s.put(leaf, [-hole, 0, 0.004], [0, -0.95, 0]));
      } else {
        fold.add(s.box(long, h, 0.006, white, [0, h / 2, 0]));
        for (const y of [0.12, 0.3]) fold.add(s.box(long * 0.66, 0.11, 0.0075, line, [0, y, 0]), s.box(long * 0.66 - 0.008, 0.102, 0.009, white, [0, y, 0]));
      }
      fold.add(s.box(long, 0.008, 0.01, line, [0, h, 0]));
      out.add(s.put(fold, [(ax + bx) / 2, 0.022, (az + bz) / 2], [0, -Math.atan2(bz - az, bx - ax), 0]));
    }
    return out;
  },

  // The sun of one good evening, stopped just above the roofs, and the knob to stop it with.
  'long-dusk'(s, kit) {
    const y = 0.265, r = 0.17, out = kit.group(s.block(0.32, 0.06, 0.15, WALNUT, [0, 0.03, 0], 0.014), s.can(0.02, 0.03, 0.05, BRASS, [0, 0.08, 0], undefined, 12), s.ring(r, 0.017, BRASS, [0, y, 0], undefined, 8, 32));
    const bands = ['#2b1d4c', '#5b2a63', '#a83d63', '#ee6a45', '#ffa648'];
    bands.forEach((color, i) => {                                         // the evening sky in five stripes, cut out of a disc
      const top = r * (1 - i * 0.29), low = r * (1 - (i + 1) * 0.29), p = [];
      for (const [h, from, to] of [[top, -1, 1], [low, 1, -1]]) for (let j = 0; j <= 1; j++) { const w = Math.sqrt(Math.max(0, r * r - h * h)); p.push([(j ? to : from) * w, h]); }
      if (!i) { p.splice(0, 2); for (let j = 1; j < 8; j++) { const a0 = Math.asin(low / r), a = Math.PI - a0 + (2 * a0 - Math.PI) * j / 8; p.splice(j - 1, 0, [Math.cos(a) * r, Math.sin(a) * r]); } }
      out.add(s.plate(p, 0.012, { color, glow: true, glowPower: 0.2 + i * 0.1 }, [0, y, -0.006]));
    });
    out.add(s.can(0.074, 0.074, 0.022, { color: '#ffe0a0', glow: '#ff9a3d', glowPower: 1.05 }, [0, y - 0.03, 0], [HALF, 0, 0], 24));
    const roofs = [[-0.165, -0.045], [-0.12, -0.045], [-0.12, -0.02], [-0.085, -0.02], [-0.085, -0.06], [-0.05, -0.06], [-0.03, -0.035], [-0.01, -0.06], [0.03, -0.06], [0.03, 0], [0.042, 0.03], [0.054, 0], [0.054, -0.05], [0.1, -0.05], [0.1, -0.025], [0.14, -0.025], [0.14, -0.05], [0.163, -0.05], [0.14, -0.1], [0.09, -0.145], [0, -0.17], [-0.09, -0.145], [-0.14, -0.1]];
    out.add(s.plate(roofs, 0.034, INK, [0, y, -0.017]), ...[[-0.103, -0.05], [-0.06, -0.09], [0.042, -0.03], [0.042, -0.065], [0.12, -0.06], [0.0, -0.09]].map(([x, h]) => s.box(0.012, 0.014, 0.038, { color: '#ffd27a', glow: true, glowPower: 0.9 }, [x, y + h, 0])));
    out.add(s.can(0.028, 0.032, 0.022, BRASS, [0.1, 0.031, 0.083], [HALF, 0, 0], 16), s.box(0.005, 0.024, 0.005, INK, [0.1, 0.04, 0.095]), s.box(0.13, 0.026, 0.004, PAPER, [-0.05, 0.031, 0.077]), s.box(0.1, 0.004, 0.006, INK, [-0.05, 0.031, 0.077]));
    return out;
  },

  // There is one. A sun in a brass blossom that opens by itself, a little, when nobody looks.
  'second-dawn'(s, kit) {
    const c = 0.245, out = kit.group(foot(s, 0.13), s.turn([[0.05, 0.05], [0.026, 0.075], [0.02, 0.105], [0.05, 0.13], [0, 0.135]], BRASS, undefined, undefined, 16), s.ball(0.098, { color: '#ffd9a0', glow: '#ff9d5c', glowPower: 0.62 }, [0, c, 0], 16, 10));
    for (let i = 0; i < 8; i++) {
      const petal = s.cloth((u, v) => { const w = Math.sin(Math.min(1, v * 0.92 + 0.12) * Math.PI) * 0.052, r = 0.03 + Math.sin(v * 1.75) * 0.125, x = (u - 0.5) * 2 * w; return [x, 0.12 + v * 0.17 - Math.cos(v * 1.4) * 0.012, r - x * x * 5]; }, 3, 6, { color: i % 2 ? '#d2a04a' : '#e8bc68', metal: 0.75, rough: 0.28, rim: 0.7 });
      out.add(s.put(petal, [0, 0, 0], [0, i / 8 * TAU + 0.39, 0]));
    }
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, long = i % 2 ? 0.055 : 0.095, r = 0.118 + long / 2; out.add(s.can(0, 0.0085, long, { color: '#ffb38a', glow: '#ff9a7a', glowPower: 0.75 }, [Math.cos(a) * r, c + 0.035 + Math.sin(a) * r, -0.03], [0, 0, a - HALF], 4)); }
    out.add(s.ring(0.115, 0.0065, BRASS, [0, c + 0.035, -0.03], undefined, 4, 22));
    return out;
  },
};

export function create(eco) {
  const { looks, app } = eco, { kit } = app.props, s = shapes(kit);
  for (const [name, build] of Object.entries(MODELS)) looks.set(`economy:${name}`, () => kit.join(build(s, kit)));
  return {};
}
