// The closet: what you own, place by place, and everything else you may try on in front of the mirror before you pay.
import { tile } from '../parts.js';
import { SLOTS } from '../../shared/closet.js';
import { forSale } from '../../shared/mirror.js';

const PICTURE = 160, KINDS = new Set(['wearable', 'gear']);
const RANK = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4, unique: 5 };
export const BODY = { robot: 'A robot', astronaut: 'A star diver', golem: 'A golem', lantern: 'A paper lantern' };
/** Where the camera of the stage looks for each place on the body. */
export const VIEW_OF = { hat: 'hat', face: 'face', neck: 'neck', top: 'top', outer: 'outer', hands: 'hands', bottom: 'bottom', shoes: 'shoes', back: 'back', held: 'held' };

/** room: see createRoom in index.js. */
export function createCloset(app, parts, room) {
  const { h, icon } = app.ui, el = h('div.avatars-mirror-plain'), tiles = new Map(), waiting = new Map();
  const list = h('div.avatars-mirror-sections'), bar = h('div.avatars-mirror-detail'), chips = h('div.avatars-mirror-groups', { role: 'tablist', 'aria-label': 'Place on the body' });
  let slot = null, chosen = null, bench = null, buying = false;

  const seen = new IntersectionObserver(all => { for (const e of all) if (e.isIntersecting) { waiting.get(e.target)?.(); waiting.delete(e.target); seen.unobserve(e.target); } }, { rootMargin: '200px' });
  const rarity = def => `var(--${def.rarity in RANK ? def.rarity : 'common'})`;
  const fits = def => app.avatars.fits(room.look(), def.id);

  // ── tiles ───────────────────────────────────────────────────────────────
  /** One tile per owned thing or kind of thing. They are kept, so a purchase does not make all pictures blink. */
  function tileFor(def, stack) {
    const shown = stack ? room.colorsOf(stack) : { c: def.data.colors, f: null }, key = `${stack?.id ?? def.id}|${shown.c.join()}|${shown.f}`;
    let t = tiles.get(key);
    if (!t) {
      let go;
      const visible = new Promise(done => { go = done; });
      const sub = h('span');
      t = { def, stack, sub, el: tile(app, { label: def.title, sub, tone: rarity(def), load: () => visible.then(() => parts.portraits.picture(def.id, PICTURE, shown)), onclick: () => pick(def, t.stack) }) };
      t.el.querySelector('.avatars-tile-pic').append(h('span.avatars-mirror-noface', { 'aria-hidden': 'true' }, icon(def.icon ?? 'shirt', 30)));
      waiting.set(t.el, go);
      seen.observe(t.el);
      tiles.set(key, t);
    }
    t.stack = stack;
    return t;
  }

  function mark() {
    for (const t of tiles.values()) {
      const on = room.entry(t.def.slot), mine = !!on && (t.stack ? on.stack?.id === t.stack.id : !on.stack && on.def.id === t.def.id);
      t.el.setAttribute('aria-pressed', String(mine));
      t.el.classList.toggle('is-odd', !fits(t.def));
      if (t.stack) t.sub.replaceChildren(mine ? 'Wearing' : '');
      else t.sub.replaceChildren(mine ? 'Trying on' : forSale(t.def) ? h('span.coins', null, String(t.def.price)) : 'Not for sale');
    }
  }

  function pick(def, stack) {
    const on = room.entry(def.slot), same = !!on && (stack ? on.stack?.id === stack.id : !on.stack && on.def.id === def.id);
    chosen = { def, id: stack?.id ?? null };
    if (same) room.wear(def.slot, null, { focus: VIEW_OF[def.slot] });
    else room.wear(def.slot, { item: def.id, stack: stack?.id ?? null }, { focus: VIEW_OF[def.slot], react: VIEW_OF[def.slot] });
  }

  // ── the line at the bottom: what was touched last ───────────────────────
  function detail() {
    const def = chosen?.def, stack = def && (room.stacks().find(s => s.id === chosen.id) ?? (chosen.id ? null : room.stacks().find(s => s.item === def.id)));
    if (!def) { bar.replaceChildren(h('p.sub', null, 'Pick anything. What is not yours yet can be tried on, and trying costs nothing.')); return; }
    const on = room.entry(def.slot), worn = !!on && on.def.id === def.id && (!stack || on.stack?.id === stack.id), coins = app.store.get('coins', 0) ?? 0, short = def.price - coins;
    const odd = fits(def) ? null : `${BODY[room.look().kind] ?? 'This body'} cannot wear this. It stays in the closet until you choose another body.`;
    const toggle = () => { if (worn) room.wear(def.slot, null, { focus: VIEW_OF[def.slot] }); else room.wear(def.slot, { item: def.id, stack: stack?.id ?? null }, { focus: VIEW_OF[def.slot], react: VIEW_OF[def.slot] }); };
    const say = odd ?? (stack ? null : !forSale(def) ? 'This is found or earned somewhere out there, never sold.' : short > 0 ? `You need ${short} more coin${short === 1 ? '' : 's'} for this. Trying it on is free.` : null);
    bar.replaceChildren(
      h('div.grow', null, h('div.row.gap-s', null, h('strong.avatars-mirror-name', null, def.title), h('span.badge', { class: `is-${def.rarity}`, style: { '--tone': 'transparent', '--tone-text': rarity(def) } }, def.rarity)), h('p.sub', null, say ?? def.blurb ?? '')),
      h('div.row.gap-s', null,
        stack || worn ? h('button', { 'data-act': 'wear', onclick: toggle }, worn ? 'Take off' : 'Put on') : h('button', { 'data-act': 'wear', onclick: toggle }, 'Try on'),
        stack ? h('button.primary', { 'data-act': 'dye', onclick: () => dye(stack) }, icon('paint-bucket', 18), 'Dye')
          : forSale(def) ? h('button.primary', { 'data-act': 'buy', disabled: buying, onclick: () => buy(def) }, 'Buy for ', h('span.coins.avatars-mirror-price', null, String(def.price))) : null));
  }

  async function buy(def) {
    if (buying) return;
    buying = true;
    detail();
    try {
      const stack = await room.buy(def);
      chosen = { def, id: stack.id };
      app.audio.play('avatars:mirror-coins');
      app.ui.toast(`Yours now: ${def.title}.`, { kind: 'good' });
    } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); }
    buying = false;
    if (el.isConnected) { detail(); (bar.querySelector('[data-act=dye]') ?? bar.querySelector('button'))?.focus(); }
  }

  // ── the dye bench ───────────────────────────────────────────────────────
  function dye(stack) {
    const def = room.defOf(stack.item), box = h('div.avatars-mirror-bench'), before = room.entry(def.slot);
    if (before?.stack?.id !== stack.id) room.wear(def.slot, { item: def.id, stack: stack.id }, { focus: VIEW_OF[def.slot] });        // colours are chosen on the body, not on a tile
    room.focus(VIEW_OF[def.slot]);
    const off = parts.dyes.panel(box, {
      stack,
      onPreview: d => room.preview(def.slot, d ? { id: def.id, c: d.c, f: d.f ?? null } : null),
      onDone: () => { room.preview(def.slot, null); close(); },
    });
    bench = { off, slot: def.slot };
    el.classList.add('is-bench');
    el.replaceChildren(h('div.row.avatars-mirror-benchhead', null, h('button.square', { 'aria-label': 'Back to the closet', 'data-act': 'back', onclick: close }, icon('arrow-left')), h('div', null, h('strong.avatars-mirror-name', null, `Dye: ${def.title}`), h('p.sub', null, 'You see it on yourself before you decide.'))), box);
    el.querySelector('[data-act=back]').focus();
  }
  function close() {
    if (!bench) return false;
    const { off, slot: place } = bench;
    bench = null;
    if (typeof off === 'function') off();
    room.preview(place, null);
    el.classList.remove('is-bench');
    el.replaceChildren(chips, list, bar);
    build();                                         // the tile gets its new colours; while dyeing the lists stood still
    update();
    (bar.querySelector('[data-act=dye]') ?? chips.firstElementChild)?.focus();
    return true;
  }

  // ── the lists ───────────────────────────────────────────────────────────
  function build() {
    const stacks = room.stacks(), have = new Set(stacks.map(s => s.item)), here = def => !slot || def.slot === slot;
    const mine = stacks.map(s => ({ s, def: room.defOf(s.item) })).filter(x => here(x.def)).sort((a, b) => SLOTS.findIndex(p => p.id === a.def.slot) - SLOTS.findIndex(p => p.id === b.def.slot));
    const rest = app.reg.items.where(d => room.defOf(d.id) && KINDS.has(d.kind) && !have.has(d.id) && here(d) && !d.data.starter && !!app.avatars.pieceOf(d.id))
      .sort((a, b) => forSale(b) - forSale(a) || a.price - b.price || RANK[a.rarity] - RANK[b.rarity] || a.title.localeCompare(b.title));
    const grid = (label, found) => h('div.avatars-tiles', { role: 'group', 'aria-label': label }, found);
    const title = (text, n) => h('h3.avatars-mirror-label', null, text, h('span.dim', null, String(n)));
    list.replaceChildren(
      h('section', null, title('Yours', mine.length), mine.length ? grid('Yours', mine.map(x => tileFor(x.def, x.s).el)) : h('p.sub', null, 'You own nothing for this place yet.')),
      rest.length ? h('section', null, title('Try on', rest.length), grid('Not yours yet', rest.map(d => tileFor(d, null).el))) : '');
    for (const [key, t] of tiles) if (t.stack ? !stacks.some(s => s.id === t.stack.id) : have.has(t.def.id)) { waiting.delete(t.el); seen.unobserve(t.el); tiles.delete(key); }
  }
  function choose(next) {
    slot = next;
    for (const b of chips.children) { const on = b.dataset.slot === (slot ?? ''); b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-selected', String(on)); }
    build();
    mark();
    list.scrollTop = 0;
    room.focus(slot ? VIEW_OF[slot] : 'full');
  }
  function update() { if (bench) return; mark(); detail(); }

  for (const s of [{ id: '', title: 'All' }, ...SLOTS]) chips.append(h('button.chip', { role: 'tab', 'data-slot': s.id, onclick: () => choose(s.id || null) }, s.title));
  el.append(chips, list, bar);
  choose(null);
  detail();
  return {
    el, update,
    /** Something was bought, sold, dyed or given. */
    items() {
      if (bench) return;
      const at = document.activeElement;
      build();
      update();
      if (at?.isConnected && at !== document.activeElement) at.focus({ preventScroll: true });
    },
    view: () => (slot ? VIEW_OF[slot] : 'full'),
    /** Escape leaves the dye bench first. */
    back: close,
    off() { if (bench) { const b = bench; bench = null; if (typeof b.off === 'function') b.off(); room.preview(b.slot, null); } seen.disconnect(); waiting.clear(); tiles.clear(); el.remove(); },
  };
}
