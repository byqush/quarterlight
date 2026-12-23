// Saved outfits: a whole look with the clothes that belong to it. What is kept are the ids of the things; whoever puts an outfit on
// wears only what is still there, so nothing that was sold or given away comes back this way.
import { cleanLook, wornEntry, SLOTS } from '../shared/closet.js';
import { OUTFITS, OUTFIT_NAME } from '../shared/mirror.js';

const KEY = 'outfits', PLACE = `int:0..${OUTFITS - 1}`;

export function createOutfits(k, closet) {
  const { inventory, store, users, net } = k;
  const scope = id => `user:${id}`;
  /** Six places, empty ones are null. An outfit: { name, look, clothes: { slot: { stack, item } } }. */
  function read(userId) {
    const saved = store.get(scope(userId), KEY, []);
    return Array.from({ length: OUTFITS }, (_, i) => saved[i] ?? null);
  }
  const write = (userId, list) => store.set(scope(userId), KEY, list);

  /** The thing that was saved, or another one of its kind when that one is gone. bag: everything the person owns. */
  function find(bag, slot, { stack, item }) {
    if (closet.defOf(item)?.slot !== slot) return null;
    return bag.find(s => s.id === stack && s.item === item) ?? bag.find(s => s.item === item) ?? null;
  }
  /** Which clothes of an outfit can still be worn, and the names of those that cannot. */
  function sort(bag, outfit) {
    const found = {}, missing = [];
    for (const [slot, saved] of Object.entries(outfit.clothes)) {
      const stack = find(bag, slot, saved);
      if (stack) found[slot] = stack; else missing.push(k.reg.items.get(saved.item)?.title ?? 'something that no longer exists');
    }
    return { found, missing };
  }

  /** What the browser gets: the looks ready to be drawn, with the colours the things have today. */
  function shown(userId) {
    const bag = inventory.list(userId);
    return read(userId).map((outfit, slot) => {
      if (!outfit) return null;
      const { found, missing } = sort(bag, outfit), worn = {};
      for (const [place, stack] of Object.entries(found)) worn[place] = wornEntry(closet.defOf(stack.item), stack.meta);
      return { slot, name: outfit.name, look: { ...(outfit.look ?? { from: users.get(userId).name }), worn }, missing };
    });
  }

  function save(userId, slot, name) {
    const clothes = {};
    for (const [place, e] of Object.entries(inventory.equipped(userId))) if (closet.defOf(e.item)?.slot === place) clothes[place] = { stack: e.stack, item: e.item };
    const list = read(userId);
    list[slot] = { name: name || `Outfit ${slot + 1}`, look: cleanLook(users.get(userId).avatar), clothes };
    write(userId, list);
  }

  function wear(userId, slot) {
    const outfit = read(userId)[slot];
    if (!outfit) k.fail('Nothing is saved in that place yet.');
    const { found, missing } = sort(inventory.list(userId), outfit);
    const clothes = Object.fromEntries(SLOTS.map(s => [s.id, found[s.id]?.id ?? '']));            // an outfit is complete: what it does not name comes off
    return { avatar: closet.dress(userId, { look: outfit.look, clothes }), missing };
  }

  function drop(userId, slot) {
    const list = read(userId);
    list[slot] = null;
    write(userId, list);
  }

  const answer = (ctx, more) => ({ outfits: shown(ctx.user.id), ...more });
  net.on('avatars.outfits', { rate: [10, 10] }, ctx => answer(ctx));
  net.on('avatars.outfit.save', { schema: { slot: PLACE, name: `string:0..${OUTFIT_NAME}?` }, rate: [10, 10] }, (ctx, { slot, name }) => { save(ctx.user.id, slot, name); return answer(ctx); });
  net.on('avatars.outfit.wear', { schema: { slot: PLACE }, rate: [10, 10] }, (ctx, { slot }) => { const done = wear(ctx.user.id, slot); return answer(ctx, done); });
  net.on('avatars.outfit.drop', { schema: { slot: PLACE }, rate: [10, 10] }, (ctx, { slot }) => { drop(ctx.user.id, slot); return answer(ctx); });
}
