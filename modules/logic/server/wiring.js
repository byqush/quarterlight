// Messages of the wiring tool.
const WIRE = { from: 'id', out: 'id', to: 'id', in: 'id' };

export function wiring(k, { engine }) {
  const mayBuild = ctx => { if (!k.worlds.can(ctx.user, ctx.room.world, 'build', { room: ctx.room })) k.fail('You cannot build in this world.'); };
  k.net.on('logic.wire', { schema: WIRE, role: 'guest', rate: [60, 10], room: true }, (ctx, d) => { mayBuild(ctx); engine.graph(ctx.room).link(d); return {}; });
  k.net.on('logic.unwire', { schema: WIRE, role: 'guest', rate: [60, 10], room: true }, (ctx, d) => { mayBuild(ctx); engine.graph(ctx.room).unlink(d); return {}; });
}
