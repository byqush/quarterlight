// A world of your own in one call, for tests of gadgets and for pictures.
//
//   const st = await stage();                          no browser: st.ann is a client of tools/testkit.mjs and owns the world
//   const door = st.put('logic:door', 64, 8, 50, { data: { w: 4 } });
//   st.wire(button, 'pressed', door, 'toggle');
//   st.engine.out(button, 'pressed');                   as if it had happened
//   await st.tick(3);                                   waits for three ticks of the room
//   st.shown(door)                                      its public state
//   await st.stop();
//
//   await stagePlay({ size: [1600, 900] }, async ({ st, app, shot, key, look, wait, at }) => {...});      the same with a browser
//
// The floor of the studio is at y = 8, from 13 to 114 in x and z, the spawn is 64, 8, 64 looking towards -Z.
import { server, sleep } from '../../../tools/testkit.mjs';
import { play } from '../../../tools/play.mjs';

/** Creates a world for a user and returns what a test needs around its room. */
async function setTheStage(s, userId, { template = 'core:studio', rules } = {}) {
  const { kernel } = s, world = await kernel.worlds.create({ name: `Stage ${kernel.uid('')}`, template, ownerId: userId, visibility: 'public', rules });
  const room = () => kernel.rooms.byWorld(world.id)[0];
  const graph = () => room().data.logic;
  return {
    s, kernel, world,
    get room() { return room(); },
    get graph() { return graph(); },
    put: (type, x, y, z, opts = {}) => room().props.add({ type, x, y, z, yaw: opts.yaw ?? 0, scale: opts.scale ?? 1, data: opts.data ?? {}, by: userId }),
    wire(from, out, to, input) { graph().link({ from: from.id, out, to: to.id, in: input }); },
    engine: { out: (prop, port, value = 1, player = null) => graph().nodes.get(prop.id).out(port, value, player), node: prop => graph().nodes.get(prop.id) },
    shown: prop => room().state.get(`logic.s.${prop.id}`, {}),
    /** Waits until the room has ticked n more times. */
    async tick(n = 1) { const r = room(), until = r.tick + n; while (r.tick < until) await sleep(10); },
    /** Waits until fn() is true, at most ms. */
    async until(fn, ms = 5000, what = String(fn)) { const end = Date.now() + ms; for (;;) { const v = fn(); if (v) return v; if (Date.now() > end) throw new Error(`waited ${ms} ms for ${what}`); await sleep(20); } },
  };
}

/** Without a browser. opts: template, rules, data (a folder to keep), only. */
export async function stage(opts = {}) {
  const s = await server({ only: opts.only ?? ['core', 'logic'], data: opts.data });
  try {
    const ann = await s.client({ name: 'Ann' }), st = await setTheStage(s, ann.me.id, opts);
    await ann.enter(st.world.slug);
    /** Walks a client there without the movement check complaining, and tells the server. */
    const walk = (c, x, y, z) => { st.room.players.get(c.me.id).teleport(x, y, z); return c.next('you.warp').then(() => c.move(x, y, z)); };
    return Object.assign(Object.create(st, Object.getOwnPropertyDescriptors(st)), { ann, walk, stop: () => s.stop() });
  } catch (err) { await s.stop(); throw err; }
}

/** With a browser. fn gets the helpers of tools/play.mjs plus st and at(x, y, z, yaw, pitch), which puts the player somewhere. */
export async function stagePlay(opts, fn) {
  const s = await server({ only: opts.only ?? ['core', 'logic'], data: opts.data });
  try {
    await play({ quality: 2, still: true, mute: true, name: 'Ann', ...opts, server: s }, async helpers => {
      const { app, wait } = helpers, id = await app(a => a.store.get('me').id), st = await setTheStage(s, id, opts);
      await app((a, w) => a.travel.to(w), st.world.slug);
      await wait(a => a.store.get('role') === 'owner' && window.QL_READY, 30000);
      const at = async (x, y, z, yaw = 0, pitch = 0) => { await app((a, p) => { a.player.teleport(p[0], p[1], p[2], p[3]); a.player.pitch = p[4]; }, [x, y, z, yaw, pitch]); await sleep(250); };
      await fn({ ...helpers, st, at });
    });
  } finally { await s.stop(); }
}
