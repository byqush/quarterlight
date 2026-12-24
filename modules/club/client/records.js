// The record player, the crate, the track of the Float, and the service "music". Owner: W17.2.
import { PROP } from '../shared/ids.js';
import { createCrate } from './records/crate.js';
import { createPlayerModel } from './records/player.js';
import { floatTrack } from './records/float-track.js';

export function create(club) {
  const { app } = club, { music } = app.audio;
  app.reg.tracks.add(floatTrack);
  const crate = createCrate(club);
  app.props.model(PROP.records, { ...createPlayerModel(club), use: () => crate.open() });
  return {
    api: {
      /** Plays a track for this listener only, until they leave the world; an empty id goes back to the music of the world. */
      track: (id = '') => music.play(id),
      /** 0 calm, 0.5 as usual, 1 everything there is. Heard from the next bar on; the usual returns with track('') and when the world is left. */
      intensity: v => music.intensity(v),
      /** The music steps back for so many milliseconds. */
      duck: ms => music.duck(ms),
    },
  };
}
