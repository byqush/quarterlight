// W11.4: the swap board as a panel: what others can spare, a form to hang something up, your own slips, and the receipt after an absence.
// Three pages share one frame; each page is a function that fills an element and returns { off, refresh }.
import { BOARD, EARN_HOW, KINDS, OFFERS, PRICE_MAX, TELL, boardFee, tradable } from '../shared/rules.js';
import { PAGE } from '../shared/props-board.js';
import { createRest, fmt, land } from './cards.js';
import { soundsOf } from './synth.js';
import { createBoardModel } from './models/board.js';

const SEARCH_MS = 220, NEWS_MS = 150;            // after the last letter; after the last change by somebody else
const RECEIPT_LOOK = 600;                        // ms between two looks whether the player has time for the receipt
const SORTS = [['new', 'Newest first'], ['cheap', 'Lowest price first'], ['dear', 'Highest price first']];

/** 'just now', '5 minutes ago', '3 days ago'. */
export function ago(ms) {
  const min = Math.floor(ms / 60000);
  if (min < 1) return 'just now';
  const [n, word] = min < 60 ? [min, 'minute'] : min < 1440 ? [Math.floor(min / 60), 'hour'] : [Math.floor(min / 1440), 'day'];
  return `${n} ${word}${n > 1 ? 's' : ''} ago`;
}
/** The price of one piece, with one digit after the point when it does not come out even. */
const share = (price, qty) => (price / qty).toLocaleString('en-US', { maximumFractionDigits: 1 });
/** What was really paid for one piece in the last 30 days, in a sentence. */
export function worthText(worth) {
  if (!worth) return 'Nobody has sold one in the last 30 days.';
  const { sold, low, high, average } = worth;
  return `${sold === 1 ? 'One was' : `${fmt(sold)} were`} sold in the last 30 days, ${low === high ? `for ${fmt(low)}${sold === 1 ? '' : ' each'}` : `for ${fmt(low)} to ${fmt(high)} each, ${fmt(average)} on average`}.`;
}

function defineSounds(audio) {
  const def = soundsOf(audio, 'ui');
  // a slip of paper, and the pin that goes into the cork
  def('slip', { volume: 0.5, seconds: 0.5 }, k => { k.noise({ f: 2600, to: 4800, gain: 0.6, a: 0.07, d: 0.15 }); k.tone({ f: 190, gain: 0.5, d: 0.09, t: 0.22, type: 'triangle' }); k.noise({ f: 1500, to: 900, gain: 0.4, d: 0.04, t: 0.22 }); });
  def('unslip', { volume: 0.45, seconds: 0.4 }, k => k.noise({ f: 4200, to: 1800, gain: 0.6, a: 0.1, d: 0.2 }));
  // a drawer that springs open, and its bell
  def('board-till', { volume: 0.55, seconds: 1.2 }, k => {
    k.tone({ f: 150, gain: 0.5, d: 0.08, type: 'triangle' }); k.noise({ f: 700, to: 2200, gain: 0.45, a: 0.04, d: 0.09, t: 0.02 });
    for (const [f, gain] of [[2349, 0.3], [3520, 0.14], [5919, 0.06]]) k.tone({ f, gain, d: 0.95, t: 0.12 });
  });
}

export function create(eco) {
  const { app, cards, pictures } = eco, { h, icon } = app.ui, { defOf } = cards;
  const view = { search: '', kind: '', sort: 'new' };                        // stays while the panel is closed
  let draft = null;                              // { stack, qty, price, touched }: what stands in the form of a new offer. It outlives every drawing and the panel too: the way to a password leads elsewhere
  const narrow = matchMedia('(max-width: 760px)');                           // there the chosen offer covers the list
  const ask = (verb, data) => app.net.request(`economy.${verb}`, data);
  const items = () => app.store.get('items', []);
  const named = (item, qty) => `${qty > 1 ? `${fmt(qty)} × ` : ''}${cards.title(item)}`;
  defineSounds(app.audio);

  /** Leads a guest to a password. The accounts module has a page for it; without it one question is enough. */
  async function keepName() {
    const you = app.tryUse('accounts')?.you;
    if (you) { you('account'); return; }
    let note = 'With a password this name and everything you own are yours. You can come back from any browser.';
    for (;;) {
      const answer = await app.ui.dialog({
        title: `Keep the name ${app.store.get('me').name}`, body: note, fields: [{ key: 'password', label: 'Password, at least 8 characters', type: 'password', autocomplete: 'new-password', max: 200 }],
        actions: [{ id: 'cancel', label: 'Cancel' }, { id: 'ok', label: 'Save password', primary: true }],
      });
      if (answer?.action !== 'ok') return;
      try { app.store.set('me', (await app.http.post('/api/claim', { password: answer.values.password })).me); app.ui.toast('The name is yours now.', { kind: 'good' }); return; } catch (err) { note = err.message; }
    }
  }
  /** Why somebody cannot deal yet, and what to do about it. */
  const notice = text => h('div.economy-notice', { role: 'note' }, icon(app.store.get('me')?.guest ? 'key-round' : 'coins', 20), h('div.grow', null, h('p', null, text), /coins earned/.test(text) ? h('p.sub', null, EARN_HOW) : null), app.store.get('me')?.guest && /password/i.test(text) ? h('button.small', { onclick: keepName }, 'Add a password') : null);

  // ── page one: what hangs there ──────────────────────────────────────────
  function browse(el) {
    const tiles = new Map(), side = h('aside.economy-board-side', { 'aria-label': 'The chosen offer' });
    let from = 0, run = 0, timer = 0, list = [], more = false, pay = null, picked = null, table = null, busy = false, dead = false, parts = null, shown = false;
    const rest = createRest(() => foot());       // shown: an offer has been under the big button already, so another one that comes by itself lets it rest

    const search = h('input', { type: 'search', placeholder: 'Search the board', 'aria-label': 'Search the board', maxlength: 40, value: view.search, oninput() { view.search = search.value; later(SEARCH_MS, true); } });
    const kind = h('select', { 'aria-label': 'Kind', value: view.kind, onchange() { view.kind = kind.value; load(true); } }, h('option', { value: '' }, 'Everything'), Object.entries(KINDS).filter(([id]) => id !== 'present').map(([id, label]) => h('option', { value: id }, label)));
    const sort = h('select', { 'aria-label': 'Order', value: view.sort, onchange() { view.sort = sort.value; load(true); } }, SORTS.map(([id, label]) => h('option', { value: id }, label)));
    const grid = h('div.economy-tiles.economy-board-grid', { role: 'group', 'aria-label': 'Offers' }), nothing = h('div.economy-board-nothing', { hidden: true });
    const back = h('button.small', { onclick: () => turn(-PAGE) }, icon('chevron-left', 18), 'Back'), on = h('button.small', { onclick: () => turn(PAGE) }, 'More', icon('chevron-right', 18)), where = h('span.sub.num', { role: 'status' });
    const pager = h('div.economy-board-pager', null, back, where, on);
    const root = h('div.economy-board-browse', null, h('div.economy-board-left', null, h('div.economy-board-bar', null, h('label.search', null, icon('search'), search), kind, sort), grid, nothing, pager), side);
    el.replaceChildren(root);

    function later(ms, fresh = false) { clearTimeout(timer); timer = setTimeout(load, ms, fresh); }
    function turn(by) { from = Math.max(0, from + by); grid.scrollTop = 0; load(); }

    async function load(fresh = false) {
      clearTimeout(timer);
      if (fresh) { from = 0; grid.scrollTop = 0; }
      const mine = ++run;
      try {
        const answer = await ask('offers', { search: view.search.trim(), ...(view.kind && { kind: view.kind }), sort: view.sort, from });
        if (dead || mine !== run) return;
        if (!answer.offers.length && from) { from = Math.max(0, from - PAGE); load(); return; }      // the last page was bought empty
        ({ offers: list, more, pay } = answer);
        if (fresh && picked && !list.some(o => o.id === picked.id)) drop();         // another search, another choice
        draw();
      } catch (err) {
        if (dead || mine !== run) return;
        list = []; more = false;
        draw(cards.empty('unplug', err.message, h('button', { onclick: () => load() }, 'Try again')));
      }
    }

    function draw(trouble = null) {
      const focus = [...tiles].find(([, t]) => t === document.activeElement)?.[0], at = [...grid.children].indexOf(document.activeElement), here = new Set(list.map(o => o.id));
      for (const [id, t] of tiles) if (!here.has(id)) { t.remove(); tiles.delete(id); }
      list.forEach((o, i) => {
        let t = tiles.get(o.id);
        if (!t) tiles.set(o.id, t = cards.tile({ item: o.item, qty: o.qty, meta: o.meta, price: o.price, sub: o.mine ? 'Yours' : `from ${o.seller.name}`, mark: o.mine ? 'user-round' : null, onclick: () => pick(o, true) }));
        t.setAttribute('aria-pressed', String(o.id === picked?.id));
        if (grid.children[i] !== t) grid.insertBefore(t, grid.children[i] ?? null);
      });
      if (focus) land(tiles.get(focus), grid.children[Math.min(at, grid.children.length - 1)], el.closest('.panel'));
      grid.hidden = !list.length;
      nothing.hidden = !!list.length;
      const filtered = view.search.trim() || view.kind;
      if (!list.length) nothing.replaceChildren(trouble ?? (filtered
        ? cards.empty('search-x', 'Nothing like that hangs here right now.', h('button', { onclick() { view.search = search.value = ''; view.kind = kind.value = ''; load(true); } }, 'Show everything'))
        : cards.empty('sticky-note', 'The board is empty. Whatever you can spare could be the first thing on it.', h('button', { onclick: () => pages.turn('sell') }, 'Hang something up'))));
      pager.hidden = !from && !more;
      back.disabled = !from; on.disabled = !more;
      where.textContent = `${from + 1} to ${from + list.length}`;
      root.classList.toggle('is-empty', !list.length && !picked);
      if (picked && !here.has(picked.id) && !more && !from && !filtered) gone();
      else if (!picked && list.length && !narrow.matches) {
        const next = shown;
        pick(list[0]);
        if (next) rest.start();                  // nobody chose this one: the second half of a double click must not buy it
      } else foot();
    }
    /** An offer is done with: the next one comes up. held: the keyboard was at the big button, so it goes on at the tile that is chosen now, not at a button that buys. */
    function leave(offer, held) {
      list = list.filter(o => o.id !== offer.id);
      if (picked?.id === offer.id) { root.classList.remove('is-detail'); drop(); }
      draw();
      if (held) land(tiles.get(picked?.id), grid.querySelector('button'), nothing.querySelector('button'), el.closest('.panel'));
    }
    const holds = () => side.contains(document.activeElement);

    // ── the chosen one ────────────────────────────────────────────────────
    function pick(offer, byHand = false) {
      const covers = byHand && narrow.matches && !root.classList.contains('is-detail');      // the big button comes up where the tile was: the second tap must not buy
      if (byHand) rest.clear();
      if (picked?.id === offer.id && !parts?.lost) { if (byHand) root.classList.add('is-detail'); if (covers) rest.start(); else foot(); return; }
      drop();
      picked = offer;
      shown = true;
      for (const [id, t] of tiles) t.setAttribute('aria-pressed', String(id === offer.id));
      table = pictures.turntable(offer.item, { size: 196, meta: offer.meta });
      parts = { worth: h('p.sub.economy-board-worth'), say: h('p.field-error', { role: 'alert' }), key: h('button.primary.wide.big'), lost: false };
      const each = offer.qty > 1 ? h('span.sub', null, `${share(offer.price, offer.qty)} each`) : null;
      const past = Number.isInteger(offer.meta?.no) ? eco.artifacts?.about?.(offer.item, offer.meta.no) : null;
      side.replaceChildren(
        h('button.ghost.small.economy-board-back', { onclick() { root.classList.remove('is-detail'); tiles.get(picked?.id)?.focus(); } }, icon('arrow-left', 18), 'All offers'),
        h('div.economy-board-story', { tabindex: '-1' }, h('div.economy-board-stage', { data: { rarity: defOf(offer.item)?.rarity ?? 'common' } }, table.el, offer.qty > 1 ? h('span.economy-board-many.num', null, `×${fmt(offer.qty)}`) : null),
          cards.about({ item: offer.item, meta: offer.meta }), parts.worth, past instanceof Node ? past : null),
        h('div.economy-board-foot', null, h('p.economy-board-seller', null, h('i.dot', { style: { '--tone': offer.seller.color } }), h('span', null, h('b', null, offer.mine ? 'You' : offer.seller.name), ` hung this up ${ago(app.net.now() - offer.at)}`)),
          h('div.row.spread', null, h('span.economy-board-price', null, cards.price(offer.price)), each), parts.say, parts.key));
      if (byHand) root.classList.add('is-detail');
      if (covers) rest.start(); else foot();
      const now = parts;
      ask('worth', { item: offer.item }).then(({ worth }) => { if (parts === now) now.worth.textContent = worthText(worth); }, () => {});
    }
    /** The button and the sentence above it: they follow the coins in the purse. */
    function foot() {
      if (!picked || !parts || parts.lost) return;
      const short = picked.price - app.store.get('coins', 0), { key } = parts;
      if (picked.mine) { key.replaceChildren('Take it back'); key.className = 'wide'; key.disabled = busy || rest.on; key.onclick = unpin; return; }
      key.replaceChildren(short > 0 ? `You need ${fmt(short)} more coins` : `Buy for ${fmt(picked.price)}`);
      key.disabled = busy || rest.on || short > 0 || !!pay;
      key.onclick = buy;
      if (pay) parts.say.textContent = pay;
      else if (parts.say.textContent && !parts.refused) parts.say.textContent = '';
    }
    function gone(text = 'This one is gone. Somebody was faster, or it was taken back.') {
      if (!parts || parts.lost) return;
      parts.lost = true;
      parts.say.textContent = text;
      parts.key.replaceChildren('Look at something else');
      parts.key.className = 'wide'; parts.key.disabled = false;
      const offer = picked;
      parts.key.onclick = () => leave(offer, holds());
      side.classList.add('is-gone');
    }
    function drop() { table?.stop(); table = null; picked = null; parts = null; side.classList.remove('is-gone'); side.replaceChildren(); }

    async function unpin() {
      const offer = picked, held = holds(), key = parts?.key;
      if (busy || !offer) return;
      busy = true; foot();
      const done = await takeBack(offer, key);
      busy = false;
      if (dead) return;
      if (done) { leave(offer, held); later(NEWS_MS); } else { foot(); if (held) land(key); }
    }
    async function buy() {
      const offer = picked, held = holds(), key = parts?.key;
      if (busy || !offer) return;
      busy = true; foot();
      try {
        await ask('take', { offer: offer.id, price: offer.price });
        app.audio.play('economy:board-till');
        app.ui.toast(`In your bag now: ${named(offer.item, offer.qty)}.`, { kind: 'good', icon: 'package-open' });
        busy = false;
        if (dead) return;
        leave(offer, held);
        later(NEWS_MS);
      } catch (err) {
        busy = false;
        app.audio.play('ui:error');
        if (dead || picked?.id !== offer.id) { app.ui.toast(err.message, { kind: 'warn' }); if (!dead) foot(); return; }
        if (/faster|does not have it/.test(err.message)) gone(err.message);
        else { parts.refused = true; parts.say.textContent = err.message; foot(); }
        if (held) land(key);
        load();
      }
    }

    const off = app.store.on('coins', () => { foot(); if (pay) later(NEWS_MS); });      // with the first coins earned the reason may be gone
    load();
    return { refresh: () => later(NEWS_MS), off() { dead = true; off(); clearTimeout(timer); rest.clear(); drop(); } };
  }

  /** Whether it worked. */
  async function takeBack(offer, key) {
    key.disabled = true;
    try {
      await ask('withdraw', { offer: offer.id });
      app.audio.play('economy:unslip');
      app.ui.toast(`Off the board: ${named(offer.item, offer.qty)}. It never left your bag.`, { icon: 'undo-2' });
      return true;
    } catch (err) { key.disabled = false; app.ui.toast(err.message, { kind: 'warn' }); return false; }
  }

  // ── page two: choosing a thing, then its price ──────────────────────────
  function sell(el, stackId = null) {
    let stack = stackId ? items().find(s => s.id === stackId) ?? null : null, table = null, give = null, dead = false, run = 0;
    let face = '';                               // the things to choose from, as drawn last
    const root = h('div.economy-board-sell');
    el.replaceChildren(root);

    function choose() {
      table?.stop(); table = null;
      const mine = items().filter(s => tradable(defOf(s.item)) && defOf(s.item)).reverse(), now = JSON.stringify([give, mine]);
      if (now === face) return;
      face = now;
      root.classList.remove('is-form');
      root.replaceChildren(...[give ? notice(give) : h('p.sub', null, 'Choose something you can spare. It stays in your bag until somebody pays for it.'),
        mine.length ? h('div.economy-tiles.economy-board-grid', null, mine.map(s => cards.tile({ ...s, sub: s.equipped ? 'In use' : null, disabled: !!give, onclick() { stack = s; form(); } })))
          : h('div.economy-board-nothing', null, cards.empty('backpack', 'There is nothing in your bag that you could sell. Parts lie beside the paths of many worlds, and the stalls next door sell the rest.'))]);
    }

    async function form() {
      const mine = ++run, single = (defOf(stack.item)?.stack ?? 1) === 1, { id, item, meta } = stack;
      let answer;
      try { answer = await ask('worth', { item }); } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); return; }
      if (dead || mine !== run) return;
      table?.stop();
      table = pictures.turntable(item, { size: 224, meta });
      const { worth, free } = answer, most = single ? 1 : Math.min(999, free), usual = worth?.average ?? null;
      const kept = draft?.stack === id ? draft : null, again = root.classList.contains('is-form'), at = [...root.querySelectorAll('input')].indexOf(document.activeElement);
      let touched = kept?.touched ?? false, busy = false;

      const qty = h('input', { type: 'number', min: 1, max: most, value: Number(kept?.qty) > most ? most : kept?.qty ?? 1, inputmode: 'numeric', 'aria-label': 'How many', oninput: () => count() });
      const slide = most > 2 ? h('input', { type: 'range', min: 1, max: most, value: 1, 'aria-label': 'How many', oninput() { qty.value = slide.value; count(); } }) : null;
      const price = h('input', { type: 'number', min: 1, max: PRICE_MAX, value: kept?.price ?? usual, inputmode: 'numeric', placeholder: 'Whole coins', data: { autofocus: '' }, oninput() { touched = true; sum(); }, onkeydown(e) { if (e.key === 'Enter') hang(); } });
      const bill = h('dl.economy-bill'), say = h('p.field-error', { role: 'alert' }), key = h('button.primary.big', { onclick: () => hang() }, icon('pin', 18), 'Hang it up');
      const whole = input => { const n = Number(input.value); return input.value !== '' && Number.isInteger(n) ? n : NaN; };

      function count() {
        const n = whole(qty);
        if (slide && n >= 1) { slide.value = n; slide.style.setProperty('--fill', `${(Math.min(n, most) - 1) / (most - 1) * 100}%`); }
        if (!touched && usual && n >= 1) price.value = usual * n;           // follows the usual price until somebody has a price of their own
        sum();
      }
      function sum() {
        draft = { stack: id, qty: qty.value, price: price.value, touched };
        const n = whole(qty), p = whole(price), good = n >= 1 && n <= most && p >= 1 && p <= PRICE_MAX, fee = good ? boardFee(p) : 0;
        say.textContent = !(n >= 1 && n <= most) ? `You can offer 1 to ${fmt(most)}.` : price.value !== '' && !(p >= 1 && p <= PRICE_MAX) ? `A price is a whole number from 1 to ${fmt(PRICE_MAX)}.` : '';
        key.disabled = busy || !good || !!give;
        const line = (label, value, cls = '') => [h('dt', { class: cls }, label), h('dd.num', { class: cls }, value)];
        bill.replaceChildren(...[...line(n > 1 && good ? `Somebody pays, ${share(p, n)} each` : 'Somebody pays', good ? fmt(p) : '–'), ...line('The board keeps 5 percent, at least 1', good ? `−${fmt(fee)}` : '–'), ...line('You get', good ? h('span.coins', null, fmt(p - fee)) : '–', 'is-sum')]);
      }
      async function hang() {
        if (key.disabled) return;
        const held = root.contains(document.activeElement) ? document.activeElement : null;
        busy = true; sum();
        try {
          await ask('offer', { stack: id, qty: single ? 1 : whole(qty), price: whole(price) });
          draft = null;
          app.audio.play('economy:slip');
          app.ui.toast(`On the board now: ${named(item, single ? 1 : whole(qty))}.`, { kind: 'good', icon: 'pin' });
          if (!dead) pages.turn('mine', true);
        } catch (err) { busy = false; if (!dead) { sum(); say.textContent = err.message; app.audio.play('ui:error'); land(held); } }
      }

      face = '';
      root.classList.add('is-form');
      root.replaceChildren(
        h('div.economy-board-what', null, h('button.ghost.small', { onclick() { stack = null; run++; choose(); land(root.querySelector('button.economy-tile'), el.closest('.panel')); } }, icon('arrow-left', 18), 'Something else'),
          h('div.economy-board-stage', { data: { rarity: defOf(item)?.rarity ?? 'common' } }, table.el), cards.about({ item, meta })),
        h('div.economy-board-form', null, give ? notice(give) : null, ...(most < 1 ? [cards.empty('sticky-note', single ? 'This one hangs on the board or lies on a counter already.' : 'All you have of this is on offer already.', h('button', { onclick: () => pages.turn('mine') }, 'My offers'))] : [
          single ? null : h('div.field', null, h('span.field-label', null, `How many, of ${fmt(most)}`), h('div.row', null, qty, slide)),
          h('label.field', null, h('span.field-label', null, single ? 'Price' : 'Price for all of it'), h('span.economy-ask', null, price), h('span.field-help', null, worth ? worthText(worth) : 'Nobody has sold one here lately, so there is no usual price. Yours will be the first.')),
          bill, say, h('div.economy-board-go', null, key)])));
      if (most < 1) return;
      count();
      if (again) land(root.querySelectorAll('input')[at], price); else { price.focus({ preventScroll: true }); price.select(); }
    }

    /** Asks whether this person may sell. The page is only drawn anew when the answer is another one: every hello after a broken line comes by here. */
    async function start(first = false) {
      const before = give;
      try { ({ give } = await ask('offers', { mine: true })); } catch { /* the form will hear it again when it is sent */ }
      if (dead || (!first && give === before)) return;
      if (stack) form(); else choose();
    }
    start(true);
    const offs = [app.store.on('items', now => { if (stack && !now.some(s => s.id === stack.id)) { stack = null; run++; } if (!stack) choose(); }), app.store.on('me', () => start()), app.store.on('coins', () => { if (give) start(); })];
    return { refresh() {}, off() { dead = true; offs.forEach(fn => fn()); table?.stop(); } };
  }

  // ── page three: your own slips ──────────────────────────────────────────
  /** fresh: somebody comes from the form, and the second half of their double click may still be on its way. */
  function mine(el, fresh = false) {
    let run = 0, dead = false, timer = 0, face = '', held = false;
    const rest = createRest(() => { for (const key of el.querySelectorAll('.item button')) key.disabled = rest.on; });
    async function load() {
      const now = ++run;
      let list;
      try { ({ offers: list } = await ask('offers', { mine: true })); } catch (err) { if (!dead && now === run) { face = ''; el.replaceChildren(cards.empty('unplug', err.message, h('button', { onclick: load }, 'Try again'))); } return; }
      if (dead || now !== run) return;
      const next = JSON.stringify(list), moved = fresh || face !== '';
      if (next === face) return;
      face = next;
      fresh = false;
      held ||= el.contains(document.activeElement);
      el.replaceChildren(h('div.economy-board-mine', null, list.length ? [
        h('p.sub', { tabindex: '-1' }, `${list.length} of ${OFFERS.board} places used. Everything here is still in your bag: when it is used up or given away, the offer comes down by itself.`),
        h('div.list', null, list.map(o => {
          const key = h('button.small', { async onclick() { held = true; if (!await takeBack(o, key)) { held = false; land(key); } }, 'aria-label': `Take back ${named(o.item, o.qty)}, ${fmt(o.price)} coins` }, 'Take back');
          return h('div.item', null, pictures.picture(o.item, 56, o.meta), h('div.item-main', null, h('div.item-title', null, named(o.item, o.qty), ' ', cards.number(o.meta)), h('div.item-sub', null, `Hung up ${ago(app.net.now() - o.at)}`)),
            h('div.economy-board-get', null, cards.price(o.price), h('span.item-sub', null, `you get ${fmt(o.price - boardFee(o.price))}`)), key);
        })),
      ] : cards.empty('sticky-note', 'You have nothing on the board.', h('button', { onclick: () => pages.turn('sell') }, 'Hang something up'))));
      if (moved) rest.start();                   // another slip has moved up under the pointer
      if (held) land(el.querySelector('p[tabindex]'), el.querySelector('button'));
      held = false;
    }
    load();
    return { refresh() { clearTimeout(timer); timer = setTimeout(load, NEWS_MS); }, off() { dead = true; clearTimeout(timer); rest.clear(); } };
  }

  // ── the frame around them ───────────────────────────────────────────────
  const PAGES = { browse: ['The board', browse], sell: ['Hang something up', sell], mine: ['My offers', mine] };
  const pages = { turn() {}, now: null };

  const panel = app.ui.panel({
    id: 'economy.board', title: 'The swap board', icon: 'sticky-note', size: 'lg', when: () => app.store.get('mode') !== 'title',
    mount(el, data) {
      const page = h('div.economy-board-page');
      const tabs = h('div.tabs.economy-board-tabs', { role: 'tablist' }, Object.entries(PAGES).map(([id, [label]]) => h('button', { role: 'tab', data: { page: id }, onclick: () => pages.turn(id) }, label)));
      el.classList.add('economy-board-body');
      el.replaceChildren(tabs, page);
      pages.turn = (id, ...more) => {
        const again = !!pages.now;
        pages.now?.off();
        for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.page === id));
        page.replaceChildren();
        pages.now = PAGES[id][1](page, ...more);
        if (again) land(tabs.querySelector('[aria-selected=true]'));      // the button that turned the page is gone with it
      };
      pages.turn(data?.page ?? 'browse', data?.stack);
      return () => { pages.now?.off(); pages.now = null; pages.turn = () => {}; };
    },
  });
  app.net.on(TELL.offers, ({ place }) => { if (place === BOARD) pages.now?.refresh(); });
  app.bus.on('net:back', () => pages.now?.refresh());

  // ── the receipt ─────────────────────────────────────────────────────────
  const receipt = app.ui.panel({
    id: 'economy.receipt', title: 'While you were away', icon: 'receipt', size: 'sm',
    mount(el, sales) {
      if (!sales) return;
      const paid = sales.reduce((n, s) => n + s.price, 0), kept = sales.reduce((n, s) => n + s.fee, 0), line = (a, b, cls = '') => h('div.economy-slip-line', { class: cls }, h('span', null, a), h('i', { 'aria-hidden': 'true' }), h('b.num', null, b));
      el.replaceChildren(h('div.economy-slip', null, h('strong.economy-slip-head', null, 'SOLD'),
        h('div.economy-slip-list', { tabindex: sales.length > 6 ? '0' : null }, sales.map(s => h('div', null, line(named(s.item, s.qty), fmt(s.price)), h('div.economy-slip-to', null, `to ${s.buyer}`)))),
        h('div.economy-slip-sum', null, kept ? [line('Together', fmt(paid)), line('The board kept', `−${fmt(kept)}`)] : null, line('In your purse', fmt(paid - kept), 'is-sum')),
        h('p', null, 'THANK YOU. COME AGAIN.')), h('div.economy-slip-go', null, h('button.primary', { data: { autofocus: '' }, onclick: () => receipt.close() }, 'Good to know')));
      app.audio.play('economy:board-till');
    },
  });
  let unread = [], waiting = 0;
  app.net.on(TELL.sold, ({ sales, away }) => {
    if (!away) return;
    unread.push(...sales);
    waiting ||= setInterval(() => {              // nobody reads a receipt while falling through the sky, or with another panel open
      if (app.store.get('mode') !== 'play' || app.travel.busy || app.ui.anyOpen()) return;
      clearInterval(waiting);
      waiting = 0;
      const list = unread;
      unread = [];
      receipt.open(list);
    }, RECEIPT_LOOK);
  });

  const open = () => panel.open({ page: 'browse' });
  try { createBoardModel(eco, open); } catch (err) { app.log.error('the swap board could not be drawn', err); }      // the panel works without its furniture
  return { open, offer: stack => panel.open({ page: 'sell', stack: stack?.id }), keepName, notice };
}
