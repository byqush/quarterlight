// W11.4: trading face to face, the browser's half. The server keeps the table; this shows it and sends what you put on your side, one change at a time.
// Returns { ask(userId) }. Closing the panel means stepping away from the table.
import { EARN_HOW, TELL, TRADE, tradable } from '../shared/rules.js';
import { fmt, onTouch } from './cards.js';
import { soundsOf } from './synth.js';

const GAP_MS = 180;                              // between two changes of the own side, so that a held button stays below the limit of the server
const TYPE_MS = 450;                             // after the last digit of an amount of coins
const LOOK_MS = 1200;                            // after a change by the other one the big button rests: nobody agrees by a click meant for the table before
const COUNT_MS = 3000;
const TWICE_MS = 500;                            // after 'Agree' the same button says 'Stop': the second half of a double click must not take the word back

function defineSounds(audio) {
  const def = soundsOf(audio, 'ui');
  def('trade-put', { volume: 0.5, seconds: 0.2 }, k => { k.tone({ f: 210, to: 120, gain: 0.7, d: 0.1, type: 'triangle' }); k.tone({ f: 640, gain: 0.14, d: 0.05, t: 0.012 }); });
  def('trade-lamp', { volume: 0.45, seconds: 0.5 }, k => { k.tone({ f: 1500, to: 900, gain: 0.25, d: 0.03, type: 'square' }); k.tone({ f: 587, gain: 0.4, d: 0.4, t: 0.03 }); k.tone({ f: 1174, gain: 0.12, d: 0.3, t: 0.03 }); });
  def('trade-dark', { volume: 0.45, seconds: 0.4 }, k => { k.tone({ f: 392, to: 330, gain: 0.4, d: 0.16, type: 'triangle' }); k.tone({ f: 277, to: 247, gain: 0.4, d: 0.24, t: 0.12, type: 'triangle' }); });
  def('trade-tick', { volume: 0.5, seconds: 0.2 }, k => { k.tone({ f: 880, gain: 0.5, d: 0.12, type: 'triangle' }); k.tone({ f: 2640, gain: 0.1, d: 0.05 }); });
  def('trade-done', { volume: 0.55, seconds: 1.3 }, k => [523, 659, 784, 1047].forEach((f, i) => { k.tone({ f, gain: 0.32, d: 0.85, t: i * 0.075 }); k.tone({ f: f * 2, gain: 0.08, d: 0.5, t: i * 0.075 }); }));
}

export function create(eco) {
  const { app, cards, pictures } = eco, { h, icon } = app.ui, { defOf } = cards;
  const ask = (verb, data) => app.net.request(`economy.${verb}`, data);
  const items = () => app.store.get('items', []);
  const many = (item, qty) => `${qty > 1 ? `${fmt(qty)} × ` : ''}${cards.title(item)}`;
  const warn = err => app.ui.toast(err.message, { kind: 'warn' });
  let table = null;                              // what the server said last, or null
  let draft = null, sending = false, last = 0;   // the own side as it should be; it runs ahead of the server until the answer is there
  let waiting = null;                            // the own question: { trade, user, name }
  let redraw = null;                             // draws the open panel
  let cut = null;                                // the table at which the line broke, until the server has said how it ended
  const questions = new Map();                   // trade id -> takes back the card on the screen
  defineSounds(app.audio);

  // ── asking and being asked ──────────────────────────────────────────────
  const HALF_MINUTE = 'They have half a minute to answer.', chipText = h('strong'), chipMore = h('p', null, HALF_MINUTE), chipFuse = h('i.economy-fuse', { 'aria-hidden': 'true' });
  const chip = app.ui.hud({ id: 'economy.trade-wait', slot: 'right', order: 52, mount(el) { el.append(h('div.economy-asking.takes-clicks', { role: 'status' }, icon('handshake', 22), h('div.grow', null, chipText, chipMore), h('button.small.ghost', { onclick: () => takeBack() }, 'Take it back'), chipFuse)); } });
  chip.show(false);
  function wait(next) {
    waiting = next;
    if (next) {
      chipText.textContent = `Waiting for ${next.name}`;
      // The name stands above, the time burns below, and why that is so stands on the table itself, where there is room for it.
      chipMore.textContent = next.may?.from === false ? 'Only they can give something here.' : next.may?.to === false ? 'They cannot give anything back yet.' : HALF_MINUTE;
      chipFuse.style.setProperty('--fuse', `${Math.max(1, (next.until - app.net.now()) / 1000)}s`);
      chipFuse.getAnimations?.().forEach(a => { a.cancel(); a.play(); });
    }
    chip.show(!!next);
  }
  function takeBack() {
    if (!waiting) return;
    const { trade } = waiting;
    wait(null);
    ask('trade-leave', { trade }).catch(warn);
  }
  async function begin(userId) {
    if (table) { if (table.other.id === userId) panel.open(); else app.ui.toast('Finish the trade you are in first.', { kind: 'warn' }); return; }
    if (waiting?.user === userId) { takeBack(); return; }
    try {
      const { trade, open, until, may, why, name } = await ask('trade', { user: userId });
      if (!trade) { await notYet(name, why); return; }
      if (!open && !table) wait({ trade, user: userId, until, may, name: app.players.get(userId)?.name ?? 'the other one' });
    } catch (err) { warn(err); }
  }
  /** Neither of the two may hand anything over: nobody is asked to an empty table. Here is all that is missing, and the way to it. */
  async function notYet(name, why) {
    const guest = !!app.store.get('me')?.guest;
    const answer = await app.ui.dialog({
      title: 'Neither of you can trade yet', body: h('div.economy-not-yet', null, h('p', null, why), /coins earned/.test(why) ? h('p', null, EARN_HOW) : null, h('p.sub', null, `${name} is not ready for it either.`)),
      actions: [{ id: 'close', label: 'All right', primary: !guest }, ...(guest ? [{ id: 'name', label: 'Add a password', primary: true }] : [])],
    });
    if (answer?.action === 'name') eco.board.keepName?.();
  }
  app.ui.playerMenu({ id: 'economy.trade', label: p => (waiting?.user === p.id ? 'Take back the question' : 'Trade'), icon: 'handshake', order: 30, run: p => begin(p.id) });

  /** Without the module for people there is a plain card, with the same keys. */
  let ownCard = null;
  function plainAsk(q) {
    const sign = id => (onTouch(app) ? null : h('kbd', { 'aria-hidden': 'true' }, app.input.glyph(id)));
    const el = h('div.economy-asking.takes-clicks', null, icon('handshake', 22), h('div.grow', null, h('strong', null, q.title), h('p', null, q.text)),
      h('div.row', null, h('button.small.good', { onclick: () => answer('onYes') }, sign('economy.yes'), q.yes), h('button.small.ghost', { onclick: () => answer('onNo') }, sign('economy.no'), q.no)),
      h('i.economy-fuse', { 'aria-hidden': 'true', style: { '--fuse': `${q.seconds}s` } }));
    const close = () => { if (ownCard?.el !== el) return; ownCard.hud.remove(); ownCard = null; };
    const answer = how => { close(); q[how](); };
    ownCard?.close();
    ownCard = { el, close, answer, hud: app.ui.hud({ id: 'economy.trade-ask', slot: 'right', order: 51, mount(box) { box.append(el); } }) };
    app.audio.play('ui:notice');
    return close;
  }

  app.net.on(TELL.asked, ({ trade, from, until, may }) => {
    const reply = yes => { questions.delete(trade); ask('trade-answer', { trade, yes }).catch(warn); };
    const q = {
      id: `economy.trade:${from.id}`, icon: 'handshake', tone: 'bulb', title: `${from.name} wants to trade`,
      text: !may.to ? 'You cannot give anything back yet.' : !may.from ? 'Only you can give something here. It would be a gift.' : 'Nothing is swapped before you both agree.',
      yes: 'Trade', no: 'Not now', seconds: Math.max(3, Math.round((until - app.net.now()) / 1000)), onYes: () => reply(true), onNo: () => reply(false), onGone: () => questions.delete(trade),
    };
    questions.set(trade, (app.tryUse('social')?.ask ?? plainAsk)(q));
  });

  // ── what the server says ────────────────────────────────────────────────
  const sideKey = s => JSON.stringify([s.lots.map(l => [l.stack, l.qty, l.meta]), s.coins]);      // meta: dyed meanwhile is another thing
  let restUntil = 0, message = null, flash = false;

  app.net.on(TELL.trade, now => {
    const old = table?.trade === now.trade ? table : null;
    questions.get(now.trade)?.();
    questions.delete(now.trade);
    wait(null);
    table = now;
    if (!old) {
      draft = null; message = null; restUntil = 0;
      panel.open();
      return;
    }
    const changed = sideKey(old.other) !== sideKey(now.other), lamp = !old.other.ready && now.other.ready, dark = (old.you.ready || old.other.ready) && !now.you.ready && !now.other.ready;
    if (changed) {
      restUntil = performance.now() + LOOK_MS;
      setTimeout(() => redraw?.(), LOOK_MS + 20);
      flash = true;
      app.audio.play(dark ? 'economy:trade-dark' : 'economy:trade-put');
    } else if (lamp) app.audio.play('economy:trade-lamp');
    if (now.note) message = { text: now.note, bad: true };
    else if (changed) message = old.you.ready ? { text: `${now.other.name} changed something. Look again, then agree again.`, bad: true } : null;
    else if (dark || now.version !== old.version) message = null;
    redraw?.();
  });

  app.net.on(TELL.over, ({ trade, done, reason }) => {
    questions.get(trade)?.();
    questions.delete(trade);
    if (waiting?.trade === trade) wait(null);
    if (table?.trade === trade) {
      const was = table;
      forget();
      if (done) { celebrate(was); return; }
      if (reason) app.audio.play('economy:trade-dark');
    }
    if (reason) app.ui.toast(reason, { kind: 'warn', icon: 'handshake' });
  });
  function celebrate({ other, you }) {
    const got = [...other.lots.map(l => many(l.item, l.qty)), ...(other.coins ? [`${fmt(other.coins)} coins`] : [])], body = app.players.get(other.id);
    app.audio.play('economy:trade-done');
    if (body) app.fx.burst('sparks', [(app.player.x + body.x) / 2, (app.player.y + body.y) / 2 + 1.2, (app.player.z + body.z) / 2], { color: '#ffd27a' });
    app.ui.toast(got.length ? `From ${other.name}: ${got.length > 3 ? `${got.slice(0, 2).join(', ')} and ${got.length - 2} more` : got.join(', ')}.` : `${other.name} has your ${you.lots.length ? 'gift' : 'coins'} now.`, { kind: 'good', icon: 'handshake' });
  }

  /** The table is gone. The panel closes without telling the server that somebody left. */
  function forget() {
    table = draft = message = null;
    if (panel.isOpen) panel.close();
  }
  app.bus.on('net:lost', () => {
    wait(null);
    for (const close of questions.values()) close();
    questions.clear();
    if (!table) return;
    cut = table;
    forget();
    app.ui.toast('The connection broke in the middle of the trade. Once it is back, you hear how it ended.', { kind: 'warn', icon: 'handshake' });
  });
  // The server clears the table when it notices the break. If both had agreed before that, the swap was done all the same: only the server knows.
  app.bus.on('net:back', async () => {
    if (!cut) return;
    const was = cut;
    let done;
    try { ({ done } = await ask('trade-leave', { trade: was.trade })); } catch { if (!app.net.online) return; done = null; }      // cut off again: it is asked the next time
    if (cut !== was) return;
    cut = null;
    if (done) celebrate(was);
    else app.ui.toast(done === false ? 'The trade is over. Nothing was swapped.' : 'The trade is over. Your bag shows what is yours.', { kind: 'warn', icon: 'handshake' });
  });

  // ── the own side ────────────────────────────────────────────────────────
  const mine = () => draft ?? table.you;
  const onTable = stack => mine().lots.find(l => l.stack === stack)?.qty ?? 0;
  /** The things a side holds, checked against the bag of this moment. */
  function change(lots, coins) {
    draft = { lots, coins, ready: false };
    message = null;
    redraw?.();
    send();
  }
  function setLot(stackId, qty) {
    const stack = items().find(s => s.id === stackId), { lots, coins } = mine(), old = lots.find(l => l.stack === stackId), n = Math.max(0, Math.min(qty, stack?.qty ?? 0, 999));
    if (!old && n && lots.length >= TRADE.lots) { message = { text: `There is room for ${TRADE.lots} things on each side.`, bad: true }; redraw?.(); return; }
    if ((old?.qty ?? 0) === n) return;
    app.audio.play('economy:trade-put');
    change(old ? lots.flatMap(l => (l !== old ? [l] : n ? [{ ...l, qty: n }] : [])) : [...lots, { stack: stackId, item: stack.item, qty: n, meta: stack.meta ?? null }], coins);
  }
  async function send() {
    if (sending) return;
    sending = true;
    while (table && draft) {
      const pause = last + GAP_MS - performance.now();
      if (pause > 0) await new Promise(r => setTimeout(r, pause));
      if (!table || !draft) break;
      const now = draft, { trade } = table;
      last = performance.now();
      try { await ask('trade-put', { trade, lots: now.lots.map(({ stack, qty }) => ({ stack, qty })), coins: now.coins }); } catch (err) { if (table?.trade === trade) { message = { text: err.message, bad: true }; app.audio.play('ui:error'); } if (draft === now) draft = null; }
      if (draft === now) draft = null;
    }
    sending = false;
    redraw?.();
  }
  async function ready(on) {
    if (!table || draft) return;
    const { trade, version } = table;
    if (on) app.audio.play('economy:trade-lamp');
    try { await ask('trade-ready', { trade, version, ready: on }); } catch (err) { if (table?.trade === trade) { message = { text: err.message, bad: true }; redraw?.(); } }
  }

  /** One thing from close by, with its story, before anybody agrees to it. */
  async function lookCloser(lot, title) {
    const turning = pictures.turntable(lot.item, { size: 224, meta: lot.meta });
    const past = Number.isInteger(lot.meta?.no) ? eco.artifacts?.about?.(lot.item, lot.meta.no) : null;
    try {
      await app.ui.dialog({ title, body: h('div.economy-closer', null, h('div.economy-board-stage', { data: { rarity: defOf(lot.item)?.rarity ?? 'common' } }, turning.el, lot.qty > 1 ? h('span.economy-board-many.num', null, `×${fmt(lot.qty)}`) : null), cards.about(lot), past instanceof Node ? past : null), actions: [{ id: 'ok', label: 'Back to the table', primary: true }] });
    } finally { turning.stop(); }
  }

  // ── the panel ───────────────────────────────────────────────────────────
  const panel = app.ui.panel({
    id: 'economy.trade', title: 'Trade', icon: 'handshake', size: 'lg',
    mount(el) {
      if (!table) return undefined;
      const { trade, other } = table, slots = new Map(), bag = new Map();
      const name = own => (own ? 'What you give' : other.name);
      let picked = null, typing = 0, ticked = 0, count = 0, agreed = -TWICE_MS, held = false;         // held: the big button had the focus when it went to rest

      const side = (name, color, own) => {
        const lamp = h('span.economy-lamp', null, h('i', { 'aria-hidden': 'true' }), h('span')), grid = h('div.economy-slots', { role: 'group', 'aria-label': own ? 'What you give' : `What ${name} gives` });
        for (let i = 0; i < TRADE.lots; i++) grid.append(h('div.economy-slot-free'));
        const coins = own ? h('input', { type: 'number', min: 0, inputmode: 'numeric', placeholder: '0', 'aria-label': 'Coins you give', oninput() { clearTimeout(typing); typing = setTimeout(putCoins, TYPE_MS); }, onchange: () => putCoins(), onkeydown(e) { if (e.key === 'Enter') putCoins(); } }) : h('b.num');
        const root = h('section.economy-half', { class: own ? 'is-mine' : 'is-theirs' }, h('header', null, h('i.dot', { style: { '--tone': color } }), h('h3', null, name), lamp), grid,
          h('div.economy-half-coins', null, h('span.coins', { 'aria-hidden': 'true' }), coins, h('span.sub', null, own ? null : 'coins')));
        return { root, lamp, grid, coins, purse: root.querySelector('.economy-half-coins .sub') };
      };
      const left = side('You', app.store.get('me')?.color ?? '#8d8799', true), right = side(other.name, other.color, false);
      const clock = h('div.economy-clock', { 'aria-hidden': 'true' }), say = h('p.economy-table-say', { role: 'status' });
      const tools = h('div.economy-lot-tools', { hidden: true }), strip = h('div.economy-tiles.economy-strip', { role: 'group', 'aria-label': 'Your bag' }), below = h('div.economy-below');
      const key = h('button.primary.big', { onclick() {
        const on = !table?.you.ready;
        if (on) agreed = performance.now(); else if (performance.now() - agreed < TWICE_MS) return;
        ready(on);
      } });
      el.classList.add('economy-trade-body');
      el.replaceChildren(h('div.economy-table', null, left.root, clock, right.root), below, h('footer.economy-trade-foot', null, say, key));

      function putCoins() {
        clearTimeout(typing);
        typing = 0;
        if (!table) return;
        const have = app.store.get('coins', 0), n = Math.max(0, Math.min(have, Math.floor(Number(left.coins.value) || 0)));
        if (Number(left.coins.value) > have) message = { text: `You have ${fmt(have)} coins.`, bad: true };
        if (n !== mine().coins) { const said = message; app.audio.play('economy:trade-put'); change(mine().lots, n); message = said; }
        if (left.coins.value !== '' || n) left.coins.value = n || '';
        redraw?.();
      }

      /** Slots stay the same elements while the thing stays, so pictures do not blink and the focus is kept. */
      function drawSide(part, data, own) {
        const seen = new Set();
        data.lots.forEach((lot, i) => {
          const id = `${own ? 'a' : 'b'}${lot.stack}${JSON.stringify(lot.meta ?? null)}`;
          seen.add(id);
          let slot = slots.get(id);
          if (!slot) {
            const qty = h('span.economy-qty.num');
            slot = { qty, el: h('button.economy-slot', { data: { rarity: defOf(lot.item)?.rarity ?? 'common' }, onclick: () => { if (own) { picked = picked === lot.stack ? null : lot.stack; draw(); } else lookCloser(slot.lot, `What ${name(false)} gives`); } }, pictures.picture(lot.item, 72, lot.meta), qty, h('span.economy-name', null, cards.title(lot.item)), cards.number(lot.meta)) };
            slots.set(id, slot);
          }
          slot.lot = lot;
          slot.qty.textContent = lot.qty > 1 ? `×${fmt(lot.qty)}` : '';
          slot.el.setAttribute('aria-label', `${many(lot.item, lot.qty)}${Number.isInteger(lot.meta?.no) ? `, No. ${lot.meta.no}` : ''}. ${own ? 'Change or take off' : 'Look closer'}`);
          if (own) slot.el.setAttribute('aria-pressed', String(picked === lot.stack));
          if (part.grid.children[i] !== slot.el) part.grid.insertBefore(slot.el, part.grid.children[i]);
        });
        for (const [id, slot] of slots) if (id[0] === (own ? 'a' : 'b') && !seen.has(id)) { slot.el.remove(); slots.delete(id); }
        while (part.grid.children.length > TRADE.lots) part.grid.lastChild.remove();
        while (part.grid.children.length < TRADE.lots) part.grid.append(h('div.economy-slot-free'));
        part.lamp.classList.toggle('is-on', data.ready);
        part.lamp.lastChild.textContent = data.ready ? 'Agreed' : 'Not yet';
        part.root.classList.toggle('is-ready', data.ready);
      }

      function drawTools() {
        const lot = mine().lots.find(l => l.stack === picked), have = items().find(s => s.id === picked)?.qty ?? 0;
        if (!lot) { picked = null; tools.hidden = true; return; }
        const put = n => () => setLot(lot.stack, n), focus = tools.contains(document.activeElement) ? document.activeElement.dataset.do : null;
        const b = (what, label, n, off = false) => h('button.small', { data: { do: what }, disabled: off, onclick: n }, label);
        tools.replaceChildren(h('strong', null, cards.title(lot.item)),
          ...(have > 1 ? [h('div.economy-steps', null, h('button.small.square', { data: { do: 'less' }, 'aria-label': 'One less', disabled: lot.qty <= 1, onclick: put(lot.qty - 1) }, icon('minus', 18)), h('span.num', null, `${fmt(lot.qty)} of ${fmt(have)}`),
            h('button.small.square', { data: { do: 'more' }, 'aria-label': 'One more', disabled: lot.qty >= Math.min(have, 999), onclick: put(lot.qty + 1) }, icon('plus', 18))), b('all', 'All', put(have), lot.qty >= Math.min(have, 999))] : []),
          b('look', 'Look closer', () => lookCloser(lot, name(true))), b('off', 'Take off', put(0)));
        tools.hidden = false;
        if (focus) tools.querySelector(`[data-do=${focus}]:not(:disabled)`)?.focus();
      }

      function drawBag() {
        el.classList.toggle('is-taking', !!table.give);               // nothing to put down: on a phone the own half gives its room to the reason
        if (table.give) {
          // What is possible all the same is said beside the big button.
          if (below.dataset.why !== table.give) { below.dataset.why = table.give; bag.clear(); below.replaceChildren(eco.board.notice?.(table.give) ?? h('p', null, table.give)); }
          return;
        }
        if (below.dataset.why !== '') { below.dataset.why = ''; below.replaceChildren(tools, strip); }
        const list = items().filter(s => defOf(s.item) && tradable(defOf(s.item))).reverse(), here = new Set(list.map(s => s.id));
        for (const [id, t] of bag) if (!here.has(id)) { t.el.remove(); bag.delete(id); }
        list.forEach((s, i) => {
          const rest = s.qty - onTable(s.id), face = JSON.stringify([rest, s.meta]);
          let t = bag.get(s.id);
          if (!t || t.face !== face) {
            const el = cards.tile({ item: s.item, qty: rest, meta: s.meta, disabled: rest < 1, sub: rest < 1 ? 'On the table' : null, onclick: () => { picked = s.id; setLot(s.id, onTable(s.id) + 1); } }), focused = t?.el === document.activeElement;
            t?.el.replaceWith(el);
            bag.set(s.id, t = { el, face });
            if (focused) { if (rest > 0) el.focus({ preventScroll: true }); else tools.querySelector('[data-do=off]')?.focus({ preventScroll: true }); }
          }
          if (strip.children[i] !== t.el) strip.insertBefore(t.el, strip.children[i] ?? null);
        });
        if (!list.length && !strip.querySelector('.empty')) strip.replaceChildren(cards.empty('backpack', 'There is nothing in your bag that you could give. Coins work too.'));
        else if (list.length) strip.querySelector('.empty')?.remove();
      }

      function draw() {
        if (table?.trade !== trade) return;
        const you = mine(), them = table.other, bare = !you.lots.length && !you.coins && !them.lots.length && !them.coins;
        drawSide(left, you, true);
        drawSide(right, them, false);
        if (document.activeElement !== left.coins && !typing) left.coins.value = you.coins || '';
        left.coins.disabled = !!table.give;
        left.purse.textContent = `of ${fmt(app.store.get('coins', 0))}`;
        right.coins.textContent = fmt(them.coins);
        right.root.classList.toggle('has-coins', them.coins > 0);
        if (flash) { flash = false; right.root.classList.remove('is-changed'); void right.root.offsetWidth; right.root.classList.add('is-changed'); }
        drawBag();
        if (!table.give) drawTools();

        const resting = performance.now() < restUntil, gift = !you.lots.length && !you.coins, given = !them.lots.length && !them.coins;
        key.textContent = table.closes ? 'Stop' : you.ready ? 'Wait, not yet' : resting && message ? 'Look again' : bare ? 'Agree' : gift ? 'Accept the gift' : given ? 'Give it away' : 'Agree to this swap';
        key.classList.toggle('primary', !you.ready);
        held ||= document.activeElement === key;
        key.disabled = !you.ready && (bare || !!draft || resting);
        if (!key.disabled) { if (held && document.activeElement === document.body) key.focus({ preventScroll: true }); held = false; }
        say.classList.toggle('is-bad', !!message?.bad);
        say.textContent = message?.text ?? (table.closes ? 'You both agreed. The swap comes in a moment.' : you.ready ? `Waiting for ${them.name} to agree.` : them.ready ? `${them.name} agrees to what lies here now.`
          : bare && table.give ? (them.may ? `${them.name} can put something down for you.` : 'Neither of you can trade yet.')
            : bare && !them.may ? `${them.name} cannot give anything back yet. What you put down is a gift.` : bare ? 'Choose things from your bag to put them down. After every change you both agree again.' : given ? 'You get nothing for this. Agree only if it is a gift.' : 'Nothing is swapped before you both agree.');
        tick();
      }
      function tick() {
        const left = table?.closes ? table.closes - app.net.now() : 0, n = left > 0 ? Math.min(3, Math.ceil(left / 1000)) : 0;
        clock.classList.toggle('is-running', !!table?.closes);
        clock.style.setProperty('--gone', `${table?.closes ? Math.min(1, 1 - left / COUNT_MS) * 360 : 0}deg`);
        if (n !== ticked || !clock.firstChild) { ticked = n; clock.replaceChildren(n ? h('b.num', null, n) : icon('arrow-left-right', 28)); if (n) app.audio.play('economy:trade-tick'); }
        if (table?.closes && !count) count = setInterval(tick, 80);
        else if (!table?.closes && count) { clearInterval(count); count = 0; }
      }

      redraw = draw;
      const offs = [app.store.on('items', draw), app.store.on('coins', draw)];
      draw();
      return () => {
        offs.forEach(fn => fn());
        clearInterval(count); clearTimeout(typing);
        redraw = null;
        if (table?.trade !== trade) return;      // it ended by itself
        table = draft = message = null;
        ask('trade-leave', { trade }).catch(() => {});       // the line is gone: the server has cleared the table already
      };
    },
  });

  return {
    ask: begin,
    start() {
      if (app.tryUse('social')?.ask) return;
      const when = () => !!ownCard;
      app.input.action('economy.yes', { label: 'Say yes to a question', group: 'People', keys: ['KeyY'], when }, { down: () => ownCard?.answer('onYes') });
      app.input.action('economy.no', { label: 'Say no to a question', group: 'People', keys: ['KeyN'], when }, { down: () => ownCard?.answer('onNo') });
    },
  };
}
