// What the club puts into Overglass: the door of the Float at the mark "club-door" and the suitcase band at "busker".
// Both stand there for as long as the room is open and are never saved. A city without these marks simply has neither.
import { PROP, SLUG } from '../../shared/ids.js';
import { TUNES } from '../../shared/defs/make.js';

const CITY = 'overglass', DOOR = 'core:portal';
const HOUSE = 'club';                    // written into `by`: the ring of doors round the Glass hands out only those that belong to nobody
const WIND_MS = 900;                     // the spring is wound before the next tune begins
const REST_MS = 1500;                    // nobody can hammer the lever

const ASIDE = [0, 2, -2, 3, -3];         // metres the band steps along the street to stand free
const CLEAR = 3;                         // metres before it in which nothing may stand

/** Where the band stands: it plays for those who arrive, so it turns to the place where people come into the city, and steps aside when a lamp or a tree would hide it. */
export function pitch(world, mark, props) {
  const [sx, , sz] = world.spawn, yaw = Math.atan2(sx - mark.x, sz - mark.z), fx = Math.sin(yaw), fz = Math.cos(yaw);
  for (const by of ASIDE) {
    const x = mark.x + fz * by, z = mark.z - fx * by;
    const free = props.every(p => {
      const dx = p.x - x, dz = p.z - z, ahead = dx * fx + dz * fz, beside = Math.abs(dx * fz - dz * fx);
      return Math.abs(p.y - mark.y) > 2 || ahead < -1 || ahead > CLEAR || beside > 1.4;
    });
    if (free) return { x, y: mark.y, z, yaw };
  }
  return { x: mark.x, y: mark.y, z: mark.z, yaw };
}

export function street(k) {
  k.props.handle(PROP.busker, {
    /** at: the server time of the first note, so that everybody hears the tune from its beginning and whoever comes later joins in the right bar. */
    use(room, prop) {
      if (room.now - (prop.data.at ?? 0) < REST_MS - WIND_MS) k.fail('It is still winding itself up. Try again in a second.');
      const tune = (prop.data.tune + 1) % TUNES.length;
      room.props.update(prop.id, { data: { tune, at: room.now + WIND_MS } });
      return { tune, title: TUNES[tune].title };
    },
  });

  k.bus.on('room:open', ({ room }) => {
    if (!room.world.system || room.world.slug !== CITY) return;
    const { marks } = room.world, door = marks['club-door']?.[0], band = marks.busker?.[0];
    const place = (type, at, data) => { if (k.reg.props.has(type)) room.props.add({ type, ...at, by: HOUSE, data }, { save: false }); };
    if (door && k.worlds.bySlug(SLUG)) place(DOOR, { x: door.x, y: door.y, z: door.z, yaw: door.data?.yaw ?? 0 }, { world: SLUG, accent: '#38d6c4' });
    if (band) place(PROP.busker, pitch(room.world, band, room.props.all()), { tune: 0 });
  });
}
