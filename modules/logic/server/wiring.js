// Messages of the wiring tool: connecting and cutting, trying a port by hand, and watching signals run. Every one of them is for builders only.
//
// logic.wire { from, out, to, in, oldOut?, oldIn?, ask? }: oldOut and oldIn name the wire between the same two that this one replaces. With ask nothing is laid:
// the answer { wires } is what the list of the first machine would be, for a page that writes it down itself so that it can be taken back.
// logic.unwire { from, out, to, in, ask? }: the same way. Between the question and the writing a friend may have wired the same machine; then the page is
// refused and nobody's wire is lost.
//
// Trying a pulse sends it. Trying something that stays (a level, a number) changes it for a moment and puts it back,
// so that nobody leaves a world behind in which a plate is pressed for ever.
import { wireKey, wiresOf } from '../shared/ports.js';

const WIRE = { from: 'id', out: 'id', to: 'id', in: 'id' };
const BLIP_MS = 1500;
const HAND = 'hand';                                    // the wire that is not there: a level somebody holds up by hand
const RUNS_ALONE = new Set(['run', 'solid']);           // these inputs count as on while no wire reaches them, so trying means off

export function wiring(k, { engine }) {
  const blips = new WeakMap();                          // node -> Map port -> what ends the blip

  const can = (user, room) => k.worlds.can(user, room.world, 'build', { room });
  const mayBuild = ctx => { if (!can(ctx.user, ctx.room)) k.fail('You cannot build here. In a world of your own you always can.'); };
  const on = (type, schema, rate, fn) => k.net.on(type, { schema, role: 'guest', rate, room: true }, (ctx, d) => fn(ctx, d) ?? {});

  /** Starts a change that ends by itself. A second try while it lasts ends it at once. */
  function blip(node, port, start, end) {
    let mine = blips.get(node);
    if (!mine) blips.set(node, mine = new Map());
    const running = mine.get(port);
    if (running) { running(); return; }
    const finish = () => { off(); if (mine.delete(port)) end(); };
    const off = node.after(BLIP_MS, finish);
    mine.set(port, finish);
    start();
  }

  function tryOutput(node, port, player) {
    if (port.kind === 'pulse') { node.out(port.id, 1, player); return; }
    const level = port.kind === 'level', before = node.last[port.id] ?? (level ? false : 0), now = level ? !before : before + 1;
    blip(node, port.id, () => node.out(port.id, now, player), () => { if (node.last[port.id] === now) node.out(port.id, before, null); });
  }

  function tryInput(graph, node, port, player) {
    if (port.kind !== 'level') { engine.feed(graph.room, node.id, port.id, undefined, player); return; }
    const alone = RUNS_ALONE.has(port.id) || (port.id === 'light' && !!(node.def.lamp || node.data.start)), wired = graph.wired(node, port.id), value = wired || !alone;      // a lamp that is lit already goes dark for a moment
    blip(node, `in ${port.id}`, () => {
      if (wired && node.on(port.id)) { const box = node.inputs[port.id]; box.flip = !box.flip; graph.relevel(node, port, player); } else graph.feed(node, port, 'level', value, player, HAND);
      graph.run();
    }, () => {
      const box = node.inputs[port.id];
      if (box?.lit.has(HAND)) box.lit.delete(HAND); else if (box?.flip !== undefined) box.flip = !box.flip || undefined;
      if (!graph.wired(node, port.id) && box?.flip === undefined) node.inputs[port.id] = undefined;      // free again, as before
      graph.relevel(node, port, null);
      graph.run();
    });
  }

  on('logic.wire', { ...WIRE, oldOut: 'id?', oldIn: 'id?', ask: 'bool?' }, [60, 10], (ctx, { ask, ...d }) => {
    mayBuild(ctx);
    const graph = engine.graph(ctx.room);
    if (!ask) { graph.link(d); return {}; }
    const wires = graph.plan(d);
    return wires ? planned(ctx, graph.nodes.get(d.from), wires) : {};
  });
  on('logic.unwire', { ...WIRE, ask: 'bool?' }, [60, 10], (ctx, { ask, ...d }) => {
    mayBuild(ctx);
    const graph = engine.graph(ctx.room), node = graph.nodes.get(d.from);
    if (!ask) { graph.unlink(d); return {}; }
    if (!node) k.fail('That machine is no longer there.');
    return planned(ctx, node, graph.without(node, d));
  });

  // ── a page that writes the list itself ──────────────────────────────────
  const plans = new WeakMap();                          // node -> Map user id -> { from: the wires when it asked, to: the wires it was told }
  const listed = wires => (wires ?? []).map(w => w && wireKey('', w)).join(' ');      // w && : a page may send anything
  function planned({ player }, node, wires) {
    let mine = plans.get(node);
    if (!mine) plans.set(node, mine = new Map());
    mine.set(player.id, { from: listed(wiresOf(node.data)), to: listed(wires) });
    return { wires };
  }
  // Two people wire one machine in the same blink: each writes a whole list, and the second one would wipe out the wire of the first.
  k.net.use((ctx, type, d) => {
    if (type !== 'prop.update' || !Array.isArray(d?.patch?.data?.wires)) return;
    const node = ctx.room?.data.logic?.nodes.get(d.id), plan = node && plans.get(node)?.get(ctx.player?.id);
    if (!plan || plan.to !== listed(d.patch.data.wires)) return;
    plans.get(node).delete(ctx.player.id);
    if (plan.from !== listed(wiresOf(node.data))) k.fail('Somebody wired this machine in the same moment. Do it once more.');
  });

  on('logic.try', { id: 'id', port: 'id' }, [40, 10], (ctx, { id, port }) => {
    mayBuild(ctx);
    const graph = engine.graph(ctx.room), node = graph.nodes.get(id);
    if (!node) k.fail('That machine is no longer there.');
    const out = node.def.outs.find(p => p.id === port), input = node.def.ins.find(p => p.id === port);
    if (out) tryOutput(node, out, ctx.player); else if (input) tryInput(graph, node, input, ctx.player); else k.fail('That machine has nothing by this name.');
  });

  on('logic.watch', { on: 'bool' }, [30, 10], (ctx, d) => {
    const { watchers } = engine.graph(ctx.room);
    if (!d.on) { watchers.delete(ctx.player.id); return; }
    mayBuild(ctx);
    watchers.add(ctx.player.id);
  });

  /** Whoever may not build any more does not watch any more either. */
  function sweep(world) {
    for (const room of k.rooms.byWorld(world.id)) {
      const { watchers } = engine.graph(room);
      for (const id of [...watchers]) { const p = room.players.get(id); if (!p || !can(p.user, room)) watchers.delete(id); }
    }
  }
  k.bus.on('room:leave', ({ room, player }) => { engine.graph(room).watchers.delete(player.id); });
  k.bus.on('world:role', ({ world }) => sweep(world));
  k.bus.on('world:update', ({ world, patch }) => { if (patch?.rules) sweep(world); });
}
