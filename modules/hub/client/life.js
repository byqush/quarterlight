// The tram, the shops and what moves in the street. Owner W12.4.
import { createSteam } from './life/steam.js';
import { createStreet } from './life/street.js';
import { createTram } from './life/tram.js';

export function create(hub) {
  createStreet(hub);
  createSteam(hub);
  const tram = createTram(hub);
  return { api: { tram } };
}
