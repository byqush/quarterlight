// The People panel (O): one frame, and a page for each part of this module. Every part adds its page with people.tab().

const LAST = 'social.people.tab';

/** usual(): the page to open on when nothing waits, as things are right now: the party, whoever is here, or the friends. */
export function createPeople(app, usual = () => null) {
  const { h, icon } = app.ui, tabs = [], badges = new Map();
  let open = null;                       // { page, rail, id, off } while the panel is open
  let last = null;                       // { tab, usual }: the page it was left on, and what the usual one was then

  function draw() {
    if (!open) return;
    const held = open.rail.contains(document.activeElement) ? document.activeElement.dataset.tab : null;
    open.rail.replaceChildren(...tabs.map(t => {
      const n = badges.get(t.id) ?? 0;
      return h('button', { role: 'tab', 'aria-selected': String(t.id === open.id), data: { tab: t.id }, onclick: () => show(t.id) },
        icon(t.icon, 20), h('span.grow', null, t.title), n ? h('span.badge.social-count', { 'aria-label': `${n} new` }, n) : null);
    }));
    if (held) button(held)?.focus({ preventScroll: true });
  }
  const button = id => [...open.rail.children].find(b => b.dataset.tab === id);

  /** Where the panel opens when nobody says so: at what waits for an answer, or where it was left, until a party or the first friend makes another page the usual one. */
  function start() {
    const waits = tabs.find(t => badges.has(t.id)), now = usual();
    if (waits && !badges.has(last?.tab)) return waits.id;
    return last && (last.usual === now || badges.has(last.tab)) ? last.tab : now ?? tabs[0]?.id;
  }

  function leave() {
    const { off } = open;
    open.off = null;
    try { off?.(); } catch (err) { app.log.error(`The page "${open.id}" did not close cleanly`, err); }
  }

  function show(id, data) {
    if (!open) { panel.open({ tab: id, data }); return; }
    const t = tabs.find(x => x.id === id) ?? tabs[0];
    if (!t) return;
    const turning = open.id !== null;
    leave();
    open.id = t.id;
    last = { tab: t.id, usual: usual() };
    try { sessionStorage.setItem(LAST, JSON.stringify(last)); } catch { /* not worth a word */ }
    const page = h('div.social-page', { data: { page: t.id } });
    open.page.replaceChildren(page);
    open.page.scrollTop = 0;
    draw();
    try { open.off = t.mount(page, data) ?? null; } catch (err) {
      app.log.error(`The page "${t.id}" could not be drawn`, err);
      page.replaceChildren(h('div.empty', null, icon('unplug'), h('p', null, 'This page is out of order. Close it and try again.')));
    }
    // The button that brought us here went away with its page. A panel that has just been opened looks after the focus itself.
    if (turning && open && document.activeElement === document.body) button(open.id)?.focus({ preventScroll: true });
  }

  const panel = app.ui.panel({
    id: 'social.people', title: 'People', icon: 'users', size: 'lg', key: 'O', menu: { label: 'People', order: 10, group: 'people' },
    mount(el, data) {
      const rail = h('div.social-rail', { role: 'tablist', 'aria-label': 'Pages', 'aria-orientation': 'vertical' }), page = h('div.social-book');      // the roles tell a gamepad what to turn
      el.classList.add('social-people');
      el.append(rail, page);
      open = { page, rail, id: null, off: null };
      try { last ??= JSON.parse(sessionStorage.getItem(LAST)); } catch { /* the usual page then */ }
      show(data?.tab ?? start(), data?.data);
      return () => { leave(); open = null; };
    },
  });

  return {
    /** tab({ id, title, icon, order, mount(el, data) -> off }). mount runs each time the page is shown; data is what open() was given. */
    tab(t) { tabs.push(t); tabs.sort((a, b) => a.order - b.order); draw(); },
    /** Opens the panel, on a certain page when named. */
    open(id, data) { if (id || data !== undefined) show(id ?? start(), data); else panel.open(); },
    close: () => panel.close(),
    /** Draws a page again if it is the one on screen. Prefer to change only what changed: a redrawn page loses focus and scroll position. */
    refresh(id, data) { if (open?.id === id) show(id, data); },
    /** A small number beside the title of a page: things that wait for the player. */
    badge(id, n) { if (n) badges.set(id, n); else badges.delete(id); draw(); },
    isOpen: id => Boolean(open) && (!id || open.id === id),
  };
}
