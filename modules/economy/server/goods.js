// How things come into the world and change hands. Everything goes through the inventory of the kernel; this file adds the numbers and
// the history of artifacts, and the rules for handing something to another player.
import { EARN_FIRST, PAY, tradable } from '../shared/rules.js';

export function createGoods(k) {
  k.db.migrate([
    'CREATE TABLE economy_pieces (item TEXT NOT NULL, no INTEGER NOT NULL, made INTEGER NOT NULL, spent INTEGER, PRIMARY KEY (item, no)) STRICT',
    `CREATE TABLE economy_history (id INTEGER PRIMARY KEY AUTOINCREMENT, item TEXT NOT NULL, no INTEGER NOT NULL, user_id TEXT NOT NULL, how TEXT NOT NULL,
      at INTEGER NOT NULL) STRICT`,
    'CREATE INDEX economy_history_piece ON economy_history (item, no, id)',
  ]);
  const { db, inventory } = k;
  const defOf = id => k.reg.items.get(id);
  const isPiece = stack => defOf(stack?.item)?.kind === 'artifact' && Number.isInteger(stack.meta?.no);

  const made = item => db.get('SELECT coalesce(max(no), 0) AS n FROM economy_pieces WHERE item = ?', item).n;
  const write = (item, no, userId, how) => db.run('INSERT INTO economy_history (item, no, user_id, how, at) VALUES (?, ?, ?, ?, ?)', item, no, userId, how, k.now());
  const holder = (item, no) => db.get('SELECT user_id FROM economy_history WHERE item = ? AND no = ? ORDER BY id DESC LIMIT 1', item, no)?.user_id ?? null;

  /** How many more of an artifact can ever be made; Infinity for everything else. */
  function left(itemId) {
    const def = defOf(itemId);
    return def?.kind === 'artifact' ? Math.max(0, (def.data?.edition ?? 1) - made(itemId)) : Infinity;
  }

  /**
   * Creates things. how: a few words for the history of an artifact ('made at a workbench'). With a key it happens once, ever.
   * Returns the stack, or null when the key was used before or the edition of an artifact is complete.
   */
  function give(userId, itemId, qty = 1, { how = 'given by the house', key } = {}) {
    const def = defOf(itemId);
    if (def?.kind !== 'artifact') return inventory.add(userId, itemId, qty, { key });
    return db.tx(() => {
      if (left(itemId) < 1) return null;
      const no = made(itemId) + 1, stack = inventory.add(userId, itemId, 1, { key, meta: { no, of: def.data?.edition ?? 1 } });
      if (!stack) return null;
      db.run('INSERT INTO economy_pieces (item, no, made) VALUES (?, ?, ?)', itemId, no, k.now());
      write(itemId, no, userId, how);
      return stack;
    });
  }

  /** Uses up one piece of a stack. Call it inside the same step that lets the effect happen. */
  function spend(stack, how = 'used up') {
    return db.tx(() => {
      if (!inventory.remove(stack.userId, stack.item, 1, { from: stack.id })) return false;
      if (isPiece(stack)) {
        db.run('UPDATE economy_pieces SET spent = ? WHERE item = ? AND no = ?', k.now(), stack.item, stack.meta.no);
        write(stack.item, stack.meta.no, stack.userId, how);
      }
      return true;
    });
  }

  /** Moves lots [{ stack, qty }] from one player to another, all or nothing. Throws a sentence for the player when it cannot be done. */
  function handOver(from, to, lots, how = 'given') {
    db.tx(() => {
      for (const { stack: id, qty } of lots) {
        const stack = inventory.get(id), def = defOf(stack?.item);
        if (!stack || stack.userId !== from || stack.qty < qty) k.fail('Something in this deal is not there any more.');
        if (!tradable(def)) k.fail(`${def?.title ?? 'That'} cannot change hands.`);
        if (!inventory.move(id, to, qty)) k.fail('That could not be handed over.');
        if (isPiece(stack)) write(stack.item, stack.meta.no, to, how);
      }
    });
  }

  /** Which stacks make up a number of alike things; null when there are not enough. */
  function gather(userId, itemId, qty) {
    const lots = [];
    for (const s of inventory.list(userId)) {
      if (s.item !== itemId || !qty) continue;
      const n = Math.min(qty, s.qty);
      lots.push({ stack: s.id, qty: n });
      qty -= n;
    }
    return qty ? null : lots;
  }

  /** Newest first: [{ name, userId, how, at }], names as they are today. */
  function history(itemId, no) {
    return db.all('SELECT user_id, how, at FROM economy_history WHERE item = ? AND no = ? ORDER BY id DESC LIMIT 100', itemId, no)
      .map(r => ({ userId: r.user_id, name: k.users.get(r.user_id)?.name ?? 'somebody who has left', how: r.how, at: r.at }));
  }

  // Letters, quests and other squads may move things through the kernel directly; the history notices.
  k.bus.on('item:add', ({ userId, stack }) => {
    if (isPiece(stack) && holder(stack.item, stack.meta.no) !== userId) write(stack.item, stack.meta.no, userId, 'given');
  });

  // ── who may hand something to others ────────────────────────────────────
  const earned = userId => db.get('SELECT earned FROM economy_people WHERE user_id = ?', userId)?.earned ?? 0;
  /** How far somebody is, and why the purse shows more than that. */
  const soFar = n => `You have earned ${n || 'none'} so far; the ${PAY.welcome} you started with do not count.`;
  /** A sentence that says why not, or null when it is fine. Whatever is missing is named at once: nobody sets a password only to read of the next hurdle. */
  function mayPay(userId) {
    const n = earned(userId);
    return n >= EARN_FIRST ? null : `To trade with others you need ${EARN_FIRST} coins earned here. ${soFar(n)}`;
  }
  function mayGive(userId) {
    if (!k.users.get(userId)?.guest) return mayPay(userId);
    const n = earned(userId);
    return n >= EARN_FIRST ? 'Add a password to your name first. Then what you own is safe, and you can trade it.' : `To trade with others you need a password and ${EARN_FIRST} coins earned here. ${soFar(n)}`;
  }

  return { defOf, left, give, spend, handOver, gather, history, mayPay, mayGive, earned, isPiece };
}
