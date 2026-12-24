// Names and numbers that server and browser of this module must agree on. Frozen by L02: tell the lead when something is missing.

/** Server to browser. */
export const TELL = {
  show: 'atmos.show',             // { id, kind, color, name, text, at, ms, seed }      a spectacle over every world, starts at server time `at`
  rockets: 'atmos.rockets',       // { prop, at, seed, color, shape, count }            a battery was lit in this room
};

/**
 * The spectacles. ms: how long the sky belongs to it. rank: what may push in front of what still waits. gap: ms before the same kind may come again.
 * color: used when the caller names none.
 */
export const KINDS = {
  quarter: { ms: 26000, rank: 3, gap: 0, color: '#ff4f7b' },          // somebody earned a quarter of the Hunt
  finale: { ms: 60000, rank: 4, gap: 0, color: '#ffd27a' },           // the last cabinet has been started
  grey: { ms: 20000, rank: 2, gap: 60000, color: '#8d8799' },         // Amalgam: the colour leaves the sky for a moment
  fireworks: { ms: 22000, rank: 1, gap: 5000, color: '#ffd27a' },
  ignite: { ms: 9000, rank: 0, gap: 20000, color: '#ffd27a' },        // the marquee of a new world: one small light climbs from the horizon
};

export const LEAD_MS = 700;                      // a spectacle is announced this long before it starts, so that everybody sees the first moment
export const TEXT = { name: 40, text: 80 };      // longest name and line that travel with a spectacle

/** Layers of app.engine.env.override that this module uses, and who lies above whom. The world settings use 50, the title 1000. */
export const LAYER = { weather: 10, spectacle: 30, editor: 60, photo: 70 };

/** renderOrder of what this module draws, all of it transparent: the sky itself comes before (it is drawn with the solid things), glass and water are at 0, the particles of app.fx at 900. */
export const DRAW = { contact: 2, water: 6, aurora: -10, rockets: 870, weather: 880, bolt: 890 };
