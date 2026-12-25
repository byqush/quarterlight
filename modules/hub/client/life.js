// The tram, the shops and what moves in the street. Owner W12.4.
import { createKnock } from './life/knock.js';
import { createRooms } from './life/rooms.js';
import { createSteam } from './life/steam.js';
import { createStreet } from './life/street.js';
import { createTram } from './life/tram.js';

export function create(hub) {
  createStreet(hub);
  createRooms(hub);
  createSteam(hub);
  createKnock(hub);
  const tram = createTram(hub);
  return { api: { tram } };
}
