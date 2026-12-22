// The skyline: tall houses behind the ring street, higher towards the edge, with one low gap where the sun goes down.
import { Frame, SHAPE } from './frame.js';
import { C, G } from './ground.js';

const WALLS = ['tower-ink', 'tower-plum', 'tower-slate', 'tower-umber'];
const SUN = [-0.88, -0.475];                         // where the sun sets, seen from the middle (engine-env.js)
const CROWNS = ['neon-ember', 'neon-rose', 'neon-teal', 'neon-bulb', 'neon-sky'];

/** One storey pattern all around a box: strips of windows between piers, lit in runs like real offices. */
function skin(w, random, x0, z0, x1, z1, y0, y1, wall, { pier, storey, lit }) {
  const panes = [w.block('hub:pane-warm'), w.block('hub:pane-cool'), w.block('hub:pane-dark')], c = w.block(`hub:${wall}`);
  w.box(x0, y0, z0, x1, y1, z1, c);
  const sides = [[x0, z1, 1, 0, x1 - x0], [x0, z0, 1, 0, x1 - x0], [x0, z0, 0, 1, z1 - z0], [x1, z0, 0, 1, z1 - z0]];
  for (const [x, z, dx, dz, n] of sides) for (let y = y0 + 1; y + storey - 2 < y1; y += storey) {
    let run = 0, pane = panes[2];
    for (let i = 1; i < n; i++) {
      if (i % pier === 0) continue;
      if (run-- <= 0) { run = random.int(1, 5); const r = random(); pane = r < lit ? panes[0] : r < lit + 0.07 ? panes[1] : panes[2]; }
      w.box(x + dx * i, y, z + dz * i, x + dx * i, y + storey - 2, z + dz * i, pane);
    }
  }
}

function tower(w, random, x, z, width, depth, height, n) {
  const wall = WALLS[random.int(0, 3)], look = { pier: random.pick([3, 4, 5]), storey: random.pick([3, 3, 4]), lit: random.range(0.24, 0.44) }, steps = height > 60 ? random.int(2, 3) : height > 38 ? random.int(1, 2) : 1;
  let x0 = x, z0 = z, x1 = x + width - 1, z1 = z + depth - 1, y = G;
  const trim = w.block(n % 3 ? 'core:concrete-dark' : 'core:copper-old', SHAPE.SLAB);
  for (let s = 0; s < steps; s++) {
    const top = s === steps - 1 ? G + height : y + Math.round((G + height - y) * random.range(0.5, 0.68));
    skin(w, random, x0, z0, x1, z1, y, top, wall, look);
    w.box(x0, top + 1, z0, x1, top + 1, z1, trim);
    y = top + 1;
    if (s < steps - 1) { const inset = random.int(2, 3); if (x1 - x0 > inset * 2 + 5) { x0 += inset; x1 -= inset; } if (z1 - z0 > inset * 2 + 5) { z0 += inset; z1 -= inset; } }
  }
  const cx = (x0 + x1) >> 1, cz = (z0 + z1) >> 1, pick = n % 6;
  if (pick === 0) {                                                        // a crown of light
    const c = w.block(`core:${CROWNS[n % CROWNS.length]}`, SHAPE.SLAB);
    for (let i = x0; i <= x1; i++) { w.set(i, y, z0, c); w.set(i, y, z1, c); }
    for (let i = z0; i <= z1; i++) { w.set(x0, y, i, c); w.set(x1, y, i, c); }
  } else if (pick === 1 || pick === 4) {                                   // mast with a red light
    const h = Math.min(125 - y, random.int(6, 12));
    w.box(cx - 1, y, cz - 1, cx + 1, y + 2, cz + 1, w.block(`hub:${wall}`));
    w.box(cx, y + 3, cz, cx, y + h, cz, w.block('core:iron', SHAPE.POST));
    w.set(cx, y + h + 1, cz, w.block('hub:beacon', SHAPE.POST));
  } else if (pick === 2) {                                                 // pyramid roof
    for (let k = 0; x0 + k <= x1 - k && z0 + k <= z1 - k && k < 7; k++) w.box(x0 + k, y + k, z0 + k, x1 - k, y + k, z1 - k, w.block(n % 2 ? 'core:copper-old' : 'core:roof-plum'));
  } else {
    w.box(cx - 2, y, cz - 2, cx + 1, y + 3, cz + 1, w.block('core:vent'));
  }
  return { x0, z0, x1, z1, top: y };
}

/** A lit picture on the side of a tower that looks at the middle of the city. */
function billboard(w, x, z, width, y, i) {
  const west = x < C, f = west ? new Frame(w, x, z + width - 1, 1) : new Frame(w, x, z, 3), h = Math.round(width * 0.62);
  f.box(-1, y - 1, -1, width, y + h, -1, f.cell('steel-dark'));
  f.box(0, y, -2, width - 1, y + h - 1, -2, f.cell(['screen-rose', 'screen-amber', 'screen-sky'][i % 3]));
  f.box(-1, y + h + 1, -2, width, y + h + 1, -1, f.cell('bulbs'));
}

export function skyline(w, plan, random) {
  const pitch = 23, sites = [];
  for (let z = 6; z < 372; z += pitch) for (let x = 6; x < 372; x += pitch) {
    const cx = x + 8 - C, cz = z + 8 - C, r = Math.hypot(cx, cz);
    if (r > 80) sites.push({ x, z, cx, cz, r });
  }
  let n = 0, boards = 0;
  for (const s of sites) {
    let width = random.int(13, 18), depth = random.int(13, 18);
    const x = s.x + random.int(0, 18 - width), z = s.z + random.int(0, 18 - depth);
    while (width > 9 && !plan.free(x, z, x + width - 1, z + depth - 1)) { width -= 2; depth -= 2; }
    if (!plan.free(x, z, x + width - 1, z + depth - 1)) continue;
    const along = s.cx * SUN[0] + s.cz * SUN[1], aside = Math.abs(s.cx * SUN[1] - s.cz * SUN[0]), gap = along > 0 && aside < 26 ? 0.36 : along > 0 && aside < 52 ? 0.62 : 1;
    const rise = 22 + Math.min(1, (s.r - 80) / 95) * 34, height = Math.round(Math.min(74, (rise + random.range(-8, 26)) * (random.chance(0.12) ? 1.35 : 1) * gap));
    const t = tower(w, random, x, z, width, depth, Math.max(14, height), n++);
    plan.take(x, z, x + width - 1, z + depth - 1);
    if (s.cx < -80 && Math.abs(s.cz) < 120 && height > 46 && boards < 5 && random.chance(0.5)) billboard(w, x + width - 1, z + 2, Math.min(width - 4, 13), G + 30, boards++);
    if (t.top > 126) throw new Error('a tower leaves the world');
  }
  return n;
}
