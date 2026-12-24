// The trial of Memory, on the server. Its answer never leaves this folder. Owner: W13.3.
//
// Whoever walks into a memory has been in it: the server looks at where they stand, a browser is never asked. The note memory.rooms keeps it for ever.
import { TAPE } from '../shared/defs/common.js';
import { CITY, MARK, PROP, SLUG } from '../shared/ids.js';
import { CORNER, FLOOR, MEMORY, ROOMS, X0, inBox } from '../shared/defs/memory.js';
import { createEvening } from './memory/evening.js';
import { TAPES, notYet } from './memory/lines.js';

const SEEN = 'memory.rooms';
const LOOK_MS = 250, AGAIN_MS = 90000, SEA_MS = 5000;   // a tape speaks by itself again only after so long
const RIDDLE = 'They have tidied her room. Put it back.';
const HOUSE = 'hunt';

export function create(hunt) {
  const { k, engine } = hunt;
  const known = userId => engine.note(userId, SEEN, []).filter(id => ROOMS.some(r => r.id === id));
  const seenAll = userId => known(userId).length === ROOMS.length;
  const missingNames = userId => { const got = new Set(known(userId)); return ROOMS.filter(r => !got.has(r.id)).map(r => r.name); };
  const evening = createEvening(hunt, { seenAll, missingNames });
  const isShop = room => hunt.inWorld(room, SLUG.shop);

  // ── who is where ────────────────────────────────────────────────────────
  const show = (userId, more = {}) => k.net.toUser(userId, MEMORY.seen, { rooms: known(userId), fresh: null, line: '', ...more });
  function walkedInto(player, r) {
    const spoke = player.data.huntTapes ??= {}, now = k.now(), fresh = !known(player.id).includes(r.id);
    if (fresh) engine.setNote(player.id, SEEN, [...known(player.id), r.id]);
    const line = fresh || now - (spoke[r.id] ?? 0) > AGAIN_MS ? TAPES[r.id] : '';
    if (line) spoke[r.id] = now;
    show(player.id, { fresh: fresh ? r.id : null, line });
    if (fresh) evening.settle(player.id);                              // the last room was all that a quarter was waiting for
  }
  function look(room) {
    const round = evening.isEvening(room);
    for (const player of room.players.values()) {
      const r = ROOMS.find(one => inBox(one.box, player.x, player.z)) ?? null;
      if (r?.id !== player.data.huntRoom) { player.data.huntRoom = r?.id; if (r) walkedInto(player, r); }
      ashore(player);
      if (!evening.inside(player)) continue;
      if (round) evening.late(room, player);
      else if (!player.data.huntLost) lost(player);
    }
  }
  /** There are ladders on the pier. Whoever does not find one in the dark water is put back on the planks. */
  function ashore(player) {
    if (player.y > FLOOR - 2) { player.data.huntSea = 0; return; }
    player.data.huntSea ||= k.now();
    if (k.now() - player.data.huntSea < SEA_MS) return;
    player.data.huntSea = 0;
    player.teleport(Math.max(X0 + 14, Math.min(X0 + 47, player.x)), FLOOR, 64.5, player.yaw, 'sea');
    k.net.toUser(player.id, MEMORY.told, { text: 'The sea puts you back on the planks. It has done this before.' });
  }
  /** Behind the shutter of the common copy there is nothing. Who gets there, after a restart or by a trick, is brought to their own evening or back in front of it. */
  function lost(player) {
    player.data.huntLost = true;
    if (seenAll(player.id)) evening.enter(player, [player.x, player.y, player.z, player.yaw]).catch(err => { player.data.huntLost = false; k.log.warn('An evening could not be opened again:', err.message); });
    else { const m = player.room.world.marks.shutter[0]; player.teleport(m.x, m.y, m.z, 0, 'shutter'); player.data.huntLost = false; }
  }

  k.bus.on('room:open', ({ room }) => {
    if (isShop(room)) room.every(LOOK_MS, () => look(room));
    if (hunt.inWorld(room, CITY)) front(room);
  });
  k.bus.on('room:join', ({ room, player }) => { if (isShop(room)) show(player.id); });

  // ── the front in the city ───────────────────────────────────────────────
  function front(room) {
    const m = room.world.marks[MARK.shop]?.[0], yaw = m?.data?.yaw ?? 0;
    if (!m || !k.worlds.bySlug(SLUG.shop) || room.props.all('hunt:roof-sign').length) return;
    room.props.add({ type: 'core:portal', x: m.x, y: m.y, z: m.z, yaw, by: HOUSE, data: { world: SLUG.shop, accent: '#ff4f7b' } }, { save: false });
    // The house turns its back to the terrace, so the roof says what it is and where the door is.
    room.props.add({ type: 'hunt:roof-sign', x: m.x - 3.2, y: m.y + 13.4, z: m.z, yaw: yaw + Math.PI, by: HOUSE }, { save: false });
    // Whoever comes down from the terrace stands before the wall of the south side. It has no door, but it can say where one is.
    const x = m.x - 3.5, y = m.y + 3.1, z = m.z + 10, solid = dz => room.voxels.get(Math.floor(x), Math.floor(y), Math.floor(z) + dz) !== 0;
    if (solid(-1) && !solid(0)) room.props.add({ type: PROP.label, x, y, z: z + 0.02, yaw: 0, by: HOUSE, data: { text: 'Door: left, round the corner.', color: TAPE.rose, size: 0.8 } }, { save: false });
  }

  // ── doors and tapes ─────────────────────────────────────────────────────
  k.props.handle('hunt:shutter', {
    async use(room, prop, player) {
      const missing = missingNames(player.id);
      if (missing.length) k.fail(notYet(missing));
      await evening.enter(player);
      return {};
    },
  });
  k.props.handle('hunt:tape', {
    use(room, prop) {
      const r = ROOMS.find(one => inBox(one.box, prop.x, prop.z));
      return { line: TAPES[r?.id] ?? '' };
    },
  });
  k.props.handle('hunt:small-door', {
    async use(room, prop, player) {
      const missing = hunt.trials.get('craft')?.missing?.();
      if (missing) k.fail(missing);
      await hunt.rounds.start(player, SLUG.unfinished, { prefix: 'craft', title: 'the Unfinished World' });
      return {};
    },
  });

  // ── what the journal says ───────────────────────────────────────────────
  hunt.trials.set('memory', {
    riddle: RIDDLE,
    missing: () => (k.worlds.bySlug(SLUG.shop) ? null : 'The Repair Shop is not on this server.'),
    hints(userId) {
      const missing = missingNames(userId);
      if (missing.length) return [missing.length === ROOMS.length ? 'Her shop has four doorways. Each is an evening she remembered.' : `You have not been in ${missing.join(', ')} yet.`];
      const out = ['The same person lives in every room.'];
      if (evening.tries(userId) >= 5) out.push('Do not read. Look what is the same everywhere.');
      return out;
    },
    next(userId) {
      const left = missingNames(userId).length;
      if (left) return { text: left === ROOMS.length ? 'Four doorways in her Repair Shop lead into evenings she remembered.' : `${left === 1 ? 'One of her rooms is' : `${['', '', 'Two', 'Three'][left]} of her rooms are`} still waiting in the Repair Shop.`, go: { world: SLUG.shop, mark: 'bench', label: 'The Repair Shop' } };
      return { text: RIDDLE, go: { world: SLUG.shop, mark: 'shutter', label: 'The grey shutter' } };
    },
  });
  return {
    /** The city may have been opened before this part listened. */
    start() { for (const room of k.rooms.all()) if (hunt.inWorld(room, CITY)) front(room); },
  };
}
