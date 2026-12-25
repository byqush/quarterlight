// Puts a ready-made game into a world in one stroke, and takes it away again if it was the wrong place.
//   logic.kit { kit, at: [x, y, z], rot } -> { id, props, cabinet, name, cleared, what }    logic.lastkit {} -> { name } of the game that would go next, or { name: null }
//   logic.unkit { id? } -> { id, name, kept, over, things }     without an id the last one. With an id that nobody remembers any more: { name: null }. kept: blocks that somebody has changed since and that therefore stay, over: games that were put over it and stay,
//                                                      things: machines of the game that somebody else has set or moved since, they stay too
//
// Taking back touches only what the game itself has written and nobody has changed since. Several games may lie over each other and go in any order:
// when a lower one goes, the one above it takes over the memory of what was there before both.
import { BODY, FLAGS, LIMITS } from '../../../shared/constants.js';
import { barred, createPlan, placePlan, reachesInto, wireUp } from '../shared/kit.js';
import { KITS, kitById } from '../shared/kits/index.js';
import { LIMIT } from '../shared/ports.js';

const UNDO_MS = 15 * 60000;
const REACH = 90;                        // metres between the wright and the entrance
const MOST = 24;                         // games of one world that are remembered at once, a third of a megabyte each; the oldest is forgotten first
const SLIM = 0.05;                       // whoever only leans against a wall is not inside it

export function createKits(k) {
  const plans = new Map();
  const worlds = new Map();              // world or room -> the games put down there lately, oldest first. It outlives a reload and a trip next door, as long as the world is open
  const planOf = kit => { let p = plans.get(kit.id); if (!p) plans.set(kit.id, p = createPlan(kit, k.reg)); return p; };
  /** All copies of a saved world show the same blocks, so they share one memory. */
  const placeOf = room => (room.saves ? room.world.id : room.key);

  function gamesIn(room) {
    const list = worlds.get(placeOf(room)) ?? [];
    while (list.length && (k.now() - list[0].at > UNDO_MS || list.length > MOST)) list.shift();
    return list;
  }
  const lastOf = ({ room, player }, id = null) => gamesIn(room).findLast(g => g.by === player.id && (!id || g.id === id)) ?? null;
  k.bus.on('room:close', ({ room }) => {
    const others = k.rooms.byWorld(room.world.id).filter(r => r !== room);
    if (!room.saves || !others.length || others.some(r => r.key === room.key)) worlds.delete(placeOf(room));       // the same key again: the world was exchanged for an older one
  });

  /** How a machine stands and is set, as text. Wires do not count: they go with the machine they leave. */
  const look = ({ x, y, z, yaw, scale, data }) => JSON.stringify([x, y, z, yaw, scale, { ...data, wires: 0 }]);
  // A machine that a friend has set or moved is theirs as well from then on. What its owner does to it goes with the game.
  k.bus.on('prop:update', ({ room, prop, player }) => {
    const game = worlds.has(placeOf(room)) && player ? gamesIn(room).find(g => g.made.has(prop.id)) : null;
    if (!game || look(prop) === game.made.get(prop.id)) return;
    if (player.id !== game.by) game.theirs.add(prop.id); else if (!game.theirs.has(prop.id)) game.made.set(prop.id, look(prop));
  });

  const mayBuild = ctx => { if (!k.worlds.can(ctx.user, ctx.room.world, 'build', { room: ctx.room })) k.fail('You cannot build here. In a world of your own you always can.'); };

  // ── people ──────────────────────────────────────────────────────────────
  const stuck = (room, p) => !room.space.fits(p.x, p.y + SLIM, p.z, BODY.width - 2 * SLIM, (p.flags & FLAGS.CROUCH ? BODY.crouch : BODY.height) - 2 * SLIM);
  /**
   * Does something to the world and then lets everybody out who stood free before and is inside something now. why: what they are told.
   * What is saved happens in every open copy of the world, so the people there are looked after as well.
   * news: what everybody else there reads. Nobody reads both, and whoever did it reads neither.
   */
  function around(here, by, why, change, news = '') {
    const rooms = here.saves ? k.rooms.byWorld(here.world.id) : [here], people = rooms.flatMap(room => [...room.players.values()]), free = new Set(people.filter(p => !stuck(p.room, p))), done = change();
    for (const p of people) {
      const { room } = p;
      if (!free.has(p) || !stuck(room, p)) { if (news && p.id !== by) p.send('notice', { text: news, kind: 'info' }); continue; }
      const at = room.roomAt(p.x, p.y, p.z);
      room.data.logicHall?.track(p).forget(room.now);              // being lifted out is no way through a gate
      if (at) p.teleport(...at, p.yaw, 'freed'); else p.respawn();
      if (p.id !== by) p.send('notice', { text: why, kind: 'info' });
    }
    return done;
  }

  // ── what a game has written ─────────────────────────────────────────────
  /** Where a cell of the world lies in the memory of a game, or -1. */
  function slot({ min, max, size: [w, , d] }, x, y, z) {
    return x < min[0] || y < min[1] || z < min[2] || x > max[0] || y > max[1] || z > max[2] ? -1 : x - min[0] + w * (z - min[2] + d * (y - min[1]));
  }
  const covers = (game, x, y, z) => { const i = slot(game, x, y, z); return i >= 0 && game.put[i] >= 0; };
  const meet = (a, b) => [0, 1, 2].every(i => a.min[i] <= b.max[i] && b.min[i] <= a.max[i]);

  /** Blocks and gadgets of a kit. by: user id. Returns what is needed to take it back. */
  function stamp(room, kit, at, rot, by, save) {
    const plan = planOf(kit), placed = placePlan(plan, at, rot), { min, max } = placed, [sx, sy, sz] = room.voxels.size;
    if (min[0] < 0 || min[1] < 0 || min[2] < 0 || max[0] >= sx || max[1] >= sy || max[2] >= sz) k.fail('That does not fit here: the world ends too soon. Try it further in.');
    const box = { min, max }, no = barred(box, room.world.spawn, room.props.all(), type => k.reg.props.get(type)?.size), defOf = p => k.reg.props.get(p.type);
    const within = p => { const def = defOf(p); return reachesInto(p, def?.size ?? [1, 1, 1], box, def?.mount === 'wall'); };
    if (no) k.fail(no);
    const cells = [], cleared = room.props.all().filter(within).map(p => structuredClone(p));     // what stands in the way comes back with undo
    if (room.props.all().length - cleared.length + plan.props.length > LIMITS.propsPerWorld || (room.data.logic?.wires.size ?? 0) + plan.wires.length > LIMIT.wires) k.fail('This world is too full for a whole game. Take some things away first.');
    const size = min.map((v, a) => max[a] - v + 1), volume = size[0] * size[1] * size[2];
    const game = { min, max, size, within, cleared, put: new Int32Array(volume).fill(-1), was: new Uint16Array(volume), ids: [], made: new Map(), theirs: new Set() };
    // put: the cell the game wrote, -1 where it wrote none. made: how each machine looked when its owner last had it in hand. theirs: machines a friend has changed
    for (let i = 0; i < placed.cells.length; i += 4) {
      const [x, y, z, cell] = [placed.cells[i], placed.cells[i + 1], placed.cells[i + 2], placed.cells[i + 3]], old = room.voxels.get(x, y, z), j = slot(game, x, y, z);
      game.put[j] = cell; game.was[j] = old;
      if (old !== cell) cells.push(x, y, z, cell);
    }
    const wright = k.users.get(by)?.name ?? 'Somebody';
    around(room, by, `${wright} has put down a game where you stood: ${kit.title}.`, () => {
      for (const p of cleared) room.props.remove(p.id);
      room.edit(cells, { save });                                    // nobody's own hand laid these: no badge, no first block
      const props = wireUp(plan, placed.props.map(p => ({ ...p, id: k.uid('p'), by })));
      for (const p of props) room.props.add(p, { save });
      game.ids = props.map(p => p.id);
      for (const id of game.ids) { const p = room.props.get(id); if (p) game.made.set(id, look(p)); }
    }, `${wright} has put down a game: ${kit.title}.`);
    return { ...game, what: [...new Set(cleared.map(p => defOf(p)?.title ?? 'Something'))].slice(0, 3) };
  }

  /** The way back. later: games put down after this one, in their order. Returns how many cells stay because they are somebody else's by now. */
  function takeBack(room, game, later) {
    const { min, size: [w, h, d], put, was } = game, above = later.filter(g => meet(g, game)), cells = [];
    // A machine may stand in the world or in the memory of a later game that cleared it away. Where a friend has changed it, it is no longer only ours.
    const find = id => room.props.get(id) ?? later.flatMap(g => g.cleared).find(p => p.id === id);
    const changed = id => { const p = game.theirs.has(id) && find(id); return !!p && look(p) !== game.made.get(id); };
    const mine = new Set(game.ids.filter(id => !changed(id))), things = game.ids.filter(id => !mine.has(id) && room.props.get(id)).length;
    const back = game.cleared.filter(p => !room.props.get(p.id) && !later.some(g => g.within(p))), here = [...mine].filter(id => room.props.get(id)).length;
    const crowd = room.props.all().length - here + back.length - LIMITS.propsPerWorld;
    if (crowd > 0) k.fail(`This world is full. Take away ${crowd} ${crowd === 1 ? 'thing' : 'things'} first, so that what made room for the game can come back.`);
    let kept = 0, j = 0;
    for (let y = min[1]; y < min[1] + h; y++) for (let z = min[2]; z < min[2] + d; z++) for (let x = min[0]; x < min[0] + w; x++, j++) {
      const cell = put[j], old = was[j];
      if (cell < 0) continue;
      const heir = above.find(g => covers(g, x, y, z));
      if (heir) { const i = slot(heir, x, y, z); if (heir.was[i] === cell) heir.was[i] = old; continue; }
      const now = room.voxels.get(x, y, z);
      if (now === cell) { if (old !== cell) cells.push(x, y, z, old); } else if (now !== old) kept++;
    }
    for (const id of mine) room.props.remove(id);
    room.edit(cells);
    for (const g of later) g.cleared = g.cleared.filter(p => !mine.has(p.id));                     // a machine of a game that is gone does not come back with another
    for (const p of game.cleared) {
      const heir = later.find(g => g.within(p));
      if (heir) heir.cleared.push(p); else if (!room.props.get(p.id)) room.props.add(p);
    }
    return { kept, over: above.length, things };
  }

  // ── messages ────────────────────────────────────────────────────────────
  k.net.on('logic.kit', { schema: { kit: 'id', at: { list: 'int:-8..1024', min: 3, max: 3 }, rot: 'int:0..3' }, role: 'guest', rate: [6, 30], room: true }, (ctx, { kit: which, at, rot }) => {
    const { room, player } = ctx, kit = kitById(which), id = k.uid('g');
    if (!kit) k.fail('There is no such game.');
    mayBuild(ctx);
    if (Math.hypot(player.x - at[0], player.y - at[1], player.z - at[2]) > REACH) k.fail('That is too far away. Go closer and put it down again.');
    const { what, ...game } = stamp(room, kit, at, rot, player.id, room.saves), list = gamesIn(room);
    list.push({ ...game, id, by: player.id, title: kit.title, at: k.now() });
    worlds.set(placeOf(room), list);
    k.bus.emit('logic:kit', { room, userId: player.id, kit: kit.id });
    return { id, props: game.ids, cabinet: game.ids.find(p => room.props.get(p)?.type === 'logic:game') ?? null, name: kit.title, cleared: game.cleared.length, what };
  });

  k.net.on('logic.unkit', { schema: { id: 'id?' }, role: 'guest', rate: [6, 30], room: true }, (ctx, { id }) => {
    const { room, player } = ctx, last = lastOf(ctx, id);
    if (!last && id) return { name: null };
    if (!last) k.fail('There is nothing to take back.');
    mayBuild(ctx);
    const list = gamesIn(room), i = list.indexOf(last);
    const stays = around(room, player.id, `${last.title} was taken away, and the ground came back where you stood.`, () => takeBack(room, last, list.slice(i + 1)));
    list.splice(i, 1);
    return { id: last.id, name: last.title, ...stays };
  });

  k.net.on('logic.lastkit', { schema: {}, role: 'guest', rate: [20, 10], room: true }, ctx => ({ name: lastOf(ctx)?.title ?? null }));

  return { all: () => KITS, stamp };
}
