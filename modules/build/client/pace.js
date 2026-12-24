// How much the server takes from one person in a while, counted here as well, so that a large step waits its turn instead of being refused.
// There is one count for everything a player does: tools, selections, rows, undo. Two parts that each kept their own would together be too fast.

// What the server lets one person change per minute (server/kernel/room-edits.js), a little less to be safe.
const VOLUME = { owner: 5_800_000, editor: 2_900_000, visitor: 194_000 };
const THINGS = { place: [100, 10000], update: [260, 10000], remove: [50, 10000] };      // server/kernel/props.js, a little less as well
const TRIES = 8, AGAIN_MS = 1200;
/** Refusals that only mean: later. */
export const BUSY = /slower|one minute/;

export const wait = ms => new Promise(done => setTimeout(done, ms));

/** So many per time. */
export function meter(max, ms) {
  let left = max, at = performance.now();
  const fill = () => { const now = performance.now(); left = Math.min(max, left + (now - at) * max / ms); at = now; };
  const until = n => { fill(); return Math.max(0, Math.ceil((n - left) * ms / max)); };
  return {
    use(n) { fill(); left -= n; },
    /** ms until the last of n more has been allowed, however many they are. */
    until,
    /** ms until n more are allowed at once. */
    wait: n => until(Math.min(n, max)),
    /** Takes one place in the queue and says how many ms it is away. Whoever comes later waits behind. */
    take() { fill(); left -= 1; return Math.max(0, Math.ceil(-left * ms / max)); },
  };
}

export function createPace(app) {
  const things = Object.fromEntries(Object.entries(THINGS).map(([kind, rate]) => [kind, meter(...rate)]));
  let budget = null, budgetRole = '';

  /** The meter for blocks. Everything this page changes is counted by the event below, whoever asked for it. */
  function blocks() {
    const mine = app.store.get('me')?.role, role = mine === 'admin' || mine === 'mod' ? 'owner' : app.store.get('role') ?? 'visitor';
    if (!budget || role !== budgetRole) { budgetRole = role; budget = meter(VOLUME[role] ?? VOLUME.visitor, 60000); }
    return budget;
  }
  app.bus.on('edit', ({ cells, mine }) => { if (mine) blocks().use(cells.length / 4); });

  /**
   * One request about a thing, when its turn has come. kind: 'place', 'update' or 'remove'. Refused for its speed only, it is asked again.
   * stay() -> false: the world it was meant for is gone, and the answer is null. Any other refusal is thrown.
   */
  async function ask(kind, fn, stay = () => true) {
    for (let tries = 0; ; tries++) {
      const pause = things[kind].take();
      if (pause) await wait(pause);
      if (!stay()) return null;
      try { return await fn(); } catch (err) {
        if (tries >= TRIES || !BUSY.test(err.message)) throw err;
        await wait(AGAIN_MS);
        if (!stay()) return null;
      }
    }
  }
  /** ms until n more things of this kind are through. */
  const later = (kind, n) => things[kind].until(n);

  return { blocks, ask, later };
}
