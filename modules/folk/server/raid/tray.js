// The tray beside the bell of the office: it knows what has just happened, to the city and to each reader, and hands out the letter for it. Owner: L19.
// Saved is only what somebody may come back for days later: whether they have ever rung the bell, and the door of theirs that was freed (`user:<id>/office`).
import { LETTERS, pile } from './letters.js';

const NEWS_MS = 1800000;                      // for so long he writes about what has just happened, then again about what he always thinks about

/** worldOf(ref): the world behind a door. c: what server/raid.js knows about a room; ours in it are `held`, `read` and `tray`. */
export function createTray(folk, worldOf) {
  const { k } = folk, fresh = at => Boolean(at) && k.now() - at < NEWS_MS;
  const about = userId => folk.memory(userId, 'office', {});                    // { rung, freed: { world, told } }
  /** Nobody loses a bolt or a ring of the bell because this could not be written down. */
  function note(userId, fact) { try { folk.remember(userId, 'office', { ...about(userId), ...fact }); } catch (err) { k.log.error('The office could not write that down', err); } }

  /** Covers that will stay: while the Collectors are out, theirs are still being fought over. */
  const hoods = c => [...c.meters.values()].some(m => !m.great && !(c.course?.running && c.course.has(m.id)));
  const news = c => { const great = folk.raid?.great?.mood(); return great === 'now' || great === 'soon' ? great : fresh(c.held) ? `held ${c.held}` : hoods(c) ? 'hoods' : 'rest'; };

  /** A door of this reader: one that carries a meter now, or one that was freed and is still news to them. */
  function ownDoor(c, userId, { freed }) {
    for (const m of c.meters.values()) { const world = worldOf(m.place.data?.world); if (world?.ownerId === userId) return { id: 'hooded', world }; }
    const world = freed && (!freed.told || fresh(freed.told)) ? k.worlds.get(freed.world) : null;
    return world?.ownerId === userId ? { id: 'freed', world } : null;
  }

  return {
    read(c, player) {
      const mind = about(player.id), own = ownDoor(c, player.id, mind), list = pile({ own: own?.id, held: fresh(c.held), hoods: hoods(c), rung: mind.rung, great: folk.raid?.great?.mood() });
      const key = `${news(c)}|${list}|${own?.world.id}`;
      let at = c.read.get(player.id);
      if (at?.key !== key) c.read.set(player.id, at = { key, n: 0 });           // something has happened since: the top of the pile again
      const n = at.n++ % list.length, id = list[n], { to, text } = LETTERS[id];
      if (id === 'freed' && !mind.freed.told) note(player.id, { freed: { ...mind.freed, told: k.now() } });
      return { id, n: n + 1, of: list.length, to: to.replace('{world}', () => own.world.name), text };
    },
    rung(userId) { if (!about(userId).rung) note(userId, { rung: true }); },
    /** The meter on this door is off. Its owner may be away for days: the letter waits. */
    freed(world) { if (world && k.users.get(world.ownerId)) note(world.ownerId, { freed: { world: world.id, told: 0 } }); },
    /** The lamp on the tray burns again in every browser when there is something new to write about. */
    tell(c) { if (c.tray && c.tray.data.news !== news(c)) c.room.props.update(c.tray.id, { data: { news: news(c) } }); },
  };
}
