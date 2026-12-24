// The heads-up display: nine places that cannot overlap, because the browser lays them out as three columns that share the height.
// Built in here: coins, the marquee of the world you are in, connection trouble, and the crosshair.
// --hud-tr on #ui is the height of the place at the top right in px: whatever hangs below it, such as the toasts, begins there.
import { h, icon, fmt, safeMount, safeOff } from './ui-dom.js';

const SLOTS = ['top-left', 'left', 'bottom-left', 'top', 'center', 'bottom', 'top-right', 'right', 'bottom-right'];
const NOT_IN = new Set(['title', 'travel']);          // a part without its own list of modes stays away from these
const BULBS = 9;
const NARROW = '(max-width: 760px)';                  // the same limit as in ui.css

export function createHud(app, layer) {
  const slots = {}, parts = new Map();
  let mode = 'title';
  const column = (name, ...ids) => h(`div.hud-col.hud-${name}`, null, ids.map(id => (slots[id] = h(`div.hud-slot.at-${id}`))));
  layer.append(column('left', 'top-left', 'left', 'bottom-left'), column('mid', 'top', 'center', 'bottom'), column('right', 'top-right', 'right', 'bottom-right'));

  const root = layer.closest('#ui') ?? layer;
  let height = -1;
  new ResizeObserver(([e]) => {
    const px = Math.ceil(e.contentRect.height);
    if (px !== height) root.style.setProperty('--hud-tr', `${height = px}px`);
  }).observe(slots['top-right']);

  function apply(p) {
    p.el.hidden = !p.on || !(p.modes ? p.modes.includes(mode) : !NOT_IN.has(mode));
  }

  function hud(d) {
    if (!d?.id || typeof d.mount !== 'function') throw new Error('ui.hud needs id, slot and mount');
    if (!SLOTS.includes(d.slot)) throw new Error(`ui.hud: there is no slot "${d.slot}"`);
    if (parts.has(d.id)) throw new Error(`The HUD part "${d.id}" is already registered`);
    const p = { el: h('div.hud-part', { data: { hud: d.id } }), order: d.order ?? 0, modes: d.modes ?? null, on: true, off: null };
    parts.set(d.id, p);
    const slot = slots[d.slot], after = [...slot.children].find(el => Number(el.dataset.order) > p.order);
    p.el.dataset.order = p.order;
    slot.insertBefore(p.el, after ?? null);
    apply(p);
    p.off = safeMount(app, `The HUD part "${d.id}"`, d.mount, p.el);
    return {
      show(on) { p.on = Boolean(on); apply(p); },
      remove() {
        if (parts.get(d.id) !== p) return;
        parts.delete(d.id);
        safeOff(app, `The HUD part "${d.id}"`, p.off);
        p.el.remove();
      },
    };
  }

  return { hud, setMode(next) { mode = next; for (const p of parts.values()) apply(p); } };
}

/** Counts up or down to a new number instead of jumping, so a payment can be seen. */
function roll(el, from, to, calm) {
  if (calm || Math.abs(to - from) < 2) { el.textContent = fmt(to); return () => {}; }
  const t0 = performance.now(), ms = Math.min(900, 300 + Math.abs(to - from) * 4);
  let id = 0;
  const step = now => {
    const k = Math.min(1, (now - t0) / ms);
    el.textContent = fmt(from + (to - from) * (1 - (1 - k) ** 3));
    if (k < 1) id = requestAnimationFrame(step);
  };
  id = requestAnimationFrame(step);
  return () => cancelAnimationFrame(id);
}

export function addStatus(app, hud, isCalm) {
  hud({
    id: 'ui.world', slot: 'top-left', order: -100,
    mount(el) {
      const name = h('span.world-name'), by = h('span.world-by'), bulbs = h('i.bulbs', { 'aria-hidden': 'true' });
      const box = h('div.world-sign', { hidden: true }, name, bulbs, by);
      el.append(box);
      // A phone has no room to the side, but some below: a long name goes on in the next line instead of ending in dots.
      const narrow = matchMedia(NARROW), fit = () => { name.style.whiteSpace = narrow.matches ? 'normal' : ''; name.style.overflowWrap = narrow.matches ? 'anywhere' : ''; };
      narrow.addEventListener('change', fit);
      fit();
      const off = app.store.on('world', world => {
        box.hidden = !world;
        if (!world) return;
        const lit = Math.max(1, Math.round((world.system ? 1 : world.glow ?? 0) * BULBS));
        name.textContent = world.name;
        by.textContent = world.ownerName && !world.system ? `by ${world.ownerName}` : '';
        by.hidden = !by.textContent;
        bulbs.style.setProperty('--lit', `${lit / BULBS * 100}%`);
      }, true);
      return () => { off(); narrow.removeEventListener('change', fit); };
    },
  });

  hud({
    id: 'ui.coins', slot: 'top-right', order: -100,
    mount(el) {
      const amount = h('span'), change = h('span.coin-change.num', { 'aria-hidden': 'true' });
      const box = h('div.coin-box', { role: 'img', hidden: true }, change, h('span.coins', null, amount));
      el.append(box);
      let shown = null, stop = () => {}, timer = 0;
      return app.store.on('coins', coins => {
        box.hidden = !Number.isFinite(coins);
        if (box.hidden) return;
        const old = shown ?? coins;
        shown = coins;
        stop();
        stop = roll(amount, old, coins, isCalm());
        box.setAttribute('aria-label', `${fmt(coins)} coins`);
        if (old === coins) return;
        change.textContent = `${coins > old ? '+' : '−'}${fmt(Math.abs(coins - old))}`;
        box.classList.remove('is-up', 'is-down');
        void box.offsetWidth;
        box.classList.add(coins > old ? 'is-up' : 'is-down');
        clearTimeout(timer);
        timer = setTimeout(() => box.classList.remove('is-up', 'is-down'), 1800);
      }, true);
    },
  });

  hud({
    id: 'ui.line', slot: 'top', order: -100, modes: null,
    mount(el) {
      const text = h('span'), box = h('div.line-trouble', { role: 'status', hidden: true }, icon('unplug'), text);
      el.append(box);
      let timer = 0;
      const lost = app.bus.on('net:lost', () => {
        clearTimeout(timer);
        if (app.tryUse('net')) return;                   // modules/net tells it better, with what happens to the blocks
        timer = setTimeout(() => {                       // a blink of the line is nobody's business
          text.textContent = 'Connection lost. Your place is kept while we reconnect.';
          box.className = 'line-trouble';
          box.hidden = false;
        }, 700);
      });
      const back = app.bus.on('net:back', () => {
        clearTimeout(timer);
        if (box.hidden) return;
        text.textContent = 'Back online.';
        box.className = 'line-trouble is-back';
        timer = setTimeout(() => { box.hidden = true; }, 1800);
      });
      return () => { lost(); back(); clearTimeout(timer); };
    },
  });
}

export function createCrosshair(app, layer) {
  const el = h('div.crosshair', { 'aria-hidden': 'true' });
  layer.append(el);
  app.settings.define('ui.crosshair', {
    label: 'Crosshair', group: 'Interface', type: 'choice', default: 'dot',
    options: [{ value: 'dot', label: 'Dot' }, { value: 'cross', label: 'Cross' }, { value: 'ring', label: 'Ring' }, { value: 'none', label: 'None' }],
  });
  app.settings.on('ui.crosshair', kind => { el.dataset.kind = kind; }, true);
  return el;
}
