// The bar of the build mode: tools, what is in the hand, nine slots, shape and turn, taking back, the shelf, and the strip with the keys.
// Everything is made once; news on the bus only changes what is different.
import { signOf } from './signs.js';
import { createStrip } from './strip.js';

const ASK = 12;                        // frames between two questions to the tool whether its keys mean something else by now
const STEP_MS = 1300;                  // so long the tools before and after have a name, once somebody goes through them
const cap = word => word[0].toUpperCase() + word.slice(1);

export function createBar(app, core) {
  const { h, icon } = app.ui, { bus } = app, strip = createStrip(app, core);
  let byHand = false, lastSlot = core.slot, frames = 0, fingers = false;

  /** A button of the bar. It gives the focus back at once: the space bar belongs to jumping. */
  const button = (cls, name, run, ...inside) => h(`button.${cls}`, { title: name, 'aria-label': name, tabindex: '-1', onclick(e) { e.currentTarget.blur(); byHand = true; try { run(); } finally { byHand = false; } } }, ...inside);
  /** A hint with the key in it, for the mouse that rests on a button. */
  const hint = (el, words, action) => {
    const key = action && app.input.device !== 'touch' ? signOf(app, action) : '', text = key ? `${words} (${key})` : words;
    if (el.title !== text) { el.title = text; el.setAttribute('aria-label', words); }
  };
  /** The key itself, in small, on what is used most: while building the mouse belongs to the view, so nobody can point at a button to learn it. */
  const caps = [];
  const keyCap = action => { const el = h('kbd.build-cap', { 'aria-hidden': 'true' }); caps.push({ el, action }); return el; };
  // Two buttons of a gamepad are too wide for the row of tools, and the strip above says the same.
  const drawCaps = () => { for (const { el, action } of caps) { let key = app.input.device === 'touch' ? '' : signOf(app, action); if (action === 'build.tool' && key.length > 3) key = ''; if (el.textContent !== key) { el.textContent = key; el.classList.toggle('is-long', key.length > 3); } } };
  const src = (img, url) => { if (img.getAttribute('src') !== url) img.setAttribute('src', url); };

  // ── tools ─────────────────────────────────────────────────────────────
  const tools = h('div.build-tools', { role: 'toolbar', 'aria-label': 'Tools', onscroll: () => edges() });
  // A tool that is reached from inside another one, such as the stamp, has no button. While it is in the hand it is named here.
  const doing = h('span.build-doing', { role: 'status', hidden: true });
  let keys = [], stepping = 0;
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
    tools.replaceChildren(doing, ...keys.map(k => k.el));
    markTool();
  }
  function markTool() {
    const now = core.tool(), at = keys.findIndex(k => k.tool === now), inside = !!now?.hidden;
    doing.hidden = !inside;
    root.classList.toggle('is-doing', inside);
    if (inside) { let text = ''; try { text = now.doing?.(); } catch (err) { app.log.error(`doing() of the build tool "${now.id}" failed`, err); } doing.replaceChildren(icon(now.icon), h('span', null, text || now.title)); tools.scrollLeft = 0; }
    keys.forEach(({ el }, i) => {
      el.setAttribute('aria-pressed', i === at);
      el.classList.toggle('is-near', at >= 0 && keys.length > 2 && (i === (at + 1) % keys.length || i === (at + keys.length - 1) % keys.length));
      if (i === at) el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    });
    edges();
  }
  /** Going through the tools one by one: for a moment the neighbours have names too, so one sees where the next press leads. */
  function step() {
    clearTimeout(stepping);
    root.classList.add('is-stepping');
    stepping = setTimeout(() => { root.classList.remove('is-stepping'); edges(); }, STEP_MS);
    edges();
  }

  // ── slots ─────────────────────────────────────────────────────────────
  const slots = Array.from({ length: 9 }, (_, i) => {
    const img = h('img', { alt: '', draggable: 'false' }), el = button('build-slot', `Slot ${i + 1}`, () => core.setSlot(i), img, h('kbd', { 'aria-hidden': 'true' }, String(i + 1)));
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
  const undo = button('build-step', 'Take back', () => core.history.undo(), icon('undo-2')), redo = button('build-step', 'Bring back', () => core.history.redo(), icon('redo-2'));
  function drawHistory() {
    undo.disabled = !(core.history.undos > 0);
    redo.disabled = !(core.history.redos > 0);
    hint(undo, 'Take back', 'build.undo');
    hint(redo, 'Bring back', 'build.redo');
  }
  const shelf = button('build-shelf-key', 'The shelf', () => bus.emit('build:shelf', {}), icon('library-big', 22), h('span.build-under', null, 'Shelf'), keyCap('panel.build.shelf'));
  const done = button('build-done', 'Stop building', () => core.stop(), h('span', null, 'Done'), keyCap('build.toggle')), next = keyCap('build.tool');

  const cabinet = h('div.build-cabinet.takes-clicks', null,
    h('div.build-top', null, tools, next, held, h('div.build-steps', null, undo, redo), done),
    h('div.build-row', null, h('div.build-styles', null, shape, h('div.build-dials', null, turn, tip)), h('div.build-slots', { role: 'toolbar', 'aria-label': 'Slots' }, slots.map(s => s.el)), shelf));
  const root = h('div.build-bar', null, strip.el, cabinet);

  /** On glass the key caps mean nothing, and everything has to be large enough for a thumb. */
  function device() {
    const now = app.input.device === 'touch';
    if (now === fingers) return;
    fingers = now;
    root.classList.toggle('is-touch', now);
  }

  function all() {
    if (!core.active) return;
    device();
    drawTools(); drawSlots(); drawStyle(); drawHistory(); drawCaps(); strip.refresh();
    hint(shelf, 'The shelf', 'panel.build.shelf');
  }
  const later = fn => p => { if (core.active) { fn(p); strip.refresh(); } };

  const NEWS = {
    'build:mode': ({ active }) => {
      strip.release();
      app.audio.play(active ? 'switch:flip' : 'ui:close', { volume: 0.7 });
      all();
    },
    'build:tools': later(drawTools),
    'build:tool': ({ old }) => { later(markTool)(); if (old && core.tool() && !byHand) app.audio.play('ui:tab'); },
    'build:step': later(step),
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
      // On a phone the bar takes the lower edge; whatever stood there moves up by its height, see place.css.
      const size = new ResizeObserver(() => { app.ui.root.style.setProperty('--build-lift', `${Math.ceil(root.offsetHeight)}px`); edges(); });
      size.observe(root);
      all();
      return () => { offs.forEach(off => off()); size.disconnect(); strip.release(); };
    },
  });

  return {
    redraw: () => strip.refresh(),
    /** Tools tell nobody when their keys change their meaning, so the strip asks a few times a second. It writes only when the answer is new. */
    frame() { if (core.active && ++frames % ASK === 0) { device(); drawCaps(); strip.refresh(); } },
  };
}
