// Where the market of Overglass has room for us. The city sets the marks; when one is missing we stay away.
import { STALLS } from '../shared/rules.js';

const HUB = 'overglass';

/** The place of a stall in this room, or null: { x, y, z, yaw }. name is one of STALLS. The front looks along the yaw, like the front of a prop. */
export function stallAt(room, name) {
  if (room.world.slug !== HUB) return null;
  const mark = room.world.marks['market-stall']?.[STALLS.indexOf(name)];
  return mark ? { x: mark.x, y: mark.y, z: mark.z, yaw: mark.data?.yaw ?? 0 } : null;
}

/** A point given relative to a place: right along its front, up, and out towards the visitor. */
export function from(place, right, up, out) {
  const c = Math.cos(place.yaw), s = Math.sin(place.yaw);
  return { x: place.x + right * c + out * s, y: place.y + up, z: place.z + out * c - right * s, yaw: place.yaw };
}

/** True while a player stands within so many metres of a prop, counted from its middle. */
export const near = (player, prop, metres) => Math.hypot(player.x - prop.x, player.y - prop.y, player.z - prop.z) <= metres;
