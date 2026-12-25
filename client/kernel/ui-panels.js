// Panels: one in the centre, one on the left, one on the right. Centre panels stack: opening a second from inside the first
// puts the first aside, and Escape or the back arrow brings it back exactly as it was. A key press starts afresh.
import { h, icon, focusables, isTyping, safeMount, safeOff, trapTab } from './ui-dom.js';

const MIN_CENTRE = 30;         // rem a centre panel needs beside open side panels, otherwise those close

export function createPanels(app, layer, hooks) {
  const recs = new Map();      // id -> record of every registered panel
  const centre = [];           // open centre panels, the last one is visible
  const sides = { left: null, right: null };
  const order = [];            // visible panels, oldest first: Escape closes from the end
  const unbound = new Set();   // panels with a key registered before app.input existed
  const cells = { left: h('div.panel-cell.is-left'), center: h('div.panel-cell.is-center'), right: h('div.panel-cell.is-right') };
  const scrim = h('div.scrim', { onclick: () => { if (centre.length && mayClose(centre.at(-1))) closeRec(centre.at(-1)); } });
  layer.append(scrim, h('div.panel-grid', null, cells.left, cells.center, cells.right));
  const sizes = new ResizeObserver(layout);
  let queued = false;

  const sideOf = rec => rec.d.side ?? 'center';
  const roots = () => [sides.left, centre.at(-1), sides.right].filter(Boolean).map(rec => rec.el);
  /** A panel with before() may keep people from closing it by key, cross, Escape or a click beside it, for example to ask first. Code that closes it is obeyed. */
  function mayClose(rec) { try { return rec.d.before?.() !== false; } catch (err) { app._report(rec.owner, err, `before of "${rec.d.id}"`); return true; } }
  const visible = rec => rec.el !== null && (sideOf(rec) !== 'center' || centre.at(-1) === rec);

  function build(rec) {
    const { d } = rec, side = sideOf(rec), titleId = `panel-${d.id.replace(/[^\w-]/g, '-')}-title`;
    rec.back = h('button.ghost.square.small.panel-back', { hidden: true, onclick: () => { if (mayClose(rec)) closeRec(rec); }, 'aria-label': 'Back' }, icon('arrow-left'));
    rec.body = h('div.panel-body');
    rec.el = h('section.panel', { class: `size-${d.size ?? 'md'} side-${side}`, id: `panel-${d.id.replace(/[^\w-]/g, '-')}`, role: 'dialog', 'aria-labelledby': titleId, tabindex: '-1' },
      h('header.panel-head', null, rec.back, d.icon ? icon(d.icon, 22) : null, h('h2', { id: titleId }, d.title), h('div.panel-tools'),
        h('button.ghost.square.small.panel-close', { onclick: () => closeAllLike(rec), 'aria-label': `Close ${d.title}`, title: 'Close' }, icon('x'))),
      rec.body);
    rec.el.addEventListener('focusin', () => raise(rec));
    if (d.bare) rec.el.classList.add('is-bare');
  }

  function mount(rec, data) {
    rec.off = safeMount(app, `The panel "${rec.d.id}"`, rec.d.mount, rec.body, data);
  }
  function unmount(rec) {
    safeOff(app, `The panel "${rec.d.id}"`, rec.off);
    rec.off = null;
    rec.body.replaceChildren();
  }

  /** The close cross ends the whole stack of centre panels, the back arrow only one step. */
  function closeAllLike(rec) { if (!mayClose(rec)) return; if (sideOf(rec) === 'center') closeCentre(); else closeRec(rec); }
  function closeCentre() { while (centre.length) closeRec(centre.at(-1), true); settle(); }

  function raise(rec) {
    const i = order.indexOf(rec);
    if (i >= 0 && i < order.length - 1) { order.splice(i, 1); order.push(rec); }
  }

  function openRec(rec, data, fresh = false) {
    if (data instanceof Event) data = undefined;          // onclick: panel.open
    const side = sideOf(rec);
    if (rec.el) {
      while (side === 'center' && centre.at(-1) !== rec) closeRec(centre.at(-1), true);
      if (data !== undefined) { unmount(rec); mount(rec, data); }
      settle();
      focusInto(rec);
      return;
    }
    const from = document.activeElement;
    if (side === 'center') {
      if (fresh) while (centre.length) closeRec(centre.at(-1), true);
      else if (centre.length) { const under = centre.at(-1); under.focus = under.el.contains(from) ? from : null; under.el.hidden = true; drop(under); }
    } else {
      if (sides[side]) closeRec(sides[side], true);
    }
    build(rec);
    rec.from = from;
    if (side === 'center') centre.push(rec); else sides[side] = rec;
    cells[side].append(rec.el);
    order.push(rec);
    sizes.observe(rec.el);
    mount(rec, data);
    if (rec.el === null) return;                          // mount closed the panel again
    settle(side !== 'center');
    if (visible(rec)) focusInto(rec);
    app.bus.emit('panel:open', { id: rec.d.id });
  }

  function drop(rec) { const i = order.indexOf(rec); if (i >= 0) order.splice(i, 1); }

  function closeRec(rec, quiet = false) {
    if (!rec?.el) return;
    const el = rec.el, hadFocus = el.contains(document.activeElement), side = sideOf(rec), wasTop = visible(rec);
    if (side === 'center') centre.splice(centre.indexOf(rec), 1); else sides[side] = null;
    drop(rec);
    unmount(rec);
    sizes.unobserve(el);
    el.remove();
    rec.el = rec.body = rec.back = null;
    if (!quiet) {
      const under = side === 'center' && wasTop ? centre.at(-1) : null;
      settle();
      if (under) { if (under.focus?.isConnected) under.focus.focus(); else focusInto(under); }
      else if (hadFocus) {
        const next = order.at(-1);
        if (rec.from?.isConnected && rec.from !== document.body && rec.from.checkVisibility()) rec.from.focus();
        else if (next) focusInto(next);
        else document.activeElement?.blur?.();
      }
    }
    app.bus.emit('panel:close', { id: rec.d.id });
  }

  /** Shows what should be visible after a change, and tells the rest of the interface once per change. */
  function settle(sideWins = false) {
    const top = centre.at(-1);
    for (const rec of centre) {
      rec.el.hidden = rec !== top;
      rec.back.hidden = rec !== top || centre.length < 2;
    }
    if (top && !order.includes(top)) order.push(top);
    layer.classList.toggle('has-centre', centre.length > 0);
    if (top && (sides.left || sides.right)) {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      if (top.d.size === 'full' || cells.center.clientWidth < MIN_CENTRE * rem) {
        if (sideWins) { closeCentre(); return; }
        for (const s of ['left', 'right']) if (sides[s]) closeRec(sides[s], true);
      }
    }
    layout();
    hooks.changed();
  }

  function layout() {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      hooks.inset(sides.left?.el?.offsetWidth ?? 0, sides.right?.el?.offsetWidth ?? 0);
    });
  }

  /** An element marked data-autofocus comes first; otherwise the panel itself, so that nothing is chosen by accident. */
  function focusInto(rec) {
    const want = rec.el.querySelector('[data-autofocus], [autofocus]') ?? (hooks.padInUse() ? focusables(rec.body)[0] : null);
    (want ?? rec.el).focus({ preventScroll: true });
  }

  function toggleRec(rec) {
    if (visible(rec)) { closeAllLike(rec); return; }
    if (rec.d.when && !rec.d.when()) return;
    if (sideOf(rec) === 'center' && centre.length && !mayClose(centre.at(-1))) return;
    openRec(rec, undefined, true);
  }

  function bindKey(rec) {
    const { d } = rec;
    if (!d.key) return;
    if (!app.input) { unbound.add(rec); return; }
    app.input.action(`panel.${d.id}`, {
      label: d.menu?.label ?? d.title, group: 'Panels', keys: [d.key], allowInUi: true,
      // An F key writes nothing, so it may close its own panel even from a line of text in there.
      when: () => (!isTyping() || (/^F\d+$/.test(d.key) && visible(rec) && rec.el.contains(document.activeElement))) && !hooks.blocked() && (rec.el !== null || !d.when || d.when()),
    }, { down: () => toggleRec(rec) });
  }

  function panel(d) {
    if (!d?.id || !d.title || typeof d.mount !== 'function') throw new Error('ui.panel needs id, title and mount');
    if (recs.has(d.id)) throw new Error(`The panel "${d.id}" is already registered`);
    const rec = { d, owner: app.owner ?? 'kernel', el: null, body: null, back: null, off: null, from: null, focus: null };
    recs.set(d.id, rec);
    bindKey(rec);
    return {
      open: data => openRec(rec, data),
      close: () => closeRec(rec),
      toggle: () => { if (visible(rec)) closeRec(rec); else openRec(rec); },
      get isOpen() { return rec.el !== null; },
    };
  }

  return {
    panel,
    bindKeys() { for (const rec of unbound) bindKey(rec); unbound.clear(); },
    /** Panels that want a line in the Esc menu and may be opened now. */
    menuEntries: () => [...recs.values()].filter(r => r.d.menu && (!r.d.when || r.d.when()))
      .map(r => ({ id: r.d.id, label: r.d.menu.label, icon: r.d.icon, order: r.d.menu.order ?? 0, group: r.d.menu.group ?? 'play', action: r.d.key ? `panel.${r.d.id}` : null, run: () => { if (sideOf(r) !== 'center') closeCentre(); openRec(r); } }))
      .sort((a, b) => a.order - b.order),
    list: () => [...recs.values()].map(r => ({ id: r.d.id, title: r.d.title, size: r.d.size ?? 'md', side: sideOf(r), owner: r.owner, usable: !r.d.when || !!r.d.when(), open: data => openRec(r, data), close: () => closeRec(r) })),
    /** The words that open the panel behind the action 'panel.<id>' in the menu, or '' when it has no line there. */
    menuLabel: action => (action.startsWith('panel.') && recs.get(action.slice(6))?.d.menu?.label) || '',
    any: () => order.length > 0,
    /** What can be reached now, from left to right. */
    roots,
    closeTop() { const rec = order.at(-1); if (!rec) return false; if (mayClose(rec)) closeRec(rec); return true; },
    closeAll() { for (const s of ['left', 'right']) if (sides[s]) closeRec(sides[s], true); while (centre.length) closeRec(centre.at(-1), true); settle(); document.activeElement?.blur?.(); },
    tab(e) { trapTab(e, roots()); },
  };
}
