// The stamp: something ready-made hangs at the crosshair until it is put down. The clipboard, blueprints and "Move" all use it.
//   core.setTool('stamp', { clip, title, confirm? })
// confirm(at, turns, mirror): called instead of building. at: lowest corner; quarter turns first, then the mirror '', 'x' or 'z'.
import { countCells } from '../../shared/clip.js';
import { sizeText } from '../../shared/volume.js';
import { boxAt, holdAt, lowerPart, shapeClip, turnsAfter } from '../../shared/transform.js';
import { LIMIT, TONE } from '../../shared/ids.js';

const GHOST = 'build:stamp', THINGS = 12;        // things of the clip that get a frame of their own
const LARGE = 2500, REST = 90;                   // cells from which a ghost is built anew at most every REST ms
const HELD = { pin: true };

export function createStamp(app, core, label, work, mirrors) {
  const { aim, frames } = core;
  let job = null, clip = null, part = null, turns = 0, mirror = '', lift = 0, at = null, busy = false, back = 'select';
  let base = null, drawn = '', drawnAt = 0, words = '', more = '';

  function form() {
    clip = shapeClip(job.clip, turns, mirror);
    part = lowerPart(clip);
    drawn = '';
  }

  // ── the picture ─────────────────────────────────────────────────────────
  function wipe() {
    app.voxels.ghost(GHOST, null);
    base = null;
    drawn = '';
    frames.set('select.stamp', null);
    for (let i = 0; i < THINGS; i++) frames.set(`select.thing.${i}`, null);
    label.hide();
    core.work = null;
  }

  /** A ghost costs a few milliseconds to make. While only its place changes, the finished one is moved instead. */
  function show() {
    const doubled = core.symmetry && !job.confirm && !job.from, far = doubled ? `${at}` : '';
    const wish = `${turns}|${mirror}|${far}|${doubled ? 1 : 0}`;
    if (wish === drawn && base && app.voxels.ghostMove(GHOST, at[0] - base[0], at[1] - base[1], at[2] - base[2])) return;
    const now = performance.now();
    if (wish === drawn ? `${base}` === `${at}` : part.cells.length > LARGE * 4 && now - drawnAt < REST) return;
    let cells = new Array(part.cells.length);
    for (let i = 0; i < cells.length; i += 4) { cells[i] = part.cells[i] + at[0]; cells[i + 1] = part.cells[i + 1] + at[1]; cells[i + 2] = part.cells[i + 2] + at[2]; cells[i + 3] = part.cells[i + 3]; }
    if (doubled && cells.length <= LIMIT.ghost) cells = core.symmetry(cells);         // four times as much is still within the limit
    app.voxels.ghost(GHOST, cells, { color: TONE.teal });
    base = [...at];
    drawn = wish;
    drawnAt = now;
  }

  const lo = [0, 0, 0], hi = [0, 0, 0], small = { min: [0, 0, 0], max: [0, 0, 0] };
  function things() {
    for (let i = 0; i < THINGS; i++) {
      const p = clip.props[i], def = p && app.reg.props.get(p.type);
      if (!def) { frames.set(`select.thing.${i}`, null); continue; }
      const [w, h, d] = def.size, c = Math.abs(Math.cos(p.yaw)), s = Math.abs(Math.sin(p.yaw)), x = (w * c + d * s) * p.scale / 2, z = (w * s + d * c) * p.scale / 2;
      small.min[0] = at[0] + p.x - x; small.max[0] = at[0] + p.x + x; small.min[1] = at[1] + p.y; small.max[1] = at[1] + p.y + h * p.scale; small.min[2] = at[2] + p.z - z; small.max[2] = at[2] + p.z + z;
      frames.set(`select.thing.${i}`, small, { color: TONE.teal, exact: true, width: 0.7 });
    }
  }

  // ── putting it down ─────────────────────────────────────────────────────
  async function down() {
    if (busy || !at) { if (!at) app.audio.play('ui:error'); return; }
    if (job.confirm) {
      const mine = job;
      busy = true;
      try { await mine.confirm([...at], turns, mirror); } catch (err) { app.log.error(`Putting down "${mine.title}" failed`, err); app.ui.toast('That did not work. Try it once more.', { kind: 'warn' }); }
      busy = false;
      return;
    }
    if (job.from) {
      const next = work.carry(job.from, at, turns, mirror, 'Moving');
      if (next) { core.select(next); core.setTool('select'); }
      return;
    }
    if (work.place(clip, at, job.title === 'Copy' ? 'Pasting' : job.title) === false) app.ui.toast('It stands there already.');
  }

  app.bus.on('build:tool', ({ tool, old }) => { if (tool?.id === 'stamp' && old && old !== tool) back = old.hidden || old.id === 'plans' ? 'select' : old.id; });

  core.addTool({
    id: 'stamp', title: 'Put down', icon: 'stamp', order: 31, hidden: true,
    enter(data) {
      job = data?.clip ? data : core.clip ? { clip: core.clip, title: 'Copy' } : null;
      if (!job) { core.setTool('select'); return; }
      turns = lift = 0; mirror = ''; at = null; busy = false;
      form();
    },
    exit() { wipe(); job = clip = part = at = null; },
    frame() {
      if (!job) return;
      const next = aim.kind === 'none' || !aim.inside ? null : holdAt(clip.size, aim.at, aim.normal, lift, app.voxels.world.size);
      if (!next) { if (at) { at = null; wipe(); } return; }
      const moved = !at || next[0] !== at[0] || next[1] !== at[1] || next[2] !== at[2] || !drawn;
      at = next;
      show();
      if (moved) {
        const box = boxAt(at, clip.size);
        frames.set('select.stamp', box, { color: TONE.teal, fill: !part.whole });
        core.work = box;
        things();
        words = job.title && job.title !== 'Copy' ? `${job.title}, ${sizeText(box)}` : sizeText(box);
        more = [lift && `${Math.abs(lift)} ${lift > 0 ? 'up' : 'down'}`, mirror && 'mirrored', !part.whole && 'shown in part'].filter(Boolean).join(', ');
      }
      for (let i = 0; i < 3; i++) { lo[i] = at[i]; hi[i] = at[i] + clip.size[i]; }
      label.show(lo, hi, words, more, 'teal', HELD);
    },
    pointer(e) {
      if (!e.down || !job) return;
      if (e.button === 'main') down(); else if (e.button === 'alt') core.setTool(back); else core.pick?.();
    },
    wheel(step) { lift = Math.max(-LIMIT.side, Math.min(LIMIT.side, lift - step)); app.audio.play('ui:hover'); return true; },
    key(name, pressed) {
      if (!['turn', 'turnBack', 'extra', 'up', 'down', 'paste'].includes(name)) return false;
      if (!pressed || !job) return true;
      if (name === 'up' || name === 'down') { lift += name === 'up' ? 1 : -1; return true; }
      if (name === 'paste') { if (core.clip && job.clip !== core.clip) core.setTool('stamp', { clip: core.clip, title: 'Copy' }); return true; }
      if (name === 'extra') {                                             // first the mirror that swaps left and right for the eye, then the other, then none
        const first = work.sideways(), other = first === 'x' ? 'z' : 'x';
        mirror = mirror === '' ? first : mirror === first ? other : '';
      } else turns = turnsAfter(turns, mirror, name === 'turn' ? 1 : -1);
      app.audio.play('ui:tab');
      form();
      return true;
    },
    hud: () => [
      { keys: ['build.main'], text: job?.confirm ? 'Set the ghost here' : job?.from ? 'Put it here' : 'Put down', press: 'build.main' }, { keys: ['build.turn'], text: 'Turn', press: 'build.turn' }, { keys: ['build.extra'], text: 'Mirror', press: 'build.extra' },
      { keys: ['Wheel'], text: 'Higher or lower' }, { keys: ['build.alt'], text: job?.confirm || job?.from ? 'Leave it' : 'Done', press: 'build.alt' },
    ],
  });

  return {
    /** Lifts what is selected; it stays in its place until it is put down somewhere else. */
    lift() {
      const clip = work.look(core.selection);
      if (!countCells(clip) && !clip.props.length) { app.ui.toast('There is nothing in there to move.', { kind: 'warn' }); return; }
      core.setTool('stamp', { clip, title: 'Move', from: core.selection });
    },
  };
}
