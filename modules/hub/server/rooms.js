// Who and what is in the rooms: the four shopkeepers behind their tills, and the machines in the foyer of The Tuppenny. Where they stand is said by the marks of the city
// (city/rooms.js, city/halls.js), so nothing here knows a coordinate. Without the modules folk and arcade the rooms are simply quieter.
import { SLUG } from '../shared/ids.js';
import { KEEPERS } from './keepers.js';

const CABINET = 'arcade:cabinet', AT = 'foyer-cabinet';
const GAMES = ['flaps', 'saucers', 'rings', 'wires', 'coin', 'tram'];      // all for one player at a time; the wide machines for two stand in the hall

export function create(hub) {
  const { k } = hub, stay = [];

  function machines(room) {
    if (!k.reg.props.has(CABINET)) return;
    (room.world.marks[AT] ?? []).forEach((m, i) => {
      const id = `hub:foyer:${i}`;                         // the same after every start: whoever stands at a machine while the server restarts still stands at that machine
      if (!room.props.get(id)) room.props.add({ id, type: CABINET, x: m.x, y: m.y, z: m.z, yaw: m.data.yaw, data: { game: GAMES[i % GAMES.length] }, by: 'hub' }, { save: false });
    });
  }

  return {
    start() {
      const folk = k.tryUse('folk');
      if (folk?.person) for (const keeper of KEEPERS) try { stay.push(folk.person({ ...keeper, world: SLUG.city })); } catch (err) { k.log.error(`${keeper.name} could not open the shop`, err); }
      k.bus.on('room:open', ({ room }) => { if (hub.inCity(room)) machines(room); });
      for (const room of hub.cityRooms()) machines(room);
    },
  };
}
