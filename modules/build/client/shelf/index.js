// W05.3: what lies in the slots and where it comes from.
//   panel.js     the shelf (Q)          pictures.js, shapes.js   its pictures             keep.js   slots, favourites and what was used last, per person
//   things.js    the tool "Things"      spot.js                  where a thing stands     form.js, fields.js   changing a thing
import { cellNum, cellShape } from '../../../../shared/cells.js';
import { FAR } from '../../shared/ids.js';
import { createForm } from './form.js';
import { createKeep } from './keep.js';
import { createShelf } from './panel.js';
import { createThings } from './things.js';
import { degrees } from './spot.js';

/** Words under the crosshair. hold: as long as they are true, say: for a moment, over the others. */
function createTag(app) {
  const { h } = app.ui, el = h('div.build-thing-tag', { hidden: true, role: 'status' });
  let held = '', wrong = false, timer = 0;
  app.ui.root.append(el);
  const draw = (text, warn) => { if (el.textContent !== text) el.textContent = text; el.classList.toggle('is-no', warn); el.hidden = !text; };
  const back = () => { timer = 0; draw(held, wrong); };
  return {
    hold(text, warn) { if (text === held && warn === wrong) return; held = text; wrong = warn; if (!timer) back(); },
    say(text, warn, ms) { clearTimeout(timer); draw(text, warn); timer = setTimeout(back, ms); },
    hide() { clearTimeout(timer); held = ''; wrong = false; back(); },
  };
}

/** The plate at the right edge: which thing is selected, how it is turned and how large it is. */
function createPlate(app) {
  const { h, icon } = app.ui, img = h('img', { alt: '' }), name = h('b'), turn = h('span.num'), size = h('span.num');
  const el = h('div.build-thing-plate', { hidden: true, role: 'status' }, img, h('div', null, name, h('p', null, icon('rotate-cw', 14), turn, icon('scaling', 14), size)));
  app.ui.hud({ id: 'build.thing', slot: 'right', order: 31, modes: ['build'], mount(slot) { slot.append(el); } });
  let of = null;
  return {
    show(prop, s) {
      if (of !== prop.id) { of = prop.id; const def = app.reg.props.get(prop.type); name.textContent = def?.title ?? 'Thing'; img.src = app.props.icon(prop.type); }
      const a = `${degrees(s.yaw)}°`, b = `${Math.round(s.scale * 100)} %`;
      if (turn.textContent !== a) turn.textContent = a;
      if (size.textContent !== b) size.textContent = b;
      el.hidden = false;
    },
    hide() { of = null; el.hidden = true; },
  };
}

export function create(app, core) {
  const looks = new Map();             // type -> { data, scale } of the thing in the hand, when it is not to come as new
  const keep = createKeep(app, core), tag = createTag(app), plate = createPlate(app);
  let things = null;
  const form = createForm(app, core, { tool: () => things });
  createShelf(app, core, keep, looks);
  things = createThings(app, core, { looks, tag, form, plate });
  core.addTool(things.tool);

  /** The eyedropper, shared with the other tools: takes what the crosshair rests on into the hand. True when there was something. */
  core.pick = () => {
    const { aim } = core;
    const thing = aim.kind === 'prop' && !aim.plant ? aim.prop : aim.seen();
    if (thing) return things.take(thing);
    const cell = aim.plant?.value ?? (aim.kind === 'block' ? aim.value : 0), def = cell ? app.voxels.info.defs[cellNum(cell)] : null;
    if (!def) { core.say(aim.kind === 'none' || aim.kind === 'air' ? FAR.take : 'There is no block.'); return false; }
    if (def.hidden) { app.ui.toast('Nobody can build with this block. Choose another one.', { kind: 'info' }); return false; }
    const i = core.slots().findIndex(s => s?.kind === 'block' && s.id === def.id);
    if (i >= 0) core.setSlot(i); else core.putSlot(core.slot, { kind: 'block', id: def.id });
    core.setStyle({ shape: cellShape(cell) });                   // now that its slot is the one in the hand: the shape belongs to the slot
    return true;
  };
}
