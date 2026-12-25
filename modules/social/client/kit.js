// Small things every part of this module draws with. Data always goes in as text, never as markup.
// `person` is what the server sends: { id, name, color, avatar, initials, role, online, row: { id, name, tag, color } | null }.

const HEX = /^#[0-9a-f]{6}$/i;
const DEEP = -50000;                      // whoever stands below this is hidden on this screen: the kernel parks blocked people far under the world
const STYLE_LIMIT = 4000;                // ms; a slow style sheet must not hold up the platform
const OFFICE = { mod: 'Moderator', admin: 'Runs this place' };       // the words of the profile card

const WHY = { way: 'on the way', round: 'in a private round', private: 'in a private world', closed: 'in a world that is closed to you', hidden: 'online, but the place is not shown' };

/** Loads style sheets from client/styles and waits until they apply. */
export function loadStyles(app, names) {
  return Promise.all(names.map(name => new Promise(done => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = app.url(`styles/${name}.css`);
    link.onload = done;
    link.onerror = () => { app.log.error(`The style sheet ${name}.css could not be loaded`); done(); };
    setTimeout(done, STYLE_LIMIT);
    document.head.append(link);
  })));
}

export function createKit(app) {
  const { h, icon } = app.ui, faces = new Map();      // look and size -> promise of a picture

  /** A round portrait. Until the picture is there, or without the avatars module, it shows the initials on the person's colour. Without a saved look the name decides, as in the world. */
  function face(person, size = 40) {
    const el = h('span.social-face', { style: { '--tone': HEX.test(person.color) ? person.color : 'var(--ash)', '--size': `${size / 16}rem` }, 'aria-hidden': 'true' }, person.initials ?? '?');
    const avatars = app.tryUse('avatars');
    if (!avatars?.portrait) return el;
    const key = `${size}|${person.name}|${JSON.stringify(person.avatar ?? null)}`;
    if (!faces.has(key)) {
      if (faces.size > 300) faces.clear();
      faces.set(key, Promise.resolve().then(() => avatars.portrait(person.avatar ?? null, size * 2, { name: person.name })));
    }
    faces.get(key).then(url => { if (url) el.replaceChildren(h('img', { src: url, alt: '', draggable: 'false' })); }, () => faces.delete(key));
    return el;
  }

  const hidden = p => p.y < DEEP;
  /** Everybody else in this world whom this player can see. Lists take this one, never players.all(). */
  const around = () => app.players.all().filter(p => !p.me && !hidden(p));

  /** Somebody in this world (a PlayerView), in the shape everything here draws. */
  const personOf = p => ({ id: p.id, name: p.name, color: p.color, initials: p.initials, avatar: p.recipe ?? null, role: p.role, row: p.extra?.row ?? null });

  /** The sign of somebody who looks after this place, or null. It is a picture, so that no name and no tag can be made to look like it. */
  function office(role) {
    if (!Object.hasOwn(OFFICE, role ?? '')) return null;
    return h('span.social-office', { title: OFFICE[role] }, icon('shield-check', 15), h('span.sr-only', null, ` (${OFFICE[role]}) `));
  }

  /** The tag of a Row as a small sewn label, or null for people without one. */
  function tag(row) {
    return row ? h('span.social-tag', { style: { '--tone': HEX.test(row.color) ? row.color : 'var(--bulb)' }, title: row.name }, row.tag) : null;
  }

  /**
   * One person in a list. sub: text or element under the name. mark: 'on' | 'here' | 'off' for the small lamp at the face.
   * actions: buttons at the end. A press on the name opens the menu of people in this world, everywhere else it opens the profile card.
   */
  function personRow(person, { sub = null, mark = null, actions = [], size = 40 } = {}) {
    return h('div.item.social-person', { data: { user: person.id, mark: mark ?? '' } },
      face(person, size),
      h('div.item-main', null,
        h('div.social-name', null, h('button.social-link', { onclick: () => openPerson(person.id) }, person.name), office(person.role), tag(person.row)),
        sub ? h('div.item-sub', null, sub) : null),
      h('div.social-actions', null, actions));
  }

  function openPerson(id) {
    if (app.players.get(id) && id !== app.store.get('me')?.id) { app.bus.emit('ui:player', { id }); return; }
    app.tryUse('accounts')?.profile?.(id);
  }

  // ── the focus ───────────────────────────────────────────────────────────
  // A button that waits is disabled, and the browser takes the focus away from it. Whoever plays with the keyboard or a gamepad would start again at
  // the top of the panel. So the focus comes back: to the same button, or, when something else stands there now, to the name in the same row. Never to
  // another button that does something by itself, because the second half of a double press would press it.
  const nowhere = () => !document.activeElement || document.activeElement === document.body;
  const rowOf = el => el.closest('.social-person, .item');
  const nameIn = row => row?.querySelector('.social-link') ?? null;

  /**
   * For a page that draws itself anew: keepFocus(el) -> redraw(fn). fn draws; afterwards the focus is on the button with the same data-keep, on the name in the
   * row of the same person, on the name in the row that has moved up, or on what other() says: the panel itself, if nothing else.
   */
  function keepFocus(el, other = () => el.closest('.panel')) {
    let last = null;                     // { el, keep, user, at } of what had the focus last
    const rows = () => [...el.querySelectorAll('.social-person')];
    el.addEventListener('focusin', e => {
      const row = e.target.closest('.social-person');
      last = { el: e.target, keep: e.target.dataset.keep ?? null, user: row?.dataset.user ?? null, at: row ? rows().indexOf(row) : -1 };
    });
    return fn => {
      const active = document.activeElement, had = last && (last.el === active || (nowhere() && (last.el.disabled || !last.el.isConnected))) ? last : null;
      fn();
      if (!had || had.el.isConnected || !nowhere()) return;
      const all = rows(), same = had.keep && [...el.querySelectorAll('[data-keep]')].find(b => b.dataset.keep === had.keep && !b.disabled);
      const next = same || nameIn(all.find(r => r.dataset.user === had.user)) || (had.at >= 0 && nameIn(all[Math.min(had.at, all.length - 1)])) || other();
      next?.focus({ preventScroll: true });
    };
  }

  /** A button that does something on the server: it waits, and says so when it did not work. fn may return a promise. */
  function button(label, fn, { icon: name = null, kind = '', title = null, small = true } = {}) {
    const el = h('button', { class: [small && 'small', kind, !label && 'square'].filter(Boolean), title, 'aria-label': label ? null : title }, name ? icon(name, 18) : null, label || null);
    el.addEventListener('keydown', e => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); });       // a key held down is one press
    el.addEventListener('click', async () => {
      if (el.disabled) return;
      const had = document.activeElement === el, row = rowOf(el);
      el.disabled = true;
      try { await fn(); } catch (err) { app.ui.toast(err.message, { kind: 'bad' }); }
      el.disabled = false;
      if (had && nowhere()) (el.isConnected ? el : nameIn(row))?.focus({ preventScroll: true });
    });
    return el;
  }

  // ── fingers ─────────────────────────────────────────────────────────────
  /** Nobody has touched anything yet when the first sentences come, so the screen is asked as well. */
  const byTouch = () => app.input.device === 'touch' || (app.input.device !== 'pad' && matchMedia('(pointer: coarse)').matches);
  /** The way to the People panel, as the beginning of a sentence that ends with what one does there. */
  const toPeople = what => (byTouch() ? `Open the menu, then People, to ${what}.` : `Press ${app.input.glyph('panel.social.people')} to ${what}.`);

  /** 'just now', '5 minutes ago', 'yesterday', '3 weeks ago'. */
  function ago(at) {
    const min = Math.max(0, app.net.now() - at) / 60000, say = (n, word) => `${n} ${word}${n === 1 ? '' : 's'} ago`;
    if (min < 1) return 'just now';
    if (min < 60) return say(Math.floor(min), 'minute');
    if (min < 1440) return say(Math.floor(min / 60), 'hour');
    if (min < 2880) return 'yesterday';
    if (min < 20160) return say(Math.floor(min / 1440), 'day');
    if (min < 86400) return say(Math.floor(min / 10080), 'week');
    return say(Math.floor(min / 43200), 'month');
  }

  /** Where somebody online is who is not in this room, as part of a sentence: the world, or why none can be named. place: see whereIs in server/common.js. */
  const whereText = place => (place.world ? `in ${place.world.name}` : WHY[place.why] ?? 'online');

  /** Nothing here yet: an icon, one sentence, and what to do about it. */
  const empty = (name, text, ...actions) => h('div.empty', null, icon(name), h('p', null, text), actions.length ? h('div.row.wrap', null, actions) : null);

  /** Runs fn now that the line is up, and again every time it comes back. Ask the server for your state in here. */
  function whenOnline(fn) {
    const run = () => { Promise.resolve().then(fn).catch(err => app.log.warn('Asking the server again later:', err.message)); };
    app.bus.on('ready', run);
    app.bus.on('net:back', run);
  }

  return { hidden, around, face, tag, office, personOf, personRow, openPerson, button, keepFocus, byTouch, toPeople, ago, whereText, empty, whenOnline, me: () => app.store.get('me')?.id ?? null };
}
