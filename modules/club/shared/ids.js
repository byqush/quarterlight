// Names that travel or are saved: ids of props and marks, messages with their schemas, keys of the room state. Frozen: ask the lead.
import { CHART } from './chart.js';
import { TRACKS } from './tracks.js';

export const SLUG = 'float';
export const FLOAT_TRACK = 'club:float';

/** Props. Worlds are saved with these names, so they never change. More decorations of the Float may be added in defs/float.js. */
export const PROP = {
  records: 'club:records',                 // the record player: chooses the music of a world
  lanes: 'club:lanes',                     // the table with four lanes, for one or two
  note: 'club:note', sequencer: 'club:sequencer', speaker: 'club:speaker', busker: 'club:busker',
};

/** Marks of the Float, set by server/float/world.js. floor: data { r }. air: data { w, h, d }, y is its underside. lanes: twice. */
export const MARK = { floor: 'club-floor', air: 'club-air', deck: 'club-deck', lanes: 'club-lanes', exit: 'club-exit' };

/** Client to server unless it says otherwise. Every one is answered, errors are sentences. */
export const MSG = {
  beat: 'club.beat',                       // { beat, off } a jump on the beat in the Float -> { gain }
  record: 'club.record',                   // { track } the music of this world, builders only, '' = the usual one -> { track }
  open: 'club.lanes.open',                 // { id, song, level } sit down at a table, or change the choice before the start -> the public state of the table
  ready: 'club.lanes.ready',               // { id } -> {}
  hits: 'club.lanes.hits',                 // { id, run, notes: [[note, off]] } what was hit since the last message -> {}
  leave: 'club.lanes.leave',               // { id } -> {}
  result: 'club.lanes.result',             // server to player: { id, run, score, best, rank, full, counts }
  step: 'club.step',                       // { id, row, step, on } one cell of a sequencer -> {}
  along: 'club.along',                     // { who } dance along with a regular of the Float, -1 = stop -> {}. The others see it in player.extra['club.along']
  play: 'club.play',                       // { id, note } a note block was struck -> {}
  played: 'club.played',                   // server to the others: { id, note, by }
};

export const SCHEMA = {
  beat: { beat: 'int:0..99999999999', off: 'num:-500..500' },
  record: { track: ['', ...TRACKS.map(t => t.id)] },
  open: { id: 'id', song: CHART.songs, level: CHART.levels },
  ready: { id: 'id' },
  hits: { id: 'id', run: 'int:0..9999999', notes: { list: { list: 'num:-100000..100000', min: 2, max: 2 }, min: 1, max: 40 } },
  leave: { id: 'id' },
  along: { who: 'int:-1..11' },
  step: { id: 'id', row: 'int:0..15', step: 'int:0..31', on: 'bool' },
  play: { id: 'id', note: 'int:0..36' },
};

/** Public field of a player: the number of the regular they dance along with. */
export const ALONG_KEY = 'club.along';
/** And where they looked when it began, radians: the regular comes to that side of them, on every screen the same. */
export const ALONG_WAY = 'club.along.way';

/** Room state, seen by everybody in the room and there for late arrivals. */
export const STATE = {
  charge: 'club.charge',                   // number 0..1: how far the dancers have charged the coming Drop
  drop: 'club.drop',                       // { cycle, power, people } of the latest Drop, written one beat before it begins (see drop.js)
  lanes: id => `club.lanes.${id}`,         // the public state of one table, described in server/lanes.js
};
