// The shelf: everything that can be put down, to look through and to search. Its elements are made once and stay, so it opens at once.
//   click        into the slot in the hand            once more, or Enter in the search     take it and go on building, as a click into the world does
//   1 to 9       into that slot, while pointing       drag                                  onto any slot of the bar
import { createIndex, find, isCalled } from '../../shared/search.js';
import { nameOf } from './keep.js';
import { createPictures } from './pictures.js';
import { shapeIcon, shapeTitle } from './shapes.js';

const KINDS = [{ id: 'block', title: 'Blocks' }, { id: 'prop', title: 'Things' }];
const DRAG = 7, DRAG_TOUCH = 12;       // pixels until a press becomes a drag
const IDEAS = { block: ['brick', 'wood', 'glow', 'teal', 'glass', 'grass'], prop: ['lamp', 'seat', 'sign', 'tree', 'door'] };
const NUMBER = /^(?:Digit|Numpad)([1-9])$/;
const metres = v => (v < 10 ? Number(v.toFixed(1)) : Math.round(v));

export function createShelf(app, core, keep, looks) {
  const { ui, bus, reg, input } = app, { h, icon } = ui;
  const list = h('div.build-shelf-list', { tabindex: '-1' }), pictures = createPictures(app, list), tiles = new Map(), entries = new WeakMap();
  let index = null, kind = 'block', category = null, results = [], pointed = null, drag = null, dragged = false, scroll = 0, stale = true;

  // ── tiles ─────────────────────────────────────────────────────────────
  /** place: 'fav' and 'recent' show the same block a second time, so they need tiles of their own. */
  function tileOf(place, r) {
    const key = `${place} ${nameOf(r)}`;
    let tile = tiles.get(key);
    if (!tile) {
      const img = h('img', { alt: '', draggable: 'false' });
      tile = h('div.build-shelf-tile', { class: r.kind === 'prop' ? 'is-thing' : null }, h('button.build-shelf-take', { 'aria-keyshortcuts': 'Shift+Enter' }, img, h('span', null, r.def.title)),
        h('button.build-shelf-star', { tabindex: '-1', title: 'Favourite', 'aria-label': `Favourite: ${r.def.title}` }, icon('star', 14)), h('i.build-shelf-in'));
      tiles.set(key, tile);
      pictures.add(img, r.kind, r.def);
    }
    entries.set(tile, r);
    return tile;
  }
  /** Marks favourites and what already lies in the bar. */
  function mark() {
    const where = new Map();
    core.slots().forEach((s, i) => { if (s) where.set(nameOf(s), where.has(nameOf(s)) ? where.get(nameOf(s)) : i); });
    const now = core.selected();
    for (const tile of tiles.values()) {
      const r = entries.get(tile), i = where.get(nameOf(r)), here = !!now && now.kind === r.kind && now.id === r.id, slot = here ? core.slot : i, text = slot === undefined ? '' : String(slot + 1);
      if (tile.lastChild.textContent !== text) tile.lastChild.textContent = text;
      tile.classList.toggle('is-held', here);
      tile.classList.toggle('is-favourite', keep.isFavourite(r));
    }
    slots.forEach((el, i) => {
      const s = core.slots()[i], def = s && (s.kind === 'prop' ? reg.props : reg.blocks).get(s.id), img = el.firstChild;
      el.setAttribute('aria-pressed', i === core.slot);
      el.setAttribute('aria-label', `Slot ${i + 1}: ${def?.title ?? 'empty'}`);
      img.hidden = !def;
      if (def && narrow.matches) img.src = s.kind === 'prop' ? app.props.icon(s.id) : app.voxels.icon(def.num, core.styles()[i].shape);
    });
    say();
  }

  // ── what is shown ─────────────────────────────────────────────────────
  const search = h('input', { type: 'search', placeholder: 'A name, a colour, a use', 'aria-label': 'Find a block or a thing', autocomplete: 'off', spellcheck: 'false', maxlength: 60, oninput: () => { category = null; ask(); } });
  const clear = h('button.ghost.square.small.build-shelf-clear', { 'aria-label': 'Clear the search', title: 'Clear', hidden: true, onclick() { search.value = ''; ask(); search.focus(); } }, icon('x', 16));
  const tabs = KINDS.map(k => ({ ...k, count: h('span.num') })).map(t => ({ ...t, el: h('button', { role: 'tab', onclick: () => { if (kind !== t.id) { kind = t.id; category = null; draw(true); } } }, t.title, t.count) }));
  const shapes = Array.from({ length: 8 }, (_, i) => h('button', { title: shapeTitle(i), 'aria-label': `Shape: ${shapeTitle(i)}`, onclick: () => core.setStyle({ shape: i }) }, shapeIcon(h, i)));
  const shapeRow = h('div.build-shelf-shapes', { role: 'group', 'aria-label': 'Shape' }, shapes), chips = h('div.build-shelf-chips', { role: 'group', 'aria-label': 'Category' });
  const footTitle = h('b'), footText = h('span'), foot = h('div.build-shelf-foot', null, footTitle, footText);
  const narrow = matchMedia('(max-width: 760px)');
  const slots = Array.from({ length: 9 }, (_, i) => h('button', { onclick: () => core.setSlot(i) }, h('img', { alt: '', draggable: 'false' })));
  const root = h('div.build-shelf', null,
    h('div.build-shelf-top', null, h('div.search', null, icon('search'), search, clear), h('div.tabs', { role: 'tablist' }, tabs.map(t => t.el)), shapeRow, chips), list, foot, h('div.build-shelf-slots', { role: 'group', 'aria-label': 'Slots' }, slots));

  function ask() {
    index ??= createIndex([...reg.blocks.all().map(def => ({ kind: 'block', def })), ...reg.props.all().map(def => ({ kind: 'prop', def }))]);
    results = find(index, search.value);
    clear.hidden = !search.value;
    // It is on the other side of the shelf: nothing here answers, or only there something is called exactly that.
    const asked = search.value.trim(), called = side => results.some(r => r.kind === side && isCalled(r.def, asked));
    if (asked && results.length && (!results.some(r => r.kind === kind) || (isCalled(results[0].def, asked) && !called(kind)))) kind = results[0].kind;
    draw(true);
  }

  const section = (title, place, all) => h('section', null, title ? h('h3', null, title) : null, h('div.build-shelf-grid', null, all.map(r => tileOf(place, r))));

  function draw(up = false) {
    const asked = search.value.trim() !== '', mine = results.filter(r => r.kind === kind), groups = new Map();
    for (const r of mine) { const c = r.def.category ?? 'Other'; if (!groups.has(c)) groups.set(c, []); groups.get(c).push(r); }
    if (category && !groups.has(category)) category = null;
    for (const t of tabs) { t.el.setAttribute('aria-selected', t.id === kind); t.count.textContent = results.reduce((n, r) => n + (r.kind === t.id ? 1 : 0), 0); }
    shapeRow.hidden = kind !== 'block';
    const chip = (name, title) => h('button.chip', { 'aria-pressed': category === name, onclick: () => { category = category === name ? null : name; draw(true); } }, title);
    chips.replaceChildren(...(groups.size > 1 ? [chip(null, 'All'), ...[...groups.keys()].map(c => chip(c, c))] : []));

    const again = (place, title, all) => {
      const known = all.filter(e => e.kind === kind).map(e => ({ kind: e.kind, id: e.id, def: (kind === 'prop' ? reg.props : reg.blocks).get(e.id), shape: null }));
      return known.length ? [section(title, place, known)] : [];
    };
    if (!mine.length) list.replaceChildren(nothing());
    else if (category) list.replaceChildren(section(null, 'all', groups.get(category)));
    else if (asked) list.replaceChildren(section(null, 'all', mine));
    else list.replaceChildren(...again('fav', 'Favourites', keep.favourites), ...again('recent', 'Used last', keep.recent), ...[...groups].map(([c, all]) => section(c, 'all', all)));
    if (up) list.scrollTop = 0;
    stale = false;
    point(null);
    mark();
  }

  function nothing() {
    return h('div.empty', null, icon('search-x'), h('p', null, `Nothing on the shelf is called “${search.value.trim()}”. Try a colour, a material or a use.`),
      h('div.row.wrap.gap-s', { style: { justifyContent: 'center' } }, IDEAS[kind].map(word => h('button.chip', { onclick: () => { search.value = word; ask(); } }, word))));
  }

  /** The line at the bottom: what is pointed at, or how the shelf works. */
  function about({ kind: k, def: d }) {
    const out = [d.category];
    if (k === 'prop') { out.push(`${metres(d.size?.[0] ?? 1)} × ${metres(d.size?.[2] ?? 1)} m, ${metres(d.size?.[1] ?? 1)} m high`); if (d.mount === 'wall') out.push('hangs on a wall'); if (d.fields?.length) out.push('can be changed'); }
    if (d.light) out.push('lights its surroundings'); else if (d.glow > 0) out.push('glows');
    if (k === 'block') for (const [is, text] of [[d.liquid, 'liquid'], [d.climb, 'can be climbed'], [d.bounce, 'bounces'], [d.slip, 'slippery'], [d.push, 'moves whoever stands on it'], [d.hurt, 'hurts'], [d.solid === false && !d.liquid, 'can be walked through']]) if (is) out.push(text);
    return out.join(' · ');
  }
  function say() {
    const r = pointed && entries.get(pointed), touch = input.device === 'touch';
    const now = r && core.selected(), held = !!now && now.kind === r.kind && now.id === r.id;
    footTitle.textContent = r ? (held ? `${r.def.title}, in slot ${core.slot + 1}` : r.def.title) : `Into slot ${core.slot + 1}`;
    footText.textContent = held ? 'Choose it once more and build with it.' : r ? about(r) : touch ? 'Tap a picture to put it there.' : input.device === 'pad' ? 'Choose a picture to put it there.' : 'Click a picture. Point and press a number for another slot, or drag it there.';
  }
  function point(tile) { if (tile === pointed) return; pointed = tile; say(); }

  function restyle() { shapes.forEach((el, i) => el.setAttribute('aria-pressed', i === core.shape)); }

  // ── taking ────────────────────────────────────────────────────────────
  function put(r, i = core.slot) {
    if (!r || !core.putSlot(i, { kind: r.kind, id: r.id }, r.shape === null || r.shape === undefined ? null : { shape: r.shape })) return false;
    if (r.kind === 'prop') looks.delete(r.id);                           // from the shelf everything comes as new
    return true;
  }
  const tileAt = e => e.target.closest?.('.build-shelf-tile') ?? null;
  function favourite(tile) { const on = keep.toggle(entries.get(tile)); app.audio.play(on ? 'ui:confirm' : 'ui:click', { volume: 0.7 }); }

  list.addEventListener('click', e => {
    const tile = tileAt(e);
    if (!tile || dragged) { dragged = false; return; }
    if (e.target.closest('.build-shelf-star') || e.shiftKey) { favourite(tile); return; }
    const r = entries.get(tile), now = core.selected();
    if (core.glass || (now?.kind === r.kind && now.id === r.id)) { put(r); panel.close(); } else put(r);          // what is in the hand already is taken along; on a phone the shelf covers the world
  });
  list.addEventListener('pointerover', e => { if (e.pointerType !== 'touch' && !drag?.on) point(tileAt(e)); });
  list.addEventListener('pointerleave', () => { if (!drag) point(null); });
  list.addEventListener('focusin', e => point(tileAt(e)));
  list.addEventListener('ui:pad', e => { const tile = tileAt(e); if (tile && e.detail.button === 'Y') { e.preventDefault(); favourite(tile); } });

  // ── dragging ──────────────────────────────────────────────────────────
  /** The slot under a point of the window: of the bar (see place/bar.js), or of the row that a narrow window gets here. */
  function slotAt(x, y) {
    const el = document.elementFromPoint(x, y)?.closest('.build-slot, .build-shelf-slots > button');
    return el ? { el, i: [...el.parentElement.children].indexOf(el) } : null;
  }
  function over(el) { if (drag.over === el) return; drag.over?.classList.remove('is-target'); drag.over = el; el?.classList.add('is-target'); }
  function dragEnd(drop, e) {
    if (!drag) return;
    const { on, copy, tile } = drag, at = drop && on ? slotAt(e.clientX, e.clientY) : null;
    over(null);
    copy?.remove();
    drag = null;
    for (const [evt, fn] of MOVES) window.removeEventListener(evt, fn);
    if (!on) return;
    root.classList.remove('is-dragging');
    if (at && put(entries.get(tile), at.i)) app.audio.play('ui:confirm');
    setTimeout(() => { dragged = false; });                                // the click that follows a release does not count
  }
  const MOVES = [
    ['pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.on) {
        if (Math.hypot(dx, dy) < (e.pointerType === 'touch' ? DRAG_TOUCH : DRAG)) return;
        const img = drag.tile.querySelector('img');
        drag.on = dragged = true;
        drag.copy = h('img.build-shelf-copy', { src: img.src, alt: '', class: img.closest('.is-thing') ? 'is-thing' : null });
        ui.root.append(drag.copy);
        root.classList.add('is-dragging');
      }
      drag.copy.style.transform = `translate(${e.clientX}px,${e.clientY}px) translate(-50%,-50%)`;
      over(slotAt(e.clientX, e.clientY)?.el ?? null);
    }],
    ['pointerup', e => { if (e.pointerId === drag?.id) dragEnd(true, e); }],
    ['pointercancel', e => { if (e.pointerId === drag?.id) dragEnd(false); }],
    ['blur', () => dragEnd(false)],
  ];
  list.addEventListener('pointerdown', e => {
    dragged = false;
    const tile = tileAt(e);
    if (e.button !== 0 || !tile || e.target.closest('.build-shelf-star') || drag) return;
    drag = { tile, id: e.pointerId, x: e.clientX, y: e.clientY, on: false, copy: null, over: null };
    for (const [evt, fn] of MOVES) window.addEventListener(evt, fn);
  });

  // ── keys while it is open ─────────────────────────────────────────────
  const opens = e => input.actions().find(a => a.id === 'panel.build.shelf')?.keys.includes(e.code);
  function onKey(e) {
    const el = document.activeElement, mine = root.contains(el), typing = el === search;
    if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing || (!mine && el !== document.body && !el?.matches('#panel-build-shelf, .build-cabinet *'))) return;
    const used = () => { e.preventDefault(); e.stopPropagation(); }, number = NUMBER.exec(e.code);
    if (number && !e.shiftKey && (pointed || !typing)) {
      used();
      if (e.repeat) return;
      const i = Number(number[1]) - 1;
      if (!pointed) core.setSlot(i); else if (put(entries.get(pointed), i)) app.audio.play('ui:confirm');
    } else if (typing && !search.value && !e.shiftKey && opens(e)) {       // the search has the focus from the start, but the key that opened the shelf also closes it
      used();
      if (!e.repeat) panel.close();
    } else if (typing && e.key === 'Enter') {
      used();
      const first = results.find(r => r.kind === kind && (!category || r.def.category === category));
      if (search.value.trim() && put(first)) { app.audio.play('ui:confirm'); panel.close(); }
    } else if (typing && e.key === 'ArrowDown') {
      const first = list.querySelector('.build-shelf-take');
      if (first) { used(); first.focus({ focusVisible: true }); }
    } else if (!typing && /^[a-z]$/i.test(e.key) && !opens(e)) { search.focus(); search.select(); }       // the letter itself then lands in the search
  }

  const panel = ui.panel({
    id: 'build.shelf', title: 'The shelf', icon: 'library-big', side: 'right', size: 'md', key: 'KeyQ', when: () => core.active,
    mount(el) {
      const held = core.selected()?.kind ?? core.tool()?.takes ?? kind, fresh = search.value !== '' || stale || kind !== held;
      if (core.tool()?.takes) kind = core.tool().takes; else kind = held;
      el.append(root);
      if (input.device === 'touch') search.removeAttribute('data-autofocus'); else search.setAttribute('data-autofocus', '');
      if (fresh) { search.value = ''; category = null; if (!index || results.length !== index.list.length) ask(); else draw(true); } else { list.scrollTop = scroll; mark(); }
      restyle();
      pictures.resume();
      window.addEventListener('keydown', onKey, true);
      const world = app.engine.canvas, back = () => panel.close();         // whoever clicks into the world wants to go on there
      world.addEventListener('click', back);
      const offs = [bus.on('build:slots', () => { mark(); restyle(); }), bus.on('build:style', () => { restyle(); if (narrow.matches) mark(); }), keep.watch(what => { if (what === 'favourites') { stale = true; mark(); } })];
      return () => {
        scroll = list.scrollTop;
        dragEnd(false);
        point(null);
        pictures.stop();
        window.removeEventListener('keydown', onKey, true);
        world.removeEventListener('click', back);
        offs.forEach(off => off());
      };
    },
  });

  keep.watch(() => { stale = true; });                                     // rows of favourites and of what was used are drawn when it opens again
  bus.on('build:shelf', () => { if (core.active || panel.isOpen) panel.toggle(); });
  bus.on('build:mode', ({ active }) => { if (!active) panel.close(); });
  return { panel, put };
}
