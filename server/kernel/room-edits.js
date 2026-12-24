// Block edits: checked as a whole, applied at once, told to everyone in the same order.
import { AIR, cellNum } from '../../shared/cells.js';
import { LIMITS, roleAtLeast } from '../../shared/constants.js';
import { decodeEdits, encodeEdits, view } from '../../shared/protocol.js';
import { cellIndex } from '../../shared/voxel.js';
import { Bucket } from './net.js';

const HEAD = 12, CELL = 8;               // bytes of the frame head and of one cell
const AGAIN = 1, FRESH = 2, WAS = 2;     // second byte of a frame with two more bytes per cell, what stood there when it was built: sent after a broken line, or for the first time and then with its time
const LATE = 1500;                       // ms after which such a frame has been stuck in a broken line
// Blocks a person may change per minute. Wrights work with large brushes, visitors with their hands.
const VOLUME = { owner: [6000000, 60], editor: [3000000, 60], visitor: [200000, 60] };
const FRAMES = [160, 4];                 // edit messages per person
const TRUTH = [262144, 10];              // cells somebody whose edits were refused is told the truth about: it costs as much as building them
const FAR = 240;                         // metres along the ground from a visitor to a block. Tools reach 48, a selection from corner to corner 181
const KNOWN = 128;                       // accepted edits of a person that are remembered: more than can be on their way when a line breaks
const NEARBY = 6;                        // metres around an edit where movement is judged kindly for a moment

const REASONS = {
  none: 'Building is switched off in this world.', owner: 'Only the owner builds here. You can make a world of your own.',
  editors: 'Only the owner and invited builders build here.', everyone: 'You cannot build here.',
};

/** True when one of the cells is not a block of this server. */
const unknown = (cells, defs) => { for (let i = 3; i < cells.length; i += 4) if (cells[i] !== AIR && !defs[cellNum(cells[i])]) return true; return false; };
const outside = (cells, [sx, sy, sz]) => { for (let i = 0; i < cells.length; i += 4) if (cells[i] >= sx || cells[i + 1] >= sy || cells[i + 2] >= sz) return true; return false; };

/** Visitors build where they are. The owner and invited builders may also take back what they did at the other end of the world. */
export function tooFar(room, player, x, z) {
  return Math.hypot(x - player.x, z - player.z) > FAR && !roleAtLeast(player.user.role, 'mod') && room.kernel.worlds.role(player.id, room.world.id) === 'visitor';
}
/** The same for a whole edit, by the corners of the box around it. */
function outOfReach(room, player, cells) {
  let x0 = Infinity, x1 = 0, z0 = Infinity, z1 = 0;
  for (let i = 0; i < cells.length; i += 4) {
    if (cells[i] < x0) x0 = cells[i];
    if (cells[i] > x1) x1 = cells[i];
    if (cells[i + 2] < z0) z0 = cells[i + 2];
    if (cells[i + 2] > z1) z1 = cells[i + 2];
  }
  const far = (lo, hi, p) => (Math.abs(lo - p) > Math.abs(hi - p) ? lo : hi);
  return tooFar(room, player, far(x0, x1, player.x), far(z0, z1, player.z));
}

/** Writes cells into one room and notes what has to be saved. Returns how many really changed. */
function write(room, cells, save) {
  const { voxels, overlay, keeper } = room, { size, dirty } = voxels;
  let changed = 0;
  dirty.clear();
  for (let i = 0; i < cells.length; i += 4) {
    const x = cells[i], y = cells[i + 1], z = cells[i + 2], cell = cells[i + 3];
    if (!(x >= 0 && y >= 0 && z >= 0 && x < size[0] && y < size[1] && z < size[2])) continue;
    const old = voxels.set(x, y, z, cell);
    if (old !== cell) changed++;
    if (save && overlay.empty) continue;
    const chunk = voxels.chunkIndex(x >> 5, y >> 5, z >> 5), index = cellIndex(x, y, z);
    if (!save) { if (old !== cell) overlay.put(chunk, index, old, cell); }
    else {
      overlay.drop(chunk, index);
      keeper.touch(chunk);                                   // the picture may be the same and the saved cell still another
    }
  }
  if (save) for (const chunk of dirty) keeper.touch(chunk);
  dirty.clear();
  return changed;
}

/** Blocks may appear right where somebody walks: do not take that for walking through walls. */
function excuse(room, cells) {
  if (!room.list.length) return;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < cells.length; i += 4) {
    if (cells[i] < x0) x0 = cells[i];
    if (cells[i] > x1) x1 = cells[i];
    if (cells[i + 2] < z0) z0 = cells[i + 2];
    if (cells[i + 2] > z1) z1 = cells[i + 2];
  }
  for (const p of room.list) if (p.x > x0 - NEARBY && p.x < x1 + NEARBY && p.z > z0 - NEARBY && p.z < z1 + NEARBY) p._move.excuse();
}

/** asker: the player whose browser waits to hear that the edit was accepted, even when nothing was different. */
function apply(room, cells, { save, by, frame, asker }) {
  const changed = write(room, cells, save), { kernel, keeper } = room;
  if (!changed) { if (asker) kernel.net._sendRaw(asker, frame); return 0; }
  room.sendBinary(frame);
  excuse(room, cells);
  if (save) for (const other of keeper.others(room)) {
    if (write(other, cells, true)) { other.sendBinary(encodeEdits(0, 0, cells)); excuse(other, cells); }
  }
  kernel.metrics.count('edits.cells', changed);
  kernel.bus.emit('edit', { room, userId: by, cells, count: changed });
  return changed;
}

/** room.edit of the API: trusted cells of a module, of any length. Wrong ones are left out. */
export function editByModule(room, input, { by = null, save = room.saves } = {}) {
  if (!input?.length) return 0;
  if (input.length % 4) throw new Error('room.edit needs a flat list [x, y, z, cell, ...]');
  const { size } = room.voxels, { defs } = room.kernel.blockInfo, author = room.players.get(by)?.netId ?? 0;
  const good = [];
  let changed = 0;
  const flush = () => { if (good.length) changed += apply(room, Uint16Array.from(good), { save, by, frame: encodeEdits(0, author, good) }); good.length = 0; };
  for (let i = 0; i < input.length; i += 4) {
    const x = Math.floor(input[i]), y = Math.floor(input[i + 1]), z = Math.floor(input[i + 2]), cell = cellNum(input[i + 3]) ? input[i + 3] & 0xffff : AIR;
    if (!(x >= 0 && y >= 0 && z >= 0 && x < size[0] && y < size[1] && z < size[2]) || (cell && !defs[cellNum(cell)])) continue;
    good.push(x, y, z, cell);
    if (good.length === LIMITS.editBatch * 4) flush();
  }
  flush();
  return changed;
}

/** What stood in the cells when the builder saw them last, for a frame that comes late; null for all others. */
function stoodThere(bytes, count, now) {
  const d = view(bytes), kind = d.getUint8(1), age = (Math.round(now) - d.getUint16(2, true)) & 0xffff;
  if (kind !== AGAIN && !(kind === FRESH && age > LATE && age < 0x8000)) return null;
  const was = new Uint16Array(count);
  for (let i = 0; i < count; i++) was[i] = d.getUint16(HEAD + count * CELL + i * WAS, true);
  return was;
}
/** Sorts the cells of such a frame: those nobody has touched since, and the true state of the others. What is already as wished counts as untouched. */
function sortOut(room, cells, was) {
  const mine = [], theirs = [];
  for (let i = 0; i < cells.length; i += 4) {
    const x = cells[i], y = cells[i + 1], z = cells[i + 2], now = room.voxels.get(x, y, z);
    if (now === was[i / 4] || now === cells[i + 3]) mine.push(x, y, z, cells[i + 3]); else theirs.push(x, y, z, now);
  }
  return { mine: Uint16Array.from(mine), theirs };
}

/** A frame of block edits from a browser. Everything in it happens, or nothing. Only of one that comes late cells may be left out: where somebody else has built meanwhile. */
export function editByPlayer(room, player, bytes) {
  const { kernel } = room, { net, worlds, now } = kernel;
  if (bytes.byteLength < HEAD || view(bytes).getUint32(8, true) !== (bytes.byteLength - HEAD) / (view(bytes).getUint8(1) ? CELL + WAS : CELL)) kernel.fail('short EDITS');
  const { opId, cells } = decodeEdits(bytes), count = cells.length / 4, was = stoodThere(bytes, count, now()), { user } = player;
  if (!count) return;

  /** The cells of this edit as they are now. */
  const tellTruth = (op, author) => {
    player._truth ??= new Bucket(TRUTH, now());
    if (!player._truth.take(now(), Math.min(count, LIMITS.editBatch))) return false;
    const truth = [], [sx, sy, sz] = room.voxels.size;
    for (let i = 0; i < cells.length && truth.length < LIMITS.editBatch * 4; i += 4) {
      const x = cells[i], y = cells[i + 1], z = cells[i + 2];
      if (x < sx && y < sy && z < sz) truth.push(x, y, z, room.voxels.get(x, y, z));
    }
    if (truth.length) net._sendRaw(player, encodeEdits(op, author, truth));
    return true;
  };
  const refuse = reason => {
    kernel.metrics.count('edits.refused');
    player.send('edit.reject', { op: opId, reason });
    tellTruth(0, 0);
  };
  // The line broke before the answer came, and the page sent it again. It has happened, and somebody else may have built there since.
  const name = `${opId} ${cells[0]} ${cells[1]} ${cells[2]} ${count}`;      // a large edit comes in several frames with one number
  if (player._edits.has(name) && tellTruth(opId, player.netId)) return;

  player._frames ??= new Bucket(FRAMES, now());
  if (!player._frames.take(now())) { refuse('A little slower, please.'); return; }
  if (count > LIMITS.editBatch) { refuse(`At most ${LIMITS.editBatch} blocks at once.`); return; }
  for (let i = 3; i < cells.length; i += 4) if (cellNum(cells[i]) === AIR) cells[i] = AIR;      // air has no shape
  if (outside(cells, room.voxels.size)) { refuse('The world ends here.'); return; }
  if (unknown(cells, kernel.blockInfo.defs)) { refuse('This server does not know one of these blocks.'); return; }
  if (!worlds.can(user, room.world, 'build', { room, cells })) { refuse(worlds._why() || REASONS[room.world.rules.build]); return; }
  if (outOfReach(room, player, cells)) { refuse('That is too far away. Go closer and try again.'); return; }
  player._volume ??= new Bucket(VOLUME[roleAtLeast(user.role, 'mod') ? 'owner' : worlds.role(player.id, room.world.id)] ?? VOLUME.visitor, now());
  if (!player._volume.take(now(), count)) { refuse('That is a lot of blocks for one minute. Take a breath and go on.'); return; }

  let good = cells, all = true;
  if (was) {
    const { mine, theirs } = sortOut(room, cells, was);
    if (theirs.length) { good = mine; all = false; net._sendRaw(player, encodeEdits(0, 0, theirs)); }      // first the truth, then the answer: the page takes back whatever the answer leaves out
  }
  const frame = Buffer.allocUnsafe(HEAD + good.length * 2);  // the same bytes with the author written in, and air made plain
  frame.set(bytes.subarray(0, HEAD));
  frame[1] = 0;
  frame.writeUInt16LE(player.netId, 2);
  frame.writeUInt32LE(good.length / 4, 8);
  Buffer.from(good.buffer, good.byteOffset, good.byteLength).copy(frame, HEAD);
  apply(room, good, { save: room.savesFor(user), by: player.id, frame, asker: player });
  if (!all) return;                                          // should it come once more, it is told the same again
  player._edits.add(name);
  if (player._edits.size > KNOWN) player._edits.delete(player._edits.values().next().value);
}
