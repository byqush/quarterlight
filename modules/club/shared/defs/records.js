// The record player. Owner: W17.2.
import { PROP } from '../ids.js';

export const PROPS = [
  {
    id: PROP.records, title: 'Record player', category: 'Music', tags: ['music', 'record', 'song', 'jukebox', 'vinyl', 'track'], size: [1.1, 1.12, 0.64], colliders: 'box', use: 'Records',
    light: { rgb: [5, 3, 1], at: [-0.2, 0.95, 0.35] }, data: {}, schema: {},
  },
];
export const HELP = [
  {
    id: 'club:records', title: 'The music of your world', group: 'Building',
    body: 'Every world has its music. Yours is chosen with a record player: open the shelf while you build, look under Music and put one down. Then press [[interact.use]] beside it. In the crate stand eight records.\n\n'
      + 'Whoever may build in a world chooses for everybody. The record changes for all who are there, and it is still on tomorrow. “Back to the usual music” takes it off again. Without a record a world sounds like the time of day it stands in.\n\n'
      + 'Would you rather hear something else alone? Choose “Only me”. As a visitor you always do. It lasts until you leave.\n\n'
      + 'Everybody hears the same bar at the same moment, so you can dance to it together. How loud the music is, or whether there is any, is up to you: Settings, Sound.',
  },
];
