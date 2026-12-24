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

const PAY = { clue: 10, first: 20, trial: 100, fourth: 20, given: 20, finale: 250 };      // the gift is worth the name on it: two new names could give each other theirs
const DEBOUNCE_MS = 150;
const UNHEARD = 'engine.unheard', NEWS_MS = 2500;      // note: quarters that came while nobody was there to hear of it; told after an arrival, first the place, then the news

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
  const scope = id => `user:${id}`, noted = (id, key, fallback) => k.store.get(scope(id), key, fallback), note = (id, key, value) => k.store.set(scope(id), key, value), name = id => k.users.get(id)?.name ?? 'somebody';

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
  /** True when it left for a browser. */
  function tell(userId, kind, more = {}) {
    const heard = k.net.toUser(userId, MSG.news, { kind, ...more, page: pageOf(userId) });
    for (const fn of watchers) fn(userId, kind);
    return heard;
  }
  const waiting = new Set();
  /** Something that the page depends on is different (a try, a visit). Told once, a moment later, however often this is called. */
  function touch(userId) {
    if (waiting.has(userId)) return;
    waiting.add(userId);
    k.after(DEBOUNCE_MS, () => { waiting.delete(userId); if (k.users.isOnline(userId)) tell(userId, 'page'); });
  }
  /** Only called inside the step that writes down what it is for: both are saved, or neither. What the file refuses therefore goes on to the caller. */
  function pay(userId, coins, reason, key) {
    try { k.tryUse('economy')?.reward(userId, { coins, once: true }, reason, `hunt:${key}:${userId}`); } catch (err) {
      if (err?.errcode !== undefined) throw err;
      k.log.error('A prize could not be paid:', err);
    }
  }
  const sky = (kind, opts) => { try { k.tryUse('atmos')?.spectacle(kind, opts); } catch (err) { k.log.error('The sky did not change:', err); } };

  // ── writing ─────────────────────────────────────────────────────────────
  // What is written and what is paid for it is one transaction. Whatever others hear of it comes after that, never inside.
  /** The highest place anybody ever had: key is a quarter or 'finale'. The rows count too, because they may be older than the counter. */
  function highest(key) {
    const { n } = key === 'finale' ? db.get('SELECT max(COUNT(*), coalesce(MAX(place), 0)) AS n FROM hunt_finale')
      : db.get('SELECT max(COUNT(*), coalesce(MAX(place), 0)) AS n FROM hunt_quarters WHERE quarter = ?', key);
    return Math.max(n, k.store.get('global', `place.${key}`, 0));
  }
  /** The next place. It only grows: when somebody leaves for good, nobody else gets their place. */
  function nextPlace(key) {
    const n = highest(key) + 1;
    k.store.set('global', `place.${key}`, n);
    return n;
  }
  /** Somebody found a trace. True when it is new to them. Unknown ids are a mistake of the caller. */
  function clue(userId, id) {
    const trace = book?.get(id);
    if (!trace) throw new Error(`there is no trace "${id}"`);
    const first = !started(userId);
    const fresh = db.tx(() => {
      if (!db.run('INSERT INTO hunt_traces VALUES (?, ?, ?) ON CONFLICT DO NOTHING', userId, id, k.now()).changes) return false;
      pay(userId, first ? PAY.first : PAY.clue, 'Something Ida left behind', `clue:${id}`);
      return true;
    });
    if (!fresh) return false;
    k.bus.emit('hunt:clue', { userId, id });
    tell(userId, 'clue', { id, title: trace.title, trial: trace.trial ?? null, first });
    return true;
  }

  /** The quarter and its coins. The place, or 0 when they hold it already. */
  function write(userId, quarter, from, line) {
    return db.tx(() => {
      if (has(userId, quarter)) return 0;
      const place = nextPlace(quarter);
      db.run('INSERT INTO hunt_quarters VALUES (?, ?, ?, ?, ?, ?, ?)', userId, quarter, k.now(), place, from?.id ?? null, from?.name ?? null, line);
      pay(userId, quarter === 'fourth' ? PAY.fourth : PAY.trial, quarter === 'fourth' ? 'Somebody gave you a quarter' : `The quarter of ${quarterOf(quarter).title}`, quarter);
      return place;
    });
  }
  function celebrate(userId, quarter, place, from) {
    const q = quarterOf(quarter);
    k.bus.emit('hunt:quarter', { userId, quarter, first: place === 1 });
    if (!tell(userId, 'quarter', { quarter, place, from: from ?? null }) && !from && k.users.get(userId)) {
      try { note(userId, UNHEARD, [...noted(userId, UNHEARD, []), { quarter, place, from: null }]); } catch (err) { k.log.error('News for somebody who is out could not be kept:', err); }
    }
    sky('quarter', { color: q.color, name: name(userId), text: from ? `holds the quarter of ${from.name}` : `earned the quarter of ${q.title}` });
  }
  /** What was earned while they were out is celebrated when they are back. */
  function catchUp({ player: { id } }) {
    if (!noted(id, UNHEARD, []).length) return;
    k.after(NEWS_MS, () => {
      const list = noted(id, UNHEARD, []);
      if (list.length && list.every(news => tell(id, 'quarter', news))) note(id, UNHEARD, []);
    });
  }
  for (const event of ['room:join', 'room:back']) k.bus.on(event, catchUp);
  /** A trial is solved. Call it when the server itself has seen it. True when it is their first time; then sky, coins, event and news follow by themselves. */
  function award(userId, quarter) {
    if (!TRIALS.includes(quarter)) throw new Error(`"${quarter}" cannot be earned`);
    const place = write(userId, quarter, null, '');
    if (place) celebrate(userId, quarter, place, null);
    return place > 0;
  }

  /** null when from may give their quarter to to, otherwise the sentence why not. */
  function mayGive(from, to) {
    if (from === to) return 'You cannot use your own. You can only give it to somebody else.';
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
      pay(from, PAY.given, `You gave your quarter to ${taker.name}`, 'given');
      return write(to, 'fourth', giver, line) || k.fail(`${taker.name} already holds one.`);
    });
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

  /**
   * All four, and the question has been answered: the world exists. The place in the order of everybody, or 0 when they had done it before.
   * also(): whatever else has to be written in the same step.
   */
  function finish(userId, worldId, line = '', also = null) {
    if (quarters(userId).length < QUARTERS.length) k.fail('It takes four.');
    const place = db.tx(() => {
      if (db.get('SELECT 1 AS yes FROM hunt_finale WHERE user_id = ?', userId)) return 0;
      const n = nextPlace('finale');
      db.run('INSERT INTO hunt_finale VALUES (?, ?, ?, ?, ?)', userId, n, worldId, line, k.now());
      pay(userId, PAY.finale, 'You started the last cabinet', 'finale');
      also?.();
      return n;
    });
    if (!place) return 0;
    k.bus.emit('hunt:finale', { userId });
    tell(userId, 'finale', { place, world: worldId });
    sky('finale', { name: name(userId), text: 'started the last cabinet' });
    return place;
  }

  k.bus.on('user:remove', ({ user }) => {
    db.tx(() => {
      for (const key of [...QUARTERS.map(q => q.id), 'finale']) k.store.set('global', `place.${key}`, highest(key));       // before the rows go
      for (const table of ['hunt_traces', 'hunt_quarters', 'hunt_given', 'hunt_finale']) db.run(`DELETE FROM ${table} WHERE user_id = ?`, user.id);
      for (const key of Object.keys(k.store.all(scope(user.id)))) k.store.del(scope(user.id), key);
    });
    for (const fn of watchers) fn(user.id, 'gone');
  });

  return {
    state, quarters, has, found, traces, started, leaders, clue, award, mayGive, give, giftFromFolk, finish, touch,
    /** Small saved notes of a part about a person: note('u1', 'memory.rooms', []). Keys begin with the name of the part. */
    note: noted,
    setNote(userId, key, value) { note(userId, key, value); touch(userId); },
    /** fn(userId, kind) after every news, also 'page' and 'gone'. For the board and for things in a room that look different to those who know more. */
    onChange(fn) { watchers.add(fn); return () => watchers.delete(fn); },
    _book(b) { book = b; }, _page(fn) { pageOf = fn; },
  };
}
