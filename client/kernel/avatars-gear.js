// Outer layers and glasses.
import { B } from './avatars-rig.js';
import { ramp, darker, lighter } from './avatars-mesh.js';
import { torsoAt, torsoSkin, onSkull, onTorso, EYE_Y } from './avatars-body.js';

const TAU = Math.PI * 2;
/** Sleeves an outer layer brings; they replace the ones of the top. */
export const OUTER_SLEEVES = { bomber: { to: 0.79, puff: 0.03 }, denim: { to: 0.8, puff: 0.02 }, coat: { to: 0.79, puff: 0.022 } };

export const coatSkin = (x, y, z) => y > 0.86 ? torsoSkin(x, y, z) : [B.hips, x > 0 ? B.legR : B.legL, ramp(0.82, 0.45, y) * 0.62 * ramp(0, 0.08, Math.abs(x))];

/** How the long coat is cut, and a point on it (or on any other shell): a = 0 is the front. */
export const COAT = { low: 0.4, puff: 0.022, gap: 0.26, flare: 0.17 };
export const onShell = (b, { puff, flare = 0 }, a, y, off = 0) => { const p = onTorso(b, a, Math.max(y, 0.87), puff + off + (y < 0.86 ? (0.86 - y) * flare : 0)); p[1] = y; return p; };
/** Cloth hanging from the shoulders. Under a load it stays on the back as far down as the load reaches. */
export const capeSkin = loaded => loaded ? (x, y) => y > 0.88 ? [B.chest, B.chest, 0] : [B.hem, B.chest, ramp(0.5, 0.88, y)] : (x, y) => y > 0.95 ? [B.cape, B.chest, ramp(1.05, 1.24, y)] : [B.hem, B.cape, ramp(0.62, 0.95, y)];

/** Open front: a shell around the torso with a gap of `gap` radians to each side of the middle and trimmed edges. */
export function shell(m, b, { low, high = 1.312, puff, gap, color, trim, extra = [], flare = 0, seg = 16 }) {
  const heights = [...new Set([low, ...extra.map(e => e.y), ...[0.865, 0.955, 1.06, 1.16, 1.235, 1.285].filter(y => y > low + 0.03), high])].sort((p, q) => p - q);
  const at = y => {
    const e = extra.find(k => k.y === y), [x, f, k] = torsoAt(b, Math.max(y, 0.87)), p = puff + (e?.puff ?? 0) + (y < 0.86 ? (0.86 - y) * flare : 0);
    return [x + p, f + p, k + p];
  };
  m.paint(color, { rough: 0.85 }).loft(heights.map(y => [y, ...at(y), { ao: y > 1.29 ? 0.7 : 1, c: extra.find(k => k.y === y)?.c }]), { seg, n: 2.5, arc: [gap, TAU - gap], cap: 'none', skin: coatSkin });
  const e = 2 / 2.5, sx = Math.pow(Math.sin(gap), e), sz = Math.pow(Math.cos(gap), e);
  m.paint(trim, { rough: 0.8 }).both(() => m.tube(heights.map(y => { const [x, f] = at(y); return [x * sx, y, -f * sz]; }), heights.map(() => [0.014, 0.009]), { seg: 3, out: [0, 1.1, 0.1], skin: coatSkin }));
}

export function collar(m, color, size = 1) {
  m.bone(B.chest).paint(color, { rough: 0.85 }).both(() =>
    m.tube([[0.055, 1.235, -0.128], [0.092, 1.3, -0.092], [0.108, 1.33, -0.01], [0.075, 1.342, 0.082], [0, 1.346, 0.102]], [[0.012, 0.01], [0.036, 0.012], [0.032, 0.013], [0.032, 0.012], [0.032, 0.012]].map(([w, t]) => [w * size, t]), { seg: 5, out: [0, 1.28, 0] }));
}

/** loaded: something is carried on the back. */
export function outer(m, { style, color, color2, hem }, b, loaded = false) {
  if (style === 'none' || style === 'worn') return;
  const cloth = { rough: 0.85 };
  switch (style) {
    case 'bomber':
      shell(m, b, { low: 0.85, puff: 0.026, gap: 0.34, color, trim: darker(color, 0.3), extra: [{ y: 0.85, c: color2, puff: -0.004 }, { y: 0.895, c: color, puff: -0.002 }, { y: 0.93, puff: 0.012 }] });
      m.paint(color2, cloth).loft([[1.296, 0.092, 0.084, 0.092], [1.345, 0.094, 0.086, 0.094], [1.34, 0.076, 0.07, 0.076, { ao: 0.5 }]], { seg: 12, arc: [0.5, TAU - 0.5], cap: 'none', skin: torsoSkin });
      break;
    case 'denim':
      shell(m, b, { low: 0.84, puff: 0.02, gap: 0.3, color, trim: lighter(color, 0.16), extra: [{ y: 0.84, c: lighter(color, 0.12) }, { y: 0.88, c: color }] });
      collar(m, lighter(color, 0.12));
      m.bone(B.chest).paint(lighter(color, 0.1), cloth).both(() => m.place([0.108 * b.chest, 1.09, -torsoAt(b, 1.13)[1] - 0.004], [-0.06, -0.42, 0], 1, () => m.block([0, 0, 0], [0.066, 0.064, 0.022], 0.008)));
      break;
    case 'coat':
      shell(m, b, { ...COAT, color, trim: darker(color, 0.22), extra: [{ y: 0.4, c: hem?.color }, { y: 0.55 }, ...(hem ? [{ y: hem.y, c: color }] : []), { y: 0.7 }] });
      collar(m, darker(color, 0.12), 1.35);
      m.bone(B.hips).paint(color2, { rough: 0.6 }).loft([[0.945, ...torsoAt(b, 0.945).map(v => v + 0.025)], [0.95, ...torsoAt(b, 0.95).map(v => v + 0.032)], [0.975, ...torsoAt(b, 0.975).map(v => v + 0.032)], [0.98, ...torsoAt(b, 0.98).map(v => v + 0.025)]], { seg: 14, n: 2.5, arc: [0.26, TAU - 0.26], cap: 'none', skin: torsoSkin });
      break;
    case 'vest': {
      const rows = [0.865, 0.915, 0.965, 1.015, 1.065, 1.115, 1.165, 1.215, 1.26];
      shell(m, b, { low: 0.85, high: 1.315, puff: 0.022, gap: 0.27, color, trim: color2, seg: 12, extra: rows.map((y, i) => ({ y, puff: i % 2 ? 0.016 : -0.003 })) });
      m.paint(color, cloth).loft([[1.3, 0.09, 0.082, 0.09], [1.325, 0.104, 0.096, 0.104], [1.35, 0.088, 0.082, 0.088], [1.34, 0.07, 0.066, 0.072, { ao: 0.5 }]], { seg: 12, arc: [0.45, TAU - 0.45], cap: 'none', skin: torsoSkin });
      break;
    }
    case 'cloak': {
      const w = b.shoulder + 0.075, back = (y, k) => loaded ? Math.min(k, torsoAt(b, Math.max(y, 0.88))[2] + 0.024 + Math.max(0, 0.88 - y) * 0.24) : k;
      m.paint(color, cloth).loft([
        [0.3, w + 0.085, 0.15, 0.31, { z: 0.02, c: color2 }], [0.335, w + 0.082, 0.15, 0.302, { z: 0.02, c: color }], [0.62, w + 0.06, 0.14, 0.255, { z: 0.02 }], [0.92, w + 0.035, 0.13, 0.205, { z: 0.02 }], [1.12, w + 0.018, 0.12, 0.17, { z: 0.015 }],
        [1.235, w, 0.108, 0.148, { z: 0.01 }], [1.295, 0.17, 0.1, 0.125], [1.335, 0.098, 0.088, 0.094, { ao: 0.7 }],
      ].map(([y, x, f, k, e]) => [y, x, f, back(y, k), e]), { seg: 20, n: 2.2, arc: [1.32, TAU - 1.32], cap: 'none', wave: [11, 0.022], skin: capeSkin(loaded) });
      m.bone(B.chest).paint(darker(color, 0.2), cloth).loft([[1.285, 0.11, 0.098, 0.105], [1.32, 0.112, 0.1, 0.108], [1.345, 0.098, 0.09, 0.096], [1.335, 0.076, 0.07, 0.076, { ao: 0.5 }]], { seg: 14, cap: 'none' });
      m.paint(color2, { rough: 0.3, metal: 0.7 }).disc([0, 1.292, -0.108], 0.032, 0.016, { seg: 10 });
      break;
    }
    case 'poncho': {
      const skin = (x, y) => Math.abs(x) > 0.12 && y < 1.27 ? [B.chest, x > 0 ? B.armR : B.armL, ramp(0.12, 0.3, Math.abs(x)) * 0.6] : y < 1.02 ? [B.hips, B.chest, ramp(0.86, 1.03, y)] : [B.chest, B.chest, 0];
      const w = b.shoulder + 0.06 + 0.045 * b.limb, d = torsoAt(b, 1.0)[1];
      m.paint(color, cloth).loft([
        [0.84, w + 0.075, d + 0.115, d + 0.115, { c: color2 }], [0.87, w + 0.07, d + 0.108, d + 0.108, { c: color }], [0.955, w + 0.055, d + 0.09, d + 0.09, { c: color2 }], [0.99, w + 0.048, d + 0.082, d + 0.082, { c: color }], [1.12, w + 0.02, d + 0.058, d + 0.055],
        [1.225, w - 0.002, d + 0.02, d + 0.025], [1.268, b.shoulder, 0.135, 0.14], [1.302, 0.142, 0.114, 0.12], [1.33, 0.094, 0.087, 0.092, { ao: 0.7 }], [1.35, 0.096, 0.088, 0.094], [1.34, 0.072, 0.068, 0.072, { ao: 0.5 }],
      ], { seg: 18, n: 2.1, cap: 'none', wave: [9, 0.018], skin });
      break;
    }
    default: { // scarf
      m.bone(B.chest).paint(color, { rough: 0.95 }).loft([[1.268, 0.1, 0.096, 0.1, { ao: 0.7 }], [1.29, 0.128, 0.124, 0.126], [1.325, 0.124, 0.12, 0.122], [1.352, 0.098, 0.094, 0.098], [1.34, 0.074, 0.07, 0.074, { ao: 0.5 }]], { seg: 14, n: 2, cap: 'none' });
      const skin = (_, y) => [B.cape, B.chest, ramp(1.12, 1.26, y)];
      m.tube([[0.07, 1.3, -0.105], [0.082, 1.2, -0.146], [0.078, 1.06, -0.15], [0.075, 1.02, -0.148]], [[0.034, 0.014], [0.042, 0.013], [0.044, 0.012], [0.044, 0.012]], { seg: 6 });
      if (!loaded) m.tube([[-0.06, 1.3, 0.105], [-0.07, 1.2, 0.17], [-0.075, 1.0, 0.185], [-0.075, 0.84, 0.19]], [[0.034, 0.014], [0.042, 0.013], [0.044, 0.012], [0.046, 0.012]], { seg: 6, skin });
      m.paint(color2, { rough: 0.95 }).tube([[0.0755, 1.05, -0.1495], [0.074, 0.985, -0.147]], [[0.047, 0.0145], [0.049, 0.0145]], { seg: 6 });
      if (!loaded) m.tube([[-0.075, 0.88, 0.189], [-0.075, 0.8, 0.191]], [[0.049, 0.0145], [0.051, 0.0145]], { seg: 6, skin });
    }
  }
}

// ── glasses ───────────────────────────────────────────────────────────────
export function glasses(m, { style, color, color2 }) {
  if (style === 'none' || style === 'worn') return;
  m.bone(B.head);
  const y = EYE_Y + 0.002, frame = { rough: 0.35, metal: 0.25 };
  const ring = (points, thick, z) => { // an outline around the eye: a closed tube that leaves the lens open, so the eyes stay visible
    const list = [...points, points[0], points[1]];
    m.tube(list.map(([x, yy]) => [x, yy, z(x)]), list.map(() => [thick, thick * 1.2]), { seg: 4, side: [0, 0, 1], cap: 'none' });
  };
  const curve = x => -0.202 + Math.max(0, x - 0.06) * 0.36;
  const sides = () => m.tube([[0.146, y + 0.012, -0.166], [0.196, y + 0.012, -0.07], [0.2, y, 0.03]], [[0.008, 0.005], [0.009, 0.005], [0.008, 0.005]], { seg: 4, side: [1, 0, 0] });
  const bridge = () => m.tube([[-0.024, y + 0.008, -0.203], [0, y + 0.016, -0.209], [0.024, y + 0.008, -0.203]], Array(3).fill(0.006), { seg: 4 });
  switch (style) {
    case 'round': case 'square': case 'stars': {
      const n = style === 'round' ? 10 : style === 'square' ? 8 : 10;
      m.paint(color, frame); bridge();
      m.both(() => {
        ring(Array.from({ length: n }, (_, i) => {
          const a = i / n * TAU + (style === 'square' ? TAU / 16 : 0), k = style === 'stars' ? (i % 2 ? 0.043 : 0.07) : 0.053;
          return style === 'square' ? [0.076 + Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.45 * 0.052, y + Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.45 * 0.04] : [0.076 + Math.sin(a) * k, y + Math.cos(a) * k];
        }), style === 'stars' ? 0.009 : 0.0075, curve);
        sides();
      });
      break;
    }
    case 'shades':
      m.paint(color, { rough: 0.12, metal: 0.45 }).both(() => {
        m.tube([[0.02, y + 0.008, -0.203], [0.05, y - 0.002, -0.207], [0.1, y - 0.002, -0.194], [0.136, y + 0.01, -0.166]], [[0.026, 0.008], [0.044, 0.01], [0.042, 0.01], [0.026, 0.008]], { seg: 6, side: [0, 0, 1] });
        sides();
      });
      m.paint(color2, { rough: 0.3, metal: 0.5 }).tube([[-0.13, y + 0.05, -0.18], [-0.06, y + 0.05, -0.206], [0, y + 0.042, -0.212], [0.06, y + 0.05, -0.206], [0.13, y + 0.05, -0.18]], Array(5).fill(0.0055), { seg: 4 });
      break;
    case 'visor':
      m.paint(color2, { rough: 0.1, metal: 0.3, glow: 0.55 }).tube([-1.25, -0.8, -0.4, 0, 0.4, 0.8, 1.25].map(a => onSkull(a, y, 0.018)), Array(7).fill([0.036, 0.008]), { seg: 6, side: [0, 1, 0], out: [0, y, 0] });
      m.paint(color, frame);
      for (const h of [0.04, -0.036]) m.tube([-1.4, -0.8, -0.4, 0, 0.4, 0.8, 1.4].map(a => onSkull(a, y + h, 0.02)), Array(7).fill([0.008, 0.01]), { seg: 4, out: [0, y, 0] });
      m.both(() => m.disc([0.198, y, -0.02], 0.045, 0.026, { seg: 8, turn: [0, Math.PI / 2, 0] }));
      break;
    case 'goggles':
      m.paint(darker(color, 0.2), { rough: 0.9 }).tube([-2.6, -1.9, -1.2, -0.6, 0, 0.6, 1.2, 1.9, 2.6].map(a => onSkull(a, y + 0.006, 0.022)), Array(9).fill([0.022, 0.006]), { seg: 4, out: [0, y, 0] });
      m.both(() => m.place([0.076, y, -0.192], [0, -0.26, 0], 1, () => {
        m.paint(color, { rough: 0.35, metal: 0.55 }).disc([0, 0, 0], 0.062, 0.036, { seg: 12 });
        m.paint(color2, { rough: 0.06, metal: 0.4, glow: 0.12 }).disc([0, 0, -0.016], 0.047, 0.014, { seg: 12 });
      }));
      break;
    default: // eye patch on the right eye
      m.paint(color, { rough: 0.7 }).tube([[0.076, y + 0.05, -0.19], [0.078, y + 0.02, -0.204], [0.078, y - 0.022, -0.2], [0.074, y - 0.055, -0.19]], [[0.042, 0.01], [0.054, 0.013], [0.044, 0.012], [0.014, 0.008]], { seg: 7, side: [0, 0, 1] });
      m.tube([[0.11, y + 0.04], [0.8, y + 0.02], [1.6, y - 0.01], [2.5, y + 0.02], [3.4, y + 0.08], [4.3, y + 0.14], [5.2, y + 0.15], [6.0, y + 0.1], [6.5, y + 0.05]].map(([a, yy]) => onSkull(a, yy, 0.012)), Array(9).fill([0.009, 0.004]), { seg: 4, out: [0, y, 0] });
  }
}
