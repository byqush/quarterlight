// The very first block of a visit. Whoever presses the build key for the first time mostly looks at the horizon, where nothing is within reach, and would see
// no block at all. So, until something has been built, the block hangs on the ground a few steps ahead: seen at once, and one click puts it there.
// From then on only the crosshair counts, because now there is something to aim at. A finger needs none of it: it points at the ground itself.
import { LIMIT } from '../../shared/ids.js';

const STEPS = [4.5, 3.5, 5.5, 6.5];    // metres in front of the player, the best one first
const SKY = 0.4;                       // whoever looks up more steeply than this means the sky
const ABOVE = 2.5, BELOW = 8;          // metres above and below the feet in which the ground is looked for
const DOWN = [0, -1, 0], SOLID = { solid: true };       // the ground, not the box around a bush

export function createFront(app, core) {
  const { aim } = core, from = [0, 0, 0];
  const front = { kind: 'front', cell: [0, 0, 0], at: [0, 0, 0], value: 0, normal: [0, 1, 0], point: [0, 0, 0], height: 0, inside: true };

  /** A spot like aim, or null when it is not needed or there is no ground ahead. */
  return function find() {
    if (core.glass || aim.kind !== 'none' || core.history.undos || core.history.redos || app.player.mode !== 'walk' || aim.dir[1] > SKY) return null;
    const p = app.player, flat = Math.hypot(aim.dir[0], aim.dir[2]), { world } = app.voxels;
    if (!world || flat < 0.3) return null;
    for (const far of STEPS) {
      from[0] = p.x + aim.dir[0] / flat * far; from[1] = p.y + ABOVE; from[2] = p.z + aim.dir[2] / flat * far;
      const hit = app.physics.ray(from, DOWN, Math.min(LIMIT.reach, ABOVE + BELOW), SOLID);
      if (hit?.kind !== 'block' || hit.point[1] > p.y + ABOVE - 0.5) continue;             // on a bench or inside a wall is no place to begin
      for (let i = 0; i < 3; i++) { front.point[i] = hit.point[i]; front.cell[i] = hit.block[i]; front.at[i] = hit.block[i] + (i === 1 ? 1 : 0); }
      front.value = hit.cell;
      if (world.inside(front.at[0], front.at[1], front.at[2])) return front;
    }
    return null;
  };
}
