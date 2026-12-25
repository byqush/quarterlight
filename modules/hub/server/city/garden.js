// Behind the place where people arrive, for whoever turns round: two raised beds with cherries and a bench at the foot of each, a hedge along the back wall, two tables in the corners, and on
// the axis of the arch a narrow house. Down in it is a tea stall that is shut for tonight; up in it the window of the coin again, four panes, and one of them lit: somebody is at home.
// The way from the arrival pad to MAKE A WORLD, to the mirror and to the stairs stays open, and so does the view through the arch to the coin.
import { Frame, SHAPE } from './frame.js';
import { C } from './ground.js';

const FRONT = 314, WIDE = 12;                              // the first column of the house, and its width along the wall
const BEDS = { x0: 299, x1: 304, near: 3.5, far: 6.5 };    // near, far: metres from the axis to the middle of the first and the last row of cells
const WEST = -Math.PI / 2;

/** top: the height at which feet stand. x1, z0, z1: the back wall and its two ends. */
export function garden(w, top, { x1, z0, z1 }) {
  house(w, top);
  for (const s of [-1, 1]) bed(w, top, s);
  hedge(w, top, x1 - 1, z0 + 1, z1 - 1);
  corners(w, top);
}

function house(w, T) {
  const f = new Frame(w, FRONT, Math.floor(C) - WIDE / 2 + 1, 3), brick = f.cell('brick-brown'), stone = f.cell('limestone'), last = WIDE - 1;
  // the stall: goods behind glass, a dark wall behind them, and a door with a card (as in shops.js)
  f.box(0, T, 0, last, T + 5, 2, brick);
  f.box(0, T, 0, last, T, 0, f.cell('granite'));
  for (const u of [0, last]) f.box(u, T, 0, u, T + 5, 0, stone);
  f.box(1, T + 3, 0, last - 1, T + 5, 0, f.cell('paint-ink'));
  f.box(1, T, 1, 6, T + 2, 1, 0); f.box(1, T, 2, 6, T + 3, 2, f.cell('paint-plum'));
  f.box(1, T, 1, 6, T, 1, f.cell('plank-walnut'));
  f.box(1, T + 1, 0, 6, T + 2, 0, f.cell('glass', SHAPE.PANEL, 2));
  for (const u of [1, 3, 5, 6]) f.set(u, T + 3, 1, f.cell('lamp-warm', SHAPE.SLAB, 0, true));
  ['teapot', 'tea-tins', 'cups'].forEach((kind, i) => f.prop('hub:goods', 2 + i * 2, T + 1, 0.98, { scale: 1.2, data: { kind } }));
  f.box(8, T, 0, 9, T + 2, 0, f.cell('paint-ink'));
  f.prop('hub:door', 9, T, -0.01, { data: { color: '#1f6f6a', open: false, card: true } });
  f.box(1, T + 3, -1, 6, T + 3, -1, f.cell('awning-teal', SHAPE.SLOPE, 2));
  f.prop('hub:sign', WIDE / 2, T + 4.1, -0.02, { scale: 1.15, data: { text: 'DAWN TEA', look: 'board', color: '#241a38', back: '#ffe2b0', frame: '#38d6c4' } });
  f.box(0, T + 6, 0, last, T + 6, 0, f.cell('roof-slate', SHAPE.SLOPE, 2)); f.box(0, T + 6, 1, last, T + 6, 2, stone);
  // the window of the coin (coin.js), seven metres up, so that it stands over the arch
  f.box(1, T + 7, 1, last - 1, T + 16, 2, f.cell('brick-soot'));
  for (const u of [1, last - 1]) f.box(u, T + 7, 1, u, T + 16, 1, stone);
  f.box(1, T + 7, 1, last - 1, T + 7, 1, stone);
  const dim = f.cell('leaded-lit'), lit = f.cell('hub:coin-light');
  f.box(2, T + 8, 1, 4, T + 10, 1, dim); f.box(7, T + 8, 1, 9, T + 10, 1, lit);
  f.box(2, T + 12, 1, 4, T + 13, 1, dim); f.box(7, T + 12, 1, 9, T + 13, 1, dim);
  f.box(3, T + 14, 1, 4, T + 14, 1, dim); f.box(7, T + 14, 1, 8, T + 14, 1, dim);
  for (let k = 0; k < 5; k++) {                            // a gable that steps in from both sides, and a chimney
    f.box(1 + k, T + 17 + k, 1, last - 1 - k, T + 17 + k, 2, f.cell('roof-slate'));
    for (const u of [1 + k, last - 1 - k]) f.set(u, T + 17 + k, 1, stone);
  }
  f.box(9, T + 17, 2, 9, T + 22, 2, f.cell('brick-soot')); f.set(9, T + 23, 2, f.cell('kerb', SHAPE.SLAB));
}

/** s: -1 the bed in the north, 1 the one in the south. */
function bed(w, T, s) {
  const mid = C + 0.5, { x0, x1, near, far } = BEDS, za = Math.floor(mid + s * near), zb = Math.floor(mid + s * far), lo = Math.min(za, zb), hi = Math.max(za, zb), at = mid + s * (near + far) / 2;
  w.box(x0, T, lo, x1, T, hi, w.block('core:limestone'));
  w.box(x0 + 1, T, lo + 1, x1 - 1, T, hi - 1, w.block('core:grass-dusk'));
  const flowers = ['lavender', 'asters', 'daisies', 'lavender', 'nightbells', 'asters', 'lavender', 'daisies'];
  let i = 0;
  for (let x = x0 + 1; x < x1; x++) for (let z = lo + 1; z < hi; z++) w.set(x, T + 1, z, w.block(`core:${flowers[(i++ + (s > 0 ? 3 : 0)) % flowers.length]}`));
  w.prop('core:tree-cherry', x1 - 1.4, T + 1, at, { yaw: s + 2, scale: 0.8 });
  w.prop('core:bench', x0 - 0.6, T, at, { yaw: WEST, data: { color: s < 0 ? '#2f6f6d' : '#a5532f' } });
  for (const x of [x0 + 0.5, x1 + 0.5]) w.prop('core:lamp-low', x, T, mid + s * (near - 1));
}

/** Clipped green before the bare parapet, with a lantern on a stone every seven metres. It stops beside the house. */
function hedge(w, T, x, z0, z1) {
  const green = w.block('core:hedge'), stone = w.block('core:limestone'), lamp = w.block('core:lamp-warm', SHAPE.SLAB), house = WIDE / 2 + 1;
  for (let z = z0; z <= z1; z++) {
    if (Math.abs(z - C) < house) continue;
    const post = Math.round(Math.abs(z - C) - 0.5) % 7 === 0;
    w.box(x, T, z, x, T + 1, z, post ? stone : green);
    if (post) w.set(x, T + 2, z, lamp);
  }
}

/** Where one would sit with a cup, if the stall were open. */
function corners(w, T) {
  const mid = C + 0.5, p = (type, x, z, opts) => w.prop(type, x, T, z, opts);
  for (const s of [-1, 1]) {
    const x = 311.4, z = mid + s * 20.5;
    p('core:table', x, z, { data: { color: s < 0 ? '#f5ecdd' : '#ffd27a' } });
    p('core:chair', x, z - 1, { data: { color: '#38d6c4' } }); p('core:chair', x, z + 1, { yaw: Math.PI, data: { color: '#ff7a3d' } });
    p('core:lamp-globe', x + 1.6, z - s * 3.4, { yaw: Math.PI / 2 });
  }
  p('core:crate', FRONT - 0.6, mid + 7.2, { yaw: 0.15, scale: 0.9, data: { label: 'TEA' } }); p('core:planter', FRONT - 0.4, mid - 7.4, { yaw: WEST, data: { color: '#ff4f7b' } });
}
