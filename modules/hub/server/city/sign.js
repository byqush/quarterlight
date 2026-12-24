// The great sign of the city: two towers with a lit board between them, seen from the arrival pad left of the coin (PLOTS.SIGN), and the paper tape over a street.
// The south tower stands on the ground beside the hall in which the tape is printed; the north one grows out of the roof of the Tuppenny, whose back lies in the plot.
import { Frame, SHAPE, windowOf } from './frame.js';
import { C, G } from './ground.js';
import { PLOTS } from './plots.js';
import { SIGN } from '../../shared/defs/voice.js';

export const VERSION = 2;

const WIDE = 7;                          // cells of a tower along the front
const BOARD = G + 36;                    // the lower edge of the board: above the roofs between it and the terrace
const TOP = BOARD + SIGN.h + 2;          // the roof of the towers
const HALL = 10;                         // height of the printing hall
const ARCADE = { roof: G + 15, z: 240 }; // the Tuppenny (halls.js): its roof, and the last row of cells that belongs to it
const TAPES = [70, -70];                 // metres from the middle, on the south and on the north avenue
const TAPE_HALF = 8.5, TAPE_Y = G + 6.6;

/** Builds both towers and places the board (prop hub:sign-board). Called after the halls and before the houses. */
export function greatSign(w, plan, random) {
  const [x0, z0, x1, z1] = PLOTS.SIGN, f = new Frame(w, x1, z1, 1), W = z1 - z0 + 1, D = x1 - x0 + 1;            // the front looks to the terrace, u runs from the south to the north
  tower(f, random, 0, D, G);
  tower(f, random, W - WIDE, D, ARCADE.roof + 1);
  hall(f, random, z1 - ARCADE.z - 1, D);
  truss(f, W);
  f.prop('hub:sign-board', W / 2, BOARD, 0.6);
}

/** Dark brick with corners of light stone, a strip of windows up the front and a copper hat with a red lamp. */
function tower(f, random, u, D, foot) {
  const a = u, b = u + WIDE - 1, back = D - 4, wall = f.cell('brick-ink'), edge = f.cell('brick-brown'), stone = f.cell('limestone');
  f.box(a, foot, 0, b, TOP, back, wall);
  for (const [cu, cv] of [[a, 0], [b, 0], [a, back], [b, back]]) f.box(cu, foot, cv, cu, TOP, cv, edge);
  f.box(a, foot, 0, b, foot, back, f.cell('granite'));
  for (let y = foot + 3; y < TOP - 2; y += 4) {
    f.box(a + 2, y, 0, a + 4, y + 2, 0, f.cell(windowOf(random())));
    for (const v of [3, 8]) for (const side of [a, b]) f.box(side, y, v, side, y + 2, v + 1, f.cell(windowOf(random() + 0.15)));
    f.box(a + 3, y, back, a + 3, y + 2, back, f.cell(windowOf(random())));
  }
  for (const y of [foot + HALL + 1, BOARD - 3, TOP]) f.box(a, y, 0, b, y, back, stone);
  for (let k = 0; k < 4; k++) f.box(a + k, TOP + 1 + k, k, b - k, TOP + 1 + k, back - k, f.cell(k === 3 ? 'brass' : 'copper-old'));
  f.box(a + 3, TOP + 5, 5, a + 3, TOP + 9, 5, f.cell('iron', SHAPE.POST));
  f.set(a + 3, TOP + 10, 5, f.cell('hub:beacon', SHAPE.POST));
}

/** The printing hall: tall lit windows, a gate, and a saw-tooth roof with glass towards the evening. */
function hall(f, random, b, D) {
  const a = WIDE, W = a + b, y1 = G + HALL, mid = W >> 1;
  f.box(a, G, 1, b, y1, D - 2, f.cell('brick-brown'));
  f.box(a, G, 1, b, G, 1, f.cell('granite')); f.box(a, y1, 1, b, y1, 1, f.cell('limestone'));
  for (let u = a + 2; u + 3 <= b; u += 5) {
    if (Math.abs(u + 1.5 - mid) < 5) continue;
    const pane = f.cell(random() < 0.72 ? 'window-warm' : 'window-dark');
    f.box(u, G + 2, 1, u + 2, G + 7, 1, pane); f.box(u, G + 5, 1, u + 2, G + 5, 1, f.cell('limestone'));
    f.box(u, G + 2, D - 2, u + 2, G + 7, D - 2, f.cell(windowOf(random())));
  }
  f.box(mid - 4, G, 1, mid + 4, G + 6, 1, f.cell('limestone')); f.box(mid - 3, G, 1, mid + 3, G + 5, 1, f.cell('shutter'));
  f.box(mid - 3, G + 7, 0, mid + 3, G + 7, 0, f.cell('lamp-sodium', SHAPE.SLAB, 0, true));
  for (let u = a; u + 5 <= b; u += 6) { f.box(u, y1 + 1, 2, u, y1 + 3, D - 3, f.cell('window-cool')); for (let k = 0; k < 5; k++) f.box(u + 1 + k, y1 + 1, 2, u + 1 + k, y1 + 3 - Math.ceil(k * 0.6), D - 3, f.cell('roof-slate')); }
}

/** What the board hangs on: beams, braces and a footbridge with lamps under it. */
function truss(f, W) {
  const a = WIDE, b = W - WIDE - 1, steel = f.cell('steel-dark'), post = f.cell('iron', SHAPE.POST);
  for (const y of [BOARD - 1, BOARD + SIGN.h]) f.box(a, y, 1, b, y, 3, steel);
  for (let u = a; u <= b; u += 1) {
    const k = (u - a) % 16, y = BOARD + (k < 8 ? k : 15 - k) * 2;
    f.box(u, y, 3, u, y + 1, 3, steel);
    if (k === 0 || k === 8) f.box(u, BOARD, 3, u, BOARD + SIGN.h - 1, 3, post);
    if (k % 4 === 2) f.set(u, BOARD - 2, 1, f.cell('lamp-warm', SHAPE.SLAB, 0, true));
  }
  f.box(a, BOARD, 4, b, BOARD, 4, f.cell('grate')); f.box(a, BOARD - 1, 4, b, BOARD - 1, 4, steel);
}

/** Hangs the tapes (prop hub:tape). Called after the houses. */
export function tapes(w) {
  const mid = C + 0.5, post = w.block('core:iron', SHAPE.POST), foot = w.block('core:granite'), lamp = w.block('core:lamp-warm', SHAPE.POST);
  for (const s of TAPES) {
    const z = mid + s;
    for (const side of [-1, 1]) {
      const x = Math.floor(mid + side * TAPE_HALF), cz = Math.floor(z);
      w.set(x, G, cz, foot);
      w.box(x, G + 1, cz, x, G + 8, cz, post);
      w.set(x, G + 9, cz, lamp);
    }
    w.prop('hub:tape', mid, TAPE_Y, Math.floor(z) + 0.5, { data: { length: TAPE_HALF * 2 } });
  }
}
