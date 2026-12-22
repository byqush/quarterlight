// Coins. Every change is one line in a ledger that can never be edited; the balance beside it only saves adding everything up.

const MOST = 1e12;                       // far beyond anything a player can earn, far below the limit of exact numbers

export function createWallet(kernel) {
  const { db, log, now, users } = kernel;
  db.migrate([
    'CREATE TABLE wallets (user_id TEXT PRIMARY KEY REFERENCES users (id), balance INTEGER NOT NULL CHECK (balance >= 0)) STRICT',
    `CREATE TABLE ledger (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL REFERENCES users (id), amount INTEGER NOT NULL, balance INTEGER NOT NULL,
      reason TEXT NOT NULL, other TEXT, key TEXT UNIQUE, at INTEGER NOT NULL) STRICT`,
    'CREATE INDEX ledger_user ON ledger (user_id, id)',
    "CREATE TRIGGER ledger_no_update BEFORE UPDATE ON ledger BEGIN SELECT RAISE(ABORT, 'the ledger is append-only'); END",
    "CREATE TRIGGER ledger_no_delete BEFORE DELETE ON ledger BEGIN SELECT RAISE(ABORT, 'the ledger is append-only'); END",
  ]);

  const balance = userId => db.get('SELECT balance FROM wallets WHERE user_id = ?', userId)?.balance ?? 0;

  function expect(amount, reason, key, ...people) {
    if (!Number.isInteger(amount) || amount < 0 || amount > MOST) throw new Error(`wallet: the amount must be a whole number from 0 to ${MOST}, got ${amount}`);
    if (typeof reason !== 'string' || !reason) throw new Error('wallet: every change needs a reason');
    if (key !== undefined && (typeof key !== 'string' || !key)) throw new Error('wallet: the key must be a text');
    for (const id of people) if (!users.get(id)) throw new Error(`wallet: there is no user "${id}"`);
  }

  /** Has this key been used? 'new', 'same' for a repeat of the same call, or 'other' when it once meant something else. */
  function keyState(key, userId, amount, other = null) {
    const row = key === undefined ? null : db.get('SELECT user_id, amount, other FROM ledger WHERE key = ?', key);
    if (!row) return 'new';
    if (row.user_id === userId && row.amount === amount && row.other === other) return 'same';
    log.warn(`wallet: key "${key}" was already used for something else, nothing was paid`);
    return 'other';
  }

  /** One line in the ledger and the new balance. Only called inside a transaction, after the balance was checked. */
  function book(userId, amount, reason, key, other = null) {
    const next = balance(userId) + amount;
    if (next > MOST) throw new Error('wallet: this balance would be too large');
    db.run('INSERT INTO wallets VALUES (?, ?) ON CONFLICT DO UPDATE SET balance = excluded.balance', userId, next);
    db.run('INSERT INTO ledger (user_id, amount, balance, reason, other, key, at) VALUES (?, ?, ?, ?, ?, ?, ?)', userId, amount, next, reason, other, key, now());
    db._after(() => {
      kernel.net.toUser(userId, 'wallet', { balance: next, amount, reason });
      kernel.bus.emit('wallet:change', { userId, amount, balance: next, reason });
    });
    return next;
  }

  return {
    balance,
    /** Returns the balance afterwards. A repeated key changes nothing. */
    grant(userId, amount, reason, key) {
      expect(amount, reason, key, userId);
      if (!amount) return balance(userId);
      return db.tx(() => (keyState(key, userId, amount) === 'new' ? book(userId, amount, reason, key) : balance(userId)));
    },
    /** True when it is paid, also when the same call with the same key was paid before. False when there are not enough coins. */
    spend(userId, amount, reason, key) {
      expect(amount, reason, key, userId);
      if (!amount) return true;
      return db.tx(() => {
        const state = keyState(key, userId, -amount);
        if (state !== 'new') return state === 'same';
        if (balance(userId) < amount) return false;
        book(userId, -amount, reason, key);
        return true;
      });
    },
    transfer(from, to, amount, reason, key) {
      expect(amount, reason, key, from, to);
      if (from === to) return false;
      if (!amount) return true;
      return db.tx(() => {
        const state = keyState(key, from, -amount, to);
        if (state !== 'new') return state === 'same';
        if (balance(from) < amount) return false;
        book(from, -amount, reason, key, to);
        book(to, amount, reason, undefined, from);
        return true;
      });
    },
    /** Newest first: [{ id, amount, balance, reason, other, at }], other = the person on the other side of a transfer. */
    history: (userId, limit = 50) =>
      db.all('SELECT id, amount, balance, reason, other, at FROM ledger WHERE user_id = ? ORDER BY id DESC LIMIT ?', userId, Math.max(1, Math.min(500, Math.floor(limit)))),
  };
}
