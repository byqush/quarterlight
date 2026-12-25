// Sculpts people: head, torso, limbs, and what they wear on top, bottom and feet. Heights are metres in the bind pose (1.8 m tall).
import { B } from './avatars-rig.js';
import { mix, ramp, darker, lighter } from './avatars-mesh.js';

export const BUILDS = {
  slim: { shoulder: 0.178, hip: 0.08, chest: 0.9, waist: 0.86, seat: 0.9, limb: 0.87, depth: 0.93 },
  medium: { shoulder: 0.196, hip: 0.087, chest: 1, waist: 1, seat: 1, limb: 1, depth: 1 },
  curvy: { shoulder: 0.182, hip: 0.095, chest: 0.96, waist: 0.86, seat: 1.14, limb: 0.96, depth: 1.03 },
  strong: { shoulder: 0.23, hip: 0.093, chest: 1.18, waist: 1.03, seat: 1.02, limb: 1.2, depth: 1.1 },
  round: { shoulder: 0.208, hip: 0.098, chest: 1.1, waist: 1.3, seat: 1.16, limb: 1.1, depth: 1.24 },
};

/** Reads a table of rows [y, a, b, c...] at any height. */
function readAt(table, y) {
  if (y <= table[0][0]) return table[0].slice(1);
  for (let i = 1; i < table.length; i++) {
    if (y <= table[i][0]) { const t = (y - table[i - 1][0]) / (table[i][0] - table[i - 1][0]); return table[i].slice(1).map((v, k) => mix(table[i - 1][k + 1], v, t)); }
  }
  return table[table.length - 1].slice(1);
}

// ── head ──────────────────────────────────────────────────────────────────
export const EYE_Y = 1.552, HEAD_AT = [0, 1.57, 0], CROWN = 1.795;
const SKULL = [
  [1.345, 0.06, 0.066, 0.05], [1.364, 0.106, 0.126, 0.09], [1.41, 0.15, 0.166, 0.135], [1.48, 0.178, 0.182, 0.168], [1.56, 0.189, 0.186, 0.186],
  [1.64, 0.187, 0.18, 0.189], [1.7, 0.17, 0.162, 0.174], [1.745, 0.137, 0.13, 0.14], [1.778, 0.085, 0.08, 0.086], [1.795, 0, 0, 0],
];
export const skullAt = y => readAt(SKULL, y);

/** A point on the skull, `off` metres above the skin. a = 0 is the face, positive towards +X. */
export function onSkull(a, y, off = 0) {
  const [rx, rf, rb] = skullAt(y), c = Math.cos(a), s = Math.sin(a), e = 2 / 2.3;
  const x = Math.sign(s) * Math.pow(Math.abs(s), e), z = -Math.sign(c) * Math.pow(Math.abs(c), e);
  return [x * (rx + off), y, z * ((c > 0 ? rf : rb) + off)];
}

/** haired: the crown is under hair, so it is left out. */
export function head(m, { skin, features = true, haired = false }) {
  m.bone(B.head).paint(skin, { rough: 0.62, face: 1 });
  m.loft(SKULL.filter(row => !haired || row[0] < 1.76).map(([y, x, f, b]) => [y, x, f, b, { ao: y < 1.37 ? 0.62 : y < 1.43 ? 0.86 : 1 }]), { seg: 14, n: 2.3, cap: 'none' });
  m.paint(skin, { rough: 0.62 });
  if (!features) return;
  m.ball([0, 1.505, -0.178], [0.024, 0.02, 0.025], { seg: 6, rows: 3 });
  m.both(() => m.place([0.189, 1.535, 0.012], [0, -0.35, -0.12], 1, () => m.ball([0, 0, 0], [0.018, 0.046, 0.032], { seg: 6, rows: 3 })));
}

// ── torso ─────────────────────────────────────────────────────────────────
const TORSO = [[0.74, 0.08, 0.055, 0.06], [0.775, 0.135, 0.083, 0.1], [0.865, 0.163, 0.112, 0.122], [0.955, 0.156, 0.114, 0.112], [1.06, 0.171, 0.122, 0.12], [1.16, 0.189, 0.129, 0.127], [1.235, 0.187, 0.114, 0.12], [1.285, 0.132, 0.086, 0.1], [1.318, 0.074, 0.068, 0.074]];
const belly = b => [[0.78, b.seat, b.seat], [0.88, mix(b.seat, b.waist, 0.4), mix(b.seat, b.waist, 0.4)], [0.97, b.waist, b.waist], [1.08, mix(b.waist, b.chest, 0.6), mix(b.waist, b.chest, 0.4)], [1.18, b.chest, mix(1, b.chest, 0.6)], [1.3, 1, 1]];

/** Torso radii [rx, front, back] of this build at a height. b.tuck: metres by which waist and chest are pulled in, for what is worn under an open jacket. */
export function torsoAt(b, y) {
  const [x, f, k] = readAt(TORSO, y), [w, d] = readAt(belly(b), y), depth = mix(1, b.depth, 0.7), front = b.waist > 1.2 && y < 1.15 ? 1.1 : 1, tuck = b.tuck ? b.tuck * ramp(1.31, 1.2, y) * ramp(0.8, 0.85, y) : 0;
  return [x * w - tuck, f * d * depth * front - tuck, k * mix(1, d, 0.6) * depth - tuck];
}
export const torsoSkin = (x, y) => y > 1.3 ? [B.chest, B.head, ramp(1.3, 1.4, y) * 0.8] : [B.hips, B.chest, ramp(0.86, 1.03, y)];

/** Rings of the torso between two heights, `puff` metres off the body, with extras like colour changes at given heights. */
function torsoRings(b, y0, y1, puff = 0, marks = []) {
  const ys = [...TORSO.map(t => t[0]).filter(y => y > y0 + 0.012 && y < y1 - 0.012 && !marks.some(k => Math.abs(k.y - y) < 0.012)).map(y => ({ y })), { y: y0 }, { y: y1 }, ...marks];
  return ys.sort((a, c) => a.y - c.y).map(k => {
    const [x, f, r] = torsoAt(b, k.y), p = puff + (k.puff ?? 0);
    return [k.y, x + p, f + p, r + p, { ao: k.y < 0.76 ? 0.55 : k.y > 1.29 ? 0.72 : 1, ...k }];
  });
}

/** A point on the torso, `off` metres above the skin. a = 0 is the front, positive towards +X. */
export function onTorso(b, a, y, off = 0) {
  const [rx, rf, rb] = torsoAt(b, y), c = Math.cos(a), s = Math.sin(a), e = 2 / 2.5;
  return [Math.sign(s) * Math.abs(s) ** e * (rx + off), y, -Math.sign(c) * Math.abs(c) ** e * ((c > 0 ? rf : rb) + off)];
}

const neck = (m, skin) => m.paint(skin, { rough: 0.62 }).loft([[1.29, 0.07, 0.066, 0.068, { ao: 0.75 }], [1.33, 0.065, 0.062, 0.064, { ao: 0.62 }], [1.385, 0.068, 0.064, 0.066, { ao: 0.5 }]], { seg: 10, cap: 'none', skin: torsoSkin });

export function torso(m, r, b, covered) {
  const { style, color, color2 } = r.top, cloth = { rough: 0.88 }, skin = torsoSkin, open = { bomber: 1.05, denim: 1.05, coat: 0.95, vest: 1.0 }[r.outer.style];
  const base = open ? { seg: 8, arc: [-open, open], n: 2.5, skin, cap: 'none' } : { seg: 14, n: 2.5, skin, cap: 'none' };     // what a jacket hides is left out
  neck(m, r.skin);
  if (r.outer.closed && style !== 'hoodie') return;                        // nobody sees what a closed coat covers
  m.paint(color, cloth);
  if (style === 'stripes') {
    const marks = [0.93, 0.975, 1.02, 1.065, 1.11, 1.155, 1.2].map((y, i) => ({ y, c: i % 2 ? color : color2 }));
    m.loft(torsoRings(b, 0.852, 1.318, 0.012, marks), base);
  } else if (style === 'tank') {
    m.loft(torsoRings(b, 0.858, 1.318, 0.009, [{ y: 1.215, c: r.skin }]), base);
    m.both(() => m.tube([[0.1, 1.2, -0.112], [0.105, 1.262, -0.08], [0.105, 1.285, 0.01], [0.105, 1.262, 0.085], [0.1, 1.2, 0.118]], Array(5).fill([0.026, 0.008]), { seg: 4, out: [0.09, 1.1, 0], skin }));
  } else {
    const puff = { hoodie: 0.024, sweater: 0.02 }[style] ?? 0.012;
    m.loft(torsoRings(b, style === 'hoodie' || style === 'sweater' ? 0.835 : 0.85, 1.318, puff, puff > 0.01 ? [{ y: 0.875, c: darker(color, 0.12) }, { y: 0.89, c: color, puff: 0.006 }] : []), base);
    if (style === 'badge' && !covered) {
      const [, f] = torsoAt(b, 1.13);
      m.bone(B.chest).paint(color2, { rough: 0.35, metal: 0.55 }).disc([0, 1.125, -f - 0.013], 0.062, 0.012, { seg: 14, turn: [0.04, 0, 0] });
      m.paint(darker(color2, 0.35), { rough: 0.4, metal: 0.4 }).block([0, 1.095, -f - 0.02], [0.014, 0.06, 0.008], 0.003);
    }
    if (style === 'hoodie') hood(m, b, color, color2, covered);
    if (style === 'sweater') m.paint(lighter(color, 0.08), cloth).loft([[1.295, 0.088, 0.08, 0.086, { ao: 0.8 }], [1.325, 0.09, 0.084, 0.088], [1.352, 0.084, 0.078, 0.082], [1.35, 0.066, 0.062, 0.064, { ao: 0.5 }]], { seg: 12, cap: 'none', skin });
    if (style === 'shirt') {
      m.bone(B.chest).paint(lighter(color, 0.3), cloth);
      m.both(() => m.tube([[0.012, 1.262, -0.108], [0.062, 1.312, -0.072], [0.078, 1.322, 0.0], [0.03, 1.328, 0.072]], [[0.012, 0.007], [0.026, 0.009], [0.022, 0.009], [0.02, 0.008]], { seg: 4, out: [0, 1.28, 0] }));
      if (!covered) m.tube([[0, 0.885, -torsoAt(b, 0.885)[1] - 0.02], [0, 1.02, -torsoAt(b, 1.02)[1] - 0.018], [0, 1.16, -torsoAt(b, 1.16)[1] - 0.016], [0, 1.262, -0.105]], Array(4).fill([0.014, 0.005]), { seg: 4, out: [0, 1.1, 0.4], skin });
    }
    if (['tee', 'long', 'badge', 'baseball'].includes(style)) m.paint(style === 'baseball' ? color2 : darker(color, 0.14), cloth).loft([[1.298, 0.092, 0.085, 0.088], [1.323, 0.08, 0.074, 0.077], [1.318, 0.066, 0.062, 0.065, { ao: 0.5 }]], { seg: 10, cap: 'none', skin });
  }
}

function hood(m, b, color, color2, covered) {
  m.bone(B.chest).paint(darker(color, 0.08), { rough: 0.9 });
  m.loft([[1.235, 0.1, 0.02, 0.05, { z: 0.115 }], [1.275, 0.135, 0.07, 0.07, { z: 0.09 }], [1.33, 0.13, 0.1, 0.075, { z: 0.072 }], [1.352, 0.108, 0.088, 0.055, { z: 0.066 }], [1.325, 0.075, 0.07, 0.03, { z: 0.045, ao: 0.4 }]], { seg: 12, cap: 'bottom' });
  if (covered) return;
  const at = y => -torsoAt(b, y)[1] - 0.031;
  m.paint(darker(color, 0.12), { rough: 0.9 }).tube([[-0.092, 0.955, at(0.955) + 0.012], [-0.05, 0.965, at(0.965) - 0.004], [0.05, 0.965, at(0.965) - 0.004], [0.092, 0.955, at(0.955) + 0.012]], [[0.028, 0.006], [0.044, 0.012], [0.044, 0.012], [0.028, 0.006]], { seg: 6, side: [0, 0, 1], skin: torsoSkin });
  m.paint(color2, { rough: 0.6 }).both(() => m.tube([[0.034, 1.275, -0.112], [0.038, 1.2, at(1.2) - 0.004], [0.036, 1.12, at(1.12) - 0.006]], [0.006, 0.006, 0.008], { seg: 4 }));
}

// ── arms ──────────────────────────────────────────────────────────────────
const ARM_R = [[0.77, 0.034], [0.87, 0.045], [0.955, 0.049], [1.0, 0.049], [1.045, 0.051], [1.13, 0.057], [1.225, 0.06], [1.262, 0.045], [1.283, 0]];
/** How thick an arm is at a height, for sleeves, gloves and bands. */
export const armAt = (b, y) => readAt(ARM_R, y)[0] * b.limb;
export const armSkin = side => {
  const [arm, fore, hand] = side > 0 ? [B.armR, B.foreR, B.handR] : [B.armL, B.foreL, B.handL];
  return (x, y) => y > 1.1 ? [arm, B.chest, ramp(1.17, 1.3, y) * 0.62] : y > 0.9 ? [fore, arm, ramp(0.94, 1.06, y)] : [hand, fore, ramp(0.765, 0.8, y)];
};
export const SLEEVES = {
  tee: { to: 1.1, puff: 0.016 }, stripes: { to: 1.1, puff: 0.014 }, badge: { to: 1.1, puff: 0.016 }, long: { to: 0.805, puff: 0.007 }, baseball: { to: 0.93, puff: 0.012, second: true },
  hoodie: { to: 0.795, puff: 0.019, cuff: 0.18 }, sweater: { to: 0.795, puff: 0.015, cuff: -0.08 }, shirt: { to: 0.8, puff: 0.011, cuff: -0.3 }, tank: null,
};

/** Both arms with a sleeve: { to, puff, color, trim } or none. glove: { color, tone } of the hands. */
export function arms(m, b, skinColor, sleeve, glove = null) {
  m.both(side => {
    const x = b.shoulder, k = b.limb, rings = [], r = y => readAt(ARM_R, y)[0] * k, lean = y => ({ x: x - ramp(1.16, 1.285, y) * 0.034 });
    const ys = ARM_R.map(row => row[0]);
    m.paint(skinColor, { rough: 0.62 });
    for (const y of ys) if (!sleeve || y < sleeve.to - 0.012) rings.push([y, r(y), r(y), r(y), lean(y)]);
    if (sleeve) {
      const cuff = sleeve.trim ? sleeve.to + 0.036 : 0, open = r(sleeve.to) + sleeve.puff * (sleeve.trim ? 0.6 : 1);
      rings.push([sleeve.to, r(sleeve.to), r(sleeve.to), r(sleeve.to), { x, hard: true, c: sleeve.trim ?? sleeve.color, ao: 0.5 }], [sleeve.to, open, open, open, { x, hard: true }]);
      if (cuff) rings.push([cuff, open, open, open, { x, c: sleeve.color }], [cuff + 0.014, r(cuff) + sleeve.puff * 1.25, undefined, undefined, { x }]);
      for (const y of ys) if (y > (cuff || sleeve.to) + 0.03) { const w = y > 1.28 ? 0 : r(y) + sleeve.puff * (y > 1.25 ? 0.7 : 1); rings.push([y + (y > 1.28 ? sleeve.puff * 0.5 : 0), w, w, w, lean(y)]); }
    }
    m.loft(rings, { seg: 7, n: 2, cap: 'none', skin: armSkin(side) });
    const tone = m.tone;
    if (glove) m.tone = glove.tone;
    hand(m, side, x, glove?.color ?? skinColor, glove ? k * 1.3 : k);
    m.tone = tone;
  });
}

/** A hand with three fingers and a thumb, relaxed, palm towards the body. */
export function hand(m, side, x, color, k = 1) {
  const s = mix(1, k, 0.35) * 1.2;
  m.bone(side > 0 ? B.handR : B.handL).paint(color, { rough: 0.62 });
  m.place([x, 0.785, 0], null, s, () => {
    m.loft([[-0.082, 0.021, 0.046, 0.044], [-0.05, 0.026, 0.05, 0.046], [-0.018, 0.027, 0.043, 0.04], [0.012, 0.028, 0.031, 0.031]], { seg: 7, n: 2.4, cap: 'bottom' });
    if (m.detail < 0.5) m.tube([[0, -0.076, 0], [-0.004, -0.112, 0], [-0.016, -0.134, 0]], [[0.018, 0.048], [0.018, 0.046], [0.012, 0.03]], { seg: 5, side: [1, 0, 0], cap: 'end' });          // a mitten
    else for (const [z, l] of [[-0.031, 0.056], [0.0, 0.062], [0.03, 0.05]]) m.tube([[0.001, -0.072, z], [-0.003, -0.078 - l * 0.55, z], [-0.016, -0.078 - l, z * 0.94]], [[0.0165, 0.0175], [0.0165, 0.0175], [0.0115, 0.012]], { seg: 4, side: [1, 0, 0], cap: 'end' });
    m.tube([[-0.004, -0.022, -0.034], [-0.01, -0.05, -0.064], [-0.016, -0.082, -0.07]], [0.018, 0.018, 0.012], { seg: 4, side: [1, 0, 0], cap: 'end' });
  });
}

// ── legs ──────────────────────────────────────────────────────────────────
const LEG_R = [[0.075, 0.046], [0.33, 0.063], [0.395, 0.063], [0.44, 0.066], [0.485, 0.068], [0.74, 0.089], [0.81, 0.088], [0.85, 0.06]];
/** How thick a leg is at a height. */
export const legAt = (b, y) => readAt(LEG_R, y)[0] * mix(1, b.limb, 0.85);
export const legSkin = side => {
  const [leg, shin] = side > 0 ? [B.legR, B.shinR] : [B.legL, B.shinL];
  return (x, y) => y > 0.6 ? [leg, B.hips, ramp(0.76, 0.87, y) * 0.5] : [shin, leg, ramp(0.375, 0.505, y)];
};
const TROUSERS = {                                                         // hem height and how far the cloth stands off, bottom to top
  jeans: { to: 0.075, low: 0.02, high: 0.006 }, cargo: { to: 0.085, low: 0.024, high: 0.018 }, wide: { to: 0.05, low: 0.062, high: 0.012 }, leggings: { to: 0.11, low: 0.004, high: 0.003 },
  shorts: { to: 0.5, low: 0.032, high: 0.012 }, skirt: null, dungarees: { to: 0.085, low: 0.026, high: 0.012 }, joggers: { to: 0.12, low: 0.026, high: 0.014, gather: true },
};

/** long: the way a long coat hangs (its skin function), when one is worn over all this: then everything lies closer and moves with it, or it would come through. */
export function legs(m, r, b, { skin = r.skin, long = null } = {}) {
  const { style, color, color2 } = r.bottom, cloth = { rough: 0.9 }, k = b.limb, shaft = r.shoes.shaft ?? { boots: 0.225, hightops: 0.14 }[r.shoes.style] ?? 0;
  const tucked = shaft && TROUSERS[style] && TROUSERS[style].low < 0.03 && TROUSERS[style].to < shaft;            // narrow trousers go into tall shoes
  const cut = TROUSERS[style] && { ...TROUSERS[style], ...(tucked ? { to: shaft, low: 0, gather: false } : null), ...(long ? { high: -0.016 } : null) };
  const R = y => readAt(LEG_R, y)[0] * mix(1, k, 0.85);
  m.paint(style === 'skirt' ? darker(color, 0.3) : color, cloth).loft(torsoRings(b, 0.74, style === 'dungarees' ? 0.93 : 0.9, style === 'dungarees' ? 0.027 : 0.003), { seg: 12, n: 2.4, cap: 'bottom', skin: torsoSkin });
  m.both(side => {
    const x = b.hip, rings = [], ys = LEG_R.map(row => row[0]);
    if (shaft) ys[0] = shaft - 0.045;                                       // what a tall shoe hides stays away from its ankle
    m.paint(skin, { rough: 0.62 });
    for (const y of cut ? ys : [...ys.slice(0, 5), 0.62]) if (!cut || y < cut.to - 0.02) rings.push([y, R(y), R(y), R(y) * 1.05, { x }]);      // under a skirt the legs end where nobody looks
    if (cut) {
      const off = y => mix(cut.low, cut.high, ramp(cut.to, 0.74, y)), cuffed = !tucked && (style === 'jeans' || style === 'dungarees'), w0 = R(cut.to) + (cut.gather ? 0.004 : off(cut.to) + (cuffed ? 0.005 : 0));
      rings.push([cut.to, R(cut.to) * 0.9, undefined, undefined, { x, hard: true, c: cuffed ? lighter(color, 0.28) : cut.gather ? color2 : color, ao: 0.45 }], [cut.to, w0, w0, w0, { x, hard: true }]);
      if (cuffed) rings.push([cut.to + 0.045, w0, w0, w0, { x, hard: true, c: color }]);
      if (cut.gather) rings.push([cut.to + 0.035, w0, w0, w0, { x, c: color }]);
      for (const y of ys) if (y > cut.to + (cuffed || cut.gather ? 0.065 : 0.03)) { const w = R(y) + off(y); rings.push([y, w, w, w * 1.04, { x, ao: y > 0.8 ? 0.75 : 1 }]); }
    }
    m.loft(rings, { seg: 8, n: 2.1, cap: 'none', skin: legSkin(side) });
    if (style === 'cargo') m.bone(side > 0 ? B.legR : B.legL).paint(darker(color, 0.16), cloth).block([x + R(0.6) + 0.014, 0.53, 0], [0.032, 0.12, 0.1], 0.014);
  });
  if (style === 'skirt') skirt(m, b, color, color2, long);
  if (style === 'dungarees' && r.outer.style !== 'poncho') bib(m, b, color, color2, long);
}

export const skirtSkin = (x, y) => [B.hips, x > 0 ? B.legR : B.legL, ramp(0.8, 0.5, y) * 0.75 * ramp(0, 0.09, Math.abs(x))];
function skirt(m, b, color, color2, long) {
  const [x0, f0, b0] = torsoAt(b, 0.885), thigh = b.hip + 0.088 * mix(1, b.limb, 0.85);
  if (long) {
    const hang = (y, e) => [y, ...torsoAt(b, 0.87).map(v => v + 0.004 + (0.86 - y) * 0.15), e];
    m.paint(color, { rough: 0.9 }).loft([hang(0.5, { ao: 0.9 }), hang(0.525, { c: color2 }), hang(0.545, { c: color }), hang(0.66), hang(0.79), [0.9, x0 + 0.004, f0 + 0.004, b0 + 0.004]], { seg: 18, n: 2.4, cap: 'none', skin: long });
    return;
  }
  m.paint(color, { rough: 0.9 }).loft([
    [0.5, thigh + 0.05, 0.185, 0.2, { ao: 0.9 }], [0.525, thigh + 0.049, 0.184, 0.198, { c: color2 }], [0.545, thigh + 0.046, 0.181, 0.195, { c: color }], [0.66, 0.212 * mix(1, b.seat, 0.6), 0.172, 0.182],
    [0.79, 0.178 * b.seat, 0.13 * b.seat, 0.14 * b.seat], [0.845, ...torsoAt(b, 0.845).map(v => v + 0.007)], [0.9, x0 + 0.004, f0 + 0.004, b0 + 0.004],
  ], { seg: 18, n: 2.1, cap: 'none', wave: [9, 0.035], skin: skirtSkin });
}
function bib(m, b, color, color2, long) {
  const front = y => -torsoAt(b, y)[1] - 0.017, rows = [0.88, 0.98, 1.08, 1.17];
  m.paint(color, { rough: 0.9 }).tube(rows.map(y => [0, y, front(y)]), (long ? [0.082, 0.082, 0.082, 0.082] : [0.13, 0.112, 0.102, 0.096]).map(w => [w, 0.012]), { seg: 6, side: [0, 0, 1], skin: torsoSkin });
  m.bone(B.chest).both(() => {
    m.paint(color, { rough: 0.9 }).tube([[0.082, 1.15, front(1.15) - 0.004], [0.1, 1.26, -0.092], [0.1, 1.292, 0.01], ...(long ? [] : [[0.075, 1.24, 0.128], [0.03, 1.02, 0.128]])], Array(long ? 3 : 5).fill([0.018, 0.008]), { seg: 4, out: [0.05, 1.1, 0] });
    if (!long) m.paint(color2, { rough: 0.3, metal: 0.7 }).disc([0.082, 1.15, front(1.15) - 0.012], 0.015, 0.008, { seg: 6 });
  });
}

// ── feet ──────────────────────────────────────────────────────────────────
export function shoes(m, r, b) {
  if (r.shoes.style === 'worn') return;                                   // a piece brings its own shape
  const { style, color, color2 } = r.shoes, x = b.hip, tall = { hightops: 0.17, boots: 0.27, platforms: 0.135 }[style] ?? 0.124;
  m.both(side => {
    const foot = side > 0 ? B.footR : B.footL, shin = side > 0 ? B.shinR : B.shinL;
    const skin = (_, y) => [foot, shin, ramp(0.09, 0.14, y)], opt = { seg: 10, n: 2.35, skin, cap: 'bottom' };
    if (style === 'bare') {
      m.paint(r.skin, { rough: 0.62 }).loft([[0, 0.046, 0.152, 0.064, { x, ao: 0.6 }], [0.022, 0.052, 0.162, 0.07, { x }], [0.05, 0.047, 0.125, 0.066, { x }], [0.085, 0.042, 0.06, 0.054, { x }], [0.13, 0.043, 0.045, 0.045, { x }]], opt);
      return;
    }
    const sole = { platforms: 0.062, boots: 0.036, loafers: 0.018 }[style] ?? 0.032, dark = style === 'boots' || style === 'loafers', soleColor = dark ? '#241f2a' : color2, lift = sole - 0.03;
    const rings = [
      [0, 0.06, 0.186, 0.08, { x, ao: 0.6 }], [sole, 0.067, 0.198, 0.089, { x, hard: true, c: color }],
      [0.068 + lift * 0.6, 0.063, 0.172, 0.085, { x }], [0.1 + lift * 0.4, 0.056, 0.104, 0.08, { x }], [0.124, 0.052, 0.064, 0.066, { x }],
    ];
    if (tall > 0.125) rings.push([tall, (style === 'boots' ? 0.07 : 0.063) * mix(1, b.limb, 0.85), undefined, 0.068 * mix(1, b.limb, 0.85), { x, hard: true }]);
    rings.push([tall - 0.004, 0.036, 0.036, 0.04, { x, ao: 0.35 }]);
    m.paint(soleColor, { rough: 0.7 }).loft(rings, opt);
    m.bone(foot);
    if (style === 'loafers') m.paint(color2, { rough: 0.35, metal: 0.4 }).tube([[x - 0.042, 0.078, -0.112], [x, 0.096, -0.116], [x + 0.042, 0.078, -0.112]], [0.008, 0.01, 0.008], { seg: 4 });
    else if (style === 'boots') m.paint(color2, { rough: 0.5 }).loft([[0.156, 0.056], [0.17, 0.07], [0.186, 0.06]].map(([y, w]) => [y, w * mix(1, b.limb, 0.85), w * mix(1, b.limb, 0.85) + 0.003, w * mix(1, b.limb, 0.85) + 0.008, { x }]), { seg: 10, cap: 'none', skin });
    else {
      m.paint(color2, { rough: 0.7 });
      m.tube([[x, 0.056 + lift, -0.18], [x, 0.083 + lift * 0.7, -0.138], [x, 0.111 + lift * 0.4, -0.092], [x, 0.136, -0.064]], [[0.03, 0.006], [0.024, 0.007], [0.022, 0.008], [0.024, 0.008]], { seg: 5, side: [0, 1, 0.6] });
    }
  });
}
