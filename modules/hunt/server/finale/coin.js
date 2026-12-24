// Ida's coin: there is one, ever. Whoever is the first to answer her question gets it; afterwards it is a thing like others that can change hands, and the
// plaque says who has it. Owner: W13.5.
import { CITY } from '../../shared/ids.js';
import { COIN, HOLDER } from '../../shared/defs/traces.js';

const CLAIM = 'coin';                        // { user }: it has left the glass, and never lies there again
const KEPT = 'holder';                       // { id, name }, id null while nobody has it in the bag: it is held out, or lies in an auction

export function createCoin({ k }) {
  const { store, inventory, users, bus, db } = k;

  const holder = () => store.get('global', KEPT, null);
  function show(room) { if (room.world.system && room.world.slug === CITY) room.state.set(HOLDER, holder()); }
  function set(id) {
    store.set('global', KEPT, { id, name: id ? users.get(id)?.name ?? '' : '' });
    for (const room of k.rooms.all()) show(room);
  }

  /** The bag remembers the key, so this may run as often as it likes: also after the lights went out between the claim and the bag. */
  function handOver() {
    const claim = store.get('global', CLAIM, null);
    if (claim && users.get(claim.user)) inventory.add(claim.user, COIN, 1, { key: 'hunt.coin' });
  }
  /** Somebody has answered. True when it is theirs: they were the first of all. */
  function first(userId) {
    if (!store.claim('global', CLAIM, { user: userId })) return false;
    handOver();
    return true;
  }

  // A trade takes it out of one bag before it puts it into the other, both after the change is saved.
  bus.on('item:remove', ({ userId, item }) => { if (item === COIN && holder()?.id === userId && !inventory.count(userId, COIN)) set(null); });
  bus.on('item:add', ({ userId, stack }) => { if (stack?.item === COIN) set(userId); });
  bus.on('user:update', ({ user }) => { const h = holder(); if (h?.id === user.id && h.name !== user.name) set(user.id); });
  bus.on('user:remove', ({ user }) => { if (holder()?.id === user.id) set(null); });
  bus.on('room:open', ({ room }) => show(room));

  return {
    first, holder,
    start() {
      // Somebody was the first and the process ended before the coin was theirs.
      const winner = store.get('global', CLAIM, null) ? null : db.get('SELECT user_id AS id FROM hunt_finale WHERE place = 1');
      if (winner) first(winner.id); else handOver();
      const h = holder();
      if (h?.id && !inventory.count(h.id, COIN)) set(null);
      for (const room of k.rooms.all()) show(room);
    },
  };
}
