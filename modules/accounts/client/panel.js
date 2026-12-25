// The panel "You": a column of tabs on the left, the open one on the right. Every worker of the squad adds a tab, nobody edits this file.
//
//   a.panel.tab({ id: 'privacy', label: 'Privacy', icon: 'shield', order: 30, mount(el, data) { ...; return off; } })
//   a.panel.open('privacy', data)      data reaches mount; without a tab the first one opens

export function createPanel(a) {
  const { app } = a, { h, icon } = app.ui, tabs = [];
  let last = null, show = null;

  function mount(el, want) {
    const list = tabs.filter(t => !t.when || t.when()).sort((x, y) => x.order - y.order);
    const buttons = new Map(list.map(t => [t.id, h('button', { role: 'tab', onclick: () => go(t.id) }, icon(t.icon, 18), h('span', null, t.label))]));
    const page = h('div.accounts-page', { role: 'tabpanel', tabindex: '-1' });
    let off = null, open = null;

    function leave() {
      const end = off;
      off = null;
      try { end?.(); } catch (err) { app.log.error(`The tab "${open}" did not close cleanly`, err); }
    }
    function go(id, data) {
      const tab = list.find(t => t.id === id) ?? list[0];
      if (!tab || (tab.id === open && data === undefined)) return;
      leave();
      open = last = tab.id;
      for (const [key, b] of buttons) { b.setAttribute('aria-selected', String(key === open)); b.tabIndex = key === open ? 0 : -1; }
      page.replaceChildren();
      page.scrollTop = 0;
      page.setAttribute('aria-label', tab.label);
      try { off = tab.mount(page, data) ?? null; } catch (err) {
        app.log.error(`The tab "${tab.id}" could not be drawn`, err);
        page.replaceChildren(h('div.empty', null, icon('unplug'), h('p', null, 'This part is out of order. Close it and try again.')));
      }
    }

    el.classList.add('accounts-you');
    el.append(h('div.accounts-side', { role: 'tablist', 'aria-label': 'You', 'aria-orientation': 'vertical', onkeydown: e => {
      const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
      if (!step) return;
      e.preventDefault(); e.stopPropagation();
      const next = list[(list.findIndex(t => t.id === open) + step + list.length) % list.length];
      go(next.id);
      buttons.get(next.id).focus();
    } }, [...buttons.values()]), page);
    show = go;
    go(want?.tab ?? last ?? list[0]?.id, want?.data);
    return () => { leave(); show = null; };
  }

  const panel = app.ui.panel({ id: 'accounts.you', title: 'You', icon: 'id-card', size: 'lg', menu: { label: 'You and your account', order: 10, group: 'yours' }, mount });

  return {
    tab(t) {
      if (tabs.some(x => x.id === t.id)) throw new Error(`the tab "${t.id}" exists already`);
      tabs.push({ order: 0, ...t });
    },
    open(tab, data) { panel.open({ tab, data }); },
    close: () => panel.close(),
    /** Draws the open tab again, for example after signing in made other things possible. */
    refresh() { if (show && last) show(last, null); },
    get isOpen() { return panel.isOpen; },
  };
}
