// Carrying a whole ready-made game: its ghost stands in the world at full size before anything is sent.
import { barred, createPlan, facing, placePlan } from '../shared/kit.js';
import { KITS, kitById } from '../shared/kits/index.js';

const GHOST = 'logic.kit', GAME = 'logic.game.';
const MARK_MS = 180000;                  // so long the cabinet of a new game is marked, unless somebody plays it before
const SAID_MS = 9000;                    // no message stands longer than this

/** What is said after a game was taken back. kept: blocks somebody has changed since, over: games that lie over it, things: machines a friend has set or moved. */
export function gone(name, kept = 0, over = 0, things = 0) {
  const stays = [];
  if (things) stays.push(things === 1 ? 'One machine that a friend has changed stays.' : `${things} machines that a friend has changed stay.`);
  if (kept) stays.push(kept === 1 ? 'One block that was changed since stays as it is.' : `${kept.toLocaleString('en-US')} blocks that were changed since stay as they are.`);
  if (over) stays.push(over === 1 ? 'The game that was put over it stays.' : 'The games that were put over it stay.');
  return `${name} is gone again. ${stays.join(' ') || 'The ground is as it was.'}`;
}

/**
 * What shows a game that was put down a moment ago to whoever did it: the big sign, and a mark on its cabinet, which may stand fifty metres away behind walls.
 * show(id, name, cabinet), hide(id) when the game is taken back.
 */
export function createFresh(app) {
  const { bus, ui } = app, games = new Map();     // id of the game -> { cabinet, sign() takes the sign away, mark() the mark, timer }
  const unmark = g => { clearTimeout(g.timer); g.mark?.(); g.mark = null; };

  function mark(g, id, name) {
    const spot = [0, 0, 0], at = () => { const p = app.props.get(g.cabinet); if (!p) return null; spot[0] = p.x; spot[1] = p.y + 2.4 * (p.scale || 1); spot[2] = p.z; return spot; };
    g.mark = app.tryUse('shell')?.marker?.({ id: `logic.kit.${id}`, at, label: name, kind: 'goal' }) ?? null;
    g.timer = setTimeout(unmark, MARK_MS, g);
  }

  function hide(id) { const g = games.get(id); if (!g) return; games.delete(id); g.sign?.(); unmark(g); }
  bus.on('state', ({ key, value }) => { if (value?.phase === 'on' && key.startsWith(GAME)) for (const g of games.values()) if (key === GAME + g.cabinet) unmark(g); });       // somebody plays it
  bus.on('world:leave', () => { for (const id of [...games.keys()]) hide(id); });

  return {
    hide,
    show(id, name, cabinet) {
      const g = { cabinet, sign: ui.banner(name, { sub: 'Yours now. Play it, then change it.' }), mark: null, timer: 0 };
      games.set(id, g);
      if (cabinet) mark(g, id, name);
    },
  };
}

export function createKits(app, placer, later) {
  const plans = new Map(), fresh = createFresh(app), words = new Map();      // words: name of a game -> the last message about it, { text, at, away: it said that the game is gone }
  let steps = null;                         // the history of the build mode: a game is one step in it, like a wall
  later(() => { steps = app.tryUse('build')?.ways?.('logic.kit', { back, forth: put }) ?? null; });
  let drawnAt = 0;                          // a big ghost is not drawn again more than eleven times a second
  const planOf = kit => { let p = plans.get(kit.id); if (!p) plans.set(kit.id, p = createPlan(kit, app.reg)); return p; };

  /** The solid cells of a placed plan; its air is left out, a ghost of nothing would hide the rest. */
  const solid = cells => { const out = []; for (let i = 0; i < cells.length; i += 4) if (cells[i + 3]) out.push(cells[i], cells[i + 1], cells[i + 2], cells[i + 3]); return out; };

  /** The ground cell under the crosshair. */
  const cellAt = p => [Math.floor(p.hit.point[0] - p.hit.normal[0] * 0.01), Math.floor(p.hit.point[1] - 0.01), Math.floor(p.hit.point[2] - p.hit.normal[2] * 0.01)];

  /** The message about a game that may still be on the screen, or null. */
  const standing = name => { const w = words.get(name); return w && performance.now() - w.at < SAID_MS ? w : null; };
  /** One message about a game at a time: that it is gone does not stand there while it is back. */
  function say(name, text, icon, away = false) { app.ui.toast(text, { icon, instead: standing(name)?.text }); words.set(name, { text, away, at: performance.now() }); }

  /** Puts a game down: { kit, at, rot }. It gets the id under which the server remembers it. */
  async function put(game) {
    const { kit, at, rot } = game, { id, name, cabinet, cleared, what } = await app.net.request('logic.kit', { kit, at, rot });
    game.id = id;
    app.audio.play('game:success');
    app.fx.burst('confetti', [at[0] + 0.5, at[1] + 2, at[2] + 0.5]);
    fresh.show(id, name, cabinet);
    if (cleared) say(name, `${cleared === 1 ? 'One thing' : `${cleared} things`} made room for it: ${what.join(', ')}. Taking the game back brings ${cleared === 1 ? 'it' : 'them'} back.`);
    else if (standing(name)?.away) say(name, `${name} is back.`, 'redo-2');
    const shell = app.tryUse('shell');
    if (app.input.device === 'touch') shell?.hint?.('logic.kit', 'The game starts at its cabinet. To see how it is wired, choose Wires in build mode.');
    else shell?.hint?.('logic.kit', 'shows how it is wired. The game itself starts at its cabinet.', { keys: ['logic.wires'] });
    app.bus.emit('logic:kit', { kit });
  }
  function told({ id, name, kept, over, things }) {
    fresh.hide(id);
    app.audio.play('break:wood');
    say(name, gone(name, kept, over, things), 'undo-2', true);
  }
  /** The step of the build mode that put this game down is taken back. False: there is no way back any more. */
  async function back({ id, kit }) {
    const d = await app.net.request('logic.unkit', { id });
    if (d.name) { told(d); return true; }
    app.ui.toast(`${kitById(kit)?.title ?? 'The game'} can no longer be taken back as a whole. Its blocks and machines can still be taken away.`, { kind: 'warn' });
    return false;
  }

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
        const ok = placed.min.every(v => v >= 0) && placed.max.every((v, a) => v < size[a]) && !barred(placed, app.store.get('world').spawn, app.props.all(), type => app.reg.props.get(type)?.size);
        if (!shown || performance.now() - drawnAt > 90) { shown = key; drawnAt = performance.now(); app.voxels.ghost(GHOST, solid(placed.cells), { ok }); }
      },
      async commit(p) {
        const game = { kit: id, at: cellAt(p), rot: p.rot };
        await put(game);
        steps?.push(kit.title, game);
      },
    });
  }

  return {
    all: () => KITS, carry, facing,
    /** The name of the game that can still be taken back, or null. The server knows, also after a reload. */
    last: () => app.net.request('logic.lastkit', {}).then(d => d.name, () => null),
    /** Takes back the game you put down last. What somebody has built into it since stays, and so does a game that was put over it. */
    async undo() {
      const d = await app.net.request('logic.unkit', {});
      steps?.drop(game => game.id === d.id);
      told(d);
    },
  };
}
