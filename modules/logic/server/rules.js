/**
 * Games: who plays, points, clocks, teams, winning (shared/defs/games.js). Returns what other parts may ask.
 * While somebody plays, player.data.logicGame = { cabinet: prop id, team: 'a' | 'b' | null }.
 */
export function rules(k, { engine }) {
  engine.gadget('logic:game', { use() { return {}; } });
  return {
    /** The running game of a player: { cabinet, team } or null. */
    gameOf: player => player.data.logicGame ?? null,
  };
}
