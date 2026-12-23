// Puts a ready-made game into a world in one stroke, and takes it away again if it was the wrong place.
//   logic.kit { kit, at: [x, y, z], rot } -> { props, name, cleared }        logic.unkit {} -> { name }
import { LIMITS } from '../../../shared/constants.js';
import { createPlan, placePlan, wireUp } from '../shared/kit.js';
import { KITS, kitById } from '../shared/kits/index.js';
import { LIMIT } from '../shared/ports.js';

const UNDO_MS = 15 * 60000;
const REACH = 90;                        // metres between the wright and the entrance

export function createKits(k) {
  const plans = new Map();
  const planOf = kit => { let p = plans.get(kit.id); if (!p) plans.set(kit.id, p = createPlan(kit, k.reg)); return p; };

  const mayBuild = ctx => { if (!k.worlds.can(ctx.user, ctx.room.world, 'build', { room: ctx.room })) k.fail('You cannot build in this world.'); };

  /** Blocks and gadgets of a kit. by: user id. Returns what is needed to take it back. */
  function stamp(room, kit, at, rot, by, save) {
    const plan = planOf(kit), placed = placePlan(plan, at, rot), { min, max } = placed, [sx, sy, sz] = room.voxels.size;
    if (min[0] < 0 || min[1] < 0 || min[2] < 0 || max[0] >= sx || max[1] >= sy || max[2] >= sz) k.fail('That does not fit here, the world ends too soon.');
    const within = p => p.x >= min[0] && p.x <= max[0] + 1 && p.z >= min[2] && p.z <= max[2] + 1 && p.y > min[1] + 0.5 && p.y <= max[1] + 1, [px, py, pz] = room.world.spawn;
    if (within({ x: px, y: py, z: pz })) k.fail('People arrive exactly there. Leave the arrival point free.');
    const before = [], cells = [], cleared = room.props.all().filter(within).map(p => structuredClone(p));     // what stands in the way comes back with undo
    if (room.props.all().length - cleared.length + plan.props.length > LIMITS.propsPerWorld || (room.data.logic?.wires.size ?? 0) + plan.wires.length > LIMIT.wires) k.fail('This world is too full for a whole game. Take some things away first.');
    for (const p of cleared) room.props.remove(p.id);
    for (let i = 0; i < placed.cells.length; i += 4) {
      const [x, y, z, cell] = [placed.cells[i], placed.cells[i + 1], placed.cells[i + 2], placed.cells[i + 3]], old = room.voxels.get(x, y, z);
      if (old !== cell) { before.push(x, y, z, old); cells.push(x, y, z, cell); }
    }
    room.edit(cells, { save });                                      // nobody's own hand laid these: no badge, no first block
    const props = wireUp(plan, placed.props.map(p => ({ ...p, id: k.uid('p'), by })));
    for (const p of props) room.props.add(p, { save });
    return { before, cleared, ids: props.map(p => p.id) };
  }

  k.net.on('logic.kit', { schema: { kit: 'id', at: { list: 'int:-8..1024', min: 3, max: 3 }, rot: 'int:0..3' }, role: 'guest', rate: [6, 30], room: true }, (ctx, { kit: id, at, rot }) => {
    const { room, player } = ctx, kit = kitById(id);
    if (!kit) k.fail('There is no such game.');
    mayBuild(ctx);
    if (Math.hypot(player.x - at[0], player.y - at[1], player.z - at[2]) > REACH) k.fail('That is too far away.');
    const done = stamp(room, kit, at, rot, player.id, room.saves);
    player.data.logicKit = { ...done, room, title: kit.title, at: k.now() };
    k.bus.emit('logic:kit', { room, userId: player.id, kit: kit.id });
    return { props: done.ids, name: kit.title, cleared: done.cleared.length };
  });

  k.net.on('logic.unkit', { schema: {}, role: 'guest', rate: [6, 30], room: true }, ctx => {
    const { room, player } = ctx, last = player.data.logicKit;
    if (!last || last.room !== room || k.now() - last.at > UNDO_MS) k.fail('There is nothing to take back.');
    mayBuild(ctx);
    player.data.logicKit = null;
    for (const id of last.ids) room.props.remove(id);
    room.edit(last.before);
    for (const p of last.cleared) if (!room.props.get(p.id)) room.props.add(p);
    return { name: last.title };
  });

  return { all: () => KITS, stamp };
}
