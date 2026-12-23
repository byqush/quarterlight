/** Models of the answers (shared/defs/answers.js) and the words of the announcer. What each of them shows is listed at the top of server/answers.js. */
import { machines } from './triggers/machines.js';
import { createSay } from './triggers/say.js';

export function answers(app, tools) {
  machines(app, tools.gadgets.model);
  createSay(app);
}
