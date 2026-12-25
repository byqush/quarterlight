import { busyWith } from './busy.js';
import { createDoors } from './doors.js';
import { sit } from './seats.js';

const DRINK_PAUSE_MS = 2500;

export default {
  setup(k) {
    const doors = createDoors(k);
    k.provide('core.doors', { info: ref => doors.info(ref, true), open: doors.open });
    k.provide('core.busy', { of: userId => busyWith(k, userId) });

    k.props.handle('core:portal', { use: doors.use });
    k.bus.on('room:open', ({ room }) => doors.watch(room));
    k.bus.on('room:join', ({ room, player }) => doors.greet(room, player));
    k.net.on('core.door', { schema: { world: 'string:1..64' }, role: 'guest', rate: [40, 10], room: true },
      (ctx, { world }) => ({ door: doors.info(world) }));

    for (const def of k.reg.props.all()) {
      if (def.seats) k.props.handle(def.id, { use: (room, prop, player) => sit(k, room, prop, player) });
    }

    k.props.handle('core:vending', {
      use(room, prop, player) {
        const now = k.now();
        if (now < (player.data.coreDrinkAt ?? 0)) k.fail('One at a time. There is plenty.');
        player.data.coreDrinkAt = now + DRINK_PAUSE_MS;
        room.send('core.drink', { user: player.id, prop: prop.id });
        return {};
      },
    });
  },
};
