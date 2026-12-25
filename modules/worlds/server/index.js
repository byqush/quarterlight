// The server side of the worlds squad. Nothing is decided here: core/ holds what several parts need, every other import belongs to one worker.
import { createCore } from './core/index.js';
import { createWish } from './wish.js';
import { createKeep } from './keep.js';
import { createAtlas } from './atlas.js';
import { createAway } from './away.js';
import { createIgnite } from './ignite.js';
import { createStage } from './stage.js';

let core = null;

export default {
  setup(k) {
    const w = core = createCore(k);
    createWish(k, w);
    createKeep(k, w);
    createAway(k, w);
    createAtlas(k, w);
    const ignite = createIgnite(k, w);
    createStage(k, w);

    k.provide('worlds', {
      /** Cards of the worlds that deserve a door right now, best first. */
      featured: n => w.cards.featured(n),
      /** Ids of the friends of userId who are in that world. */
      friendsIn: (worldId, userId) => w.cards.friendsIn(worldId, userId),
      /** What a browser may know about a world, or null when this user must not know it. user may be null: then only open worlds. */
      card(ref, user = null) {
        const world = k.worlds.get(ref) ?? k.worlds.bySlug(ref);
        if (!world || (user ? !k.worlds.can(user, world, 'visit') : world.visibility !== 'public')) return null;
        return w.card(world, user);
      },
      /** May this host bring this guest into that world? null, or a sentence for the host. Nothing is sent or changed. */
      bring: (worldId, hostId, guestId) => w.bring(worldId, hostId, guestId),
      /** Sends the guest a card with Come and Not now. Throws a sentence for the host when it is refused. */
      call: (worldId, hostId, guestId) => w.call(worldId, hostId, guestId),
      /** Does the coin of somebody else take this person to that world within the next moments? Then nobody else asks them to come along. */
      rides: (userId, worldId) => ignite.rides(userId, worldId),
      /** Whose coin lit it and when: { by, at } or null. */
      lit: worldId => w.life.lit(worldId),
    });
  },
  stop: () => core?.sketches.close(),
};
