// Real tables for the screens: the high scores of the places of the city, and the brightest worlds.
// Only boards of the platform itself are shown. A game somebody builds has a board too, but its title could come out of a private world.
import { STATE } from '../../shared/ids.js';
import { WORLDS_STATE } from '../../shared/defs/voice.js';
import { readable } from './news.js';

const PLACES = /^(arcade|arena|club|motion|race):/;
const BOARDS = 8, ROWS = 4, WORLDS = 6;
const SOON = 300;                        // ms: several scores in one moment are counted once
const LOOK = 60000;                      // ms between two looks at the order of the worlds, which changes with their visitors
const IDA = 'IDA';

/** Puts a value into the state of a room, only when it is another one. */
function set(room, key, value) { if (JSON.stringify(room.state.get(key)) !== JSON.stringify(value)) room.state.set(key, value); }

export function createTables(k, cityRooms) {
  let scores = [], worlds = [], waiting = null, waitingWorlds = null;

  const initialsOf = row => (row.initials || [...(row.name ?? '')].slice(0, 3).join('') || '???').toUpperCase();
  /** The lines of a board. In the arcade Ida's own scores stand among them, as on the cabinets. */
  function linesOf(board) {
    const [place, id] = [board.id.slice(0, board.id.indexOf(':')), board.id.slice(board.id.indexOf(':') + 1)], arcade = place === 'arcade' ? k.tryUse('arcade') : null;
    if (typeof arcade?.lines === 'function') return arcade.lines(id, ROWS).map(row => [row.ida ? IDA : initialsOf(row), row.score]);
    return k.scores.top(board.id, ROWS).map(row => [initialsOf(row), row.score]);
  }
  function readScores() {
    const boards = k.scores.boards().filter(b => b.players > 0 && PLACES.test(b.id));
    const latest = b => k.scores.top(b.id, 20).reduce((at, row) => Math.max(at, row.at), 0);
    return boards.map(b => [latest(b), b]).sort((a, b) => b[0] - a[0]).slice(0, BOARDS).map(([, b]) => ({ title: b.title, format: b.format, rows: linesOf(b) }));
  }
  /** Worlds everybody may enter. Without the module that knows which ones are lit, those people have visited. */
  function readWorlds() {
    const service = k.tryUse('worlds');
    const list = typeof service?.featured === 'function' ? service.featured(WORLDS * 2) : k.worlds.list({ visibility: 'public', system: false, sort: 'glow', limit: WORLDS * 2 }).filter(w => w.ownerId);
    return list.filter(w => k.worlds.get(w.id)?.visibility === 'public').map(w => ({ id: w.id, name: readable(k, w.name), by: readable(k, w.by || w.ownerName || '') ?? '' })).filter(w => w.name).slice(0, WORLDS);
  }

  function safely(what, read, old) { try { return read(); } catch (err) { k.log.warn(`The ${what} for the screens could not be read:`, err); return old; } }
  const show = room => { set(room, STATE.scores, scores.length ? scores : null); set(room, WORLDS_STATE, worlds.length ? worlds : null); };
  function look() {
    waiting = null;
    scores = safely('scores', readScores, scores);
    cityRooms().forEach(show);
  }
  function lookAtWorlds() {
    waitingWorlds = null;
    worlds = safely('worlds', readWorlds, worlds);
    cityRooms().forEach(show);
  }
  const soon = () => { waiting ??= k.after(SOON, look); }, worldsSoon = () => { waitingWorlds ??= k.after(SOON, lookAtWorlds); };

  k.bus.on('score', ({ board, best }) => { if (best && PLACES.test(board)) soon(); });
  k.bus.on('user:remove', () => { soon(); worldsSoon(); });
  k.bus.on('user:update', ({ patch }) => { if ('initials' in patch || 'name' in patch) { soon(); worldsSoon(); } });
  k.bus.on('worlds:ignite', worldsSoon);
  k.bus.on('world:remove', worldsSoon);
  k.bus.on('world:update', ({ patch }) => { if ('visibility' in patch || 'name' in patch) worldsSoon(); });
  k.every(LOOK, () => { if (cityRooms().some(room => room.players.size)) worldsSoon(); });

  return {
    /** Reads everything anew for a city that opens. */
    open() { look(); lookAtWorlds(); },
  };
}
