// Where somebody stands when a race is over for them before its finish: on their feet before the sign that starts it, looking at it. And the note about who is racing, for whoever
// loads the page anew or comes back after the server went away: they are told, and are not found in the middle of a road. Owner: W14.4.
import { BOARDS, G } from '../../shared/site.js';

const NOTE = 'racing';                       // key in the store, under user:<id>: { world, track, slot }
const BEFORE = 3.6, APART = 1.1;             // metres between the sign and whoever reads it, and between two who do
const ARCH = [[1, 3], [-1, 3], [1, 6], [-1, 6], [0, 5]];             // the same for an arch somebody built: side of the road, metres before the line

export function createStarts(race) {
  const { k } = race, scope = id => `user:${id}`;

  /** { x, y, z, yaw } before the start of a track, or null when nobody fits there. slot: the place on the grid, so that friends do not stand in each other. */
  function placeOf(room, track, slot) {
    const sign = track.house && BOARDS.find(b => b.track === track.id), aside = (slot % 4 - 1.5) * APART;
    if (sign) return { x: sign.x + aside, y: G, z: sign.z + BEFORE, yaw: sign.yaw };
    const g = track.gates[0];
    for (const [side, back] of ARCH) {
      const u = side * (g.w / 2 + 0.6), x = g.x - g.tx * back + g.rx * u, z = g.z - g.tz * back + g.rz * u, down = race.carts.floor(room, x, g.y + 1, z, 8);
      if (down !== null) return { x, y: g.y + 1 - down, z, yaw: Math.atan2(x - g.x, z - g.z) };
    }
    return null;
  }

  return {
    /** Puts somebody there. */
    bring(room, player, track, slot = 0) {
      const at = track && placeOf(room, track, slot);
      if (at) player.teleport(at.x, at.y, at.z, at.yaw, 'race');
    },
    /** From the grid on it is written down that they race. */
    note(r) { k.store.set(scope(r.id), NOTE, { world: r.race.room.world.id, track: r.race.track.id, slot: r.slot }); },
    /** The race has an end they know of. */
    forget(userId) { k.store.del(scope(userId), NOTE); },
    /** The note of somebody who comes in, once; null when there is none, or when it is about another world. */
    take(userId, room) {
      const note = k.store.get(scope(userId), NOTE, null);
      if (!note) return null;
      k.store.del(scope(userId), NOTE);
      return note.world === room.world.id ? note : null;
    },
  };
}
