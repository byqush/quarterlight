// What the city says: the great sign, the screens, the tape, and the light that comes towards whoever arrives. Owner W12.3.
import { MSG, SCHEMA, STATE } from '../shared/ids.js';
import { listen } from './voice/events.js';
import { createNews } from './voice/news.js';
import { createSign } from './voice/sign.js';
import { createTables } from './voice/tables.js';

export function create({ k, inCity, cityRooms }) {
  const tell = room => room.state.set(STATE.news, news.lines);
  const news = createNews(k, () => cityRooms().forEach(tell)), sign = createSign(k, cityRooms), tables = createTables(k, cityRooms);
  listen(k, news, sign);

  k.bus.on('room:open', ({ room }) => {
    if (!inCity(room)) return;
    tell(room);
    sign.open(room);
    tables.open();
  });

  // The light runs once in the life of a person, so the answer is given once, whatever a browser asks.
  k.net.on(MSG.arrived, { schema: SCHEMA[MSG.arrived], rate: [6, 10], room: true }, ({ user, room }) => {
    if (!inCity(room)) k.fail('You are not in the city.');
    const first = k.store.claim(`user:${user.id}`, 'arrived', k.now());
    sign.arrived(room, user.id, first);
    return { first };
  });

  return {
    api: {
      news: text => news.add(text),
      say: words => sign.say(words),
    },
    start() { news.check(); },
  };
}
