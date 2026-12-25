// The ground of the city: the Glass in the middle, the promenade around it, the ring street and four avenues.
import { SHAPE } from '../../../../shared/cells.js';

export const VERSION = 4;
export const G = 40;                 // feet stand here on every pavement
export const C = 191.5;              // the centre of the city in cells: the border between cells 191 and 192
export const GLASS = 30;             // radius of the pane
export const STREET = [45, 57];      // the ring street
export const FRONT = 63;             // no house stands closer to the centre than this
export const AVENUE = 6;             // half width of the carriageway of an avenue

export function ground(w) {
  const b = (id, shape = 0, rot = 0, flip = false) => w.block(id.includes(':') ? id : `core:${id}`, shape, rot, flip), [sx, , sz] = w.size;
  const c = {
    stone: b('stone'), sub: b('concrete-dark'), pane: b('hub:pane'), night: b('terrazzo-night'), rose: b('terrazzo-rose'), kerb: b('kerb'),
    road: b('hub:asphalt-wet', SHAPE.SLAB), line: b('hub:line-wet', SHAPE.SLAB), walk: b('paving'), quay: b('hub:quay'), dark: b('paving-dark'), grate: b('grate'),
  };
  w.box(0, 33, 0, sx - 1, G - 4, sz - 1, c.stone);            // nothing below: nobody can get there, and an empty chunk costs nothing
  w.box(156, 8, 156, 227, 32, 227, c.stone);                  // except around the machine
  w.box(0, G - 3, 0, sx - 1, G - 2, sz - 1, c.sub);
  for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) w.set(x, G - 1, z, surface(c, x - C, z - C, x, z));
}

function surface(c, dx, dz, x, z) {
  const r = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
  if (r < GLASS) return c.pane;
  if (r < STREET[0]) {                                        // the brass rim, the thin line and the kerbs are curved, and blocks are not: client/life/line.js draws them
    const spoke = Math.abs(((a / (Math.PI / 12)) % 1 + 1) % 1 - 0.5) * r * (Math.PI / 12);
    if (r < 36) return ((a / (Math.PI / 12)) % 2 + 2) % 2 < 1 ? c.night : c.dark;
    return spoke > r * (Math.PI / 24) - 0.8 ? c.rose : c.night;
  }
  const ax = Math.abs(dx), az = Math.abs(dz), lane = Math.min(ax, az), far = Math.max(ax, az);
  if (r < STREET[1]) {
    if (lane < 4.6 && r > STREET[0] + 2 && r < STREET[1] - 2) return Math.floor(lane) % 2 ? c.road : c.line;      // crossings lead to the four avenues
    return c.road;                                             // its marks are in line.js too
  }
  if (dx < -STREET[1] + 1 && az < AVENUE + 6) return az < AVENUE + 1 ? c.kerb : (x + Math.floor(z / 2)) % 11 ? c.walk : c.quay;      // in the west no carriageway but the canal (canal.js)
  if (far > STREET[1] - 2 && lane < AVENUE) return lane < 0.6 && Math.floor(far / 3) % 2 ? c.line : c.road;
  if (far > STREET[1] && lane < AVENUE + 1) return c.kerb;
  if (r < STREET[1] + 1.2) return c.dark;                      // the teeth of the pavement are as dark as the road; the pale kerb behind them is round (line.js)
  if (lane < AVENUE + 6) return c.walk;
  return (x * 7 + z * 13) % 97 === 0 ? c.grate : r < 96 ? c.walk : c.dark;
}

/** A low wall with lamps closes the city off where the world ends. */
export function rim(w) {
  const [sx, , sz] = w.size, wall = w.block('core:concrete-dark'), cap = w.block('core:kerb', SHAPE.SLAB), lamp = w.block('core:lamp-sodium', SHAPE.POST);
  for (const [x0, z0, x1, z1] of [[0, 0, sx - 1, 0], [0, sz - 1, sx - 1, sz - 1], [0, 0, 0, sz - 1], [sx - 1, 0, sx - 1, sz - 1]]) {
    w.box(x0, G, z0, x1, G + 1, z1, wall);
    w.box(x0, G + 2, z0, x1, G + 2, z1, cap);
  }
  for (let i = 12; i < sx; i += 24) for (const [x, z] of [[i, 0], [i, sz - 1], [0, i], [sx - 1, i]]) w.set(x, G + 2, z, lamp);
}
