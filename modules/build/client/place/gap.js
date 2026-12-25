// A window in a wall, with fingers: take a block out, tap the hole, and the glass stands in it. The line under a finger goes through the hole and would end
// somewhere inside the house, and the narrow edge a mouse aims at is thinner than a fingertip. So the last holes that were tapped into a wall count as something
// to touch, until something is placed elsewhere.
import { LIMIT } from '../../shared/ids.js';

const MOST = 4;

/** Where the line o + d * t enters the cell: { t, axis }, or null when it goes past, or begins inside. */
export function entry(o, d, cell) {
  let t = 0, end = Infinity, axis = -1;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < cell[i] || o[i] > cell[i] + 1) return null; continue; }
    const a = (cell[i] - o[i]) / d[i], b = (cell[i] + 1 - o[i]) / d[i], near = Math.min(a, b);
    if (near > t) { t = near; axis = i; }
    end = Math.min(end, Math.max(a, b));
  }
  return axis >= 0 && t < end ? { t, axis } : null;
}

export function createGap(app, core) {
  const { aim } = core, gap = { kind: 'gap', cell: [0, 0, 0], at: [0, 0, 0], value: 0, normal: [0, 0, 0], point: [0, 0, 0], height: 0, inside: true };
  let holes = [];
  const solid = (x, y, z) => app.voxels.world.get(x, y, z) !== 0;
  /** Something on both sides, or above and below: a hole and not the end of a wall. */
  const framed = ([x, y, z]) => (solid(x - 1, y, z) && solid(x + 1, y, z)) || (solid(x, y, z - 1) && solid(x, y, z + 1)) || (solid(x, y - 1, z) && solid(x, y + 1, z));

  app.bus.on('world:leave', () => { holes = []; });          // in the next world the same place may be a hole that nobody made

  return {
    /** A spot like aim, or null when the finger lies on no such hole. */
    find() {
      if (!holes.length || !core.glass || aim.idle) return null;
      let best = null, cell = null;
      for (const c of holes) { const hit = solid(...c) || !framed(c) ? null : entry(aim.origin, aim.dir, c); if (hit && hit.t < (best?.t ?? (aim.kind === 'none' ? LIMIT.reach : aim.t))) { best = hit; cell = c; } }
      if (!best) return null;
      for (let i = 0; i < 3; i++) {
        gap.cell[i] = gap.at[i] = cell[i];
        gap.point[i] = aim.origin[i] + aim.dir[i] * best.t;
        gap.normal[i] = i === best.axis ? -Math.sign(aim.dir[i]) : 0;
      }
      gap.height = Math.min(1, Math.max(0, gap.point[1] - cell[1]));
      return gap;
    },
    /** One block was taken away there. */
    taken(cell) { holes = [cell, ...holes].slice(0, MOST); },
    /** Something was placed: whoever goes on elsewhere has forgotten the hole. */
    placed(cell) { holes = holes.some(h => h.every((v, i) => v === cell[i])) ? holes.filter(h => h.some((v, i) => v !== cell[i])) : []; },
  };
}
