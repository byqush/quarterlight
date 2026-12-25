// The one next thing, the High Board, and the gift of the fourth quarter. Owner: W13.1.
import { CITY, MARK, PROP, SLUG } from '../shared/ids.js';
import { nextStep } from './journal/next.js';
import { createFriends } from './journal/folk.js';
import { createGift } from './journal/gift.js';
import { createBoard } from './journal/board.js';

const SEEN = 'journal.shop';           // a note: this person has stood in the Repair Shop
const STAND = 1.8;                     // metres in front of a thing, where one stands to look at it
const EYES = 2.3;                      // metres above the ground, where a mark hangs over a place

export function create(hunt) {
  const { k, engine } = hunt, friends = createFriends(hunt), gift = createGift(hunt), board = createBoard(hunt);

  /**
   * Turns the name of a mark into places. at: where one arrives, a step in front of what stands there, with the yaw to look at it; point: the thing itself.
   * null when that world is not on this server.
   */
  function place(go, thing = null, by = null) {
    if (!go) return null;
    const world = k.worlds.bySlug(go.world);
    if (!world) return null;
    const m = thing ?? (go.mark ? world.marks[go.mark]?.[0] : go.prop ? nearest(go.prop, by) : null);
    if (!m) return go;
    const yaw = m.yaw ?? m.data?.yaw ?? 0;
    return { ...go, at: [m.x + Math.sin(yaw) * STAND, m.y, m.z + Math.cos(yaw) * STAND], yaw, point: [m.x, m.y + EYES, m.z] };
  }

  const standing = type => k.rooms.byWorld(k.worlds.bySlug(CITY)?.id)[0]?.props.all(type) ?? [];
  /** The one nearest to this player when they are in the city: the townsfolk put their own mark over the same one. */
  function nearest(type, by) {
    const all = standing(type), me = by && k.rooms.playerOf(by);
    if (me?.room.world.slug !== CITY) return all[0] ?? null;
    const far = p => Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z);
    return all.reduce((best, p) => (!best || far(p) < far(best) ? p : best), null);
  }
  /** The machine that rings, where it really stands: the terrace has a mark for it only later, or never. */
  const ringing = () => standing(PROP.machine).find(p => p.data?.trace === 'first') ?? null;

  const words = userId => id => {
    try { return hunt.trials.get(id)?.next?.(userId) ?? null; } catch (err) { k.log.error(`The trial "${id}" could not say what comes next`, err); return null; }
  };

  hunt.next = (userId, state, trials) => {
    const made = state.finale?.world ? k.worlds.get(state.finale.world) : null;
    const city = k.worlds.bySlug(CITY)?.marks ?? {}, alone = state.started && !state.quarters.some(q => q.id === 'fourth');
    const next = nextStep({
      state, trials, nextOf: words(userId),
      seenShop: engine.note(userId, SEEN, false),
      first: city[MARK.first] ? MARK.first : 'lookout',
      folk: friends.here(),
      friend: alone ? friends.best(userId) : null,
      tonight: alone && trials.every(t => t.solved || t.missing) ? friends.tonight(userId) : null,
      others: alone ? gift.others(userId) : undefined,
      world: made ? { slug: made.slug, name: made.name } : null,
    });
    return { ...next, go: place(next.go, state.started ? null : ringing(), userId) };
  };

  k.bus.on('room:join', ({ room, player }) => {
    if (hunt.inWorld(room, SLUG.shop) && !engine.note(player.id, SEEN, false)) engine.setNote(player.id, SEEN, true);
  });

  return { start() { board.start(); friends.start(); } };
}
