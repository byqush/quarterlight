// Who has found what, who holds which quarter, who gave theirs to whom. The only place that writes it down. Owner: L13, frozen.
//
//   hunt_traces     one row per person and trace
//   hunt_quarters   one row per person and quarter; from_id and from_name only for the fourth: a person, or 'folk:<id>'
//   hunt_given      the one quarter everybody is born with, once it has been given away
//   hunt_finale     who has started the last cabinet, in which place, and the world that came out of it
//
// Told to the player it is about, always as MSG.news { kind, page, ... }:
//   clue     { id, title, trial, first }                     first: their very first trace
//   quarter  { quarter, place, from }                        place: the how many-th person here with this quarter; from: { id, name } for the fourth
//   given    { to: { id, name } }                            they gave theirs away
//   finale   { place, world }
//   page     nothing happened, but the page reads differently now
import { MSG, QUARTERS, TRIALS, quarterOf } from '../shared/ids.js';

const PAY = { clue: 10, first: 20, trial: 100, fourth: 100, given: 100, finale: 250 };
const DEBOUNCE_MS = 150;

export function createEngine(k) {
  const { db } = k, watchers = new Set();
  let book = null, pageOf = () => null;
  db.migrate([
    'CREATE TABLE hunt_traces (user_id TEXT NOT NULL, trace TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, trace)) STRICT, WITHOUT ROWID',
    `CREATE TABLE hunt_quarters (user_id TEXT NOT NULL, quarter TEXT NOT NULL, at INTEGER NOT NULL, place INTEGER NOT NULL, from_id TEXT, from_name TEXT, line TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (user_id, quarter)) STRICT, WITHOUT ROWID`,
    "CREATE TABLE hunt_given (user_id TEXT PRIMARY KEY, to_id TEXT NOT NULL, to_name TEXT NOT NULL, line TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL) STRICT, WITHOUT ROWID",
    "CREATE TABLE hunt_finale (user_id TEXT PRIMARY KEY, place INTEGER NOT NULL, world_id TEXT, line TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL) STRICT, WITHOUT ROWID",
  ]);
  const scope = id => `user:${id}`, name = id => k.users.get(id)?.name ?? 'somebody';

  // ── reading ─────────────────────────────────────────────────────────────
  const quarters = userId => { const own = new Set(db.all('SELECT quarter FROM hunt_quarters WHERE user_id = ?', userId).map(r => r.quarter)); return QUARTERS.map(q => q.id).filter(id => own.has(id)); };
  const has = (userId, quarter) => !!db.get('SELECT 1 AS yes FROM hunt_quarters WHERE user_id = ? AND quarter = ?', userId, quarter);
  const found = (userId, trace) => !!db.get('SELECT 1 AS yes FROM hunt_traces WHERE user_id = ? AND trace = ?', userId, trace);
  const traces = userId => db.all('SELECT trace AS id, at FROM hunt_traces WHERE user_id = ? ORDER BY at, trace', userId).map(r => ({ ...r }));
  /** Has this person begun, by finding or by being given something? */
  const started = userId => !!db.get('SELECT 1 AS yes FROM hunt_traces WHERE user_id = ?1 UNION SELECT 1 FROM hunt_quarters WHERE user_id = ?1', userId);
  /** Everything that is written down about somebody. given: null while they still hold the one they can only give away. */
  function state(userId) {
    const g = db.get('SELECT to_id, to_name, line, at FROM hunt_given WHERE user_id = ?', userId), f = db.get('SELECT place, world_id, line, at FROM hunt_finale WHERE user_id = ?', userId);
    return {
      started: started(userId), traces: traces(userId),
      quarters: db.all('SELECT * FROM hunt_quarters WHERE user_id = ? ORDER BY at', userId).map(r => ({ id: r.quarter, at: r.at, place: r.place, from: r.from_id ? { id: r.from_id, name: r.from_name } : null, line: r.line })),
      given: g ? { to: { id: g.to_id, name: g.to_name }, line: g.line, at: g.at } : null,
      finale: f ? { place: f.place, world: f.world_id, line: f.line, at: f.at } : null,
    };
  }
  /** The board: most quarters first, then whoever got there earlier. People without a quarter are not on it. */
  function leaders(n = 10) {
    return db.all(`SELECT q.user_id AS id, COUNT(*) AS n, MAX(q.at) AS at, MAX(f.place) AS finale FROM hunt_quarters q LEFT JOIN hunt_finale f ON f.user_id = q.user_id
      GROUP BY q.user_id ORDER BY (f.place IS NULL), f.place, n DESC, at, q.user_id LIMIT ?`, n).map((r, i) => {
      const user = k.users.get(r.id);
      return { rank: i + 1, id: r.id, name: user?.name ?? 'gone', initials: user?.initials || (user?.name ?? '???').slice(0, 3).toUpperCase(), quarters: quarters(r.id), finale: r.finale ?? null, at: r.at };
    });
  }

  // ── telling ─────────────────────────────────────────────────────────────
  const tell = (userId, kind, more = {}) => { k.net.toUser(userId, MSG.news, { kind, ...more, page: pageOf(userId) }); for (const fn of watchers) fn(userId, kind); };
  const waiting = new Set();
  /** Something that the page depends on is different (a try, a visit). Told once, a moment later, however often this is called. */
  function touch(userId) {
    if (waiting.has(userId)) return;
    waiting.add(userId);
    k.after(DEBOUNCE_MS, () => { waiting.delete(userId); if (k.users.isOnline(userId)) tell(userId, 'page'); });
  }
  function pay(userId, coins, reason, key) {
    try { k.tryUse('economy')?.reward(userId, { coins, once: true }, reason, `hunt:${key}:${userId}`); } catch (err) { k.log.error('A prize could not be paid:', err); }
  }
  const sky = (kind, opts) => { try { k.tryUse('atmos')?.spectacle(kind, opts); } catch (err) { k.log.error('The sky did not change:', err); } };

  // ── writing ─────────────────────────────────────────────────────────────
  /** Somebody found a trace. True when it is new to them. Unknown ids are a mistake of the caller. */
  function clue(userId, id) {
    const trace = book?.get(id);
    if (!trace) throw new Error(`there is no trace "${id}"`);
    const first = !started(userId);
    if (!db.run('INSERT INTO hunt_traces VALUES (?, ?, ?) ON CONFLICT DO NOTHING', userId, id, k.now()).changes) return false;
    pay(userId, first ? PAY.first : PAY.clue, 'Something Ida left behind', `clue:${id}`);
    k.bus.emit('hunt:clue', { userId, id });
    tell(userId, 'clue', { id, title: trace.title, trial: trace.trial ?? null, first });
    return true;
  }

  function write(userId, quarter, from, line) {
    const place = db.get('SELECT COUNT(*) AS n FROM hunt_quarters WHERE quarter = ?', quarter).n + 1;
    const { changes } = db.run('INSERT INTO hunt_quarters VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING', userId, quarter, k.now(), place, from?.id ?? null, from?.name ?? null, line);
    return changes ? place : 0;
  }
  function celebrate(userId, quarter, place, from) {
    const q = quarterOf(quarter);
    pay(userId, quarter === 'fourth' ? PAY.fourth : PAY.trial, quarter === 'fourth' ? 'Somebody gave you a quarter' : `The quarter of ${q.title}`, quarter);
    k.bus.emit('hunt:quarter', { userId, quarter, first: place === 1 });
    tell(userId, 'quarter', { quarter, place, from: from ?? null });
    sky('quarter', { color: q.color, name: name(userId), text: from ? `holds the quarter of ${from.name}` : `earned the quarter of ${q.title}` });
  }
  /** A trial is solved. Call it when the server itself has seen it. True when it is their first time; then sky, coins, event and news follow by themselves. */
  function award(userId, quarter) {
    if (!TRIALS.includes(quarter)) throw new Error(`"${quarter}" cannot be earned`);
    const place = write(userId, quarter, null, '');
    if (place) celebrate(userId, quarter, place, null);
    return place > 0;
  }

  /** null when from may give their quarter to to, otherwise the sentence why not. */
  function mayGive(from, to) {
    if (from === to) return 'You cannot use your own. That is the only rule it has.';
    const g = db.get('SELECT to_name FROM hunt_given WHERE user_id = ?', from);
    if (g) return `You gave yours to ${g.to_name}. There was only one.`;
    if (!started(from)) return 'You do not know yet what you are holding. Find something of Ida\'s first.';
    if (!k.users.get(to)) return 'That person is not here any more.';
    const got = db.get("SELECT from_name FROM hunt_quarters WHERE user_id = ? AND quarter = 'fourth'", to);
    if (got) return `${name(to)} already holds one, from ${got.from_name}. Keep yours for somebody who has none.`;
    return null;
  }
  /** The gift, both halves or none. line is what the giver has engraved, already cleaned. */
  function give(from, to, line = '') {
    const no = mayGive(from, to);
    if (no) k.fail(no);
    const giver = { id: from, name: name(from) }, taker = { id: to, name: name(to) };
    const place = db.tx(() => {
      db.run('INSERT INTO hunt_given VALUES (?, ?, ?, ?, ?)', from, to, taker.name, line, k.now());
      return write(to, 'fourth', giver, line) || k.fail(`${taker.name} already holds one.`);
    });
    pay(from, PAY.given, `You gave your quarter to ${taker.name}`, 'given');
    k.bus.emit('hunt:given', { from, to });
    tell(from, 'given', { to: taker });
    celebrate(to, 'fourth', place, giver);
    return place;
  }
  /** A townsperson gives theirs: person { id, name }. True when it was taken, false when this player holds one already. */
  function giftFromFolk(userId, person, line = '') {
    if (!k.users.get(userId) || typeof person?.id !== 'string' || !person.name) return false;
    const giver = { id: `folk:${person.id}`, name: String(person.name).slice(0, 40) }, place = write(userId, 'fourth', giver, String(line).slice(0, 120));
    if (place) celebrate(userId, 'fourth', place, giver);
    return place > 0;
  }

  /** All four, and the question has been answered: the world exists. The place in the order of everybody, or 0 when they had done it before. */
  function finish(userId, worldId, line = '') {
    if (quarters(userId).length < QUARTERS.length) k.fail('It takes four.');
    const place = db.get('SELECT COUNT(*) AS n FROM hunt_finale').n + 1;
    if (!db.run('INSERT INTO hunt_finale VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING', userId, place, worldId, line, k.now()).changes) return 0;
    pay(userId, PAY.finale, 'You started the last cabinet', 'finale');
    k.bus.emit('hunt:finale', { userId });
    tell(userId, 'finale', { place, world: worldId });
    sky('finale', { name: name(userId), text: 'started the last cabinet' });
    return place;
  }

  k.bus.on('user:remove', ({ user }) => {
    for (const table of ['hunt_traces', 'hunt_quarters', 'hunt_given', 'hunt_finale']) db.run(`DELETE FROM ${table} WHERE user_id = ?`, user.id);
    for (const key of Object.keys(k.store.all(scope(user.id)))) k.store.del(scope(user.id), key);
    for (const fn of watchers) fn(user.id, 'gone');
  });

  return {
    state, quarters, has, found, traces, started, leaders, clue, award, mayGive, give, giftFromFolk, finish, touch,
    /** Small saved notes of a part about a person: note('u1', 'memory.rooms', []). Keys begin with the name of the part. */
    note: (userId, key, fallback) => k.store.get(scope(userId), key, fallback),
    setNote(userId, key, value) { k.store.set(scope(userId), key, value); touch(userId); },
    /** fn(userId, kind) after every news, also 'page' and 'gone'. For the board and for things in a room that look different to those who know more. */
    onChange(fn) { watchers.add(fn); return () => watchers.delete(fn); },
    _book(b) { book = b; }, _page(fn) { pageOf = fn; },
  };
}
