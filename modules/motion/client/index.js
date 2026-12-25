import { createTools } from './tools.js';
import { air } from './air.js';
import { lines } from './lines.js';
import { weight } from './weight.js';
import { view } from './view.js';
import { course } from './course.js';

let tools = null;

export default {
  setup(app) {
    tools = createTools(app, ['weight', 'course']);
    app.ui.occupies('flight', () => app.ui.root.classList.contains('motion-runs'));
    for (const part of [air, lines, weight, view, course]) part(app, tools.motion);
    app.provide('motion', { can: tools.motion.can, deny: (id, what) => app.player.deny(id, what) });
  },
  start() { tools.start(); },
};
