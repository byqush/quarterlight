// Compass, marks in the world, the objective line, party frames. Owner: W18.1.
// Everything that belongs to a world is taken away when you leave it: whoever still wants a mark or a line sets it again on 'world:enter'.
import { LEADS, MSG } from '../../shared/ids.js';
import { createCompass } from './compass.js';
import { createMarks } from './marks.js';
import { createObjective } from './objective.js';
import { createParty } from './party.js';

const OWN = '~';                   // ids of our own marks begin with this, so that nobody replaces one by accident

export function create(shell) {
  const { app } = shell;
  const marks = createMarks(shell), compass = createCompass(shell, marks), line = createObjective(shell, marks, held => compass.aside(held)), party = createParty(shell);

  /** Another module's mark: only the fields that are promised to everybody. */
  function marker({ id, at, label, kind, range, near, compass: strip, world } = {}) {
    if (typeof id !== 'string' || !id || id.startsWith(OWN)) throw new Error('shell.marker needs an id of its own');
    return marks.add({ id, at, label, kind, range, near, compass: strip, world, street: LEADS.has(kind) && typeof at !== 'function' });       // a goal that stands still: the way to it leads along the streets
  }

  function know(company) {
    if (!company) return;
    compass.company({ party: company.party ?? null, friends: company.friends ?? [] });
    party.set(company.party ?? null);
  }

  shell.marked = id => marks.get(id) !== null;
  shell.unmark = id => marks.drop(marks.get(id));
  shell.held = () => line.held;

  function start() {
    app.net.on(MSG.company, know);
    app.bus.on('world:enter', () => app.net.request(MSG.company, {}).then(know, err => app.log.warn('The party and the friends are not known:', err.message)));
    app.bus.on('world:leave', () => { line.clear(); marks.clear(); compass.clear(); });
    app.engine.onUpdate(dt => { marks.update(dt); compass.update(); }, marks.order);
  }

  return { api: { objective: line.objective, marker }, start };
}
