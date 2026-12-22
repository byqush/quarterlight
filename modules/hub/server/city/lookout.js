// Where people arrive: a terrace sixteen metres above the plaza, on the axis of the coin, with a stair on either side.
import { SHAPE } from '../../../../shared/cells.js';
import { C, G } from './ground.js';

export const TOP = G + 16;
export const AREA = { x0: 276, x1: 320, z0: 158, z1: 225 };        // columns that belong to the terrace
const X0 = 282, Z0 = 170, Z1 = 213, X1 = 316;

export function lookout(w) {
  const b = (id, s = 0, r = 0, f = false) => w.block(`core:${id}`, s, r, f), wall = b('stone-brick'), dark = b('stone-brick-dark'), cap = b('kerb', SHAPE.SLAB);
  w.box(X0, G, Z0, X1, TOP - 2, Z1, wall);
  w.box(X0, TOP - 1, Z0, X1, TOP - 1, Z1, b('paving'));
  for (let x = X0; x <= X1; x++) for (let z = Z0; z <= Z1; z++) if ((x - X0) % 8 === 3 || (z - Z0) % 11 === 5) w.set(x, TOP - 1, z, b('terrazzo-rose'));
  for (let z = Z0; z <= Z1; z += 1) { w.set(X0, G, z, dark); w.set(X0 - 1, TOP - 1, z, b('kerb', SHAPE.SLAB, 0, true)); }
  // stairs up on both sides
  for (const [z0, z1, out] of [[162, 169, 161], [214, 221, 222]]) for (let i = 0; i < 16; i++) {
    const x = X0 + i;
    if (i) w.box(x, G, z0, x, G + i - 1, z1, wall);
    w.box(x, G + i, z0, x, G + i, z1, b('limestone', SHAPE.STAIRS, 1));
    w.box(x, G, out, x, G + i + 1, out, wall); w.set(x, G + i + 2, out, cap);
    if (i % 5 === 2) w.set(x, G + i + 2, out, b('lamp-warm', SHAPE.SLAB));
  }
  for (const [z0, z1] of [[161, 169], [214, 222]]) { w.box(X0 + 16, G, z0, X1, TOP - 2, z1, wall); w.box(X0 + 16, TOP - 1, z0, X1, TOP - 1, z1, b('paving')); }
  parapets(w, b, cap);
  board(w, b);
  // the terrace itself
  const p = (type, x, z, opts) => w.prop(type, x, TOP, z, opts), mid = C + 0.5, west = -Math.PI / 2;
  p('core:spawn-pad', X0 + 3.2, mid);
  p('core:telescope', X0 + 1.8, mid - 6, { yaw: -west }); p('core:telescope', X0 + 1.8, mid + 6, { yaw: -west });     // it looks where the visitor looks
  for (const s of [-1, 1]) {
    p('core:lamp-globe', X0 + 1.6, mid + s * 11, { yaw: Math.PI / 2 }); p('core:lamp-globe', X0 + 16, mid + s * 11, { yaw: Math.PI / 2 });
    p('core:bench', X0 + 5, mid + s * 15, { yaw: west }); p('core:planter', X0 + 1.7, mid + s * 14.5, { yaw: west, data: { color: s > 0 ? '#ff4f7b' : '#ffd27a' } });
    p('core:tree-cherry', X0 + 11, mid + s * 17.5, { yaw: s }); p('core:tree-cherry', X0 + 21, mid + s * 24, { yaw: 2 + s, scale: 1.1 });
    p('core:bush-flower', X0 + 13, mid + s * 18.6, { yaw: s * 2 });
  }
  p('core:notice-board', X0 + 10, mid - 12, { yaw: west + 0.5, data: { title: 'WELCOME', text: 'This is Overglass. Down there is the Glass, and that is Ida\'s coin.\nThe doors around it lead into worlds people built.' } });
  p('core:arch', X1 - 8, mid, { yaw: west, data: { text: 'OVERGLASS' } });
  p('core:fountain', X1 - 4.5, mid, { scale: 0.8 });
  w.spawn(X0 + 3.2, TOP + 0.2, mid, Math.PI / 2);
  w.mark('lookout', X0 + 3, TOP, mid, { yaw: Math.PI / 2 });
  w.mark('create-door', X0 + 24, TOP, mid - 13, { w: 6, h: 6, d: 4, yaw: west });
  w.mark('mirror', X0 + 24, TOP, mid + 13, { w: 5, h: 4, d: 3, yaw: west });
  w.mark('notice', X0 + 10, TOP, mid - 12, { yaw: west + 0.5 });
}

function parapets(w, b, cap) {
  const low = b('stone-brick');
  for (let z = Z0 + 2; z < Z1; z += 2) w.prop('core:fence', X0 + 0.3, TOP, z, { yaw: Math.PI / 2 });
  for (let x = X0 + 2; x < X0 + 15; x += 2) for (const z of [Z0 + 0.3, Z1 + 0.7]) w.prop('core:fence', x, TOP, z);
  for (const [x, z] of [[X0, Z0], [X0, Z1], [X0 + 15, Z0], [X0 + 15, Z1]]) { w.box(x, TOP, z, x, TOP + 1, z, low); w.set(x, TOP + 2, z, b('lamp-warm', SHAPE.SLAB)); }
  for (const z of [161, 222]) { w.box(X0 + 16, TOP, z, X1, TOP, z, low); w.box(X0 + 16, TOP + 1, z, X1, TOP + 1, z, cap); }
  w.box(X1, TOP, 161, X1, TOP, 222, low); w.box(X1, TOP + 1, 161, X1, TOP + 1, 222, cap);
}

/** The High Board: twenty-four metres of dark slate in the terrace wall, framed in brass and bulbs, facing the coin. */
function board(w, b) {
  const z0 = 180, z1 = 203;
  w.box(X0 - 1, G + 2, z0 - 1, X0 - 1, G + 13, z1 + 1, b('brass'));
  w.box(X0 - 1, G + 3, z0, X0 - 1, G + 12, z1, b('slate'));
  w.box(X0 - 1, G + 14, z0 - 1, X0 - 1, G + 14, z1 + 1, b('bulbs'));
  const { width } = w.text('IDA', 0, -40, 0, 0);                            // below the world, only to measure
  w.text('IDA', X0 - 1, G + 5, Math.round((z0 + z1 + 1 - width) / 2), b('chalk'), { dir: 3 });      // the name on the top line, as everywhere
  for (const [z, s] of [[174, 1], [209, -1]]) { w.box(X0, G, z - 2, X0 + 1, G + 5, z + 2, 0); w.box(X0 + 2, G, z - 2, X0 + 2, G + 5, z + 2, b('window-warm')); w.set(X0 + 1, G + 5, z, b('lamp-warm', SHAPE.SLAB, 0, true)); w.prop('core:bench', X0 + 1.3, G, z + 0.5, { yaw: -Math.PI / 2, data: { color: s > 0 ? '#2f6f6d' : '#a5532f' } }); }
  w.mark('board', X0 - 1, G + 3, C + 0.5, { w: 24, h: 10, d: 0, yaw: -Math.PI / 2 });
}
