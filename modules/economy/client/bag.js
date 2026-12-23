// W11.1: the bag, key I. On the left everything you own as pictures, on the right one thing from all sides, its story, and what you can do with it.
// The page is kept, not drawn anew: when something changes, only the tiles that changed are replaced, so the choice, the scroll position and
// the focus stay where they are.
import { KINDS, POCKET, RARITIES, tradable } from '../shared/rules.js';
import { createMoney } from './bag-money.js';
import { createPocket } from './pocket.js';

const NARROW = '(max-width: 760px)';             // the same limit as in ui.css: here the two halves become two pages
const MONEY = '~money', ALL = '~all';
const LOOK_EVERY = 250;                          // ms between two looks at a waiting time while the bag is open
const SORTS = [['new', 'Newest'], ['rare', 'Rarity'], ['name', 'Name']];

// ── what to show, without a page ──────────────────────────────────────────
/** The kinds somebody owns, in the order of KINDS: [{ kind, count }]. */
export function kindsOf(stacks, defOf) {
  const n = new Map();
  for (const s of stacks) { const kind = defOf(s.item)?.kind; if (kind) n.set(kind, (n.get(kind) ?? 0) + 1); }
  return Object.keys(KINDS).filter(kind => n.has(kind)).map(kind => ({ kind, count: n.get(kind) }));
}

/** Stacks arrive from the server with the oldest first. */
export function arrange(stacks, defOf, { tab = ALL, search = '', sort = 'new' } = {}) {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean), rank = s => RARITIES.indexOf(defOf(s.item)?.rarity), title = s => defOf(s.item)?.title ?? '';
  const out = stacks.filter(s => {
    const def = defOf(s.item);
    if (tab !== ALL && def?.kind !== tab) return false;
    if (!words.length) return true;
    const text = `${title(s)} ${def?.blurb ?? ''} ${KINDS[def?.kind] ?? ''} ${def?.rarity ?? ''} ${Number.isInteger(s.meta?.no) ? `no. ${s.meta.no}` : ''}`.toLowerCase();
    return words.every(w => text.includes(w));
  }).reverse();
  const byName = (a, b) => title(a).localeCompare(title(b)) || (a.meta?.no ?? 0) - (b.meta?.no ?? 0);
  if (sort === 'name') out.sort(byName);
  if (sort === 'rare') out.sort((a, b) => rank(b) - rank(a) || byName(a, b));
  return out;
}

// ── the shelf: tiles that keep their place ────────────────────────────────
/** A grid of stacks in an element, also used by the show case. pick(stack) is called when one is chosen. */
export function createShelf(eco, el, pick, markOf = s => (s.equipped === POCKET ? 'hand' : s.equipped ? 'shirt' : null)) {
  const { cards } = eco, tiles = new Map();      // stack id -> { el, face, stack }
  let chosen = null;

  function set(id) {
    chosen = id;
    for (const [key, t] of tiles) t.el.setAttribute('aria-pressed', String(key === id));
  }
  function update(stacks) {
    const here = new Set(stacks.map(s => s.id)), top = el.scrollTop, had = [...tiles].find(([, t]) => t.el === document.activeElement);
    const order = [...el.children];
    for (const [id, t] of tiles) if (!here.has(id)) { t.el.remove(); tiles.delete(id); }
    stacks.forEach((stack, i) => {
      const mark = markOf(stack), face = JSON.stringify([stack.qty, stack.meta, mark]), old = tiles.get(stack.id);
      let t = old;
      if (old?.face === face) old.stack = stack;
      else {
        t = { face, stack, el: cards.tile({ ...stack, on: stack.id === chosen, mark, onclick: () => pick(tiles.get(stack.id)?.stack ?? stack) }) };
        old?.el.replaceWith(t.el);
        tiles.set(stack.id, t);
      }
      if (el.children[i] !== t.el) el.insertBefore(t.el, el.children[i] ?? null);
    });
    el.scrollTop = top;
    if (!had) return;                            // the tile with the focus was drawn anew, moved, or is gone: then its neighbour gets it
    const now = tiles.get(had[0])?.el ?? el.children[Math.min(order.indexOf(had[1].el), el.children.length - 1)];
    if (now && now !== document.activeElement) now.focus({ preventScroll: true });
  }
  return { update, set, focus: id => (tiles.get(id)?.el ?? el.firstElementChild)?.focus(), reveal: id => tiles.get(id)?.el.scrollIntoView({ block: 'nearest' }) };
}

// ── sounds ────────────────────────────────────────────────────────────────
function defineSounds(audio) {
  const ping = (ctx, out, at, f, gain, long, type = 'sine') => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0005, at + long);
    o.connect(g).connect(out);
    o.start(at); o.stop(at + long + 0.02);
  };
  const brush = (ctx, out, at, from, to, gain, long) => {
    const n = Math.ceil(ctx.sampleRate * long), buffer = ctx.createBuffer(1, n, ctx.sampleRate), d = buffer.getChannelData(0), src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / n) ** 2;
    src.buffer = buffer; f.type = 'bandpass'; f.Q.value = 0.8; g.gain.value = gain;
    f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + long);
    src.connect(f).connect(g).connect(out);
    src.start(at);
  };
  // cloth, then something small that falls to the bottom of it
  audio.define('economy:pocket', { bus: 'ui', volume: 0.5, seconds: 0.45, make(ctx, out, at) { brush(ctx, out, at, 700, 2400, 0.55, 0.16); ping(ctx, out, at + 0.13, 1174, 0.16, 0.14, 'triangle'); ping(ctx, out, at + 0.17, 2637, 0.06, 0.12); } });
  audio.define('economy:unpocket', { bus: 'ui', volume: 0.45, seconds: 0.35, make(ctx, out, at) { brush(ctx, out, at, 2300, 800, 0.5, 0.18); } });
  audio.define('economy:ready', { bus: 'ui', volume: 0.3, seconds: 0.4, make(ctx, out, at) { ping(ctx, out, at, 880, 0.22, 0.16, 'triangle'); ping(ctx, out, at + 0.07, 1174.7, 0.2, 0.3, 'triangle'); } });
}

// ── the panel ─────────────────────────────────────────────────────────────
export function create(eco) {
  const { app, cards, pictures, use } = eco, { h, icon } = app.ui, { defOf } = cards;
  const view = { tab: ALL, sort: 'new', search: '', picked: null };              // stays while the bag is closed
  const money = createMoney(eco);
  defineSounds(app.audio);

  // ── one thing, large ────────────────────────────────────────────────────
  /** What can be done with a stack: [{ id, label, icon, primary, run }], the most likely first. */
  function deeds(stack, act) {
    const def = defOf(stack.item), out = [];
    if (!def) return out;
    if (def.slot === POCKET) {
      const inside = stack.equipped === POCKET, wait = use.waiting(stack);
      const pocket = { id: 'pocket', label: inside ? 'Take out' : 'Put in pocket', icon: inside ? 'undo-2' : 'hand', run: () => act.equip(stack, 'economy:pocket') };
      const now = { id: 'use', label: wait > 0 ? `Ready in ${Math.ceil(wait / 1000)} s` : 'Use now', icon: wait > 0 ? 'hourglass' : 'sparkles', off: wait > 0, run: () => act.use(stack) };
      out.push(...(inside ? [now, pocket] : [pocket, now]));
    } else if (def.slot) {
      const wear = def.kind === 'wearable', on = !!stack.equipped;
      out.push({ id: 'wear', label: wear ? (on ? 'Take off' : 'Wear') : on ? 'Put away' : 'Carry', icon: on ? 'undo-2' : wear ? 'shirt' : 'hand', run: () => act.equip(stack, 'economy:pocket') });
    }
    if (tradable(def) && typeof eco.board?.offer === 'function') out.push({ id: 'sell', label: 'Sell on the board', icon: 'tag', run: () => eco.board.offer(stack) });
    if (out.length) out[0].primary = true;
    return out;
  }
  function noteOf(stack) {
    const def = defOf(stack.item);
    if (stack.equipped === POCKET) return [h('kbd', null, app.input.glyph('economy.use')), 'uses it while you walk around.'];
    if (def?.kind === 'material') return ['A part. Workbenches turn parts into something new.'];
    if (def && !tradable(def)) return ['This one stays with you: it cannot change hands.'];
    return [];
  }

  /** The right half. show(stack) draws a new thing, or only what changed when it is the same one as before. */
  function createSide(el, act, back) {
    let shown = null, table = null, faces = '', pieces = null;

    function drop() { table?.stop(); table = null; shown = null; faces = ''; pieces = null; }
    function doings(stack) {
      const list = deeds(stack, act), face = JSON.stringify([list.map(d => [d.id, d.label, d.off]), stack.equipped]);
      if (face === faces) return;
      faces = face;
      const { actions, note } = pieces, focus = actions.contains(document.activeElement) ? document.activeElement.dataset.act : null;
      actions.replaceChildren(...list.map(d => h('button', { class: d.primary ? 'primary' : '', data: { act: d.id }, 'aria-disabled': d.off ? 'true' : null, onclick: () => { if (!d.off) d.run(); } }, icon(d.icon, 18), d.label)));
      actions.hidden = !list.length;
      note.replaceChildren(...noteOf(stack));
      note.hidden = !note.childNodes.length;
      if (focus) ([...actions.children].find(b => b.dataset.act === focus) ?? actions.firstElementChild)?.focus({ preventScroll: true });
    }
    function show(stack) {
      if (!stack) { drop(); el.replaceChildren(); return; }
      const meta = JSON.stringify(stack.meta);
      if (shown?.id !== stack.id || shown.meta !== meta) {
        drop();
        shown = { id: stack.id, meta };
        table = pictures.turntable(stack.item, { size: 224, meta: stack.meta });
        const extra = defOf(stack.item)?.kind === 'artifact' && Number.isInteger(stack.meta?.no) ? eco.artifacts?.about?.(stack.item, stack.meta.no) : null;
        pieces = { have: h('p.sub'), note: h('p.economy-bag-note'), actions: h('div.economy-bag-deeds') };
        el.replaceChildren(h('button.ghost.small.economy-bag-back', { onclick: back }, icon('arrow-left', 18), 'All things'),
          h('div.economy-bag-story', { tabindex: '-1' }, h('div.economy-bag-stage', { data: { rarity: defOf(stack.item)?.rarity ?? 'common' } }, table.el), cards.about({ item: stack.item, meta: stack.meta }), pieces.have, extra),
          h('div.economy-bag-foot', null, pieces.note, pieces.actions));
      }
      pieces.have.textContent = stack.qty > 1 ? `You have ${stack.qty}.` : '';
      pieces.have.hidden = stack.qty < 2;
      doings(stack);
    }
    return { show, drop, tick: stack => { if (stack && pieces) doings(stack); } };
  }

  // ── the whole page ──────────────────────────────────────────────────────
  function mount(el, data) {
    const narrow = matchMedia(NARROW), items = () => app.store.get('items', []);
    const tabs = h('div.tabs.economy-bag-tabs', { role: 'tablist', 'aria-label': 'What to show' });
    const count = h('span.sub.num.economy-bag-count', { role: 'status' });
    const search = h('input', { type: 'search', placeholder: 'Search your things', 'aria-label': 'Search your things', maxlength: 40, value: view.search, oninput() { view.search = search.value; draw(); } });
    const sorts = h('div.seg', { role: 'group', 'aria-label': 'Order' }, SORTS.map(([id, label]) => h('button', { 'aria-pressed': String(view.sort === id), onclick(e) {
      view.sort = id;
      for (const b of sorts.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
      shelfEl.scrollTop = 0;
      draw();
    } }, label)));
    const shelfEl = h('div.economy-tiles.economy-bag-shelf', { role: 'group', 'aria-label': 'Your things' }), nothing = h('div.economy-bag-nothing', { hidden: true }), sideEl = h('aside.economy-bag-side', { 'aria-label': 'The chosen thing' });
    const things = h('div.economy-bag-things', null, h('div.economy-bag-left', null, h('div.economy-bag-bar', null, h('label.search', null, icon('search'), search), sorts, count), shelfEl, nothing), sideEl);
    const purse = h('div.economy-bag-purse', { hidden: true }), root = h('div.economy-bag', null, tabs, things, purse);
    let list = [], busy = false, spell = 0, tabFace = '', closeMoney = null;

    const act = {
      async equip(stack, sound) {
        if (busy) return;
        busy = true;
        const { slot } = defOf(stack.item), out = !!stack.equipped;
        try {
          await (out ? use.unequip(slot) : use.equip(stack.id));
          app.audio.play(out ? 'economy:unpocket' : sound);
          if (!out && slot === POCKET) app.tryUse('shell')?.hint?.('economy.pocket', '[[economy.use]] uses what is in your pocket.', { keys: ['economy.use'] });
        } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); } finally { busy = false; }
      },
      /** The bag closes first: what a thing does happens out there. */
      use(stack) { panel.close(); use.use(stack); },
    };
    const shelf = createShelf(eco, shelfEl, stack => choose(stack.id, true));
    const side = createSide(sideEl, act, () => { root.classList.remove('is-detail'); shelf.focus(view.picked); });

    function choose(id, byHand = false) {
      view.picked = id;
      shelf.set(id);
      side.show(list.find(s => s.id === id) ?? null);
      if (byHand && narrow.matches) { root.classList.add('is-detail'); sideEl.querySelector('.economy-bag-back')?.focus(); }
    }

    function drawTabs() {
      const all = items(), entries = [{ id: ALL, label: 'Everything', n: all.length }, ...kindsOf(all, defOf).map(k => ({ id: k.kind, label: KINDS[k.kind], n: k.count })), { id: MONEY, label: 'Coins', n: null }];
      if (!entries.some(e => e.id === view.tab)) view.tab = ALL;                 // the last thing of this kind is gone
      const face = JSON.stringify([entries, view.tab]);
      if (face === tabFace) return;
      tabFace = face;
      const focus = tabs.contains(document.activeElement) ? document.activeElement.dataset.tab : null;
      tabs.replaceChildren(...entries.map(e => h('button', { role: 'tab', 'aria-selected': String(e.id === view.tab), data: { tab: e.id }, onclick: () => turnTo(e.id) }, e.id === MONEY ? icon('coins', 18) : null, e.label, e.n === null ? null : h('span.economy-bag-n.num', null, e.n))));
      if (focus) ([...tabs.children].find(b => b.dataset.tab === focus) ?? tabs.firstElementChild).focus({ preventScroll: true });
    }
    function turnTo(tab) {
      if (view.tab === tab) return;
      view.tab = tab;
      root.classList.remove('is-detail');
      shelfEl.scrollTop = 0;
      draw();
    }

    function draw() {
      drawTabs();
      const onMoney = view.tab === MONEY;
      things.hidden = onMoney;
      purse.hidden = !onMoney;
      if (onMoney) { side.show(null); closeMoney ??= money.mount(purse); return; }
      closeMoney?.();
      closeMoney = null;

      const all = items(), at = list.findIndex(s => s.id === view.picked);
      list = arrange(all, defOf, view);
      const bare = !all.length;
      root.classList.toggle('is-bare', bare);
      shelfEl.hidden = !list.length;
      nothing.hidden = !!list.length;
      count.textContent = view.search && list.length ? `${list.length} found` : '';
      if (bare) nothing.replaceChildren(cards.empty('backpack', 'Nothing in here yet. Parts lie beside the paths of many worlds, and the market in Overglass sells the rest.'));
      else if (!list.length) nothing.replaceChildren(cards.empty('search-x', `Nothing you own fits "${view.search}".`, h('button', { onclick() { view.search = search.value = ''; draw(); search.focus(); } }, 'Show everything')));
      shelf.update(list);
      if (!list.some(s => s.id === view.picked)) {                               // used up, sold, or not in this list: the one that took its place
        view.picked = list[Math.min(Math.max(0, at), list.length - 1)]?.id ?? null;
        const lost = root.classList.contains('is-detail') && !list.length;
        if (lost) root.classList.remove('is-detail');
      }
      choose(view.picked);
    }

    if (data?.stack) {
      const stack = items().find(s => s.id === data.stack);
      if (stack) { Object.assign(view, { picked: stack.id, tab: ALL, search: '' }); search.value = ''; if (narrow.matches) root.classList.add('is-detail'); }
    } else if (view.tab === MONEY) view.tab = ALL;
    el.replaceChildren(root);
    el.classList.add('economy-bag-body');
    const off = app.store.on('items', draw, true);
    if (data?.stack) shelf.reveal(view.picked);
    spell = setInterval(() => side.tick(list.find(s => s.id === view.picked)), LOOK_EVERY);
    return () => { off(); clearInterval(spell); closeMoney?.(); side.drop(); };
  }

  const panel = app.ui.panel({ id: 'economy.bag', title: 'Bag', icon: 'backpack', size: 'lg', key: 'KeyI', menu: { label: 'Bag', order: 20 }, when: () => app.store.get('mode') !== 'title', mount });
  let pocket = null;
  try { pocket = createPocket(eco); } catch (err) { app.log.error('the pocket could not be sewn in', err); }        // the bag works without it
  return { open: stackId => panel.open(typeof stackId === 'string' ? { stack: stackId } : undefined), pocket };
}
