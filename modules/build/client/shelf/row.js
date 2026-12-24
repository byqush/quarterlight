// Fences, hedges and lamps come in rows. A click puts one down; holding the button and looking along sets up as many as fit, all of them one
// step of the history. The arithmetic is in spot.js: rowStep, rowSpots.
import { TONE } from '../../shared/ids.js';
import { rowSpots, rowStep } from './spot.js';

const HOLD_MS = 170;                   // shorter than this is a click, however much the hand trembles
const AT_ONCE = 6;                     // asked for at the same time

export function createRow(app, core, { floor, inside, trapped, tag, ghost, failed }) {
  const { aim, frames } = core, to = [0, 0, 0], box = { min: [0, 0, 0], max: [0, 0, 0] };
  let row = null;

  /** Its places with the ground under each; where there is none, or the world ends, one is left out. */
  function lay(end) {
    const { p, step, def } = row, out = [];
    for (const s of rowSpots(p, end, step, step === p.scale * def.size[0])) {
      const y = s.x === p.x && s.z === p.z ? p.y : floor(s.x, p.y + 1.5, s.z, 5);
      if (y !== null && inside(s.x, y + 0.01, s.z)) out.push({ ...p, x: s.x, y: Number(y.toFixed(3)), z: s.z, yaw: s.yaw });
    }
    return out;
  }

  function show() {
    const { list, def, p } = row, half = Math.max(def.size[0], def.size[2]) * p.scale / 2, first = list[0], last = list.at(-1);
    for (const i of [0, 2]) { const k = i ? 'z' : 'x', wide = Math.abs(first[k] - last[k]) > 0.1 ? half : def.size[2] * p.scale / 2; box.min[i] = Math.min(first[k], last[k]) - wide; box.max[i] = Math.max(first[k], last[k]) + wide; }
    box.min[1] = Math.min(...list.map(s => s.y)); box.max[1] = Math.max(...list.map(s => s.y)) + def.size[1] * p.scale;
    frames.set('things.row', list.length > 1 ? box : null, { color: TONE.bulb, exact: true, width: 0.8 });
    core.work = { min: box.min.map(Math.floor), max: box.max.map(v => Math.ceil(v) - 1) };
    ghost(last, p.data);
    tag.hold(list.length > 1 ? `${list.length} × ${def.title}` : '', false);
  }

  function cancel() {
    if (!row) return;
    row = null;
    core.work = null;
    frames.set('things.row', null);
    ghost(null);
    tag.hold('', false);
  }

  return {
    get on() { return row !== null; },
    step: rowStep,
    /** p: the first one as props.place takes it. False when this kind of thing stands alone: then it is simply put down. */
    begin(def, p) {
      const step = rowStep(def, p.scale);
      if (!step) return false;
      if (core.refuse()) return true;
      row = { def, p, step, at: performance.now(), list: [p] };
      show();
      return true;
    },
    frame() {
      if (performance.now() - row.at < HOLD_MS || !aim.onPlane(1, row.p.y, undefined, to)) return;
      const list = lay(to), a = row.list.at(-1), b = list.at(-1);
      if (!list.length || (list.length === row.list.length && a.x === b.x && a.z === b.z)) return;
      row.list = list;
      app.audio.play('ui:hover');
      show();
    },
    async finish() {
      const { def, list } = row;
      cancel();
      const free = list.filter(p => !trapped(def, p)), label = free.length > 1 ? `Placing: ${free.length} × ${def.title}` : `Placing: ${def.title}`, entry = core.editor.entry(label), world = app.voxels.world;
      let good = 0;
      if (!free.length) { failed(); tag.say(trapped(def, list[0]), true, 1500); return; }
      for (let i = 0; i < free.length && app.voxels.world === world; i += AT_ONCE) {
        const done = await Promise.all(free.slice(i, i + AT_ONCE).map(p => core.things.place({ ...p, data: structuredClone(p.data) }, { label, into: entry })));
        good += done.filter(Boolean).length;
        if (!done.some(Boolean)) break;                                       // refused, and said: the rest would be refused as well
      }
      if (good) core.history.push(entry); else failed();
    },
    cancel,
  };
}
