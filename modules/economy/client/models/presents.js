// What a present and the twelve things in it look like: in the bag and above the hands, on somebody who wears them, and put up in a world.
// The same rules as in goods.js: half a metre, on y = 0, the front towards +Z, at most 600 triangles.
import { PARCEL, grown } from '../../shared/presents.js';
import { rng } from '../../../../shared/rng.js';
import { dyed } from '../looks.js';
import { shapes } from './goods.js';

const TAU = Math.PI * 2, PLUM = { color: '#a43f5f', rough: 0.85 }, CREAM = { color: '#f5ecdd', rough: 0.85 }, INK = { color: '#241a38', rough: 0.7 };
const BRASS = { color: '#c99a45', metal: 0.8, rough: 0.35 }, WOOD = { color: '#8a5636', rough: 0.8 }, SOIL = { color: '#4a2f2a', rough: 1 };
const PAPERS = ['#ff4f7b', '#ffd27a', '#38d6c4', '#6aa8ff', '#f5ecdd', '#ff7a3d'], PETALS = ['#ff9ad5', '#ffd27a', '#8fd9ff', '#ff7a3d', '#d58bff'];
const FACE = "'Barlow', 'Segoe UI', sans-serif";

/** The points of a star, clockwise from the top. */
const star = (r, k = 0.45, n = 5) => Array.from({ length: n * 2 }, (_, i) => { const a = i / n * Math.PI, q = i % 2 ? r * k : r; return [Math.sin(a) * q, Math.cos(a) * q]; });
/** A sickle that is open to the right. */
const sickle = r => {
  // the outer circle from the lower tip round to the upper one, and back along a smaller circle that lies further right and meets it in both tips
  const outer = 0.896, inner = 1.35, arc = (n, from, to, x, q) => Array.from({ length: n }, (_, i) => { const a = from + i / (n - 1) * (to - from); return [x + Math.cos(a) * q, Math.sin(a) * q]; });
  return [...arc(13, TAU - outer, outer, 0, r), ...arc(11, inner, TAU - inner, r * 0.45, r * 0.8).slice(1, -1)];
};

/** Folded paper: triangles with hard edges, seen from both sides. */
function folded(kit, triangles, opts) {
  const { THREE } = kit, geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(triangles.flat(2), 3));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, kit.mat({ rough: 0.9, ...opts, side: THREE.DoubleSide }));
}
/** The paper bird, one half a mirror of the other. up: how far the wings are raised, metres. shine: in the air it glows a little, or one loses it against the dusk. */
export function bird(kit, up = 0.12, shine = 0) {
  const lit = (color, rest) => ({ ...rest, color, ...(shine && { glow: color, glowPower: shine }) });
  const both = list => [...list, ...list.map(t => t.map(([x, y, z]) => [-x, y, z]))];
  return kit.group(
    folded(kit, both([[[0, 0.02, 0.02], [0.004, 0.13, 0.12], [0.03, 0.1, -0.06]], [[0, 0.02, 0.02], [0.03, 0.1, -0.06], [0, 0.17, -0.24]], [[0.004, 0.13, 0.12], [0, 0.24, 0.17], [0, 0.02, 0.02]], [[0, 0.24, 0.17], [0, 0.2, 0.25], [0.012, 0.21, 0.17]]]), lit(CREAM.color, CREAM)),
    folded(kit, both([[[0.004, 0.13, 0.13], [0.15, 0.13 + up * 0.5, 0.02], [0.02, 0.11, -0.1]], [[0.15, 0.13 + up * 0.5, 0.02], [0.27, 0.12 + up, -0.12], [0.02, 0.11, -0.1]]]), lit('#8fd9ff')),
  );
}
const confetti = (s, n, at) => { const r = rng(5); return Array.from({ length: n }, (_, i) => s.box(0.034, 0.005, 0.024, { color: PAPERS[i % 6], rough: 0.8 }, at(r, i), [r() * 3, r() * 3, r() * 3])); };

const LOOKS = {
  present(s, kit) {
    const { paper, ribbon } = wrapping(kit);
    return kit.group(paper, ribbon, s.plate([[-0.05, -0.03], [0.04, -0.03], [0.06, 0], [0.04, 0.03], [-0.05, 0.03]], 0.006, { color: '#ffd27a', rough: 0.8 }, [], [0.13, 0.17, 0.165], [0, 0, -0.35]));
  },
  'paper-star'(s, kit, [one, two]) {
    const points = star(0.21), out = kit.group();
    points.forEach((p, i) => { const q = points[(i + 1) % points.length]; out.add(folded(kit, [[[0, 0, 0.05], [...p, 0], [...q, 0]]], { color: i % 2 ? two : one })); });
    return kit.group(s.put(out, [0, 0.21, 0], [-0.08, 0, 0]));
  },
  'moon-badge'(s, kit, [night, moon, tin]) {
    const badge = kit.group(s.can(0.2, 0.2, 0.035, { color: tin, metal: 0.75, rough: 0.35 }, [0, 0, 0], [Math.PI / 2, 0, 0], 24), s.can(0.182, 0.182, 0.012, { color: night, rough: 0.4 }, [0, 0, 0.018], [Math.PI / 2, 0, 0], 24),
      s.plate(sickle(0.115), 0.008, { color: moon, rough: 0.5 }, [], [0, 0, 0.026]), ...[[0.06, 0.07], [0.11, -0.03], [0.03, -0.02]].map(([x, y], i) => s.plate(star(0.024 - i * 0.004, 0.4, 4), 0.006, { color: moon, rough: 0.5 }, [], [x, y, 0.026])));
    return kit.group(s.put(badge, [0, 0.2, 0], [-0.12, 0, 0]));
  },
  'paper-crown'(s, kit, [paper, dots]) {
    const teeth = 7, high = u => 0.16 + 0.13 * Math.abs(((u * teeth) % 1) * 2 - 1), on = (u, y, r = 0.2) => [Math.sin(u * TAU) * r, y, Math.cos(u * TAU) * r];
    return kit.group(s.cloth((u, v) => on(u, 0.01 + v * high(u), 0.2 + v * 0.02), teeth * 4, 2, { color: paper, rough: 0.85 }), ...Array.from({ length: teeth }, (_, i) => s.ball(0.022, { color: dots, rough: 0.5 }, on(i / teeth, 0.3, 0.222), 7, 5)),
      s.ring(0.202, 0.009, { color: dots, rough: 0.6 }, [0, 0.035, 0], [Math.PI / 2, 0, 0], 4, 28));
  },
  'wrist-ribbon'(s, kit, [band, edge]) {
    const loop = side => s.cloth((u, v) => { const a = u * TAU; return [side * (0.075 - Math.cos(a) * 0.075), 0.3 + Math.sin(a) * 0.042, 0.13 + (v - 0.5) * 0.06]; }, 12, 1, { color: band, rough: 0.6 });
    const tail = side => s.cloth((u, v) => [side * (0.02 + v * 0.11) + (u - 0.5) * 0.05, 0.29 - v * 0.2, 0.15 + Math.sin(v * 4) * 0.02], 1, 5, { color: band, rough: 0.6 });
    return kit.group(s.cloth((u, v) => [Math.sin(u * TAU) * 0.15, 0.24 + (v - 0.5) * 0.09, Math.cos(u * TAU) * 0.13], 22, 1, { color: band, rough: 0.6 }), s.cloth((u, v) => [Math.sin(u * TAU) * 0.152, 0.24 + (v - 0.5) * 0.022, Math.cos(u * TAU) * 0.132], 22, 1, { color: edge, rough: 0.6 }),
      loop(1), loop(-1), tail(1), tail(-1), s.ball(0.028, { color: edge, rough: 0.6 }, [0, 0.3, 0.14], 8, 6));
  },
  'last-sparkler'(s, kit, colors, meta) {
    const wire = { color: '#6f6878', metal: 0.6, rough: 0.5 };
    if (meta?.used) return kit.group(s.put(kit.group(s.wire([[0, 0, 0], [0.004, 0.2, 0], [-0.012, 0.34, 0.004], [0.05, 0.42, 0]], 0.008, wire, 12), s.wire([[-0.004, 0.24, 0], [-0.012, 0.34, 0.004], [0.05, 0.42, 0]], 0.013, INK, 8)), [0.1, 0, 0], [0, 0, 0.4]));
    return kit.group(s.put(kit.group(s.can(0.008, 0.008, 0.46, wire, [0, 0.23, 0], undefined, 6), s.can(0.017, 0.017, 0.25, { color: '#8d8799', rough: 1 }, [0, 0.31, 0], undefined, 8), s.ball(0.03, { color: '#ffd27a', glow: true, glowPower: 1.2 }, [0, 0.45, 0], 8, 6),
      ...Array.from({ length: 7 }, (_, i) => s.box(0.006, 0.075, 0.006, { color: '#ffe9b8', glow: true, glowPower: 0.8 }, [Math.sin(i / 7 * TAU) * 0.075, 0.45 + Math.cos(i / 7 * TAU) * 0.075, 0], [0, 0, -i / 7 * TAU]))), [0.1, 0, 0], [0, 0, 0.35]));
  },
  'confetti-fist'(s, kit, colors, meta) {
    if (meta?.used) return kit.group(s.box(0.2, 0.012, 0.14, { color: '#ff4f7b', rough: 0.8 }, [0, 0.09, 0], [0.9, 0.3, 0.25]));
    return kit.group(s.can(0.17, 0.02, 0.26, { ...CREAM, side: kit.THREE.DoubleSide }, [0, 0.13, 0], undefined, 12, true), s.can(0.172, 0.172, 0.02, PLUM, [0, 0.255, 0], undefined, 12, true), ...confetti(s, 30, (r, i) => { const a = r() * TAU, q = Math.sqrt(r()) * 0.15; return [Math.sin(a) * q, 0.26 + (0.15 - q) * 0.7 + (i % 6 ? 0 : 0.1), Math.cos(a) * q]; }));
  },
  'paper-bird': (s, kit) => kit.group(s.put(kit.group(...bird(kit).children), [0, 0.1, 0], [0.45, 0.65, 0.15])),
  'music-box'(s, kit, [red]) {
    const pins = Array.from({ length: 10 }, (_, i) => s.box(0.008, 0.008, 0.008, CREAM, [-0.09 + i * 0.02, 0.2 + Math.cos(i * 2) * 0.04, Math.abs(Math.sin(i * 2)) * 0.042]));
    return kit.group(kit.box(0.34, 0.15, 0.24, kit.mat({ color: red, rough: 0.55 }), [0, 0.075, 0]), s.box(0.3, 0.012, 0.2, INK, [0, 0.152, 0]), s.put(kit.box(0.34, 0.2, 0.025, kit.mat({ color: red, rough: 0.55 })), [0, 0.24, -0.135], [-0.22, 0, 0]), s.plate(star(0.055, 0.42), 0.008, BRASS, [], [0, 0.25, -0.112], [-0.22, 0, 0]),
      s.can(0.042, 0.042, 0.22, BRASS, [0, 0.2, 0], [0, 0, Math.PI / 2], 12), ...pins, s.box(0.2, 0.008, 0.05, { color: '#b9c3cc', metal: 0.75, rough: 0.3 }, [0, 0.165, 0.07]),
      s.wire([[0.17, 0.09, 0], [0.22, 0.09, 0], [0.22, 0.16, 0], [0.25, 0.16, 0]], 0.009, BRASS, 8), s.ball(0.022, WOOD, [0.255, 0.16, 0], 8, 6));
  },
  seed(s, kit) {
    const seed = s.ball(0.115, { color: '#8a5636', rough: 0.6 }, [0, 0.13, 0], 12, 8), leaf = side => folded(kit, [[[0, 0.3, 0], [side * 0.07, 0.36, 0.02], [side * 0.13, 0.35, 0]], [[0, 0.3, 0], [side * 0.13, 0.35, 0], [side * 0.07, 0.31, -0.01]]], { color: '#7fc96a' });
    seed.scale.set(0.85, 1.12, 0.75);
    return kit.group(seed, s.wire([[0.02, 0.05, 0.085], [0.05, 0.14, 0.088], [0.02, 0.22, 0.05]], 0.007, { color: '#d9b98a', rough: 0.8 }, 8), s.can(0.008, 0.011, 0.07, { color: '#7fc96a', rough: 0.8 }, [0, 0.275, 0], undefined, 6), leaf(1), leaf(-1));
  },
  postcard(s, kit) {
    const card = kit.group(s.box(0.46, 0.32, 0.008, CREAM), s.box(0.42, 0.28, 0.004, { color: '#ffb27a', rough: 0.9 }, [0, 0, 0.006]), s.box(0.42, 0.13, 0.004, { color: '#d9688a', rough: 0.9 }, [0, -0.075, 0.007]), s.can(0.055, 0.055, 0.004, { color: '#fff0c4', glow: true, glowPower: 0.3 }, [0.07, 0.015, 0.008], [Math.PI / 2, 0, 0], 16),
      ...[[-0.17, 0.12], [-0.11, 0.17], [-0.045, 0.1], [0.02, 0.08], [0.1, 0.13], [0.165, 0.09]].map(([x, h]) => s.box(0.052, h, 0.004, INK, [x, -0.14 + h / 2, 0.01])));
    return kit.group(s.put(card, [0, 0.19, 0], [-0.2, 0, 0.06]));
  },
  'evening-jar': (s, kit) => jar(s, kit),
  pinwheel: (s, kit) => kit.group(s.can(0.009, 0.009, 0.3, CREAM, [0, 0.15, -0.02], undefined, 6), s.put(sails(s, kit), [0, 0.31, 0], [0, 0, 0.3])),
};

/** The paper and the ribbon of a present, apart, because the scene takes them off one after the other. */
export function wrapping(kit) {
  const paper = kit.group(kit.box(0.34, 0.25, 0.3, kit.mat(PLUM), [0, 0.125, 0])), cream = kit.mat({ ...CREAM, rough: 0.5 }), bow = side => kit.tube([[0, 0.255, 0], [side * 0.09, 0.34, 0.02], [side * 0.13, 0.29, 0.03], [0, 0.258, 0.005]], 0.016, cream);
  return { paper, ribbon: kit.group(kit.box(0.05, 0.258, 0.308, cream, [0, 0.125, 0], { bevel: 0.004 }), kit.box(0.348, 0.258, 0.05, cream, [0, 0.125, 0], { bevel: 0.004 }), bow(1), bow(-1)) };
}
function jar(s, kit) {
  const layers = ['#6a3f8f', '#d9688a', '#ffb27a'].map((color, i) => s.can(0.135, 0.135, 0.075, { color, glow: true, glowPower: 0.45 + i * 0.12, rough: 0.6 }, [0, 0.255 - i * 0.078, 0], undefined, 14));
  return kit.group(...layers, ...[[-0.05, 0.27], [0.06, 0.285], [0.01, 0.235]].map(([x, y]) => s.ball(0.011, { color: '#ffffff', glow: true, glowPower: 1.4 }, [x, y, 0.132], 6, 4)),
    s.turn([[0, 0], [0.155, 0], [0.165, 0.03], [0.165, 0.29], [0.115, 0.345], [0.115, 0.37]], { color: '#e6dcff', opacity: 0.25, rough: 0.05, rim: 1.4 }, undefined, undefined, 18), s.can(0.12, 0.105, 0.06, { color: '#b98352', rough: 0.95 }, [0, 0.4, 0], undefined, 14),
    s.ring(0.118, 0.01, CREAM, [0, 0.352, 0], [Math.PI / 2, 0, 0], 4, 18));
}
/** The four sails, turning around z. */
function sails(s, kit) {
  const out = kit.group(s.ball(0.026, BRASS, [0, 0, 0.045], 8, 6));
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * TAU, at = (x, y, z) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];
    out.add(folded(kit, [[at(0, 0, 0), at(0.19, 0, 0), at(0.17, 0.12, 0.025)]], { color: PAPERS[i % 2 ? 1 : 5] }), folded(kit, [[at(0, 0, 0.04), at(0.17, 0.12, 0.025), at(0.03, 0.14, 0.05)]], { color: PAPERS[i % 2 ? 0 : 2] }));
  }
  return out;
}

// ── worn ──────────────────────────────────────────────────────────────────
/** What clothes look like on somebody; how such a function works is explained in client/kernel/avatars-pieces.js. */
const LAPEL = [0.082, 1.2];
const WORN = {
  'paper-star': { slot: 'neck', build(m, { c }, { B, chest }) {
    const on = off => (u, v) => chest(LAPEL[0] + u, LAPEL[1] + v, off);
    m.bone(B.chest).paint(c[1], { rough: 0.85 }).sign(star(0.058), on(0.012)).paint(c[0], { rough: 0.85 }).sign(star(0.046), on(0.019));
  } },
  'moon-badge': { slot: 'neck', build(m, { c }, { B, chest }) {
    const [x, y, z] = chest(...LAPEL, 0), round = r => Array.from({ length: 12 }, (_, i) => [Math.sin(i / 12 * TAU) * r, Math.cos(i / 12 * TAU) * r]), on = (du, off) => (u, v) => [x + u + du, y + v, z - off + (u + du) * 0.36];
    m.bone(B.chest).paint(c[2], { rough: 0.3, metal: 0.65 }).disc(chest(...LAPEL, 0.01), 0.048, 0.014, { seg: 14, turn: [0, -0.35, 0] }).paint(c[0], { rough: 0.4 }).disc(chest(...LAPEL, 0.016), 0.042, 0.012, { seg: 14, turn: [0, -0.35, 0] });
    m.paint(c[1], { rough: 0.5 }).sign(round(0.028), on(-0.003, 0.025)).paint(c[0], { rough: 0.4 }).sign(round(0.024), on(0.009, 0.028));      // a full moon, and the night in front of it
  } },
  'paper-crown': { slot: 'hat', covers: 0, top: 0.1, build(m, { c }, { B, around }) {
    const teeth = m.detail < 0.6 ? 5 : 7, n = teeth * 2, ring = (off, high) => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * TAU, y = high ? (i % 2 ? 1.785 : 1.87) : 1.7, [x, front, back] = around(1.7, off); return [Math.sin(a) * x, y, -Math.cos(a) * (Math.cos(a) > 0 ? front : back ?? front)]; });
    m.bone(B.head).paint(c[0], { rough: 0.85 }).sheet([ring(0.022, false), ring(0.036, true)]);
    ring(0.038, true).forEach((p, i) => { if (i < n && !(i % 2)) m.paint(c[1], { rough: 0.4 }).bead(p, 0.013, [p[0], 0, p[2]]); });
  } },
  'wrist-ribbon': { slot: 'hands', any: true, build(m, { c }, { B, b, sleeve }) {
    const y = 0.852, r = sleeve(y) + 0.005, x = -b.shoulder, z = -r - 0.008;
    m.bone(B.foreL).paint(c[0], { rough: 0.6 }).loft([[y - 0.024, r], [y - 0.02, r + 0.008], [y + 0.02, r + 0.008], [y + 0.024, r]].map(([v, q]) => [v, q, q, q, { x }]), { seg: 10, n: 2, cap: 'none' });
    for (const side of [1, -1]) {
      m.tube([[x, y, z], [x + side * 0.045, y + 0.026, z - 0.012], [x + side * 0.07, y + 0.004, z - 0.008]], [[0.006, 0.006], [0.026, 0.009], [0.016, 0.006]], { seg: 5 });
      m.tube([[x, y, z], [x + side * 0.024, y - 0.05, z - 0.006], [x + side * 0.04, y - 0.1, z]], [[0.006, 0.004], [0.013, 0.004], [0.015, 0.004]], { seg: 4 });
    }
    m.paint(c[1], { rough: 0.6 }).bead([x, y, z - 0.008], 0.014);
  } },
};

export function create(eco) {
  const { app, looks } = eco, { kit } = app.props, { THREE } = app.engine, s = shapes(kit), wind = app.engine.uniforms.uWind;
  for (const [name, build] of Object.entries(LOOKS)) looks.set(`economy:${name}`, (k, def, meta) => kit.join(build(s, kit, def?.data?.colors ? dyed(def, meta).c : [def?.color], meta)));
  for (const [name, piece] of Object.entries(WORN)) app.avatars.piece(`economy:${name}`, piece);

  // ── put up ──────────────────────────────────────────────────────────────
  /** Whoever walks up to one reads for whom it was. */
  function use({ type, data }) {
    const day = data.given ? `, ${new Date(data.given).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}` : '';
    app.ui.toast(`From ${data.from ?? 'somebody'} for ${data.to ?? 'somebody'}${day}.${type.endsWith('-seed') && grown(data.since ?? 0, app.net.now()) < 1 ? ' It has not opened yet.' : ''}`, { icon: 'gift', ms: 5000 });
  }
  const lean = t => Math.sin(t * 1.3) * 0.03 + Math.min(0.08, Math.hypot(wind.value.x, wind.value.y) * 0.02);

  app.props.model('economy:put-seed', { use,
    build(k, data) {
      const r = rng(data.seed ?? 1), color = r.pick(PETALS), petals = r.int(6, 9), tall = r.range(0.62, 0.85), out = kit.group();
      const ground = s.can(0.1, 0.19, 0.06, SOIL, [0, 0.03, 0], undefined, 12), green = { color: '#5fa85a', rough: 0.85 };
      const leaf = (y, a, l) => { const c = Math.cos(a), z = Math.sin(a), at = (d, side, h) => [c * d - z * side, y + h, z * d + c * side]; return folded(kit, [[at(0, 0, 0), at(l * 0.55, 0.055, 0.09), at(l, 0, 0.05)], [at(0, 0, 0), at(l, 0, 0.05), at(l * 0.55, -0.055, 0.09)]], green); };
      const stem = kit.join(kit.group(s.wire([[0, 0, 0], [0.015, tall * 0.5, 0.01], [0, tall, 0]], 0.014, green, 10, 5), leaf(tall * 0.25, r() * TAU, 0.2), leaf(tall * 0.45, r() * TAU, 0.17)));
      const cup = kit.group(s.ball(0.055, { color: '#ffe9b8', glow: true, glowPower: 0.35, rough: 0.8 }, [0, 0.03, 0], 10, 6));
      for (let i = 0; i < petals; i++) {
        const a = i / petals * TAU, w = Math.PI / petals * 1.05, at = (q, y, da) => [Math.sin(a + da) * q, y, Math.cos(a + da) * q];
        cup.add(folded(kit, [[at(0.03, 0, 0), at(0.13, 0.05, -w), at(0.2, 0.1, 0)], [at(0.03, 0, 0), at(0.2, 0.1, 0), at(0.13, 0.05, w)]], { color, glow: color, glowPower: 0.12 }));
      }
      const plant = kit.group(stem, kit.join(cup));
      plant.position.y = 0.05;
      out.add(kit.join(kit.group(ground)), plant);
      out.userData = { plant, stem, cup: plant.children[1], tall, k: -1, turn: r() * TAU };
      return out;
    },
    update(view, prop, dt, t) {
      const u = view.userData, k = grown(prop.data.since ?? 0, app.net.now());
      u.plant.rotation.z = lean(t + u.turn) * k;
      u.plant.rotation.x = Math.sin(t * 0.9 + u.turn) * 0.025 * k;
      if (Math.abs(k - u.k) < 0.001 && (k < 1 || u.k === 1)) return;
      u.k = k;
      const up = 0.12 + 0.88 * Math.min(1, k / 0.75), open = Math.max(0, (k - 0.7) / 0.3), size = 0.25 + 0.55 * Math.max(0, (k - 0.35) / 0.65) + 0.2 * open;      // first the stem, then a bud, then the flower
      u.stem.scale.set(0.5 + up / 2, up, 0.5 + up / 2);
      u.cup.position.y = u.tall * up;
      u.cup.visible = k > 0.35;
      u.cup.scale.set(size * (0.32 + 0.68 * open), size * (1.7 - 0.7 * open), size * (0.32 + 0.68 * open));
    },
  });

  app.props.model('economy:put-pinwheel', { use,
    build() {
      const turn = kit.group(kit.join(sails(s, kit))), out = kit.group(kit.join(kit.group(s.can(0.014, 0.016, 1.05, CREAM, [0, 0.525, 0], undefined, 8), s.can(0.05, 0.08, 0.03, WOOD, [0, 0.015, 0], undefined, 10))), turn);
      turn.position.set(0, 1.05, 0.04);
      turn.scale.setScalar(1.6);
      out.userData = { turn };
      return out;
    },
    update(view, prop, dt, t) { view.userData.turn.rotation.z -= dt * (1.1 + Math.hypot(wind.value.x, wind.value.y) * 1.4 + Math.sin(t * 0.4 + prop.x) * 0.6); },
  });

  app.props.model('economy:put-evening-jar', { use, build: () => kit.join(jar(s, kit)) });

  app.props.model('economy:put-postcard', { use,
    build(k, data) {
      const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 352 }), map = new THREE.CanvasTexture(canvas), out = kit.group();
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.4), kit.mat({ own: true, map, rough: 0.85 })), card = kit.group(kit.join(kit.group(s.box(0.6, 0.42, 0.012, CREAM))), face);
      face.position.z = 0.008;
      s.put(card, [0, 0.72, 0], [-0.16, 0, 0]);
      card.scale.setScalar(1.35);
      out.add(kit.join(kit.group(s.box(0.36, 0.03, 0.2, WOOD, [0, 0.015, 0]), s.can(0.013, 0.013, 0.42, BRASS, [0, 0.23, -0.04], undefined, 8), s.box(0.26, 0.022, 0.06, BRASS, [0, 0.445, 0.022]))), card);
      out.userData = { map, gone: false };
      paint(canvas.getContext('2d'), data, null);
      const worlds = app.tryUse('worlds');
      if (data.place && worlds?.thumb) {
        worlds.thumb(data.place).then(url => { const img = new Image(); img.src = url; return img.decode().then(() => img); }).then(img => { if (out.userData.gone) return; paint(canvas.getContext('2d'), data, img); map.needsUpdate = true; }, () => { /* the painted evening stays */ });
      }
      return out;
    },
    dispose(view) { view.userData.gone = true; view.userData.map.dispose(); },
  });

  /** A postcard: the picture of the world, or an evening when there is none, and who sent whom what from where. */
  function paint(g, data, img) {
    const W = 512, H = 352, top = 238, fit = (text, y, size, color, weight = 600) => { do g.font = `${weight} ${size}px ${FACE}`; while (g.measureText(text).width > W - 48 && (size -= 2) > 12); g.fillStyle = color; g.fillText(text, W / 2, y); };
    g.fillStyle = CREAM.color; g.fillRect(0, 0, W, H);
    g.save(); g.beginPath(); g.rect(14, 14, W - 28, top - 14); g.clip();
    if (img) { const k = Math.max((W - 28) / img.width, (top - 14) / img.height); g.drawImage(img, W / 2 - img.width * k / 2, 14 + (top - 14 - img.height * k) / 2, img.width * k, img.height * k); } else {
      const sky = g.createLinearGradient(0, 14, 0, top), r = rng(data.seed ?? 3);
      sky.addColorStop(0, '#3b2a63'); sky.addColorStop(0.6, '#d9688a'); sky.addColorStop(1, '#ffb27a');
      g.fillStyle = sky; g.fillRect(0, 0, W, top);
      g.fillStyle = '#fff0c4'; g.beginPath(); g.arc(r.range(150, 360), 165, 34, 0, 7); g.fill();
      g.fillStyle = '#241a38';
      for (let x = 0; x < W; x += 34) { const h = r.range(30, 105); g.fillRect(x, top - h, 35, h); }
    }
    g.restore();
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    fit(`Greetings from ${data.world ?? 'behind a closed door'}`, 286, 46, '#2a1f2e', 700);
    fit(`For ${data.to ?? 'you'}, from ${data.from ?? 'somebody'}`, 329, 34, '#5a3a48', 600);
  }

  return { names: [PARCEL, ...Object.keys(LOOKS).slice(1).map(name => `economy:${name}`)] };
}
