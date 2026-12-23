// Stub of W05.2: two clicks select a box, copy and paste work, the stamp tool puts a clip down.
import { boxOf, volumeOf } from '../../shared/volume.js';
import { clipCells, cutClip, turnClip } from '../../shared/clip.js';
import { LIMIT, TONE } from '../../shared/ids.js';

export function create(app, core) {
  const { aim } = core;
  let from = null, stamp = null, turns = 0;
  const show = () => core.frames.set('selection', core.selection, { color: TONE.sky, fill: true });
  app.bus.on('build:selection', show);

  core.addTool({
    id: 'select', title: 'Select', icon: 'box-select', order: 30,
    exit() { from = null; core.frames.set('aim', null); },
    frame() {
      const at = aim.kind === 'none' ? null : aim.cell;
      core.frames.set('aim', at && (from ? boxOf(from, at) : { min: at, max: at }), { color: TONE.sky });
    },
    pointer(e) {
      if (!e.down || aim.kind === 'none') return;
      if (e.button === 'alt') { from = null; core.select(null); return; }
      if (!from) { from = [...aim.cell]; return; }
      const box = boxOf(from, aim.cell);
      from = null;
      if (volumeOf(box) <= LIMIT.volume) core.select(box); else app.ui.toast('That is too large to select at once.', { kind: 'warn' });
    },
    key(name, down) {
      if (!down || !['copy', 'paste'].includes(name)) return false;
      if (name === 'copy' && core.selection) { core.clip = cutClip(app.voxels.world, core.selection, app.props.all()); app.ui.toast('Copied.'); }
      if (name === 'paste' && core.clip) core.setTool('stamp', { clip: core.clip, title: 'Copy' });
      return true;
    },
    hud: () => [{ keys: ['build.main'], text: from ? 'Second corner' : 'First corner' }, { keys: ['build.copy'], text: 'Copy' }],
  });

  core.addTool({
    id: 'stamp', title: 'Put down', icon: 'stamp', order: 31, hidden: true,
    enter(data) { stamp = data?.clip ? data : null; turns = 0; if (!stamp) core.setTool('select'); },
    exit() { stamp = null; core.frames.set('aim', null); },
    frame() { if (stamp) { const { size } = turnClip({ ...stamp.clip, props: [] }, turns), a = aim.at; core.frames.set('aim', aim.inside ? { min: a, max: [a[0] + size[0] - 1, a[1] + size[1] - 1, a[2] + size[2] - 1] } : null, { color: TONE.teal, fill: true }); } },
    pointer(e) {
      if (!e.down || !stamp) return;
      if (e.button === 'alt') { core.setTool('select'); return; }
      if (stamp.confirm) stamp.confirm([...aim.at], turns, ''); else core.edit(clipCells(turnClip(stamp.clip, turns), aim.at), { label: 'Putting down' });
    },
    key(name, down) { if (name !== 'turn') return false; if (down) turns = (turns + 1) & 3; return true; },
    hud: () => [{ keys: ['build.main'], text: 'Put down' }, { keys: ['build.turn'], text: 'Turn' }, { keys: ['build.alt'], text: 'Done' }],
  });
}
