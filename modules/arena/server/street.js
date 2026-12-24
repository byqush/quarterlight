// What the Breakers put into Overglass: the door at the mark "arena-door", and a painted board on the pavement that says what waits behind the gate. Owner: L15.
// Both stand there for as long as the room is open and are never saved. A city without the mark simply has none.
import { PROP, SLUG } from '../shared/ids.js';

const CITY = 'overglass', DOOR = 'core:portal';
const BOARD = [40.9, 8.2];                // metres from the door to the board: towards the street, and to the side, before the left tower of the gate
const HOUSE = 'arena';                    // written into `by`: the ring of doors round the Glass hands out only those that belong to nobody

export function create(arena) {
  const { k } = arena;
  k.bus.on('room:open', ({ room }) => {
    if (!room.world.system || room.world.slug !== CITY) return;
    const door = room.world.marks['arena-door']?.[0];
    if (!door || !k.worlds.bySlug(SLUG) || !k.reg.props.has(DOOR)) return;
    room.props.add({ type: DOOR, x: door.x, y: door.y, z: door.z, yaw: door.data?.yaw ?? 0, by: HOUSE, data: { world: SLUG, accent: '#ff7a3d' } }, { save: false });
    const yaw = door.data?.yaw ?? 0, [out, side] = BOARD, x = door.x + Math.sin(yaw) * out - Math.cos(yaw) * side, z = door.z + Math.cos(yaw) * out + Math.sin(yaw) * side;
    room.props.add({ type: PROP.sign, x, y: door.y, z, yaw, by: HOUSE, data: { title: 'COME IN', text: 'Fight machines, or a friend. It costs nothing.', color: '#ff7a3d', arrow: 'right' } }, { save: false });
  });
  return {};
}
