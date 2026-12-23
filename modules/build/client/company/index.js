// Stub of W05.5: a history that takes back blocks, and a round brush.
import { ballCells } from '../../shared/volume.js';
import { LIMIT, TONE } from '../../shared/ids.js';

export function create(app, core) {
  let undos = [], redos = [], size = 2;
  const news = () => app.bus.emit('build:history', {});

  /** Puts the cells back that still hold what this action wrote. from and to: places in [x, y, z, before, after]. */
  function swing(entry, from, to) {
    const { world } = app.voxels, out = [];
    for (let i = 0; i < entry.cells.length; i += 5) { const [x, y, z] = entry.cells.slice(i, i + 3); if (world.get(x, y, z) === entry.cells[i + from]) out.push(x, y, z, entry.cells[i + to]); }
    app.voxels.edit(out);
  }
  core.history = {
    push(entry) { undos.push(entry); if (undos.length > LIMIT.steps) undos.shift(); redos = []; news(); },
    undo() { const e = undos.pop(); if (e) { swing(e, 4, 3); redos.push(e); news(); } },
    redo() { const e = redos.pop(); if (e) { swing(e, 3, 4); undos.push(e); news(); } },
    clear() { undos = []; redos = []; news(); },
    get undos() { return undos.length; },
    get redos() { return redos.length; },
  };
  app.bus.on('world:leave', () => core.history.clear());

  const box = () => ({ min: core.aim.at.map(v => v - size), max: core.aim.at.map(v => v + size) });
  core.addTool({
    id: 'brush', title: 'Brush', icon: 'paintbrush', order: 20, takes: 'block',
    exit() { core.frames.set('aim', null); },
    frame() { core.frames.set('aim', core.aim.inside ? box() : null, { color: TONE.teal }); },
    pointer(e) { if (e.down && e.button !== 'pick' && core.aim.inside) core.edit(ballCells(box(), e.button === 'main' ? core.cell() : 0), { label: 'Brush' }); },
    wheel(step, e) { if (!e.shift) return false; size = Math.min(LIMIT.brush, Math.max(1, size + step)); return true; },
    hud: () => [{ keys: ['build.main'], text: 'Add' }, { keys: ['build.alt'], text: 'Carve' }],
  });
}
