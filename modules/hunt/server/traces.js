// What Ida left behind, all over the platform: puts it down whenever a room opens, and hands out its words to whoever stands before it. Owner: W13.5.
//
// The words are in traces/book.js, the places in traces/places.js. The one trace without a thing is the label on the first marquee somebody has lit: it is
// told to that person alone, and read with MSG.trace.
import { CITY, MSG, PROP, SCHEMA } from '../shared/ids.js';
import { TRACE } from '../shared/defs/traces.js';
import { book } from './traces/book.js';
import { thingFor } from './traces/places.js';

const LIT = 'lit', NOTE = 'traces.lit';      // the trace, and the note: the world whose marquee carries the label
const SLOT = 'worlds:slot', SHINES = 'worlds.lit';     // the marquee of a world and the key in the state of its room, see modules/worlds
const NEAR = 6;                              // metres
const ROUND_IT = 10, ONCE_MS = 30000;        // metres around a tape in which the party hears it, too; two hands on it in one moment do not start it twice
const SETTLE_MS = 150;                       // others put their things down in the same moment: first come, first served, and they come first
const SHOW_MS = 9000, ARRIVE_MS = 1500;      // the label is not there before the lights have finished, and not before somebody has arrived
const STICKS = ['LIT.', 'KNEW YOU WOULD. IDA.'];

export function create(hunt) {
  const { k, engine } = hunt;
  hunt.book = book;

  // ── putting things down ─────────────────────────────────────────────────
  function put(room) {
    if (room.closed || room.props.all().some(p => (p.type === PROP.machine || p.type === PROP.note) && p.by === null)) return;
    let thing = null;
    try { thing = thingFor(room, k.reg, book); } catch (err) { k.log.warn(`No place for a trace in ${room.world.slug}:`, err); }
    if (thing) room.props.add(thing, { save: false });
    else if (room.world.slug === CITY) k.log.warn('The answering machine has no place in the city: neither "ida-first" nor "lookout" is there.');
  }
  k.bus.on('room:open', ({ room }) => {
    if (!room.world.system) return;
    if (room.world.slug === CITY) put(room); else room.after(SETTLE_MS, () => put(room));
  });

  // ── handing out the words ───────────────────────────────────────────────
  /** The one answer to every way of finding something. fresh: it is new to them. */
  function reveal(userId, id) {
    const t = book.get(id);
    if (!t) k.fail('There is nothing on it any more.');
    const fresh = engine.clue(userId, id);
    return { id, kind: t.kind, title: t.title, text: t.text, fresh };
  }
  const away = (p, player) => Math.hypot(p.x - player.x, p.y - player.y, p.z - player.z);
  const ears = new WeakMap();                                          // player -> { id, at } the tape that ran beside them last
  /** A tape is heard by everybody who stands around it with the one who started it. It is theirs as well, and it runs from its beginning for all of them. */
  function together(room, prop, player) {
    const t = book.get(prop.data.trace), now = k.now();
    if (t?.kind !== 'tape') return;
    ears.set(player, { id: t.id, at: now });
    for (const id of k.tryUse('social')?.party?.(player.id)?.members ?? []) {
      const p = id === player.id ? null : room.players.get(id), last = p && ears.get(p);
      if (!p || away(prop, p) > ROUND_IT || (last?.id === t.id && now - last.at < ONCE_MS)) continue;
      ears.set(p, { id: t.id, at: now });
      try { p.send(TRACE.heard, { ...reveal(id, t.id), prop: prop.id }); } catch (err) { k.log.error('A tape was not heard by a friend:', err); }
    }
  }
  for (const type of [PROP.machine, PROP.note]) {
    k.props.handle(type, { use(room, prop, player) { const told = reveal(player.id, prop.data.trace); together(room, prop, player); return told; } });
  }

  /** Does this player stand before that trace right now? */
  function before(player, id) {
    if (!player) return false;
    const { room } = player;
    if (id === LIT) return room.world.id === labelled(player.id)?.id && !!room.state.get(SHINES) && room.props.all(SLOT).some(p => away(p, player) < NEAR);
    return room.props.all().some(p => (p.type === PROP.machine || p.type === PROP.note) && p.data.trace === id && away(p, player) < NEAR);
  }
  k.net.on(MSG.trace, { schema: SCHEMA.trace, rate: [20, 10], room: true }, (ctx, { id }) => {
    if (!book.get(id)) k.fail('There is nothing like that.');
    if (!before(ctx.player, id)) k.fail('You are not standing in front of it. Go there and look at it.');
    return reveal(ctx.user.id, id);
  });

  // ── the label on one's own marquee ──────────────────────────────────────
  function labelled(userId) {
    const id = engine.note(userId, NOTE, null), world = id && k.worlds.get(id);
    return world?.ownerId === userId ? world : null;
  }
  function stick(userId) {
    const player = k.rooms.playerOf(userId), world = labelled(userId);
    if (!player || !world || player.room.world.id !== world.id || !player.room.state.get(SHINES)) return;
    const slot = player.room.props.all(SLOT)[0];
    if (slot) player.send(TRACE.stuck, { id: LIT, prop: slot.id, lines: STICKS });
  }
  k.bus.on('worlds:ignite', ({ world, userId }) => {
    if (world.ownerId !== userId || labelled(userId)) return;
    engine.setNote(userId, NOTE, world.id);
    k.after(SHOW_MS, () => stick(userId));
  });
  k.bus.on('room:join', ({ room, player }) => {
    if (room.world.ownerId !== player.id) return;
    // Somebody whose marquee burned before the Hunt began finds the label, too.
    if (!labelled(player.id) && room.state.get(SHINES)) engine.setNote(player.id, NOTE, room.world.id);
    room.after(ARRIVE_MS, () => stick(player.id));
  });

  return { start() { for (const room of k.rooms.all()) put(room); } };
}
