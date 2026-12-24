// W11.2: the shop panel, for the stalls of the market, shops of other squads and counters in the worlds of players. The server opens it with TELL.shop.
// On the left what is there, on the right one thing from all sides with its price and one orange button. Every answer of the server brings the
// shelf as it is now, so nobody looks at yesterday's prices.
import { EARN_HOW, PRICE_MAX, TELL, POCKET, priceOf, tradable } from '../shared/rules.js';
import { createRest, fmt, keepField, land, onTouch } from './cards.js';
import { soundsOf } from './synth.js';

const TICK = 15000;                              // ms between two looks at the time that is left
const MOST = 99;                                 // of one thing at a time, as in ASK

/** '5 h 20 min', '12 min'. */
export function span(ms) {
  const min = Math.max(1, Math.ceil(ms / 60000)), h = Math.floor(min / 60);
  return h ? `${h} h${min % 60 ? ` ${min % 60} min` : ''}` : `${min} min`;
}

function defineSounds(audio) {
  const def = soundsOf(audio);
  // two coins fall into the brass box, a small bell, the drawer shuts
  def('till', { volume: 0.55, seconds: 1, near: 2, far: 22 }, k => {
    for (const [t, f, gain, d] of [[0, 3140, 0.2, 0.12], [0.07, 2690, 0.2, 0.16], [0.15, 1568, 0.3, 0.7], [0.15, 4216, 0.09, 0.4]]) k.tone({ f, gain, d, t, a: 0.003 });
    k.tone({ f: 130, gain: 0.5, d: 0.12, t: 0.3, type: 'triangle' });
  });
  def('wrap', { volume: 0.45, seconds: 0.4, near: 2, far: 16 }, k => { k.noise({ f: 2600, to: 5200, gain: 0.55, a: 0.08, d: 0.14 }); k.tone({ f: 220, gain: 0.3, d: 0.08, t: 0.2, type: 'triangle' }); });
}

export function create(eco) {
  const { app, cards, pictures, use } = eco, { h, icon } = app.ui, { defOf, title } = cards;
  defineSounds(app.audio);
  const panel = app.ui.panel({ id: 'economy.shop', title: 'Shop', icon: 'store', size: 'lg', bare: true, mount });
  let show = null;                               // while the panel is open: takes a new shelf

  const named = (item, qty) => `${qty > 1 ? `${qty} × ` : ''}${title(item)}`;
  const owned = item => app.store.get('items', []).reduce((n, s) => n + (s.item === item ? s.qty : 0), 0);
  const single = item => (defOf(item)?.stack ?? 1) === 1;

  function mount(el, first) {
    let data = { offers: [], ...first }, picked = null, amount = 1, price = 0, asked = '', stocking = false, busy = false, table = null, worth = null;
    const offs = [], root = h('div.economy-shop'), head = h('header.economy-shop-head'), list = h('div.economy-tiles.economy-shop-list', { role: 'group', 'aria-label': 'For sale' });
    const stage = h('div.economy-shop-stage'), story = h('div.economy-shop-story'), foot = h('div.economy-shop-foot'), side = h('aside.economy-shop-side', null, stage, story, foot);
    root.append(head, h('div.economy-shop-main', null, list, side));
    el.classList.add('economy-shop-body');
    el.replaceChildren(root);

    const counter = () => !!data.counter, keyOf = o => o.offer ?? o.id;
    const chosen = () => (stocking ? app.store.get('items', []).find(s => s.id === picked) : data.offers.find(o => keyOf(o) === picked)) ?? null;
    const purse = () => (data.pay ? owned(data.pay) : app.store.get('coins', 0));
    const money = n => cards.price(n, data.pay ?? null);

    // ── the upper edge: an awning, the name, what you have, how long it stays ──
    function drawHead() {
      const when = data.until ? h('span.economy-shop-until', null, icon('moon', 16), `New stock in ${span(data.until - app.net.now())}`) : null;
      const held = head.contains(document.activeElement), by = counter() && data.owner ? h('span.economy-shop-until', null, icon('user', 16), data.mine ? 'Your counter' : `In the world of ${data.owner.name}`) : null;
      head.replaceChildren(h('div.economy-shop-awning', { 'aria-hidden': 'true' }),
        h('div.economy-shop-name', null, h('div.grow', null, h('h2', null, data.title ?? 'Shop'), data.blurb ? h('p.sub', null, data.blurb) : null),
          h('div.economy-shop-facts', null, h('span.economy-shop-purse', null, h('span.dim', null, 'You have'), money(purse())), when, by),
          h('button.ghost.square', { 'aria-label': 'Close', title: 'Close', onclick: () => panel.close() }, icon('x'))));
      if (held) land(head.querySelector('button'));
    }

    // ── the shelf ──
    const wares = () => app.store.get('items', []).filter(s => tradable(defOf(s.item))).slice().reverse();
    function drawList() {
      const at = [...list.children].indexOf(document.activeElement), tiles = [];
      if (stocking) {
        for (const s of wares()) tiles.push(cards.tile({ ...s, on: s.id === picked, onclick: () => pick(s.id) }));
      } else {
        for (const o of data.offers) {
          const left = o.left === 0 ? 'Sold out' : Number.isInteger(o.left) ? `${o.left} left` : null, tile = cards.tile({ item: o.item, qty: o.qty, meta: o.meta, price: o.price, currency: data.pay ?? null, sub: left, on: keyOf(o) === picked, onclick: () => pick(keyOf(o)) });
          if (o.left === 0) tile.classList.add('is-gone');
          tiles.push(tile);
        }
        if (data.mine && !data.no) tiles.unshift(h('button.economy-tile.economy-shop-add', { onclick: startStocking }, icon('plus', 34), h('span.economy-name', null, 'Put something on it')));
      }
      list.replaceChildren(...tiles);
      list.classList.toggle('is-bare', !tiles.length);
      if (!tiles.length) {
        if (stocking) list.append(cards.empty('backpack', 'There is nothing in your bag that you could sell.'));
        else if (data.mine) list.append(cards.empty('store', 'Your counter is ready, but you cannot sell yet.', eco.board?.notice?.(data.no) ?? h('p', null, data.no)));
        else list.append(cards.empty('store', counter() ? 'Nothing is for sale here right now.' : 'The shelves are empty today. Come back tomorrow.'));
      }
      if (at >= 0) list.children[Math.min(at, list.children.length - 1)]?.focus?.({ preventScroll: true });
    }
    const mark = () => { const order = stocking ? wares().map(s => s.id) : [...(data.mine && !data.no ? [null] : []), ...data.offers.map(keyOf)]; [...list.children].forEach((t, i) => { if (t.matches('button')) t.setAttribute('aria-pressed', String(order[i] !== null && order[i] === picked)); }); };

    // ── one thing ──
    function drawStage() {
      const it = chosen(), key = it ? `${it.item}|${JSON.stringify(it.meta ?? null)}` : '';
      if (key === asked && (key || stage.childElementCount)) return;
      asked = key;
      table?.stop();
      table = null;
      stage.replaceChildren();
      side.dataset.rarity = defOf(it?.item)?.rarity ?? 'common';
      side.classList.toggle('is-empty', !it);
      if (!it) { story.replaceChildren(h('p.sub', null, stocking ? 'Choose what you want to sell.' : data.mine ? 'What you put here stays in your bag until somebody buys it. It sells while you are away, and you keep every coin.' : 'Choose something to have a closer look.')); return; }
      table = pictures.turntable(it.item, { size: 216, meta: it.meta ?? null });
      stage.append(table.el);
    }
    function drawStory() {
      const it = chosen();
      if (!it) return;
      const have = owned(it.item);
      story.replaceChildren(cards.about({ item: it.item, meta: it.meta ?? null }), ...[have && !stocking ? h('p.economy-shop-have', null, icon('backpack', 16), `You have ${fmt(have)}`) : null, it.seller && !it.mine ? h('p.economy-shop-have', null, icon('user', 16), `Sold by ${it.seller.name}`) : null].filter(Boolean));
    }

    function stepper(most, label) {
      const input = h('input.num', { type: 'number', min: 1, max: most, step: 1, value: amount, 'aria-label': label, onchange: () => set(Number(input.value)), oninput: () => { const n = Math.round(Number(input.value)); if (n >= 1 && n <= most) { amount = n; drawSum(); } } });
      const set = n => { amount = Math.max(1, Math.min(most, Math.round(n) || 1)); input.value = amount; drawSum(); };
      return h('div.economy-shop-amount', null, h('span.field-label', null, label), h('div.row.gap-s', null,
        h('button.square', { 'aria-label': 'One less', onclick: () => set(amount - 1) }, icon('minus', 18)), input, h('button.square', { 'aria-label': 'One more', onclick: () => set(amount + 1) }, icon('plus', 18)),
        most > 5 && stocking ? h('button.small.ghost', { onclick: () => set(most) }, 'All') : null));
    }

    let sum = null;                              // the part of the foot that follows the amount
    function drawSum() { sum?.(); }
    const rest = createRest(drawSum);            // after every deal, and when another thing or price has come under the big button by itself

    const drawFoot = () => keepField(foot, buildFoot);
    function buildFoot() {
      const it = chosen();
      sum = null;
      if (stocking) { drawStock(it); return; }
      if (!it) { foot.replaceChildren(); return; }
      if (it.mine) {
        const back = h('button.wide', { onclick: () => takeBack(it) }, icon('undo-2'), 'Take it back');
        foot.replaceChildren(h('p.economy-shop-note', null, 'For sale at', cards.price(it.price)), back);
        sum = () => { back.disabled = busy || rest.on; };
        sum();
        return;
      }
      const most = counter() || single(it.item) ? 1 : Math.max(1, Math.min(MOST, it.left ?? MOST)), gone = it.left === 0;
      amount = Math.min(amount, most);
      const note = h('p.economy-shop-note'), button = h('button.primary.big.wide', { onclick: () => buy(it) });
      foot.replaceChildren(...[most > 1 && !gone ? stepper(most, 'How many') : null, note, button, ready(it.item)].filter(Boolean));
      sum = () => {
        const cost = it.price * amount, short = cost - purse(), why = gone ? (data.until ? 'Sold out for today. New stock comes at midnight.' : 'Sold out.') 
          : [short > 0 && (data.pay ? `You need ${fmt(short)} more × ${title(data.pay)}.` : `You need ${fmt(short)} more coins.`), counter() && data.no && `${data.no} ${EARN_HOW}`].filter(Boolean).join(' ');
        note.replaceChildren(why);
        note.hidden = !why;
        button.disabled = busy || rest.on || !!why;
        button.replaceChildren(gone ? 'Sold out' : 'Buy for ', gone ? '' : money(cost));
      };
      sum();
    }

    /** What was just bought can be put on or into the pocket right here. */
    function ready(item) {
      const def = defOf(item), stack = def?.slot ? app.store.get('items', []).find(s => s.item === item) : null;
      if (!stack || app.store.get('items', []).some(s => s.item === item && s.equipped)) return null;
      return h('button.wide', { onclick: async () => {
        try { await use.equip(stack.id); app.audio.play('ui:confirm'); app.ui.toast(def.slot === POCKET ? `${def.title} is in your pocket. ${onTouch(app) ? 'It waits in the corner of the screen.' : `${app.input.glyph('economy.use')} uses it.`}` : `You are wearing it: ${def.title}.`, { kind: 'good' }); } catch (err) { wrong(err); }
      } }, icon(def.slot === POCKET ? 'hand' : 'shirt'), def.slot === POCKET ? 'Put it in your pocket' : 'Wear it');
    }

    // ── selling ──
    function startStocking() { stocking = true; picked = null; amount = 1; price = 0; root.classList.add('is-stocking'); redraw(); list.querySelector('button')?.focus(); }
    function stopStocking() { stocking = false; picked = null; root.classList.remove('is-stocking'); redraw(); }

    function drawStock(stack) {
      const back = h('button.ghost.wide', { onclick() { stopStocking(); land(list.querySelector('button'), el.closest('.panel')); } }, icon('arrow-left'), 'Back to the counter');
      if (!stack) { foot.replaceChildren(back); return; }
      const known = worth?.item === stack.item, free = known ? worth.free : owned(stack.item);       // what is offered elsewhere already does not count
      const most = single(stack.item) ? 1 : Math.max(1, Math.min(999, free)), button = h('button.primary.big.wide', { onclick: () => stock(stack) }, 'Put it on the counter'), note = h('p.economy-shop-note');
      const input = h('input.num', { type: 'number', min: 1, max: PRICE_MAX, step: 1, value: price || '', 'aria-label': 'Price for all of it', oninput: () => { price = Math.round(Number(input.value)) || 0; drawSum(); }, onkeydown: e => { if (e.key === 'Enter' && !button.disabled) stock(stack); } });
      amount = Math.min(amount, most);
      foot.replaceChildren(...[most > 1 ? stepper(most, 'How many') : null, h('div.economy-shop-amount', null, h('span.field-label', null, most > 1 ? 'Price for all of it' : 'Price'), h('span.economy-shop-price', null, h('span.coins', { 'aria-hidden': 'true' }), input)), note, button, back].filter(Boolean));
      sum = () => {
        const each = known && worth.average ? worth.average : null, usual = each ?? priceOf(defOf(stack.item));
        note.textContent = `${each ? 'Lately paid for one' : 'A stall would ask, for one'}: ${fmt(usual)}${amount > 1 ? `, for ${amount}: ${fmt(usual * amount)}` : ''}`;
        if (!free) note.textContent = 'You are already offering all you have of it.';
        button.disabled = busy || rest.on || !free ||!(price >= 1 && price <= PRICE_MAX);
      };
      sum();
    }

    // ── doing ──
    const wrong = err => { app.audio.play('ui:error'); app.ui.toast(err.message, { kind: 'warn' }); };
    async function act(fn) {
      if (busy) return;
      const held = foot.contains(document.activeElement);
      busy = true;
      drawSum();
      try { await fn(); rest.start(); } catch (err) { wrong(err); await refresh(true); } finally {
        busy = false;
        // Whoever plays with the keyboard goes on at the thing that is chosen now. Not at the big button: a long press on Enter would buy again and again.
        if (show) { drawFoot(); if (held) land(list.querySelector('[aria-pressed=true]'), list.querySelector('button'), el.closest('.panel')); }
      }
    }
    const buy = it => act(async () => {
      const cost = it.price * amount, pieces = counter() ? it.qty : it.qty * amount;       // now, the answer sets the amount back
      if (counter()) {
        await app.net.request('economy.take', { offer: it.id, price: it.price });
        await refresh();
      } else {
        const got = await app.net.request('economy.buy', { shop: data.shop, offer: it.offer, qty: amount, price: cost });
        if (show) take(got.shop);
      }
      app.audio.play('economy:till');
      app.ui.toast(`In your bag: ${named(it.item, pieces)}`, { kind: 'good', icon: 'package-open' });
      amount = 1;
    });
    const takeBack = it => act(async () => { await app.net.request('economy.withdraw', { offer: it.id }); app.audio.play('economy:wrap'); await refresh(); });
    const stock = stack => act(async () => {
      const next = await app.net.request('economy.stock', { prop: data.counter, stack: stack.id, qty: single(stack.item) ? 1 : amount, price });
      app.audio.play('economy:wrap');
      app.ui.toast(`On the counter for ${fmt(price)}: ${named(stack.item, amount)}`, { kind: 'good', icon: 'store' });
      if (!show) return;
      data = next;
      stopStocking();
    });

    async function refresh(quiet = false) {
      try { const next = await app.net.request('economy.shop', { shop: data.shop }); if (show) take(next); } catch (err) { if (!quiet) wrong(err); }
    }

    // ── keeping it true ──
    function pick(key) {
      rest.clear();
      picked = key;
      amount = 1;
      price = 0;
      mark();
      drawStage(); drawStory(); drawFoot();
      const it = chosen();
      if (!stocking || !it) return;
      app.net.request('economy.worth', { item: it.item }).then(({ worth: w, free }) => { worth = { item: it.item, average: w?.average ?? null, free }; if (chosen()?.item !== it.item) return; if (foot.contains(document.activeElement)) drawSum(); else drawFoot(); }, () => {});      // only a hint
    }
    function redraw() {
      if (picked && !chosen()) picked = null;
      if (!picked && !stocking) { const good = data.offers.find(o => o.left !== 0) ?? data.offers[0]; if (good && !data.mine) picked = keyOf(good); }
      drawHead(); drawList(); drawStage(); drawStory(); drawFoot();
    }
    /** A new shelf. After midnight the same thing has another id, so the choice follows the thing. */
    function take(next) {
      const old = stocking ? null : chosen();
      data = next;
      if (old && !chosen()) { const same = data.offers.find(o => o.item === old.item); picked = same ? keyOf(same) : null; if (!same) amount = 1; }
      redraw();
      const now = stocking ? null : chosen(), face = o => JSON.stringify([o.item, o.price, o.qty, o.meta ?? null]);      // meta: a plain hat for the same price is another hat
      if (old && now && face(old) !== face(now)) rest.start();
    }

    show = take;
    redraw();
    offs.push(app.store.on('coins', () => { drawHead(); drawSum(); }), app.store.on('items', () => { drawHead(); if (stocking) drawList(); if (picked && !chosen()) redraw(); else { drawStory(); if (!busy && !foot.contains(document.activeElement)) drawFoot(); } }),
      app.store.on('me', () => { if (counter() && !busy) refresh(true); }),          // a guest who has just got a password may sell now
      app.net.on(TELL.offers, ({ place }) => { if (!busy && (place === data.shop || place === `shop:${data.shop}`)) refresh(true); }));
    const timer = setInterval(drawHead, TICK);
    return () => { show = null; rest.clear(); clearInterval(timer); table?.stop(); for (const off of offs) off(); el.classList.remove('economy-shop-body'); };
  }

  app.net.on(TELL.shop, data => { panel.open(data); });
  app.bus.on('world:leave', () => { if (panel.isOpen) panel.close(); });

  /** For other squads: shows a shop again at which the player still stands. */
  async function open(shopId) {
    try { panel.open(await app.net.request('economy.shop', { shop: shopId })); } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); }
  }
  return { open };
}
