// The bar of the build mode: tools, what is in the hand, nine slots, shape and turn, taking back, the shelf, and the strip with the keys.
// Everything is made once; news on the bus only changes what is different.
import { signOf } from './signs.js';
import { createStrip } from './strip.js';

const ASK = 12;                        // frames between two questions to the tool whether its keys mean something else by now
const cap = word => word[0].toUpperCase() + word.slice(1);

export function createBar(app, core) {
  const { h, icon } = app.ui, { bus } = app, strip = createStrip(app, core);
  let byHand = false, lastSlot = core.slot, frames = 0;
  core.strip = strip;                    // on a phone the part thumbs takes this line over, and this bar stays away

  /** A button of the bar. It gives the focus back at once: the space bar belongs to jumping. */
  const button = (cls, name, run, ...inside) => h(`button.${cls}`, { title: name, 'aria-label': name, tabindex: '-1', onclick(e) { e.currentTarget.blur(); byHand = true; try { run(); } finally { byHand = false; } } }, ...inside);
  /** A hint with the key in it, for the mouse that rests on a button. */
  const hint = (el, words, action) => {
    const key = action && !core.glass ? signOf(app, action) : '', text = key ? `${words} (${key})` : words;
    if (el.title !== text) { el.title = text; el.setAttribute('aria-label', words); }
  };
  /** The key itself, in small, on what is used most: while building the mouse belongs to the view, so nobody can point at a button to learn it. */
  const caps = [];
  const keyCap = action => { const el = h('kbd.build-cap', { 'aria-hidden': 'true' }), c = { el, action }; caps.push(c); return c; };
  // Two buttons of a gamepad are too wide for the row of tools, and the strip above says the same.
  const PAD_ONLY = new Set(['build.undo', 'build.redo']);         // everybody knows Ctrl+Z, and nobody guesses LB + B
  const drawCaps = () => { for (const { el, action } of caps) { let key = core.glass ? '' : signOf(app, action); if ((action === 'build.tool' && key.length > 3) || (PAD_ONLY.has(action) && app.input.device !== 'pad')) key = ''; if (el.textContent !== key) { el.textContent = key; el.classList.toggle('is-long', key.length > 3); } } };
  const src = (img, url) => { if (img.getAttribute('src') !== url) img.setAttribute('src', url); };

  // ── tools ─────────────────────────────────────────────────────────────
  const tools = h('div.build-tools', { role: 'toolbar', 'aria-label': 'Tools', onscroll: () => edges() });
  // A tool that is reached from inside another one, such as the stamp, has no button. While it is in the hand it is named here.
  const doing = h('span.build-doing', { role: 'status', hidden: true }), called = h('span.build-name', { 'aria-hidden': 'true' });
  let keys = [];
  /** Where the row goes on beyond its edge, it fades out there. */
  function edges() {
    const over = tools.scrollWidth - tools.clientWidth;
    tools.classList.toggle('goes-left', over > 2 && tools.scrollLeft > 2);
    tools.classList.toggle('goes-right', over > 2 && tools.scrollLeft < over - 2);
  }
  function press(tool) { core.setTool(tool.id); if (core.tool() === tool) try { tool.press?.(); } catch (err) { app.log.error(`press() of the build tool "${tool.id}" failed`, err); } }
  function drawTools() {
    keys = core.tools().filter(t => !t.hidden).map(tool => ({ tool, el: button('build-tool', tool.title, () => press(tool), icon(tool.icon), h('span', null, tool.title)) }));
    keys.forEach(({ tool, el }, i) => { if (i < 9) hint(el, tool.title, `build.tool${i + 1}`); });
    tools.replaceChildren(...keys.map(k => k.el), doing);
    markTool();
  }
  function markTool() {
    const now = core.tool(), at = keys.findIndex(k => k.tool === now), inside = !!now?.hidden;
    doing.hidden = !inside;
    called.textContent = now?.title ?? '';
    root.classList.toggle('is-doing', inside);
    if (inside) { let text = ''; try { text = now.doing?.(); } catch (err) { app.log.error(`doing() of the build tool "${now.id}" failed`, err); } doing.replaceChildren(icon(now.icon), h('span', null, text || now.title)); tools.scrollLeft = 0; }
    keys.forEach(({ el }, i) => {
      el.setAttribute('aria-pressed', i === at);
      if (i === at) el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    });
    edges();
  }

  // ── slots ─────────────────────────────────────────────────────────────
  const slots = Array.from({ length: 9 }, (_, i) => {
    const img = h('img', { alt: '', draggable: 'false' }), el = button('build-slot', `Slot ${i + 1}`, () => core.chooseSlot(i), img, h('kbd', { 'aria-hidden': 'true' }, String(i + 1)));
    return { el, img };
  });
  const held = h('span.build-held', { role: 'status' });
  function drawSlots() {
    const list = core.slots(), styles = core.styles();
    slots.forEach(({ el, img }, i) => {
      const s = list[i], def = s && (s.kind === 'prop' ? app.reg.props : app.reg.blocks).get(s.id);
      img.hidden = !def;
      img.classList.toggle('is-thing', s?.kind === 'prop');
      if (def) src(img, s.kind === 'prop' ? app.props.icon(s.id) : app.voxels.icon(def.num, styles[i].shape));
      el.setAttribute('aria-pressed', i === core.slot);
      el.classList.toggle('is-lent', core.lent(i));
      hint(el, core.lent(i) ? `${def?.title}, for this visit` : def?.title ?? 'Empty', `build.slot${i + 1}`);
    });
    held.textContent = core.selected()?.def.title ?? 'Nothing in the hand';
  }

  // ── shape and turn ────────────────────────────────────────────────────
  const shapeImg = h('img', { alt: '', draggable: 'false' }), shapeName = h('span.build-under');
  const shape = button('build-style', 'Shape', () => core.setStyle({ shape: core.shape + 1 }), shapeImg, shapeName);
  shape.addEventListener('contextmenu', e => { e.preventDefault(); core.setStyle({ shape: core.shape + 7 }); });
  const needle = h('span.build-needle', null, icon('navigation')), turn = button('build-dial', 'Turn', () => core.setStyle({ turn: core.turn + 1 }), needle);
  const tip = button('build-tip', 'Upside down', () => core.setStyle({ tip: !core.tip }), icon('arrow-down-up'));
  let turned = 0;
  function drawStyle() {
    const def = core.block(), name = cap(core.shapeName());
    if (def) src(shapeImg, app.voxels.icon(def.num, core.shape));
    shapeName.textContent = name;
    hint(shape, `Shape: ${name}`, 'build.shape');
    turned += ((core.turn - turned) % 4 + 6) % 4 - 2;                         // the short way round, so the needle never spins back
    needle.style.transform = `rotate(${turned * 90 - 45}deg)`;                // the drawing itself points to the upper right
    hint(turn, core.turn ? `Turned by ${core.turn * 90} degrees` : 'Turn', 'build.turn');
    tip.setAttribute('aria-pressed', core.tip);
    hint(tip, 'Upside down', 'build.tip');
  }

  // ── history and shelf ─────────────────────────────────────────────────
  const undo = button('build-step', 'Take back', () => core.history.undo(), keyCap('build.undo').el, icon('undo-2')), redo = button('build-step', 'Bring back', () => core.history.redo(), keyCap('build.redo').el, icon('redo-2'));
  function drawHistory() {
    undo.disabled = !(core.history.undos > 0);
    redo.disabled = !(core.history.redos > 0);
    hint(undo, 'Take back', 'build.undo');
    hint(redo, 'Bring back', 'build.redo');
  }
  // A tool may bring a shelf of its own, which the same key opens while it is in the hand: tool.shelf() -> { title, text, icon, action, open() } or null for the usual one.
  const SHELF = { title: 'The shelf', text: 'Shelf', icon: 'library-big', action: 'panel.build.shelf', open: () => bus.emit('build:shelf', {}) };
  let shown = null;
  function itsShelf() {
    const tool = core.tool();
    try { return tool?.shelf?.() ?? SHELF; } catch (err) { app.log.error(`shelf() of the build tool "${tool.id}" failed`, err); return SHELF; }
  }
  const shelfCap = keyCap(SHELF.action), shelf = button('build-shelf-key', SHELF.title, () => itsShelf().open());
  function drawShelf() {
    const s = itsShelf();
    if (s.action === shown) return;
    shown = shelfCap.action = s.action;
    shelf.replaceChildren(icon(s.icon, 22), h('span.build-under', null, s.text), shelfCap.el);
    hint(shelf, s.title, s.action);
    drawCaps();
  }
  const done = button('build-done', 'Stop building', () => core.stop(), h('span', null, 'Done'), keyCap('build.toggle').el), next = keyCap('build.tool').el;

  const cabinet = h('div.build-cabinet.takes-clicks', null,
    h('div.build-top', null, tools, next, called, held, h('div.build-steps', null, undo, redo), done),
    h('div.build-row', null, h('div.build-styles', null, shape, h('div.build-dials', null, turn, tip)), h('div.build-slots', { role: 'toolbar', 'aria-label': 'Slots' }, slots.map(s => s.el)), shelf));
  const root = h('div.build-bar', null, strip.el, cabinet);
  strip.home = () => root.prepend(strip.el);

  function all() {
    if (!core.active) return;
    shown = null;                                                             // the key may be another one by now
    drawTools(); drawSlots(); drawStyle(); drawHistory(); drawShelf(); drawCaps(); strip.refresh();
  }
  const later = fn => p => { if (core.active) { fn(p); strip.refresh(); } };

  const NEWS = {
    'build:mode': ({ active }) => {
      strip.release();
      app.audio.play(active ? 'switch:flip' : 'ui:close', { volume: 0.7 });
      all();
    },
    'build:tools': later(drawTools),
    'build:tool': ({ old }) => { later(() => { markTool(); drawShelf(); })(); if (old && core.tool() && !byHand) app.audio.play('ui:tab'); },
    'build:slots': later(() => {
      drawSlots(); drawStyle();
      if (core.slot !== lastSlot && !byHand) app.audio.play('ui:tab', { volume: 0.6 });
      lastSlot = core.slot;
    }),
    'build:style': later(() => { drawSlots(); drawStyle(); if (!byHand) app.audio.play('ui:tab', { volume: 0.7, rate: 1.1 }); }),
    'build:selection': later(() => {}),
    'build:history': later(drawHistory),
  };

  app.ui.hud({
    id: 'build.bar', slot: 'bottom', order: 50, modes: ['build'],
    mount(el) {
      el.append(root);
      const offs = Object.entries(NEWS).map(([evt, fn]) => bus.on(evt, fn));
      const size = new ResizeObserver(edges);
      size.observe(root);
      all();
      return () => { offs.forEach(off => off()); size.disconnect(); strip.release(); };
    },
  });

  return {
    el: root,
    redraw: () => strip.refresh(),
    /** Tools tell nobody when their keys change their meaning, so the strip asks a few times a second. It writes only when the answer is new. */
    frame() { if (core.active && ++frames % ASK === 0) { drawShelf(); drawCaps(); strip.refresh(); } },
  };
}
