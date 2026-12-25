// The small plate beside the brush and the earth tool: which way, which form, how large. Everything on it also has a key, because the mouse
// belongs to the view while building; with a finger, or while the pointer is free, its buttons are pressed directly.
import { LIMIT } from '../../shared/ids.js';
import { signsFor, signsOf } from '../place/signs.js';

export function createPlate(app, core, tools) {
  const { h, icon } = app.ui, { input } = app;
  const cap = (...keys) => h('span.build-co-keys', { 'aria-hidden': 'true' }, keys.map(k => h('kbd', null, k)));
  const button = (cls, label, run, ...inside) => h(`button.${cls}`, { type: 'button', title: label, 'aria-label': label, tabindex: '-1', onclick(e) { e.currentTarget.blur(); run(); } }, ...inside);

  const title = h('b'), wide = h('span'), ways = h('div.build-co-ways', { role: 'group', 'aria-label': 'What it does' }), forms = h('div.build-co-forms', { role: 'group', 'aria-label': 'Shape' }), note = h('p.build-co-note');
  const wayKeys = h('div.build-co-head', null, 'What it does'), formKeys = h('div.build-co-head', null, 'Shape'), sizeKeys = h('div.build-co-head', null, 'Size');
  const fill = h('i'), track = h('div.build-co-track', null, fill);
  const less = button('build-co-step', 'Smaller', () => tool?.resize(tool.now.size - 1), icon('minus')), more = button('build-co-step', 'Larger', () => tool?.resize(tool.now.size + 1), icon('plus'));
  const el = h('div.build-co', { hidden: true, role: 'group', 'aria-label': 'Options of the tool' }, h('header', null, title, wide), wayKeys, ways, note, formKeys, forms, sizeKeys, h('div.build-co-size', null, less, track, more));
  let tool = null, hands = '', buttons = [], shapes = [];

  /** Which signs are right: those of a gamepad, of a mouse, or of a keyboard alone. */
  const signs = () => `${input.device} ${signsFor(app, ['Shift', 'Wheel'])}`;

  function build() {
    hands = signs();
    title.textContent = tool.title;
    buttons = tool.modes.map((m, i) => button('build-co-way', m.title, () => tool.mode(i), icon(m.icon), h('span', null, m.title)));
    ways.replaceChildren(...buttons);
    shapes = (tool.forms ?? []).map((f, i) => button('build-co-way', f.title, () => tool.form(i), icon(f.icon), h('span', null, f.title)));
    forms.replaceChildren(...shapes);
    forms.hidden = formKeys.hidden = !shapes.length;
    wayKeys.replaceChildren('What it does', cap(...signsOf(app, 'build.extra')));
    formKeys.replaceChildren('Shape', cap(...signsOf(app, 'build.shape')));
    sizeKeys.replaceChildren('Size', cap(...signsFor(app, ['Shift', 'Wheel'])));
  }

  function draw() {
    const next = core.active ? tools.find(t => t.def === core.tool()) ?? null : null;
    el.hidden = !next;
    if (!next) { tool = null; return; }
    if (next !== tool || hands !== signs()) { tool = next; build(); }
    const { mode, form, size } = tool.now;
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', i === mode));
    shapes.forEach((b, i) => b.setAttribute('aria-pressed', i === form));
    wide.textContent = size ? `${size * 2 + 1} blocks wide` : 'One block';
    fill.style.width = `${(size - tool.least) / (LIMIT.brush - tool.least) * 100}%`;
    less.disabled = size <= tool.least; more.disabled = size >= LIMIT.brush;
    note.textContent = tool.note();
  }

  app.ui.hud({ id: 'build.company', slot: 'right', order: 31, modes: ['build'], mount(slot) { slot.append(el); draw(); return () => {}; } });
  for (const evt of ['build:tool', 'build:mode', 'build:slots', 'build:style']) app.bus.on(evt, draw);
  return { draw };
}
