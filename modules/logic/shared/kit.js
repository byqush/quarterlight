// How a ready-made game is written down: a pure function that puts blocks, gadgets and wires into a box. The server stamps it into a
// world, the browser draws its ghost from the same plan.
//
//   export default { id: 'race', title, blurb, icon, players: '1 or more', minutes: 2, size: [w, h, d], build(b) {...} }
//
// Local cells run from 0 to w, h, d. y = 0 is the FLOOR LAYER, it replaces the ground; people stand at y = 1. The entrance is in the
// middle of the +Z side (z = d - 1), and the kit is turned so that this side faces whoever puts it down.
import { SHAPE, makeCell } from '../../../shared/cells.js';
import { offsetTo } from './ports.js';

const STEP = Math.PI / 2;
const MARQUEE = 'worlds:slot';

export function createPlan(kit, reg) {
  const [w, h, d] = kit.size, grid = new Map(), props = [], names = new Map(), wires = [];
  const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < w && y < h && z < d;
  const cellOf = (id, shape = 0, rot = 0, flip = false) => {
    if (!id) return 0;
    const def = reg.blocks.get(id.includes(':') ? id : `core:${id}`);
    if (!def) throw new Error(`kit ${kit.id}: there is no block "${id}"`);
    return makeCell(def.num, typeof shape === 'string' ? SHAPE[shape.toUpperCase()] : shape, rot, flip);
  };
  const put = (x, y, z, cell) => { if (inside(x, y, z)) grid.set(x + w * (z + d * y), cell); };
  const b = {
    size: kit.size, SHAPE,
    /** A block: b.block(3, 1, 4, 'brick-red', 'stairs', 2). null is air. Block ids without a module are core blocks. */
    block(x, y, z, id, shape, rot, flip) { put(x, y, z, cellOf(id, shape, rot, flip)); return b; },
    /** A filled box, corners included. */
    box(x0, y0, z0, x1, y1, z1, id, shape, rot, flip) {
      const cell = cellOf(id, shape, rot, flip);
      for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) put(x, y, z, cell);
      return b;
    },
    /** The four walls of a box, one block thick, without floor and roof. */
    walls(x0, y0, z0, x1, y1, z1, id) {
      b.box(x0, y0, z0, x1, y1, z0, id); b.box(x0, y0, z1, x1, y1, z1, id); b.box(x0, y0, z0, x0, y1, z1, id); return b.box(x1, y0, z0, x1, y1, z1, id);
    },
    /** A prop, standing at a point (cell 3 has its middle at 3.5). name is how wires call it; null when no wire needs it. */
    prop(name, type, x, y, z, { yaw = 0, scale = 1, data = {} } = {}) {
      if (!reg.props.has(type)) throw new Error(`kit ${kit.id}: there is no prop "${type}"`);
      if (name) { if (names.has(name)) throw new Error(`kit ${kit.id}: two props are called "${name}"`); names.set(name, props.length); }
      props.push({ type, x, y, z, yaw, scale, data });
      return b;
    },
    /** b.wire('plate.on', 'door.open') */
    wire(from, to) {
      const [a, o] = from.split('.'), [c, i] = to.split('.'), gadgets = reg.kind('gadgets');
      const src = props[names.get(a)], dst = props[names.get(c)];
      if (!src || !dst) throw new Error(`kit ${kit.id}: the wire ${from} > ${to} hangs in the air`);
      if (!gadgets.get(src.type)?.outs.some(p => p.id === o) || !gadgets.get(dst.type)?.ins.some(p => p.id === i)) throw new Error(`kit ${kit.id}: the wire ${from} > ${to} does not fit`);
      wires.push({ from: names.get(a), o, to: names.get(c), i });
      return b;
    },
  };
  b.box(0, 1, 0, w - 1, h - 1, d - 1, null);                    // whatever stood here makes room
  kit.build(b);
  const cells = [];
  for (const [key, cell] of grid) cells.push(key % w, Math.floor(key / (w * d)), Math.floor(key / w) % d, cell);
  return { id: kit.id, size: kit.size, cells, props, wires };
}

/** Which quarter turn makes the entrance face somebody who looks along `yaw`. */
export const facing = yaw => ((Math.round(yaw / STEP) % 4) + 4) % 4;

const turned = (cell, rot) => (cell ? (cell & ~(3 << 13)) | ((((cell >> 13) & 3) + rot & 3) << 13) : 0);

/** The plan in the world: the entrance stands at the ground cell `at`, everything turned by rot quarter turns. Returns { cells, props, min, max }. */
export function placePlan(plan, at, rot) {
  const [w, , d] = plan.size, cells = new Array(plan.cells.length), ex = Math.floor(w / 2), ez = d - 1;
  // A quarter turn sends +Z to +X: (x, z) becomes (z, W - 1 - x) for cells and (z, W - x) for points.
  const spin = (x, z, one) => (rot === 1 ? [z, w - one - x] : rot === 2 ? [w - one - x, d - one - z] : rot === 3 ? [d - one - z, x] : [x, z]);
  const [cx, cz] = spin(ex, ez, 1), ox = at[0] - cx, oz = at[2] - cz;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < cells.length; i += 4) {
    const [x, z] = spin(plan.cells[i], plan.cells[i + 2], 1), p = [x + ox, plan.cells[i + 1] + at[1], z + oz];
    for (let a = 0; a < 3; a++) { cells[i + a] = p[a]; min[a] = Math.min(min[a], p[a]); max[a] = Math.max(max[a], p[a]); }
    cells[i + 3] = turned(plan.cells[i + 3], rot);
  }
  const props = plan.props.map(p => { const [x, z] = spin(p.x, p.z, 0); return { ...p, x: x + ox, y: p.y + at[1], z: z + oz, yaw: p.yaw + rot * STEP }; });
  return { cells, props, min, max };
}

/**
 * Does a thing reach into the box of a placed plan (its first and last cell)? What counts is its whole size, turned and scaled, not its foot: the crown of
 * a tree that is rooted beside the box, and the trunk of one rooted below it, would stand in a room. size: that of the prop, wall: it hangs on a wall.
 */
export function reachesInto(p, size, { min, max }, wall = false) {
  const k = p.scale || 1, hw = size[0] * k / 2, hd = size[2] * k / 2, s = Math.sin(p.yaw ?? 0), c = Math.cos(p.yaw ?? 0), touch = 0.05;
  if (p.y + size[1] * k <= min[1] + touch || p.y >= max[1] + 1 - touch) return false;
  const px = p.x + (wall ? s * hd : 0), pz = p.z + (wall ? c * hd : 0);
  const bx = (min[0] + max[0] + 1) / 2, bz = (min[2] + max[2] + 1) / 2, hx = (max[0] + 1 - min[0]) / 2 - touch, hz = (max[2] + 1 - min[2]) / 2 - touch, dx = px - bx, dz = pz - bz;
  if (Math.abs(dx) >= hx + Math.abs(c) * hw + Math.abs(s) * hd || Math.abs(dz) >= hz + Math.abs(s) * hw + Math.abs(c) * hd) return false;      // apart along the axes of the box
  return Math.abs(dx * c - dz * s) < hw + Math.abs(c) * hx + Math.abs(s) * hz && Math.abs(dx * s + dz * c) < hd + Math.abs(s) * hx + Math.abs(c) * hz;   // and along those of the thing
}

/**
 * Why a whole game may not stand in this box, in words, or null: people arrive there, or the marquee of the world stands there. Without its marquee a world
 * can take no coin and no heart, so it never makes room by itself, whoever built it. props: the things of the world, sizeOf(type).
 */
export function barred(box, spawn, props, sizeOf) {
  const { min, max } = box, [x, y, z] = spawn, size = sizeOf(MARQUEE);
  if (x >= min[0] && x <= max[0] + 1 && z >= min[2] && z <= max[2] + 1 && y > min[1] + 0.5 && y <= max[1] + 1) return 'People arrive exactly there. Leave the arrival point free.';
  for (const p of props) if (p.type === MARQUEE && reachesInto(p, size ?? [1, 1, 1], box)) return 'The marquee is in the way. Put the game down a few steps to one side.';
  return null;
}

/** Writes the wires of a plan into the data of its props, once they have ids. */
export function wireUp(plan, props) {
  for (const w of plan.wires) {
    const src = props[w.from], dst = props[w.to];
    src.data = { ...src.data, wires: [...(src.data.wires ?? []), { o: w.o, to: dst.id, i: w.i, at: offsetTo(src, dst) }] };
  }
  return props;
}
