// Stub of W05.4: stamps starter blueprints. Saved blueprints and Raisings come here.
import { clipCells, turnClip, unpackClip } from '../../shared/clip.js';

export function setup(k) {
  return {
    /** Puts a blueprint into a room at once. at: its lowest corner. rot: quarter turns. by: user id, or null for the world itself. */
    stamp(room, blueprintId, at, { rot = 0, by = null } = {}) {
      const def = k.reg.kind('blueprints').get(blueprintId);
      if (!def) k.fail('This blueprint does not exist any more.');
      room.edit(clipCells(turnClip(unpackClip(def.clip()), rot), at), { by });
    },
  };
}
