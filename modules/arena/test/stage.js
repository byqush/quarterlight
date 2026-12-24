// For all tests of this module: a yard with two people in it, and the parts of the server to look at. Frozen: ask the lead.
//   const { s, k, room, arena, ann, bob, stop } = await yard();     arena.fight, arena.foes, arena.pots ... as in server/index.js
import { server, sleep } from '../../../tools/testkit.mjs';
import { SLUG } from '../shared/ids.js';

/** Waits until fn() is true. */
export async function until(fn, ms = 3000) {
  const end = Date.now() + ms;
  while (!fn()) { if (Date.now() > end) throw new Error(`waited ${ms} ms in vain for ${fn}`); await sleep(20); }
}

export async function yard({ only = ['core', 'arena'] } = {}) {
  const s = await server({ only });
  try {
    const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' });
    await ann.enter(SLUG); await bob.enter(SLUG);
    const room = s.kernel.rooms.ofUser(ann.me.id), arena = room.data.arenaParts;
    return { s, k: s.kernel, room, arena, ann, bob, stop: () => s.stop() };
  } catch (err) { await s.stop(); throw err; }
}
