// How smoothly the others move on this screen, measured. Owner: W08.1.
//
// createCrowd(c) -> { stats() -> { people, delay, late } }
// people: figures in this room. delay: ms the others are drawn behind the server. late: share (0..1) of drawn moments for which no update had come in time.
// The kernel keeps the numbers: the delay follows the line, see Lag in client/kernel/players.js. On a calm line it is about 100 ms, on a bad one up to 250.

export function createCrowd({ app }) {
  return {
    stats() {
      const { delay, late } = app.players._stats();
      return { people: app.players.all().length, delay, late };
    },
  };
}
