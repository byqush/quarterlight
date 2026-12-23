// Messages of the wiring tool: connecting and cutting, trying a port by hand, and watching signals run. Every one of them is for builders only.
//
// Trying a pulse sends it. Trying something that stays (a level, a number) changes it for a moment and puts it back,
// so that nobody leaves a world behind in which a plate is pressed for ever.
const WIRE = { from: 'id', out: 'id', to: 'id', in: 'id' };
const BLIP_MS = 1500;
const HAND = 'hand';                                    // the wire that is not there: a level somebody holds up by hand
const RUNS_ALONE = new Set(['run', 'solid']);           // these inputs count as on while no wire reaches them, so trying means off

export function wiring(k, { engine }) {
  const blips = new WeakMap();                          // node -> Map port -> what ends the blip

  const can = (user, room) => k.worlds.can(user, room.world, 'build', { room });
  const mayBuild = ctx => { if (!can(ctx.user, ctx.room)) k.fail('You cannot build in this world.'); };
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
    const wired = graph.wired(node, port.id), value = wired || !RUNS_ALONE.has(port.id);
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

  on('logic.wire', WIRE, [60, 10], (ctx, d) => { mayBuild(ctx); engine.graph(ctx.room).link(d); });
  on('logic.unwire', WIRE, [60, 10], (ctx, d) => { mayBuild(ctx); engine.graph(ctx.room).unlink(d); });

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
