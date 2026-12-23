// Blueprints everybody has from the start, made by code: { id, title, group, about, clip() -> packed clip }.
// Stub of W05.4: one lamp gate, so that the way from the list into the world can be tried.
import { emptyClip, packClip } from './clip.js';
import { boxCells } from './volume.js';

/** Draws with block numbers into a clip: fill(min, max, cell). */
function draw(size, fn) {
  const clip = emptyClip(size), [w, , d] = size;
  fn((min, max, cell) => { const list = boxCells({ min, max }, cell); for (let i = 0; i < list.length; i += 4) clip.cells[list[i] + w * (list[i + 2] + d * list[i + 1])] = list[i + 3]; });
  return packClip(clip);
}

const SCAFFOLD = 700;

export const STARTERS = [
  {
    id: 'build:gate', title: 'Plain gate', group: 'Gates', about: 'Two posts and a beam.',
    clip: () => draw([7, 6, 1], fill => { fill([0, 0, 0], [0, 5, 0], SCAFFOLD); fill([6, 0, 0], [6, 5, 0], SCAFFOLD); fill([0, 5, 0], [6, 5, 0], SCAFFOLD); }),
  },
];
