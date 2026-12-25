// W07.4: whoever stands in a world while its owner drops the coin. Everybody there reads who lights it. The party of the owner goes along to the city
// as soon as the owner is there, without the six seconds of a door, so that they see the name go up together. Whoever is in the middle of something is asked
// by their own page instead, and everybody else gets the way there as one press.
import { HUB, TELL } from '../shared/messages.js';

const RIDE_MS = 60000;              // the ceremony, the way and a slow computer: after that a party asks as it does at every door
const OFFER_MS = 26000;             // so long the page of somebody who is busy may ask whether they come along (WAY_S in client/ignite/index.js)

export function createCompany(k, w) {
  const rides = new Map();          // user id -> { worldId, by, until, told }: the party of whoever dropped the coin, still in that world. told: they have been fetched
  const social = () => k.tryUse('social'), inHub = id => k.rooms.ofUser(id)?.world.slug === HUB;

  function rideOf(userId) {
    const ride = rides.get(userId);
    if (ride && ride.until < k.now()) rides.delete(userId);
    return rides.get(userId) ?? null;
  }
  k.bus.on('room:join', ({ room, player }) => { if (room.world.id !== rides.get(player.id)?.worldId) rides.delete(player.id); });
  k.bus.on('user:offline', ({ user }) => rides.delete(user.id));

  /** They come with me, or say that they do not. go: false is heard by the owner only when they travel together. */
  w.on('see', { rate: [6, 30] }, async ({ user }, { world: ref, go }) => {
    const world = w.need(ref, user), lit = w.life.lit(world.id), ride = rideOf(user.id), hub = k.worlds.bySlug(HUB);
    if (!go) {
      if (ride?.worldId === world.id) { rides.delete(user.id); k.net.toUser(ride.by, 'notice', { text: `${user.name} stays behind this time.`, kind: 'info' }); }
      return {};
    }
    if (!hub) k.fail('The city is closed right now.');
    const host = lit && lit.by !== user.id && social()?.shows?.(user.id, lit.by) !== false ? k.rooms.playerOf(lit.by) : null;
    const room = host?.room.world.id === hub.id && !host.room.members ? host.room : null, at = room && w.spotBeside(room, host);
    rides.delete(user.id);                                                        // also when the way is barred: then the party asks again at the next door
    await k.rooms.send(user.id, hub.id, { ...(room && { instance: room.instance }), ...(at && { at }) });
    return {};
  });

  return {
    /** The coin has just fallen. */
    lit(world, me, news) {
      const party = inHub(me.id) ? null : social()?.party?.(me.id);                // an owner who is in the city already takes nobody there
      for (const room of k.rooms.byWorld(world.id)) for (const p of room.players.values()) {
        if (p.id !== me.id && w.apart(p.id, me.id)) continue;                        // the marquee lights up for them as well, and that is all
        const along = p.id !== me.id && !!party?.members.includes(p.id) && social().follows?.(p.id) !== false;
        if (along) rides.set(p.id, { worldId: world.id, by: me.id, until: k.now() + RIDE_MS });
        p.send(TELL.lit, { ...news, along });
      }
    },
    /** The owner stands in the city now, however long the way took: whoever rides with them is fetched, once. -> Map of world id -> Set of those people */
    arrived(userId) {
      const all = new Map(), by = { id: userId, name: k.users.get(userId)?.name ?? 'Somebody' };
      for (const [id, ride] of rides) {
        const world = ride.by === userId && !ride.told && rideOf(id) ? k.worlds.get(ride.worldId) : null;
        if (!world) continue;
        ride.told = true;
        ride.until = Math.min(ride.until, k.now() + OFFER_MS);
        k.net.toUser(id, TELL.ride, { card: w.card(world), by });
        all.set(world.id, (all.get(world.id) ?? new Set()).add(id));
      }
      return all;
    },
    /** Does the coin take this person to that world already? Then their party need not ask. */
    rides: (userId, worldId) => !!rideOf(userId) && k.worlds.bySlug(HUB)?.id === worldId,
  };
}
