// What people own. An item definition with stack > 1 merges into stacks; everything else is a single thing with its own id and meta,
// which it keeps when it changes hands.

const MOST_AT_ONCE = 100000, MOST_SINGLES = 200;

export function createInventory(kernel) {
  const { db, bus, now, uid, users, fail } = kernel;
  db.migrate([
    `CREATE TABLE stacks (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users (id), item TEXT NOT NULL, qty INTEGER NOT NULL CHECK (qty > 0),
      meta TEXT NOT NULL DEFAULT 'null', equipped TEXT, seq INTEGER NOT NULL UNIQUE) STRICT`,
    'CREATE INDEX stacks_user ON stacks (user_id, item)',
    'CREATE UNIQUE INDEX stacks_slot ON stacks (user_id, equipped) WHERE equipped IS NOT NULL',
    'CREATE TABLE item_keys (key TEXT PRIMARY KEY, user_id TEXT NOT NULL, item TEXT NOT NULL, at INTEGER NOT NULL) STRICT',
  ]);
  let seq = db.get('SELECT coalesce(max(seq), 0) AS n FROM stacks').n;       // order of arrival, so lists never jump around

  const stackOf = row => (row ? { id: row.id, item: row.item, qty: row.qty, meta: JSON.parse(row.meta), equipped: row.equipped, userId: row.user_id } : null);
  const rowById = id => db.get('SELECT * FROM stacks WHERE id = ?', id);
  const rowsOf = (userId, item) => db.all('SELECT * FROM stacks WHERE user_id = ? AND item = ? ORDER BY seq', userId, item);
  const list = userId => db.all('SELECT * FROM stacks WHERE user_id = ? ORDER BY seq', userId).map(stackOf);
  const count = (userId, item) => db.get('SELECT coalesce(sum(qty), 0) AS n FROM stacks WHERE user_id = ? AND item = ?', userId, item).n;
  const equipped = userId => Object.fromEntries(db.all('SELECT * FROM stacks WHERE user_id = ? AND equipped IS NOT NULL ORDER BY equipped', userId)
    .map(r => [r.equipped, { item: r.item, stack: r.id, meta: JSON.parse(r.meta) }]));

  const sizeOf = item => kernel.reg.items.get(item)?.stack ?? 1;
  const pack = meta => {
    const text = JSON.stringify(meta ?? null);
    if (text === undefined || text.length > 16384) throw new Error('inventory: meta must be JSON of at most 16 kB');
    return text;
  };
  function wholeQty(qty) {
    if (!Number.isInteger(qty) || qty < 1 || qty > MOST_AT_ONCE) throw new Error(`inventory: the quantity must be a whole number from 1 to ${MOST_AT_ONCE}, got ${qty}`);
  }

  // Several changes inside one transaction reach the browser as one message.
  const tellItems = userId => db._after(() => kernel.net.toUser(userId, 'items', { items: list(userId) }), `items:${userId}`);
  const tellEquipped = userId => db._after(() => bus.emit('item:equip', { userId, equipped: equipped(userId) }), `equip:${userId}`);
  const tellRemoved = (userId, item, qty) => db._after(() => bus.emit('item:remove', { userId, item, qty }));

  function insert(userId, item, qty, meta) {
    const id = uid('i');
    db.run('INSERT INTO stacks (id, user_id, item, qty, meta, seq) VALUES (?, ?, ?, ?, ?, ?)', id, userId, item, qty, meta, ++seq);
    return id;
  }
  /** Puts things into a bag: fills stacks that are alike first. Returns the id of the last stack that grew. */
  function put(userId, item, qty, meta) {
    const size = sizeOf(item);
    let left = qty, id = null;
    if (size > 1) {
      for (const row of rowsOf(userId, item)) {
        if (!left) break;
        const fits = Math.min(left, size - row.qty);
        if (fits <= 0 || row.meta !== meta) continue;
        db.run('UPDATE stacks SET qty = qty + ? WHERE id = ?', fits, row.id);
        left -= fits; id = row.id;
      }
    }
    while (left) { const n = Math.min(left, size); id = insert(userId, item, n, meta); left -= n; }
    return id;
  }
  function added(userId, id, qty) {
    tellItems(userId);
    const stack = stackOf(rowById(id));
    db._after(() => bus.emit('item:add', { userId, stack, qty }));
    return stack;
  }
  /** Takes qty out of one stack. An empty stack is gone, and nobody wears it any more. */
  function take(row, qty) {
    if (qty < row.qty) return db.run('UPDATE stacks SET qty = qty - ? WHERE id = ?', qty, row.id);
    db.run('DELETE FROM stacks WHERE id = ?', row.id);
    if (row.equipped) tellEquipped(row.user_id);
  }

  return {
    list, count, equipped,
    get: id => stackOf(rowById(id)),

    /** Returns the stack that received the last piece, or null when the key was used before (then nothing is added). */
    add(userId, item, qty = 1, { meta = null, key } = {}) {
      wholeQty(qty);
      if (!kernel.reg.items.has(item)) throw new Error(`inventory: there is no item "${item}"`);
      if (!users.get(userId)) throw new Error(`inventory: there is no user "${userId}"`);
      if (qty > MOST_SINGLES * sizeOf(item)) throw new Error(`inventory: ${qty} pieces of "${item}" are too many at once`);
      const text = pack(meta);
      return db.tx(() => {
        if (key !== undefined && !db.run('INSERT INTO item_keys VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING', String(key), userId, item, now()).changes) return null;
        return added(userId, put(userId, item, qty, text), qty);
      });
    },

    /** All or nothing. What is worn goes last. from: the stack to take from first, for things of which each one is different. */
    remove(userId, item, qty = 1, { from } = {}) {
      wholeQty(qty);
      return db.tx(() => {
        if (count(userId, item) < qty) return false;
        let left = qty;
        for (const row of rowsOf(userId, item).sort((a, b) => (b.id === from) - (a.id === from) || !!a.equipped - !!b.equipped || a.qty - b.qty || b.seq - a.seq)) {
          if (!left) break;
          const n = Math.min(left, row.qty);
          take(row, n);
          left -= n;
        }
        tellItems(userId);
        tellRemoved(userId, item, qty);
        return true;
      });
    },

    /** Hands a stack, or qty pieces of it, to somebody else. A single thing keeps its id and meta. */
    move(stackId, toUserId, qty) {
      if (qty !== undefined) wholeQty(qty);
      if (!users.get(toUserId)) throw new Error(`inventory: there is no user "${toUserId}"`);
      return db.tx(() => {
        const row = rowById(stackId), n = qty ?? row?.qty;
        if (!row || row.user_id === toUserId || row.qty < n) return false;
        let id = row.id;
        if (sizeOf(row.item) > 1) {
          take(row, n);
          id = put(toUserId, row.item, n, row.meta);
        } else {
          db.run('UPDATE stacks SET user_id = ?, equipped = NULL, seq = ? WHERE id = ?', toUserId, ++seq, row.id);
          if (row.equipped) tellEquipped(row.user_id);
        }
        tellItems(row.user_id);
        tellRemoved(row.user_id, row.item, n);
        added(toUserId, id, n);
        return true;
      });
    },

    setMeta(stackId, meta) {
      const text = pack(meta);
      db.tx(() => {
        const row = rowById(stackId);
        if (!row) throw new Error(`inventory: there is no stack "${stackId}"`);
        db.run('UPDATE stacks SET meta = ? WHERE id = ?', text, stackId);
        tellItems(row.user_id);
        if (row.equipped) tellEquipped(row.user_id);
      });
    },

    equip(userId, stackId) {
      db.tx(() => {
        const row = rowById(stackId), slot = row && kernel.reg.items.get(row.item)?.slot;
        if (!row || row.user_id !== userId) fail('You do not have that.');
        if (!slot) fail('That cannot be worn or held.');
        if (row.equipped === slot) return;
        db.run('UPDATE stacks SET equipped = NULL WHERE user_id = ? AND equipped = ?', userId, slot);
        db.run('UPDATE stacks SET equipped = ? WHERE id = ?', slot, stackId);
        tellItems(userId);
        tellEquipped(userId);
      });
    },

    unequip(userId, slot) {
      db.tx(() => {
        if (!db.run('UPDATE stacks SET equipped = NULL WHERE user_id = ? AND equipped = ?', userId, slot).changes) return;
        tellItems(userId);
        tellEquipped(userId);
      });
    },
  };
}
