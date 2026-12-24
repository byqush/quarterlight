// Dyeing. New colours cost nothing; a finish the thing does not have yet costs one pot, taken in the same transaction that changes the thing,
// so a pot is never gone without its finish and never used twice. What is worn is seen by everybody a moment later (closet.js listens to item:equip).
import { FINISHES, finishOf, potOf } from '../shared/dyes.js';

export function createDyes(k, closet) {
  const { inventory, wallet, db, net, bus, reg } = k;

  /** What the thing remembers afterwards: colours only where they differ from how it was made, a finish only when it has one. */
  function metaOf(old, made, colors, finish) {
    const { dye, finish: before, ...rest } = old ?? {};
    if (colors.some((c, i) => c !== made[i].toLowerCase())) rest.dye = colors;
    if (finish !== 'plain') rest.finish = finish;
    return Object.keys(rest).length ? rest : null;
  }

  function dye(userId, stackId, wanted, finish) {
    const thing = closet.owned(userId, stackId), def = closet.defOf(thing.item), made = def.data.colors.slice(0, 3), had = finishOf(thing.meta?.finish)?.id ?? 'plain', next = finish ?? had;
    if (!finishOf(next)) k.fail('Nobody sells such a finish.');
    // Whatever is missing keeps the colour it has.
    const colors = made.map((c, i) => (wanted[i] ?? thing.meta?.dye?.[i] ?? c).toLowerCase()), meta = metaOf(thing.meta, made, colors, next);
    if (JSON.stringify(meta) === JSON.stringify(thing.meta)) return thing;
    db.tx(() => {
      if (next !== had && next !== 'plain' && !inventory.remove(userId, potOf(next), 1)) k.fail(`You need a pot of ${finishOf(next).title.toLowerCase()} for that.`);
      inventory.setMeta(stackId, meta);
    });
    bus.emit('avatars:dye', { userId, itemId: thing.item, stack: stackId, finish: next });      // stack: whoever offers or trades this very thing must hear that it looks different now
    return inventory.get(stackId);
  }

  function buyPot(userId, finish, price) {
    const def = reg.items.get(potOf(finish));
    if (!def) k.fail('Nobody sells such a finish.');
    if (def.price !== price) k.fail(`The price is ${def.price} coins now. Have another look.`);
    return db.tx(() => {
      if (!wallet.spend(userId, def.price, `Bought: ${def.title}`)) k.fail(`That costs ${def.price} coins and you have ${wallet.balance(userId)}.`);
      return inventory.add(userId, def.id, 1);
    });
  }

  const FINISH = FINISHES.map(f => f.id);
  net.on('avatars.dye', { schema: { stack: 'string:1..64', colors: { list: 'color', max: 3 }, finish: { opt: FINISH } }, rate: [10, 10] },
    (ctx, { stack, colors, finish }) => ({ stack: dye(ctx.user.id, stack, colors, finish) }));
  net.on('avatars.pot', { schema: { finish: FINISH, price: 'int:1..1000000' }, rate: [10, 10] }, (ctx, { finish, price }) => {
    const stack = buyPot(ctx.user.id, finish, price);
    bus.emit('avatars:buy', { userId: ctx.user.id, itemId: stack.item, price });
    return { stack };
  });
}
