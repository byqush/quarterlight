// The visitor's own door and the names on the houses. Owner: W12.2.
import { createSigns } from './doors/sign.js';
import { createOwnDoor } from './doors/own.js';

export function create({ app }) {
  createSigns(app);
  createOwnDoor(app);
  return {};
}
