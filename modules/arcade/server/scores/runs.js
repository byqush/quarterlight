// Every run that was worth something, written down once: the table of today, the records of the house and the tickets of the day are read from here.
// The best run ever of every player lives in the scores of the kernel. Owner: W16.4.

const KEEP_DAYS = 8, DAY_MS = 86400000;
const two = n => String(n).padStart(2, '0');

/** The calendar day where the server stands, '2026-12-24'. */
export function dayOf(ms) { const d = new Date(ms); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; }

export function createRuns(k) {
  const { db } = k;
  // board: it stands on the tables (a match against a friend does not). record: it was the new top line of the house. Two people of one run have two rows
  db.migrate([
    `CREATE TABLE arcade_runs (run INTEGER NOT NULL, user_id TEXT NOT NULL, game TEXT NOT NULL, day TEXT NOT NULL, score INTEGER NOT NULL, at INTEGER NOT NULL,
      board INTEGER NOT NULL, record INTEGER NOT NULL DEFAULT 0, tickets INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (run, user_id)) STRICT`,
    'CREATE INDEX arcade_runs_day ON arcade_runs (game, day, board)',
    'CREATE INDEX arcade_runs_user ON arcade_runs (user_id, day)',
    'CREATE INDEX arcade_runs_record ON arcade_runs (at) WHERE record = 1',
  ]);
  const today = () => dayOf(k.now());

  return {
    today,
    /** Writes a run down. False when it is there already: a run is settled once for each person, whatever happens. */
    add({ run, userId, game, score, board }) {
      return db.run('INSERT INTO arcade_runs (run, user_id, game, day, score, at, board) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING', run, userId, game, today(), score, k.now(), board ? 1 : 0).changes > 0;
    },
    get: (run, userId) => db.get('SELECT * FROM arcade_runs WHERE run = ? AND user_id = ?', run, userId) ?? null,
    played: (userId, game) => !!db.get('SELECT 1 AS yes FROM arcade_runs WHERE user_id = ? AND game = ? LIMIT 1', userId, game),
    markRecord(run, userId) { db.run('UPDATE arcade_runs SET record = 1 WHERE run = ? AND user_id = ?', run, userId); },
    /** Whether somebody else in this run has set the record with it already: a run together is one record for both. */
    isRecord: run => !!db.get('SELECT 1 AS yes FROM arcade_runs WHERE run = ? AND record = 1', run),
    paid(run, userId, tickets) { db.run('UPDATE arcade_runs SET tickets = ? WHERE run = ? AND user_id = ?', tickets, run, userId); },
    /** Tickets this person has got since midnight. */
    ticketsToday: userId => db.get('SELECT coalesce(sum(tickets), 0) AS n FROM arcade_runs WHERE user_id = ? AND day = ?', userId, today()).n,

    /** The best run of everybody since midnight, best first; of two equal ones the earlier. */
    best(game, limit) {
      return db.all(`SELECT r.user_id AS userId, u.name, u.initials, max(r.score) AS score, r.at FROM arcade_runs r JOIN users u ON u.id = r.user_id
        WHERE r.game = ? AND r.day = ? AND r.board = 1 GROUP BY r.user_id ORDER BY score DESC, r.at, r.run LIMIT ?`, game, today(), limit);
    },
    /** The latest top lines, newest first, one for each run. Who played it together stands there with both names. */
    records(limit) {
      return db.all(`SELECT r.run, r.game, r.score, min(r.at) AS at, group_concat(u.name, ' and ' ORDER BY r.rowid) AS name, u.initials FROM arcade_runs r JOIN users u ON u.id = r.user_id
        WHERE r.record = 1 GROUP BY r.run ORDER BY min(r.at) DESC, r.run DESC LIMIT ?`, limit);
    },
    /** Old days go, records stay. */
    sweep() { db.run('DELETE FROM arcade_runs WHERE record = 0 AND day < ?', dayOf(k.now() - KEEP_DAYS * DAY_MS)); },
    forget(userId) { db.run('DELETE FROM arcade_runs WHERE user_id = ?', userId); },
  };
}
