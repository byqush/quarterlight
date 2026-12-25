// The buttons of somebody who builds with thumbs. Always in sight: take back, bring back and Done at the top, the switch between placing and taking away
// beside the jump button, and up to three large buttons that open a tray: the material, its shape or the options of the tool, and the tools.
// A tray lies over the lower edge, every tile in it has a picture and a word, and it goes away as soon as something was chosen or the picture is touched.
const ASK = 12;                        // frames between two looks whether something reads differently
const SLIDE = 12;                      // px a finger goes on a button until it turns the view instead of pressing, like the kernel and the dock take it
const cap = word => word[0].toUpperCase() + word.slice(1);
/** Tools with a plate of options: where it hangs, and what its button is called. The plate moves into the tray while that is open. */
const PLATES = {
  brush: ['build.company', 'Options'], earth: ['build.company', 'Options'], ground: ['terrain.ground', 'Options'],
  select: ['build.selection', 'Do with it', core => !!core.selection],
};

export function createDeck(app, core, fingers) {
  const { ui, bus, engine } = app, { h, icon } = ui, { root } = ui;
  let on = false, open = null, plate = null, frames = 0, said = '';

  // ── buttons ─────────────────────────────────────────────────────────────
  /** Presses when the finger goes up where it came down. One that has moved in between looks around, and nothing is pressed. */
  const button = (cls, label, run, ...inside) => h(`button.build-thumb${cls}`, { type: 'button', tabindex: '-1', 'aria-label': label, onclick(e) { e.currentTarget.blur(); if (slid && e.detail) return; run(); } }, ...inside);
  let finger = null, slid = false;
  function slide(el) {
    el.addEventListener('pointerdown', e => { slid = false; finger = e.pointerType === 'touch' ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null; });
    el.addEventListener('pointermove', e => {
      if (e.pointerId !== finger?.id || Math.hypot(e.clientX - finger.x, e.clientY - finger.y) < SLIDE) return;
      const { x, y } = finger, more = { pointerId: e.pointerId, pointerType: 'touch', isPrimary: e.isPrimary, cancelable: true };
      finger = null;
      slid = true;
      for (const [type, at] of [['pointerdown', { clientX: x, clientY: y }], ['pointermove', { clientX: e.clientX, clientY: e.clientY }]]) engine.canvas.dispatchEvent(new PointerEvent(type, { ...more, ...at }));
    });
  }
  const picture = () => h('img', { alt: '', draggable: 'false' });
  const src = (img, url) => { if (url && img.getAttribute('src') !== url) img.setAttribute('src', url); img.hidden = !url; };
  const large = (id, label) => {
    const img = picture(), sign = h('span.build-thumb-sign'), word = h('span.build-thumb-word');
    return { id, img, sign, word, el: button(`.build-thumb-large.is-${id}`, label, () => (open === id ? close() : show(id)), img, sign, word) };
  };

  const undo = button('', 'Take back', () => core.history.undo(), icon('undo-2'), h('span', null, 'Take back')), redo = button('', 'Bring back', () => core.history.redo(), icon('redo-2'), h('span', null, 'Bring back'));
  const done = button('.is-done', 'Stop building', () => core.stop(), icon('check'), h('span', null, 'Done'));
  const top = h('div.build-thumbs-top', { role: 'toolbar', 'aria-label': 'Steps' }, undo, redo, done);

  const ways = ['main', 'alt'].map(way => ({ way, el: button(`.build-thumb-way.is-${way}`, '', () => { app.audio.play('ui:tab'); core.setWay(way); }) }));
  const pair = h('div.build-thumbs-ways', { role: 'group', 'aria-label': 'What a tap does' }, ways.map(w => w.el));
  const tools = large('tools', 'Tools'), shape = large('shape', 'Shape'), hand = large('hand', 'Material');
  const row = h('div.build-thumbs-row', null, tools.el, shape.el, hand.el, pair), line = h('div.build-thumbs-line'), low = h('div.build-thumbs-low', null, line, row);
  const tiles = h('div.build-tray-tiles'), title = h('b'), tray = h('div.build-tray.takes-clicks', { hidden: true, role: 'group' }, title, tiles, button('.build-tray-close', 'Close', () => close(), icon('x'), h('span', null, 'Close')));
  slide(top); slide(row);
  tray.addEventListener('pointerdown', () => { slid = false; }, true);          // another finger, and nothing in a tray ever turns the view: Close must not wait for the last glide

  // ── trays ───────────────────────────────────────────────────────────────
  const tile = (label, sign, run, { pressed, stays, cls = '' } = {}) => h(`button.build-tile${cls}`, { type: 'button', tabindex: '-1', 'aria-label': label, 'aria-pressed': pressed ?? null, onclick(e) { e.currentTarget.blur(); if (!stays) close(); run(); if (stays) fill(); } }, sign, h('span', null, label));
  const image = url => h('img', { alt: '', draggable: 'false', src: url });
  const iconOf = s => (s.kind === 'prop' ? app.props.icon(s.id) : app.voxels.icon(app.reg.blocks.get(s.id).num, s.shape ?? 0));

  const TRAYS = {
    hand: ['Material', () => {
      const styles = core.styles();
      return [
        ...core.slots().map((s, i) => tile(s ? (s.kind === 'prop' ? app.reg.props : app.reg.blocks).get(s.id).title : 'Empty', s ? image(iconOf({ ...s, shape: styles[i].shape })) : icon('square-dashed'), () => { core.setWay('main'); if (s) core.setSlot(i); else { core.setSlot(i); bus.emit('build:shelf', {}); } }, { pressed: i === core.slot, cls: core.lent(i) ? '.is-lent' : '' })),
        tile('One like that', icon('pipette'), () => core.setWay('pick')), tile('Shelf', icon('library-big'), () => bus.emit('build:shelf', {})),
      ];
    }],
    shape: ['Shape', () => {
      const def = core.block();
      return [
        ...Array.from({ length: 8 }, (_, i) => tile(cap(core.shapeNameOf(i)), def ? image(app.voxels.icon(def.num, i)) : icon('box'), () => { core.setWay('main'); core.setStyle({ shape: i }); }, { pressed: i === core.shape })),
        tile(core.turn ? `Turn, ${core.turn * 90}°` : 'Turn', icon('rotate-cw'), () => core.setStyle({ turn: core.turn + 1 }), { stays: true }), tile('Upside down', icon('arrow-down-up'), () => core.setStyle({ tip: !core.tip }), { stays: true, pressed: core.tip }),
      ];
    }],
    tools: ['Tools', () => core.tools().filter(t => !t.hidden).map(t => tile(t.title, icon(t.icon), () => take(t), { pressed: t === core.tool() }))],
  };
  function take(t) {
    core.setTool(t.id);
    if (core.tool() === t) try { t.press?.(); } catch (err) { app.log.error(`press() of the build tool "${t.id}" failed`, err); }
  }

  function fill() {
    if (!TRAYS[open]) return;
    title.textContent = TRAYS[open][0];
    tiles.replaceChildren(...TRAYS[open][1]());
  }
  function show(id) {
    if (open) close();
    open = id;
    app.audio.play('ui:open', { volume: 0.6 });
    const its = id === 'shape' ? PLATES[core.tool()?.id] : null;
    if (its) lend(its); else fill();
    tray.hidden = false;
    tray.setAttribute('aria-label', title.textContent);
    root.classList.add('build-tray-open');
    draw();
  }
  /** The plate of a tool stands in its own place on a large screen. Here it is borrowed for as long as the tray is open. */
  function lend([id, name]) {
    const home = root.querySelector(`[data-hud="${id}"]`), el = home?.firstElementChild;
    if (!el) return;
    plate = { el, home };
    title.textContent = name;
    tiles.replaceChildren(el);
  }
  function close() {
    if (!open) return;
    open = null;
    if (plate) { plate.home.append(plate.el); plate = null; }
    tray.hidden = true;
    tiles.replaceChildren();
    root.classList.remove('build-tray-open');
    draw();
  }
  tiles.addEventListener('click', e => { if (e.target.closest?.('.build-sel-do')) queueMicrotask(close); });
  fingers.outside = () => { if (!open) return false; close(); return true; };

  // ── what stands on them ─────────────────────────────────────────────────
  function face(b, { word, url = null, sign = null, name = word }) {
    src(b.img, url);
    if (b.sign.dataset.icon !== (sign ?? '')) { b.sign.dataset.icon = sign ?? ''; b.sign.replaceChildren(...(sign ? [icon(sign)] : [])); }
    if (b.word.textContent !== word) b.word.textContent = word;
    b.el.setAttribute('aria-label', name);
    b.el.setAttribute('aria-expanded', open === b.id);
  }
  function draw() {
    if (!on) return;
    const tool = core.tool(), picked = core.selected(), its = PLATES[tool?.id], words = fingers.held ? null : fingers.ways(tool);
    undo.disabled = !(core.history.undos > 0); redo.disabled = !(core.history.redos > 0);
    if (tool) face(tools, { word: tool.hidden ? 'Tools' : tool.title, sign: tool.icon, name: `Tools: ${tool.title}` });
    const block = core.block(), shaped = tool?.takes === 'block' && !its;
    shape.el.hidden = its ? !(its[2]?.(core) ?? true) : !shaped;
    if (its) face(shape, { word: its[1], sign: 'sliders-horizontal' }); else if (block) { const word = cap(core.shapeName()); face(shape, { word, url: app.voxels.icon(block.num, core.shape), name: `Shape: ${word}` }); }
    if (picked) face(hand, { word: picked.def.title, url: iconOf({ ...picked, shape: core.shape }), name: `Material: ${picked.def.title}` }); else face(hand, { word: 'Material', sign: 'library-big' });
    if (words) ways.forEach(({ el, way }, i) => { if (el.textContent !== words[i]) el.textContent = words[i]; });
    if (!fingers.held) {
      pair.hidden = !words;
      if (!words && core.way === 'alt') { core.setWay('main'); return; }          // its other half is gone, for example after "Roughen", and nobody could switch back. This draws again
    }
    pair.classList.toggle('is-choice', !!tool?.glass?.once);
    for (const { el, way } of ways) el.setAttribute('aria-pressed', core.way === way);
    root.classList.toggle('build-turns', !!tool?.glass?.turns);
    if (its?.[2] && open === 'shape' && !its[2](core)) close();
    core.strip.refresh();
    const now = `${core.way} ${fingers.held}`;
    if (now !== said) { said = now; low.dataset.way = core.way; }
  }

  // ── phone or not ────────────────────────────────────────────────────────
  /** The line with the choices belongs to the bar. On a phone it hangs here, and the bar stays away. */
  function device() {
    const now = core.active && core.glass;
    if (now === on) return;
    on = now;
    root.classList.toggle('build-glass', on);
    if (on) line.append(core.strip.el); else { close(); core.strip.home(); }
  }
  let lifted = '';
  /** What hangs in the lower places of the screen stays above all this. */
  function lift() {
    if (!on) return;
    const px = `${Math.round(low.offsetHeight)}px`;
    if (px !== lifted) root.style.setProperty('--build-low', lifted = px);
  }

  ui.hud({ id: 'build.thumbs', slot: 'bottom', order: 60, modes: ['build'], mount(el) { el.append(top, low, tray); const size = new ResizeObserver(lift); size.observe(low); return () => size.disconnect(); } });
  bus.on('build:mode', ({ active }) => { if (!active) close(); device(); draw(); });
  bus.on('build:tool', ({ tool, old }) => { if (tool !== old && !tool?.hidden) close(); draw(); });
  for (const evt of ['build:tools', 'build:slots', 'build:style', 'build:selection', 'build:history', 'build:way']) bus.on(evt, draw);
  bus.on('panel:open', close);
  bus.on('world:leave', close, { order: -20 });
  engine.onUpdate(() => { if (core.active && ++frames % ASK === 0) { device(); if (on) draw(); } }, 701);
}
