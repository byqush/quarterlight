// The shared helpers that every tool stands on: shapes, turning, mirrors, clips as text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cellBoxes, makeCell } from '../../../shared/cells.js';
import { ballCells, boxCells, boxOf, clipBox, lineCells, tubeCells, volumeOf } from '../shared/volume.js';
import { HELP } from '../shared/help.js';
import { mirrorCell, orient, turnCell } from '../shared/orient.js';
import { clipCells, cutClip, emptyClip, mirrorClip, packClip, turnClip, unpackClip } from '../shared/clip.js';

const all = [];
for (let shape = 0; shape < 8; shape++) for (let rot = 0; rot < 4; rot++) for (const flip of [false, true]) all.push(makeCell(5, shape, rot, flip));

/** Which of 8 x 8 x 8 points of a cell are filled: the truth about its form, whatever the numbers say. */
function solid(cell, map = (x, y, z) => [x, y, z]) {
  const boxes = cellBoxes(cell), out = [];
  for (let i = 0; i < 512; i++) {
    const [x, y, z] = map((i % 8 + 0.5) / 8, ((i >> 3) % 8 + 0.5) / 8, ((i >> 6) + 0.5) / 8);
    out.push(boxes.some(b => x > b[0] && y > b[1] && z > b[2] && x < b[3] && y < b[4] && z < b[5]) ? 1 : 0);
  }
  return out.join('');
}

test('a turned block has the form of the turned block', () => {
  for (const cell of all) assert.equal(solid(turnCell(cell, 1)), solid(cell, (x, y, z) => [1 - z, y, x]), `cell ${cell.toString(16)}`);
});

test('a mirrored block has the form seen in the mirror', () => {
  const maps = { x: (x, y, z) => [1 - x, y, z], y: (x, y, z) => [x, 1 - y, z], z: (x, y, z) => [x, y, 1 - z] };
  for (const cell of all) for (const axis of ['x', 'z']) assert.equal(solid(mirrorCell(cell, axis)), solid(cell, maps[axis]), `cell ${cell.toString(16)} in ${axis}`);
  for (const cell of all) for (const axis of ['x', 'y', 'z']) assert.equal(mirrorCell(mirrorCell(cell, axis), axis), cell);
});

test('clips: four turns and two mirrors change nothing, and nothing is lost on the way through text', () => {
  const clip = emptyClip([5, 3, 4]);
  for (let i = 0; i < clip.cells.length; i++) clip.cells[i] = i % 3 ? all[i % all.length] : 0;
  clip.props.push({ type: 'core:bench', x: 1.5, y: 1, z: 0.5, yaw: 0.5, scale: 1, data: { a: 1 } });
  const same = (a, b) => { assert.deepEqual(a.size, b.size); assert.deepEqual([...a.cells], [...b.cells]); a.props.forEach((p, i) => { for (const k of ['x', 'y', 'z', 'yaw']) assert.ok(Math.abs(p[k] - b.props[i][k]) < 1e-9, k); }); };
  same(turnClip(clip, 4), clip);
  same(turnClip(turnClip(clip, 1), 3), clip);
  for (const axis of ['x', 'z']) same(mirrorClip(mirrorClip(clip, axis), axis), clip);
  same(unpackClip(JSON.parse(JSON.stringify(packClip(clip)))), clip);
  assert.deepEqual(turnClip(clip, 1).size, [4, 3, 5]);
});

test('a prop stays on the block it stood on when the clip is turned', () => {
  const clip = emptyClip([4, 1, 2]);
  clip.cells[3 + 4 * 1] = 9;                                                    // the block in the corner x 3, z 1
  clip.props.push({ type: 'core:bench', x: 3.25, y: 1, z: 1.5, yaw: 0, scale: 1, data: {} });
  for (let n = 0; n < 4; n++) for (const axis of [null, 'x', 'z']) {
    const c = axis ? mirrorClip(turnClip(clip, n), axis) : turnClip(clip, n), at = c.cells.findIndex(v => (v & 1023) === 9);
    assert.deepEqual([Math.floor(c.props[0].x), Math.floor(c.props[0].z)], [at % c.size[0], Math.floor(at / c.size[0])]);
  }
});

test('clips from strangers are checked', () => {
  const good = packClip(emptyClip([4, 4, 4]));
  for (const bad of [null, {}, { ...good, v: 2 }, { ...good, size: [4, 4] }, { ...good, size: [9999, 1, 1] }, { ...good, size: [4, 4, 5] }, { ...good, cells: '***' }, { ...good, cells: 'AAAA' }, { ...good, props: [{ type: 'a:b', x: 900, y: 0, z: 0 }] }]) {
    assert.throws(() => unpackClip(bad), err => err.expose === true && /blueprint cannot be read/.test(err.message));
  }
});

test('shapes of cells', () => {
  const box = boxOf([9, 2, 9], [0, 0, 0]), count = cells => cells.length / 4;
  assert.equal(volumeOf(box), 300);
  assert.equal(count(boxCells(box, 1)), 300);
  assert.equal(count(boxCells(box, 1, { hollow: true })), 300 - 8 * 8);
  assert.equal(count(boxCells(box, 1, { frame: true })), 4 * 8 * 2 + 4 * 1 + 8);
  assert.equal(count(ballCells(boxOf([0, 0, 0], [2, 2, 2]), 1)), 19);
  assert.ok(count(ballCells(boxOf([0, 0, 0], [8, 8, 8]), 1, { hollow: true })) < count(ballCells(boxOf([0, 0, 0], [8, 8, 8]), 1)));
  assert.equal(count(tubeCells(boxOf([0, 0, 0], [0, 4, 0]), 1)), 5);
  assert.equal(count(lineCells([0, 0, 0], [5, 2, -9], 1)), 10);
  assert.equal(clipBox(boxOf([-5, 0, 0], [-1, 3, 3]), [32, 32, 32]), null);
  assert.deepEqual(clipBox(boxOf([-5, 0, 0], [40, 3, 3]), [32, 32, 32]), { min: [0, 0, 0], max: [31, 3, 3] });
});

test('orientation when placing: stairs rise away from the player, slabs go to the half that was pointed at', () => {
  const north = [0, -0.4, -1];
  assert.equal(orient(5, 2, { look: north, normal: [0, 1, 0] }), makeCell(5, 2, 2, false));
  assert.equal(orient(5, 1, { look: north, normal: [0, 0, 1], height: 0.8 }), makeCell(5, 1, 0, true));
  assert.equal(orient(5, 1, { look: north, normal: [0, 0, 1], height: 0.2 }), makeCell(5, 1, 0, false));
  assert.equal(orient(5, 1, { look: north, normal: [0, -1, 0] }), makeCell(5, 1, 0, true));
});

test('cutting and putting down again gives the same cells', () => {
  const cells = new Map(), world = { get: (x, y, z) => cells.get(`${x},${y},${z}`) ?? 0 };
  cells.set('4,1,4', 7); cells.set('5,2,6', all[9]);
  const clip = cutClip(world, boxOf([4, 1, 4], [5, 2, 6]), [{ id: 'p', type: 'core:bench', x: 4.5, y: 1, z: 4.5, yaw: 0, scale: 1, data: {} }, { id: 'q', type: 'core:bench', x: 9, y: 1, z: 4, yaw: 0, scale: 1, data: {} }]);
  assert.equal(clip.props.length, 1);
  assert.deepEqual(clipCells(clip, [4, 1, 4]), [4, 1, 4, 7, 5, 2, 6, all[9]]);
});

test('the handbook names no key, no button and no wheel by itself: it asks for the sign of the device', () => {
  for (const { id, body } of HELP) assert.doesNotMatch(body.replace(/\[\[[^\]]+\]\]/g, ''), /number keys?|\bwheel\b|\bAlt\b|\bCtrl\b|\bShift\b|left does|right takes/i, id);
});
