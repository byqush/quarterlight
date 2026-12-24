// The page Letters in the People panel: envelopes on a dark desk, one letter on paper, and the sheet you write on. Owner: W10.5.
import { MOST } from '../shared/messages.js';

const SVG = 'http://www.w3.org/2000/svg';
const HEX = /^#[0-9a-f]{6}$/i;
const REVEAL = 620, NEXT_GIFT = 170;     // ms until the first gift falls out, and between two of them
const LEAVES = 430;                      // ms a letter needs to fly off
const REST = 1200;                       // ms the button Send rests when it has just begun to mean another letter
const MANY = 45;                         // letters from which on the page says that the box has an end

let serial = 0;

export function createLettersPage(c, box) {
  const { app, kit } = c, { h, icon } = app.ui;
  const calm = () => app.ui.root.classList.contains('calm');
  const coins = n => h('span.coins', null, n.toLocaleString('en-US'));
  const toneOf = l => (HEX.test(l.from?.color) ? l.from.color : 'var(--bulb)');
  const itemOf = id => app.reg.items.get(id);

  // ── small pieces ────────────────────────────────────────────────────────
  function svg(tag, attrs, ...children) {
    const el = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    el.append(...children);
    return el;
  }

  /** A round postmark: the world on the upper arc, the day in the middle, waves that run over the stamp. */
  function postmark(l) {
    const id = `social-mark-${++serial}`, day = new Date(l.at), name = (l.world || (l.from ? 'Somewhere' : 'Overglass')).toUpperCase(), short = name.length > 20 ? `${name.slice(0, 19)}…` : name;
    const text = (y, size, words) => svg('text', { x: 40, y, 'text-anchor': 'middle', 'font-size': size }, words);
    const wave = y => svg('path', { d: `M76 ${y} q6 -5 12 0 t12 0 t12 0 t12 0 t12 0`, fill: 'none' });
    return svg('svg', { class: 'social-postmark', viewBox: '0 0 138 80', role: 'img', 'aria-label': `Posted in ${l.world || 'an unknown place'}` },
      svg('path', { id, d: 'M13 41 A27 27 0 0 1 67 41', fill: 'none', stroke: 'none' }),
      svg('circle', { cx: 40, cy: 40, r: 37, fill: 'none' }), svg('circle', { cx: 40, cy: 40, r: 23.5, fill: 'none', 'stroke-width': 1 }),
      svg('text', { 'font-size': short.length > 14 ? 8 : 10, 'letter-spacing': short.length > 14 ? 0.2 : 1 }, svg('textPath', { href: `#${id}`, startOffset: '50%', 'text-anchor': 'middle' }, short)),
      text(38, 13, day.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }).toUpperCase()), text(50, 10, String(day.getFullYear())),
      text(72, 7, '◆'), wave(26), wave(36), wave(46), wave(56));
  }
  /** The sender's face on a stamp with a perforated edge. The house has a lamp on its stamps. */
  const stamp = l => h('span.social-stamp', { style: { '--tone': toneOf(l) }, 'aria-hidden': 'true' }, h('span.social-stamp-face', null, l.from ? kit.face(l.from, 56) : icon('lamp-desk', 30)));

  /** A picture of a thing: clothes from the wardrobe, the rest from the economy, or a plain sign when neither can draw it. */
  function picture(itemId, size) {
    const def = itemOf(itemId), economy = app.tryUse('economy'), avatars = app.tryUse('avatars');
    const other = () => (economy?.picture ? economy.picture(itemId, size) : icon(def?.icon ?? 'package', size * 0.6));
    if (def?.kind !== 'wearable' || !avatars?.picture) return h('span.social-gift-pic', { style: { '--size': `${size / 16}rem` } }, other());
    const el = h('span.social-gift-pic', { style: { '--size': `${size / 16}rem` } });
    avatars.picture(itemId, size * 2).then(url => { el.replaceChildren(h('img', { src: url, alt: '', draggable: 'false' })); }).catch(() => { el.replaceChildren(other()); });
    return el;
  }
  const rarity = id => ({ '--tone': `var(--${itemOf(id)?.rarity ?? 'common'})` });

  // ── the box ─────────────────────────────────────────────────────────────
  function envelope(l, go) {
    const words = l.text.split('\n').find(Boolean) ?? '', extra = l.coins || l.gifts.length;
    return h('button.social-envelope', {
      style: { '--tone': toneOf(l) }, data: { state: l.opened ? 'read' : 'new', letter: l.id, keep: l.id }, onclick: () => go({ read: l.id }),
      'aria-label': `${l.opened ? 'Letter' : 'Unread letter'} from ${l.name}, ${kit.ago(l.at)}${extra ? ', with gifts' : ''}`,
    },
    stamp(l), postmark(l),
    h('span.social-envelope-name', null, l.name),
    h('span.social-envelope-line', null, l.opened ? words : 'Not opened yet'),
    h('span.social-envelope-foot', null, h('span.grow', null, kit.ago(l.at)), l.coins ? h('span.social-envelope-has', null, icon('coins', 15), l.coins) : null,
      l.gifts.length ? h('span.social-envelope-has', null, icon('gift', 15), l.gifts.length) : null));
  }

  /** For somebody who has nobody to write to yet. */
  const friendsFirst = () => kit.empty('users', 'Letters go to your friends, to your Row and to people who wrote to you. Walk up to somebody and make friends first.',
    kit.button('Friends', () => c.people.open('friends'), { icon: 'heart-handshake', small: false }));

  function drawBox(el, go) {
    const draw = () => {
      const { letters } = box, unread = letters.filter(l => !l.opened).length, started = box.started();
      const write = kit.button(started ? `Go on writing to ${started.to.name}` : 'Write a letter', () => go({ write: true, to: started?.to }), { icon: 'feather', kind: 'primary', small: false });
      write.dataset.keep = 'write';
      // What was begun waits. Without this the only way to a second letter would be to put another name on the first one.
      const other = started ? kit.button('Another letter', () => go({ write: true, other: true }), { icon: 'feather', kind: 'ghost', small: false }) : null;
      if (other) other.dataset.keep = 'other';
      if (!box.loaded) { el.replaceChildren(kit.empty('mail', 'Your letters are on their way.')); return; }
      if (!letters.length && !started && !box.people().length) { el.replaceChildren(friendsFirst()); return; }
      if (!letters.length) {
        el.replaceChildren(kit.empty('mail-open', 'No letters yet. Write one, and you may well get an answer. Letters reach your friends and your Row even when they are away.', ...[write, other].filter(Boolean)));
        return;
      }
      el.replaceChildren(
        h('header.social-letters-top', null, h('div.grow', null, h('h3', null, unread ? `${unread} unread` : 'All read'),
          letters.length >= MANY ? h('p.sub', null, `${letters.length} of ${box.most} places are taken. When the box is full, the oldest letter you have read makes room.`) : null), other, write),
        h('div.social-desk', null, letters.map(l => envelope(l, go))));
    };
    draw();
    const keep = kit.keepFocus(el), redraw = () => keep(draw);
    const offs = [box.on(redraw), app.net.on('social.friends', redraw), app.net.on('social.row', redraw)];       // whom one can write to decides what an empty box says
    return () => { for (const off of offs) off(); };
  }

  // ── reading ─────────────────────────────────────────────────────────────
  function gift(view, i) {
    return h('div.social-gift', { style: { ...view.style, '--i': i } }, view.picture, h('strong', null, view.title), view.sub ? h('span', null, view.sub) : null);
  }

  function drawLetter(el, go, id) {
    const l = box.get(id);
    if (!l) { go({}); return null; }
    const news = !l.opened, timers = [], still = calm(), views = [];
    if (l.coins) views.push({ sound: 'coin:many', picture: h('i.social-coin', { 'aria-hidden': 'true' }), title: `${l.coins.toLocaleString('en-US')} coins`, style: { '--tone': 'var(--bulb)' } });
    for (const g of l.gifts) views.push({ sound: 'social:gift', picture: picture(g.item, 72), title: itemOf(g.item)?.title ?? 'Something unknown', sub: g.qty > 1 ? `×${g.qty}` : null, style: rarity(g.item) });

    async function away() {
      if (!await app.ui.confirm(`Throw this letter away?\nIt cannot be brought back.${l.coins || l.gifts.length ? ' What came with it stays yours.' : ''}`, { yes: 'Throw away', no: 'Keep it', danger: true })) return;
      await box.drop(l);
      app.audio.play('social:paper');
      go({});
    }
    el.append(h('div.social-reading', { class: news && !still ? 'is-new' : null },
      h('header.social-letters-top', null, kit.button('All letters', () => go({}), { icon: 'arrow-left', kind: 'ghost' }), h('span.grow'),
        l.from ? kit.button('Answer', () => go({ write: true, to: l.from }), { icon: 'reply', kind: 'good' }) : null,
        kit.button('', away, { icon: 'trash-2', kind: 'danger', title: 'Throw away' })),
      h('article.social-paper', { style: { '--tone': toneOf(l) }, tabindex: '-1' },
        h('header', null, h('div.grow', null, h('p.social-paper-date', null, new Date(l.at).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })),
          h('p.social-paper-dear', null, `Dear ${app.store.get('me')?.name ?? 'you'},`)), stamp(l), postmark(l)),
        h('p.social-paper-text', null, l.text), h('p.social-paper-name', null, l.name)),
      views.length ? h('section.social-gifts', { 'aria-label': 'Gifts' }, views.map(gift), h('p.social-gifts-note', null, icon('check', 18), 'Already yours. The letter only tells you what came with it.')) : null,
      news && !still ? h('div.social-opening', { 'aria-hidden': 'true' }, h('i.social-opening-flap')) : null));

    if (news) {
      box.open(l);
      app.audio.play('social:paper');
      views.forEach((v, i) => timers.push(setTimeout(() => app.audio.play(v.sound), still ? i * NEXT_GIFT : REVEAL + i * NEXT_GIFT + 130)));
    }
    return () => { for (const t of timers) clearTimeout(t); };
  }

  // ── writing ─────────────────────────────────────────────────────────────
  function choosePerson(place, chosen) {
    const all = box.people();
    if (!all.length) { place.replaceChildren(friendsFirst()); return; }
    const list = h('div.list.social-letter-people'), search = h('input', { type: 'search', placeholder: 'Find a name', 'aria-label': 'Find a name', oninput: () => fill() });
    function fill() {
      const word = search.value.trim().toLowerCase(), hits = all.filter(p => p.person.name.toLowerCase().includes(word));
      list.replaceChildren(...hits.length ? hits.map(({ person, how }) => h('button.item', { data: { user: person.id }, onclick: () => chosen(person) }, kit.face(person, 40),
        h('span.item-main', null, h('span.social-name', null, h('span.item-title', null, person.name), kit.tag(person.row)), h('span.item-sub', null, how)), icon('chevron-right', 18)))
        : [h('p.sub', null, `Nobody you can write to is called "${search.value.trim()}".`)]);
    }
    fill();
    const title = h('h3', { tabindex: '-1' }, 'Who is it for?');
    place.replaceChildren(...[title, all.length > 6 ? h('label.search', null, icon('search'), search) : null, list].filter(Boolean));
    (all.length > 6 ? search : title).focus({ preventScroll: true });
  }

  /** Coins and up to three things. Draws itself again when the bag changes. */
  function envelopeTray(el) {
    const { draft } = box;
    let picking = false, rule = box.noGifts;
    const redraw = kit.keepFocus(el, () => el);                // plus and minus are drawn anew with every press
    const bag = () => (app.store.get('items') ?? []).filter(x => !x.equipped && itemOf(x.item) && itemOf(x.item).tradable !== false);
    const purse = () => Math.min(MOST.coins, app.store.get('coins') ?? 0);

    /** The writer has changed what is in the envelope, not the bag by itself. */
    function change() { draft.touched = true; redraw(draw); }
    function setQty(g, n, max) { g.qty = Math.max(1, Math.min(max, 999, n)); change(); }
    function slot(g) {
      const stack = bag().find(x => x.id === g.stack), title = itemOf(stack.item).title;
      return h('div.social-slot.is-full', { style: rarity(stack.item) }, picture(stack.item, 60), h('strong', null, title),
        stack.qty > 1 ? h('div.social-qty', null, h('button.small.square', { onclick: () => setQty(g, g.qty - 1, stack.qty), disabled: g.qty < 2, 'aria-label': 'One less', data: { keep: `less ${g.stack}` } }, icon('minus', 14)),
          h('span.num', null, g.qty), h('button.small.square', { onclick: () => setQty(g, g.qty + 1, stack.qty), disabled: g.qty >= Math.min(999, stack.qty), 'aria-label': 'One more', data: { keep: `more ${g.stack}` } }, icon('plus', 14))) : null,
        h('button.ghost.small.square.social-slot-out', { onclick: () => { draft.gifts = draft.gifts.filter(x => x !== g); change(); }, data: { keep: `out ${g.stack}` }, 'aria-label': `Take ${title} out`, title: 'Take out' }, icon('x', 16)));
    }
    function picker() {
      const free = bag().filter(x => !draft.gifts.some(g => g.stack === x.id));
      if (!free.length) return h('p.sub.social-picker-none', null, 'There is nothing in your bag that you could give away. What you wear stays on you.');
      return h('div.social-picker', { role: 'group', 'aria-label': 'Your bag' }, free.map(x => h('button.social-pick', {
        style: rarity(x.item), title: itemOf(x.item).title, onclick: () => { draft.gifts.push({ stack: x.id, qty: 1 }); picking = false; change(); app.audio.play('social:gift'); },
      }, picture(x.item, 52), h('span', null, itemOf(x.item).title), x.qty > 1 ? h('b.num', null, `×${x.qty}`) : null)));
    }
    function draw() {
      const there = new Map(bag().map(x => [x.id, x]));
      draft.gifts = draft.gifts.filter(g => there.has(g.stack));
      for (const g of draft.gifts) g.qty = Math.min(g.qty, there.get(g.stack).qty);
      draft.coins = Math.min(draft.coins, purse());
      if (box.noGifts) {
        draft.gifts = []; draft.coins = 0;
        el.replaceChildren(h('p.social-tray-no', null, icon('lock', 18), box.noGifts));
        return;
      }
      const input = h('input', { type: 'number', min: 0, max: purse(), step: 1, value: draft.coins || '', placeholder: '0', disabled: !purse(), 'aria-label': 'Coins to send',
        oninput: () => { draft.touched = true; draft.coins = Math.max(0, Math.min(purse(), Math.floor(input.valueAsNumber) || 0)); }, onchange: () => { input.value = draft.coins || ''; } });
      const empty = MOST.gifts - draft.gifts.length;
      el.replaceChildren(
        h('div.social-tray-coins', null, h('span.label', null, 'Coins'), h('label.social-coin-field', null, h('span.coins', { 'aria-hidden': 'true' }), input), h('span.sub', null, purse() ? `up to ${purse().toLocaleString('en-US')}` : 'none in your purse')),
        h('div.social-tray-things', null, h('span.label', null, `Things, up to ${MOST.gifts}`), h('div.social-slots', null, draft.gifts.map(slot),
          empty ? h('button.social-slot', { 'aria-expanded': String(picking), data: { keep: 'bag' }, onclick: () => { picking = !picking; redraw(draw); } }, icon(picking ? 'x' : 'plus', 22), h('span', null, picking ? 'Close the bag' : 'From your bag')) : null)),
        ...picking ? [picker()] : []);
      if (picking) el.lastChild.scrollIntoView({ block: 'nearest' });
    }
    draw();
    const again = () => redraw(draw);
    const offs = [app.store.on('items', again), app.store.on('coins', () => { if (!el.contains(document.activeElement) || document.activeElement.localName !== 'input') again(); }), box.on(() => { if (box.noGifts !== rule) { rule = box.noGifts; again(); } })];
    return () => { for (const off of offs) off(); };
  }

  /** other: a letter to somebody who is still to be chosen, while the one that was begun stays as it is. */
  function drawWriting(el, go, { to, other }) {
    if (to) box.writeTo(to);                                  // before the draft is read: what was begun for somebody else is laid aside
    const { draft } = box, offs = [];
    const place = h('div.social-writing');
    el.append(h('header.social-letters-top', null, kit.button('All letters', () => go({}), { icon: 'arrow-left', kind: 'ghost' }), h('span.grow')), place);
    box.load().catch(() => {});                               // who may send gifts can have changed since the box was read

    function sheet() {
      const count = h('span.num.social-count-left'), send = kit.button('Send', post, { icon: 'send', kind: 'primary', small: false });
      const area = h('textarea', { data: { autofocus: '' }, maxlength: MOST.letterText, value: draft.text, placeholder: 'What would you like to tell?', 'aria-label': 'Your letter', oninput: () => { draft.text = area.value; ready(); } });
      const tray = h('section.social-tray', { 'aria-label': 'Gifts', tabindex: '-1' });
      let busy = false;
      const foot = h('p.sub.grow', { role: 'status' });
      /** Beside the button, where it is read before the next press: messages in the corner wait for each other. */
      function note(text) {
        foot.classList.toggle('is-news', Boolean(text));
        foot.textContent = text ?? (box.noGifts ? '' : 'Once you press Send, gifts cannot be taken back.');
      }
      const ready = () => { send.disabled = busy || !draft.text.trim(); count.textContent = `${draft.text.length} / ${MOST.letterText}`; };
      const page = h('div.social-paper.is-blank', null,
        h('header', null, h('p.social-paper-dear.grow', null, `Dear ${draft.to.name},`), h('button.social-paper-to', { onclick: () => { stop(); choosePerson(place, take); }, title: 'Write to somebody else' }, kit.face(draft.to, 32), h('span', null, 'Change'))),
        area, h('footer', null, h('p.social-paper-name', null, app.store.get('me')?.name ?? ''), count));

      async function post() {
        const name = draft.to.name;
        note(null);
        area.disabled = busy = true;
        try { await box.send(); } catch (err) {
          if (!err.first) throw err;
          note(err.message);
          area.disabled = false;
          await new Promise(done => setTimeout(done, REST));  // Send means something new now: the second half of a double click must not press it
          return;
        } finally { area.disabled = busy = false; }
        app.audio.play('social:stamp');
        app.ui.toast(`${name} has your letter.`, { kind: 'good', icon: 'mail-check' });
        if (calm() || !place.isConnected) { if (place.isConnected) go({}); return; }
        place.classList.add('is-leaving');
        const timer = setTimeout(() => go({}), LEAVES);
        offs.push(() => clearTimeout(timer));
      }
      place.replaceChildren(page, tray, h('div.social-writing-foot', null, foot, send));
      note(null);
      offs.push(envelopeTray(tray));
      ready();
      area.focus();
    }
    const stop = () => { for (const off of offs.splice(0)) off(); };
    const take = person => { draft.to = person; sheet(); };
    if (other) choosePerson(place, person => go({ write: true, to: person })); else if (draft.to) sheet(); else choosePerson(place, take);
    return stop;
  }

  // ── one page, three views ───────────────────────────────────────────────
  return function mount(el, data) {
    let off = null, was = null;                              // was: the letter that was read last
    function go(to) {
      const inside = off !== null && (el.contains(document.activeElement) || document.activeElement === document.body);
      off?.();
      off = null;
      const view = h('div.social-letters', { tabindex: '-1', data: { view: to.write ? 'write' : to.read ? 'read' : 'box' } });
      el.replaceChildren(view);
      if (el.parentElement) el.parentElement.scrollTop = 0;
      const end = to.write ? drawWriting(view, go, to) : to.read ? drawLetter(view, go, to.read) : drawBox(view, go);
      if (view.isConnected) off = end; else end?.();          // the view sent us on while it was being drawn
      view.querySelector('.social-paper[tabindex]')?.focus({ preventScroll: true });
      // The button that turned the page is gone. The keyboard goes on at the letter that was open, or at the beginning of this page.
      if (inside && view.isConnected && document.activeElement === document.body) ([...view.querySelectorAll('[data-letter]')].find(b => b.dataset.letter === was) ?? view).focus({ preventScroll: true });
      if (to.read) was = to.read;
    }
    go(data ?? {});
    return () => off?.();
  };
}
