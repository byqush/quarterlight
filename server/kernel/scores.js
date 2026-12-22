// High-score tables: the best score of every player on every board. Of two equal scores the earlier one stands higher.

const FORMATS = ['number', 'time', 'coins'];

export function createScores(kernel) {
  const { db, now, users } = kernel;
  db.migrate([
    `CREATE TABLE scores (board TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users (id), score REAL NOT NULL, meta TEXT NOT NULL, at INTEGER NOT NULL, seq INTEGER NOT NULL,
      PRIMARY KEY (board, user_id)) STRICT, WITHOUT ROWID`,
    'CREATE INDEX scores_high ON scores (board, score DESC, seq)',
    'CREATE INDEX scores_low ON scores (board, score, seq)',
  ]);
  let seq = db.get('SELECT coalesce(max(seq), 0) AS n FROM scores').n;       // two scores can share a millisecond, but never this number
  const defined = new Map();

  const board = id => defined.get(id) ?? (() => { throw new Error(`scores: board "${id}" is not defined`); })();
  const own = (id, userId) => db.get('SELECT score, seq FROM scores WHERE board = ? AND user_id = ?', id, userId);

  function rank(id, userId) {
    const { order } = board(id), mine = own(id, userId);
    if (!mine) return 0;
    const better = order === 'high' ? '>' : '<';
    return 1 + db.get(`SELECT count(*) AS n FROM scores WHERE board = ? AND (score ${better} ? OR (score = ? AND seq < ?))`, id, mine.score, mine.score, mine.seq).n;
  }

  return {
    define(id, { title, order, format = 'number' }) {
      if (typeof id !== 'string' || !/^[\w:.-]{1,80}$/.test(id)) throw new Error(`scores: "${id}" is not a valid board id`);
      if (order !== 'high' && order !== 'low') throw new Error(`scores: the order of "${id}" must be "high" or "low"`);
      if (!FORMATS.includes(format)) throw new Error(`scores: the format of "${id}" must be one of ${FORMATS.join(', ')}`);
      defined.set(id, { id, title: title ?? id, order, format });
    },
    /** best: this is a new personal best. rank: where the player's best score stands now. */
    submit(id, userId, score, meta = null) {
      const { order } = board(id);
      if (!Number.isFinite(score)) throw new Error(`scores: the score must be a number, got ${score}`);
      if (!users.get(userId)) throw new Error(`scores: there is no user "${userId}"`);
      return db.tx(() => {
        const old = own(id, userId), best = !old || (order === 'high' ? score > old.score : score < old.score);
        if (best) {
          db.run('INSERT INTO scores (board, user_id, score, meta, at, seq) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET score = excluded.score, meta = excluded.meta, at = excluded.at, seq = excluded.seq',
            id, userId, score, JSON.stringify(meta ?? null), now(), ++seq);
        }
        const result = { best, rank: rank(id, userId) };
        db._after(() => kernel.bus.emit('score', { board: id, userId, score, ...result }));
        return result;
      });
    },
    top(id, limit = 10) {
      const direction = board(id).order === 'high' ? 'DESC' : 'ASC';
      return db.all(`SELECT s.user_id AS userId, u.name, u.initials, s.score, s.at, s.meta FROM scores s JOIN users u ON u.id = s.user_id
        WHERE s.board = ? ORDER BY s.score ${direction}, s.seq LIMIT ?`, id, Math.max(1, Math.min(1000, Math.floor(limit))))
        .map((row, i) => ({ rank: i + 1, ...row, meta: JSON.parse(row.meta) }));
    },
    /** 1 is the top, 0 means the player has no score there. */
    rank,
    boards: () => [...defined.values()].map(b => ({ ...b, players: db.get('SELECT count(*) AS n FROM scores WHERE board = ?', b.id).n })),
  };
}
