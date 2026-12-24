// The control room: one panel for admins with the tabs of all squads. Owner: W20.3.
//
// A tab lives from the moment it is opened until it is left. One that breaks is replaced by a sentence, and the others do not notice.
import { nowPage, troublePage } from './console-pages.js';
import { helpButton } from './lib.js';

const DESK = 'accounts.desk';            // comes by itself and brings no icon
const HELP = { [DESK]: 'accounts:desk', 'ops.copies': 'ops:copies', 'ops.network': 'ops:friends' };         // every other tab: ops:room
const STEPS = { ArrowRight: 1, ArrowLeft: -1 };

/** create(ops) -> { api?, start? }. ops: see index.js. */
export function create(ops) {
  const { app, api } = ops, { ui } = app, { h, icon } = ui;

  function mount(el, want) {
    const bar = h('div.tabs.ops-console-tabs', { role: 'tablist', 'aria-label': 'Control room', onkeydown: walk }), stage = h('div.ops-console-stage');
    const buttons = new Map();           // id -> { button, title, icon }
    let list = [], open = null, end = null, turn = 0;                   // open: the tab as it was registered; turn: which opening is the current one

    const iconOf = t => (t.id === DESK && t.icon === 'square' ? 'concierge-bell' : t.icon);
    const report = (t, what, err) => app.log.error(`The tab "${t.title}" of the control room ${what}`, err);

    function leave() {
      const [tab, off] = [open, end];
      open = end = null;
      turn++;
      if (typeof off === 'function') try { off(); } catch (err) { report(tab, 'did not close cleanly', err); }
      stage.replaceChildren();
    }

    function broken(tab, page, err) {
      report(tab, 'broke', err);
      page.className = 'ops-console-page';                              // whatever it left behind goes with it
      page.replaceChildren(h('div.empty', { role: 'alert' }, icon('triangle-alert'),
        h('p', null, `"${tab.title}" broke while it opened. The other tabs still work.`), h('p.dim', null, err?.message ?? String(err)),
        h('button', { onclick: () => { show(tab); buttons.get(tab.id)?.button.focus(); } }, 'Try again')));
    }

    function show(tab) {
      leave();
      open = tab;
      const mine = turn, page = h('div.ops-console-page', { id: 'ops-console-page', role: 'tabpanel', 'aria-label': tab.title, data: { tab: tab.id } });
      stage.append(page);
      mark();
      try {
        const off = tab.mount(page);
        if (typeof off?.then !== 'function') { end = off; return; }
        // A tab that needs a moment. It may be left before it is ready, and is then ended at once.
        off.then(late => { if (mine === turn) end = late; else if (typeof late === 'function') late(); }).catch(err => { if (mine === turn) broken(tab, page, err); else report(tab, 'broke', err); });
      } catch (err) { broken(tab, page, err); }
    }

    function mark() {
      for (const [id, { button }] of buttons) {
        const on = id === open?.id;
        button.setAttribute('aria-selected', String(on));
        button.tabIndex = on ? 0 : -1;
        if (on) { button.setAttribute('aria-controls', 'ops-console-page'); button.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } else button.removeAttribute('aria-controls');
      }
    }

    function go(id, focus = false) {
      const tab = list.find(t => t.id === id);
      if (!tab) return;
      if (tab !== open) show(tab);
      if (focus) buttons.get(id).button.focus();
    }

    function walk(e) {
      const at = list.findIndex(t => t.id === open?.id);
      const to = STEPS[e.key] ? (at + STEPS[e.key] + list.length) % list.length : e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : -1;
      if (to < 0) return;
      e.preventDefault(); e.stopPropagation();
      go(list[to].id, true);
    }

    /** Tabs and numbers may come and go while somebody looks. What did not change is left alone, and so is what they are typing. */
    function changed() {
      const next = ops.tabs();
      if (next.length !== list.length || next.some((t, i) => t !== list[i])) {
        const hadFocus = bar.contains(document.activeElement);
        list = next;
        for (const id of [...buttons.keys()]) if (!list.some(t => t.id === id)) buttons.delete(id);
        for (const t of list) {
          const old = buttons.get(t.id), sign = iconOf(t);
          if (old?.title !== t.title || old.sign !== sign) buttons.set(t.id, { title: t.title, sign, button: h('button', { role: 'tab', onclick: () => go(t.id) }, icon(sign, 17), t.title) });
        }
        bar.replaceChildren(...list.map(t => buttons.get(t.id).button));
        if (open && !list.includes(open)) show(list.find(t => t.id === open.id) ?? list[0]);            // replaced by a new version, or gone
        mark();
        if (hadFocus) buttons.get(open?.id)?.button.focus();
      }
    }

    el.classList.add('ops-console');
    el.append(bar, stage);
    room = { go };
    helpButton(app, el, () => HELP[open?.id] ?? 'ops:room');
    const off = ops.onChange(changed);
    changed();
    go(list.some(t => t.id === want?.tab) ? want.tab : list[0].id);
    return () => { off(); leave(); room = null; };
  }

  let room = null;                       // the open panel
  const pages = { ops, go: id => room?.go(id, true) };
  api.tab({ id: 'ops.now', title: 'Now', icon: 'activity', order: 0, mount: el => nowPage(pages, el) });
  api.tab({ id: 'ops.trouble', title: 'Trouble', icon: 'wrench', order: 80, mount: el => troublePage(pages, el) });

  const panel = ui.panel({ id: 'ops.console', title: 'Control room', icon: 'gauge', size: 'lg', menu: { label: 'Control room', order: 30, group: 'system' }, when: ops.isAdmin, mount });
  app.store.on('me', () => { if (panel.isOpen && !ops.isAdmin()) { panel.close(); ui.toast('You are no longer an admin here, so the control room closed.', { kind: 'info', icon: 'gauge' }); } });

  return {};
}
