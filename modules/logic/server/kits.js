// Puts a ready-made game into a world in one stroke, and takes it away again if it was the wrong place.
//   logic.kit { kit, at: [x, y, z], rot } -> { props, name, cleared, what }        logic.unkit {} -> { name }
//   logic.lastkit {} -> { name } of the game that can still be taken back, or { name: null }
import { LIMITS } from '../../../shared/constants.js';
import { createPlan, placePlan, reachesInto, wireUp } from '../shared/kit.js';
import { KITS, kitById } from '../shared/kits/index.js';
import { LIMIT } from '../shared/ports.js';

const UNDO_MS = 15 * 60000;
const REACH = 90;                        // metres between the wright and the entrance

export function createKits(k) {
  const plans = new Map();
  const lately = new Map();              // user id -> the last game they put down. It outlives a reload and a trip next door, as long as the room is open
  const lastOf = ({ room, player }) => { const d = lately.get(player.id); return d && d.room === room && k.now() - d.at <= UNDO_MS ? d : null; };
  k.bus.on('room:close', ({ room }) => { for (const [id, d] of lately) if (d.room === room) lately.delete(id); });
  const planOf = kit => { let p = plans.get(kit.id); if (!p) plans.set(kit.id, p = createPlan(kit, k.reg)); return p; };

  const mayBuild = ctx => { if (!k.worlds.can(ctx.user, ctx.room.world, 'build', { room: ctx.room })) k.fail('You cannot build in this world.'); };

  /** Blocks and gadgets of a kit. by: user id. Returns what is needed to take it back. */
  function stamp(room, kit, at, rot, by, save) {
    const plan = planOf(kit), placed = placePlan(plan, at, rot), { min, max } = placed, [sx, sy, sz] = room.voxels.size;
    if (min[0] < 0 || min[1] < 0 || min[2] < 0 || max[0] >= sx || max[1] >= sy || max[2] >= sz) k.fail('That does not fit here, the world ends too soon.');
    const [px, py, pz] = room.world.spawn, defOf = p => k.reg.props.get(p.type);
    const within = p => { const def = defOf(p); return reachesInto(p, def?.size ?? [1, 1, 1], placed, def?.mount === 'wall'); };
    if (px >= min[0] && px <= max[0] + 1 && pz >= min[2] && pz <= max[2] + 1 && py > min[1] + 0.5 && py <= max[1] + 1) k.fail('People arrive exactly there. Leave the arrival point free.');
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
    return { before, cleared, what: [...new Set(cleared.map(p => defOf(p)?.title ?? 'Something'))].slice(0, 3), ids: props.map(p => p.id) };
  }

  k.net.on('logic.kit', { schema: { kit: 'id', at: { list: 'int:-8..1024', min: 3, max: 3 }, rot: 'int:0..3' }, role: 'guest', rate: [6, 30], room: true }, (ctx, { kit: id, at, rot }) => {
    const { room, player } = ctx, kit = kitById(id);
    if (!kit) k.fail('There is no such game.');
    mayBuild(ctx);
    if (Math.hypot(player.x - at[0], player.y - at[1], player.z - at[2]) > REACH) k.fail('That is too far away.');
    const done = stamp(room, kit, at, rot, player.id, room.saves);
    lately.set(player.id, { ...done, room, title: kit.title, at: k.now() });
    k.bus.emit('logic:kit', { room, userId: player.id, kit: kit.id });
    return { props: done.ids, name: kit.title, cleared: done.cleared.length, what: done.what };
  });

  k.net.on('logic.unkit', { schema: {}, role: 'guest', rate: [6, 30], room: true }, ctx => {
    const { room, player } = ctx, last = lastOf(ctx);
    if (!last) k.fail('There is nothing to take back.');
    mayBuild(ctx);
    lately.delete(player.id);
    for (const id of last.ids) room.props.remove(id);
    room.edit(last.before);
    for (const p of last.cleared) if (!room.props.get(p.id)) room.props.add(p);
    return { name: last.title };
  });

  k.net.on('logic.lastkit', { schema: {}, role: 'guest', rate: [20, 10], room: true }, ctx => ({ name: lastOf(ctx)?.title ?? null }));

  return { all: () => KITS, stamp };
}
