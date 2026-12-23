// Blueprints and Raisings on the server: library.js keeps the drawings, sites.js the buildings that many hands pour, clean.js looks at what strangers send.
import { clipCells, clipProps, mirrorClip, turnClip } from '../../shared/clip.js';
import { createCleaner } from './clean.js';
import { createLibrary } from './library.js';
import { createSites } from './sites.js';

export function setup(k) {
  const clean = createCleaner(k), library = createLibrary(k, clean);
  createSites(k, library);
  return {
    /**
     * Puts a blueprint into a room at once: a starter ("build:gate") or a saved one. at: its lowest corner. rot: quarter turns, then mirror: '', 'x' or 'z'.
     * by: user id, or null for the world itself. Returns { blocks, things }: how much really changed.
     */
    stamp(room, blueprintId, at, { rot = 0, mirror = '', by = null } = {}) {
      const { clip } = library.open(blueprintId), turned = turnClip(clip, rot), ready = mirror ? mirrorClip(turned, mirror) : turned, foot = at.map(Math.floor);
      const blocks = room.edit(clipCells(ready, foot), { by });
      let things = 0;
      for (const p of clipProps(ready, foot)) if (room.props.add({ ...p, by })) things++;
      return { blocks, things };
    },
  };
}
