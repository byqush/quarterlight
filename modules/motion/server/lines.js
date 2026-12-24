// Rails and wires as the server believes them: nobody slides or hangs without a line, and whoever does may leave it fast and high. Owner: W03.2.
import { RIDE } from '../shared/ids.js';

const SPEED = 25;                        // metres per second one may take along from a line, at rules.speed 1
const EVERY = 300;                       // ms between two permissions for the same rider

export function lines(k, motion) {
  const near = {};

  /**
   * The check of the kernel counts heights from the last ground a body touched. A rail ten metres up is no ground to it, so a jump from there would be
   * taken for flying. Who is really on a line gets the speed and the height it gives.
   */
  function allow(player, m, now) {
    player.holds();
    if (now - (m.linesAt ?? -1e9) < EVERY) return;
    m.linesAt = now;
    player.allowSpeed(SPEED * player.room.world.rules.speed, 100);
  }
  const claim = (kind, up) => (room, player, m, now) => {
    if (!room.colliders.lineNear(player.x, player.y + up, player.z, RIDE.near, near, kind)) return false;
    allow(player, m, now);
    return true;
  };
  motion.claim('grind', claim('rail', 0));
  motion.claim('hook', claim('wire', RIDE.hang));
}
