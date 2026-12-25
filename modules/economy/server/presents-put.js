// The things one puts up in a world: a flower from a seed, a postcard, a jar, a pinwheel. The thing itself never leaves the bag of its owner. Which
// prop belongs to it is written in a table; a prop the table does not know (a copy, an old version of the world, the first place after it was moved)
// takes itself away as soon as its room opens. So there is always one of it at most, and none can be lost.
import { PROPS, THINGS } from '../shared/presents.js';
import { ASK } from '../shared/rules.js';

const NO_GROUND = 'It needs a world where you may build, your own for example.';

export function createPutUp(eco) {
  const { k, use } = eco, { db, inventory } = k, OURS = new Set(PROPS.map(p => p.id));
  db.migrate([
    'CREATE TABLE economy_put (stack TEXT PRIMARY KEY, prop TEXT NOT NULL UNIQUE, world_id TEXT NOT NULL, user_id TEXT NOT NULL) STRICT',
    'CREATE INDEX economy_put_world ON economy_put (world_id)',
  ]);
  const rowOf = stack => db.get('SELECT * FROM economy_put WHERE stack = ?', String(stack ?? '')) ?? null;

  /** What the bag says about where it stands: { id, name } of the world, or nothing. */
  function note(stackId, world) {
    const stack = inventory.get(stackId);
    if (!stack) return;
    const { stands, ...rest } = stack.meta ?? {};
    if (world || stands) inventory.setMeta(stackId, world ? { ...rest, stands: { id: world.id, name: world.name } } : rest);
  }
  /** Writes down that the thing stands here now. Returns where it stood before. */
  function settle(stack, prop, world) {
    const old = rowOf(stack.id);
    db.run('INSERT INTO economy_put VALUES (?, ?, ?, ?) ON CONFLICT (stack) DO UPDATE SET prop = excluded.prop, world_id = excluded.world_id, user_id = excluded.user_id', stack.id, prop, world.id, stack.userId);
    note(stack.id, world);
    return old;
  }
  /** Out of the bag, from wherever one is. In a world that is asleep the thing takes itself away when that world wakes up. */
  k.net.on('economy.put-away', { schema: ASK['economy.put-away'], rate: [10, 10] }, ({ user }, { stack }) => {
    const row = rowOf(stack);
    if (row?.user_id !== user.id) k.fail('It is in your bag already.');
    db.tx(() => { db.run('DELETE FROM economy_put WHERE stack = ?', row.stack); note(row.stack, null); });
    takeAway(row);
    return {};
  });
  function takeAway(row) { for (const room of k.rooms.byWorld(row.world_id)) room.props.remove(row.prop); }

  for (const def of THINGS.filter(d => d.data.gift === 'put')) {
    use.usable(def.id, {
      run({ player, room, stack, now }) {
        if (!k.worlds.can(player.user, room.world, 'build', { room }) || !room.savesFor(player.user)) k.fail(NO_GROUND);
        const at = eco.toys?.groundAhead?.({ room, player }, 1.5) ?? [player.x, player.y, player.z], id = k.uid('p'), { from, to, at: given, world, place, seed } = stack.meta ?? {};
        db.tx(() => {
          const old = settle(stack, id, room.world);
          room.props.add({ id, type: def.data.prop, x: at[0], y: at[1], z: at[2], yaw: player.yaw, by: player.id, data: { stack: stack.id, from, to, given, world, place, seed, since: now } }, { save: true });
          if (old) k.after(0, () => takeAway(old));
        });
      },
    });
  }

  for (const { id } of PROPS) {
    k.props.handle(id, {
      open(room, prop) {
        const row = rowOf(prop.data.stack);
        if (row?.prop === prop.id && row.world_id === room.world.id) return;
        k.after(0, () => { const now = rowOf(prop.data.stack); if (now?.prop !== prop.id) room.props.remove(prop.id); });
      },
      /** Somebody took it down by mistake and wants it back in its place. It comes back as long as it has not been put up elsewhere. */
      place(room, prop, player) {
        if (!player) return;
        const stack = inventory.get(String(prop.data.stack ?? ''));
        if (!stack || rowOf(stack.id)) k.fail('That is in the bag of its owner again, or stands somewhere else by now.');
        db.tx(() => settle(stack, prop.id, room.world));
      },
    });
  }

  k.bus.on('prop:remove', ({ room, prop, player }) => {
    if (!OURS.has(prop.type)) return;
    const row = rowOf(prop.data.stack);
    if (row?.prop !== prop.id) return;
    db.tx(() => { db.run('DELETE FROM economy_put WHERE stack = ?', row.stack); note(row.stack, null); });
    const title = k.reg.items.get(inventory.get(row.stack)?.item)?.title, mine = player?.id === row.user_id;
    if (title) k.net.toUser(row.user_id, 'notice', { kind: 'info', text: mine ? `${title}: back in your bag.` : `${title}: taken down in ${room.world.name}. It is back in your bag.` });
  });
  k.bus.on('world:remove', ({ world }) => {
    for (const row of db.all('SELECT * FROM economy_put WHERE world_id = ?', world.id)) { db.run('DELETE FROM economy_put WHERE stack = ?', row.stack); note(row.stack, null); }
  });
  k.bus.on('user:remove', ({ user }) => {
    for (const row of db.all('SELECT * FROM economy_put WHERE user_id = ?', user.id)) { db.run('DELETE FROM economy_put WHERE stack = ?', row.stack); takeAway(row); }
  });

  return { rowOf };
}
