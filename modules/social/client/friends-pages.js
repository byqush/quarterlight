// The pages "Friends" and "Here" of the People panel. Rows are changed in place, so nothing jumps while somebody comes, goes or walks. Owner: W10.2.
import { FLAGS } from '../../../shared/constants.js';

const CLOCK = 20000, STEPS = 500, NEWS = 5000;       // ms between two looks at "5 minutes ago", at the distances, and at who is in other worlds
const BESIDE = 3, CLOSE = 'Right beside you';      // metres: closer than this needs no number

const byName = (a, b) => a.name.localeCompare(b.name);

/**
 * Sections of rows that stay the same elements for as long as they look the same.
 * draw([{ id, title, rows: [{ key, sig, make() }] }]): make is called again only when sig has changed. The focus follows its row,
 * and never lands on another button that does something: the second half of a double press on "Add friend" would press "Take back".
 */
function createSections(h, page, ids) {
  const rows = new Map(), sections = new Map();
  let focus = null;                      // { el, key, act } of the button that was used last
  for (const id of ids) {
    const title = h('span'), count = h('span.social-friend-count.num'), list = h('div.list');
    const el = h('section', { hidden: true, data: { section: id } }, h('h3', null, title, count), list);
    sections.set(id, { el, title, count, list });
    page.append(el);
  }
  page.addEventListener('focusin', e => {
    const row = e.target.closest('[data-key]');
    focus = row ? { el: e.target, key: row.dataset.key, act: e.target.dataset.act } : null;
  });

  const lines = () => [...page.querySelectorAll('[data-key]')];
  function keepFocus(had, at) {
    if (!had || document.activeElement === had.el || (had.el.isConnected && had.el.disabled)) return;          // a button that waits takes the focus back itself
    const row = rows.get(had.key)?.el, all = lines(), name = el => el?.querySelector('.social-link');
    const next = (had.act && row?.querySelector(`[data-act="${had.act}"]`)) || name(row) || name(all[Math.min(at, all.length - 1)]) || page.closest('.panel');
    next?.focus({ preventScroll: true });
  }

  return {
    draw(wanted) {
      const active = document.activeElement, seen = new Set();
      const had = focus && (focus.el === active || focus.el.disabled || !focus.el.isConnected) && (active === document.body || page.contains(active)) ? focus : null;
      const at = had ? Math.max(0, lines().findIndex(el => el.dataset.key === had.key)) : 0;
      for (const { id, title, rows: list } of wanted) {
        const s = sections.get(id);
        if (s.title.textContent !== title) s.title.textContent = title;
        s.count.textContent = id === 'found' ? '' : list.length || '';
        s.el.hidden = !list.length;
        let at = s.list.firstChild;
        for (const r of list) {
          seen.add(r.key);
          const old = rows.get(r.key);
          let el = old?.el;
          if (old?.sig !== r.sig) {
            el = r.make();
            el.dataset.key = r.key;
            if (at === old?.el) { at.replaceWith(el); at = el; } else old?.el.remove();
            rows.set(r.key, { sig: r.sig, el });
          }
          if (el === at) at = at.nextSibling; else s.list.insertBefore(el, at);
        }
      }
      for (const [key, r] of rows) if (!seen.has(key)) { r.el.remove(); rows.delete(key); }
      keepFocus(had, at);
    },
    get: key => rows.get(key)?.el ?? null,
  };
}

const capital = text => text[0].toUpperCase() + text.slice(1);

export function createFriendPages(c, f) {
  const { app, kit } = c, { h, icon } = app.ui;

  const away = p => Math.hypot(p.x - app.player.x, p.y - app.player.y, p.z - app.player.z);

  // ── buttons ─────────────────────────────────────────────────────────────
  /** act names the button, so the focus finds it again when its row is drawn anew. */
  const button = (act, label, fn, opts) => { const el = kit.button(label, fn, opts); el.dataset.act = act; return el; };
  const small = (act, name, title, fn) => button(act, null, fn, { icon: name, kind: 'ghost', title });
  const whisper = p => small('whisper', 'ear', `Whisper to ${p.name}`, () => { app.ui.closeAll(); return c.chat.whisper(p.id); });
  const letter = p => small('letter', 'mail', `Write ${p.name} a letter`, () => c.letters.write(p.id));
  const end = p => { const el = small('end', 'user-minus', `End the friendship with ${p.name}`, () => f.drop(p.id)); el.classList.add('social-friend-end'); return el; };
  const goTo = (p, label) => button('join', label, () => f.join(p.id), { kind: 'good', title: `Stand next to ${p.name}` });

  const askOver = p => button('call', 'Ask to come', () => f.call(p.id, p.name), { title: `Ask ${p.name} to come here` });
  /** Only beside somebody who is muted: the way back, also when they are in another world. In words, because an ear without a stroke stands beside it and means whispering. */
  const unmute = p => (c.mutes.has(p.id) ? button('unmute', 'Take the mute back', () => c.mutes.set(p, false), { kind: 'ghost', title: `${p.name} is muted for you` }) : null);

  /** What one can do with somebody who is not a friend yet. */
  const approach = (p, bond) => (bond === 'asks'
    ? [button('yes', 'Accept', () => f.answer(p.id, true), { kind: 'good' }), button('no', 'No thanks', () => f.answer(p.id, false), { kind: 'ghost' })]
    : bond === 'sent' ? [button('back', 'Take back', () => f.cancel(p.id), { kind: 'ghost', title: `Take back your request to ${p.name}` })]
      : [button('ask', 'Add friend', () => f.ask(p.id), { icon: 'user-plus' })]);

  const recipes = new WeakMap();       // an avatar as text: the same object always looks the same
  function recipe(avatar) {
    if (!avatar || typeof avatar !== 'object') return String(avatar ?? '');
    if (!recipes.has(avatar)) recipes.set(avatar, JSON.stringify(avatar));
    return recipes.get(avatar);
  }
  const looks = p => [p.id, c.mutes.has(p.id), p.name, p.color, p.initials, p.row?.tag, p.row?.color, recipe(p.avatar)].join('|');
  const row = (key, p, sub, mark, extra, actions) => ({ key, sig: `${looks(p)}|${sub}|${mark}|${extra}`, make: () => kit.personRow(p, { sub, mark, actions: actions() }) });

  // ── the page "Friends" ──────────────────────────────────────────────────
  /** Roughly, so that the row does not change with every step. */
  function nearby(id) {
    const there = app.players.get(id), p = there && !kit.hidden(there) ? there : null, d = p ? away(p) : 0;
    return !p ? 'In this world' : d < BESIDE ? CLOSE : d < 15 ? 'A few steps away' : `About ${Math.round(d / 10) * 10} m away`;
  }

  const friendRow = p => {
    const { state, join, seen } = p.place;
    if (state === 'here') {
      const way = nearby(p.id);
      return row(p.id, p, way, 'here', state, () => [way === CLOSE ? null : goTo(p, 'Go there'), unmute(p), whisper(p), end(p)]);
    }
    if (state === 'online') {
      return row(p.id, p, capital(kit.whereText(p.place)), 'on', `${state}${join}`, () => [
        ...(join ? [goTo(p, 'Join'), small('call', 'megaphone', `Ask ${p.name} to come here`, () => f.call(p.id))] : [askOver(p)]), unmute(p), whisper(p), end(p)]);
    }
    return row(p.id, p, seen ? `Last online ${kit.ago(seen)}` : 'Not online', 'off', state, () => [letter(p), end(p)]);
  };

  function mountFriends(el) {
    let found = null, asked = 0;
    el.classList.add('social-friend-page');
    const input = h('input', { type: 'search', maxlength: 20, placeholder: 'A friend, or a whole name', 'aria-label': 'Find a friend, or anybody by the whole name', autocomplete: 'off', spellcheck: 'false', oninput: () => { found = null; problem.textContent = ''; draw(); } });
    const seek = h('button', { type: 'submit' }, icon('user-round-search', 18), 'Find');
    const problem = h('p.field-error', { role: 'status' }), hint = h('p.social-friend-hint', { hidden: true });
    el.append(h('form.social-friend-find', { role: 'search', onsubmit: search }, h('label.search.grow', null, icon('search'), input), seek), problem, hint);
    const main = h('div.social-friend-main');
    el.append(main);
    const sections = createSections(h, main, ['found', 'asks', 'here', 'online', 'offline', 'sent']), nobody = h('div');
    main.append(nobody);

    const toggle = h('input', { id: 'social-friend-share', type: 'checkbox', role: 'switch', checked: f.share(), onchange: async () => {
      try { await f.setShare(toggle.checked); } catch (err) { app.ui.toast(err.message, { kind: 'bad' }); }
      toggle.checked = f.share();
    } });
    el.append(h('div.social-friend-foot', null, h('label', { for: 'social-friend-share' }, h('strong', null, 'Friends may see where I am'),
      h('span', null, 'This counts for your party and your Row too. They see the name of the world and can join you. The name of a private world shows only to people who may enter it.')), toggle));

    async function search(e) {
      e.preventDefault();
      const name = input.value.trim(), mine = ++asked;
      if (name.length < 2) { problem.textContent = 'A name has at least two letters.'; input.focus(); return; }
      const had = document.activeElement === seek;
      seek.disabled = true;
      problem.textContent = '';
      try { const person = await f.find(name); if (mine === asked && input.value.trim() === name) found = person; } catch (err) { if (mine === asked) problem.textContent = err.message; }
      seek.disabled = false;
      if (had && document.activeElement === document.body) seek.focus({ preventScroll: true });
      draw();
    }

    function draw() {
      const word = input.value.trim().toLowerCase(), fits = p => !word || p.name.toLowerCase().includes(word);
      const friends = f.friends().filter(p => fits(p) && p.id !== found?.id).sort(byName), of = state => friends.filter(p => p.place.state === state);
      const who = found && (f.friends().find(p => p.id === found.id) ?? found), bond = who && f.bond(who.id), others = p => p.id !== who?.id && fits(p);
      const online = of('online').sort((a, b) => Number(b.place.join) - Number(a.place.join)), offline = of('offline').sort((a, b) => b.place.seen - a.place.seen);
      sections.draw([
        { id: 'found', title: 'Found', rows: !who ? [] : [bond === 'friend' ? friendRow(who) : row(who.id, who, bond === 'asks' ? 'Wants to be friends' : bond === 'sent' ? 'Has your request' : who.online ? 'Online' : 'Not online right now', who.online ? 'on' : 'off', bond, () => approach(who, bond))] },
        { id: 'asks', title: 'Want to be friends', rows: f.asks().filter(others).map(p => row(p.id, p, `Asked ${kit.ago(p.at)}`, p.online ? 'on' : 'off', 'asks', () => approach(p, 'asks'))) },
        { id: 'here', title: 'In this world', rows: of('here').map(friendRow) },
        { id: 'online', title: 'Online', rows: online.map(friendRow) },
        { id: 'offline', title: 'Not online', rows: offline.map(friendRow) },
        { id: 'sent', title: 'Have your request', rows: f.sent().filter(others).sort(byName).map(p => row(p.id, p, 'Waiting for an answer', p.online ? 'on' : 'off', 'sent', () => approach(p, 'sent'))) },
      ]);
      const total = f.friends().length + f.asks().length + f.sent().length;
      hint.hidden = !word || Boolean(who) || friends.length > 0 || f.asks().some(others) || f.sent().some(others) || Boolean(problem.textContent);
      if (!hint.hidden) hint.textContent = 'Nobody on your list has that name. Write the whole name and choose Find to look among everybody.';
      const lonely = f.loaded() && !total && !who && !word;
      if (lonely && !nobody.firstChild) {
        nobody.append(kit.empty('heart-handshake', `No friends on your list yet. Walk up to somebody, ${app.input.device === 'touch' ? 'tap Use' : `press ${app.input.glyph('interact.use')}`} and choose Add friend, or type a name above.`,
          button('here', 'Who is here?', () => c.people.open('here'), { icon: 'footprints' })));
      } else if (!lonely && nobody.firstChild) nobody.replaceChildren();
      if (document.activeElement !== toggle) toggle.checked = f.share();
    }

    draw();
    const off = f.watch(draw), timer = setInterval(draw, CLOCK);
    return () => { off(); clearInterval(timer); asked++; };
  }

  // ── the page "Here" ─────────────────────────────────────────────────────
  function mountHere(el) {
    const order = new Map(), title = h('h3.social-here-title'), count = h('p.social-here-count'), list = h('div'), nobody = h('div');
    el.classList.add('social-here-page');
    el.append(h('header', null, title, count), list, nobody);
    const sections = createSections(h, list, ['friends', 'others', 'away']);
    let far = { people: [], more: 0 }, closed = false, asking = false, told = false;       // told: the server has answered since somebody left, so "nobody" is true

    const hereRow = p => {
      const person = kit.personOf(p), bond = f.bond(p.id), party = !c.party.has(p.id);
      return { key: p.id, sig: `${looks(person)}|${bond}|${party}`, make: () => kit.personRow(person, {
        mark: bond === 'friend' ? 'on' : null,
        sub: h('span.social-here-way', null, h('i', { 'aria-hidden': 'true' }, icon('arrow-up', 14)), h('span')),
        actions: [
          ...(bond === 'friend' ? [goTo(p, 'Go there')] : approach(p, bond)), unmute(p), whisper(p),
          party ? small('party', 'users-round', `Invite ${p.name} into your party`, () => c.party.invite(p.id)) : null,
        ],
      }) };
    };

    /** Somebody online in another world. Who belongs to me can be joined where the door is open, and a friend or somebody of the party can be asked over. */
    const farRow = p => {
      const bond = f.bond(p.id), mine = bond === 'friend' || c.party.has(p.id), join = (p.close || bond === 'friend') && p.place.join;
      return row(p.id, p, capital(kit.whereText(p.place)), 'on', `far${bond}${mine}${join}`,
        () => [join ? goTo(p, 'Join') : null, mine ? askOver(p) : null, ...(bond === 'friend' ? [] : approach(p, bond)), unmute(p), whisper(p)]);
    };
    async function look() {
      if (asking) return;
      asking = true;
      try { far = await f.elsewhere(); } catch { /* the line is down: what stands there stays, and it is asked again */ }
      asking = false;
      told = true;
      if (!closed) draw();
    }

    /** Which way and how far, seen from where you look. */
    function ways(people) {
      for (const p of people) {
        const el = sections.get(p.id), way = el?.querySelector('.social-here-way'), go = el?.querySelector('[data-act=join]');
        if (!way) continue;
        const [arrow, words] = way.children, d = away(p), beside = d < BESIDE, turn = Math.atan2(app.player.x - p.x, app.player.z - p.z) - app.player.yaw;
        const text = `${beside ? CLOSE : `${Math.round(d)} m away`}${p.flags & FLAGS.AWAY ? ', but not at the keyboard' : ''}`;
        arrow.hidden = beside;
        if (go) go.style.visibility = beside ? 'hidden' : '';
        arrow.style.transform = `rotate(${(-turn).toFixed(2)}rad)`;
        if (words.textContent !== text) words.textContent = text;
      }
    }

    function draw() {
      const people = kit.around(), world = app.store.get('world'), n = people.length;
      // The order is made once and new people join at their place in it: a list that sorts itself under the pointer cannot be used.
      for (const p of people) if (!order.has(p.id)) order.set(p.id, away(p));
      people.sort((a, b) => order.get(a.id) - order.get(b.id));
      const mine = people.filter(p => f.bond(p.id) === 'friend'), friends = new Map(f.friends().map(p => [p.id, p.place]));       // of friends the news arrive by themselves
      const there = far.people.map(p => ({ ...p, place: friends.get(p.id) ?? p.place })).filter(p => p.place.state === 'online' && !people.some(q => q.id === p.id)), sum = there.length + far.more;
      title.textContent = world?.name ?? 'Here';
      count.textContent = `${n ? `${n + 1} people here, you included` : 'Just you here'}${sum ? `, ${sum} in other worlds` : ''}`;
      sections.draw([
        { id: 'friends', title: 'Friends', rows: mine.map(hereRow) },
        { id: 'others', title: mine.length ? 'Everybody else' : 'Near you', rows: people.filter(p => !mine.includes(p)).map(hereRow) },
        { id: 'away', title: 'In other worlds', rows: there.map(farRow) },
      ]);
      ways(people);
      const empty = told && !n && !there.length;
      if (empty && !nobody.firstChild) {
        nobody.append(world?.slug === 'overglass'
          ? kit.empty('footprints', 'The streets are yours right now. Ask a friend to come over.', button('friends', 'Friends', () => c.people.open('friends'), { icon: 'heart-handshake' }))
          : kit.empty('footprints', 'Nobody else is here right now. In the city you are most likely to meet somebody.', button('home', 'Go to Overglass', () => app.travel.home(), { icon: 'house' })));
      } else if (!empty && nobody.firstChild) nobody.replaceChildren();
    }

    draw();
    look();
    const offs = [f.watch(draw), app.bus.on('player:join', draw), app.bus.on('player:leave', () => queueMicrotask(() => { told = false; draw(); look(); })), app.bus.on('player:update', draw)];
    const timer = setInterval(draw, STEPS), news = setInterval(look, NEWS);
    return () => { closed = true; clearInterval(timer); clearInterval(news); for (const off of offs) off(); };
  }

  c.people.tab({ id: 'friends', title: 'Friends', icon: 'heart-handshake', order: 10, mount: mountFriends });
  c.people.tab({ id: 'here', title: 'Here', icon: 'footprints', order: 20, mount: mountHere });
}
