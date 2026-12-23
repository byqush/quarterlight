// The shapes of the sixty wearables. Each is registered under the id of its item; how a build function works is explained in client/kernel/avatars-pieces.js.
import { HEAD } from './head.js';
import { FACE } from './face.js';
import { NECK } from './neck.js';
import { TOPS, OUTERS, HANDS } from './body.js';
import { LEGS, SHOES } from './legs.js';
import { BACK } from './back.js';

export const PIECES = { ...HEAD, ...FACE, ...NECK, ...TOPS, ...OUTERS, ...HANDS, ...LEGS, ...SHOES, ...BACK };

export function createWear(app) {
  for (const [id, def] of Object.entries(PIECES)) app.avatars.piece(`avatars:${id}`, def);
  return {};
}
