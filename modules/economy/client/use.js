// Using things in the browser: Q lets off what is ready in the pocket, and effects of everybody reach the parts that draw them.
import { POCKET, TELL } from '../shared/rules.js';

const AIM = 24, FACING = 0.94;                  // metres; how exactly somebody must be looked at to be meant

export function createUse(app, cards) {
  const handlers = new Map(), questions = new Map(), waits = new Map(), live = new Map(), listeners = new Set();
  const keyOf = stack => (cards.defOf(stack.item)?.kind === 'artifact' ? stack.id : stack.item);
  const items = () => app.store.get('items', []);
  const ready = () => items().find(s => s.equipped === POCKET) ?? null;

  /** Milliseconds until a stack can be used again, 0 when it can. */
  const waiting = stack => Math.max(0, (waits.get(keyOf(stack))?.until ?? 0) - app.net.now());
  /** 0 just used .. 1 ready. */
  const charge = stack => { const w = waits.get(keyOf(stack)); return w ? Math.min(1, Math.max(0, 1 - (w.until - app.net.now()) / w.wait)) : 1; };

  /** Whoever stands closest to the middle of the view. */
  function lookedAt() {
    const eye = app.player.eye(), look = app.player.look();
    let best = null, most = FACING;
    for (const p of app.players.all()) {
      if (p.me) continue;
      const dx = p.x - eye[0], dy = p.y + 1.1 - eye[1], dz = p.z - eye[2], d = Math.hypot(dx, dy, dz) || 1, f = (dx * look[0] + dy * look[1] + dz * look[2]) / d;
      if (d < AIM && f > most) { most = f; best = p; }
    }
    return best;
  }

  let busy = false;                              // a question is open, or the answer is on its way
  async function use(stack) {
    if (!stack || busy) return false;
    const left = waiting(stack);
    if (left > 0) { app.ui.toast(`${cards.title(stack.item)} needs ${Math.ceil(left / 1000)} more seconds.`, { kind: 'info', icon: 'hourglass' }); return false; }
    busy = true;
    try {
      const ask = questions.get(stack.item), pick = ask ? await ask(stack) : undefined;
      if (pick === null) return false;
      const hit = app.physics.ray(app.player.eye(), app.player.look(), AIM), who = lookedAt();
      const { wait } = await app.net.request('economy.use', { stack: stack.id, ...(hit && { aim: [...hit.point] }), ...(who && { target: who.id }), ...(pick && { pick }) });
      waits.set(keyOf(stack), { until: app.net.now() + wait, wait });
      for (const fn of listeners) fn(stack);
      return true;
    } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); return false; } finally { busy = false; }
  }

  const equip = stackId => app.net.request('economy.equip', { stack: stackId });
  const unequip = slot => app.net.request('economy.unequip', { slot });

  /**
   * Draws the effect of an item: on('economy:rocket', use => off).  use = { id, by, item, no, x, y, z, yaw, t, ms, data, age }
   * by: user id, t: server time of the use, age: ms since then (large for somebody who came in later). The returned function, if any, is called once
   * when the time is over, when the effect is ended early, and when the world is left.
   */
  function on(itemId, fn) { handlers.set(itemId, fn); }

  /** Asks something before the use is sent: prepare('economy:paper-door', async stack => 'a world id'), or null to call it off. */
  function prepare(itemId, fn) { questions.set(itemId, fn); }

  function stop(id) {
    const u = live.get(id);
    if (!u) return;
    live.delete(id);
    clearTimeout(u.timer);
    try { u.off?.(); } catch (err) { app.log.error('an effect did not end cleanly', err); }
  }
  function show(use) {
    const fn = handlers.get(use.item);
    if (!fn || live.has(use.id)) return;
    const age = Math.max(0, app.net.now() - use.t), left = use.ms - age;
    if (use.ms && left <= 0) return;
    let off = null;
    try { off = fn({ ...use, age }); } catch (err) { app.log.error(`the effect of ${use.item} failed`, err); }
    if (use.ms) live.set(use.id, { use, off, timer: setTimeout(stop, left, use.id) });
    else if (typeof off === 'function') off();
  }

  app.net.on(TELL.used, show);
  app.net.on(TELL.going, ({ list }) => list.forEach(show));
  app.net.on(TELL.ended, ({ id }) => stop(id));
  // After a broken line the browser enters the same room anew, but for the server nobody has left it, so it does not tell again what is going on.
  let here = null, left = { world: null, uses: [] };
  app.bus.on('world:leave', () => { left = { world: here, uses: [...live.values()].map(u => u.use) }; for (const id of [...live.keys()]) stop(id); });
  app.bus.on('world:enter', ({ world }) => { here = world.id; if (left.world === here) left.uses.forEach(show); left.uses = []; });

  app.input.action('economy.use', { label: 'Use what is in your pocket', group: 'Playing', keys: ['KeyQ'], when: () => !!ready() && app.store.get('mode') === 'play' && app.player.mode !== 'seat' }, { down: () => use(ready()) });

  return { use, on, prepare, equip, unequip, ready, waiting, charge, onUsed(fn) { listeners.add(fn); return () => listeners.delete(fn); } };
}
