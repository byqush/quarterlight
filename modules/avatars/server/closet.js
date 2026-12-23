// Who wears what. The inventory knows it; this file keeps the copy inside user.avatar.worn true, so that everything that draws a look
// (players, portraits, profile cards) shows the clothes without asking again. A browser can never write that copy.
import { cleanLook, isWorn, wornEntry, SLOTS } from '../shared/closet.js';
import { forSale } from '../shared/mirror.js';

export function createCloset(k) {
  const { inventory, users, reg, db } = k, slots = new Set(SLOTS.map(s => s.id));
  const defOf = id => { const def = reg.items.get(id); return isWorn(def) ? def : null; };

  /** { slot: { id, c, f } } from the inventory. */
  function worn(userId) {
    const out = {};
    for (const [slot, e] of Object.entries(inventory.equipped(userId))) {
      const def = defOf(e.item);
      if (def && def.slot === slot) out[slot] = wornEntry(def, e.meta);
    }
    return out;
  }
  /** A look as it is saved: plain parts of the given value, clothes from the inventory. */
  function compose(userId, look) {
    const clean = cleanLook(look), clothes = worn(userId);
    if (clean) return { ...clean, worn: clothes };
    return Object.keys(clothes).length ? { from: users.get(userId).name, worn: clothes } : null;       // the body is still the one drawn from the name
  }
  /** Runs a moment after a change, when every transaction that belongs to it is through. */
  const waiting = new Set();
  function sync(userId) {
    if (waiting.has(userId)) return;
    waiting.add(userId);
    k.after(0, () => { waiting.delete(userId); settle(userId); });
  }
  function settle(userId) {
    const user = users.get(userId);
    if (!user) return;
    const next = compose(userId, user.avatar);
    if (JSON.stringify(next?.worn ?? {}) !== JSON.stringify(user.avatar?.worn ?? {})) users.update(userId, { avatar: next });
  }

  function owned(userId, stackId) {
    const stack = inventory.get(stackId);
    if (!stack || stack.userId !== userId || !defOf(stack.item)) k.fail('That is not in your wardrobe any more.');
    return stack;
  }

  /** Plain parts and clothes together. clothes: { slot: stackId, or '' to take off }; slots that are not named stay as they are. */
  function dress(userId, { look, clothes = {} }) {
    return db.tx(() => {
      for (const [slot, stackId] of Object.entries(clothes)) {
        if (!slots.has(slot)) k.fail('There is no such place on a body.');
        if (!stackId) inventory.unequip(userId, slot);
        else if (defOf(owned(userId, stackId).item).slot !== slot) k.fail('That does not go there.');
        else inventory.equip(userId, stackId);
      }
      const next = compose(userId, look === undefined ? users.get(userId).avatar : look);
      users.update(userId, { avatar: next });
      return next;
    });
  }

  function buy(userId, itemId, price) {
    const def = defOf(itemId);
    if (!forSale(def)) k.fail('That is not for sale.');
    if (inventory.count(userId, itemId)) k.fail(`You already own this: ${def.title}. It hangs in your closet.`);     // a second click must not cost a second time
    if (def.price !== price) k.fail(`The price is ${def.price} coins now. Have another look.`);
    return db.tx(() => {
      if (!k.wallet.spend(userId, def.price, `Bought: ${def.title}`)) k.fail(`That costs ${def.price} coins and you have ${k.wallet.balance(userId)}.`);
      const stack = inventory.add(userId, itemId, 1);
      k.bus.emit('avatars:buy', { userId, itemId, price: def.price });
      return stack;
    });
  }

  /** What everybody owns from the first day; the key makes sure nobody gets it twice. */
  function welcome(userId) {
    if (!k.store.claim(`user:${userId}`, 'starter', true)) return;
    for (const def of reg.items.where(d => isWorn(d) && d.data.starter)) inventory.add(userId, def.id, 1, { key: `avatars:starter:${def.id}:${userId}` });
  }

  k.net.on('avatars.dress', { schema: { look: 'json:0..4096?', clothes: { opt: { map: 'string:0..64', max: SLOTS.length } } }, rate: [12, 10] },
    (ctx, { look, clothes }) => ({ avatar: dress(ctx.user.id, { look, clothes }) }));
  k.net.on('avatars.buy', { schema: { item: 'id', price: 'int:1..1000000' }, rate: [10, 10] }, (ctx, { item, price }) => ({ stack: buy(ctx.user.id, item, price) }));

  // The kernel saves whatever look a browser sends. Before it does, the clothes in it are replaced by the true ones.
  k.net.use((ctx, type, data) => { if (type === 'me.update' && 'avatar' in data) data.avatar = compose(ctx.user.id, data.avatar); });
  k.bus.on('item:equip', ({ userId }) => sync(userId));
  k.bus.on('room:join', ({ player }) => { welcome(player.id); sync(player.id); });
  k.bus.on('user:update', ({ user, patch }) => {
    if (patch.avatar?.kind && k.store.claim(`user:${user.id}`, 'chosen', true)) {
      k.bus.emit('avatars:chosen', { userId: user.id });
      k.rooms.ofUser(user.id)?.send('avatars.fresh', { user: user.id });      // everybody there sees the new body being put together
    }
  });

  return { worn, dress, sync, owned, defOf, compose };
}
