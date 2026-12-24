// The hall alive: what decorates it, the board of bulbs, the light show for a record, and the cabinet that is out of order. Owner: W16.5.
import { DECO } from '../shared/defs/hall.js';
import { createBoard } from './hall/board.js';
import { createBroken } from './hall/broken.js';
import { defineExit } from './hall/exit.js';
import { defineModels } from './hall/models.js';
import { createShow, defineFanfare } from './hall/show.js';

export function create(arcade) {
  const { app } = arcade, board = createBoard(arcade), broken = createBroken(arcade);
  const show = createShow(arcade, board);
  return {
    api: { /** The record that is being celebrated right now, or null. */ celebrating: show.now },
    start() {
      defineFanfare(app);
      defineModels(arcade);
      defineExit(arcade);
      app.props.model(DECO.bulbs, board.model);
      broken.start();
    },
  };
}
