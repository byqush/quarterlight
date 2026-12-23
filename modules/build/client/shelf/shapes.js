// The eight shapes as small drawings, made from the same boxes the world collides with. No picture has to be loaded for them.
import { SHAPE, SHAPE_NAMES, cellBoxes, makeCell } from '../../../../shared/cells.js';

const X = 10.4, Y = 6, H = 12;                         // one metre to the right, down and up in the drawing
const TURN = { [SHAPE.STAIRS]: 2, [SHAPE.SLOPE]: 2, [SHAPE.CORNER]: 2 };        // so that the steps look at us
const at = (x, y, z) => `${(12 + (x - z) * X).toFixed(2)},${(12 + (x + z) * Y - y * H).toFixed(2)}`;

/** The three faces of a box that can be seen from the corner (1, 1, 1): top, left, right. */
const faces = ([x0, y0, z0, x1, y1, z1]) => [
  ['is-top', [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]], ['is-left', [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]], ['is-right', [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]]],
];

/** The slope and the corner are stairs to the physics, but a smooth roof to the eye. */
const ROOFS = {
  [SHAPE.SLOPE]: [['is-top', [[0, 1, 0], [1, 1, 0], [1, 0, 1], [0, 0, 1]]], ['is-right', [[1, 0, 0], [1, 0, 1], [1, 1, 0]]]],
  [SHAPE.CORNER]: [['is-left', [[0, 1, 0], [0, 0, 1], [1, 0, 1]]], ['is-top', [[0, 1, 0], [1, 0, 1], [1, 0, 0]]]],
};

export const shapeTitle = i => SHAPE_NAMES[i][0].toUpperCase() + SHAPE_NAMES[i].slice(1);

export function shapeIcon(h, shape) {
  const boxes = [...cellBoxes(makeCell(1, shape, TURN[shape] ?? 0))].sort((a, b) => a[1] - b[1] || a[0] + a[2] - b[0] - b[2]);
  const list = ROOFS[shape] ?? boxes.flatMap(faces);
  const all = list.flatMap(([, points]) => points.map(p => at(...p).split(',').map(Number))), mid = k => (Math.min(...all.map(p => p[k])) + Math.max(...all.map(p => p[k]))) / 2;
  return h('svg.build-shelf-shape', { viewBox: `${(mid(0) - 11).toFixed(1)} ${(mid(1) - 12.5).toFixed(1)} 22 25`, 'aria-hidden': 'true' }, list.map(([cls, points]) => h('polygon', { class: cls, points: points.map(p => at(...p)).join(' ') })));
}
