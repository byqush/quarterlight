// Games as the players see them: the models in the world, the corner with the clock, and the moments that deserve a noise.
// What is going on comes from the room state logic.game.<cabinet id>, described at the top of server/rules.js.
import { cabinet, list } from './rules/cabinet.js';
import { field } from './rules/field.js';
import { gates } from './rules/gates.js';
import { createHud } from './rules/hud.js';
import { createMoments } from './rules/moments.js';
import { createNow } from './rules/now.js';
import { offline } from './rules/offline.js';
import { ring } from './rules/ring.js';
import { sounds } from './rules/sounds.js';

export function rules(app, tools) {
  const now = createNow(app);
  sounds(app);
  cabinet(app, tools, now);
  list(app, tools, now);
  gates(app, tools, now);
  field(app, tools, now);
  createHud(app, tools, now);
  createMoments(app, now);
  offline(app, now);
  ring(app, tools);
}
