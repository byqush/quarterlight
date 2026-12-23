// Best results of a game, kept by the platform (k.scores) on the board "logic:<cabinet id>".
// A cabinet that is changed from times to points starts a new board, because seconds and points cannot stand on one list.

export const ROWS = 5;

/** What a game is measured in: 'time' (less is better) or 'points' (more is better). */
export const unitOf = ({ kind, goal }) => (kind === 'round' && !goal ? 'points' : 'time');

export function createBest(k) {
  const defined = new Map();             // board id -> what it was defined with

  /** The board of a cabinet for its present unit. */
  function board(room, cabinet, data) {
    const scope = `world:${room.world.id}`, key = `board:${cabinet}`, unit = unitOf(data);
    let was = k.store.get(scope, key);
    if (was?.unit !== unit) k.store.set(scope, key, was = { unit, n: was ? was.n + 1 : 0 });
    const id = `logic:${cabinet}${was.n ? `.${was.n}` : ''}`, look = `${unit} ${data.title}`;
    if (defined.get(id) !== look) {
      defined.set(id, look);
      k.scores.define(id, { title: data.title, order: unit === 'time' ? 'low' : 'high', format: unit === 'time' ? 'time' : 'number' });
    }
    return id;
  }

  return {
    board,
    /** The first places, as the browsers get them. */
    top: id => k.scores.top(id, ROWS).map(r => ({ id: r.userId, name: r.name, i: r.initials, s: r.score })),
    /** The best result of one player so far: { score, meta } or null. */
    own(id, userId) {
      const rank = k.scores.rank(id, userId), row = rank > 0 && rank <= 1000 ? k.scores.top(id, rank).find(r => r.userId === userId) : null;
      return row ? { score: row.score, meta: row.meta } : null;
    },
    submit: (id, userId, score, meta) => k.scores.submit(id, userId, score, meta),
    count: id => k.scores.boards().find(b => b.id === id)?.players ?? 0,
  };
}
