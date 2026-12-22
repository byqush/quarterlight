// Bodies that are not people. They stand on the same skeleton, so every animation, hat and back item fits them too.
import { B } from './avatars-rig.js';
import { darker, lighter, blend, ramp } from './avatars-mesh.js';
import { torsoAt, torsoSkin, armSkin, legSkin, hand, EYE_Y } from './avatars-body.js';

const steel = { rough: 0.34, metal: 0.65 }, enamel = { rough: 0.32, metal: 0.12 }, rubber = { rough: 0.85 };
const sides = [B.armR, B.foreR, B.handR, B.legR, B.shinR, B.footR], left = [B.armL, B.foreL, B.handL, B.legL, B.shinL, B.footL];
const limbs = side => side > 0 ? sides : left;

// ── cat: a person's body with fur, ears, a muzzle and a tail ───────────────
export function catParts(m, fur) {
  const pale = blend(fur, '#fff4e2', 0.62), dark = darker(fur, 0.35);
  m.bone(B.head);
  m.both(() => {
    m.place([0.108, 1.735, 0.012], [-0.05, 0.28, -0.3], 1, () => {
      m.paint(fur, { rough: 0.8 }).loft([[-0.03, 0.07, 0.03, 0.05], [0.05, 0.05, 0.02, 0.034], [0.118, 0.02, 0.012, 0.016], [0.135, 0, 0]], { seg: 8, cap: 'none' });
      m.paint('#e8909a', { rough: 0.8 }).loft([[0, 0.044, 0.022, 0.0, { z: -0.014 }], [0.05, 0.03, 0.014, 0.0, { z: -0.011 }], [0.1, 0, 0, 0, { z: -0.012 }]], { seg: 6, cap: 'none' });
    });
    m.paint(pale, { rough: 0.8, face: 1 }).ball([0.036, 1.482, -0.17], [0.046, 0.034, 0.036], { seg: 7, rows: 4 });
  });
  m.paint('#3a2430', { rough: 0.35 }).ball([0, 1.512, -0.206], [0.02, 0.013, 0.013], { seg: 6, rows: 3 });
  const skin = (x, y, z) => z < 0.42 ? [B.hips, B.tail, ramp(0.09, 0.16, z)] : [B.tail, B.tip, ramp(0.38, 0.5, z)];
  m.paint(fur, { rough: 0.85 }).tube([[0, 0.89, 0.09], [0, 0.84, 0.2], [0, 0.78, 0.32], [0, 0.78, 0.44], [0, 0.84, 0.53]], [0.036, 0.034, 0.034, 0.036, 0.036], { seg: 7, side: [1, 0, 0], skin });
  m.paint(dark, { rough: 0.85 }).tube([[0, 0.84, 0.53], [0, 0.93, 0.58], [0, 1.0, 0.59]], [0.036, 0.034, 0], { seg: 7, side: [1, 0, 0], skin, cap: 'none' });
}

// ── robot ─────────────────────────────────────────────────────────────────
export function robot(m, r, b) {
  const main = r.skin, second = r.top.color, dark = '#25222f', light = r.face.eyeColor, k = b.limb;
  m.bone(B.head);
  m.paint(dark, rubber).loft([[1.27, 0.05], [1.3, 0.056], [1.32, 0.048], [1.34, 0.056], [1.37, 0.05]].map(([y, x]) => [y, x, x, x]), { seg: 9, n: 2, cap: 'none', skin: torsoSkin });
  m.paint(main, enamel).loft([[1.36, 0.12, 0.12, 0.12, { ao: 0.7 }], [1.378, 0.165, 0.158, 0.16], [1.45, 0.19, 0.176, 0.182], [1.66, 0.194, 0.176, 0.186], [1.735, 0.168, 0.15, 0.162], [1.762, 0.11, 0.098, 0.106]], { seg: 20, n: 4 });
  // The screen: a bevelled dark panel with the face glowing on it.
  m.paint(darker(main, 0.45), enamel).tube([[0, 1.418, -0.172], [0, 1.438, -0.186], [0, 1.66, -0.186], [0, 1.682, -0.17]], [[0.12, 0.01], [0.158, 0.012], [0.158, 0.012], [0.12, 0.01]], { seg: 8, side: [0, 0, 1] });
  m.paint('#10131f', { rough: 0.4, face: 1 }).tube([[0, 1.432, -0.19], [0, 1.45, -0.196], [0, 1.648, -0.196], [0, 1.668, -0.19]], [[0.11, 0.004], [0.143, 0.006], [0.143, 0.006], [0.11, 0.004]], { seg: 8, side: [0, 0, 1] });
  m.both(() => {
    m.paint(second, enamel).disc([0.2, 1.55, 0.005], 0.052, 0.04, { seg: 10, turn: [0, Math.PI / 2, 0] });
    m.paint(light, { rough: 0.4, glow: 0.6 }).disc([0.224, 1.55, 0.005], 0.022, 0.012, { seg: 8, turn: [0, Math.PI / 2, 0] });
  });
  if (r.hat.style === 'none') {
    m.paint(dark, steel).tube([[0.09, 1.74, 0.03], [0.096, 1.86, 0.035]], [0.009, 0.006], { seg: 5, side: [0, 0, 1] });
    m.paint(light, { rough: 0.4, glow: 0.9 }).ball([0.097, 1.875, 0.035], [0.021, 0.021, 0.021], { seg: 7, rows: 4 });
  }
  // A barrel chest over a flexible waist.
  const [cx, cf, cb] = torsoAt(b, 1.16);
  m.paint(dark, rubber).loft([[0.86, 0.1], [0.885, 0.112], [0.91, 0.1], [0.935, 0.112], [0.96, 0.1], [0.99, 0.11]].map(([y, x]) => [y, x * b.waist, x * 0.85 * b.waist, x * 0.85 * b.waist]), { seg: 10, cap: 'none', skin: torsoSkin });
  m.bone(B.chest).paint(main, enamel).loft([[0.965, cx * 0.72, cf * 0.78, cb * 0.8, { ao: 0.7 }], [0.99, cx * 0.9, cf * 0.98, cb], [1.03, cx * 0.96, cf * 1.05, cb * 1.04, { c: second }], [1.06, cx * 0.98, cf * 1.08, cb * 1.06, { c: main }], [1.2, cx * 1.02, cf * 1.08, cb * 1.06], [1.262, cx * 0.9, cf * 0.92, cb * 0.94], [1.29, cx * 0.55, cf * 0.6, cb * 0.62]], { seg: 16, n: 3.2 });
  if (!r.covered) {
    m.paint(dark, steel).disc([0.055, 1.155, -cf * 1.08 - 0.002], 0.042, 0.014, { seg: 12 });
    m.paint(light, { rough: 0.4, glow: 0.75 }).disc([0.055, 1.155, -cf * 1.08 - 0.008], 0.028, 0.014, { seg: 10 });
    m.paint(darker(main, 0.4), steel).block([-0.06, 1.165, -cf * 1.08 - 0.003], [0.07, 0.012, 0.014], 0.004).block([-0.06, 1.135, -cf * 1.08 - 0.003], [0.07, 0.012, 0.014], 0.004);
  }
  m.bone(B.hips).paint(second, enamel).loft([[0.745, 0.08, 0.07, 0.075, { ao: 0.6 }], [0.775, 0.145 * b.seat, 0.105, 0.115], [0.845, 0.152 * b.seat, 0.112, 0.12], [0.872, 0.11 * b.seat, 0.09, 0.1]], { seg: 12, n: 3 });
  m.both(side => {
    const [arm, fore, , leg, shin, foot] = limbs(side), x = b.shoulder + 0.008, h = b.hip + 0.006;
    m.bone(arm).paint(second, enamel).ball([x, 1.23, 0], [0.074 * k, 0.074 * k, 0.074 * k], { seg: 9, rows: 5 });
    m.paint(dark, rubber).loft([[0.965, 0.034], [1.0, 0.04], [1.035, 0.034], [1.17, 0.034]].map(([y, w]) => [y, w * k, w * k, w * k, { x }]), { seg: 7, n: 2, skin: armSkin(side) });
    m.bone(fore).paint(main, enamel).loft([[0.79, 0.046], [0.802, 0.057], [0.9, 0.054], [0.96, 0.042]].map(([y, w]) => [y, w * k, w * k, w * k, { x }]), { seg: 10, n: 2.4 });
    hand(m, side, x, dark, 1.1);
    m.paint(dark, rubber).loft([[0.36, 0.04], [0.44, 0.048], [0.52, 0.042], [0.78, 0.046]].map(([y, w]) => [y, w * k, w * k, w * k, { x: h }]), { seg: 7, n: 2, skin: legSkin(side) });
    m.bone(leg).paint(main, enamel).loft([[0.52, 0.054], [0.54, 0.068], [0.7, 0.074], [0.77, 0.056]].map(([y, w]) => [y, w * k, w * k, w * k, { x: h }]), { seg: 10, n: 2.4 });
    m.bone(shin).paint(second, enamel).disc([h, 0.44, -0.05 * k], 0.034, 0.02, { seg: 8 });
    m.paint(main, enamel).loft([[0.1, 0.056], [0.115, 0.075], [0.26, 0.067], [0.375, 0.054], [0.395, 0.04]].map(([y, w]) => [y, w * k, w * k, w * k * 1.05, { x: h }]), { seg: 10, n: 2.4 });
    m.bone(foot).paint(dark, rubber).loft([[0, 0.062, 0.165, 0.085, { x: h, ao: 0.6 }], [0.03, 0.068, 0.176, 0.09, { x: h, hard: true, c: second }], [0.07, 0.062, 0.14, 0.08, { x: h }], [0.115, 0.045, 0.055, 0.055, { x: h }]], { seg: 12, n: 3 });
  });
}

// ── star diver: a padded suit and a big round helmet ───────────────────────
export function astronaut(m, r, b) {
  const suit = r.top.color, trim = r.top.color2, dark = darker(suit, 0.55), k = b.limb, ring = { rough: 0.3, metal: 0.6 };
  m.bone(B.head).paint(suit, { rough: 0.4 }).loft([[1.35, 0.13, 0.12, 0.13, { ao: 0.7 }], [1.39, 0.19, 0.18, 0.195], [1.47, 0.226, 0.21, 0.232], [1.57, 0.238, 0.222, 0.246], [1.67, 0.222, 0.206, 0.232], [1.755, 0.166, 0.154, 0.176], [1.805, 0.09, 0.084, 0.095], [1.822, 0, 0]], { seg: 16, n: 2.1, cap: 'bottom' });
  m.paint(trim, ring).tube([[0, 1.413, -0.15], [0, 1.45, -0.185], [0, 1.56, -0.208], [0, 1.66, -0.186], [0, 1.7, -0.152]], [[0.1, 0.03], [0.172, 0.036], [0.194, 0.034], [0.166, 0.036], [0.1, 0.03]], { seg: 12, side: [0, 0, 1] });
  m.paint('#141a30', { rough: 0.06, metal: 0.55, face: 1 }).tube([[0, 1.425, -0.158], [0, 1.46, -0.196], [0, 1.56, -0.222], [0, 1.65, -0.198], [0, 1.688, -0.16]], [[0.08, 0.026], [0.146, 0.036], [0.168, 0.036], [0.142, 0.036], [0.08, 0.026]], { seg: 14, side: [0, 0, 1] });
  m.both(() => {
    m.paint(trim, ring).disc([0.236, 1.56, 0.02], 0.05, 0.044, { seg: 10, turn: [0, Math.PI / 2, 0] });
    if (r.hat.style === 'none') m.paint(r.face.eyeColor, { rough: 0.4, glow: 0.9 }).block([0.17, 1.7, -0.1], [0.05, 0.034, 0.05], 0.01);
  });
  m.bone(B.chest).paint(trim, ring).loft([[1.29, 0.125, 0.115, 0.12], [1.3, 0.146, 0.134, 0.14], [1.345, 0.146, 0.134, 0.14], [1.36, 0.125, 0.115, 0.12]], { seg: 14, n: 2, cap: 'none' });
  const pad = y => { const [x, f, z] = torsoAt(b, y); return [x + 0.03, f + 0.03, z + 0.03]; };
  m.paint(suit, { rough: 0.8 }).loft([[0.735, 0.1, 0.09, 0.1, { ao: 0.6 }], [0.775, ...pad(0.8)], [0.86, ...pad(0.86)], [0.925, ...pad(0.93), { c: dark }], [0.955, ...pad(0.95), { c: suit }], [1.06, ...pad(1.06)], [1.17, ...pad(1.17)], [1.24, ...pad(1.235)], [1.3, 0.12, 0.11, 0.115]], { seg: 14, n: 2.4, skin: torsoSkin });
  if (!r.covered) {
    const z = -torsoAt(b, 1.1)[1] - 0.05;
    m.bone(B.chest).paint(darker(suit, 0.12), { rough: 0.5 }).block([0, 1.055, z], [0.17, 0.11, 0.06], 0.016);
    for (const [x, c] of [[-0.048, '#ff4f7b'], [0, '#ffd27a'], [0.048, '#38d6c4']]) m.paint(c, { rough: 0.4, glow: 0.65 }).disc([x, 1.125, z - 0.03], 0.014, 0.014, { seg: 6 });
    m.paint(dark, { rough: 0.6 }).block([0, 1.068, z - 0.028], [0.12, 0.026, 0.012], 0.004);
  }
  m.both(side => {
    const x = b.shoulder + 0.02, h = b.hip + 0.012, [, , , , shin, foot] = limbs(side), g = v => v * (0.75 + k * 0.25);
    m.paint(suit, { rough: 0.8 }).loft([[0.8, 0.05, { c: trim }], [0.812, 0.062], [0.845, 0.062, { c: suit }], [0.87, 0.07], [0.95, 0.074], [0.985, 0.068, { c: dark }], [1.015, 0.068, { c: suit }], [1.05, 0.077], [1.13, 0.081, { c: trim }], [1.16, 0.083, { c: suit }], [1.24, 0.084], [1.3, 0.05], [1.316, 0]].map(([y, w, e]) => [y, g(w), g(w), g(w), { x: x - ramp(1.22, 1.32, y) * 0.03, ...e }]), { seg: 9, n: 2, cap: 'bottom', skin: armSkin(side) });
    hand(m, side, x, dark, 1.35);
    m.paint(suit, { rough: 0.8 }).loft([[0.13, 0.066], [0.2, 0.077], [0.36, 0.08], [0.415, 0.074, { c: dark }], [0.465, 0.074, { c: suit }], [0.52, 0.09], [0.66, 0.1], [0.78, 0.1], [0.84, 0.07]].map(([y, w, e]) => [y, g(w), g(w), g(w) * 1.05, { x: h, ...e }]), { seg: 9, n: 2, skin: legSkin(side) });
    m.paint(dark, rubber).loft([[0, 0.07, 0.175, 0.092, { x: h, ao: 0.6 }], [0.04, 0.076, 0.186, 0.098, { x: h, hard: true, c: suit }], [0.085, 0.07, 0.15, 0.09, { x: h }], [0.13, 0.072, 0.085, 0.085, { x: h, c: trim }], [0.175, 0.08, 0.084, 0.088, { x: h }], [0.18, 0.05, 0.05, 0.055, { x: h }]], { seg: 12, n: 2.4, skin: (_, y) => [foot, shin, ramp(0.1, 0.18, y)] });
  });
  if (r.back.style === 'none') {
    const z = torsoAt(b, 1.12)[2] + 0.03;
    m.bone(B.chest).paint(lighter(suit, 0.1), { rough: 0.5 }).block([0, 0.92, z + 0.06], [0.29, 0.37, 0.14], 0.035, { taper: 0.92 });
    m.paint(trim, ring).both(() => m.loft([[0.95, 0.03], [0.965, 0.042], [1.2, 0.042], [1.23, 0.02]].map(([y, w]) => [y, w, w, w, { x: 0.085, z: z + 0.145 }]), { seg: 8, n: 2 }));
  }
}

// ── block golem: rough-hewn stone held together by light ───────────────────
export function golem(m, r, b) {
  const stone = r.skin, moss = '#6f9a4c', light = r.face.eyeColor, k = 0.75 + b.limb * 0.3, wide = b.shoulder / 0.204, s = { rough: 0.95 };
  const shade = i => [stone, darker(stone, 0.12), lighter(stone, 0.1)][i % 3];
  const glow = { rough: 0.6, glow: 0.8 };
  m.bone(B.head).paint(stone, { rough: 0.95, face: 1 }).loft([[1.352, 0.15, 0.145, 0.15, { ao: 0.7 }], [1.375, 0.19, 0.178, 0.185], [1.5, 0.202, 0.184, 0.195], [1.7, 0.196, 0.178, 0.19], [1.735, 0.165, 0.15, 0.16]], { seg: 16, n: 6 });
  m.paint(darker(stone, 0.18), s).block([0, 1.632, -0.176], [0.36, 0.05, 0.05], 0.018);                                    // a heavy brow
  if (r.hat.style === 'none') {
    m.paint(moss, { rough: 1 }).block([-0.05, 1.715, 0.02], [0.24, 0.05, 0.26], 0.022).block([0.1, 1.72, -0.07], [0.12, 0.034, 0.14], 0.016);
    m.tube([[-0.08, 1.75, 0.02], [-0.085, 1.83, 0.01]], [0.007, 0.006], { seg: 4 });
    m.paint('#ffd27a', { rough: 0.7, glow: 0.25 }).ball([-0.086, 1.842, 0.008], [0.026, 0.02, 0.026], { seg: 6, rows: 3 });
  }
  m.both(() => m.paint(darker(stone, 0.1), s).block([0.2, 1.5, 0], [0.05, 0.1, 0.1], 0.016));
  m.paint(light, glow).loft([[1.27, 0.07, 0.07, 0.07], [1.36, 0.07, 0.07, 0.07]], { seg: 8, skin: torsoSkin });
  m.bone(B.chest).paint(shade(0), s).block([0, 1.055, 0.004], [0.42 * wide, 0.235, 0.27 * b.depth], 0.04).paint(shade(2), s).block([-0.03, 1.12, -0.13 * b.depth], [0.2, 0.12, 0.05], 0.02);
  m.paint(light, glow).loft([[0.97, 0.115, 0.085, 0.085], [1.07, 0.115, 0.085, 0.085]], { seg: 8, skin: torsoSkin });
  m.bone(B.hips).paint(shade(1), s).block([0, 0.87, 0.002], [0.3 * b.waist, 0.13, 0.22 * b.depth], 0.03).paint(shade(0), s).block([0, 0.755, 0], [0.32 * b.seat, 0.12, 0.23], 0.032);
  m.paint(moss, { rough: 1 }).bone(B.chest).block([0.15 * wide, 1.268, 0.01], [0.16, 0.04, 0.2], 0.018);
  m.both(side => {
    const [arm, fore, palm, leg, shin, foot] = limbs(side), x = b.shoulder + 0.052, h = b.hip + 0.004, i = side > 0 ? 0 : 1;
    const joint = (bone, y, w, X) => m.bone(bone).paint(light, glow).ball([X, y, 0], [w, w, w], { seg: 6, rows: 3 });
    m.bone(arm).paint(shade(i), s).block([x, 1.025, 0], [0.13 * k, 0.26, 0.15 * k], 0.03);
    joint(fore, 1.0, 0.045, x);
    m.bone(fore).paint(shade(i + 1), s).block([x, 0.775, 0], [0.16 * k, 0.205, 0.17 * k], 0.034, { taper: 0.86 });
    m.bone(palm).paint(shade(i + 2), s).block([x - 0.005, 0.635, -0.005], [0.13 * k, 0.125, 0.15 * k], 0.032).block([x - 0.02, 0.655, -0.09 * k], [0.06, 0.085, 0.055], 0.016);
    m.bone(leg).paint(shade(i + 2), s).block([h, 0.475, 0], [0.15 * k, 0.3, 0.17 * k], 0.032);
    joint(shin, 0.445, 0.05, h);
    m.bone(shin).paint(shade(i), s).block([h, 0.105, 0], [0.165 * k, 0.315, 0.18 * k], 0.034, { taper: 0.88 });
    m.bone(foot).paint(shade(i + 1), s).block([h, 0, -0.04], [0.17 * k, 0.1, 0.27], 0.03, { taper: 0.92 });
  });
}

// ── paper lantern: a glowing head, folded robes, thin lacquered limbs ──────
export function lantern(m, r, b) {
  const paper = r.skin, robe = r.top.color, sash = r.top.color2, lacquer = '#2b1c26', gold = { rough: 0.35, metal: 0.6 }, k = b.limb;
  m.bone(B.head).paint(paper, { rough: 0.9, glow: 0.36, face: 1 });
  const ribs = [], top = 1.755, low = 1.385;
  for (let i = 0; i <= 10; i++) { const t = i / 10, w = Math.sin(Math.PI * (0.16 + t * 0.68)) * 0.225 * (i % 2 ? 1.012 : 0.972); ribs.push([low + (top - low) * t, w, w, w]); }
  m.loft(ribs, { seg: 16, n: 2, cap: 'none' });
  m.paint(lacquer, { rough: 0.3 }).loft([[1.335, 0.085], [1.35, 0.112], [1.385, 0.118], [1.396, 0.1]].map(([y, w]) => [y, w, w, w]), { seg: 14, n: 2 });
  m.loft([[1.744, 0.1], [1.755, 0.118], [1.785, 0.11], [1.8, 0.07]].map(([y, w]) => [y, w, w, w]), { seg: 14, n: 2 });
  if (r.hat.style === 'none') m.paint('#e8b04a', gold).tube([[0, 1.795, 0.036], [0, 1.835, 0.034], [0, 1.852, 0], [0, 1.835, -0.034], [0, 1.795, -0.036]], Array(5).fill(0.008), { seg: 5, side: [1, 0, 0] });
  m.both(() => {                                                              // tassels swing at the back of the head
    m.bone(B.head, B.hair, 0.6).paint('#d9483b', { rough: 0.8 }).tube([[0.1, 1.37, 0.06], [0.112, 1.3, 0.075], [0.114, 1.27, 0.078]], [0.005, 0.005, 0.017], { seg: 5 });
    m.bone(B.hair).tube([[0.114, 1.275, 0.078], [0.116, 1.17, 0.082]], [0.016, 0.022], { seg: 6 });
  });
  m.paint(lacquer, { rough: 0.35 }).loft([[1.27, 0.04, 0.04, 0.04], [1.36, 0.036, 0.036, 0.036]], { seg: 7, cap: 'none', skin: torsoSkin });
  const w = b.seat, robeSkin = (x, y, z) => y > 0.86 ? torsoSkin(x, y, z) : [B.hips, x > 0 ? B.legR : B.legL, ramp(0.8, 0.45, y) * 0.68 * ramp(0, 0.09, Math.abs(x))];
  m.paint(robe, { rough: 0.9 }).loft([
    [0.36, 0.25 * w, 0.22, 0.23, { c: sash }], [0.395, 0.246 * w, 0.215, 0.225, { c: robe }], [0.62, 0.21 * w, 0.175, 0.185], [0.8, 0.178 * w, 0.14, 0.15], [0.93, 0.142 * b.waist, 0.11, 0.115], [1.06, 0.158 * b.waist, 0.118, 0.12], [1.18, b.shoulder * 0.93, 0.12, 0.122], [1.25, b.shoulder * 0.8, 0.1, 0.105], [1.3, 0.07, 0.065, 0.068],
  ], { seg: 24, n: 2, cap: 'none', wave: [12, 0.045], skin: robeSkin });
  m.paint(sash, { rough: 0.7 }).loft([[0.9, 0.152], [0.905, 0.164], [0.985, 0.16], [0.99, 0.148]].map(([y, x]) => [y, x * b.waist, x * 0.8 * b.depth, x * 0.82 * b.depth]), { seg: 14, cap: 'none', skin: torsoSkin });
  m.paint('#e8b04a', gold).disc([0, 0.945, -0.133 * b.depth], 0.032, 0.016, { seg: 10 });
  m.both(side => {
    const x = b.shoulder, h = b.hip, [, , , , shin, foot] = limbs(side);
    m.paint(lacquer, { rough: 0.35 }).loft([[0.77, 0.026], [0.9, 0.03], [1.0, 0.034]].map(([y, v]) => [y, v * k, v * k, v * k, { x }]), { seg: 7, n: 2, cap: 'none', skin: armSkin(side) });
    m.paint(robe, { rough: 0.9 }).loft([[0.87, 0.045, { hard: true, c: sash, ao: 0.4 }], [0.868, 0.092, { hard: true }], [0.895, 0.088, { c: robe }], [1.0, 0.072], [1.13, 0.066], [1.235, 0.066], [1.29, 0.036], [1.3, 0]].map(([y, v, e]) => [y, v, v, v, { x: x - ramp(1.2, 1.3, y) * 0.02, ...e }]), { seg: 10, n: 2, cap: 'bottom', skin: armSkin(side) });
    hand(m, side, x, lighter(paper, 0.2), 0.9);
    m.paint(lacquer, { rough: 0.35 }).loft([[0.08, 0.034], [0.3, 0.038], [0.44, 0.042], [0.7, 0.05]].map(([y, v]) => [y, v * k, v * k, v * k, { x: h }]), { seg: 7, n: 2, skin: legSkin(side) });
    m.bone(foot, shin, 0).paint('#e8b04a', { rough: 0.6 }).loft([[0, 0.054, 0.145, 0.075, { x: h, ao: 0.6 }], [0.035, 0.056, 0.15, 0.078, { x: h, hard: true, c: lacquer }], [0.036, 0.05, 0.14, 0.072, { x: h }], [0.075, 0.046, 0.1, 0.06, { x: h }], [0.11, 0.04, 0.045, 0.045, { x: h }]], { seg: 11, n: 2.4 });
  });
}

/** Where the face is painted for each body: centre height, size, and whether it shines like a screen (1) or is ink on the surface (0). */
export const FACE_AT = {
  human: [EYE_Y, 1, 0], cat: [EYE_Y + 0.008, 1, 0], robot: [1.572, 0.82, 1], astronaut: [1.578, 0.86, 1], golem: [1.575, 1, 1], lantern: [1.6, 0.98, 0],
};
