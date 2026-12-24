// The arithmetic behind drawing walls and floors: no DOM, no engine, so that Node can test it.
import { bodyIn } from '../bodies.js';
import { LIMIT } from '../../shared/ids.js';
import { boxCells, sizeOf, volumeOf } from '../../shared/volume.js';

/** What the inside of a drawn box looks like. G goes from one to the next. */
export const MODES = [
  { id: 'full', title: 'Full', make: 'Make it full', opts: {} },
  { id: 'hollow', title: 'Hollow', make: 'Make it hollow', opts: { hollow: true } },
  { id: 'frame', title: 'Only edges', make: 'Only its edges', opts: { frame: true } },
];

/** The axis a vector mostly runs along: 0 x, 1 y, 2 z. */
export function mainAxis(v) {
  const x = Math.abs(v[0]), y = Math.abs(v[1]), z = Math.abs(v[2]);
  return y >= x && y >= z ? 1 : x >= z ? 0 : 2;
}

/**
 * Where a press began: the plane to draw in and the way the wheel lets it grow. Placing grows out of the face, taking away eats into it.
 * In the open air there is no face: then it is the plane that looks at the player, and it grows away from them.
 */
export function planeOf(aim, remove) {
  const open = aim.kind === 'air', axis = mainAxis(open ? aim.dir : aim.normal), side = Math.sign((open ? aim.dir : aim.normal)[axis]) || 1;
  return { axis, value: aim.point[axis], grow: remove ? -side : side };
}

/**
 * The box from the first cell to the one the crosshair has reached, `depth` cells thick along the axis. It stays inside the world
 * and below LIMIT.volume: what is too much is taken off the thickness first. Null when nothing of it lies in the world.
 */
export function drawnBox(start, end, { axis, grow }, depth, size) {
  const min = [0, 0, 0], max = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    min[i] = Math.max(0, Math.min(start[i], end[i]));
    max[i] = Math.min(size[i] - 1, Math.max(start[i], end[i]));
  }
  min[axis] = max[axis] = start[axis];
  if (min.some((v, i) => v > max[i])) return null;
  const thick = Math.max(1, Math.min(depth, Math.floor(LIMIT.volume / volumeOf({ min, max })))), last = start[axis] + (thick - 1) * grow;
  if (grow > 0) max[axis] = Math.min(size[axis] - 1, last); else min[axis] = Math.max(0, last);
  return { min, max };
}

/** How many cells boxCells() would return, without making them. */
export function countCells(box, mode) {
  const s = sizeOf(box), inner = s.map(n => Math.max(0, n - 2)), wall = s.map((n, i) => n - inner[i]), all = s[0] * s[1] * s[2], core = inner[0] * inner[1] * inner[2];
  if (mode === 'full') return all;
  if (mode === 'hollow') return all - core;
  return all - core - wall[0] * inner[1] * inner[2] - inner[0] * wall[1] * inner[2] - inner[0] * inner[1] * wall[2];
}

export const cellsOf = (box, cell, mode) => boxCells(box, cell, MODES.find(m => m.id === mode).opts);

/**
 * What is really going to happen: cells outside of the world, cells around somebody's body and, when taking away, empty cells are left out.
 * Returns { cells, met }: met is the first body that was in the way. The preview and the action both use this list, so they are always the same.
 */
export function trim(cells, { world, bodies, solid, remove = false }) {
  const out = [];
  let met = null;
  for (let i = 0; i < cells.length; i += 4) {
    const x = cells[i], y = cells[i + 1], z = cells[i + 2], cell = cells[i + 3];
    if (!world.inside(x, y, z) || (remove && world.get(x, y, z) === 0)) continue;
    const body = bodyIn(x, y, z, cell, bodies, solid);
    if (body) { met ??= body; continue; }
    out.push(x, y, z, cell);
  }
  return { cells: out, met };
}
