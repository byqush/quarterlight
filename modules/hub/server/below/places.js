// Loose change: which coins there are, in which order the hints lead to them, and where those lie that need no roof under them. Nothing of this may ever reach a browser
// before somebody stands beside the coin: this folder is not served, and marks whose name begins with "_" stay on the server. Owner: W12.5.
import { SLUG } from '../../shared/ids.js';

export const MARK = '_change';           // data: { id }

/** In the order of the hints. The ids are saved with every player: append, never change one. hint: how somebody hears of it who has all that came before. */
export const COINS = [
  { id: 37, hint: 'The first one never fell far. It lies on the roof of THE WAY UP, the glass stairwell on the corner of the south avenue.' },
  { id: 12, hint: 'Go on over the roofs beside the south avenue. Two chairs and a table wait up there for somebody.' },
  { id: 51, hint: 'Keep to the roofs along the south avenue until there are no more. The last one has a chute of its own.' },
  { id: 8, hint: 'The other way now: from THE WAY UP along the ring street, roof after roof, to a cherry tree nobody could have planted up there.' },
  { id: 44, hint: 'Ride the coinway from the arrival terrace and let go above the market. Striped cloth is soft.' },
  { id: 23, hint: 'Everybody looks at the front of the big coin. Walk around it.' },
  { id: 60, hint: 'Behind the arrival terrace is an alley with a small door that nobody painted. Start there.' },
  { id: 5, hint: 'Through the small door, down the steps and along the tunnel. Count five lamps, or simply keep your eyes open.' },
  { id: 29, hint: 'The tunnel ends on a ring of gratings above the machine. Go round to its far side.' },
  { id: 47, hint: 'Climb down the rungs to the bottom of the machine. Something rolled under the belt that carries what people lost.' },
  { id: 16, hint: 'At the foot of the great shaft is a hatch. It is not locked, it never was. Below it, look where the first piston sets you down.' },
  { id: 33, hint: 'One is left, and it lies at the very top of Underglass, behind the lever.' },
];
export const REACH = 14, TAKE = 4;       // metres: from here on somebody is told about a coin, and from here on it can be picked up

/** Places that belong to the ground of the city: [id, x, y, z]. y null: on top of whatever stands there. */
const GROUND = [
  [44, 262.5, null, 220.5], [23, 185.4, 40, 190.6], [60, 319.5, 40, 200.5], [5, 260.5, 28, 210.5], [29, 164.6, 28, 189], [47, 178.5, 12, 177.2],
];

export const drop = (w, id, x, y, z) => w.mark(MARK, x, y, z, { id });

/** Lays out the coins that lie in the streets and below. The ones on the roofs are laid by roofs.js, because it knows which roofs can be reached. */
export function scatter(w) { for (const [id, x, y, z] of GROUND) drop(w, id, x, y ?? w.top(x, z), z); }

const known = new Map(COINS.map((c, i) => [c.id, i]));
/** The coins of a room: [{ id, x, y, z }]. */
export function coinsIn(room) {
  if (!room.world.system || !(room.world.slug === SLUG.city || room.world.slug === SLUG.below)) return [];
  return (room.world.marks[MARK] ?? []).filter(m => known.has(m.data?.id)).map(m => ({ id: m.data.id, x: m.x, y: m.y, z: m.z }));
}
/** The next hint for somebody who has these ids, '' when all are found. */
export const hintFor = found => COINS.find(c => !found.includes(c.id))?.hint ?? '';
