// The earth tool: raise, lower, smooth and flatten the ground for as long as the button is held. The world engine does the shaping when it
// offers the service "terrain"; until then shared/sculpt.js does.
import { FAR, LIMIT, TONE } from '../../shared/ids.js';
import { cellNum } from '../../../../shared/cells.js';
import { clipBox } from '../../shared/volume.js';
import { OPS, sculpt } from '../../shared/sculpt.js';
import { createMemory, cast } from './stroke.js';
import { createRing } from './ring.js';

const TICK_MS = 80;                       // between two pushes while the button is held
const HOLD_MS = 240;                      // a click is one push, whatever comes later is a stroke
const SOUND_MS = 230;
const SEARCH = 60;                        // metres up and down in which the ground of a place is looked for
const MODES = [
  { id: 'raise', title: 'Raise', icon: 'chevrons-up' },
  { id: 'lower', title: 'Lower', icon: 'chevrons-down' },
  { id: 'smooth', title: 'Smooth', icon: 'waves' },
  { id: 'flatten', title: 'Flatten', icon: 'equal' },
];
const LABEL = { raise: 'Raising the ground', lower: 'Lowering the ground', smooth: 'Smoothing the ground', flatten: 'Flattening the ground' };

export function createEarth(app, core, { redraw, sounds }) {
  const { aim } = core, ring = createRing(app);
  let mode = 0, size = 4, stroke = null, failed = false;

  /** First free cell above the ground of a column, searched from a height. */
  function ground(x, z, from) {
    const { world, info } = app.voxels, solid = y => info.solid[cellNum(world.get(x, y, z))] === 1;
    let y = Math.floor(from);
    if (solid(y)) { for (let i = 0; i < SEARCH && solid(y); i++) y++; } else { let i = 0; while (i < SEARCH && y > 0 && !solid(y - 1)) { y--; i++; } if (i === SEARCH || y === 0) return Math.floor(from); }
    return y;
  }

  function shape(...args) {
    const own = app.tryUse('terrain')?.sculpt;
    if (typeof own === 'function' && !failed) {
      try { const cells = own(...args); if (cells && typeof cells.length === 'number') return cells; } catch (err) { failed = true; app.log.error('The terrain service could not shape the ground', err); }
    }
    return sculpt(...args);
  }

  function spot(memory) {
    const hit = cast(memory, app.voxels.info.solid, aim.origin, aim.dir, LIMIT.reach);
    return hit && [hit.cell[0], hit.cell[1] + 1, hit.cell[2]];
  }

  function press(button) {
    const what = button === 'main' ? OPS[mode] : OPS[mode] === 'lower' ? 'raise' : 'lower', { world } = app.voxels, memory = createMemory(world), at = spot(memory);
    if (!at) { core.say(FAR.place); return; }
    if (core.refuse()) return;
    const now = performance.now();
    stroke = { button, what, world, memory, at, last: at, level: ground(at[0], at[2], at[1]), fields: [], entry: core.editor.entry(LABEL[what]), from: now, pushed: now, saidAt: 0 };
    push(at, what === 'raise' || what === 'lower' ? 1 : 0.5);
    redraw();
  }

  /** One push at one place, and at its reflections while mirrors stand. */
  function push(at, strength) {
    const s = stroke, spots = core.symmetry ? core.symmetry([...at, 1]) : [...at, 1];
    let n = 0;
    for (let i = 0; i < spots.length; i += 4) {
      const field = s.fields[i / 4] ??= new Map(), cells = shape(s.what, s.world, [spots[i], spots[i + 1], spots[i + 2]], size, { strength, level: s.level, field });
      if (!cells.length) continue;
      s.memory.note(cells);
      if (!core.edit(cells, { into: s.entry, quiet: true, mirror: false })) { finish(); return; }
      n += cells.length / 4;
    }
    const now = performance.now();
    if (!n || now - s.saidAt < SOUND_MS) return;
    s.saidAt = now;
    const y = ground(at[0], at[2], at[1]), def = app.voxels.info.defs[cellNum(s.world.get(at[0], y - 1, at[2]))], where = [at[0] + 0.5, y + 0.2, at[2] + 0.5];
    sounds.earth(where, s.what === 'raise' ? 1.1 : s.what === 'lower' ? 0.85 : 1);
    app.fx.burst(s.what === 'lower' ? 'break' : 'place', where, { color: def?.color2 ?? def?.color, count: 10, scale: 1.4 });
  }

  function follow() {
    const s = stroke, now = performance.now(), at = spot(s.memory);
    if (at) s.at = at;
    core.work = box(s.at);
    if (now - s.from < HOLD_MS || now - s.pushed < TICK_MS) return;
    const dt = Math.min(0.25, (now - s.pushed) / 1000), steps = Math.min(12, Math.max(1, Math.ceil(Math.hypot(s.at[0] - s.last[0], s.at[2] - s.last[2]) / Math.max(1, size * 0.4))));
    const all = s.what === 'raise' || s.what === 'lower' ? dt * (2 + size * 0.25) : dt * 5;
    s.pushed = now;
    // A quick hand is followed in small steps, each with its share of the earth: a ridge, not a row of heaps.
    for (let i = 1; i <= steps && stroke === s; i++) push(s.last.map((v, k) => Math.round(v + (s.at[k] - v) * i / steps)), s.what === 'raise' || s.what === 'lower' ? all / steps : all);
    s.last = s.at;
  }

  function finish() {
    const s = stroke;
    if (!s) return false;
    stroke = null;
    core.work = null;
    const real = s.entry.cells.length > 0 || core.editor.busy;
    if (real) core.history.push(s.entry);
    redraw();
    return real;
  }

  const box = at => { const y = ground(at[0], at[2], at[1]); return clipBox({ min: [at[0] - size, y - 1, at[2] - size], max: [at[0] + size, y - 1, at[2] + size] }, app.voxels.world.size); };
  const tone = what => (what === 'lower' ? TONE.rose : TONE.bulb);

  const def = {
    id: 'earth', title: 'Earth', icon: 'mountain', order: 60, through: true, glass: { hold: 'press', tells: () => 'Hold on the ground. The longer, the more.' },
    exit() { finish(); ring.hide(); },
    frame() {
      if (stroke) follow();
      const at = stroke ? stroke.at : spot(app.voxels.world);
      if (at) ring.show(at, size, tone(stroke ? stroke.what : OPS[mode]), ground); else ring.hide();
    },
    pointer(e) {
      if (e.button === 'pick') { if (e.down && !stroke && core.pick?.()) app.audio.play('ui:tab'); return; }
      if (e.down) { if (!stroke) press(e.button); else if (finish()) core.history.undo(); return; }
      if (stroke?.button === e.button) finish();
    },
    wheel(step, e) { if (!e.shift) return false; tool.resize(size - step); return true; },
    key(name, down) { if (name !== 'extra') return false; if (down) tool.mode((mode + 1) % MODES.length); return true; },
    hud() {
      if (stroke) return [{ keys: [], text: 'Let go when it is done', press: `build.${stroke.button}` }, { keys: [stroke.button === 'main' ? 'build.alt' : 'build.main'], text: 'Take it back' }];
      const now = [{ keys: ['build.main'], text: `${MODES[mode].title}, hold for more` }, { keys: ['build.alt'], text: OPS[mode] === 'lower' ? 'Raise' : 'Lower' }];
      if (core.glass) return now;          // the rest are buttons of the plate, see brush.js
      return [...now, { keys: ['Shift', 'Wheel'], text: 'Size' }, { keys: ['build.extra'], text: `Next: ${MODES[(mode + 1) % MODES.length].title}` }];
    },
  };

  const changed = () => { app.audio.play('ui:tab', { volume: 0.7 }); redraw(); };
  const tool = {
    def, title: 'Earth', modes: MODES, forms: null, least: 1,
    get now() { return { mode, form: 0, size }; },
    mode(i) { mode = i; changed(); },
    form() {},
    resize(n) { const next = Math.min(LIMIT.brush, Math.max(1, n)); if (next === size) return; size = next; changed(); },
    note: () => ({ raise: 'Piles up earth. It slides before it gets too steep to walk on.', lower: 'Digs. Houses and trees keep the ground they stand on.', smooth: 'Rounds off edges and steps.', flatten: 'Brings everything to the height you begin on.' }[OPS[mode]]),
    get stroke() { return stroke; },
  };
  return tool;
}
