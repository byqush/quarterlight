// The brush: hold and paint with blocks. Four ways (add, carve, paint, replace), three forms, any size up to LIMIT.brush.
// One stroke, from pressing to letting go, is one step of the history.
import { SHAPE_NAMES } from '../../../../shared/cells.js';
import { groundUnder } from '../../shared/ground.js';
import { FAR, LIMIT, TONE } from '../../shared/ids.js';
import { clipBox } from '../../shared/volume.js';
import { bodiesNow, bodyIn } from '../bodies.js';
import { FORMS, MODES, bare, brushCells, brushOffsets, cast, createMemory, createPath } from './stroke.js';

const FLUSH_MS = 50;                      // twenty messages a second leave room for everything else
const GHOST = 'build:brush', ONE = 'brush:one';
const LOOK_MS = [40, 90];                 // how often the preview is made anew at most: small and large brushes
const SOUND_MS = 130;                     // a stroke is one long sound, not twenty short ones a second
const LINGER_MS = 130;

export function createBrush(app, core, { redraw }) {
  const { aim } = core, one = { min: [0, 0, 0], max: [0, 0, 0] };
  let mode = 0, form = 0, size = 2, stroke = null, seen = '', seenAt = 0, lingers = 0;

  const way = () => MODES[mode].id;
  const axisOf = n => (n[0] ? 0 : n[1] ? 1 : 2);
  /** The middle of the brush for something that was hit: in front of the face when adding, in the block itself otherwise. */
  const middle = (hit, what) => (what === 'add' ? hit.cell.map((v, i) => v + hit.normal[i]) : hit.cell);
  const ahead = (o, d) => o.map((v, i) => Math.floor(v + d[i] * LIMIT.hand));

  function look(memory, what, air) {
    return (o, d) => {
      const hit = air ? null : cast(memory, app.voxels.info.solid, o, d, LIMIT.reach);
      return hit ? middle(hit, what) : air ? ahead(o, d) : null;
    };
  }

  // ── the preview ───────────────────────────────────────────────────────
  function wipe() { if (seen) { seen = ''; app.voxels.ghost(GHOST, null); core.frames.set(ONE, null); } }
  /** A brush of one block is as hard to see as a single block, so it gets the same frame of light as the tool Blocks. */
  function outline(c, what) {
    if (size) { core.frames.set(ONE, null); return; }
    for (let i = 0; i < 3; i++) { one.min[i] = c[i]; one.max[i] = c[i] + 1; }
    core.frames.set(ONE, one, { color: what === 'carve' ? TONE.rose : TONE.bulb, exact: true, width: 0.8 });
  }

  function preview() {
    if (aim.idle) { wipe(); return; }
    const now = performance.now();
    if (lingers) { if (now < lingers) return; lingers = 0; seen = '-'; }
    const { world, info } = app.voxels, what = way(), hit = cast(world, info.solid, aim.origin, aim.dir, LIMIT.reach);
    if (!hit && (what !== 'add' || app.player.mode !== 'fly')) { wipe(); return; }
    const c = hit ? middle(hit, what) : ahead(aim.origin, aim.dir), cell = core.cell(), axis = hit ? axisOf(hit.normal) : 1, from = hit ? world.get(...hit.cell) & 1023 : 0;
    const wish = `${c}|${what}|${form}|${size}|${cell}|${axis}`;
    if (wish === seen ? now - seenAt < 400 : now - seenAt < LOOK_MS[size > 5 ? 1 : 0]) return;
    seen = wish; seenAt = now;
    outline(c, what);
    let cells = spread(c, brushOffsets(FORMS[form].id, size, axis), cell, []);
    if (core.symmetry) cells = core.symmetry(cells);
    cells = brushCells(cells, what, { world, info, from, blocked: blocker() });
    app.voxels.ghost(GHOST, outside(cells, what).concat(under(cells, what)), { ok: what !== 'carve' });
  }
  /** The ground that is filled under what is added, as the tool Blocks does it. */
  const under = (cells, what) => (what === 'add' ? groundUnder(app.voxels.world, app.voxels.info, cells) : []);
  /** Only what the eye can reach: a large ball is a thousand times cheaper to show without its inside. */
  function outside(cells, what) {
    const { world, info } = app.voxels, out = [];
    if (what === 'add') {
      if (size < 4) return cells;
      const own = new Set(), key = (x, y, z) => x + world.size[0] * (z + world.size[2] * y);
      for (let i = 0; i < cells.length; i += 4) own.add(key(cells[i], cells[i + 1], cells[i + 2]));
      for (let i = 0; i < cells.length; i += 4) {
        const x = cells[i], y = cells[i + 1], z = cells[i + 2];
        if (own.has(key(x + 1, y, z)) && own.has(key(x - 1, y, z)) && own.has(key(x, y + 1, z)) && own.has(key(x, y - 1, z)) && own.has(key(x, y, z + 1)) && own.has(key(x, y, z - 1))) continue;
        out.push(x, y, z, cells[i + 3]);
      }
      return out;
    }
    for (let i = 0; i < cells.length; i += 4) if (bare(world, info, cells[i], cells[i + 1], cells[i + 2])) out.push(cells[i], cells[i + 1], cells[i + 2], cells[i + 3]);
    return out;
  }

  function spread(c, offsets, cell, out) { for (let i = 0; i < offsets.length; i += 3) out.push(c[0] + offsets[i], c[1] + offsets[i + 1], c[2] + offsets[i + 2], cell); return out; }
  function blocker() { const bodies = bodiesNow(app), { solid } = app.voxels.info; return (x, y, z, cell) => bodyIn(x, y, z, cell, bodies, solid) !== null; }

  // ── a stroke ──────────────────────────────────────────────────────────
  function press(button) {
    const { world, info } = app.voxels, what = button === 'main' ? way() : way() === 'carve' ? 'add' : 'carve', hit = cast(world, info.solid, aim.origin, aim.dir, LIMIT.reach);
    const cell = core.cell();
    if (what !== 'carve' && !cell) { app.ui.toast('Take a block into your hand first.', { kind: 'warn' }); return; }
    if (!hit && !(what === 'add' && app.player.mode === 'fly')) { core.say(what === 'add' ? FAR.place : FAR.take); return; }
    if (core.refuse()) return;
    const from = hit ? world.get(...hit.cell) & 1023 : 0;
    if (what === 'replace' && from === (cell & 1023)) { app.ui.toast(`That is ${info.defs[from].title.toLowerCase()} already. Take another block into your hand.`, { kind: 'warn' }); return; }
    const memory = createMemory(world), axis = hit ? axisOf(hit.normal) : 1, offsets = brushOffsets(FORMS[form].id, size, axis), done = new Set();
    const s = stroke = { button, what, from, memory, offsets, world, radius: size, flat: form === 2 ? axis : -1, waiting: [], entry: core.editor.entry({ add: 'Brush', carve: 'Carving', paint: 'Painting', replace: 'Replacing' }[what]), sentAt: -Infinity, saidAt: -Infinity, path: null };
    s.path = createPath({
      find: look(memory, what, !hit), spacing: Math.max(1, size * 0.5),
      dab(c) {
        for (let i = 0; i < offsets.length; i += 3) {
          const x = c[0] + offsets[i], y = c[1] + offsets[i + 1], z = c[2] + offsets[i + 2];
          if (!world.inside(x, y, z)) continue;
          const key = x + world.size[0] * (z + world.size[2] * y);
          if (done.has(key)) continue;
          done.add(key);
          s.waiting.push(x, y, z, cell);
        }
      },
    });
    wipe();
    follow();
    redraw();
  }

  function put(cells) {
    const s = stroke, { info } = app.voxels, now = performance.now(), quiet = now - s.saidAt < SOUND_MS;
    const list = brushCells(core.symmetry ? core.symmetry(cells) : cells, s.what, { world: s.world, info, from: s.from, blocked: blocker() });
    if (!list.length) return true;
    for (const v of under(list, s.what)) list.push(v);
    s.memory.note(list);
    if (!core.edit(list, { into: s.entry, quiet, mirror: false })) return false;          // no right to build any more: that has been said
    if (!quiet) s.saidAt = now;
    return true;
  }

  function follow() {
    const s = stroke, now = performance.now();
    s.path.move(aim.origin, aim.dir);
    const c = s.path.at;
    if (c) core.work = clipBox({ min: c.map((v, i) => (i === s.flat ? v : v - s.radius)), max: c.map((v, i) => (i === s.flat ? v : v + s.radius)) }, s.world.size);
    if (!s.waiting.length || now - s.sentAt < FLUSH_MS) return;
    s.sentAt = now;
    if (!put(s.waiting.splice(0, LIMIT.slice * 4))) finish();
  }

  function finish() {
    const s = stroke;
    if (!s) return false;
    while (s.waiting.length && app.voxels.world === s.world) if (!put(s.waiting.splice(0, LIMIT.volume * 4))) break;
    stroke = null;
    core.work = null;
    const real = s.entry.cells.length > 0 || core.editor.busy;
    if (real) core.history.push(s.entry);
    lingers = performance.now() + LINGER_MS;
    redraw();
    return real;
  }

  const def = {
    id: 'brush', title: 'Brush', icon: 'paintbrush', order: 20, takes: 'block', through: true, glass: { hold: 'draw', tells: () => 'Tap for one dab. Hold, then drag, to paint.' },
    exit() { finish(); wipe(); app.voxels.ghost(GHOST, null); core.frames.set(ONE, null); lingers = 0; },
    frame() { if (stroke) follow(); else preview(); },
    pointer(e) {
      if (e.button === 'pick') { if (e.down && !stroke && core.pick?.()) app.audio.play('ui:tab'); return; }
      if (e.down) { if (!stroke) press(e.button); else if (finish()) core.history.undo(); return; }     // the other button changes your mind
      if (stroke?.button === e.button) finish();
    },
    wheel(step, e) { if (!e.shift) return false; tool.resize(size - step); return true; },
    key(name, down) {
      if (name === 'extra') { if (down) tool.mode((mode + 1) % MODES.length); return true; }
      if (name === 'shape' || name === 'shapeBack') { if (down) tool.form((form + (name === 'shape' ? 1 : FORMS.length - 1)) % FORMS.length); return true; }
      return false;
    },
    hud() {
      if (stroke) return [{ keys: [], text: 'Let go when it is done', press: `build.${stroke.button}` }, { keys: [stroke.button === 'main' ? 'build.alt' : 'build.main'], text: 'Take it back' }];
      const now = [{ keys: ['build.main'], text: `${MODES[mode].title}, hold for more` }, { keys: ['build.alt'], text: way() === 'carve' ? 'Add' : 'Carve' }];
      if (core.glass) return now;          // the plate has a button for everything below, and a second row of hints would lie over the picture
      return [...now, { keys: ['Shift', 'Wheel'], text: 'Size' }, { keys: ['build.extra'], text: `Next: ${MODES[(mode + 1) % MODES.length].title}` }, { keys: ['build.shape'], text: 'Next shape' }];
    },
  };

  const changed = () => { if (!stroke) { seenAt = 0; } app.audio.play('ui:tab', { volume: 0.7 }); redraw(); };
  const tool = {
    def, title: 'Brush', modes: MODES, forms: FORMS, least: 0,
    get now() { return { mode, form, size }; },
    mode(i) { mode = i; changed(); },
    form(i) { form = i; changed(); },
    resize(n) { const next = Math.min(LIMIT.brush, Math.max(0, n)); if (next === size) return; size = next; changed(); },
    note() {
      const block = core.block(), title = block?.title.toLowerCase() ?? 'nothing', shape = core.shape ? `${SHAPE_NAMES[core.shape]} of ` : '';
      return { add: `Fills the air with ${shape}${title}. Blocks that stand there stay.`, carve: 'Takes away everything it touches.', paint: `Turns what you see into ${title}. Shapes stay.`, replace: `Begin on one kind of block: only that kind becomes ${title}.` }[way()];
    },
    get stroke() { return stroke; },
  };
  return tool;
}
