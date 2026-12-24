// Note blocks, sequencers, speakers, the suitcase band and the thump behind the door of the Float in the browser. Owner: W17.5.
//   make/sounds.js  the instruments     make/player.js  everything that plays in time     make/notes.js     note blocks: looks, feet, tuning
//   make/tunes.js   the band's sheets   make/grid.js    the panel of a sequencer          make/machines.js  sequencer and speaker
//   make/busker.js  the suitcase band   make/door.js    what one hears of the Float from outside
import { defineSounds } from './make/sounds.js';
import { createPlayer } from './make/player.js';
import { createNotes } from './make/notes.js';
import { createGrid } from './make/grid.js';
import { createMachines } from './make/machines.js';
import { createBusker } from './make/busker.js';
import { createDoor } from './make/door.js';

export function create(club) {
  const sounds = defineSounds(club.app), player = createPlayer(club, sounds);
  const notes = createNotes(club, sounds), grid = createGrid(club, player, sounds);
  player.open = grid.open;
  createMachines(club, player);
  const busker = createBusker(club, player), door = createDoor(club, player);
  return { start() {}, inside: { player, notes, grid, busker, door } };
}
