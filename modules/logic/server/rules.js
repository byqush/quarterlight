/**
 * Games: who plays, points, clocks, teams, winning (shared/defs/games.js). Returns what other parts may ask.
 * While somebody plays, player.data.logicGame = { cabinet: prop id, team: 'a' | 'b' | null }.
 *
 * Room state 'logic.game.<cabinet id>', there while somebody plays or looks on. Times are server ms, durations ms:
 *   { phase: 'idle' | 'lobby' | 'on' | 'over', t0, endsAt, title, kind, color, goal, seconds, of: number of checkpoints,
 *     players: [{ id, name, state, next: [gate ids], step, team?, points?, t0?, ms?, lives?, set? }], watch: [user ids], waiting?: [user ids],
 *     teams: { a, b } or null, total?: points of all together, wins?: { ids, team, tie, why },
 *     contested?: equal sides stand in the light, so nobody scores,
 *     waits?: how many are missing before it can begin, alone?: whether those who wait may begin without them, asked?: names of people who have not answered yet }
 *   In a run every player has an own clock (t0). In a lobby t0 is the moment of GO, 0 while people are missing.
 *
 * Messages from a browser: logic.join { id } at the cabinet, or in the middle of a game: ready, again. logic.quit {}. logic.decline { id }: asked to come, not now.
 * Message to those who are asked to come: logic.ring, see rules/ring.js.
 * Message to those who play or look on: logic.moment { kind, game, ... }, for sight and sound; what must be right is in the state:
 *   go      { at, best? }                             your clock runs since `at`; best: your best result so far
 *   split   { gate, step, of, ms, gap? }              a checkpoint counts; gap to your best run, below 0 is faster
 *   missed  { why, left, points? }                    why: 'order' wrong checkpoint, 'gates' some are missing, 'points' too few, 'team' teams are fixed now,
 *                                                     'people' it cannot begin without them, 'start' it has not begun yet
 *   point   { n, total, team?, all?, from? }          points for you; from: the spark or hold point
 *   team    { team }                                  you are in this team
 *   fall    { lives? }                                back to the last checkpoint
 *   out     {}                                        no lives left, you look on
 *   home    { name, left }                            together: somebody has reached the finish
 *   declined { name }                                 somebody who was asked cannot come now
 *   wait    { over }                                  a round is on, you play in the next one. over: its result is being read
 *   left    { why }                                   you are out of the game: quit, far, fly, other, closed, changed, stop. away: you had asked for the next round and walked off
 *   result  { title, mode, won, why, ms, unit, points, rows, value?, best?, before?, beforeUnit?, rank?, of?, goal?, names?, winner?, table?, teams?, tie?, alone?, place?, watching? }
 *           rows: the first places of the best list [{ id, name, i: initials, s: score, ids?, u? }], ids: all who stand on this line together, u: 'points' for somebody who
 *           has not reached the goal of a round and so has no time. unit is that of the one who reads it: 'time' for whoever reached the goal, otherwise 'points' of `goal`
 */
import { FLAGS } from '../../../shared/constants.js';
import { createBest } from './rules/best.js';
import { JOIN_RANGE } from './rules/game.js';
import { Hall } from './rules/hall.js';
import { things } from './rules/things.js';

export function rules(k, { engine, who }) {
  const shop = { k, who, best: createBest(k) };
  const hallOf = room => room.data.logicHall ??= new Hall(shop, room);
  const gameHere = (g, need = true) => hallOf(g.room).games.get(g.id) ?? (need ? k.fail('This cabinet is out of order. Try again.') : null);

  /** Other people read the name of a game, so it goes through the filter of the platform. */
  function clean(g) {
    const r = k.tryUse('accounts')?.clean?.(g.data.title);
    if (!r) return;
    const title = (r.ok ? r.text : 'MY GAME').trim().slice(0, 24) || 'MY GAME';
    if (title !== g.data.title) g.room.props.update(g.id, { data: { title } });
  }

  engine.gadget('logic:game', {
    setup(g) { clean(g); hallOf(g.room).cabinet(g); g.out('running', false); },
    input(g, port, value, player) { if (g.def.ins.find(p => p.id === port).kind === 'level' && !value) return; gameHere(g, false)?.input(port, player); },
    use(g, player) { return gameHere(g).join(player); },
    changed(g, before) {
      const hall = hallOf(g.room), now = g.data, other = ['kind', 'teams'].some(key => before[key] !== now[key]) || !before.goal !== !now.goal;
      if (before.title !== now.title) clean(g);
      if (other) { hall.closeCabinet(g, 'changed'); hall.cabinet(g); g.out('running', false); return; }
      const game = gameHere(g, false);
      if (!game) return;
      game.board = shop.best.board(g.room, g.id, g.data);          // the list is known by the name of the game
      game.dirty = true;
      hall.dirty = true;
    },
    moved(g) { hallOf(g.room).dirty = true; },
    remove(g) { hallOf(g.room).closeCabinet(g, 'closed'); },
    tick(g, dt, now) { hallOf(g.room).step(now); },
  });
  things(engine, hallOf, who);

  // ── messages ────────────────────────────────────────────────────────────
  k.net.on('logic.join', { schema: { id: 'id' }, rate: [12, 10], room: true }, ({ room, player }, { id }) => {
    const game = room.data.logicHall?.games.get(id);
    if (!game) k.fail('That game is no longer there.');
    const c = game.g.prop;
    if (!game.players.has(player.id) && (game.ring.brings(player) || Math.hypot(player.x - c.x, player.y - c.y, player.z - c.z) > JOIN_RANGE)) {
      if (!game.ring.invited(player.id)) k.fail('Go to the cabinet to play.');
      room.data.logicHall.put(player, game.atCabinet(), 'asked');
    }
    return game.join(player);
  });
  k.net.on('logic.decline', { schema: { id: 'id' }, rate: [12, 10], room: true }, ({ room, player }, { id }) => {
    const game = room.data.logicHall?.games.get(id);
    if (game?.declined) game.declined(player); else game?.ring.no(player.id);
    return {};
  });
  k.net.on('logic.quit', { schema: {}, rate: [12, 10], room: true }, ({ room, player }) => {
    const hall = room.data.logicHall;
    if (!hall) return {};
    for (const game of hall.games.values()) {
      if (game.watch.delete(player.id)) game.dirty = true;
      if (game.next?.delete(player.id)) game.dirty = true;
      if (game.players.has(player.id)) game.leave(player, 'quit');
    }
    return {};
  });
  // Asking to stand somewhere else is no way to the finish. A line that broke asks the same question when it comes back, that is fine.
  k.net.use((ctx, type, data) => {
    if (type !== 'travel' || !data?.at || !ctx.player?.data.logicGame || ctx.player.flags & FLAGS.AWAY) return;
    const hall = ctx.room?.data.logicHall;
    hall?.gameOf(ctx.player)?.leave(ctx.player, 'far');
  });

  // ── news ────────────────────────────────────────────────────────────────
  k.bus.on('room:leave', ({ room, player }) => room.data.logicHall?.left(player));
  k.bus.on('player:respawn', ({ room, player, reason }) => room.data.logicHall?.fell(player, reason));
  k.bus.on('score', ({ board }) => { if (board.startsWith('logic:')) for (const room of k.rooms.all()) room.data.logicHall?.scored(board); });

  return {
    /** The game a player is in: { cabinet, team } or null. */
    gameOf: player => player?.data.logicGame ?? null,
    /** Is this person in the middle of a round or a run? */
    busy(userId) { const p = k.rooms.playerOf(userId); return p?.room.data.logicHall?.gameOf(p)?.holds(userId) === true; },
  };
}
