// Everything with words on it, except the doorway. marquee, neon and arch give their Parts: parts.js draws them together or as one object.
import { Parts, breakLines, fit } from '../parts.js';

const IRON = '#23252f';
const BRASS = '#b98a45';

/** Bulbs along the edge of a rectangle in the plane z, as [x, y, z], evenly spaced and starting at the lower left. */
export function edgeBulbs(w, h, z, gap, y0 = 0) {
  const out = [], nx = Math.max(2, Math.round(w / gap)), ny = Math.max(1, Math.round(h / gap));
  for (let i = 0; i < nx; i++) out.push([-w / 2 + w * i / nx, y0, z]);
  for (let i = 0; i < ny; i++) out.push([w / 2, y0 + h * i / ny, z]);
  for (let i = 0; i < nx; i++) out.push([w / 2 - w * i / nx, y0 + h, z]);
  for (let i = 0; i < ny; i++) out.push([-w / 2, y0 + h - h * i / ny, z]);
  return out;
}

/** Lettering that fills a box of w x h, centred on `at`; empty text gives nothing. */
export function lettering(kit, text, w, h, at, opts, limit = 14) {
  if (!text) return [];
  const lines = breakLines(text, limit), each = h / lines.length;
  return lines.map((line, i) => fit(kit.THREE, kit.sign(line, { size: 0.5, font: 'bungee', ...opts }), w, each * 0.9, [at[0], at[1] + ((lines.length - 1) / 2 - i) * each, at[2]]));
}

export function marquee(kit, data = {}) {
  const p = new Parts(kit), back = data.back ?? '#ffd27a', frame = data.frame ?? '#ff4f7b';
  p.box(4.4, 1.5, 0.3, frame, [0, 0.75, 0.15], { finish: 'gloss', bevel: 0.04 });
  p.box(4.06, 1.16, 0.04, back, [0, 0.75, 0.31], { finish: { glow: 0.95 } });
  p.box(4.44, 0.05, 0.36, BRASS, [0, 1.5, 0.17], { finish: 'gloss' });
  p.box(4.44, 0.05, 0.36, BRASS, [0, 0, 0.17], { finish: 'gloss' });
  return p.bulbs(edgeBulbs(4.22, 1.32, 0.33, 0.25, 0.09)).words((data.text ?? '').toUpperCase(), 3.8, 1, [0, 0.75, 0.345], { color: data.color ?? '#0d1020' });
}

export function neon(kit, data = {}) {
  const p = new Parts(kit), color = data.color ?? '#ff4f7b';
  p.box(3.3, 1, 0.05, '#141726', [0, 0.55, 0.03], { finish: 'gloss', bevel: 0.02 });
  for (const x of [-1.5, 1.5]) for (const y of [0.16, 0.94]) p.cyl(0.025, 0.025, 0.06, BRASS, [x, y, 0.08], { finish: 'gloss', seg: 6, rot: [Math.PI / 2, 0, 0] });
  if (data.border !== false) {
    const x = 1.52, y0 = 0.14, y1 = 0.96, r = 0.14;
    const loop = [];
    for (const [cx, cy, from] of [[x - r, y0 + r, -90], [x - r, y1 - r, 0], [-x + r, y1 - r, 90], [-x + r, y0 + r, 180]]) {
      for (let a = from; a <= from + 90; a += 30) loop.push([cx + Math.cos(a * Math.PI / 180) * r, cy + Math.sin(a * Math.PI / 180) * r, 0.13]);
    }
    loop.push(loop[0]);
    for (let i = 0; i + 1 < loop.length; i++) p.tube([loop[i], loop[i + 1]], 0.022, color, { finish: { glow: 1.5 }, seg: 1, sides: 5 });
  }
  return p.words(data.text ?? '', 2.7, 0.62, [0, 0.55, 0.14], { color, glow: 0.8, limit: 20 });
}

// ── notice board ──────────────────────────────────────────────────────────
/** Breaks a text into at most eight lines so that its letters come out as large as the paper allows, keeping the writer's own line breaks. */
export function wrapText(text, max = 8) {
  let best = null, size = 0;
  for (let width = 14; width <= 80; width += 2) {
    const lines = [];
    for (const para of text.split('\n')) {
      let line = '';
      for (const word of para.split(' ')) {
        if (line && line.length + word.length + 1 > width) { lines.push(line); line = word; } else line = line ? `${line} ${word}` : word;
      }
      lines.push(line);
    }
    const fits = Math.min(PAPER / Math.max(...lines.map(l => l.length), 1), 1 / lines.length);
    if (!best || (lines.length <= max && fits > size)) { best = lines; size = fits; }
  }
  return best.slice(0, max);
}
const PAPER = 4;                         // the paper is full when a text has about four times as many letters per line as it has lines

export function noticeBoard(kit, data = {}) {
  const p = new Parts(kit), { THREE } = kit, wood = '#6b4530';
  for (const x of [-0.98, 0.98]) {
    p.box(0.1, 2.1, 0.1, wood, [x, 1.05, 0]);
    p.ball(0.07, BRASS, [x, 2.13, 0], { detail: [8, 6] });
  }
  p.box(1.94, 1.46, 0.07, '#4a3024', [0, 1.25, 0]);
  for (const y of [0.5, 2]) p.box(1.96, 0.09, 0.12, wood, [0, y, 0]);
  for (const side of [-1, 1]) p.box(2.24, 0.035, 0.3, '#7a2f3f', [0, 2.13, side * 0.12], { rot: [side * 0.42, 0, 0] });
  // The same sheet hangs on both sides: people come from both. The same words share one surface, so the back costs no draw call.
  const title = (data.title ?? '').toUpperCase(), text = wrapText(data.text ?? '').join('\n'), words = [];
  for (const side of [1, -1]) {
    p.box(1.72, 1.29, 0.012, '#efe4cf', [0, 1.25, side * 0.041]);
    p.box(1.72, 0.27, 0.008, '#b5324f', [0, 1.76, side * 0.048]);
    for (const x of [-0.8, 0.8]) p.ball(0.022, '#ff7a3d', [x, 1.84, side * 0.05], { detail: [6, 5] });
    const sheet = [
      ...lettering(kit, title, 1.6, 0.25, [0, 1.76, side * 0.056], { color: '#f5ecdd', glow: 0 }, 40),
      ...lettering(kit, text, 1.66, 0.96, [0, 1.12, side * 0.052], { color: '#241a38', font: 'barlow', glow: 0 }, 1000),
    ];
    if (side < 0) for (const line of sheet) line.rotation.y = Math.PI;
    words.push(...sheet);
  }
  return p.build(...words);
}

// ── arch ──────────────────────────────────────────────────────────────────
export function arch(kit, data = {}) {
  const p = new Parts(kit), paint = data.color ?? '#ff4f7b';
  for (const x of [-2.9, 2.9]) {
    p.box(0.62, 0.5, 0.74, IRON, [x, 0.25, 0], { finish: 'gloss', bevel: 0.04 });
    p.box(0.42, 3.1, 0.5, paint, [x, 2.05, 0], { finish: 'gloss', bevel: 0.03 });
    for (const y of [0.56, 3.6]) p.box(0.54, 0.12, 0.62, BRASS, [x, y, 0], { finish: 'gloss', bevel: 0.02 });
  }
  const { THREE } = kit, shape = new THREE.Shape();
  shape.moveTo(-3.12, 3.6); shape.lineTo(-3.12, 3.9); shape.quadraticCurveTo(0, 6.9, 3.12, 3.9); shape.lineTo(3.12, 3.6); shape.lineTo(2.68, 3.6); shape.quadraticCurveTo(0, 5.2, -2.68, 3.6); shape.lineTo(-3.12, 3.6);
  p.add(new THREE.ExtrudeGeometry(shape, { depth: 0.4, bevelEnabled: false, curveSegments: 14 }), paint, 'gloss', [0, 0, -0.2]);
  const curve = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24, u = 1 - t;
    for (const z of [-0.22, 0.22]) curve.push([-2.68 * u * u + 2.68 * t * t, 3.66 * u * u + 2 * u * t * 5.26 + 3.66 * t * t, z]);
  }
  const front = curve.filter(q => q[2] > 0), back = curve.filter(q => q[2] < 0);
  p.bulbs([...front, ...back], { r: 0.055, speed: 1.8 });
  const words = (data.text ?? '').toUpperCase(), opts = { color: '#ffd27a', glow: 0.4, limit: 20 };
  if (!words) return p;
  p.box(3.4, 0.72, 0.5, IRON, [0, 4.86, 0], { finish: 'gloss', bevel: 0.05 });
  return p.words(words, 3.1, 0.5, [0, 4.86, 0.262], opts).words(words, 3.1, 0.5, [0, 4.86, -0.262], { ...opts, back: true });
}
