// The Front desk of the staff: the panel with its four pages, and the page Reports. People, Running and Log are in desk-pages.js. Owner: W09.4.
//
// Every page is page(d, el, arg) and returns { refresh?(own), end?() }; own = after an act of this person, not of somebody else. d is what they share:
//   d.a, d.go(page, arg)   d.ask(type, data)   d.done(text) a measure was taken: say so and refresh
import { REPORT_REASONS, TELL } from '../shared/messages.js';
import { peoplePage, runningPage, logPage, measureForm, hideForm, historyRows, walkList, radios, clock } from './desk-pages.js';

const TABS = [
  { id: 'reports', label: 'Reports', icon: 'inbox', page: reportsPage },
  { id: 'people', label: 'People', icon: 'users', page: peoplePage },
  { id: 'running', label: 'Running', icon: 'hourglass', page: runningPage },
  { id: 'log', label: 'Log', icon: 'scroll-text', page: logPage },
];
const CHANNEL = { here: 'aloud', party: 'to the party', row: 'to the Row', whisper: 'whispered', letter: 'in a letter' };
export const reasonLabel = id => REPORT_REASONS.find(r => r.id === id)?.label ?? id;
/** What the person reads when staff do not write anything of their own. */
const SAY = {
  unkind: 'Unkind words to other people here.', hate: 'Hate against people has no place here.', threat: 'Threats, or asking for private things.',
  spoil: 'Breaking what others have built.', look: 'A picture, sign or world that should not be here.', other: '',
};
const isMod = me => me?.role === 'mod' || me?.role === 'admin';

/** The desk for createSafety: isStaff(), person(id) opens the page of somebody. */
export function createDesk(a) {
  const { app } = a, { ui } = app, { h, icon } = ui;
  const isStaff = () => isMod(app.store.get('me'));
  const mounted = new Set();              // the panel, and perhaps a tab in the console of the operators
  let waiting = 0, told = false;

  function mount(el, want) {
    let page = null, open = null, looked = 0, timer = 0;
    const count = h('b.accounts-desk-count'), body = h('div.accounts-desk-page', { role: 'tabpanel' });
    const buttons = new Map(TABS.map(t => [t.id, h('button', { role: 'tab', onclick: () => go(t.id) }, icon(t.icon, 17), t.label, t.id === 'reports' ? count : null)]));
    const d = {
      a, go, ask: (type, data = {}) => app.net.request(type, data),
      done(text) { ui.toast(text, { kind: 'good', icon: 'check' }); refresh(true); },
    };
    const showCount = () => { count.textContent = waiting; count.hidden = !waiting; count.setAttribute('aria-label', `${waiting} waiting`); };
    function leave() { try { page?.end?.(); } catch (err) { app.log.error('the desk did not close cleanly', err); } page = null; }
    function go(id, arg) {
      if (id === open && arg === undefined) return;
      leave();
      open = id;
      for (const [key, b] of buttons) { b.setAttribute('aria-selected', String(key === id)); b.tabIndex = key === id ? 0 : -1; }
      body.replaceChildren();
      page = TABS.find(t => t.id === id).page(d, body, arg);
    }
    function refresh(own = false) {
      clearTimeout(timer);
      timer = 0;
      looked = performance.now();
      page?.refresh?.(own);
    }
    /** News can come in bursts. One look every half second is quick enough, and stays far below the limit of the server. */
    function news() {
      showCount();
      if (!timer) timer = setTimeout(refresh, Math.max(0, looked + 500 - performance.now()));
    }

    el.classList.add('accounts-desk');
    el.append(h('div.tabs', { role: 'tablist', 'aria-label': 'Front desk', onkeydown: e => {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      e.preventDefault(); e.stopPropagation();
      const next = TABS[(TABS.findIndex(t => t.id === open) + step + TABS.length) % TABS.length].id;
      go(next);
      buttons.get(next).focus();
    } }, [...buttons.values()]), body);
    showCount();
    mounted.add(news);
    go(want?.page ?? 'reports', want?.arg);
    return () => { mounted.delete(news); clearTimeout(timer); leave(); };
  }

  const panel = ui.panel({
    id: 'accounts.desk', title: 'Front desk', icon: 'concierge-bell', size: 'lg', when: isStaff, mount,
    menu: { get label() { return waiting ? `Front desk, ${waiting} waiting` : 'Front desk'; }, order: 40, group: 'system' },
  });

  app.net.on(TELL.news, ({ open, added }) => {
    const more = open > waiting;
    waiting = open;
    if (more && isStaff() && !mounted.size) {
      ui.toast(!told && open > 1 ? `${open} reports are waiting at the Front desk.` : 'A report is waiting at the Front desk.', { kind: 'warn', icon: 'concierge-bell' });
    } else if (added && isStaff() && !mounted.size) ui.toast('Somebody has added something to a report at the Front desk.', { kind: 'warn', icon: 'concierge-bell' });
    told = true;
    for (const news of [...mounted]) news();
  });
  app.store.on('me', () => { if (panel.isOpen && !isStaff()) panel.close(); });
  app.bus.once('ready', () => { app.tryUse('ops')?.tab?.({ id: 'accounts.desk', title: 'Front desk', mount: el => mount(el) }); });       // the console itself opens for staff only

  return { isStaff, open: () => panel.open(), person: id => panel.open({ page: 'people', arg: id }) };
}

// ── reports ───────────────────────────────────────────────────────────────
function reportsPage(d, el) {
  const { a } = d, { app, parts } = a, { ui } = app, { h, icon } = ui;
  let state = 'open', list = [], chosen = null, drawn = null, told = null, run = 0, retry = 0;      // told: what the open report says, { of, el }
  const rows = h('div.accounts-desk-list', { role: 'listbox', 'aria-label': 'Reports' }), detail = h('div.accounts-desk-detail', { tabindex: '-1' });
  const seg = radios(h, 'Which reports', [['open', 'Waiting'], ['done', 'Settled']], state, id => { state = id; list = []; chosen = drawn = null; refresh(); });
  el.append(h('div.accounts-desk-split', null, h('div.accounts-desk-side', null, seg, rows, h('p.accounts-desk-keys', { 'aria-hidden': 'true' }, h('kbd', null, '↑'), h('kbd', null, '↓'), ' choose ', h('kbd', null, 'Enter'), ' decide')), detail));

  function row(r) {
    return h('button.item', { role: 'option', tabindex: '-1', data: { id: r.id }, onclick: () => choose(r.id) },
      r.kind === 'user' ? parts.face(r.person ?? { name: r.targetName }, 34) : h('span.accounts-desk-globe', null, icon('globe', 20)),
      h('span.item-main', null, h('span.item-title.truncate', null, r.targetName), h('span.item-sub.truncate', null, reasonLabel(r.reason))),
      h('span.accounts-desk-when', null, parts.ago(r.doneAt ?? r.at).replace(' ago', '').replace(/^an? /, '1 ')));
  }
  const walk = walkList(rows, id => choose(Number(id)), () => detail.querySelector('[data-first]')?.focus());

  function choose(id) {
    chosen = id;
    walk.mark(id);
    const r = list.find(x => x.id === id);
    if (r && drawn === id) {                              // half a sentence of a reason survives when the list changes around it, but what was added to the report has to be read
      const next = tale(r);
      if (next.of !== told.of) { told.el.replaceWith(next.el); told = next; }
      return;
    }
    if (!r) return;
    drawn = id;
    detail.replaceChildren(...reportView(r));
    detail.scrollTop = 0;
  }

  /** A colleague was quicker. The next report never slides under the pointer of somebody who is just about to press a button. */
  function taken(hadFocus) {
    chosen = drawn = null;
    const next = list.length ? h('button', { onclick: () => { choose(list[0].id); walk.focus(); } }, 'Next report') : null;
    detail.replaceChildren(h('div.empty', { role: 'status' }, icon('check'), h('p', null, 'Somebody else has just settled this report.'), next));
    if (hadFocus) (next ?? detail).focus();
  }

  async function refresh(own = false) {
    const mine = ++run;
    clearTimeout(retry);
    let answer;
    try { answer = await d.ask('accounts.desk', { state }); } catch (err) {
      if (mine !== run || !el.isConnected) return;
      if (drawn !== null) { retry = setTimeout(refresh, 3000, own); return; }             // what is being read stays, and so does a half written reason
      detail.replaceChildren(h('div.empty', null, icon('unplug'), h('p', null, err.message), h('button', { onclick: () => refresh() }, 'Try again')));
      return;
    }
    if (mine !== run || !el.isConnected) return;
    // A button that sleeps while the server answers has already lost the focus, so after an act of one's own it always goes on to the next report.
    const before = list.findIndex(r => r.id === chosen), hadFocus = own || rows.contains(document.activeElement) || (before >= 0 && detail.contains(document.activeElement));
    list = answer.reports;
    rows.replaceChildren(...list.map(row));
    if (!own && state === 'open' && chosen !== null && !list.some(r => r.id === chosen)) { taken(hadFocus); return; }
    if (!list.length) {
      chosen = drawn = null;
      if (hadFocus) detail.focus();
      detail.replaceChildren(h('div.empty', null, icon(state === 'open' ? 'check' : 'inbox'), h('p', null, state === 'open' ? 'Nothing is waiting. Quiet evening.' : 'No report has been settled yet.')));
      return;
    }
    const still = list.some(r => r.id === chosen);
    choose(still ? chosen : list[Math.min(Math.max(before, 0), list.length - 1)].id);
    if (!still && (hadFocus || before < 0)) walk.focus();
  }

  // ── one report ──────────────────────────────────────────────────────────
  function said(r) {
    const lines = r.evidence.said ?? [];
    if (!lines.length) return h('p.dim', null, 'Nothing in the ten minutes before the report that the reporter could hear.');
    return h('ol.accounts-desk-said', null, lines.map(l => h('li', null,
      h('time', { title: `${CHANNEL[l.channel] ?? ''}${l.world ? ` in ${l.world}` : ''}` }, clock(l.at)), h('span.accounts-desk-words', null, l.text), h('span.accounts-desk-how', null, CHANNEL[l.channel] ?? ''))));
  }
  /** What the reporter says and what the server heard. Both can grow while the report is open. */
  function tale(r) {
    const nodes = [h('p.accounts-desk-reason', null, icon('flag', 17), reasonLabel(r.reason))];
    if (r.text) nodes.push(h('h4', null, `${r.by.name} writes`), h('blockquote.accounts-desk-quote', null, r.text));
    if (r.kind === 'user') nodes.push(h('h4', null, 'What the server heard'), said(r));
    return { of: JSON.stringify([r.text, r.evidence.said]), el: h('div.accounts-desk-tale', { 'aria-live': 'polite' }, nodes) };
  }
  function reportView(r) {
    const { where } = r.evidence, person = r.person;
    // To the spot where the reporter stood; a world is worth a look also when it was reported from outside.
    const spot = r.world && where?.id !== r.world.id ? { id: r.world.id } : where?.id ? where : null;
    const go = spot ? h('button.small', { onclick: () => { ui.closeAll(); app.travel.to(spot.id, spot.at && { at: spot.at }).catch(() => {}); } }, icon('map-pinned', 16), r.world ? 'Go to the world' : 'Go to the place') : null;
    const title = r.kind === 'user'
      ? h('button.accounts-desk-name', { onclick: () => d.go('people', r.targetId), disabled: !person, title: 'Open the page of this person' }, h('span.truncate', null, r.targetName))
      : h('span.accounts-desk-name', null, h('span.truncate', null, r.world?.name ?? r.targetName));
    const head = h('header.accounts-desk-head', null,
      r.kind === 'user' ? parts.face(person ?? { name: r.targetName }, 52) : h('span.accounts-desk-globe.is-big', null, icon('globe', 28)),
      h('div.grow', null, title, h('p.sub', null, `Reported by ${r.by.name}, ${parts.ago(r.at)}${where ? `, in ${where.name}` : ''}${r.others ? `. ${r.others} more about the same` : ''}`)), go);

    told = tale(r);
    const blocks = [told.el];
    if (r.kind !== 'user') {
      const w = r.world ?? r.evidence.world;
      blocks.push(h('h4', null, 'The world'), h('p', null, w.blurb || 'It has no description.'),
        h('p.sub', null, `${w.by ? `Made by ${w.by}. ` : ''}${r.world ? { public: 'Everybody can find it.', unlisted: 'Only people with a link find it.', private: 'It is private.' }[w.visibility] : 'It has been deleted since.'}`));
    }
    if (r.before.length) blocks.push(h('h4', null, r.kind === 'user' ? 'Before this' : `Before this, ${person.name}`), historyRows(a, r.before));

    if (r.doneAt) {
      blocks.push(h('div.accounts-desk-settled', null, icon('check', 18), h('p', null, h('b', null, `${r.doneBy}, ${parts.ago(r.doneAt)}: `), r.note || (r.outcome === 'acted' ? 'Dealt with.' : 'Nothing to do.'))));
      return [head, ...blocks];
    }
    const nothing = h('button', { onclick: e => settle(e.currentTarget, r) }, 'Nothing to do');
    if (r.kind === 'user' && person) blocks.push(measureForm(d, { person, whyNot: r.whyNot, reach: r.reach, first: r.first, reason: SAY[r.reason] ?? '', report: r.id, beside: nothing }));
    else if (r.world && !r.world.system && !r.world.hidden) {
      if (person) blocks.push(h('button.small.accounts-desk-maker', { onclick: () => d.go('people', person.id) }, icon('user', 16), `Look at ${person.name}`));
      blocks.push(hideForm(d, { world: r.world, whyNot: r.whyNot, reason: SAY[r.reason] ?? '', report: r.id, beside: nothing }));
    } else {
      blocks.push(h('p.sub', null, r.world?.hidden ? 'This world is out of the atlas already.' : r.world ? 'This world belongs to the house. An admin can change what stands in it.' : 'Nothing is left to act on.'));
      nothing.dataset.first = '';
      blocks.push(h('div.accounts-desk-actions', null, nothing));
    }
    return [head, ...blocks];
  }
  async function settle(button, r) {
    if (await parts.attempt(button, () => d.ask('accounts.settle', { report: r.id, outcome: 'nothing' }))) d.done('Settled. Nothing was done.');
  }

  refresh();
  return { refresh, end() { run++; clearTimeout(retry); } };
}
