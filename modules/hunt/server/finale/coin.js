// Ida's coin: there is one, ever. Whoever is the first to answer her question gets it; afterwards it is a thing like others that can change hands, and the
// plaque says who has it. When its holder leaves for good it comes back: to whoever answered first of those who are left, or onto the glass. Owner: W13.5.
import { CITY } from '../../shared/ids.js';
import { COIN, HOLDER } from '../../shared/defs/traces.js';

const CLAIM = 'coin';                        // { user, turn }: it has left the glass
const TURN = 'coin.turn';                    // how often it has come back
const KEPT = 'holder';                       // { id, name }, id null while nobody has it in the bag
const BACK = 'finale.coin';                  // note: true until they have been told that a coin that came back is theirs
const TELL_MS = 4000;                        // after an arrival, and after the news about their own world

export function createCoin({ k, engine }) {
  const { store, inventory, users, bus, db } = k;

  const holder = () => store.get('global', KEPT, null);
  function show(room) { if (room.world.system && room.world.slug === CITY) room.state.set(HOLDER, holder()); }
  function set(id) {
    store.set('global', KEPT, { id, name: id ? users.get(id)?.name ?? '' : '' });
    for (const room of k.rooms.all()) show(room);
  }

  /** The bag remembers the key, one for each time the coin came back, so this may run as often as it likes. */
  function handOver() {
    const claim = store.get('global', CLAIM, null);
    if (claim && users.get(claim.user)) inventory.add(claim.user, COIN, 1, { key: claim.turn ? `hunt.coin:${claim.turn}` : 'hunt.coin' });
  }
  /** Somebody has answered. True when it is theirs, because it still lay on the glass. The claim and the bag are one step. */
  function first(userId) {
    return db.tx(() => {
      if (!store.claim('global', CLAIM, { user: userId, turn: store.get('global', TURN, 0) })) return false;
      handOver();
      return true;
    });
  }

  // ── when it comes back ──────────────────────────────────────────────────
  const earliest = without => db.get('SELECT user_id AS id FROM hunt_finale WHERE user_id <> ? ORDER BY place LIMIT 1', without)?.id ?? null;
  /** Takes it from somebody who leaves for good, or from nobody when it is in no bag at all, and gives it to the next one. All or nothing: there are never two. */
  function comeBack(from = '') {
    const next = db.tx(() => {
      if (from) inventory.remove(from, COIN, inventory.count(from, COIN));
      store.del('global', CLAIM);
      store.set('global', TURN, store.get('global', TURN, 0) + 1);
      const id = earliest(from);
      if (id && first(id)) engine.setNote(id, BACK, true);
      return id;
    });
    if (next) k.after(TELL_MS, () => news(next));
  }
  function news(userId) {
    if (!engine.note(userId, BACK, false)) return;
    const text = 'Whoever held Ida\'s coin has left for good. Of everybody who is still here, you answered her question first, so it is yours now. It lies in your bag.';
    if (!inventory.count(userId, COIN) || k.net.toUser(userId, 'notice', { text, kind: 'coin' })) engine.setNote(userId, BACK, false);      // a line that is down hears it later
  }
  for (const event of ['room:join', 'room:back']) bus.on(event, ({ player }) => { if (engine.note(player.id, BACK, false)) k.after(TELL_MS, () => news(player.id)); });

  // A trade takes it out of one bag before it puts it into the other, both after the change is saved.
  bus.on('item:remove', ({ userId, item }) => { if (item === COIN && holder()?.id === userId && !inventory.count(userId, COIN)) set(null); });
  bus.on('item:add', ({ userId, stack }) => { if (stack?.item === COIN) set(userId); });
  bus.on('user:update', ({ user }) => { const h = holder(); if (h?.id === user.id && h.name !== user.name) set(user.id); });
  bus.on('user:remove', ({ user }) => { if (inventory.count(user.id, COIN)) comeBack(user.id); });       // before the kernel empties the bag
  bus.on('room:open', ({ room }) => show(room));

  return {
    first, holder,
    start() {
      const inBag = () => db.get('SELECT user_id AS id FROM stacks WHERE item = ? LIMIT 1', COIN)?.id ?? null;        // only read: the bags belong to the kernel
      if (store.get('global', CLAIM, null)) {
        handOver();
        if (!inBag()) comeBack();                                      // it left together with an account, before it knew the way back
      } else {
        const winner = earliest('');                                   // somebody was the first, and the process ended before the coin was theirs
        if (winner) first(winner);
      }
      const id = inBag();
      if ((holder()?.id ?? null) !== id) set(id);
      for (const room of k.rooms.all()) show(room);
    },
  };
}
