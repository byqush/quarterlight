// Best results of a game, kept by the platform (k.scores) on the board "logic:<cabinet id>".
// Whoever reached the goal together stands there together: one line for all of them, "Ann and Bob", not a first and a second place for the same time.
// A cabinet that is changed from times to points starts a new board, because seconds and points cannot stand on one list.

import { names } from '../../shared/names.js';

export const ROWS = 5;
const DEEP = 1000;                       // people of a shared list that are looked at to make lines of them

/** What a game is measured in: 'time' (less is better) or 'points' (more is better). */
export const unitOf = ({ kind, goal }) => (kind === 'round' && !goal ? 'points' : 'time');

export function createBest(k) {
  const defined = new Map();             // board id -> what it was defined with
  const shared = new Set();              // boards of games that everybody wins together

  /** The board of a cabinet for its present unit. */
  function board(room, cabinet, data) {
    const scope = `world:${room.world.id}`, key = `board:${cabinet}`, unit = unitOf(data);
    let was = k.store.get(scope, key);
    if (was?.unit !== unit) k.store.set(scope, key, was = { unit, n: was ? was.n + 1 : 0 });
    const id = `logic:${cabinet}${was.n ? `.${was.n}` : ''}`, look = `${unit} ${data.title}`;
    if (data.kind === 'together') shared.add(id); else shared.delete(id);
    if (defined.get(id) !== look) {
      defined.set(id, look);
      k.scores.define(id, { title: data.title, order: unit === 'time' ? 'low' : 'high', format: unit === 'time' ? 'time' : 'number' });
    }
    return id;
  }

  const plain = r => ({ id: r.userId, name: r.name, i: r.initials, s: r.score });
  /** A shared list as lines. The result says who was there (meta.ids); older ones are known by their time, which only people of the same game have in common. */
  function lines(id) {
    const list = [], by = new Map();
    for (const r of k.scores.top(id, DEEP)) {
      const key = r.meta?.run ?? r.score, line = by.get(key);
      if (line) { if (!line.ids.includes(r.userId)) line.ids.push(r.userId); continue; }
      const fresh = { ...plain(r), ids: r.meta?.ids ? [...r.meta.ids] : [r.userId] };
      by.set(key, fresh);
      list.push(fresh);
    }
    return list;
  }

  return {
    board,
    /** The first places, as the browsers get them. A line of several people has all their ids. */
    top: id => (shared.has(id)
      ? lines(id).slice(0, ROWS).map(line => ({ ...line, name: names(line.ids.map(u => k.users.get(u)?.name)) || line.name }))
      : k.scores.top(id, ROWS).map(plain)),
    /** The best result of one player so far: { score, meta } or null. */
    own(id, userId) {
      const rank = k.scores.rank(id, userId), row = rank > 0 && rank <= 1000 ? k.scores.top(id, rank).find(r => r.userId === userId) : null;
      return row ? { score: row.score, meta: row.meta } : null;
    },
    submit(id, userId, score, meta) {
      const r = k.scores.submit(id, userId, score, meta);
      return shared.has(id) ? { ...r, rank: 1 + lines(id).findIndex(line => line.ids.includes(userId)) } : r;
    },
    count: id => (shared.has(id) ? lines(id).length : k.scores.boards().find(b => b.id === id)?.players ?? 0),
  };
}
