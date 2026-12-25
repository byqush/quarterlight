// Tables, tickets, top lines: what a finished run is worth. Owner: W16.4.
//
// ever    the scores of the kernel, board arcade:<game>: the best run of every player      today   arcade_runs, empty again at midnight of the server
// Ida is one line among them, never a user. The state arcade.lines { <game>: n } counts up whenever something on a table has changed: boards and open panels ask again.
import { MSG, SCHEMA, STATE, boardOf } from '../shared/ids.js';
import { GAMES, gameOf } from '../shared/games/index.js';
import { stepAbove } from '../shared/defs/goals.js';
import { createRuns } from './scores/runs.js';
import { createTickets } from './scores/tickets.js';

const SHOWN = 10;                      // lines of a table
const MOST = 1000;                     // lines read to find a place and the next name
const CLOCK_MS = 5000;                 // between two looks whether a new day has begun
const LINES = 'arcade.lines';
const TOO_SLOW = 'This run was more than 15 seconds slower than the clock of the house, so it is not on the table.';

/** What runs in this process at the moment; the tests settle runs through it that nobody has the time to play. */
export const live = { scores: null, runs: null };

export function create(arcade) {
  const { k } = arcade, runs = createRuns(k), tickets = createTickets(k, runs);
  const ever = new Map(), turned = {};                 // game -> its whole table, kept until it changes; game -> how often it has changed
  let day = runs.today();
  for (const g of GAMES) { k.scores.define(boardOf(g.id), { title: g.title, order: 'high' }); turned[g.id] = 1; }

  // ── the tables ──────────────────────────────────────────────────────────
  function table(gameId) {
    if (!ever.has(gameId)) {
      const list = k.scores.top(boardOf(gameId), MOST).map(e => ({ userId: e.userId, name: e.name, initials: e.initials, score: e.score, at: e.at, ida: false })), { ida } = gameOf(gameId);
      const at = list.findIndex(e => e.score <= ida);
      list.splice(at < 0 ? list.length : at, 0, { userId: null, name: 'Ida', initials: 'IDA', score: ida, at: 0, ida: true });
      ever.set(gameId, list.map((e, i) => ({ rank: i + 1, ...e })));
    }
    return ever.get(gameId);
  }
  /** The best lines of a game with Ida's among them: [{ rank, userId, name, initials, score, at, ida }]. Hers has no userId. */
  const lines = (gameId, limit = SHOWN) => (gameOf(gameId) ? table(gameId).slice(0, limit) : []);
  const today = (gameId, limit = SHOWN) => runs.best(gameId, limit).map((e, i) => ({ rank: i + 1, ...e, ida: false }));
  const tops = () => Object.fromEntries(GAMES.map(g => { const [{ initials, score, ida }] = lines(g.id, 1); return [g.id, { initials, score, ida }]; }));

  /** Something on these tables is different now: everybody who looks at one is told. */
  function changed(games) {
    if (!games.length) return;
    for (const id of games) { ever.delete(id); turned[id]++; }
    const all = tops(), text = JSON.stringify(all);
    for (const room of k.rooms.all()) {
      room.state.set(LINES, { ...turned });
      if (JSON.stringify(room.state.get(STATE.tops) ?? null) !== text) room.state.set(STATE.tops, all);
    }
  }
  const standsOn = userId => GAMES.filter(g => table(g.id).some(e => e.userId === userId)).map(g => g.id);

  // ── a run is over ───────────────────────────────────────────────────────
  const placeOf = (gameId, userId) => table(gameId).find(e => e.userId === userId) ?? null;
  /** The next goal: the line above this score, or an early score of Ida's when that is nearer and the player has never had as much. */
  function above(gameId, score, userId) {
    const line = table(gameId).findLast(e => e.score > score && e.userId !== userId) ?? null, step = stepAbove(gameId, Math.max(score, placeOf(gameId, userId)?.score ?? 0));
    return step && (!line || step.score < line.score) ? step : line;
  }
  const answer = (run, more) => {
    const mine = placeOf(run.game, run.userId);
    return { best: false, mine: mine?.score ?? 0, rank: mine?.rank ?? 0, record: false, tickets: 0, next: null, top: lines(run.game, 5), counted: false, why: '', ...more };
  };

  function tellRecord(run, before) {
    const u = k.users.get(run.userId), friend = run.partner && k.users.get(run.partner);
    run.room.send(MSG.record, { id: run.prop.id, game: run.game, name: friend ? `${u.name} and ${friend.name}` : u.name, initials: u.initials, color: u.color, score: run.score, before });
  }

  /** run = { userId, game, run, score, frames, counts, mode, won, partner, state, room, prop }. Called once for each person; a second time for the same run pays nothing. */
  function settle(run) {
    const game = gameOf(run.game), versus = run.mode === 'versus';
    if (!versus && !(run.score > 0)) return answer(run);
    if (!run.counts) return answer(run, { why: TOO_SLOW, next: versus ? null : above(run.game, run.score, run.userId) });
    const done = k.db.tx(() => {
      if (!runs.add({ run: run.run, userId: run.userId, game: run.game, score: run.score, board: !versus })) return null;
      if (versus) return { ...tickets.pay(run, game), best: false, record: false };
      const [before] = lines(run.game, 1), first = run.score > before.score, record = first || (!!run.partner && run.score === before.score && runs.isRecord(run.run));
      const { best } = k.scores.submit(boardOf(run.game), run.userId, run.score, { run: run.run });
      if (record) runs.markRecord(run.run, run.userId);
      return { ...tickets.pay(run, game, { best, record }), best, record, first, before };
    });
    if (!done) return answer(run);                     // settled before: nothing is counted or paid twice
    if (versus) return answer(run, { tickets: done.tickets, why: done.why });
    if (done.best || today(run.game).some(e => e.userId === run.userId && e.score === run.score)) changed([run.game]);
    if (done.first) tellRecord(run, done.before);
    k.bus.emit('arcade:score', { userId: run.userId, cabinet: run.game, score: run.score, record: done.record });
    return answer(run, { best: done.best, record: done.record, tickets: done.tickets, next: above(run.game, run.score, run.userId), counted: true, why: done.why });
  }

  // ── looking ─────────────────────────────────────────────────────────────
  k.net.on(MSG.tables, { schema: SCHEMA.tables, rate: [30, 5] }, ({ user }, { game }) => {
    if (!gameOf(game)) k.fail('There is no such game.');
    const now = today(game, MOST), mineToday = now.find(e => e.userId === user.id) ?? null, mine = placeOf(game, user.id);
    return { game, ever: lines(game), today: now.slice(0, SHOWN), mine, mineToday, next: mine && above(game, mine.score, user.id), tickets: tickets.has(user.id) };
  });
  k.bus.on('room:open', ({ room }) => { room.state.set(STATE.tops, tops()); room.state.set(LINES, { ...turned }); });
  k.bus.on('user:update', ({ user, patch }) => { if ('name' in patch || 'initials' in patch) changed(standsOn(user.id)); });
  k.bus.on('user:remove', ({ user }) => {
    runs.forget(user.id);
    k.after(500, () => changed(GAMES.map(g => g.id)));                       // the kernel takes the rows of its own tables away only after this event
  });

  /** At midnight the tables of today are empty again. */
  function turnPage() {
    const now = runs.today();
    if (now === day) return;
    day = now;
    runs.sweep();
    changed(GAMES.map(g => g.id));
  }

  const api = {
    settle, lines, today, tops, turnPage,
    /** The latest records of the house, newest first: [{ game, title, name, initials, score, at }]. */
    records: (limit = SHOWN) => runs.records(Math.max(1, Math.min(100, Math.floor(limit) || SHOWN))).map(r => ({ game: r.game, title: gameOf(r.game)?.title ?? r.game, name: r.name, initials: r.initials, score: r.score, at: r.at })),
    tickets: tickets.has,
    /** Whether this player has ever finished a run of this game that was worth something. Matches against a friend are remembered for eight days. */
    known: (userId, game) => !!placeOf(game, userId) || runs.played(userId, game),
    /** What was written down of a run of this player, also before a restart: { score }, or null when it was worth nothing or got lost. */
    written(run, userId) { const row = runs.get(run, userId); return row ? { score: row.score } : null; },
  };
  Object.assign(live, { scores: api, runs });
  return {
    api,
    start() { runs.sweep(); k.every(CLOCK_MS, turnPage); },
  };
}
