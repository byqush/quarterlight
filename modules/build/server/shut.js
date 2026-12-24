// Whoever is built in by others is told, and can climb out: somebody who may not build has no other way than the menu.
// The page only asks. That others closed the room, that it is closed still, and where the way up ends is seen here.
import { MSG } from '../shared/ids.js';
import { HOLLOW_REACH, hollowAt } from '../shared/hollow.js';

const SKIN = 0.02;                       // standing on a block is not standing in it

export function setup(k) {
  const hollowOf = ({ voxels }, p) => hollowAt([Math.floor(p.x), Math.floor(p.y + SKIN), Math.floor(p.z)], (x, y, z) => !voxels.solid(x, y, z));

  k.bus.on('edit', ({ room, userId, cells }) => {
    if (!userId || room.list.length < 2) return;                                  // walls that a machine of a game moves are part of that game
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < cells.length; i += 4) {
      const x = cells[i], y = cells[i + 1], z = cells[i + 2];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    const R = HOLLOW_REACH;
    for (const p of room.list) {
      if ((p.id === userId && !p.data.buildShut) || p.x < x0 - R || p.x > x1 + R + 1 || p.z < z0 - R || p.z > z1 + R + 1 || p.y < y0 - R || p.y > y1 + R + 1) continue;
      const hollow = hollowOf(room, p);
      if (!hollow) { p.data.buildShut = false; continue; }
      if (p.data.buildShut || p.id === userId) continue;
      let theirs = false;                                                         // a wall of this very room, not one beside it
      for (let i = 0; i < cells.length && !theirs; i += 4) theirs = cells[i + 3] !== 0 && hollow.beside(cells[i], cells[i + 1], cells[i + 2]);
      if (!theirs) continue;
      p.data.buildShut = true;
      p.send(MSG.SHUT, { by: k.users.get(userId)?.name ?? 'Somebody' });
    }
  });

  k.net.on(MSG.OUT, { schema: {}, rate: [6, 10], room: true }, ({ room, player }) => {
    const hollow = player.data.buildShut ? hollowOf(room, player) : null;
    player.data.buildShut = false;
    if (!hollow) return { out: false };                                           // somebody has opened it meanwhile
    const { x, z } = player, { voxels, space } = room;
    for (let y = hollow.top + 2; y <= voxels.size[1]; y++) {
      if (!voxels.solid(Math.floor(x), y - 1, Math.floor(z)) || !space.fits(x, y + 0.01, z)) continue;
      player.teleport(x, y + 0.01, z, player.yaw, 'freed');
      return { out: true };
    }
    player.respawn();
    return { out: true };
  });
  return {};
}
