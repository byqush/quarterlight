// The Select tool: press on one corner, drag or click the other. Six arrows pull the faces afterwards, the arrow keys move the frame.
import { moveBox, sizeText, volumeOf } from '../../shared/volume.js';
import { STOP, boxFits, fitBox, stretchBox } from '../../shared/transform.js';
import { propsIn } from '../../shared/clip.js';
import { FAR, TONE } from '../../shared/ids.js';
import { AXIS_TONE } from '../handles.js';

const OFF = 0.3;                        // metres between a face and its arrow
const MARKED = 12;                      // things inside that get bright corners
const AXES = ['x', 'y', 'z'];
const BUSY = { pin: true }, IDLE = { aside: true };     // how the sign with the size behaves
const FACES = [0, 1, 2].flatMap(axis => [1, -1].map(side => ({ id: `${AXES[axis]}${side > 0 ? '+' : '-'}`, axis, side, dir: AXES.map((_, i) => (i === axis ? side : 0)) })));

export function createSelect(app, core, label, work, plate) {
  const { aim, frames, handles } = core;
  let from = null, raise = 0, pressed = 0;                        // the corner that is fixed; the wheel lifts the other one
  let draft = null, stop = null, told = null;                     // the box as it would be now
  let pull = null, marks = false, seen = '', named = null, words = '';
  const hover = { min: [0, 0, 0], max: [0, 0, 0] };
  const to = [0, 0, 0], spot = [0, 0, 0], lo = [0, 0, 0], hi = [0, 0, 0], size = () => app.voxels.world.size;
  const mine = () => core.tool()?.id === 'select';

  /** The cell the crosshair means. Into the open sky the second corner is as far away as the first. */
  function pointed() {
    if (aim.kind !== 'none') { for (let i = 0; i < 3; i++) to[i] = spot[i] = aim.cell[i]; to[1] += raise; return true; }
    if (!from) return false;
    if (aim.idle) { to[0] = spot[0]; to[1] = spot[1] + raise; to[2] = spot[2]; return true; }           // between two taps the corner stays where the finger was
    const t = Math.hypot(from[0] + 0.5 - aim.origin[0], from[1] + 0.5 - aim.origin[1], from[2] + 0.5 - aim.origin[2]);
    for (let i = 0; i < 3; i++) to[i] = Math.floor(aim.origin[i] + aim.dir[i] * t) + (i === 1 ? raise : 0);
    return true;
  }
  /** Says once per drag why the box does not follow any further. */
  function tell(why) {
    if (why === told) return;
    told = why;
    if (why) app.ui.toast(STOP[why], { kind: 'warn' });
  }

  function faceAt(box, { axis, side }) {
    const at = [0, 1, 2].map(i => (box.min[i] + box.max[i] + 1) / 2);
    at[axis] = side > 0 ? box.max[axis] + 1 + OFF : box.min[axis] - OFF;
    return at;
  }
  const grips = {
    start(id) { pull = { face: FACES.find(f => f.id === id), old: core.selection, box: core.selection, steps: 0 }; told = null; },
    move(id, delta) {
      if (!pull) return;
      const steps = Math.round(delta);
      if (steps === pull.steps) return;
      const next = stretchBox(pull.old, pull.face.axis, pull.face.side, steps, size());
      if (sizeText(next.box) !== sizeText(pull.box)) app.audio.play('ui:hover');
      pull.steps = steps; pull.box = next.box; stop = next.stop;
      tell(stop);
      core.work = next.box;
      plate.measure(next.box);
      for (const f of FACES) handles.move(f.id, faceAt(next.box, f));
      frame(next.box);
    },
    end(id, delta) {
      const done = pull;
      pull = null; core.work = null; stop = null;
      if (done) core.select(delta === 0 ? done.old : done.box);
    },
  };

  function frame(box) {
    if (box) frames.set('select.box', box, { color: TONE.sky, fill: mine(), width: mine() ? 1.5 : 0.8 }); else frames.set('select.box', null);
  }
  function mark(on) {
    const ids = on && core.selection ? propsIn(app.props.all(), core.selection).slice(0, MARKED).map(p => p.id) : [];
    if (!ids.length && !marks) return;
    marks = ids.length > 0;
    app.props.outline(marks ? ids : null, TONE.sky);
  }

  /** Brings frame, arrows and marks in line with what is selected. */
  function show() {
    const box = core.active ? core.selection : null;
    frame(from ? null : box);
    if (!mine()) return;
    if (box && !from) handles.show(FACES.map(f => ({ id: f.id, kind: 'arrow', at: faceAt(box, f), dir: f.dir, color: AXIS_TONE[AXES[f.axis]] })), grips); else handles.hide();
    mark(!from);
  }

  const hint = () => app.bus.emit('build:selection', { box: core.selection });          // the line with the keys is written anew
  function begin() {
    from = [...to]; raise = 0; pressed = performance.now(); seen = ''; told = null;
    app.audio.play('ui:click');
    show(); hint();
  }
  function drop() { from = draft = stop = null; raise = 0; core.work = null; show(); hint(); }
  function finish() {
    const box = draft;
    from = draft = stop = null; raise = 0; core.work = null;
    if (box) { app.audio.play('ui:tab'); core.select(box); }
    hint();
  }

  /** Was the button held on the way to another corner? A quick click whose hand trembled a little was not. */
  const dragged = () => { const n = draft ? volumeOf(draft) : 1; return n > 2 || (n > 1 && performance.now() - pressed > 220); };

  /** Arrow keys: the frame moves, with Shift everything in it. */
  function nudge(name) {
    const { axis, sign } = work.ahead(), d = [0, 0, 0];
    if (name === 'up' || name === 'down') d[1] = name === 'up' ? 1 : -1;
    else if (name === 'further' || name === 'closer') d[axis] = name === 'further' ? sign : -sign;
    else { const right = axis === 0 ? sign : -sign, other = axis === 0 ? 2 : 0; d[other] = name === 'right' ? right : -right; }
    if (app.input.held('sprint')) { work.shift(...d); return; }
    const next = moveBox(core.selection, ...d);
    if (!boxFits(next, size())) { app.ui.toast(STOP.world, { kind: 'warn' }); return; }
    app.audio.play('ui:hover');
    core.select(next);
  }
  const NUDGES = new Set(['left', 'right', 'further', 'closer', 'up', 'down']);

  core.addTool({
    id: 'select', title: 'Select', icon: 'box-select', order: 30, through: true, glass: { tells: () => (from ? 'Now tap the corner across.' : core.selection ? 'Pull an arrow to change its size.' : 'Tap one corner, then the other.') },
    enter() { from = draft = null; show(); },
    exit() { from = draft = pull = null; raise = 0; core.work = null; frames.set('select.aim', null); label.hide(); mark(false); plate.close(); },
    frame() {
      const ok = pointed(), box = pull ? pull.box : core.selection;
      if (from && ok) {
        const now = `${to}`;
        if (now !== seen) {
          seen = now;
          const next = fitBox(from, to, size());
          draft = next.box; stop = next.stop;
          if (stop !== 'world') tell(stop);                       // looking over the edge of the world is no mistake
          core.work = draft;
        }
        frames.set('select.aim', draft, { color: stop && stop !== 'world' ? TONE.rose : TONE.sky, fill: true, width: 1.5 });
      } else if (ok && !pull && !handles.hover && !plate.open) {
        for (let i = 0; i < 3; i++) hover.min[i] = hover.max[i] = to[i];
        frames.set('select.aim', hover, { color: TONE.sky, width: 0.8 });
      } else frames.set('select.aim', null);

      const b = from ? draft : box;
      if (!b) { label.hide(); return; }
      for (let i = 0; i < 3; i++) { lo[i] = b.min[i]; hi[i] = b.max[i] + 1; }
      if (b !== named) { named = b; words = sizeText(b); }
      label.show(lo, hi, words, stop === 'side' || stop === 'volume' ? 'as large as it gets' : '', stop && stop !== 'world' ? 'rose' : 'sky', from || pull ? BUSY : IDLE);
    },
    pointer(e) {
      if (e.button === 'pick') { if (e.down) core.pick?.(); return; }
      if (e.button === 'alt') { if (e.down) { if (from) drop(); else if (core.selection) { core.select(null); app.audio.play('ui:close'); } else core.say('Nothing is selected.'); } return; }
      if (!e.down) { if (from && e.cancelled) drop(); else if (from && dragged()) finish(); return; }
      if (from) { finish(); return; }
      if (aim.kind !== 'none' && pointed()) begin(); else core.say(FAR.place);
    },
    wheel(step) {
      if (!from) return false;
      raise -= step;
      return true;
    },
    arrows: () => !!core.selection && !from,
    keeps: () => !!core.selection || !!from,                      // the block in the hand is what Fill and Replace take
    key(name, down) {
      if (name === 'paste') { if (down) { if (core.clip) core.setTool('stamp', { clip: core.clip, title: 'Copy' }); else app.ui.toast(`Nothing is copied yet. Select something and ${app.input.device === 'keys' ? `press ${app.input.glyph('build.copy')}` : 'choose "Copy"'}.`); } return true; }
      if (name === 'all' && from) { if (down) drop(); return true; }
      if (name === 'extra' && !core.selection && !from && core.clip) { if (down) core.setTool('stamp', { clip: core.clip, title: 'Copy' }); return true; }      // a gamepad has no button of its own for it
      if (!core.selection || from) return ['copy', 'cut', 'remove', 'extra'].includes(name);
      if (NUDGES.has(name)) { if (down) nudge(name); return true; }
      if (name === 'extra') { if (down) plate.toggle(); return true; }
      const act = { copy: 'copy', cut: 'cut', remove: 'remove', turn: 'turn', turnBack: 'turnBack' }[name];
      if (!act) return false;
      if (down) plate.run(act);
      return true;
    },
    hud() {
      if (from) return [{ keys: ['build.main'], text: 'Second corner', press: 'build.main' }, { keys: ['Wheel'], text: 'Higher or lower' }, { keys: ['build.alt'], text: 'Start again', press: 'build.alt' }];
      const paste = core.clip ? [{ keys: [app.input.device === 'pad' && !core.selection ? 'build.extra' : 'build.paste'], text: 'Paste', press: 'build.paste' }] : [];
      if (!core.selection) return [{ keys: ['build.main'], text: 'First corner', press: 'build.main' }, ...paste];
      return [...(core.glass ? [] : [{ keys: ['build.extra'], text: 'What to do with it' }]), { keys: ['build.further', 'build.closer'], text: 'Move the frame' }, ...paste, { keys: ['build.alt'], text: 'Unselect', press: 'build.alt' }];
    },
  });

  app.bus.on('build:selection', () => { if (!pull) show(); });
  app.bus.on('build:tool', show);
  app.bus.on('build:mode', show);
  app.bus.on('world:leave', () => { from = draft = pull = null; mark(false); frames.set('select.box', null); }, { order: -20 });

  // Things that come, go or move while the frame stands around them.
  let timer = 0;
  const later = () => { if (!timer && core.selection && mine()) timer = setTimeout(() => { timer = 0; if (core.active && mine() && app.voxels.world) mark(!from); }, 120); };
  for (const evt of ['prop:add', 'prop:update', 'prop:remove']) app.bus.on(evt, later);
}
