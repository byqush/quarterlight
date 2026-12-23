// The faces of the 64 kinds of cells as flat polygons in the unit cube. The drawings of the library and the light of the finale are both made of them.
import { cellBoxes, cellFlip, cellRot, cellShape, rotPoint, SHAPE } from '../../../../shared/cells.js';

/** { points, n: normal, wall: 0 to 5 when it lies in the border of the cell towards +X +Y +Z -X -Y -Z, else -1 } */
function face(points, middle) {
  const [a, b, c] = points, u = b.map((v, i) => v - a[i]), v = c.map((w, i) => w - a[i]);
  let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const long = Math.hypot(...n) || 1, out = points.reduce((s, p) => s + (p[0] - middle[0]) * n[0] + (p[1] - middle[1]) * n[1] + (p[2] - middle[2]) * n[2], 0) < 0 ? -1 : 1;
  n = n.map(q => q / long * out);
  let wall = -1;
  for (let i = 0; i < 3; i++) { if (n[i] > 0.99 && points.every(p => p[i] > 0.999)) wall = i; else if (n[i] < -0.99 && points.every(p => p[i] < 0.001)) wall = i + 3; }
  return { points, n, wall, depth: points.reduce((s, p) => s + p[0] + p[1] + p[2], 0) / points.length };
}
function solid(corners, sides) {
  const middle = [0, 1, 2].map(i => corners.reduce((s, p) => s + p[i], 0) / corners.length);
  return sides.map(s => face(s.map(i => corners[i]), middle));
}
const SIDES = [[4, 5, 6, 7], [3, 2, 6, 7], [1, 2, 6, 5], [0, 1, 2, 3], [0, 1, 5, 4], [0, 3, 7, 4]];
const box = ([x0, y0, z0, x1, y1, z1]) => solid([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], SIDES);
const WEDGE = { points: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1], [0, 1, 1], [1, 1, 1]], sides: [[0, 1, 2, 3], [0, 1, 5, 4], [2, 3, 4, 5], [0, 3, 4], [1, 2, 5]] };
const PRISM = { points: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 1, 0], [1, 1, 0], [1, 1, 1]], sides: [[0, 1, 2], [3, 4, 5], [0, 1, 4, 3], [1, 2, 5, 4], [0, 2, 5, 3]] };

const shapes = new Array(64);
/** All faces of a cell, those nearest to somebody above its +X +Z corner last. Do not change the result. */
export function facesOf(cell) {
  const key = cell >> 10;
  if (shapes[key]) return shapes[key];
  const s = cellShape(cell), form = s === SHAPE.SLOPE ? WEDGE : s === SHAPE.CORNER ? PRISM : null;
  const turned = p => { const [x, z] = rotPoint(p[0], p[2], cellRot(cell)); return [x, cellFlip(cell) ? 1 - p[1] : p[1], z]; };
  const faces = form ? solid(form.points.map(turned), form.sides) : cellBoxes(cell).flatMap(box);
  return shapes[key] = faces.sort((a, b) => a.depth - b.depth);
}
