// The skyline: tall houses behind the ring street, higher towards the edge, with one low gap where the sun goes down. Some of them give away
// what this city grew out of: a joystick, a cabinet seen from the side, a pile of coins, an arrow of bulbs that says where the fun is.
import { Frame, SHAPE } from './frame.js';
import { C, G } from './ground.js';

export const VERSION = 3;

const WALLS = ['tower-ink', 'tower-plum', 'tower-slate', 'tower-umber'];
const SUN = [-0.88, -0.475];                         // where the sun sets, seen from the middle (engine-env.js)
const CROWNS = ['neon-ember', 'neon-rose', 'neon-teal', 'neon-bulb', 'neon-sky'];

/** One storey pattern all around a box: windows between piers, lit in runs like real offices. pier 3: one narrow window beside the other, 4: groups of three, 5: one ribbon around the house. */
function skin(w, random, x0, z0, x1, z1, y0, y1, wall, { pier, storey, lit }) {
  const panes = [w.block('hub:pane-warm'), w.block('hub:pane-cool'), w.block('hub:pane-dark')], c = w.block(`hub:${wall}`);
  w.box(x0, y0, z0, x1, y1, z1, c);
  const sides = [[x0, z1, 1, 0, x1 - x0], [x0, z0, 1, 0, x1 - x0], [x0, z0, 0, 1, z1 - z0], [x1, z0, 0, 1, z1 - z0]];
  for (const [x, z, dx, dz, n] of sides) for (let y = y0 + 1; y + storey - 2 < y1; y += storey) {
    let run = 0, pane = panes[2];
    for (let i = 1; i < n; i++) {
      if (i % pier && run-- <= 0) { run = random.int(1, 5); const r = random(); pane = r < lit ? panes[0] : r < lit + 0.07 ? panes[1] : panes[2]; }
      if (pier === 3 ? i % 2 === 0 : pier === 4 && i % 4 === 0) continue;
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

/** Shapes one knows from the arcade, tall enough to stand out against the sky. Each answers { top } like a tower. */
const TOYS = {
  /** A joystick on its box: a shaft over the roofs with a ball on top. */
  stick(w, random, x, z, width, depth, height) {
    const base = Math.round(height * 0.42), cx = x + (width - 1) / 2, cz = z + (depth - 1) / 2, y = G + base;
    skin(w, random, x, z, x + width - 1, z + depth - 1, G, y, 'tower-ink', { pier: 4, storey: 3, lit: 0.4 });
    w.box(x, y + 1, z, x + width - 1, y + 1, z + depth - 1, w.block('core:enamel-harbour'));
    for (const [r, k] of [[4.5, 2], [3.4, 3]]) w.cylinder(cx, y + k, cz, r, 1, w.block('core:steel-dark'));
    const ball = G + height + 4;
    w.cylinder(cx, y + 4, cz, 1.2, ball - y - 6, w.block('core:chrome'));
    w.sphere(cx, ball, cz, 5, w.block('core:enamel-ember'));
    w.cylinder(cx, ball - 5, cz, 2.4, 1, w.block('core:bulbs'));
    return { top: ball + 5 };
  },
  /** A cabinet, its screen towards the middle of the city, its stepped edge to both sides. */
  cabinet(w, random, x, z, width, depth, height, n) {
    const wide = Math.min(width, 13), f = facing(w, x, z, wide, depth), last = wide - 1, deep = depth - 1, H = Math.max(34, height), top = G + H, desk = G + Math.round(H * 0.4), head = top - 7, paint = f.cell(['enamel-teal', 'enamel-mustard', 'enamel-harbour'][n % 3]);
    const windows = [w.block('hub:pane-warm'), w.block('hub:pane-dark')], wall = f.cell('hub:tower-umber');
    f.box(0, G, 3, last, top, deep, wall); f.box(0, G, 1, last, desk, 3, wall); f.box(0, desk - 2, 0, last, desk, 1, paint); f.box(0, head, 0, last, top, 3, paint);
    for (const u of [0, last]) for (let y = desk; y < head; y++) f.box(u, y, Math.min(3, 1 + Math.floor((y - desk) / 5)), u, y, 3, paint);
    f.box(1, desk + 2, 3, last - 1, head - 2, 3, f.cell(['screen-sky', 'screen-rose', 'screen-green'][n % 3]));
    f.box(1, head + 1, -1, last - 1, top - 1, -1, f.cell('hub:opal')); for (const y of [head, top]) f.box(0, y, -1, last, y, -1, f.cell('bulbs-chase'));
    f.box(2, desk + 1, 0, 2, desk + 3, 0, f.cell('chrome', SHAPE.POST)); f.set(2, desk + 4, 0, f.cell('enamel-ember'));
    for (let u = 5; u < last; u += 2) f.set(u, desk + 1, 0, f.cell(u % 4 === 1 ? 'neon-rose' : 'neon-bulb', SHAPE.SLAB));
    for (let y = G + 2; y < top - 9; y += 3) { for (const u of [0, last]) for (let v = 5; v < deep; v += 2) f.box(u, y, v, u, y + 1, v, windows[random.chance(0.36) ? 0 : 1]); if (y < desk - 4) for (let u = 2; u < last; u += 2) f.box(u, y, 1, u, y + 1, 1, windows[random.chance(0.4) ? 0 : 1]); }
    return { top };
  },
  /** Coins piled up by somebody with an unsteady hand. Between them it is lit: people live in there. */
  coins(w, random, x, z, width, depth, height) {
    const r = Math.min(width, depth) / 2 - 1, rim = w.block('hub:coin-rim'), field = w.block('hub:coin-field'), gap = w.block('hub:tower-umber'), lit = w.block('hub:pane-warm'), dark = w.block('hub:pane-dark');
    let y = G, cx = x + (width - 1) / 2, cz = z + (depth - 1) / 2;
    while (y < G + height - 6) {
      w.cylinder(cx, y, cz, r - 1, 3, gap);
      for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12, pane = random.chance(0.42) ? lit : dark; w.box(Math.round(cx + Math.cos(a) * (r - 0.8)), y, Math.round(cz + Math.sin(a) * (r - 0.8)), Math.round(cx + Math.cos(a) * (r - 0.8)), y + 1, Math.round(cz + Math.sin(a) * (r - 0.8)), k % 3 ? pane : gap); }
      w.cylinder(cx, y + 3, cz, r, 2, rim); w.cylinder(cx, y + 4, cz, r - 2, 1, field);
      y += 5; cx = x + (width - 1) / 2 + random.int(-1, 1) * 0.5; cz = z + (depth - 1) / 2 + random.int(-1, 1) * 0.5;
    }
    return { top: y };
  },
  /** An arrow of running bulbs on a mast over the roof; it points down into the streets. */
  arrow(w, random, x, z, width, depth, height, n) {
    const t = tower(w, random, x, z, width, depth, Math.round(height * 0.72), 3 + n * 6), f = facing(w, t.x0, t.z0, t.x1 - t.x0 + 1, t.z1 - t.z0 + 1), mid = (t.x1 - t.x0) >> 1, y = t.top + 3, frame = f.cell('steel-dark'), on = f.cell('bulbs-chase');
    f.box(mid, t.top, 3, mid, y + 16, 3, f.cell('iron'));
    for (let k = 0; k <= 5; k++) { f.box(mid - k, y + k, 2, mid + k, y + k, 2, on); if (k > 1) f.box(mid - k + 1, y + k, 1, mid + k - 1, y + k, 1, frame); }
    f.box(mid - 2, y + 6, 2, mid + 2, y + 16, 2, on); f.box(mid - 1, y + 6, 1, mid + 1, y + 15, 1, f.cell('enamel-rose'));
    return { top: y + 16 };
  },
};
/** Where they stand: in the first rows behind the houses, spread over the picture one has from the terrace. [toy, x, z] in cells of the grid. */
const PLACES = [['stick', 4, 3], ['cabinet', 2, 12], ['coins', 5, 13], ['arrow', 3, 2], ['cabinet', 4, 1], ['stick', 2, 11], ['coins', 11, 2], ['cabinet', 11, 13], ['arrow', 9, 13], ['stick', 12, 4]];

/** A frame for a block of a tower whose front looks at the middle, along the axis on which it stands farther away. */
function facing(w, x, z, width, depth) {
  const dx = x + width / 2 - C, dz = z + depth / 2 - C;
  if (Math.abs(dz) >= Math.abs(dx)) return dz < 0 ? new Frame(w, x, z + depth - 1, 0) : new Frame(w, x + width - 1, z, 2);
  return dx < 0 ? new Frame(w, x + depth - 1, z + width - 1, 1) : new Frame(w, x, z, 3);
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
    if (r > 80) sites.push({ x, z, cx, cz, r, toy: PLACES.find(p => p[1] === (x - 6) / pitch && p[2] === (z - 6) / pitch)?.[0] });
  }
  let n = 0, boards = 0;
  for (const s of sites) {
    let width = random.int(13, 18), depth = random.int(13, 18);
    const x = s.x + random.int(0, 18 - width), z = s.z + random.int(0, 18 - depth);
    while (width > 9 && !plan.free(x, z, x + width - 1, z + depth - 1)) { width -= 2; depth -= 2; }
    if (!plan.free(x, z, x + width - 1, z + depth - 1)) continue;
    const along = s.cx * SUN[0] + s.cz * SUN[1], aside = Math.abs(s.cx * SUN[1] - s.cz * SUN[0]), gap = along > 0 && aside < 26 ? 0.36 : along > 0 && aside < 52 ? 0.62 : 1;
    const rise = 22 + Math.min(1, (s.r - 80) / 95) * 34, height = Math.round(Math.min(74, (rise + random.range(-8, 26)) * (random.chance(0.12) ? 1.35 : 1) * gap));
    if (s.toy) width = depth = Math.min(width, depth);                     // toys are as deep as they are wide, so they may be turned
    const t = s.toy && width >= 9 ? TOYS[s.toy](w, random, x, z, width, depth, Math.min(58, Math.max(34, height)), n++) : tower(w, random, x, z, width, depth, Math.max(14, height), n++);
    plan.take(x, z, x + width - 1, z + depth - 1);
    if (!s.toy && s.cx < -80 && Math.abs(s.cz) < 120 && height > 46 && boards < 5 && random.chance(0.5)) billboard(w, x + width - 1, z + 2, Math.min(width - 4, 13), G + 30, boards++);
    if (t.top > 126) throw new Error('a tower leaves the world');
  }
  return n;
}
