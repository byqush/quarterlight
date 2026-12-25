// The stamp: something ready-made hangs at the crosshair until it is put down. The clipboard, blueprints and "Move" all use it.
//   core.setTool('stamp', { clip, title, doing?, once?, confirm? })
// once: a blueprint. One click puts it down and gives the hand back to Blocks, Shift + click keeps it; the clipboard goes on repeating.
// confirm(at, turns, mirror): called instead of building. at: lowest corner; quarter turns first, then the mirror '', 'x' or 'z'.
import { countCells } from '../../shared/clip.js';
import { sizeText } from '../../shared/volume.js';
import { boxAt, holdAt, isLarge, lowerPart, pushAt, shapeClip, swallows, turnsAfter } from '../../shared/transform.js';
import { FAR, LIMIT, TONE } from '../../shared/ids.js';
import { marqueeInTheWay, overMarquee } from '../marquee.js';

const GHOST = 'build:stamp', THINGS = 12;        // things of the clip that get a frame of their own
const LARGE = 2500, REST = 90;                   // cells from which a ghost is built anew at most every REST ms
const HELD = { pin: true }, LINGER = 260;        // ms the ghost stays where it was put down, until the blocks have been drawn
const AHEAD = [9, 5, 14], BELOW = 11;            // metres to a building while nothing is within reach, the best one first; and down from above the head: the bottom of a canyon is nowhere to look for a house
const SOLID = { solid: true };                   // the ground, not the box around a bush
const CHECK = 200, SAID = 1700;                  // ms between two looks whether the marquee is in the way, for somebody may move it; and as long as the crosshair says so, the ghost need not say it too

export function createStamp(app, core, label, work, mirrors) {
  const { aim, frames } = core;
  let job = null, clip = null, part = null, turns = 0, mirror = '', lift = 0, deep = 0, at = null, busy = false, last = 0;
  let wrong = false, asked = 0, saidAt = -Infinity;        // the marquee is in the way, when that was found out, and when a click was told so
  const eye = { x: 0, y: 0, z: 0, dir: aim.dir };           // lift: blocks up. deep: blocks into the wall it hangs at
  let base = null, drawn = '', drawnAt = 0, words = '', more = '';

  function form() {
    clip = shapeClip(job.clip, turns, mirror);
    part = lowerPart(clip);
    drawn = '';
  }

  // A finger tells it where to stand, and there it stays until a button puts it down: a tap must never set a whole house by itself.
  const pin = { kind: 'none', inside: false, at: [0, 0, 0], normal: [0, 1, 0] };
  function where() {
    if (!core.glass) return aim;
    if (aim.kind !== 'none') { pin.kind = aim.kind; pin.inside = aim.inside; for (let i = 0; i < 3; i++) { pin.at[i] = aim.at[i]; pin.normal[i] = aim.normal[i]; } }
    return pin;
  }

  const UP = [0, 1, 0], DOWN = [0, -1, 0], above = [0, 0, 0], ground = [0, 0, 0];
  /**
   * Where it hangs now. Somebody who has just chosen a house mostly looks at the horizon, where nothing is within reach: then a building stands on
   * the ground a few steps ahead, so that it is seen at once and can be put down right there. The same when it leans against a wall so near that
   * whoever holds it would stand inside of it. From there the hand lifts it and pushes it on, also into other blocks: a row of windows belongs into its wall.
   */
  function hang() {
    const { size } = app.voxels.world, p = app.player, on = where(), ahead = job.once || core.glass;
    eye.x = p.x; eye.y = p.y; eye.z = p.z;
    if (on.kind !== 'none' && (on.inside || !ahead)) {
      const near = on.inside ? holdAt(clip.size, on.at, on.normal, lift, size, eye) : null;
      if (!near || !job.once || on.normal[1] !== 0 || !isLarge(clip.size) || !swallows(near, clip.size, eye)) return pushed(near, on.normal);
      footing(on.at[0] + 0.5, on.at[1] + 0.5, on.at[2] + 0.5, LIMIT.reach);
      return pushed(holdAt(clip.size, ground, UP, lift, size, eye), UP);
    }
    const long = Math.hypot(aim.dir[0], aim.dir[2]);
    if (!ahead || long < 1e-3) return null;
    if (!AHEAD.some(far => footing(p.x + aim.dir[0] / long * far, p.y + 3, p.z + aim.dir[2] / long * far))) footing(p.x + aim.dir[0] / long * AHEAD[0], p.y, p.z + aim.dir[2] / long * AHEAD[0]);
    return pushed(holdAt(clip.size, ground, UP, lift, size, eye), UP);
  }
  const pushed = (corner, normal) => (corner && deep ? pushAt(corner, clip.size, normal, aim.dir, deep, app.voxels.world.size) : corner);
  /** Writes the free cell above the ground below a point into `ground`. False, and the height of the point itself, where there is none: over the sea, at the edge of an island. */
  function footing(x, y, z, far = BELOW) {
    above[0] = x; above[1] = y; above[2] = z;
    const hit = app.physics.ray(above, DOWN, far, SOLID);
    ground[0] = Math.floor(x); ground[1] = Math.floor(hit ? hit.point[1] + 0.02 : y); ground[2] = Math.floor(z);
    return !!hit;
  }

  // ── the picture ─────────────────────────────────────────────────────────
  function wipe(gone = 0) {
    clearTimeout(last);
    if (gone) last = setTimeout(() => { if (!job) app.voxels.ghost(GHOST, null); }, gone); else app.voxels.ghost(GHOST, null);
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
    const wish = `${turns}|${mirror}|${far}|${doubled ? 1 : 0}|${wrong}`;
    if (wish === drawn && base && app.voxels.ghostMove(GHOST, at[0] - base[0], at[1] - base[1], at[2] - base[2])) return;
    const now = performance.now();
    if (wish === drawn ? `${base}` === `${at}` : part.cells.length > LARGE * 4 && now - drawnAt < REST) return;
    let cells = new Array(part.cells.length);
    for (let i = 0; i < cells.length; i += 4) { cells[i] = part.cells[i] + at[0]; cells[i + 1] = part.cells[i + 1] + at[1]; cells[i + 2] = part.cells[i + 2] + at[2]; cells[i + 3] = part.cells[i + 3]; }
    if (doubled && cells.length <= LIMIT.ghost) cells = core.symmetry(cells);         // four times as much is still within the limit
    app.voxels.ghost(GHOST, cells, wrong ? { ok: false } : { color: TONE.teal });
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
      frames.set(`select.thing.${i}`, small, { color: wrong ? TONE.rose : TONE.teal, exact: true, width: 0.7 });
    }
  }

  // ── putting it down ─────────────────────────────────────────────────────
  /** Something ready-made keeps off the marquee with its whole box, or a porch would end up around the coin slot. What is copied or moved, only with its blocks. */
  const covers = () => { asked = performance.now(); return overMarquee(app, clip, at, { whole: !!job.once || !!job.confirm, except: job.from ?? null }) || (!!job.once && !job.confirm && twinCovers()); };
  /** The same for the houses that the mirrors add: two opposite corners of each are enough to know where it stands. */
  function twinCovers() {
    if (!core.symmetry) return false;
    const [w, h, d] = clip.size, a = core.symmetry([...at, 1]), b = core.symmetry([at[0] + w - 1, at[1] + h - 1, at[2] + d - 1, 1]);
    for (let i = 4; i < a.length && i < b.length; i += 4) {
      const low = [0, 1, 2].map(k => Math.min(a[i + k], b[i + k])), size = [0, 1, 2].map(k => Math.abs(a[i + k] - b[i + k]) + 1);
      if (overMarquee(app, { size }, low, { whole: true })) return true;
    }
    return false;
  }
  /** Where the hand goes afterwards: a building wants blocks next, a selection that still stands wants the Select tool. */
  const home = () => (!job?.once && core.selection ? 'select' : 'blocks');

  async function down(more) {
    if (busy) return;
    if (!at) { core.say(aim.kind === 'none' ? FAR.place : aim.inside ? 'This is larger than the world.' : FAR.edge); return; }
    if (core.refuse()) return;
    wrong = covers();
    if (wrong) { core.say(`${marqueeInTheWay(app)} ${core.glass ? 'Tap' : 'Look'} a few steps to one side.`); label.hide(); saidAt = performance.now(); return; }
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
    const done = work.place(clip, at, job.title === 'Copy' ? 'Pasting' : job.title);
    if (done === false) app.ui.toast('It stands there already.');
    if (done && job.once && !more) { placed = true; core.setTool(home()); }
  }
  let placed = false;

  core.addTool({
    id: 'stamp', title: 'Put down', icon: 'stamp', order: 31, hidden: true, through: true, glass: { hold: 'carry', confirm: true, tells: () => 'Tap where it shall stand.' },
    enter(data) {
      job = data?.clip ? data : core.clip ? { clip: core.clip, title: 'Copy' } : null;
      if (!job) { core.setTool('select'); return; }
      turns = lift = deep = 0; mirror = ''; at = null; busy = placed = wrong = false; pin.kind = 'none';
      wipe();
      form();
    },
    exit() { wipe(placed ? LINGER : 0); job = clip = part = at = null; },
    /** What the bar shows as the tool in the hand. */
    doing: () => job?.doing ?? (job?.from ? 'Moving' : `Putting down: ${job?.title === 'Copy' ? 'the copy' : job?.title ?? ''}`),
    frame() {
      if (!job) return;
      const next = hang();
      if (!next) { if (at) { at = null; wipe(); } return; }
      const moved = !at || next[0] !== at[0] || next[1] !== at[1] || next[2] !== at[2] || !drawn;
      at = next;
      const was = wrong;
      if (moved || performance.now() - asked > CHECK) wrong = covers();
      show();
      if (moved || was !== wrong) {
        const box = boxAt(at, clip.size);
        frames.set('select.stamp', box, { color: wrong ? TONE.rose : TONE.teal, fill: !part.whole });
        core.work = box;
        things();
        words = job.title && job.title !== 'Copy' ? `${job.title}, ${sizeText(box)}` : sizeText(box);
        more = [lift && `${Math.abs(lift)} ${lift > 0 ? 'up' : 'down'}`, deep && `${Math.abs(deep)} ${deep > 0 ? 'deeper' : 'nearer'}`, mirror && 'mirrored', !part.whole && 'shown in part'].filter(Boolean).join(', ');
      }
      for (let i = 0; i < 3; i++) { lo[i] = at[i]; hi[i] = at[i] + clip.size[i]; }
      if (wrong) { if (performance.now() - saidAt > SAID) label.show(lo, hi, marqueeInTheWay(app), '', 'rose', HELD); } else label.show(lo, hi, words, more, 'teal', HELD);
    },
    pointer(e) {
      if (!e.down || !job || (e.finger && e.button === 'main')) return;
      if (e.button === 'main') down(e.shift); else if (e.button === 'alt') core.setTool(home()); else core.pick?.();
    },
    wheel(step, e) {
      const next = Math.max(-LIMIT.side, Math.min(LIMIT.side, (e?.shift ? deep : lift) - step));
      if (e?.shift) deep = next; else lift = next;
      app.audio.play('ui:hover');
      return true;
    },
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
      { keys: ['Wheel'], text: 'Height' }, { keys: ['Shift', 'Wheel'], text: 'Depth' }, ...(job?.once && !job.confirm && app.input.device === 'keys' ? [{ keys: ['Shift', 'build.main'], text: 'Several', press: false }] : []), { keys: ['build.alt'], text: job?.confirm || job?.from ? 'Leave it' : core.glass ? 'Enough' : 'Done', press: 'build.alt' },
    ],
  });

  return {
    /** Lifts what is selected; it stays in its place until it is put down somewhere else. */
    lift() {
      const clip = work.look(core.selection);
      if (!countCells(clip) && !clip.props.length) { app.ui.toast('There is nothing in there to move.', { kind: 'warn' }); return; }
      if (core.refuse()) return;
      core.setTool('stamp', { clip, title: 'Move', from: core.selection });
    },
  };
}
