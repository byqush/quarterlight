// The hall of the Repair Shop: a workshop somebody left for a minute, and that was years ago. One lamp over the one thing she was working on, dark between the
// things that glow by themselves, and a floor worn pale where she used to walk. The worn boards are the way: from the door to the bench, and on to the four memories.
// Nothing taller than a table stands between the arrival and the doorways. Owner: W13.3. Not served to browsers.
import { SHAPE } from '../../../../shared/cells.js';
import { X0 as X, FLOOR as F } from '../../shared/defs/memory.js';
import { TAPE } from '../../shared/defs/common.js';
import { EAST, NORTH, SOUTH, WEST, shell } from './walls.js';

const { SLAB, POST } = SHAPE;
const x0 = X + 53, z0 = 62, x1 = X + 74, z1 = 79, H = 6;

export function hall(w, b, label) {
  shell(w, [x0, z0, x1, z1], H, { floor: b('plank-ebony'), wall: b('plaster-dusk'), low: [b('plank-teal'), b('plank-teal'), b('plank-walnut')], ceiling: b('plank-ebony') });
  floor(w, b);
  for (let x = x0 + 2; x < x1; x += 5) w.box(x, F + H - 1, z0, x, F + H - 1, z1, b('plank-walnut', SLAB, 0, true));
  doorways(w, b);
  windowSouth(w, b);
  bench(w, label);
  west(w, label);
  east(w, label);
  south(w, label);
}

/** Dark boards, pale where she walked, and good parquet under the bench. */
function floor(w, b) {
  const worn = b('driftwood'), y = F - 1;
  w.box(x0, y, 63, x1, y, 66, worn);                                      // past the doorways
  w.box(X + 63, y, 67, X + 64, y, 67, worn);
  w.box(X + 58, y, 67, X + 59, y, 74, worn); w.box(X + 68, y, 67, X + 69, y, 78, worn);            // round the bench on both sides, and from the door
  w.box(X + 58, y, 74, X + 69, y, 75, worn);
  w.box(X + 57, y, 76, X + 59, y, 79, worn);                              // to the small door
  w.box(X + 60, y, 68, X + 67, y, 72, b('herringbone-dark'));
  w.box(X + 62, y, 77, X + 65, y, 78, b('carpet-night'));                 // a rug before the window
}

function doorways(w, b) {
  // the two walls towards the north are two cells thick, so that a doorway is a small passage and not a hole
  w.box(x0 - 1, F, 60, x1 + 1, F + H, 60, b('plank-ebony'));
  for (const x of [55, 70]) { w.box(X + x, F, 60, X + x + 2, F + 2, 61, 0); w.box(X + x, F - 1, 60, X + x + 2, F - 1, 61, b('brass')); }
  w.box(X + 62, F, 60, X + 65, F + 2, 61, 0);
  w.box(X + 51, F, 63, X + 52, F + 2, 65, 0); w.box(X + 51, F - 1, 63, X + 52, F - 1, 65, b('brass'));
  w.box(X + 75, F, 63, X + 76, F + 2, 65, 0); w.box(X + 75, F - 1, 63, X + 76, F - 1, 65, b('brass'));
  for (const [x, z, yaw] of [[56.5, 63.1, NORTH], [71.5, 63.1, NORTH], [54.1, 64.5, WEST], [73.9, 64.5, EAST]]) w.prop('hunt:mat', X + x, F, z, { yaw });
}

/** Four panes to the south, deep enough to sit in, and the backs of a few houses that have their lamps on. */
function windowSouth(w, b) {
  const a = X + 62, e = X + 65;
  w.box(a - 1, F - 1, 81, e + 1, F + 3, 81, b('plank-walnut'));
  w.box(a, F, 80, e, F + 2, 80, 0);
  w.box(a, F, 80, e, F, 80, b('plank-walnut', SLAB));
  w.box(a, F + 1, 81, e, F + 2, 81, b('glass'));
  const wall = b('brick-soot'), dark = b('window-dark'), roof = b('roof-slate', SLAB);
  // what stands close by on the right is the long pavilion of the pier: from here it is a house like the others
  w.box(X + 52, F - 6, 83, X + 52, F + 11, 118, wall);
  for (let z = 86, n = 0; z < 118; z += 3, n++) for (let y = F + 8, k = 0; y > F - 5; y -= 3, k++) w.box(X + 52, y, z, X + 52, y + 1, z, (n * 3 + k * 2) % 7 === 0 ? b('window-warm') : (n + k * 3) % 11 === 5 ? b('window-cool') : dark);
  for (const [x, z, wide, tall, lit] of [[44, 95, 9, 1, 1], [54, 98, 5, 3, 3], [60, 95, 5, 0, 0], [66, 98, 5, 2, 2], [72, 94, 9, 1, 4]]) {
    w.box(X + x, F - 6, z, X + x + wide - 1, F + tall, z + 3, wall);
    w.box(X + x, F + tall + 1, z, X + x + wide - 1, F + tall + 1, z + 3, roof);
    w.set(X + x + 1, F + tall + 1, z + 1, wall); w.set(X + x + 1, F + tall + 2, z + 1, b('brick-soot', POST));
    for (let i = 1, n = 0; i < wide - 1; i += 2, n++) for (let y = F + tall - 1; y > F - 5; y -= 2) w.set(X + x + i, y, z, (n * 2 + y + lit) % 3 === 0 ? b('window-warm') : (n + y * 3 + lit) % 7 === 0 ? b('window-cool') : dark);
  }
}

/** The one thing she was working on, and the lamp over it. */
function bench(w, label) {
  w.prop('hunt:workbench', X + 64, F, 69.6);
  w.prop('hunt:shade', X + 64, F + 2.75, 69.6);
  w.prop('hunt:beam', X + 64, F + 0.9, 69.6);
  w.prop('hunt:set', X + 64.05, F + 0.92, 69.5);
  w.prop('hunt:kettle', X + 66.4, F + 0.92, 69.45, { yaw: 0.5 });
  label('HAMMER', X + 61.95, F + 0.62, 70.07, 0, 0.13); label('OTHER HAMMER (PERSUASIVE)', X + 63.1, F + 0.62, 70.07, 0, 0.13); label('NEEDS A MINUTE TO WARM UP', X + 64.75, F + 0.62, 70.07, 0, 0.13); label('KETTLE, MOSTLY', X + 66.3, F + 0.62, 70.07, 0, 0.13);
  w.prop('hunt:stool', X + 65.4, F, 71.2); w.prop('hunt:stool', X + 62.6, F, 71.4, { yaw: 1 });
}

/** West: what she needs, and two cabinets with their backs open, one of them lying down. */
function west(w, label) {
  for (const [z, words] of [[70, 'FUSES'], [73.2, 'MORE FUSES'], [76.4, 'NOT FUSES']]) { w.prop('hunt:drawers', X + 53, F, z, { yaw: WEST }); label(words, X + 53.05, F + 2.5, z, WEST, 0.24); }
  w.prop('hunt:ladder', X + 53.36, F, 71.6, { yaw: WEST });
  w.prop('hunt:sorting', X + 56.9, F, 70, { yaw: WEST });
  w.prop('hunt:cabinet', X + 56.5, F, 75.1, { yaw: -1.15, data: { color: '#2c5348', name: 'PICKET', open: true } }); label('PATIENT. DO NOT WAKE.', X + 53.05, F + 2.95, 76.4, WEST, 0.24, TAPE.rose);
  w.prop('hunt:patient', X + 60.9, F, 73.1, { yaw: 1.25 });
  w.prop('hunt:trolley', X + 55.2, F, 72.6, { yaw: 1.4 });
}

/** East: what others brought, and a sign that waits for its last letter. */
function east(w, label) {
  w.prop('hunt:odds', X + 75, F, 70, { yaw: EAST }); label('WORKS IF YOU ARE NICE TO IT', X + 74.95, F + 2.5, 70, EAST, 0.2);
  w.prop('hunt:tools', X + 75, F + 1, 73.4, { yaw: EAST, data: { board: '#3b7672' } }); label('PUT IT BACK', X + 74.95, F + 2.7, 73.4, EAST, 0.2, TAPE.rose);
  w.prop('core:crate', X + 73.9, F, 73.1, { yaw: 0.1, scale: 0.8, data: { label: 'SCREWS' } });
  w.prop('core:crate', X + 73.8, F, 74.1, { yaw: -0.15, scale: 0.7, data: { label: 'STRAY' } });
  w.prop('hunt:washer', X + 73.9, F, 76.6, { yaw: EAST, data: { phase: 2.1 } }); label('NOT MINE. STILL FIXED IT.', X + 74.95, F + 2.1, 76.6, EAST, 0.2);
  w.prop('hunt:next-sign', X + 72.1, F, 70.9, { yaw: -0.6 });
  w.prop('hunt:trolley', X + 67.3, F, 72.9, { yaw: 0.5 });
  w.prop('core:crate', X + 71.9, F, 76.3, { yaw: 0.35, data: { label: 'SCREWS' } });
  w.prop('hunt:folding-table', X + 72.3, F, 69.2, { yaw: 1.3, data: { color: '#a87b4b' } });
  w.prop('hunt:kettle', X + 72.2, F + 0.78, 69, { yaw: 2.4 });
  w.prop('hunt:sheet', X + 73.9, F, 78.9, { yaw: -2.4 });
}

/** South: the way out, the way on, and the window between them. */
function south(w, label) {
  w.prop('core:portal', X + 69.4, F, 79.1, { yaw: SOUTH, scale: 0.92, data: { world: 'overglass', accent: '#38d6c4' } });
  w.prop('hunt:pegs', X + 72.2, F + 1.05, 79.98, { yaw: SOUTH });
  w.prop('hunt:small-door', X + 58, F, 80, { yaw: SOUTH }); label('NOT FINISHED', X + 58, F + 2.42, 79.95, SOUTH, 0.22);
  w.prop('core:lamp-wall', X + 56.6, F + 2, 80, { yaw: SOUTH });
  w.prop('core:barrel', X + 54, F, 79, { data: { color: '#2f6f6d' } }); label('RAIN, FROM THE ROOF', X + 54, F + 1.3, 79.95, SOUTH, 0.13);
  w.prop('hunt:window-seat', X + 64, F, 80.42, { yaw: SOUTH });
  w.prop('core:crate', X + 60.3, F, 78.9, { yaw: 0.12, data: { label: 'LAST WINTER' } }); w.prop('core:crate', X + 60.35, F + 1, 78.95, { yaw: -0.2, scale: 0.7, data: { label: 'STRAY' } });
  label('BACK IN A MINUTE', X + 64, F + 3.3, 79.95, SOUTH, 0.42, TAPE.teal); label('SOFTER THAN IT LOOKS', X + 64, F + 0.18, 79.97, SOUTH, 0.13);

  // north, between the doorways
  w.prop('core:lamp-wall', X + 60.5, F + 3, 62, { yaw: NORTH }); w.prop('core:lamp-wall', X + 67.5, F + 3, 62, { yaw: NORTH });
  label('MEMORIES. WIPE YOUR FEET.', X + 64, F + 4.9, 62.05, NORTH, 0.42, TAPE.teal);
  w.prop('hunt:shutter', X + 64, F, 62.02);
}
