// W11.1: models of the parts and toys in shared/goods.js, and the stand-ins for things nobody has drawn yet.
// Every model stands on y = 0, fits into half a metre, looks towards +Z and has at most 600 triangles. They are seen at 84 pixels first of all,
// so each one is a clear outline and two or three colours; fine detail would only turn into noise.

const BRASS = { color: '#c99a45', metal: 0.8, rough: 0.35 }, STEEL = { color: '#b9c3cc', metal: 0.75, rough: 0.35 }, DARK = { color: '#2b2740', rough: 0.7 };
const PAPER = { color: '#f5ecdd', rough: 0.85 }, WOOD = { color: '#8a5636', rough: 0.8 };
const TRIM = { common: '#c6bdb6', uncommon: '#38d6c4', rare: '#6aa8ff', epic: '#d58bff', legendary: '#ffb13d', unique: '#ff4f7b' };
const TAU = Math.PI * 2;

/** The few shapes the kit does not have, or has only with more corners than something this small needs. */
export function shapes(kit) {
  const { THREE } = kit;
  const put = (object, at = [0, 0, 0], turn = [0, 0, 0]) => { object.position.set(...at); object.rotation.set(...turn); return object; };
  const mesh = (geo, opts, at, turn) => put(new THREE.Mesh(geo, kit.mat(opts)), at, turn);
  return {
    put,
    can: (top, bottom, h, opts, at, turn, seg = 14, open = false) => mesh(new THREE.CylinderGeometry(top, bottom, h, seg, 1, open), opts, at, turn),
    box: (w, h, d, opts, at, turn) => mesh(new THREE.BoxGeometry(w, h, d), opts, at, turn),
    ball: (r, opts, at, wide = 12, high = 8) => mesh(new THREE.SphereGeometry(r, wide, high), opts, at),
    ring: (r, thick, opts, at, turn, around = 5, along = 18) => mesh(new THREE.TorusGeometry(r, thick, around, along), opts, at, turn),
    turn: (profile, opts, at, turn, seg = 14) => mesh(new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), seg), opts, at, turn),
    /** A wire through points. along: pieces, around: corners. */
    wire(points, r, opts, along, around = 4) {
      return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), along, r, around), opts);
    },
    /** A flat outline with thickness, lying in the plane of x and y, its middle at z = 0. holes: lists of points. */
    plate(points, depth, opts, holes = [], at, turn) {
      const line = list => list.map(p => new THREE.Vector2(...p)), shape = new THREE.Shape(line(points));
      shape.holes = holes.map(h => new THREE.Path(line(h)));
      const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
      return mesh(geo.translate(0, 0, -depth / 2), opts, at, turn);
    },
    /** Cloth: point(u, v) -> [x, y, z] with u and v from 0 to 1, seen from both sides. */
    cloth(point, across, down, opts) {
      const position = [], index = [];
      for (let j = 0; j <= down; j++) for (let i = 0; i <= across; i++) position.push(...point(i / across, j / down));
      for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) { const a = j * (across + 1) + i, b = a + across + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      geo.setIndex(index);
      geo.computeVertexNormals();
      return mesh(geo, { ...opts, side: THREE.DoubleSide });
    },
  };
}
const circle = (r, n, x = 0, y = 0, back = false) => Array.from({ length: n }, (_, i) => { const a = (back ? -i : i) / n * TAU; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });

// ── parts ─────────────────────────────────────────────────────────────────
const PARTS = {
  // A small wooden spool with the wire wound around it and one loose end.
  'copper-wire'(s, kit) {
    const copper = { color: '#e0803c', metal: 0.65, rough: 0.3 }, wound = [];
    for (let i = 0; i <= 8; i++) wound.push([i % 2 ? 0.155 : 0.132, -0.12 + i * 0.03]);
    return kit.group(s.can(0.21, 0.21, 0.045, WOOD, [0, 0.0225, 0], undefined, 16), s.can(0.21, 0.21, 0.045, WOOD, [0, 0.3225, 0], undefined, 16), s.can(0.05, 0.05, 0.02, DARK, [0, 0.352, 0], undefined, 8),
      s.turn(wound, copper, [0, 0.1725, 0], undefined, 15), s.wire([[0.12, 0.2, 0.09], [0.2, 0.2, 0.13], [0.25, 0.13, 0.17], [0.22, 0.05, 0.22], [0.27, 0.015, 0.2]], 0.014, copper, 12));
  },
  // Five open turns; the ends lie flat, as on a real one.
  spring(s, kit) {
    const points = [], turns = 5;
    for (let i = 0; i <= turns * 11; i++) {
      const t = i / 11, rise = Math.min(1, Math.max(0, (t - 0.6) / (turns - 1.2)));
      points.push([Math.cos(t * TAU) * 0.15, 0.028 + rise * 0.42, Math.sin(t * TAU) * 0.15]);
    }
    return kit.group(s.wire(points, 0.028, { color: '#c4d0da', metal: 0.7, rough: 0.28 }, 58, 5));
  },
  // Leaning, so that it fills the picture; brass caps with two pins each, and a line of light along the glass.
  'glass-tube'(s, kit) {
    const tube = kit.group(s.can(0.062, 0.062, 0.36, { color: '#bfeaf5', rough: 0.08, opacity: 0.42, rim: 1 }, undefined, undefined, 14, true), s.can(0.012, 0.012, 0.33, { color: '#ffffff', glow: '#dff8ff', glowPower: 0.45 }, [0.022, 0, 0.04], undefined, 5));
    for (const e of [-1, 1]) {
      tube.add(s.can(0.072, 0.072, 0.075, BRASS, [0, e * 0.205, 0], undefined, 14), s.can(0.076, 0.076, 0.016, DARK, [0, e * 0.166, 0], undefined, 14));
      for (const x of [-0.028, 0.028]) tube.add(s.can(0.011, 0.011, 0.05, STEEL, [x, e * 0.265, 0], undefined, 6));
    }
    return kit.group(s.put(tube, [0, 0.255, 0], [0, 0, -0.66]));
  },
  'marquee-bulb'(s, kit) {
    const glass = [[0.055, 0], [0.075, 0.05], [0.135, 0.12], [0.158, 0.19], [0.14, 0.26], [0.085, 0.315], [0, 0.335]], thread = [[0.03, 0], [0.055, 0.022]];
    for (let i = 0; i < 4; i++) thread.push([0.07, 0.034 + i * 0.026], [0.058, 0.047 + i * 0.026]);
    return kit.group(s.turn(glass, { color: '#ffd27a', glow: '#ffb84d', glowPower: 0.55, rough: 0.2, rim: 0.8 }, [0, 0.14, 0], undefined, 16), s.turn(thread, BRASS, [0, 0.012, 0], undefined, 14), s.can(0.028, 0.022, 0.02, DARK, [0, 0.01, 0], undefined, 8));
  },
  // A corner of a stage curtain: deep folds, gold braid, a torn upper edge.
  velvet(s, kit) {
    const fold = (u, v) => Math.sin(u * TAU * 3.5) * (0.03 + v * 0.035), x = (u, v) => (u - 0.5) * (0.34 + v * 0.1);
    const torn = u => 0.44 - Math.abs(Math.sin(u * 17)) * 0.05 - Math.sin(u * 5) * 0.025;
    return kit.group(s.cloth((u, v) => [x(u, v), torn(u) + (0.075 - torn(u)) * v, fold(u, v)], 28, 4, { color: '#a8325a', rough: 0.95, rim: 1.1 }),
      s.cloth((u, v) => [x(u, 1) * 1.005, 0.085 - v * 0.04, fold(u, 1) + 0.006], 28, 1, { color: '#ffc861', metal: 0.4, rough: 0.4 }), s.cloth((u, v) => [x(u, 1), 0.045 - v * 0.045 * (0.6 + 0.4 * Math.cos(u * 88)), fold(u, 1) + 0.004], 28, 1, { color: '#c98a35', rough: 0.8 }));
  },
  // Twenty-four teeth. Count them.
  'brass-gear'(s, kit) {
    const rim = [], teeth = 24, step = TAU / teeth;
    for (let i = 0; i < teeth; i++) for (const [a, r] of [[-0.3, 0.2], [-0.17, 0.238], [0.17, 0.238], [0.3, 0.2]]) rim.push([Math.cos((i + a) * step) * r, Math.sin((i + a) * step) * r]);
    const holes = [circle(0.034, 6, 0, 0, true)];
    for (let i = 0; i < 4; i++) holes.push(circle(0.043, 6, Math.cos(i * TAU / 4 + 0.6) * 0.112, Math.sin(i * TAU / 4 + 0.6) * 0.112, true));
    return kit.group(s.plate(rim, 0.075, { color: '#d9a44a', metal: 0.7, rough: 0.32 }, holes, [0, 0.238, 0], [0, 0.2, 0]));
  },
  // The coil in its yoke, the plate it pulls, and the contact that closes. On a teal foot with three legs.
  relay(s, kit) {
    const coil = { color: '#d9763a', metal: 0.4, rough: 0.35 };
    return kit.group(s.box(0.36, 0.05, 0.24, { color: '#38a99c', rough: 0.6 }, [0, 0.085, 0]), s.box(0.045, 0.3, 0.2, STEEL, [-0.155, 0.26, 0]), s.box(0.3, 0.03, 0.2, STEEL, [-0.02, 0.405, 0], [0, 0, -0.07]),
      s.can(0.088, 0.088, 0.2, coil, [-0.02, 0.23, 0], undefined, 16), s.can(0.102, 0.102, 0.022, PAPER, [-0.02, 0.122, 0], undefined, 16), s.can(0.102, 0.102, 0.022, PAPER, [-0.02, 0.335, 0], undefined, 16), s.can(0.035, 0.035, 0.03, STEEL, [-0.02, 0.36, 0], undefined, 10),
      s.box(0.016, 0.2, 0.09, BRASS, [0.14, 0.21, 0]), s.box(0.075, 0.016, 0.09, BRASS, [0.115, 0.315, 0]), s.ball(0.022, { color: '#ffd27a', glow: true, glowPower: 0.8 }, [0.105, 0.345, 0], 8, 5),
      ...[-0.12, 0, 0.12].map(x => s.box(0.022, 0.065, 0.05, BRASS, [x, 0.0325, 0.05])));
  },
  'neon-flask'(s, kit) {
    const neon = { color: '#e0124f', glow: '#ff1f5e', glowPower: 0.24, rough: 0.5 };
    return kit.group(s.turn([[0, 0.012], [0.165, 0.012], [0.178, 0.035], [0.105, 0.195], [0, 0.195]], neon, undefined, undefined, 16),
      s.turn([[0, 0], [0.18, 0], [0.2, 0.03], [0.058, 0.32], [0.052, 0.4], [0.072, 0.412]], { color: '#e6dcff', opacity: 0.32, rough: 0.05, rim: 1.6 }, undefined, undefined, 18), s.can(0.055, 0.045, 0.085, { color: '#b98352', rough: 0.9 }, [0, 0.43, 0], undefined, 10),
      s.ball(0.02, neon, [0.02, 0.25, 0.02], 8, 5), s.ball(0.014, neon, [-0.02, 0.3, 0.01], 8, 5));
  },
  // White goes in on the left, opinions come out on the right.
  prism(s, kit) {
    const r = 0.21, body = [[-r, 0], [r, 0], [0, r * 1.73]], rays = ['#ff4f7b', '#ff9a4d', '#ffd84d', '#5fe08a', '#4db8ff', '#a878ff'], out = kit.group();
    out.add(s.plate(body, 0.2, { color: '#7fb4ff', glow: '#3d6fd0', glowPower: 0.16, opacity: 0.5, rough: 0.05, rim: 1.6 }, [], [-0.05, 0, 0]));
    for (const [a, b] of [[body[0], body[1]], [body[1], body[2]], [body[2], body[0]]]) for (const z of [-0.1, 0.1]) {
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      out.add(s.box(long, 0.011, 0.011, { color: '#ffffff', glow: '#e8f2ff', glowPower: 0.5 }, [(a[0] + b[0]) / 2 - 0.05, (a[1] + b[1]) / 2 + 0.004, z], [0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])]));
    }
    rays.forEach((color, i) => {
      const a = 0.1 - i * 0.115, from = [0.055, 0.2 - i * 0.012], long = 0.23;
      out.add(s.box(long, 0.03, 0.03, { color, glow: true, glowPower: 0.2 }, [from[0] + Math.cos(a) * long / 2, from[1] + Math.sin(a) * long / 2, 0], [0, 0, a]));
    });
    out.add(s.box(0.17, 0.018, 0.018, { color: '#ffffff', glow: true, glowPower: 0.9 }, [-0.225, 0.155, 0], [0, 0, 0.22]));
    return out;
  },
  // On its edge, turned a little, with a raised rim around nothing at all.
  'blank-coin'(s, kit) {
    const metal = { color: '#e8dcc0', metal: 0.55, rough: 0.3 }, r = 0.23, t = 0.032;
    const coin = kit.group(s.turn([[0, -t * 0.45], [r * 0.8, -t * 0.45], [r * 0.85, -t], [r * 0.97, -t], [r, -t * 0.7], [r, t * 0.7], [r * 0.97, t], [r * 0.85, t], [r * 0.8, t * 0.45], [0, t * 0.45]], metal, undefined, undefined, 26),
      s.can(r * 0.76, r * 0.76, 0.002, { color: '#bfb08d', metal: 0.5, rough: 0.45 }, [0, t * 0.46, 0], undefined, 26));
    return kit.group(s.put(coin, [0, r, 0], [Math.PI / 2 - 0.08, 0, 0]));
  },
};

// ── toys ──────────────────────────────────────────────────────────────────
const TOYS = {
  sparkler(s, kit) {
    const hot = { color: '#fff3cf', glow: '#ffd27a', glowPower: 1.5 }, spark = { color: '#ffb84d', glow: true, glowPower: 1.2 }, out = kit.group();
    out.add(s.can(0.0095, 0.0095, 0.3, STEEL, [-0.072, 0.137, 0], [0, 0, -0.5], 6), s.can(0.02, 0.02, 0.12, { color: '#6b6875', rough: 0.95 }, [0.025, 0.31, 0], [0, 0, -0.5], 8), s.ball(0.042, hot, [0.06, 0.375, 0], 10, 6));
    for (let i = 0; i < 14; i++) {                                 // long and short rays in turn, a few of them towards the viewer
      const a = i / 14 * TAU, long = i % 2 ? 0.085 : 0.15, tilt = (i % 3 - 1) * 0.5, ray = kit.group(s.can(0, 0.011, long, i % 2 ? hot : spark, [0, 0.035 + long / 2, 0], undefined, 4));
      out.add(s.put(ray, [0.06, 0.375, 0], [tilt, 0, a]));
    }
    for (const [x, y, z] of [[0.24, 0.43, 0.02], [-0.1, 0.49, 0], [0.2, 0.25, 0.05], [-0.07, 0.29, 0.06]]) out.add(s.box(0.02, 0.02, 0.02, spark, [x, y, z], [0.6, 0.5, 0.7]));
    return out;
  },
  popper(s, kit) {
    const cone = kit.group(), colors = ['#ff4f7b', '#f5ecdd'], bits = ['#ffd27a', '#38d6c4', '#6aa8ff', '#ff4f7b', '#d58bff', '#ff7a3d'];
    for (let i = 0; i < 5; i++) cone.add(s.can(0.035 + (i + 1) * 0.019, 0.035 + i * 0.019, 0.052, { color: colors[i % 2], rough: 0.6 }, [0, 0.026 + i * 0.052, 0], undefined, 14, true));
    cone.add(s.can(0.036, 0.036, 0.012, { color: '#c99a45', rough: 0.4 }, [0, 0, 0], undefined, 10), s.ring(0.13, 0.011, { color: '#ffd27a', rough: 0.4 }, [0, 0.26, 0], [Math.PI / 2, 0, 0], 4, 14), s.can(0.125, 0.125, 0.004, { color: '#4a1a30', rough: 0.9 }, [0, 0.25, 0], undefined, 12));
    const out = kit.group(s.put(cone, [-0.1, 0.03, 0], [0.1, 0, -0.55]));
    for (let i = 0; i < 13; i++) {
      const a = 0.55 + Math.sin(i * 2.4) * 0.5, d = 0.31 + (i * 7 % 5) * 0.036;
      out.add(s.box(0.034, 0.034, 0.008, { color: bits[i % 6], glow: true, glowPower: 0.25 }, [-0.1 + Math.sin(a) * d, 0.03 + Math.cos(a) * d, Math.sin(i * 4.1) * 0.09], [i, i * 1.7, i * 0.6]));
    }
    return out;
  },
  'bubble-tin'(s, kit) {
    const blue = { color: '#4a86e8', rough: 0.4 }, soap = { color: '#8fd0ff', glow: '#5aa8ff', glowPower: 0.18, opacity: 0.5, rough: 0.05, rim: 3 };
    return kit.group(s.can(0.115, 0.115, 0.23, blue, [-0.07, 0.115, 0], undefined, 16), s.can(0.117, 0.117, 0.07, { color: '#f5ecdd', rough: 0.6 }, [-0.07, 0.12, 0], undefined, 16, true), s.can(0.121, 0.121, 0.028, STEEL, [-0.07, 0.24, 0], undefined, 16),
      s.can(0.011, 0.011, 0.11, { color: '#ff7a3d', rough: 0.5 }, [-0.07, 0.3, 0], undefined, 6), s.ring(0.058, 0.012, { color: '#ff7a3d', rough: 0.5 }, [-0.07, 0.41, 0], undefined, 4, 14), s.ball(0.085, soap, [0.15, 0.31, 0.03], 12, 8), s.ball(0.045, soap, [0.1, 0.17, 0.13], 9, 6));
  },
  // The stick on its left, two fins, a pointed hat.
  rocket(s, kit) {
    const body = { color: '#ff7a3d', rough: 0.55 }, stripe = { color: '#f5ecdd', rough: 0.6 }, red = { color: '#d63a4f', rough: 0.55 };
    const rocket = kit.group(s.can(0.068, 0.068, 0.22, body, [0, 0.27, 0], undefined, 14), s.can(0, 0.092, 0.13, red, [0, 0.445, 0], undefined, 14), s.can(0.07, 0.07, 0.036, stripe, [0, 0.33, 0], undefined, 14, true), s.can(0.07, 0.07, 0.036, stripe, [0, 0.235, 0], undefined, 14, true),
      s.can(0.045, 0.058, 0.03, DARK, [0, 0.147, 0], undefined, 10), s.box(0.022, 0.4, 0.022, { color: '#c89a63', rough: 0.9 }, [-0.078, 0.2, 0.02]), s.wire([[0.01, 0.14, 0], [0.03, 0.09, 0.02], [0.07, 0.06, 0.03], [0.09, 0.09, 0.03]], 0.008, PAPER, 6), s.ball(0.02, { color: '#ffd27a', glow: true, glowPower: 1.4 }, [0.092, 0.1, 0.03], 7, 5));
    for (const x of [-1, 1]) rocket.add(s.plate([[0, 0], [0.075 * x, -0.045], [0.075 * x, 0.03], [0, 0.11]], 0.014, red, [], [0.062 * x, 0.18, 0]));
    return kit.group(s.put(rocket, [-0.03, 0.01, 0], [0, 0, -0.14]));
  },
  // Flat like a tin of polish, the lid leaning against it, and the colour climbing out.
  'smoke-tin'(s, kit) {
    const paint = { color: '#1f8f84', rough: 0.45 }, smoke = { color: '#6ff0df', glow: true, glowPower: 0.16, rough: 1, rim: 1 };
    return kit.group(s.can(0.165, 0.165, 0.09, paint, [0.02, 0.045, 0], undefined, 18), s.can(0.17, 0.17, 0.016, STEEL, [0.02, 0.085, 0], undefined, 18), s.can(0.15, 0.15, 0.006, DARK, [0.02, 0.093, 0], undefined, 14),
      s.can(0.165, 0.165, 0.03, { color: '#ffb13d', rough: 0.45 }, [-0.12, 0.155, 0.13], [Math.PI / 2 - 0.3, 0, 0.35], 18), s.ball(0.1, smoke, [0.04, 0.17, 0], 9, 6), s.ball(0.085, smoke, [0.12, 0.27, -0.01], 9, 6), s.ball(0.07, smoke, [0.02, 0.34, 0.01], 9, 6), s.ball(0.045, smoke, [0.11, 0.42, 0], 7, 5));
  },
  // Paper with four ribs, lit from below, and the flame that lifts it.
  'sky-lantern'(s, kit) {
    const paper = [[0.115, 0.09], [0.16, 0.2], [0.19, 0.32], [0.165, 0.42], [0.09, 0.47], [0, 0.48]], out = kit.group();
    out.add(s.turn(paper, { color: '#ffa257', glow: '#ff8a3d', glowPower: 0.42, rough: 0.9 }, undefined, undefined, 16), s.ring(0.117, 0.01, WOOD, [0, 0.09, 0], [Math.PI / 2, 0, 0], 4, 16));
    for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + 0.35; out.add(s.wire(paper.map(([r, y]) => [Math.sin(a) * (r + 0.003), y, Math.cos(a) * (r + 0.003)]), 0.006, { color: '#b5522a', rough: 0.9 }, 7, 3)); }
    out.add(s.can(0, 0.034, 0.085, { color: '#fff3cf', glow: '#ffc861', glowPower: 1.7 }, [0, 0.062, 0], undefined, 8), s.can(0.04, 0.034, 0.022, STEEL, [0, 0.012, 0], undefined, 8));
    return out;
  },
  // A shell as fireworkers tie it: a round body, string all over, a long fuse, and what it will be painted on the front.
  chrysanthemum(s, kit) {
    const string = { color: '#f5ecdd', rough: 0.9 }, petal = { color: '#ffd27a', glow: true, glowPower: 0.5 }, out = kit.group();
    out.add(s.ball(0.185, { color: '#7a45a8', rough: 0.65 }, [0, 0.225, 0], 12, 9), s.can(0.09, 0.105, 0.06, { color: '#b98352', rough: 0.9 }, [0, 0.03, 0], undefined, 12), s.ring(0.187, 0.008, string, [0, 0.225, 0], [0, Math.PI / 2, 0], 3, 16));
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; out.add(s.box(0.022, 0.085, 0.012, i % 2 ? petal : { color: '#ff9ad5', glow: true, glowPower: 0.45 }, [Math.sin(a) * 0.072, 0.225 + Math.cos(a) * 0.072, 0.178], [0, 0, -a])); }
    out.add(s.ball(0.024, petal, [0, 0.225, 0.186], 7, 5), s.wire([[0, 0.4, 0], [0.01, 0.45, 0], [0.06, 0.475, 0.01], [0.1, 0.44, 0.02]], 0.0115, string, 6), s.ball(0.02, { color: '#ffb84d', glow: true, glowPower: 1.4 }, [0.102, 0.436, 0.02], 7, 5));
    return out;
  },
  // Brass bell, one turn of tube, black rubber ball.
  'pocket-horn'(s, kit) {
    const brass = { color: '#e0ab4c', metal: 0.7, rough: 0.25 }, horn = kit.group();
    horn.add(s.turn([[0.024, 0], [0.028, 0.1], [0.045, 0.17], [0.085, 0.215], [0.15, 0.238], [0.153, 0.246], [0.08, 0.225], [0, 0.17]], brass, undefined, undefined, 16), s.ball(0.092, { color: '#c8324f', rough: 0.6 }, [0, -0.135, 0], 12, 8), s.can(0.036, 0.036, 0.05, brass, [0, -0.03, 0], undefined, 10));
    const out = kit.group(s.put(horn, [-0.02, 0.2, 0], [0.45, 0, -Math.PI / 2 + 0.28]), s.ring(0.062, 0.017, brass, [-0.01, 0.12, 0.0], [0, 0, 0], 5, 14));
    return out;
  },
};

// ── things nobody has drawn yet ───────────────────────────────────────────
/** What stands in for a thing without a model says at least what kind of thing it is. Its colours are its own, the trim is its rarity. */
function standIns(s, kit, parcel) {
  const own = (def, rough = 0.7) => ({ color: def?.color ?? '#6b6875', rough }), trim = def => ({ color: TRIM[def?.rarity] ?? TRIM.common, rough: 0.4 });
  const clothes = {
    hat: def => kit.group(s.can(0.23, 0.23, 0.022, own(def), [0, 0.011, 0], undefined, 20), s.can(0.115, 0.135, 0.19, own(def), [0, 0.115, 0], undefined, 16), s.can(0.138, 0.141, 0.045, trim(def), [0, 0.045, 0], undefined, 16)),
    face: def => kit.group(s.ring(0.095, 0.017, own(def), [-0.115, 0.13, 0.05]), s.ring(0.095, 0.017, own(def), [0.115, 0.13, 0.05]), s.box(0.05, 0.017, 0.017, trim(def), [0, 0.15, 0.05]), ...[-1, 1].map(x => s.box(0.014, 0.018, 0.26, own(def), [x * 0.213, 0.14, -0.08]))),
    shoes: def => kit.group(...[-1, 1].flatMap(x => [s.box(0.13, 0.035, 0.34, trim(def), [x * 0.1, 0.0175, 0]), s.box(0.12, 0.08, 0.32, own(def), [x * 0.1, 0.073, 0]), s.box(0.12, 0.12, 0.16, own(def), [x * 0.1, 0.16, -0.08])])),
    back: def => kit.group(kit.box(0.32, 0.36, 0.16, kit.mat(own(def)), [0, 0.18, 0]), kit.box(0.24, 0.15, 0.05, kit.mat(own(def)), [0, 0.12, 0.1]), kit.box(0.33, 0.1, 0.17, kit.mat(trim(def)), [0, 0.32, 0.005]), s.ring(0.05, 0.012, trim(def), [0, 0.39, 0])),
  };
  const kinds = {
    wearable: def => (clothes[def.slot] ?? (() => kit.group(kit.box(0.4, 0.07, 0.3, kit.mat(own(def, 0.95)), [0, 0.035, 0]), kit.box(0.38, 0.06, 0.29, kit.mat(own(def, 0.95)), [0, 0.1, 0]), kit.box(0.12, 0.034, 0.1, kit.mat(trim(def)), [0, 0.135, 0.09]))))(def),
    gear: def => kit.group(kit.box(0.42, 0.24, 0.2, kit.mat(own(def)), [0, 0.12, 0]), kit.box(0.425, 0.03, 0.205, kit.mat(trim(def)), [0, 0.17, 0]), s.box(0.06, 0.06, 0.02, BRASS, [0, 0.165, 0.105]), s.ring(0.07, 0.014, DARK, [0, 0.25, 0])),
    tool: def => kit.group(s.can(0.13, 0.13, 0.26, own(def), [0, 0.13, 0], undefined, 18), s.can(0.136, 0.136, 0.05, trim(def), [0, 0.27, 0], undefined, 18), s.box(0.12, 0.1, 0.01, PAPER, [0, 0.13, 0.13])),
    material: def => kit.group(s.box(0.36, 0.03, 0.3, WOOD, [0, 0.015, 0]), ...[-1, 1].flatMap(e => [s.box(0.36, 0.13, 0.025, WOOD, [0, 0.085, e * 0.14]), s.box(0.025, 0.13, 0.28, WOOD, [e * 0.17, 0.085, 0])]), ...[[-0.08, 0.15, 0.03], [0.07, 0.15, -0.04], [0.02, 0.2, 0.02]].map(at => s.ball(0.085, own(def, 0.4), at, 10, 7)), s.box(0.12, 0.06, 0.01, trim(def), [0, 0.085, 0.157])),
    artifact: def => kit.group(kit.box(0.34, 0.12, 0.28, kit.mat(DARK), [0, 0.06, 0]), s.can(0.055, 0.075, 0.1, BRASS, [0, 0.17, 0], undefined, 12), s.ball(0.115, { ...own(def, 0.25), glow: def?.color ?? '#ffd27a', glowPower: 0.3 }, [0, 0.31, 0], 14, 10), s.box(0.14, 0.05, 0.01, trim(def), [0, 0.06, 0.144])),
    keepsake: def => kit.group(kit.box(0.36, 0.42, 0.04, kit.mat({ ...BRASS }), [0, 0.215, 0]), s.box(0.29, 0.35, 0.01, own(def), [0, 0.215, 0.022]), s.can(0.07, 0.07, 0.012, trim(def), [0, 0.23, 0.03], [Math.PI / 2, 0, 0], 16), s.box(0.05, 0.3, 0.02, DARK, [0, 0.16, -0.08], [0.4, 0, 0])),
    ticket: def => {
      const bite = [[-0.21, -0.11], [0.21, -0.11], [0.21, -0.04], [0.175, 0], [0.21, 0.04], [0.21, 0.11], [-0.21, 0.11], [-0.21, 0.04], [-0.175, 0], [-0.21, -0.04]];
      return kit.group(s.plate(bite, 0.014, own(def), [], [0.02, 0.21, -0.03], [0, 0, 0.32]), s.plate(bite, 0.014, { color: '#f5ecdd', rough: 0.8 }, [], [0, 0.17, 0.01], [0, 0, 0.1]), s.box(0.2, 0.1, 0.004, trim(def), [0, 0.17, 0.02], [0, 0, 0.1]));
    },
    blueprint: def => kit.group(s.box(0.42, 0.008, 0.32, { color: '#2f62b8', rough: 0.8 }, [0, 0.004, 0]), ...[-0.08, 0, 0.08].map(z => s.box(0.3, 0.003, 0.008, PAPER, [0, 0.009, z])), s.can(0.04, 0.04, 0.44, { color: '#3f7ad6', rough: 0.8 }, [0, 0.04, -0.15], [0, 0, Math.PI / 2], 12), s.can(0.043, 0.043, 0.05, trim(def), [0, 0.04, -0.15], [0, 0, Math.PI / 2], 12)),
    vehicle: def => kit.group(kit.box(0.46, 0.11, 0.22, kit.mat(own(def, 0.35)), [0, 0.115, 0]), kit.box(0.23, 0.1, 0.19, kit.mat({ color: '#a9d8e6', rough: 0.15 }), [-0.02, 0.21, 0]), s.box(0.465, 0.02, 0.225, trim(def), [0, 0.11, 0]), ...[-0.14, 0.14].flatMap(x => [-0.11, 0.11].map(z => s.can(0.062, 0.062, 0.045, DARK, [x, 0.062, z], [Math.PI / 2, 0, 0], 12)))),
    pet: def => kit.group(kit.box(0.4, 0.04, 0.28, kit.mat(WOOD), [0, 0.02, 0]), s.ball(0.125, own(def, 0.9), [0, 0.15, 0], 12, 8), s.ball(0.02, DARK, [-0.045, 0.18, 0.115], 6, 5), s.ball(0.02, DARK, [0.045, 0.18, 0.115], 6, 5), ...[-1, 1].map(x => s.can(0, 0.04, 0.09, own(def, 0.9), [x * 0.07, 0.285, 0], [0, 0, -x * 0.25], 6)), s.ring(0.1, 0.014, trim(def), [0, 0.08, 0], [Math.PI / 2, 0, 0], 4, 16)),
  };
  return def => (kinds[def?.kind] ? kinds[def.kind](def) : parcel(def));
}

export function create(eco) {
  const { looks, app } = eco, { kit } = app.props, s = shapes(kit);
  for (const [name, build] of Object.entries({ ...PARTS, ...TOYS })) looks.set(`economy:${name}`, () => kit.join(build(s, kit)));
  looks.fallback = standIns(s, kit, looks.fallback);
  return { names: [...Object.keys(PARTS), ...Object.keys(TOYS)].map(name => `economy:${name}`) };
}
