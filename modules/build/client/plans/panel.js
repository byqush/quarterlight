// The library: ready-made blueprints, the own ones, those others share, and the Raisings that are going on in this world.
import { LIMIT, MSG } from '../../shared/ids.js';
import { countCells, unpackClip } from '../../shared/clip.js';
import { nameList } from '../../shared/raising.js';

const TABS = [['ready', 'Ready-made'], ['mine', 'Mine'], ['shared', 'Shared'], ['raisings', 'Raisings']];
const number = n => n.toLocaleString('en-US');
const metres = ([w, h, d]) => `${w} × ${d} m, ${h} m high`;

export function createPanel(app, core, { pictures, sites, starters, save }) {
  const { h, icon } = app.ui, clips = new Map();
  let tab = 'ready', chosen = null, word = '', lists = { mine: [], shared: [] }, view = null, loading = null;

  const ready = () => starters().map(s => ({ id: s.id, title: s.title, size: s.size, about: s.about, group: s.group, ready: true }));
  const cards = () => (tab === 'ready' ? ready() : lists[tab] ?? []);

  /** The clip behind a card. What came from the server once is kept until the page is closed: a blueprint never changes, only its name does. */
  function clipOf(card) {
    let p = clips.get(card.id);
    if (!p) {
      p = card.ready ? Promise.resolve().then(() => unpackClip(starters().find(s => s.id === card.id).clip())) : app.net.request(MSG.GET, { id: card.id }).then(r => unpackClip(r.clip));
      clips.set(card.id, p);
      p.catch(() => clips.delete(card.id));
    }
    return p;
  }
  const oops = err => { app.ui.toast(err.message, { kind: 'warn' }); app.audio.play('ui:error'); };

  function refresh() {
    loading ??= app.net.request(MSG.LIST).then(r => { lists = r; }).catch(err => { if (view) oops(err); }).finally(() => { loading = null; if (view) { heads(); board(); } });
    return loading;
  }

  // ── what one can do with a blueprint ────────────────────────────────────
  /** What was chosen hangs at the crosshair now, so nothing may lie over the view or keep the keyboard: not the shelf, not the menu this was opened from. */
  const aside = () => app.ui.closeAll();
  async function putDown(card) {
    try {
      const clip = await clipOf(card);
      aside();
      core.setTool('stamp', { clip, title: card.title, once: true });
    } catch (err) { oops(err); }
  }

  async function raise(card) {
    try {
      const clip = await clipOf(card);
      if (!countCells(clip)) { app.ui.toast('This blueprint holds things but no blocks, so there is nothing to pour. Put it down instead.', { kind: 'warn' }); return; }
      aside();
      core.setTool('stamp', {
        clip, title: `Raise: ${card.title}`, doing: `Raising: ${card.title}`, once: true,
        async confirm(at, turns, mirror) {
          try { await app.net.request(MSG.RAISE, { id: card.id, at, turns, mirror }); } catch (err) { oops(err); return; }
          app.audio.play('build:call');
          core.stop();                                             // pouring is for everybody, and nobody needs tools for it
        },
      });
    } catch (err) { oops(err); }
  }

  async function rename(card) {
    const r = await app.ui.dialog({ title: 'A new name', fields: [{ key: 'title', label: 'Name', type: 'text', value: card.title, max: LIMIT.title }], actions: [{ id: 'no', label: 'Keep the old one' }, { id: 'ok', label: 'Rename', primary: true }] });
    const title = r?.action === 'ok' ? r.values.title.trim() : '';
    if (title && title !== card.title) change(card, { title });
  }
  async function change(card, patch) {
    try { const { card: next } = await app.net.request(MSG.EDIT, { id: card.id, ...patch }); lists.mine = lists.mine.map(c => (c.id === next.id ? next : c)); chosen = next; app.audio.play('ui:confirm'); if (view) board(); } catch (err) { oops(err); if (view) side(); }
  }
  async function drop(card) {
    if (!await app.ui.confirm(`Throw "${card.title}" away?\nWhat was built with it stays where it is. The blueprint itself cannot be brought back.`, { yes: 'Throw it away', no: 'Keep it', danger: true })) return;
    try { await app.net.request(MSG.DROP, { id: card.id }); lists.mine = lists.mine.filter(c => c.id !== card.id); clips.delete(card.id); chosen = null; if (view) { heads(); board(); } } catch (err) { oops(err); }
  }
  async function callOff(site) {
    if (!await app.ui.confirm(`Call off "${site.title}"?\nThe blocks that were poured stay. The light around them goes out.`, { yes: 'Call it off', no: 'Go on', danger: true })) return;
    try { await app.net.request(MSG.CALL_OFF, { site: site.id }); } catch (err) { oops(err); }
  }

  // ── drawing the panel ───────────────────────────────────────────────────
  const canvas = (card, large) => { const el = h('canvas', { 'aria-hidden': 'true' }); pictures.show(el, card.id + (large ? '+' : ''), () => clipOf(card)); return el; };

  function heads() {
    const counts = { mine: lists.mine.length, shared: lists.shared.length, raisings: sites.all().length };
    view.tabs.replaceChildren(...TABS.map(([id, text]) => h('button', {
      role: 'tab', id: `build-plan-tab-${id}`, 'aria-selected': id === tab, 'aria-controls': 'build-plan-board', tabindex: id === tab ? '0' : '-1', onclick: () => turnTo(id),
    }, text, counts[id] ? h('span.num', null, String(counts[id])) : null)));
  }
  function turnTo(id) {
    if (id === tab) return;
    tab = id; chosen = null;
    app.audio.play('ui:tab');
    heads(); board();
    view.board.scrollTop = 0;
  }

  function tile(card) {
    return h('button.build-plan-card', { 'aria-pressed': chosen?.id === card.id, onclick: () => { chosen = card; mark(); side(); }, ondblclick: () => putDown(card) },
      canvas(card), h('b', null, card.title), h('span', null, card.ready || card.mine ? metres(card.size) : `by ${card.ownerName}`));
  }
  const mark = () => { for (const el of view.board.querySelectorAll('.build-plan-card')) el.setAttribute('aria-pressed', el.dataset.id === chosen?.id); };

  function board() {
    view.root.dataset.tab = tab;
    view.search.hidden = tab === 'raisings' || (cards().length < 7 && !word);
    if (tab === 'raisings') { chosen = null; raisings(); side(); return; }
    const all = cards(), want = word.toLowerCase(), found = all.filter(c => !want || `${c.title} ${c.group ?? ''} ${c.ownerName ?? ''}`.toLowerCase().includes(want));
    chosen = found.find(c => c.id === chosen?.id) ?? found[0] ?? null;
    if (!all.length) view.board.replaceChildren(empty());
    else if (!found.length) view.board.replaceChildren(h('div.empty', null, icon('search'), h('p', null, `No blueprint here is called "${word}".`)));
    else view.board.replaceChildren(h('div.build-plan-grid', null, found.map(c => { const el = tile(c); el.dataset.id = c.id; return el; })));
    side();
  }

  function empty() {
    if (loading) return h('div.empty', null, h('p', null, 'Fetching the blueprints ...'));
    if (tab === 'shared') return h('div.empty', null, icon('users'), h('p', null, 'Nobody has shared a blueprint yet. Yours could be the first: make one, then switch on "Everybody may use it".'));
    return h('div.empty', null, icon('drafting-compass'), h('p', null, 'You have no blueprints yet. Select something you have built, keep it as a blueprint, and you can put it down again in every world where you may build.'),
      core.selection ? h('button.primary', { onclick: () => save(core.selection) }, 'Keep what is selected')
        : h('button', { onclick: () => { aside(); core.setTool('select'); } }, 'Select something'));
  }

  function side() {
    if (!view) return;
    const card = tab === 'raisings' ? null : chosen;
    view.side.hidden = !card;
    if (!card) { view.side.replaceChildren(); return; }
    const facts = card.blocks === undefined ? metres(card.size) : `${metres(card.size)}, ${number(card.blocks)} ${card.blocks === 1 ? 'block' : 'blocks'}${card.things ? ` and ${number(card.things)} ${card.things === 1 ? 'thing' : 'things'}` : ''}`;
    view.side.replaceChildren(...[
      h('div.build-plan-sheet', null, canvas(card, true)),
      h('div.build-plan-words', null, h('h3', null, card.title), card.about ? h('p', null, card.about) : null, card.ready || card.mine ? null : h('p', null, `Drawn by ${card.ownerName}`), h('p.dim.num', null, facts)),
      card.mine ? h('div.build-plan-own', null,
        h('label', null, h('input', { type: 'checkbox', role: 'switch', checked: card.shared, onchange: e => change(card, { shared: e.target.checked }) }), 'Everybody may use it'),
        h('div.row', null, h('button.ghost.small', { onclick: () => rename(card) }, icon('pencil', 15), 'Rename'), h('button.ghost.small', { onclick: () => drop(card) }, icon('trash-2', 15), 'Throw away'))) : null,
      h('div.build-plan-do', null,
        h('button.primary.wide', { onclick: () => putDown(card) }, icon('stamp', 18), 'Put it down'),
        h('button.wide', { onclick: () => raise(card) }, icon('users', 18), 'Raise it together'),
        h('p.dim', null, 'A Raising stands as a ghost. Everybody who comes by can pour blocks into it, and with the last one it lights up.'))].filter(Boolean));
  }

  function raisings() {
    const list = sites.all(), me = app.store.get('me')?.id, keeper = ['owner', 'mod'].includes(app.store.get('role')) || ['mod', 'admin'].includes(app.store.get('me')?.role);
    if (!list.length) { view.board.replaceChildren(h('div.empty', null, icon('users'), h('p', null, 'Nothing is being raised in this world. Choose a blueprint and take "Raise it together": its ghost stands in the world until enough hands have filled it.'), h('button', { onclick: () => turnTo('ready') }, 'Choose a blueprint'))); return; }
    view.board.replaceChildren(h('div.build-raise-list', null, list.map(s => {
      const done = s.total - s.left, p = app.player, away = Math.round(Math.hypot(s.at[0] + s.size[0] / 2 - p.x, s.at[2] + s.size[2] / 2 - p.z));
      return h('article', null,
        h('div', null, h('h3', null, s.title), h('p.dim', null, `Started by ${s.by.name}, ${away < 8 ? 'right here' : `${number(away)} m from you`}`),
          h('div.build-raise-bar', { style: { '--done': String(done / Math.max(1, s.total)) } }, h('i')),
          h('p.num', null, `${number(done)} of ${number(s.total)} blocks`, s.helpers.length ? `, poured by ${nameList(s.helpers.map(q => q.name), s.count - s.helpers.length)}` : '')),
        (s.by.id === me || keeper) && !s.finale ? h('button.small', { onclick: () => callOff(s) }, 'Call off') : null);
    })));
  }

  const panel = app.ui.panel({
    id: 'build.plans', title: 'Blueprints', icon: 'drafting-compass', size: 'lg', menu: { label: 'Blueprints', order: 31, group: 'Create' },
    when: () => Boolean(app.store.get('world')) && (app.player.can('build') || sites.all().length > 0),
    mount(el, data) {
      if (data?.tab) { tab = data.tab; chosen = null; }
      if (data?.id) chosen = { id: data.id };
      word = '';
      view = {
        tabs: h('div.tabs', { role: 'tablist', 'aria-label': 'Blueprints', onkeydown: e => {
          const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
          if (!step) return;
          e.preventDefault();
          turnTo(TABS[(TABS.findIndex(t => t[0] === tab) + step + TABS.length) % TABS.length][0]);
          view.tabs.querySelector('[aria-selected=true]')?.focus();
        } }),
        search: h('div.search', null, icon('search'), h('input', { type: 'search', placeholder: 'Find a blueprint', 'aria-label': 'Find a blueprint', oninput: e => { word = e.target.value.trim(); board(); } })),
        board: h('div.build-plan-board', { id: 'build-plan-board', role: 'tabpanel' }), side: h('aside.build-plan-side'),
      };
      view.root = h('div.build-plan', null, h('div.build-plan-top', null, view.tabs, view.search), view.board, view.side);
      el.append(view.root);
      refresh();
      heads(); board();
      const off = app.bus.on('build:sites', () => { if (!view) return; heads(); if (tab === 'raisings') raisings(); });
      return () => { off(); view = null; };
    },
  });
  return { open: data => panel.open(data), close: () => panel.close(), refresh, get isOpen() { return panel.isOpen; } };
}
