// Everything this module keeps in the database, and nothing else touches these tables.
// What is asked for all the time (blocks, running mutes and bans) is remembered in memory.

const PAGE = 50, KEEP = 5000;
const DESK = 60;                          // open reports on the desk at once, the oldest first; the next ones move up

const STEPS = [
  'CREATE TABLE accounts_badges (user_id TEXT NOT NULL, badge TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, badge)) STRICT, WITHOUT ROWID',
  'CREATE INDEX accounts_badges_badge ON accounts_badges (badge)',
  'CREATE TABLE accounts_progress (user_id TEXT NOT NULL, key TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (user_id, key)) STRICT, WITHOUT ROWID',
  'CREATE TABLE accounts_marks (user_id TEXT NOT NULL, key TEXT NOT NULL, item TEXT NOT NULL, PRIMARY KEY (user_id, key, item)) STRICT, WITHOUT ROWID',
  'CREATE TABLE accounts_blocks (user_id TEXT NOT NULL, other_id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, other_id)) STRICT, WITHOUT ROWID',
  'CREATE INDEX accounts_blocks_other ON accounts_blocks (other_id)',
  `CREATE TABLE accounts_sanctions (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, kind TEXT NOT NULL, reason TEXT NOT NULL, by_id TEXT, by_name TEXT NOT NULL,
    at INTEGER NOT NULL, until INTEGER NOT NULL, lifted_at INTEGER, lifted_by TEXT, address TEXT) STRICT`,
  'CREATE INDEX accounts_sanctions_user ON accounts_sanctions (user_id, id)',
  'CREATE INDEX accounts_sanctions_address ON accounts_sanctions (address) WHERE address IS NOT NULL',
  `CREATE TABLE accounts_reports (id INTEGER PRIMARY KEY AUTOINCREMENT, by_id TEXT NOT NULL, by_name TEXT NOT NULL, kind TEXT NOT NULL, target_id TEXT NOT NULL, target_name TEXT NOT NULL,
    reason TEXT NOT NULL, text TEXT NOT NULL, evidence TEXT NOT NULL, at INTEGER NOT NULL, done_at INTEGER, done_by TEXT, outcome TEXT, note TEXT) STRICT`,
  'CREATE INDEX accounts_reports_open ON accounts_reports (done_at, id)',
  'CREATE INDEX accounts_reports_target ON accounts_reports (target_id)',
  `CREATE TABLE accounts_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, by_id TEXT, by_name TEXT NOT NULL, action TEXT NOT NULL,
    target_id TEXT, target_name TEXT NOT NULL, detail TEXT NOT NULL) STRICT`,
  "CREATE TRIGGER accounts_log_no_update BEFORE UPDATE ON accounts_log BEGIN SELECT RAISE(ABORT, 'the log is append-only'); END",
  "CREATE TRIGGER accounts_log_no_delete BEFORE DELETE ON accounts_log BEGIN SELECT RAISE(ABORT, 'the log is append-only'); END",
];

export function createData(k) {
  const { db, now } = k;
  db.migrate(STEPS);

  const remember = new Map();                                  // `${what}:${userId}` -> value, forgotten at every change
  function cached(key, make) {
    if (!remember.has(key)) {
      if (remember.size >= KEEP) remember.clear();
      remember.set(key, make());
    }
    return remember.get(key);
  }

  // ── badges and what leads to them ───────────────────────────────────────
  const badges = {
    has: (userId, badge) => !!db.get('SELECT 1 FROM accounts_badges WHERE user_id = ? AND badge = ?', userId, badge),
    /** True only the first time. */
    give: (userId, badge) => db.run('INSERT INTO accounts_badges VALUES (?, ?, ?) ON CONFLICT DO NOTHING', userId, badge, now()).changes === 1,
    /** Newest first: [{ id, at }]. */
    of: userId => db.all('SELECT badge AS id, at FROM accounts_badges WHERE user_id = ? ORDER BY at DESC, badge', userId).map(r => ({ ...r })),
    /** { badge: how many people have it } */
    holders: () => Object.fromEntries(db.all('SELECT badge, count(*) AS n FROM accounts_badges GROUP BY badge').map(r => [r.badge, r.n])),
  };
  const progress = {
    get: (userId, key) => db.get('SELECT n FROM accounts_progress WHERE user_id = ? AND key = ?', userId, key)?.n ?? 0,
    /** Adds n and returns the new total. */
    add: (userId, key, n = 1) => db.get('INSERT INTO accounts_progress VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET n = n + excluded.n RETURNING n', userId, key, Math.floor(n)).n,
    /** Keeps the highest value ever seen and returns it. */
    best: (userId, key, n) => db.get('INSERT INTO accounts_progress VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET n = max(n, excluded.n) RETURNING n', userId, key, Math.floor(n)).n,
    /** Counts different things (worlds visited, people met): returns how many there are now. The same item counts once. */
    mark(userId, key, item) {
      if (!db.run('INSERT INTO accounts_marks VALUES (?, ?, ?) ON CONFLICT DO NOTHING', userId, key, String(item)).changes) return progress.get(userId, key);
      return progress.add(userId, key);
    },
    /** { key: n } */
    of: userId => Object.fromEntries(db.all('SELECT key, n FROM accounts_progress WHERE user_id = ?', userId).map(r => [r.key, r.n])),
  };

  // ── blocks ──────────────────────────────────────────────────────────────
  const blockedBy = userId => cached(`blocks:${userId}`, () => new Set(db.all('SELECT other_id FROM accounts_blocks WHERE user_id = ? ORDER BY at DESC', userId).map(r => r.other_id)));
  const blocks = {
    /** The people this person has blocked: a Set, newest first. Do not change it. */
    of: blockedBy,
    set(userId, otherId, on) {
      if (on) db.run('INSERT INTO accounts_blocks VALUES (?, ?, ?) ON CONFLICT DO NOTHING', userId, otherId, now());
      else db.run('DELETE FROM accounts_blocks WHERE user_id = ? AND other_id = ?', userId, otherId);
      remember.delete(`blocks:${userId}`);
    },
    /** Either way: nobody is told who blocked whom. */
    between: (a, b) => a !== b && (blockedBy(a).has(b) || blockedBy(b).has(a)),
  };

  // ── warnings, mutes, bans ───────────────────────────────────────────────
  const sanctionOf = r => (r ? { id: r.id, userId: r.user_id, kind: r.kind, reason: r.reason, byId: r.by_id, byName: r.by_name, at: r.at, until: r.until, liftedAt: r.lifted_at, liftedBy: r.lifted_by, address: !!r.address } : null);
  const running = r => !r.lifted_at && (r.until === 0 || r.until > now());
  const rowsOf = userId => cached(`sanctions:${userId}`, () => db.all('SELECT * FROM accounts_sanctions WHERE user_id = ? ORDER BY id DESC', userId));
  const longest = rows => rows.filter(running).sort((a, b) => (b.until || Infinity) - (a.until || Infinity))[0];
  const sanctions = {
    /** until: server time in ms, 0 = until it is lifted. address only for bans that also keep an address out. Returns the saved sanction. */
    add({ userId, kind, reason, by, until = 0, address = null }) {
      const { lastInsertRowid } = db.run('INSERT INTO accounts_sanctions (user_id, kind, reason, by_id, by_name, at, until, address) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        userId, kind, reason, by?.id ?? null, by?.name ?? 'The house', now(), until, address);
      remember.delete(`sanctions:${userId}`);
      return sanctions.get(Number(lastInsertRowid));
    },
    get: id => sanctionOf(db.get('SELECT * FROM accounts_sanctions WHERE id = ?', id)),
    /** The running mute or ban that lasts longest, or null. */
    active: (userId, kind) => sanctionOf(longest(rowsOf(userId).filter(r => r.kind === kind))),
    /** A running ban that also holds for this address, or null. */
    onAddress: address => sanctionOf(longest(db.all("SELECT * FROM accounts_sanctions WHERE address = ? AND kind = 'ban'", address))),
    /** Every sanction of a person, newest first. */
    of: userId => rowsOf(userId).map(sanctionOf),
    /** Everything that is running now, for the desk. */
    running: () => db.all("SELECT * FROM accounts_sanctions WHERE lifted_at IS NULL AND kind IN ('mute', 'ban') AND (until = 0 OR until > ?) ORDER BY id DESC LIMIT 200", now()).map(sanctionOf),
    /** True when it was still running. */
    lift(id, by) {
      const row = db.get('SELECT * FROM accounts_sanctions WHERE id = ?', id);
      if (!row || !running(row)) return false;
      db.run('UPDATE accounts_sanctions SET lifted_at = ?, lifted_by = ? WHERE id = ?', now(), by.name, id);
      remember.delete(`sanctions:${row.user_id}`);
      return true;
    },
  };

  // ── reports ─────────────────────────────────────────────────────────────
  const reportOf = r => (r ? {
    id: r.id, byId: r.by_id, byName: r.by_name, kind: r.kind, targetId: r.target_id, targetName: r.target_name, reason: r.reason, text: r.text, evidence: JSON.parse(r.evidence),
    at: r.at, doneAt: r.done_at, doneBy: r.done_by, outcome: r.outcome, note: r.note,
  } : null);
  const reports = {
    /** evidence: any JSON the server itself has seen (what was said, where), never what the browser claims. */
    add({ by, kind, targetId, targetName, reason, text = '', evidence = {} }) {
      const { lastInsertRowid } = db.run('INSERT INTO accounts_reports (by_id, by_name, kind, target_id, target_name, reason, text, evidence, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        by.id, by.name, kind, targetId, targetName, reason, text, JSON.stringify(evidence), now());
      return reports.get(Number(lastInsertRowid));
    },
    get: id => reportOf(db.get('SELECT * FROM accounts_reports WHERE id = ?', id)),
    /** seen(target) decides which ones: whoever may not see a report must not find a gap in its place. */
    open: seen => reports.openTargets().filter(seen).slice(0, DESK).map(r => reports.get(r.id)),
    /** Only what is needed to count them and to know whom they are about: [{ id, kind, targetId, ownerId }], the oldest first. */
    openTargets: () => db.all("SELECT id, kind, target_id AS targetId, json_extract(evidence, '$.world.ownerId') AS ownerId FROM accounts_reports WHERE done_at IS NULL ORDER BY id"),
    openBy: byId => db.get('SELECT count(*) AS n FROM accounts_reports WHERE by_id = ? AND done_at IS NULL', byId).n,
    countAbout: targetId => db.get('SELECT count(*) AS n FROM accounts_reports WHERE target_id = ?', targetId).n,
    done: () => db.all('SELECT * FROM accounts_reports WHERE done_at IS NOT NULL ORDER BY done_at DESC LIMIT ?', PAGE).map(reportOf),
    /** An open report by the same person about the same target, so nobody files it ten times. */
    same: (byId, targetId) => reportOf(db.get('SELECT * FROM accounts_reports WHERE by_id = ? AND target_id = ? AND done_at IS NULL', byId, targetId)),
    about: targetId => db.all('SELECT * FROM accounts_reports WHERE target_id = ? ORDER BY id DESC LIMIT 50', targetId).map(reportOf),
    /** The same person has more to say. Only for a report that is still open. */
    addTo: (id, text, evidence) => db.run('UPDATE accounts_reports SET text = ?, evidence = ? WHERE id = ? AND done_at IS NULL', text, JSON.stringify(evidence), id),
    /** False when somebody else was quicker. */
    settle: (id, by, outcome, note = '') => db.run('UPDATE accounts_reports SET done_at = ?, done_by = ?, outcome = ?, note = ? WHERE id = ? AND done_at IS NULL', now(), by.name, outcome, note, id).changes === 1,
  };

  // ── the log: every act of staff. It only grows, and when a copy takes it back turned.js says so ──
  const log = {
    /** by: a user, or null for the house. target: { id, name } or null. */
    note: (by, action, target, detail = '') => {
      db.run('INSERT INTO accounts_log (at, by_id, by_name, action, target_id, target_name, detail) VALUES (?, ?, ?, ?, ?, ?, ?)',
        now(), by?.id ?? null, by?.name ?? 'The house', action, target?.id ?? null, target?.name ?? '', detail);
    },
    /** Newest first, 50 at a time; before: the smallest id you have. show(entry) returns the entry as this reader may see it, or null. */
    page(before = Number.MAX_SAFE_INTEGER, show = e => e) {
      const page = [];
      for (;;) {
        const rows = db.all('SELECT id, at, by_id AS byId, by_name AS byName, action, target_id AS targetId, target_name AS targetName, detail FROM accounts_log WHERE id < ? ORDER BY id DESC LIMIT ?', before, PAGE);
        for (const row of rows) {
          const entry = show({ ...row });
          if (entry) page.push(entry);
          if (page.length === PAGE) return page;
        }
        if (rows.length < PAGE) return page;
        before = rows.at(-1).id;
      }
    },
  };

  return {
    badges, progress, blocks, sanctions, reports, log,
    /** An account is being deleted. A running ban and the log of staff stay, otherwise leaving would undo them. */
    forget(userId) {
      for (const table of ['accounts_badges', 'accounts_progress', 'accounts_marks', 'accounts_blocks']) db.run(`DELETE FROM ${table} WHERE user_id = ?`, userId);
      db.run('DELETE FROM accounts_blocks WHERE other_id = ?', userId);
      db.run('DELETE FROM accounts_reports WHERE by_id = ? AND done_at IS NOT NULL', userId);
      remember.clear();
    },
  };
}
