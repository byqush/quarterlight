// The server side of the atmosphere squad. Sky, weather, water and photos need no server: they follow the settings of the world and the shared clock.
import { createSpectacle } from './spectacle.js';

export default {
  setup(k) {
    const spectacle = createSpectacle(k);

    k.provide('atmos', {
      /**
       * A spectacle every player sees, in whatever world they are. kind: 'quarter', 'ignite', 'finale', 'grey' or 'fireworks'.
       * opts: { color '#rrggbb', name (who or what it is about), text (one line) }, all optional. True when it will be shown, false when it was too soon after the last one.
       */
      spectacle: (kind, opts) => spectacle.spectacle(kind, opts),
      /** The spectacle that is running or announced right now, or null: { id, kind, color, name, text, at, ms, seed } */
      now: () => spectacle.now(),
    });
  },
};
