// The visitor's own door, the names on the houses and the posters on their side walls. Owner: W12.2.
import { createMurals } from './doors/mural.js';
import { createSigns } from './doors/sign.js';
import { createOwnDoor } from './doors/own.js';

export function create({ app }) {
  createSigns(app);
  createMurals(app);
  createOwnDoor(app);
  return {};
}
