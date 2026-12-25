// Best results of a game, kept by the platform (k.scores) on the board "logic:<cabinet id>".
// Whoever reached the goal together stands there together: one line for all of them, "Ann and Bob", not a first and a second place for the same time.
// A cabinet that is changed from times to points starts a new board, because seconds and points cannot stand on one list.
// A round with a goal is a race to it, so it counts in times. Whoever never got there has their points on a second board, "<board>.short": they stand below every time.

import { names } from '../../shared/names.js';

export const ROWS = 5;
const DEEP = 1000;                       // people of a shared list that are looked at to make lines of them
const SHORT = '.short';

/** What a game is measured in: 'time' (less is better) or 'points' (more is better). */
export const unitOf = ({ kind, goal }) => (kind === 'round' && !goal ? 'points' : 'time');

/** The board of the cabinet to which a board belongs. */
export const mainOf = id => (id.endsWith(SHORT) ? id.slice(0, -SHORT.length) : id);

export function createBest(k) {
  const defined = new Map();             // board id -> what it was defined with
  const shared = new Set();              // boards of games that everybody wins together
  const goals = new Set();               // boards of rounds with a goal

  /** The board of a cabinet for its present unit. */
  function board(room, cabinet, data) {
    const scope = `world:${room.world.id}`, key = `board:${cabinet}`, unit = unitOf(data), goal = data.kind === 'round' && data.goal > 0;
    // "goal" and not "time": before that, rounds that nobody had finished left the time limit there, and a round the others had left a time that nobody can beat.
    // Nothing tells such a line from a true one, so these boards begin anew.
    const kept = goal ? 'goal' : unit;
    let was = k.store.get(scope, key);
    if (was?.unit !== kept) k.store.set(scope, key, was = { unit: kept, n: was ? was.n + 1 : 0 });
    const id = `logic:${cabinet}${was.n ? `.${was.n}` : ''}`, look = `${kept} ${data.title}`;
    if (data.kind === 'together') shared.add(id); else shared.delete(id);
    if (goal) goals.add(id); else goals.delete(id);
    if (defined.get(id) !== look) {
      defined.set(id, look);
      k.scores.define(id, { title: data.title, order: unit === 'time' ? 'low' : 'high', format: unit === 'time' ? 'time' : 'number' });
      if (goal) k.scores.define(id + SHORT, { title: data.title, order: 'high', format: 'number' });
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
  /** Everybody in a round with a goal, in their order: first the times, then the points of those without one. These carry u: 'points'. */
  function both(id) {
    const times = k.scores.top(id, DEEP).map(plain), home = new Set(times.map(r => r.id));
    return [...times, ...k.scores.top(id + SHORT, DEEP).filter(r => !home.has(r.userId)).map(r => ({ ...plain(r), u: 'points' }))];
  }
  /** The best result of one player so far: { score, meta } or null. */
  function own(id, userId) {
    const rank = k.scores.rank(id, userId), row = rank > 0 && rank <= 1000 ? k.scores.top(id, rank).find(r => r.userId === userId) : null;
    return row ? { score: row.score, meta: row.meta } : null;
  }

  return {
    board, own,
    /** The first places, as the browsers get them. A line of several people has all their ids. */
    top: id => (shared.has(id)
      ? lines(id).slice(0, ROWS).map(line => ({ ...line, name: names(line.ids.map(u => k.users.get(u)?.name)) || line.name }))
      : goals.has(id) ? both(id).slice(0, ROWS) : k.scores.top(id, ROWS).map(plain)),
    submit(id, userId, score, meta) {
      const r = k.scores.submit(id, userId, score, meta);
      return shared.has(id) ? { ...r, rank: 1 + lines(id).findIndex(line => line.ids.includes(userId)) } : r;
    },
    /** The points of somebody who has not reached the goal. Once they have a time, points are no best of theirs any more. was: what they had before, u its unit. */
    short(id, userId, points) {
      const time = own(id, userId), before = time ?? own(id + SHORT, userId), r = k.scores.submit(id + SHORT, userId, points);
      return { best: !time && r.best, rank: 1 + both(id).findIndex(row => row.id === userId), was: before && { score: before.score, u: time ? 'time' : 'points' } };
    },
    count: id => (shared.has(id) ? lines(id).length : goals.has(id) ? both(id).length : k.scores.boards().find(b => b.id === id)?.players ?? 0),
  };
}
