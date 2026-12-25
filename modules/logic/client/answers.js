/** Models of the answers (shared/defs/answers.js), the lamps of the shelf, and the words of the announcer. What each of them shows is listed at the top of server/answers.js. */
import { lamps } from './triggers/lamps.js';
import { machines } from './triggers/machines.js';
import { createSay } from './triggers/say.js';
import { createSteady } from './triggers/steady.js';

export function answers(app, tools) {
  const steady = createSteady();
  machines(app, tools.gadgets.model, steady);
  lamps(app, tools, steady);
  createSay(app);
}
