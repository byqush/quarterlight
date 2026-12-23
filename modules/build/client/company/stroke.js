// The arithmetic of a stroke: what the crosshair hits, where the dabs go and which cells they change. No DOM and no engine, so Node can test it.
import { cellNum } from '../../../../shared/cells.js';
import { ballCells, boxCells, tubeCells } from '../../shared/volume.js';

/**
 * The world as it was when the button went down. A stroke looks at this one: otherwise the brush would paint on its own fresh paint,
 * and a hand that holds still would grow a tower towards its own eye.
 */
export function createMemory(world) {
  const was = new Map(), [sx, sy, sz] = world.size;
  const key = (x, y, z) => x + sx * (z + sz * y);
  return {
    get(x, y, z) {
      if (x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz) return 0;
      if (was.size) { const old = was.get(key(x, y, z)); if (old !== undefined) return old; }
      return world.get(x, y, z);
    },
    /** To be told before cells change. cells: [x, y, z, cell, ...] */
    note(cells) { for (let i = 0; i < cells.length; i += 4) { const k = key(cells[i], cells[i + 1], cells[i + 2]); if (!was.has(k)) was.set(k, world.get(cells[i], cells[i + 1], cells[i + 2])); } },
  };
}

/** The first solid cell on a ray through whole cells: { cell, normal, t } or null. solid: table by block number. d has length 1. */
export function cast(memory, solid, o, d, max) {
  const cell = [Math.floor(o[0]), Math.floor(o[1]), Math.floor(o[2])], step = [0, 0, 0], next = [Infinity, Infinity, Infinity], each = [Infinity, Infinity, Infinity];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) continue;
    step[i] = d[i] > 0 ? 1 : -1;
    each[i] = Math.abs(1 / d[i]);
    next[i] = (d[i] > 0 ? cell[i] + 1 - o[i] : o[i] - cell[i]) * each[i];
  }
  let axis = Math.abs(d[1]) > 0.5 ? 1 : Math.abs(d[0]) > Math.abs(d[2]) ? 0 : 2, t = 0;
  for (;;) {
    if (solid[cellNum(memory.get(cell[0], cell[1], cell[2]))]) { const normal = [0, 0, 0]; normal[axis] = -step[axis] || 1; return { cell, normal, t }; }
    axis = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2;
    t = next[axis];
    if (t > max) return null;
    cell[axis] += step[axis];
    next[axis] += each[axis];
  }
}

const DEEP = 9;                           // a gap is halved so often before it counts as a real edge
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/**
 * Turns the way of the crosshair into evenly spaced dabs. find(o, d) -> cell or null, spacing in cells, dab(cell).
 * Between two pictures the hand may sweep across half the world, so the way is followed on the surface: the rays in between are cast too.
 */
export function createPath({ find, spacing, dab }) {
  let from = null, last = null, before = null;
  const place = cell => { last = cell; dab(cell); };

  function touch(cell) {
    if (!cell) return;
    if (!last) { place(cell); return; }
    const way = apart(last, cell), a = last;
    if (way < spacing) return;
    if (way > Math.max(3, spacing * 3)) { place(cell); return; }                          // an edge: the brush jumps, it draws no bridge through the air
    for (let i = 1, n = Math.ceil(way / spacing - 1e-6); i <= n; i++) place([0, 1, 2].map(k => Math.round(a[k] + (cell[k] - a[k]) * i / n)));
  }
  function walk(ra, a, rb, b, depth) {
    const open = a && b ? apart(a, b) > Math.max(1, spacing) * 1.2 : a !== b;
    if (open && depth < DEEP) {
      const o = [0, 1, 2].map(k => (ra.o[k] + rb.o[k]) / 2), d = [0, 1, 2].map(k => ra.d[k] + rb.d[k]), long = Math.hypot(...d);
      if (long > 1e-6) {
        for (let k = 0; k < 3; k++) d[k] /= long;
        const mid = { o, d }, m = find(o, d);
        walk(ra, a, mid, m, depth + 1);
        walk(mid, m, rb, b, depth + 1);
        return;
      }
    }
    touch(b);
  }
  return {
    move(o, d) {
      const ray = { o: [...o], d: [...d] }, cell = find(ray.o, ray.d);
      if (from) walk(from, before, ray, cell, 0); else touch(cell);
      from = ray; before = cell;
    },
    get at() { return last; },
  };
}

export const FORMS = [
  { id: 'ball', title: 'Ball', icon: 'circle' },
  { id: 'cube', title: 'Cube', icon: 'square' },
  { id: 'disc', title: 'Disc', icon: 'disc' },
];
export const MODES = [
  { id: 'add', title: 'Add', icon: 'plus' },
  { id: 'carve', title: 'Carve', icon: 'eraser' },
  { id: 'paint', title: 'Paint', icon: 'paint-roller' },
  { id: 'replace', title: 'Replace', icon: 'replace' },
];

const stamps = new Map();
/** Offsets [x, y, z, ...] of a brush around its middle. radius 0 is a single cell; a disc lies flat on the axis it is given. */
export function brushOffsets(form, radius, axis = 1) {
  const id = `${form}|${radius}|${form === 'disc' ? axis : 0}`;
  let list = stamps.get(id);
  if (list) return list;
  const r = radius, box = { min: [-r, form === 'disc' ? 0 : -r, -r], max: [r, form === 'disc' ? 0 : r, r] };
  const cells = (form === 'ball' ? ballCells : form === 'cube' ? boxCells : tubeCells)(box, 1);
  list = new Int8Array(cells.length / 4 * 3);
  for (let i = 0, k = 0; i < cells.length; i += 4, k += 3) {
    const p = [cells[i], cells[i + 1], cells[i + 2]];
    if (form === 'disc' && axis !== 1) [p[1], p[axis]] = [p[axis], p[1]];
    list[k] = p[0]; list[k + 1] = p[1]; list[k + 2] = p[2];
  }
  stamps.set(id, list);
  return list;
}

const SIDES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
/** Can this cell be seen from any side? */
export function bare(world, info, x, y, z) {
  for (const [i, j, k] of SIDES) { const c = world.get(x + i, y + j, z + k); if (!info.opaque[cellNum(c)] || (c & 0x1c00) !== 0) return true; }
  return false;
}

/**
 * What a brush really changes. cells: where it touches, with the cell to add there. mode: see MODES. from: the block number that "replace" takes away.
 * blocked(x, y, z, cell) says that somebody stands there. Adding fills only air and water, carving takes everything, painting colours only what can be
 * seen, and both painting and replacing leave the shape of a block as it is.
 */
export function brushCells(cells, mode, { world, info, from = 0, blocked = null }) {
  const out = [];
  for (let i = 0; i < cells.length; i += 4) {
    const x = cells[i], y = cells[i + 1], z = cells[i + 2], cell = cells[i + 3];
    if (!world.inside(x, y, z)) continue;
    const is = world.get(x, y, z), num = cellNum(is);
    let next;
    if (mode === 'add') { if (num && !info.liquid[num]) continue; next = cell; } else if (num === 0) continue;
    else if (mode === 'carve') next = 0;
    else if (mode === 'paint') { if (info.liquid[num] || !bare(world, info, x, y, z)) continue; next = (is & ~1023) | cellNum(cell); } else { if (num !== from) continue; next = (is & ~1023) | cellNum(cell); }
    if (next === is || (next && !info.solid[num] && blocked?.(x, y, z, next))) continue;
    out.push(x, y, z, next);
  }
  return out;
}
