// The doors of the city that lead into worlds: the ring, the visitor's own door, the doors to The Proving Stairs and First Light. Owner: W12.2.
import { PLACE } from '../shared/defs/post.js';
import { createRing } from './ring.js';

const HOUSE = 'hub';                   // set as `by`, so that the ring and "worlds" leave a door alone
/** Worlds of the house with a door of their own in the city: [mark, slug, colour]. Each has a board on the fingerpost too. */
export const PLACES = [['stairs-door', 'proving-stairs', '#38d6c4'], ['light-door', 'first-light', '#ffd27a']];
const OWN = { type: 'hub:own-door', mark: 'own-door', message: 'hub.own', state: 'hubOwn' };
const LOOK_MS = 3000;                  // how old the number of people on an own door may be

export function create({ k, inCity, cityRooms }) {
  const ring = createRing(k);

  function place(room) {
    const put = (type, mark, data) => { const m = room.world.marks[mark]?.[0]; if (m) room.props.add({ type, x: m.x, y: m.y, z: m.z, yaw: m.data?.yaw ?? 0, by: HOUSE, data }, { save: false }); };
    for (const [mark, slug, accent] of PLACES) if (k.worlds.bySlug(slug)) put('core:portal', mark, { world: slug, accent });
    put(OWN.type, OWN.mark, {});
    const look = room.world.marks.lookout?.[0];
    if (look) room.props.add({ type: 'hub:fingerpost', x: look.x + PLACE.x, y: look.y, z: look.z + PLACE.z, yaw: PLACE.yaw, by: HOUSE }, { save: false });
  }

  // ── the visitor's own door ────────────────────────────────────────────
  /** The world a person's own door leads to: the newest one with a lit marquee, else the newest. null without any. */
  function ownWorld(userId) {
    const lit = k.tryUse('worlds')?.lit;
    let best = null, bright = false;
    for (const w of k.worlds.list({ owner: userId, system: false })) {
      const on = !!lit?.(w.id);
      if (!best || (on && !bright) || (on === bright && w.created >= best.created)) { best = w; bright = on; }
    }
    return best;
  }
  /** What the owner reads on the door. */
  function front(world) {
    if (!world) return null;
    const lit = k.tryUse('worlds')?.lit, { sky, glow } = k.use('core.doors').info(world.id);
    let people = 0;
    for (const room of k.rooms.byWorld(world.id)) people += room.players.size;
    return { id: world.id, name: world.name, glow, people, sky, ...(lit ? { lit: !!lit(world.id) } : {}) };
  }
  /** Tells one person about their own door when it says something new. */
  function tell(player, always = false) {
    const door = front(ownWorld(player.id)), text = JSON.stringify(door);
    if (!always && player.data[OWN.state] === text) return;
    player.data[OWN.state] = text;
    player.send(OWN.message, { door });
  }
  function tellOwner(userId) {
    const room = userId && k.rooms.ofUser(userId), player = inCity(room) && room.players.get(userId);
    if (player) tell(player);
  }
  const everybody = () => { for (const room of cityRooms()) for (const player of room.players.values()) tell(player); };

  k.props.handle(OWN.type, {
    /** Which world it is follows from who asks. Whatever else the message says is not looked at. */
    use(room, prop, player) {
      const world = ownWorld(player.id);
      tell(player);
      return world ? { world: world.id } : { create: true };
    },
  });

  k.bus.on('room:open', ({ room }) => { if (inCity(room)) { ring.dress(room); place(room); } });
  k.bus.on('room:join', ({ room, player }) => { if (inCity(room)) tell(player, true); });
  k.bus.on('world:create', ({ world }) => { ring.changed(world); tellOwner(world.ownerId); });
  k.bus.on('world:update', ({ world, patch }) => { if ('visibility' in patch || 'glow' in patch) ring.changed(world); tellOwner(world.ownerId); });
  k.bus.on('world:remove', ({ world }) => { ring.changed(); tellOwner(world?.ownerId); });
  k.bus.on('worlds:ignite', ({ world }) => tellOwner(world.ownerId));
  k.every(LOOK_MS, everybody);
  return {
    api: {
      /** The door under the coin, if it leads this person to this world now, else null. */
      ownDoorTo: (room, userId, worldId) => (inCity(room) && ownWorld(userId)?.id === worldId ? room.props.all(OWN.type)[0] ?? null : null),
    },
  };
}
