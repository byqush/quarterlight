// The music of a world, chosen by its builders. Owner: W17.2.
import { MSG, SCHEMA } from '../shared/ids.js';
import { TRACKS } from '../shared/tracks.js';

export function create({ k }) {
  // The schema only lets known tracks and '' through. '' = the music this place would have without anybody choosing.
  k.net.on(MSG.record, { schema: SCHEMA.record, rate: [8, 10], room: true }, ({ user, room }, { track }) => {
    const { world } = room;
    if (world.system) k.fail('This place chooses its own music. You can still listen to any record alone.');
    if (!k.worlds.can(user, world, 'build')) k.fail(`Only those who build in ${world.name} choose its music. You can still listen to any record alone.`);
    if ((world.env.music ?? '') === track) return { track };
    room.setEnv({ music: track }, { save: true });          // every room of this world hears of it, and so does everyone who comes tomorrow
    const title = TRACKS.find(t => t.id === track)?.title;
    room.send('notice', { text: title ? `${user.name} put on “${title}”.` : `${user.name} brought back the usual music.`, kind: 'info' }, { except: user.id });
    return { track };
  });
  return {};
}
