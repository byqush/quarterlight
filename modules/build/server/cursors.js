// Passes on what builders point at (OP.CURSOR) to the others in the room. Nothing of it is kept, and nothing of it is believed:
// a frame that is not exactly what our own page would send is dropped, and the name on it is always written here.
import { OP } from '../shared/ids.js';
import { FRAME_MAX, decodeCursor } from '../shared/cursor.js';

const RATE = [24, 2];                    // the page sends ten a second at most

export function setup(k) {
  k.net.binary(OP.CURSOR, { rate: RATE, room: true }, ({ room, player, user }, bytes) => {
    if (room.players.size < 2) return;
    const good = bytes.byteLength <= FRAME_MAX && decodeCursor(bytes, room.voxels.size) !== null;
    // Who may not build has nothing to point at: otherwise a visitor could draw boxes across a world that is not theirs.
    if (!good || !k.worlds.can(user, room.world, 'build', { room })) { k.metrics.count('build.cursors.dropped'); return; }
    const frame = Buffer.from(bytes);    // a copy: the bytes belong to the socket
    frame.writeUInt16LE(player.netId, 2);
    room.sendBinary(frame, { except: player.id });
  });
  return {};
}
