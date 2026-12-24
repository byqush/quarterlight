// What people do with instruments: tap single steps into a sequencer, strike note blocks. Whoever strikes hears it at once; this tells the others.
import { MSG, PROP, SCHEMA } from '../../shared/ids.js';
import { REFUSED, ROWS, STEPS, withStep } from '../../shared/defs/make.js';

const HEAR = 60;                         // metres within which a struck block is told
const ARM = 6;                           // metres from which one can strike a block: the use distance and some delay of the line
const TABLE = 14;                        // metres from which a visitor may work on an open sequencer
const AGAIN_MS = 45;                     // one player and one block: faster than this is no foot and no finger

const far = (player, prop, reach) => (player.x - prop.x) ** 2 + (player.y - prop.y) ** 2 + (player.z - prop.z) ** 2 > (reach + 1.5 * (prop.scale - 1)) ** 2;

export function instruments(k) {
  const struck = new WeakMap();          // player -> Map block id -> time

  k.net.on(MSG.step, { schema: SCHEMA.step, rate: [260, 10], room: true }, (ctx, { id, row, step, on }) => {
    const { room, player, user } = ctx, prop = room.props.get(id);
    if (prop?.type !== PROP.sequencer) k.fail('That sequencer is no longer there.');
    if (row >= ROWS || step >= STEPS) k.fail('The grid has no such light.');
    if (!k.worlds.can(user, room.world, 'build', { room, prop })) {
      if (!prop.data.open) k.fail(REFUSED);
      if (far(player, prop, TABLE)) k.fail('Come closer to the sequencer.');
    }
    // One cell is put into whatever the rows are now, so two people who tap in the same moment both keep their light.
    const rows = withStep(prop.data.rows, row, step, on);
    if (rows !== prop.data.rows) room.props.update(id, { data: { rows } });
    return {};
  });

  /** Tells everybody near a block that it sounds, but not the one who struck it. when: the server time at which it shall be heard, for blocks a wire strikes. */
  function tell(room, prop, player, when) {
    const news = { id: prop.id, note: prop.data.note, by: player?.id ?? null };
    if (when) news.when = when;
    room.send(MSG.played, news, { ...(when ? {} : { except: player?.id }), near: [prop.x, prop.y, prop.z, HEAR] });
  }

  k.net.on(MSG.play, { schema: SCHEMA.play, rate: [260, 10], room: true }, ({ room, player }, { id }) => {
    const prop = room.props.get(id);
    if (prop?.type !== PROP.note) k.fail('That note block is no longer there.');
    if (far(player, prop, ARM)) k.fail('You are too far away. Go closer to the note block.');
    let mine = struck.get(player);
    if (!mine) struck.set(player, mine = new Map());
    if (room.now - (mine.get(id) ?? -Infinity) < AGAIN_MS) return {};
    if (mine.size > 200) mine.clear();
    mine.set(id, room.now);
    tell(room, prop, player);
    k.tryUse('logic')?.fire(room, id, 'struck', 1, player);
    return {};
  });

  return { tell };
}
