// W11.3: the workbench. Checks a recipe, takes the parts and gives what they make, in one step: a craft that fails has taken nothing.
import { ASK, tradable } from '../shared/rules.js';
import { BENCH, BENCH_REACH, RECIPES, fewestToSave, recipeById, saved } from '../shared/recipes.js';
import { from, near, stallAt } from './places.js';

const HOW = 'made at a workbench';
const LIMITED = RECIPES.filter(r => r.group === 'artifacts').map(r => r.makes.item);

export function create(eco) {
  const { k, goods } = eco, { inventory } = k;
  const title = itemId => goods.defOf(itemId)?.title ?? 'something';

  /** How many of the numbered things can still be made here. */
  const editions = () => Object.fromEntries(LIMITED.map(item => [item, goods.left(item)]));

  function atBench(room, player) {
    if (!room.props.all(BENCH).some(p => near(player, p, BENCH_REACH + Math.max(0, p.scale - 1)))) k.fail('You are too far from a workbench.');
  }

  /** Uses up parts. A numbered thing goes one by one, the latest number first, and its history says where it went. */
  function use(userId, item, qty, into) {
    const missing = qty - inventory.count(userId, item);
    if (missing > 0) k.fail(`You need ${missing} more: ${title(item)}.`);
    if (goods.defOf(item)?.kind !== 'artifact') { inventory.remove(userId, item, qty); return; }
    const pieces = inventory.list(userId).filter(s => s.item === item).sort((a, b) => (b.meta?.no ?? 0) - (a.meta?.no ?? 0)).slice(0, qty);
    for (const piece of pieces) if (!goods.spend(piece, `went into ${title(into)}`)) k.fail(`${title(item)} is not there any more.`);
  }

  function make(user, r, times) {
    const { item, qty } = r.makes, limited = r.group === 'artifacts';
    if (limited && times > 1) k.fail('An artifact is made one at a time.');
    return k.db.tx(() => {
      if (limited && goods.left(item) < 1) k.fail(goods.defOf(item).data.edition === 1 ? 'There was only ever one, and it has been made.' : `The last ${title(item)} has been made. There will be no more.`);
      for (const part of r.from) use(user.id, part.item, part.qty * times, item);
      const stack = goods.give(user.id, item, qty * times, { how: HOW });
      if (!stack) k.fail('Somebody made the last one a moment ago. Your parts are still yours.');
      return { item, qty: qty * times, meta: stack.meta };
    });
  }

  function undo(user, stackId, qty) {
    const stack = inventory.get(stackId);
    if (!stack || stack.userId !== user.id) k.fail('You do not have that any more.');
    const back = saved(stack.item, qty);
    if (!back) k.fail(`${title(stack.item)} cannot be taken apart.`);
    if (inventory.count(user.id, stack.item) < qty) k.fail('You do not have that many.');
    if (!back.length) k.fail(`Nothing would be left of so few. Take ${fewestToSave(stack.item)} apart together.`);
    k.db.tx(() => {
      if (!inventory.remove(user.id, stack.item, qty, { from: stack.id })) k.fail('You do not have that many.');
      for (const part of back) goods.give(user.id, part.item, part.qty, { how: 'saved from a toy' });
    });
    return { item: stack.item, qty, back };
  }

  k.net.on('economy.make', { schema: ASK['economy.make'], rate: [12, 5], room: true }, ({ user, player, room }, { recipe, times = 1 }) => {
    const r = recipeById(recipe);
    if (!r) k.fail('The bench does not know how to make that.');
    atBench(room, player);
    return { made: make(user, r, times), left: editions() };
  });

  k.net.on('economy.undo', { schema: ASK['economy.undo'], rate: [12, 5], room: true }, ({ user, player, room }, { stack, qty }) => {
    atBench(room, player);
    return undo(user, stack, qty);
  });

  k.props.handle(BENCH, { use: () => ({ left: editions() }) });

  /** The fifth stall of the market. */
  k.bus.on('room:open', ({ room }) => {
    const place = stallAt(room, 'bench');
    if (!place) return;
    room.props.add({ type: 'economy:bench-stall', ...place }, { save: false });
    room.props.add({ type: BENCH, ...from(place, 0, 0, 0.1) }, { save: false });
  });

  return {
    /** A recipe whose parts or result do not exist would be a trap: say it when the server starts, not when somebody saves up for it. */
    start() {
      for (const r of RECIPES) for (const { item } of [r.makes, ...r.from]) {
        if (!tradable(goods.defOf(item))) k.log.warn(`the recipe "${r.id}" needs "${item}", which ${goods.defOf(item) ? 'cannot change hands' : 'does not exist'}`);
      }
    },
  };
}
