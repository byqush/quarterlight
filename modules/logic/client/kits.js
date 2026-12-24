// Carrying a whole ready-made game: its ghost stands in the world at full size before anything is sent.
import { createPlan, facing, placePlan } from '../shared/kit.js';
import { KITS, kitById } from '../shared/kits/index.js';

const GHOST = 'logic.kit';

/** What is said after a game was taken back. kept: blocks somebody has changed since, over: games that lie over it, things: machines a friend has set or moved. */
export function gone(name, kept = 0, over = 0, things = 0) {
  const stays = [];
  if (things) stays.push(things === 1 ? 'One machine that a friend has changed stays.' : `${things} machines that a friend has changed stay.`);
  if (kept) stays.push(kept === 1 ? 'One block that was changed since stays as it is.' : `${kept.toLocaleString('en-US')} blocks that were changed since stay as they are.`);
  if (over) stays.push(over === 1 ? 'The game that was put over it stays.' : 'The games that were put over it stay.');
  return `${name} is gone again. ${stays.join(' ') || 'The ground is as it was.'}`;
}

export function createKits(app, placer) {
  const plans = new Map(), signs = [];      // signs: what gives up the sign of each game put down here, the last one at the end
  app.bus.on('world:leave', () => { signs.length = 0; });
  let drawnAt = 0;                          // a big ghost is not drawn again more than eleven times a second
  const planOf = kit => { let p = plans.get(kit.id); if (!p) plans.set(kit.id, p = createPlan(kit, app.reg)); return p; };

  /** The solid cells of a placed plan; its air is left out, a ghost of nothing would hide the rest. */
  const solid = cells => { const out = []; for (let i = 0; i < cells.length; i += 4) if (cells[i + 3]) out.push(cells[i], cells[i + 1], cells[i + 2], cells[i + 3]); return out; };

  /** The ground cell under the crosshair. */
  const cellAt = p => [Math.floor(p.hit.point[0] - p.hit.normal[0] * 0.01), Math.floor(p.hit.point[1] - 0.01), Math.floor(p.hit.point[2] - p.hit.normal[2] * 0.01)];

  function carry(id) {
    const kit = kitById(id);
    if (!kit) return;
    const plan = planOf(kit);
    let shown = '';
    placer.start({
      title: kit.title, reach: 60, cells: true, onProps: false,
      ghost(p) {
        if (!p) { if (shown) app.voxels.ghost(GHOST, null); shown = ''; return; }
        const at = cellAt(p), rot = p.rot, key = `${at},${rot}`;
        if (key === shown) return;
        const placed = placePlan(plan, at, rot), size = app.voxels.world.size;
        const ok = placed.min.every(v => v >= 0) && placed.max.every((v, a) => v < size[a]);
        if (!shown || performance.now() - drawnAt > 90) { shown = key; drawnAt = performance.now(); app.voxels.ghost(GHOST, solid(placed.cells), { ok }); }
      },
      async commit(p) {
        const at = cellAt(p), { name, cleared, what } = await app.net.request('logic.kit', { kit: id, at, rot: p.rot });
        app.audio.play('game:success');
        app.fx.burst('confetti', [at[0] + 0.5, at[1] + 2, at[2] + 0.5]);
        // A sign waits while somebody reads a panel. By then the game may be gone again, so it takes a turn first that can be given up.
        signs.push(app.ui.banner(turn => { app.ui.banner(name, { sub: 'Yours now. Play it, then change it.', tone: 'bulb' }); turn.end(); }));
        if (cleared) app.ui.toast(`${cleared === 1 ? 'One thing' : `${cleared} things`} made room for it: ${what.join(', ')}. Taking the game back brings ${cleared === 1 ? 'it' : 'them'} back.`);
        const shell = app.tryUse('shell');
        if (app.input.device === 'touch') shell?.hint?.('logic.kit', 'The game starts at its cabinet. How it is wired you see in build mode, under Wires.');
        else shell?.hint?.('logic.kit', 'shows how it is wired. The game itself starts at its cabinet.', { keys: ['logic.wires'] });
        app.bus.emit('logic:kit', { kit: id });
      },
    });
  }

  return {
    all: () => KITS, carry, facing,
    /** The name of the game that can still be taken back, or null. The server knows, also after a reload. */
    last: () => app.net.request('logic.lastkit', {}).then(d => d.name, () => null),
    /** Takes back the game you put down last. What somebody has built into it since stays, and so does a game that was put over it. */
    async undo() {
      const { name, kept, over, things } = await app.net.request('logic.unkit', {});
      signs.pop()?.();
      app.audio.play('break:wood');
      app.ui.toast(gone(name, kept, over, things), { icon: 'undo-2' });
    },
  };
}
