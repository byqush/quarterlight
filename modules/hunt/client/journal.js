// The journal, the panes on the screen, the High Board, the gift, in the browser. Owner: W13.1.
import { SETTING } from '../shared/defs/journal.js';
import { createPlace } from './journal/place.js';
import { createBook } from './journal/book.js';
import { createPanes } from './journal/panes.js';
import { createGift } from './journal/gift.js';
import { createScene } from './journal/scene.js';
import { createBoard } from './journal/board.js';
import { settingModel } from './journal/quarter.js';
import { defineSounds } from './journal/sounds.js';

export function create(hunt) {
  const { app } = hunt;
  defineSounds(app);
  const place = createPlace(hunt);
  createBook(hunt, { place });
  const panes = createPanes(hunt);
  createGift(hunt, { place });
  createScene(hunt, { after: () => panes.remind() });
  createBoard(hunt);
  return { start() { app.tryUse('economy')?.look?.(SETTING, kit => settingModel(kit)); } };
}
