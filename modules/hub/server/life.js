// The tram, the shops and what moves in the street. Owner W12.4.
import { mount } from '../shared/tram.js';

/** The server knows the cars and masts of the ring line like every browser: so whoever rides is not taken for somebody who flies. */
export function create(hub) {
  const solid = new Map();
  const build = room => { if (!solid.has(room.id) && hub.inCity(room)) solid.set(room.id, mount(room.colliders)); };
  hub.k.bus.on('room:open', ({ room }) => build(room));
  hub.k.bus.on('room:close', ({ room }) => { solid.get(room.id)?.(); solid.delete(room.id); });
  return { start() { for (const room of hub.cityRooms()) build(room); } };
}
