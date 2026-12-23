/** Models of the triggers (shared/defs/triggers.js). What each of them shows is listed at the top of server/triggers.js. */
import { hands } from './triggers/hands.js';
import { places } from './triggers/places.js';
import { defineSounds } from './triggers/sounds.js';

export function triggers(app, tools) {
  defineSounds(app);
  hands(app, tools.gadgets.model);
  places(app, tools.gadgets.model, tools);
}
