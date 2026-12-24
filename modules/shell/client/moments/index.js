// Hints, big moments, the countdown, the people board on Tab. Owner: W18.3.
import { createBig } from './big.js';
import { createBoard } from './board.js';
import { createCount } from './count.js';
import { createHints } from './hints.js';

export function create(shell) {
  const { app } = shell, { root } = app.ui;

  // Light that changes quickly is for those who like it: everybody else gets signs that are simply lit.
  const flashes = () => app.settings.get('shell.flashes') !== false;
  const mark = () => root.classList.toggle('shell-steady', !flashes());
  app.settings.on('shell.flashes', mark);

  const big = createBig(shell, { steady: () => shell.calm() || !flashes(), counting: () => count.running });
  const count = createCount(shell, { clear: big.clear });
  const board = createBoard(shell);
  shell.taken = () => big.showing || count.running || board.isOpen || shell.asking;
  const hints = createHints(shell, { tour: () => shell.tour, busy: () => shell.taken() || Boolean(app.store.get('logic.game')) });

  return {
    api: { hint: hints.hint, big: big.big, count: count.count, column: board.column },
    start() {
      mark();                                            // the setting is defined by another part, so its first value is read here
      board.start(() => { hints.situation.board = true; });
      hints.start();
    },
  };
}
