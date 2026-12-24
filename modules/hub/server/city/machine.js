// Underglass: the hollow below the pane with the machine that runs everything. Bright brass and amber light above, dark depths below.
import { SHAPE } from '../../../../shared/cells.js';
import { C, G, GLASS } from './ground.js';

export const VERSION = 2;
const FLOOR = 12;                       // feet stand here at the bottom
const WALK = 28;                        // and here on the ring of gratings
const DOOR = { z0: 208, z1: 210 };      // the service tunnel, its other end is a small door behind the terrace

/** Angle of a gear so that its teeth fall into the gaps of the gear that drives it. phi points from the driver to it. */
function mesh(driver, teeth, phi) {
  const a = Math.PI * 2 / driver.teeth, b = Math.PI * 2 / teeth;
  return wrap(phi + Math.PI - b * (0.5 - (phi - driver.offset) / a));
}
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

function gears(w) {
  const put = (g, y) => { w.prop('hub:gear', g.x, y, g.z, { scale: g.teeth / 10, data: { teeth: g.teeth, speed: g.speed, color: g.color, offset: g.offset } }); return g; };
  const next = (from, teeth, phi, color, y) => {
    const d = (from.teeth + teeth) / 10 * 3.72;                                     // the pitch circles touch
    return put({ x: from.x + Math.cos(phi) * d, z: from.z - Math.sin(phi) * d, teeth, speed: -from.speed * from.teeth / teeth, color, offset: mesh(from, teeth, phi) }, y);
  };
  const main = put({ x: C + 0.5, z: C + 0.5, teeth: 28, speed: 0.12, color: '#d9a552', offset: 0 }, 34);
  next(main, 16, 0.55, '#c8743f', 34);
  const west = next(main, 20, 2.5, '#c8743f', 34);
  next(west, 10, 1.1, '#cfd4da', 34);
  next(main, 14, 4.3, '#cfd4da', 34);
  const low = put({ x: C + 0.5, z: C + 0.5, teeth: 20, speed: -0.2, color: '#8d93a3', offset: 0 }, 22);
  next(low, 24, 5.6, '#d9a552', 22);
  next(low, 18, 2.1, '#c8743f', 22);
  for (const [a, teeth, y] of [[0.2, 24, 13], [1.9, 18, 14], [3.6, 26, 13], [5, 16, 15]]) {            // standing wheels along the wall
    const r = 25.4, x = C + 0.5 + Math.cos(a) * r, z = C + 0.5 + Math.sin(a) * r;
    w.prop('hub:gear', x, y, z, { yaw: -a + Math.PI / 2, scale: teeth / 10, data: { teeth, speed: teeth > 20 ? 0.1 : -0.16, color: '#8d93a3', upright: true } });
  }
}

export function machine(w) {
  const b = (id, shape = 0, rot = 0, flip = false) => w.block(id.includes(':') ? id : `core:${id}`, shape, rot, flip);
  // Two quiet plates and a brass band on every eighth row. Only every sixth bay is awake: a screen or a vent, so that the hollow is dark and the wheels are what shines.
  const wall = { panel: b('steel-dark'), seam: b('machine-panel'), vent: b('machine-vent'), amber: b('screen-amber'), wire: b('circuit-ink'), brass: b('grate-brass'), floor: b('steel-dark') };
  const n = Math.ceil(GLASS + 2);
  for (let z = Math.floor(C) - n; z <= C + n; z++) for (let x = Math.floor(C) - n; x <= C + n; x++) {
    const r = Math.hypot(x - C, z - C);
    if (r >= GLASS + 1.6) continue;
    if (r < GLASS) {
      w.box(x, FLOOR, z, x, G - 2, z, 0);
      w.set(x, FLOOR - 1, z, r > 24 ? wall.floor : r > 23 ? wall.brass : b('tread'));
      continue;
    }
    const a = (Math.atan2(z - C, x - C) + Math.PI) / (Math.PI * 2) * 48, cellA = Math.floor(a), rib = a - cellA < 0.2;
    for (let y = FLOOR - 1; y < G - 1; y++) {
      const row = Math.floor((y - FLOOR) / 4), awake = cellA % 6 === 2 && y % 4 < 2 && !rib;
      w.set(x, y, z, (y - FLOOR) % 8 === 7 ? wall.brass : awake ? [wall.vent, wall.amber, wall.wire][(cellA + row) % 3] : rib ? wall.seam : wall.panel);
    }
  }
  // beams that carry the pane, and the spine under the coin
  const beam = b('steel-dark'), lamp = b('lamp-warm', SHAPE.SLAB, 0, true);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8; w.line([C + Math.cos(a) * 5, G - 2, C + Math.sin(a) * 5], [C + Math.cos(a) * GLASS, G - 2, C + Math.sin(a) * GLASS], 0, beam); for (const r of [9, 15, 21, 27]) w.set(Math.round(C + Math.cos(a) * r), G - 3, Math.round(C + Math.sin(a) * r), lamp); }
  w.cylinder(C, FLOOR, C, 3, G - 1 - FLOOR, b('steel-dark'));
  w.box(191, FLOOR + 6, 191, 192, G - 4, 192, b('lamp-warm'));                  // unseen: the great wheels around the spine take their light from its middle
  w.cylinder(C, G - 2, C, 5, 1, b('brass'));
  for (let y = FLOOR; y < G - 3; y++) if (y % 6 < 2) w.cylinder(C, y, C, 3.6, 1, b(y % 12 < 6 ? 'machine-core' : 'machine-coil'), { hollow: 1.2 });
  w.cylinder(C, FLOOR, C, 6, 1, b('brass')); w.cylinder(C, FLOOR + 1, C, 4.6, 1, b('steel'));

  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, r = i % 2 ? 11 : 21; w.set(Math.round(C + Math.cos(a) * r), FLOOR - 1, Math.round(C + Math.sin(a) * r), b(i % 4 < 2 ? 'lamp-sodium' : 'lamp-warm')); }
  gears(w);
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2 + 0.3;
    w.prop('hub:piston', C + 0.5 + Math.cos(a) * 17, FLOOR, C + 0.5 + Math.sin(a) * 17, { yaw: -a, scale: 1.5, data: { beat: 3.2, offset: (i * 0.3) % 1, color: i % 2 ? '#c8743f' : '#d9a552' } });
  }
  belts(w, b);
  tubes(w, b);
  walkway(w, b);
  hatch(w, b);
  w.mark('underglass', C + 20, WALK, (DOOR.z0 + DOOR.z1 + 1) / 2);
}

/** The way on into Underglass, a few steps from the foot of the rungs, and a lit line on the floor that leads there. */
function hatch(w, b) {
  const x = 186, z = 171;
  w.box(x - 2, FLOOR - 1, z - 2, x + 2, FLOOR - 1, z + 2, b('hazard'));
  w.box(x - 1, FLOOR - 1, z - 1, x + 1, FLOOR - 1, z + 1, b('brass'));
  for (let i = x + 3; i <= 192; i += 2) w.set(i, FLOOR - 1, 169, b('neon-ember'));
  w.box(x - 1, FLOOR, z - 1, x + 1, FLOOR + 3, z + 1, 0);
  w.prop('hub:hatch', x + 0.5, FLOOR, z + 0.5, { yaw: Math.PI / 2 });
  w.prop('hub:sign', x + 0.5, FLOOR + 2.6, z - 1.2, { data: { text: 'UNDERGLASS', look: 'neon', color: '#ff7a3d', back: '#1b1430', frame: '#ffd27a' } });
  for (const s of [-2, 2]) w.box(x + s, FLOOR, z - 2, x + s, FLOOR + 3, z - 2, b('iron', SHAPE.POST));
  w.box(x - 2, FLOOR + 3, z - 2, x + 2, FLOOR + 3, z - 2, b('steel-dark'));
}

/** Two belts carry what people lost through the machine. */
function belts(w, b) {
  const floor = b('steel-dark', SHAPE.SLAB);
  for (const [z, y, rot] of [[176, 18, 1], [208, 18, 3]]) for (let x = 164; x <= 219; x++) {
    if (Math.hypot(x - C, z - C) > GLASS - 1) continue;
    for (let k = 0; k < 2; k++) { w.set(x, y, z + k, b('conveyor', 0, rot)); w.set(x, y - 1, z + k, floor); }
    if (x % 9 === 0) w.box(x, FLOOR, z, x, y - 2, z + 1, b('iron', SHAPE.POST));
  }
  for (const [x, z, label] of [[180, 177, 'LOST'], [201, 177, 'FOUND'], [186, 209, 'MISC'], [206, 209, '1 GLOVE']]) w.prop('core:crate', x, 19, z, { yaw: x * 0.7, data: { label } });
  for (const [x, z] of [[190, 176], [196, 208], [178, 208]]) w.cylinder(x, 19, z + 0.5, 1.2, 1, b('hub:coin-relief', SHAPE.SLAB));
}

/** Glowing tubes from the floor to the pane: teal for what goes up, amber for what comes down. */
function tubes(w, b) {
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2 + 0.12, x = C + Math.cos(a) * 28.4, z = C + Math.sin(a) * 28.4, c = b(i % 3 ? 'neon-amber' : 'neon-teal', SHAPE.POST);
    w.box(Math.round(x), FLOOR, Math.round(z), Math.round(x), G - 3, Math.round(z), c);
  }
  for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; w.set(Math.round(C + Math.cos(a) * 29), G - 2, Math.round(C + Math.sin(a) * 29), b('lamp-sodium', SHAPE.SLAB, 0, true)); }
}

function walkway(w, b) {
  const grate = b('grate'), rail = b('iron', SHAPE.POST);
  for (let z = Math.floor(C) - 30; z <= C + 30; z++) for (let x = Math.floor(C) - 30; x <= C + 30; x++) {
    const r = Math.hypot(x - C, z - C);
    if (r > 25 && r < GLASS && w.get(x, WALK - 1, z) === 0) w.set(x, WALK - 1, z, grate);
    if (r > 25 && r < 25.9 && w.get(x, WALK, z) === 0) w.set(x, WALK, z, rail);
  }
  w.box(191, FLOOR, 166, 192, WALK - 1, 166, b('steel-dark'));
  w.box(191, FLOOR, 167, 192, WALK - 1, 167, b('rungs'));                  // climb it from the middle and step forward onto the gratings
  w.box(191, WALK, 165, 192, WALK, 167, 0);
  // the service tunnel: from the walkway below promenade, street and terrace to the alley behind the terrace
  const { z0, z1 } = DOOR, UP = 305;
  w.box(214, WALK - 1, z0 - 1, UP - 1, WALK + 4, z1 + 1, b('brick-soot'));
  w.box(214, WALK, z0, UP - 1, WALK + 3, z1, 0);
  w.box(214, WALK - 1, z0, UP - 1, WALK - 1, z1, b('tread'));
  for (let x = 224; x < UP; x += 9) w.box(x, WALK + 3, z0 + 1, x, WALK + 3, z0 + 1, b('lamp-old', SHAPE.SLAB, 0, true));
  for (let z = z0 - 1; z <= z1 + 1; z++) for (let x = 212; x < 220; x++) if (Math.hypot(x - C, z - C) < GLASS && w.get(x, WALK, z)) w.box(x, WALK, z, x, WALK + 4, z, 0);
  for (let i = 0; i < 12; i++) {
    const x = UP + i;
    w.box(x, WALK + i - 1, z0 - 1, x, WALK + i + 5, z1 + 1, b('brick-soot'));
    w.box(x, WALK + i, z0, x, WALK + i + 4, z1, 0);
    w.box(x, WALK + i, z0, x, WALK + i, z1, b('stone-brick-dark', SHAPE.STAIRS, 1));
  }
  w.set(UP + 11, G + 3, z0 + 1, b('lamp-old', SHAPE.SLAB, 0, true));
}
