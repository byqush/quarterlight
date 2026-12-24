// W11.2: the counter somebody sets up in a world of their own. What is on it are offers (offers.js) with the place 'prop:<id>'; the things stay in
// the bag of their owner until somebody pays, so it sells while the owner is away. Everybody in the room sees the goods through the room state.
import { ASK, TELL } from '../shared/rules.js';
import { COUNTER, COUNTERS, counterKey, placeOf } from '../shared/props-shops.js';

const SETTLE_MS = 1000;
const META_MOST = 2000;                          // characters; more is not needed to draw a thing

export function createCounters(eco, { standing }) {
  const { k, goods, offers } = eco, { db } = k, live = new Map();        // 'room key prop id' -> { room, prop, seen }
  db.migrate(['CREATE TABLE economy_counters (prop TEXT PRIMARY KEY, world_id TEXT NOT NULL) STRICT']);
  const nameOf = (room, prop) => `${room.key} ${prop.id}`;

  // ── what stands on it ───────────────────────────────────────────────────
  function sync(entry) {
    const { room, prop } = entry, rows = db.all('SELECT id, item, qty, price, stack FROM economy_offers WHERE place = ? ORDER BY at, id', placeOf(prop.id)), seen = JSON.stringify(rows);
    if (seen === entry.seen) return;
    entry.seen = seen;
    const list = rows.map(({ stack, ...r }) => {
      const meta = stack ? k.inventory.get(stack)?.meta ?? null : null;
      return { ...r, meta: meta && JSON.stringify(meta).length <= META_MOST ? meta : null };
    });
    room.state.set(counterKey(prop.id), list.length ? list : null);
  }
  // offers change in many ways, also from the bag of an owner who is elsewhere
  offers.watch(place => {
    for (const entry of live.values()) if (placeOf(entry.prop.id) === place) { sync(entry); entry.room.send(TELL.offers, { place }); }
  });

  function view(player, propId) {
    const { room } = player, prop = room.props.get(propId), { world } = room;
    if (prop?.type !== COUNTER) k.fail('That counter is no longer there.');
    const mine = world.ownerId === player.id;
    return {
      shop: placeOf(prop.id), counter: prop.id, title: prop.data.name, owner: world.ownerId ? { id: world.ownerId, name: world.ownerName } : null, mine,
      no: mine ? goods.mayGive(player.id) : goods.mayPay(player.id), offers: offers.at(placeOf(prop.id), player.id),
    };
  }

  k.net.on('economy.stock', { schema: ASK['economy.stock'], rate: [20, 5], room: true }, ({ user, room, player }, { prop: id, stack, qty, price }) => {
    standing(player, placeOf(id));
    if (room.props.get(id)?.type !== COUNTER) k.fail('That counter is no longer there.');
    if (room.world.ownerId !== user.id) k.fail('Only the owner of this world can put things on its counters.');
    offers.put(user.id, placeOf(id), { stack, qty, price });
    return view(player, id);
  });

  // ── setting up and clearing away ────────────────────────────────────────
  function forget(propId) {
    const place = placeOf(propId), sellers = db.all('SELECT DISTINCT user_id FROM economy_offers WHERE place = ?', place);
    offers.clear(place);
    for (const { user_id: id } of sellers) k.net.toUser(id, 'notice', { kind: 'info', text: 'A counter of yours is gone. What lay on it is not for sale any more; it never left your bag.' });
    db.run('DELETE FROM economy_counters WHERE prop = ?', propId);
  }
  k.props.handle(COUNTER, {
    place(room, prop) {
      if (room.props.all(COUNTER).length >= COUNTERS) k.fail(`There are ${COUNTERS} counters in this world already, and that is the most. Take one away first.`);
      const said = k.tryUse('accounts')?.clean?.(prop.data.name);
      if (said && !said.ok) k.fail(said.reason);
      if (said?.text) prop.data.name = said.text;
    },
    open(room, prop) {
      const entry = { room, prop, seen: '[]' };
      live.set(nameOf(room, prop), entry);
      if (room.saves) db.run('INSERT INTO economy_counters VALUES (?, ?) ON CONFLICT DO NOTHING', prop.id, room.world.id);
      sync(entry);
    },
    use(room, prop, player) { eco.shops.open(player, placeOf(prop.id)); return {}; },
    remove(room, prop) {
      live.delete(nameOf(room, prop));
      room.state.del(counterKey(prop.id));
      if (room.saves) forget(prop.id);           // in a room that keeps nothing it only steps aside until the next time
    },
  });

  const inWorld = worldId => db.all('SELECT prop FROM economy_counters WHERE world_id = ?', worldId).map(r => r.prop);
  /** An older version of a world was brought back, or its file was changed: a counter that is not there cannot sell. */
  k.bus.on('room:open', ({ room }) => {
    if (room.saves) room.after(SETTLE_MS, () => { for (const id of inWorld(room.world.id)) if (!room.props.get(id)) forget(id); });
  });
  k.bus.on('room:close', ({ room }) => { for (const [key, entry] of live) if (entry.room === room) live.delete(key); });
  k.bus.on('world:remove', ({ world }) => inWorld(world.id).forEach(forget));
  /** A world that changes hands comes with empty counters. */
  k.bus.on('world:update', ({ world, patch }) => { if (patch.ownerId !== undefined) for (const id of inWorld(world.id)) offers.clear(placeOf(id)); });

  return { view };
}
