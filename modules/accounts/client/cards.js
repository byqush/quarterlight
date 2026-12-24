// The card of a person: the panel around it, what you can do with somebody, and keeping it true while it is open. Owner: W09.2.
//   card-view.js   the printed card        card-stage.js   the turning figure        card-edit.js   the tab in which you make your own
import { createCardView } from './card-view.js';
import { createCardTab } from './card-edit.js';

const LOOK_AGAIN = 15000;                            // ms: somebody in another world changes without this browser hearing of it
const SOON = 120;                                    // changes that come this close together are asked for once
const SHOWN = ['name', 'color', 'initials', 'role', 'avatar'];
const GONE = /no longer here/i;                      // the sentence of a.person() on the server

export function createCards(a) {
  const { app, parts } = a, { ui } = app, { h, icon } = ui;
  const me = () => app.store.get('me')?.id, here = id => !!app.players?.get?.(id);

  function goTo(world) {
    const worlds = app.tryUse('worlds');
    if (worlds?.page) { worlds.page(world.id); return; }
    travel(world);
  }
  function travel(world) {
    if (app.store.get('world')?.id === world.id) { ui.toast(`You are in ${world.name} already.`); return; }
    ui.closeAll();
    app.travel.to(world.id).catch(err => app.log.debug('Travel did not work:', err.message));       // travel tells the player itself
  }

  /** What can be done from this card right now. Services of other squads are asked for at this moment, so a missing one leaves no trace. */
  function deeds(card, again) {
    if (card.id === me()) return [{ id: 'edit', label: 'Change it', icon: 'pencil', primary: true, run: () => a.panel.open('card') }];
    const social = app.tryUse('social'), economy = app.tryUse('economy'), near = here(card.id), list = [], reach = !card.blocked && (card.online || near);
    if (card.world && app.store.get('world')?.id !== card.world.id) list.push({ id: 'go', label: 'Go there', icon: 'door-open', primary: true, run: () => travel(card.world) });
    if (reach && social?.whisper) list.push({ id: 'whisper', label: 'Whisper', icon: 'ear', run: () => { ui.closeAll(); return social.whisper(card.id); } });
    if (reach && social?.invite) list.push({ id: 'invite', label: 'Invite', title: 'Invite into your party', icon: 'users-round', run: () => social.invite(card.id) });
    if (reach && near && economy?.trade) list.push({ id: 'trade', label: 'Trade', icon: 'handshake', run: () => economy.trade(card.id) });
    list.push({
      id: 'block', label: card.blocked ? 'Unblock' : 'Block', icon: 'ban', quiet: true,
      async run() { await a.privacy.ask(card); again(); },          // asks first, and says afterwards what it did
    });
    list.push({ id: 'report', label: 'Report', icon: 'flag', quiet: true, run: () => a.safety.report({ kind: 'user', id: card.id, name: card.name }) });
    return list;
  }

  function mount(el, data) {
    const id = data?.id;
    if (!id) return undefined;
    let view = null, closed = false, timer = 0, asked = 0, row = null, drawn = '';
    const slow = setTimeout(() => { if (!view && !closed) el.replaceChildren(h('p.dim.accounts-card-wait', { role: 'status' }, 'Looking for the card...')); }, 300);

    function buttons(card) {
      const list = deeds(card, load), key = JSON.stringify([card.name, card.world, list.map(d => [d.id, d.label])]);
      if (key === drawn) return;
      drawn = key;
      const had = row?.contains(document.activeElement) ? document.activeElement.dataset.deed : null;
      const next = h('div.accounts-card-deeds', { role: 'group', 'aria-label': 'What you can do' }, list.map(d => {
        const b = h('button', { class: d.primary ? 'primary' : d.quiet ? 'ghost' : '', title: d.title, data: { deed: d.id }, onclick: () => parts.attempt(b, d.run) }, icon(d.icon, 18), d.label);
        return b;
      }));
      if (row) row.replaceWith(next); else el.append(next);
      row = next;
      if (had) { const same = next.querySelector(`[data-deed="${had}"]`); if (same) same.focus(); else parts.land(next); }
    }
    function draw(card) {
      if (view) view.show(card);
      else {
        const worlds = app.tryUse('worlds');
        view = createCardView(a, card, { goWorld: goTo, makeWorld: worlds?.create ? () => worlds.create() : null });
        el.replaceChildren(view.el);
      }
      buttons(card);
    }
    function sorry(err) {
      const gone = GONE.test(err.message);
      if (view && !gone) return;                     // an old card is better than none; the next look will tell
      clearInterval(clock);
      view?.dispose();
      view = row = null;
      drawn = '';
      el.replaceChildren(h('div.empty', null, icon(gone ? 'user-x' : 'unplug'), h('p', null, err.message),
        gone ? h('button', { onclick: () => panel.close() }, 'Close') : h('button', { onclick: () => { start(); load(); } }, 'Try again')));
    }
    async function load() {
      const n = ++asked;
      try {
        const { card } = await app.net.request('accounts.card', { id });
        if (!closed && n === asked) draw(card);
      } catch (err) { if (!closed && n === asked) sorry(err); } finally { clearTimeout(slow); }
    }
    const soon = () => { clearTimeout(timer); timer = setTimeout(load, SOON); };

    let clock = 0;
    const start = () => { clearInterval(clock); clock = setInterval(() => { if (!document.hidden && el.checkVisibility()) load(); }, LOOK_AGAIN); };
    const offs = [
      app.bus.on('player:update', ({ player, patch }) => { if (player.id === id && SHOWN.some(key => key in patch)) soon(); }),
      app.bus.on('player:join', ({ player }) => { if (player.id === id) soon(); }),
      app.bus.on('player:leave', ({ player }) => { if (player.id === id) soon(); }),
      app.bus.on('net:back', soon),
      app.store.on('me', () => { if (id === me()) soon(); }),
    ];
    start();
    load();
    return () => {
      closed = true;
      clearTimeout(slow); clearTimeout(timer); clearInterval(clock);
      for (const off of offs) off();
      view?.dispose();
    };
  }

  const panel = ui.panel({ id: 'accounts.card', title: 'Card', icon: 'id-card', size: 'md', mount });
  const open = userId => { if (userId) panel.open({ id: userId }); };

  ui.playerMenu({ id: 'accounts.card', label: 'Look at the card', icon: 'id-card', order: -100, run: p => open(p.id) });
  createCardTab(a, { look: () => open(me()) });
  return { open };
}
