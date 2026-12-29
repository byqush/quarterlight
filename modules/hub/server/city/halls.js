// The big houses of the city. Each is a real building with a lit foyer; at its back wall, on the mark, stands the door to the place it is
// named after. The marks (docs/SQUADS.md) carry { w, h, d, yaw }: the free space around them and the way a prop has to look to face visitors.
import { Frame, SHAPE } from './frame.js';
import { G } from './ground.js';

export const VERSION = 4;

const facing = dir => dir * Math.PI / 2;

/** Puts a mark in terms of the house; turned is true for things that look into the house. */
const mark = (f, name, u, v, data, turned) => f.mark(name, u, v, data, turned);

/** The name over the door. All names of the city are drawn with one call, see hub:sign. */
const name = (f, u, y, v, scale, data) => f.prop('hub:sign', u, y, v, { scale, data });

/** Four walls, a floor, a roof and a doorway in the middle of the front. Everything is counted from the front left corner. */
function shell(f, { w, d, h, wall, base, floor, ceiling, roof, door = 6, doorHeight = 5 }) {
  f.box(0, G, 0, w - 1, G + h, d - 1, f.cell(wall));
  f.box(1, G, 1, w - 2, G + h - 1, d - 2, 0);
  f.box(1, G - 1, 0, w - 2, G - 1, d - 2, f.cell(floor));
  f.box(1, G + h - 1, 1, w - 2, G + h - 1, d - 2, f.cell(ceiling));
  f.box(0, G + h, 0, w - 1, G + h, d - 1, f.cell(roof));
  for (const v of [0, d - 1]) f.box(0, G, v, w - 1, G, v, f.cell(base));
  for (const u of [0, w - 1]) f.box(u, G, 0, u, G, d - 1, f.cell(base));
  const u0 = (w - door) >> 1;
  f.box(u0, G, 0, u0 + door - 1, G + doorHeight - 1, 0, 0);
  return u0;
}

/** A niche with a drawn curtain: the back wall in which the way to another world stands. */
function stage(f, w, d, h, cloth, bulbs) {
  const mid = w >> 1, half = 4;
  f.box(mid - half, G, d - 2, mid + half - 1, G + h, d - 2, f.cell(cloth));
  for (const u of [mid - half - 1, mid + half]) f.box(u, G, d - 3, u, G + h, d - 2, f.cell(bulbs));
  f.box(mid - half - 1, G + h + 1, d - 3, mid + half, G + h + 1, d - 2, f.cell(bulbs));
}

/**
 * The foyer of a big house: smaller than the house, so that the door at its end fills the view. The rest of the house is solid, which nobody sees and which costs nothing.
 * wide: metres from wall to wall, high: to the ceiling, deep: down to the row of the wall in which the door stands. Returns the first and the last free column.
 */
function foyer(f, { w, d, h }, { wide, high, deep, wall, base, ceiling }) {
  const a = (w - wide) >> 1, b = a + wide - 1;
  f.box(1, G, 1, w - 2, G + h - 1, d - 2, f.cell('concrete-dark'));
  f.box(a - 1, G, 1, b + 1, G + high - 1, deep, f.cell(wall));
  f.box(a - 1, G, 1, b + 1, G, deep, f.cell(base));
  f.box(a, G + high, 1, b, G + high, deep, f.cell(ceiling));
  f.box(a, G, 1, b, G + high - 1, deep - 1, 0);
  return [a, b];
}

/** A curtain in the back wall, and around it arches that step out towards whoever comes in, each a little larger than the one behind it. */
function proscenium(f, w, deep, high, cloth, arches) {
  const mid = w >> 1;
  f.box(mid - 3, G, deep, mid + 2, G + high - 1, deep, f.cell(cloth));
  arches.forEach(([id, shape], i) => {
    const half = 3 + i, v = deep - 1 - i, c = f.cell(id, shape ?? 0);
    for (const u of [mid - half - 1, mid + half]) f.box(u, G, v, u, G + high - 1, v, c);
    if (i) f.box(mid - half, G + high - 1, v, mid + half - 1, G + high - 1, v, c);
  });
}

/** What lies behind the glass beside the door: a prize on a plinth under a lamp, larger than anybody could carry home. */
function prize(f, [a, b], kind, scale) {
  f.box(a, G + 1, 1, b, G + 4, 2, 0);
  f.box(a, G + 1, 3, b, G + 4, 3, f.cell('velvet-red'));
  for (let u = a; u <= b; u++) f.set(u, G + 4, 1, f.cell('lamp-warm', SHAPE.SLAB, 0, true));
  f.prop('hub:goods', (a + b + 1) / 2, G + 1, 1.7, { scale, data: { kind } });
}

/** The Tuppenny: an arcade palace with a curved crown and bulbs around everything. Inside, two rows of lit machines lead to the door of the hall. */
export function tuppenny(w, plan, { x, z, dir }) {
  const W = 28, D = 26, H = 15, DEEP = 14, HIGH = 7, f = new Frame(w, x, z, dir), u0 = shell(f, { w: W, d: D, h: H, wall: 'plaster-dusk', base: 'marble-black', floor: 'carpet-arcade', ceiling: 'velvet-ink', roof: 'roof-plum', door: 8 });
  const [a, b] = foyer(f, { w: W, d: D, h: H }, { wide: 16, high: HIGH, deep: DEEP, wall: 'fans-night', base: 'marble-black', ceiling: 'velvet-ink' });
  f.box(0, G + H + 1, 0, W - 1, G + H + 1, 0, f.cell('brass', SHAPE.SLAB));
  for (let u = 2; u < W - 2; u++) {                                         // stepped crown
    const k = Math.round(6 * Math.sqrt(Math.max(0, 1 - ((u - W / 2 + 0.5) / (W / 2 - 1.5)) ** 2)));
    f.box(u, G + H + 1, 0, u, G + H + k, 1, f.cell('paint-rose'));
    f.set(u, G + H + k + 1, 0, f.cell('bulbs-chase', SHAPE.SLAB)); f.set(u, G + H + k + 1, 1, f.cell('bulbs-chase', SHAPE.SLAB));
  }
  for (const u of [1, 6, W - 7, W - 2]) { f.box(u, G + 1, -1, u, G + H, -1, f.cell('enamel-rose', SHAPE.POST)); f.box(u, G + 7, -1, u, G + H - 1, -1, f.cell('bulbs')); }
  for (const [i, [p, q]] of [[2, 4], [W - 5, W - 3]].entries()) {
    prize(f, [p, q], ['pinball-table', 'steel-balls'][i], 2);
    f.box(p, G + 8, 1, q, G + 13, 2, 0); f.box(p, G + 8, 3, q, G + 13, 3, f.cell('fans-red')); f.box(p, G + 8, 2, q, G + 8, 2, f.cell('lamp-warm', SHAPE.SLAB));
    f.box(p, G + 1, 0, q, G + 4, 0, f.cell('glass')); f.box(p, G + 8, 0, q, G + 13, 0, f.cell('glass-amber'));
  }
  f.box(u0 - 1, G + 5, -3, u0 + 8, G + 5, -1, f.cell('enamel-ink')); f.box(u0 - 1, G + 6, -3, u0 + 8, G + 6, -3, f.cell('bulbs-chase'));
  for (let u = u0; u < u0 + 8; u += 2) f.set(u, G + 5, -2, f.cell('lamp-warm'));
  name(f, W / 2, G + 8, -0.02, 3.2, { text: 'THE TUPPENNY', look: 'board', color: '#241a38', back: '#ffd27a', frame: '#ff4f7b' });
  f.w.prop('core:flag', ...at(f, 1.5, 1.5, G + H + 1)); f.w.prop('core:flag', ...at(f, W - 1.5, 1.5, G + H + 1));
  // two lines of bulbs along the ceiling run to the door, a tube over each row of machines
  for (const u of [a + 3, b - 3]) f.box(u, G + HIGH - 1, 1, u, G + HIGH - 1, DEEP - 3, f.cell('bulbs-chase', SHAPE.SLAB, 0, true));
  f.box(a, G + 4, 1, a, G + 4, DEEP - 3, f.cell('neon-rose', SHAPE.SLAB)); f.box(b, G + 4, 1, b, G + 4, DEEP - 3, f.cell('neon-teal', SHAPE.SLAB));
  proscenium(f, W, DEEP, HIGH, 'velvet-red', [['bulbs'], ['velvet-red'], ['bulbs-chase']]);
  for (let i = 0; i < FOYER_CABINETS; i++) { const left = i % 2 === 0; f.mark('foyer-cabinet', left ? a + 0.7 : b + 0.3, 2.6 + (i >> 1) * 2.7, { w: 1, h: 2.2, d: 2, yaw: facing(dir) + (left ? 1 : -1) * Math.PI / 2 }); }
  mark(f, 'arcade', W / 2, 6, { w: 8, h: HIGH - 1, d: 8 });
  mark(f, 'arcade-door', W / 2, DEEP - 1.5, { w: 6, h: HIGH - 1, d: 3 });
  for (const u of [3.5, W - 3.5, W - 8]) mark(f, 'arcade-front', u, -1.9, { w: 2, h: 3, d: 1.6 });
}
/** Machines that stand in the foyer, three on each side; server/rooms.js puts them there. */
export const FOYER_CABINETS = 6;

const at = (f, u, v, y) => { const cx = f.x + 0.5 - f.rx * 0.5 - f.vx * 0.5, cz = f.z + 0.5 - f.rz * 0.5 - f.vz * 0.5; return [cx + f.rx * u + f.vx * v, y, cz + f.rz * u + f.vz * v]; };

/** The Float: a low dark club under a big glowing ball of glass that hangs a hand's breadth above its roof. Inside a ticket desk, and frames of light that beat with what goes on behind the door. */
export function float(w, plan, { x, z, dir }) {
  const W = 26, D = 26, H = 9, DEEP = 13, HIGH = 6, f = new Frame(w, x, z, dir), wall = facing(1);
  shell(f, { w: W, d: D, h: H, wall: 'paint-ink', base: 'steel-dark', floor: 'terrazzo-night', ceiling: 'paint-ink', roof: 'concrete-dark', door: 6, doorHeight: 4 });
  const [a, b] = foyer(f, { w: W, d: D, h: H }, { wide: 14, high: HIGH, deep: DEEP, wall: 'velvet-ink', base: 'steel-dark', ceiling: 'paint-ink' });
  for (let i = 0; i < 3; i++) f.box(0, G + 2 + i * 3, -1, W - 1, G + 2 + i * 3, -1, f.cell(['neon-teal', 'neon-sky', 'neon-rose'][i], SHAPE.SLAB));
  f.box(9, G, -1, 16, G + 6, -1, 0);
  f.box(9, G + 4, -2, 16, G + 4, -1, f.cell('chrome'));
  name(f, W / 2, G + 5.1, -0.02, 1.75, { text: 'THE FLOAT', look: 'neon', color: '#38d6c4', back: '#141726', frame: '#38d6c4' });
  const [gx, , gz] = at(f, W / 2 - 0.5, D / 2 - 0.5, 0);
  w.sphere(gx, G + H + 9, gz, 7, f.cell('glass-teal'), { hollow: 1 });
  w.sphere(gx, G + H + 9, gz, 3.4, f.cell('neon-teal'));
  for (const [du, dv] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) { const [ax, , az] = at(f, W / 2 - 0.5 + du, D / 2 - 0.5 + dv, 0); w.line([ax, G + H + 1, az], [ax + (gx - ax) * 0.4, G + H + 5, az + (gz - az) * 0.4], 0, f.cell('chrome')); }
  f.box(10, G - 1, 2, 15, G - 1, DEEP - 3, f.cell('glass-smoke'));                                      // light under glass, a path to the door
  for (let u = 10; u < 16; u++) for (let v = 2; v < DEEP - 2; v++) f.set(u, G - 2, v, f.cell((u + v) % 6 === 0 ? 'neon-teal' : (u - v + 60) % 6 === 0 ? 'neon-rose' : 'paint-ink'));
  // the ticket desk, left: a lit hatch in the wall, a counter with the till, and the price
  f.box(a, G, 3, a, G, 7, f.cell('chrome')); f.box(a - 1, G + 1, 3, a - 1, G + 2, 7, f.cell('glass-violet')); f.box(a - 2, G + 1, 3, a - 2, G + 2, 7, f.cell('neon-violet'));
  f.prop('hub:goods', a + 0.5, G + 1, 4.2, { yaw: wall, data: { kind: 'till' } }); f.prop('hub:goods', a + 0.5, G + 1, 6, { yaw: wall, data: { kind: 'tickets' } });
  f.prop('hub:sign', a + 0.02, G + 3.3, 5.5, { yaw: wall, scale: 0.95, data: { text: 'TICKETS: ONE SMILE', inside: true, look: 'board', color: '#241a38', back: '#ffd27a', frame: '#38d6c4' } });
  // the bench of the tired, right
  for (const v of [3.4, 4.6, 5.8, 7]) f.prop('core:chair', b + 0.5, G, v, { yaw: -wall, data: { color: '#ff4f7b' } });
  f.prop('hub:sign', b + 0.98, G + 2.4, 5.2, { yaw: -wall, scale: 0.95, data: { text: 'MIND THE CEILING', inside: true, look: 'neon', color: '#ff4f7b', back: '#141726', frame: '#6aa8ff' } });
  for (const u of [a + 1, b - 1]) f.set(u, G + HIGH - 1, 5, f.cell('lamp-rose', SHAPE.SLAB, 0, true));
  proscenium(f, W, DEEP, HIGH, 'velvet-ink', [['neon-teal']]);
  for (const [i, v] of [DEEP - 3, DEEP - 5.4, DEEP - 7.8].entries()) f.prop('hub:goods', W / 2, G, v, { scale: 1 + i * 0.09, data: { kind: 'beat-frame' } });
  mark(f, 'club', W / 2, 6, { w: 8, h: HIGH - 1, d: 7 });
  mark(f, 'club-door', W / 2, DEEP - 1.5, { w: 6, h: HIGH - 1, d: 3 });
}

/** The Breakers: the gate of the breaker yard, an open pit with stands and scrap towers under floodlights. */
export function breakers(w, plan, { x, z, dir }) {
  const W = 46, D = 42, f = new Frame(w, x, z, dir), mid = W / 2;
  f.box(0, G, 0, W - 1, G + 7, D - 1, f.cell('corrugated-rust'));
  f.box(1, G, 1, W - 2, G + 7, D - 2, 0);
  f.box(1, G - 1, 1, W - 2, G - 1, D - 2, f.cell('sand-red'));
  f.box(0, G + 8, 0, W - 1, G + 8, D - 1, 0);
  for (let u = 0; u < W; u += 5) for (const v of [0, D - 1]) f.box(u, G, v, u, G + 9, v, f.cell('steel-dark'));
  for (let i = 0; i < 5; i++) {                                              // stands on three sides, a storey of steps
    const c = f.cell(i % 2 ? 'plate-ash' : 'concrete'), y = G + i;
    f.box(1, y, 1 + 8, 5 - i, y, D - 2, c); f.box(W - 6 + i, y, 1 + 8, W - 2, y, D - 2, c); f.box(1, y, D - 6 + i, W - 2, y, D - 2, c);
  }
  f.box(6, G, 9, 6, G, D - 7, f.cell('barrier')); f.box(W - 7, G, 9, W - 7, G, D - 7, f.cell('barrier')); f.box(6, G, D - 7, W - 7, G, D - 7, f.cell('barrier'));
  f.box(mid - 5, G, D - 7, mid + 4, G + 4, D - 2, 0);
  f.box(mid - 5, G + 5, D - 7, mid + 4, G + 5, D - 2, f.cell('steel-dark')); f.box(mid - 5, G, D - 1, mid + 4, G + 8, D - 1, f.cell('steel-dark'));
  f.box(mid - 5, G + 4, D - 7, mid + 4, G + 4, D - 7, f.cell('hazard'));
  for (const u of [mid - 4, mid + 3]) f.set(u, G + 4, D - 4, f.cell('lamp-sodium', SHAPE.SLAB, 0, true));
  for (let v = 12; v < D - 8; v += 7) for (const u of [6, W - 7]) f.set(u, G + 1, v, f.cell('lamp-sodium', SHAPE.SLAB));
  // the gate: two towers of pressed scrap with a sign between them
  const scrap = ['rust', 'plate-red', 'corrugated', 'plate-teal', 'steel', 'corrugated-rust'];
  for (const u of [mid - 10, mid + 5]) for (let y = 0; y < 16; y += 2) f.box(u, G + y, -1, u + 4, G + y + 1, 3, f.cell(scrap[(y / 2 + u) % scrap.length]));
  f.box(mid - 5, G, 0, mid + 4, G + 7, 0, 0);
  f.box(mid - 5, G + 8, 0, mid + 4, G + 14, 1, f.cell('steel-dark'));
  f.box(mid - 5, G + 7, 0, mid + 4, G + 7, 0, f.cell('hazard'));
  name(f, mid, G + 9, -0.02, 2.1, { text: 'THE BREAKERS', look: 'board', color: '#f5ecdd', back: '#8a2b1f', frame: '#ff7a3d' });
  for (const [u, v] of [[2, 8], [W - 3, 8], [2, D - 3], [W - 3, D - 3]]) { f.box(u, G, v, u, G + 17, v, f.cell('iron', SHAPE.POST)); f.box(u - 1, G + 18, v, u + 1, G + 19, v, f.cell('lamp-sodium')); }
  for (const [u, v] of [[10, 12], [12, 27], [32, 14], [31, 26]]) { f.prop('core:barrel', u, G, v); f.prop('core:barrel', u + 0.9, G, v + 0.5); f.prop('core:crate', u + 0.3, G, v + 1.6, { yaw: 0.4, data: { label: 'SCRAP' } }); }
  mark(f, 'arena', mid, 20, { w: 30, h: 20, d: 20 });
  mark(f, 'arena-door', mid, D - 3.5, { w: 8, h: 4, d: 3 });
}

/** The Chutes: a garage with three round mouths, out of which the tubes run over the roof and away into the city. */
export function chutes(w, plan, { x, z, dir }) {
  const W = 38, D = 26, H = 10, f = new Frame(w, x, z, dir), mid = W / 2;
  shell(f, { w: W, d: D, h: H, wall: 'brick-teal', base: 'granite', floor: 'floor-diner', ceiling: 'steel-dark', roof: 'concrete-dark', door: 12, doorHeight: 6 });
  f.box(12, G + 6, 0, 25, G + 6, 0, f.cell('hazard'));
  f.box(0, G + H + 1, 0, W - 1, G + H + 1, 0, f.cell('chrome', SHAPE.SLAB));
  for (const [a, b] of [[2, 10], [W - 11, W - 3]]) { f.box(a, G + 1, 0, b, G + 4, 0, f.cell('glass')); f.box(a, G + 7, 0, b, G + 7, 0, f.cell('neon-ember', SHAPE.SLAB)); }
  ['glass-ember', 'glass-amber', 'glass-teal'].forEach((id, i) => {              // tubes climb out of the roof and dive behind the houses
    const c = f.cell(id), glow = f.cell(['neon-ember', 'neon-bulb', 'neon-teal'][i], SHAPE.POST);
    let last = null;
    for (let s = 0; s <= 20; s++) {
      const t = s / 20, u = 8 + i * 10.5 + Math.sin(t * 5 + i) * 3, v = 6 + t * 34, y = G + H + 3 + Math.sin(t * Math.PI) * (14 + i * 5), p = at(f, u, v, y), q = [Math.round(p[0]), Math.round(p[1]), Math.round(p[2])];
      if (last) { w.line(last, q, 1.5, c); }
      last = q;
    }
    for (let s = 0; s <= 40; s++) { const t = s / 40, p = at(f, 8 + i * 10.5 + Math.sin(t * 5 + i) * 3, 6 + t * 34, 0); w.set(Math.round(p[0]), Math.round(G + H + 3 + Math.sin(t * Math.PI) * (14 + i * 5)), Math.round(p[2]), glow); }
  });
  f.box(mid - 9, G + 11, 0, mid + 8, G + 17, 0, f.cell('enamel-ink'));
  name(f, mid, G + 11.4, -0.02, 3.6, { text: 'THE CHUTES', look: 'board', color: '#f5ecdd', back: '#c4501f', frame: '#38d6c4' });
  for (let v = 4; v < D - 3; v += 5) for (let u = 5; u < W - 3; u += 7) f.set(u, G + H - 2, v, f.cell('lamp-cool', SHAPE.SLAB, 0, true));
  for (let v = 6; v < D - 6; v += 5) { f.prop('core:barrel', 2, G, v, { data: { color: '#c4501f' } }); f.prop('core:crate', W - 2.4, G, v, { yaw: 0.2, data: { label: 'TYRES' } }); }
  stage(f, W, D, 7, 'corrugated-red', 'hazard');
  w.cylinder(...at(f, mid - 7.5, -3.5, G), 2.4, 1, f.cell('kerb', SHAPE.SLAB));
  mark(f, 'race', mid, D / 2, { w: 24, h: H - 2, d: 16 });
  mark(f, 'race-door', mid, D - 3.5, { w: 8, h: 7, d: 3 });
  const [dx, , dz] = at(f, mid - 7, -3, 0);
  w.mark('race-display', dx, G + 0.5, dz, { w: 4, h: 3, d: 4, yaw: facing(dir) + 0.5 });
}

/** Low and of the same ochre brick as the house, at the end away from the stairs: from the terrace the way to the coin stays free. */
function chimney(f, y) {
  f.box(2, y, 6, 4, y + 7, 7, f.cell('brick-ochre'));
  f.box(2, y + 8, 6, 4, y + 8, 7, f.cell('limestone', SHAPE.SLAB));
  for (const u of [2, 4]) f.set(u, y + 9, 6, f.cell('roof-clay', SHAPE.POST));
}

/** The back of the shop is what people see first who come down the stairs: no door, not even a painted one, a plate that says where it is, and Ida's arrow, because everybody asked her the way. */
function backDoor(f, D) {
  const wall = D - 1, lit = f.cell('bulbs'), paint = f.cell('enamel-ink');
  f.box(9, G + 2, wall, 14, G + 4, wall, lit); f.box(10, G + 3, wall, 14, G + 3, wall, paint);
  for (let k = 0; k < 3; k++) f.box(15 + k, G + 1 + k, wall, 15 + k, G + 5 - k, wall, lit);                 // it points along the house, to the street that leads to the Glass
  const out = { yaw: Math.PI };
  f.prop('hub:sign', 12, G + 2.62, D + 0.02, { ...out, scale: 1.2, data: { text: 'TO THE GLASS', look: 'enamel', color: '#241a38', back: '#ffd27a', frame: '#2f6f6d' } });
  f.prop('hub:sign', 7, G + 1.5, D + 0.02, { ...out, scale: 0.84, data: { text: 'DOOR ROUND THE FRONT', look: 'enamel', color: '#241a38', back: '#ffe2b0', frame: '#2f6f6d' } });
  f.prop('core:crate', 1.2, G, D + 0.9, { yaw: 0.3, data: { label: 'OLD FUSES' } }); f.prop('core:barrel', 2.4, G, D + 0.8);
}

/** Ida's Repair Shop: the lowest house of the city, one lamp on, everything labelled. */
export function repairShop(w, plan, { x, z, dir }) {
  const W = 20, D = 15, H = 6, f = new Frame(w, x, z, dir);
  shell(f, { w: W, d: D, h: H, wall: 'brick-ochre', base: 'granite', floor: 'plank-oak', ceiling: 'plank-walnut', roof: 'plank-walnut', door: 4, doorHeight: 3 });
  for (let k = 0; k < 6; k++) { f.box(-1, G + H + 1 + k, k * 1 - 1, W, G + H + 1 + k, k - 1, f.cell('roof-clay', SHAPE.STAIRS, 2)); f.box(-1, G + H + 1 + k, D - k, W, G + H + 1 + k, D - k, f.cell('roof-clay', SHAPE.STAIRS, 0)); f.box(0, G + H + 1 + k, k, W - 1, G + H + 1 + k, D - 1 - k, f.cell('brick-ochre')); }
  f.box(-1, G + H + 7, 5, W, G + H + 7, D - 6, f.cell('roof-clay', SHAPE.SLAB));
  chimney(f, G + H + 1);
  for (const u of [3, 8, 13]) f.box(u, G + H + 3, D - 2, u + 2, G + H + 4, D - 2, f.cell('window-warm'));          // skylights, seen from the terrace
  f.box(1, G + 1, 0, 6, G + 3, 0, f.cell('glass')); f.box(W - 7, G + 1, 0, W - 2, G + 3, 0, f.cell('glass'));
  f.box(0, G + 4, 0, W - 1, G + 4, 0, f.cell('plank-teal'));
  f.box(2, G + 1, D - 1, 4, G + 3, D - 1, f.cell('window-warm'));
  backDoor(f, D);
  f.box(1, G + 4, -1, 6, G + 4, -1, f.cell('awning-teal', SHAPE.SLOPE, 2)); f.box(W - 7, G + 4, -1, W - 2, G + 4, -1, f.cell('awning-teal', SHAPE.SLOPE, 2));
  name(f, W / 2, G + 5, -0.02, 1.6, { text: 'REPAIRS', look: 'enamel', color: '#241a38', back: '#ffe2b0', frame: '#2f6f6d' });
  f.prop('core:lamp-wall', 7.3, G + 2.7, 0); f.prop('core:lamp-wall', W - 7.3, G + 2.7, 0);
  f.box(1, G, 3, 1, G, D - 4, f.cell('plank-walnut')); f.box(W - 2, G, 3, W - 2, G, D - 4, f.cell('plank-walnut'));
  f.box(1, G + 2, 4, 1, G + 4, D - 5, f.cell('circuit-green')); f.box(W - 2, G + 2, 4, W - 2, G + 3, D - 5, f.cell('screen-amber'));
  for (const [u, v] of [[5, 5], [W - 6, 5], [5, 10], [W - 6, 10]]) f.set(u, G + H - 2, v, f.cell('lamp-old', SHAPE.SLAB, 0, true));
  for (const [u, v, label] of [[3, 11.5, 'FUSES'], [4.2, 11.9, 'MORE FUSES'], [W - 3.2, 11.6, 'NOT FUSES'], [W - 3.4, 3, 'MAYBE']]) f.prop('core:crate', u, G, v, { yaw: u * 0.13, data: { label } });
  f.prop('core:table', 6, G, 7); f.prop('core:chair', 6, G, 8.1, { yaw: Math.PI, data: { color: '#2f6f6d' } });
  stage(f, W, D, 5, 'velvet-teal', 'lamp-old');
  mark(f, 'repair-shop', W / 2, D / 2, { w: 10, h: H - 2, d: 8 });
  mark(f, 'repair-door', W / 2, D - 3.5, { w: 8, h: 5, d: 3 });
  mark(f, 'repair-front', W / 2, -1.6, { w: 4, h: 3, d: 3 });              // where one is led: before the open front, because from behind the house nobody gets in
}

/** The office of Amalgamated Amusements: grey, correct, the only front without a single bulb. */
export function amalgam(w, plan, { x, z, dir }) {
  const W = 18, D = 14, H = 24, f = new Frame(w, x, z, dir);
  shell(f, { w: W, d: D, h: H, wall: 'concrete', base: 'concrete-dark', floor: 'marble-white', ceiling: 'concrete', roof: 'concrete-dark', door: 4, doorHeight: 4 });
  for (let u = 1; u < W - 1; u += 2) { if (u < 6 || u > 11) f.box(u, G + 1, 0, u, G + H - 2, 0, f.cell('window-cool')); else f.box(u, G + 10, 0, u, G + H - 2, 0, f.cell('window-cool')); }
  f.box(1, G + 6, 1, W - 2, G + 6, D - 2, f.cell('concrete'));
  for (let u = 4; u < W - 2; u += 4) for (const v of [4, 9]) f.set(u, G + 5, v, f.cell('lamp-cool', SHAPE.SLAB, 0, true));
  f.box(5, G, D - 5, 12, G, D - 5, f.cell('marble-black'));
  f.box(0, G + H + 1, 0, W - 1, G + H + 1, 0, f.cell('kerb', SHAPE.SLAB));
  f.box(5, G + 5, 0, 12, G + 8, 0, f.cell('concrete'));
  name(f, W / 2, G + 5.2, -0.02, 1.9, { text: 'AMALGAMATED', look: 'enamel', color: '#2b2e3a', back: '#c3cad8', frame: '#8d8799' });
  mark(f, 'amalgam-office', W / 2, D / 2 - 1, { w: 12, h: 5, d: 6 });
}

/** The market: six stalls around a small square with strings of lamps above it. */
export function market(w, plan, { x, z }) {
  const W = 30, D = 24, b = (id, s = 0, r = 0, fl = false) => w.block(`core:${id}`, s, r, fl);
  w.box(x, G - 1, z, x + W - 1, G - 1, z + D - 1, b('flagstone'));
  for (const [i, k] of [[0, 0], [W - 1, 0], [0, D - 1], [W - 1, D - 1], [W >> 1, 0], [W >> 1, D - 1]]) { w.box(x + i, G, z + k, x + i, G + 6, z + k, b('iron', SHAPE.POST)); w.set(x + i, G + 7, z + k, b('lamp-paper')); }
  for (const i of [0, W >> 1, W - 1]) for (let k = 1; k < D - 1; k++) {        // the strings sag a little
    const y = G + 6 - Math.round(1.6 * Math.sin(k / (D - 1) * Math.PI));
    if (k % 3 === 1) w.set(x + i, y, z + k, b('lamp-paper', SHAPE.POST));
  }
  const cloth = ['awning-red', 'awning-teal', 'awning-ink'], goods = ['plank-red', 'velvet-gold', 'copper', 'velvet-teal', 'plank-cherry', 'enamel-mustard'];
  for (let i = 0; i < 6; i++) {
    const back = i >= 3, f = new Frame(w, x + 2 + (i % 3) * 9 + (back ? 7 : 0), back ? z + D - 7 : z + 6, back ? 2 : 0), c = cloth[i % 3];
    for (const [u, v] of [[0, 0], [7, 0], [0, 4], [7, 4]]) f.box(u, G, v, u, G + 2, v, f.cell('plank-white', SHAPE.POST));
    f.box(0, G + 3, -1, 7, G + 3, -1, f.cell(c, SHAPE.SLOPE, 2)); f.box(0, G + 3, 0, 7, G + 3, 0, f.cell(c));
    f.box(0, G + 4, 0, 7, G + 4, 0, f.cell(c, SHAPE.SLOPE, 2)); f.box(0, G + 4, 1, 7, G + 4, 3, f.cell(c)); f.box(0, G + 4, 4, 7, G + 4, 4, f.cell(c, SHAPE.SLOPE, 0));
    f.box(1, G, 4, 6, G + 2, 4, f.cell('plank-teal'));
    f.box(1, G + 1, 4, 6, G + 1, 4, f.cell(goods[i]));                       // a painted band: nothing sticks out of the wall into the stall
    f.set(3, G + 3, 2, f.cell('lamp-warm', SHAPE.SLAB, 0, true)); f.set(4, G + 3, 2, f.cell('lamp-warm', SHAPE.SLAB, 0, true));
    mark(f, 'market-stall', 4, 1.5, { w: 4, h: 3, d: 3 });
  }
  w.prop('core:fountain', x + W / 2, G, z + D / 2, { scale: 0.9 });
  for (const i of [6, W - 6]) { w.prop('core:table', x + i, G, z + D / 2); w.prop('core:chair', x + i - 1, G, z + D / 2, { yaw: Math.PI / 2 }); w.prop('core:chair', x + i + 1, G, z + D / 2, { yaw: -Math.PI / 2, data: { color: '#ff7a3d' } }); }
  w.mark('market', x + W / 2, G, z + D / 2, { w: W, h: 8, d: D, yaw: 0 });
}
