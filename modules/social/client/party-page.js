// The page "Party" of the People panel: who travels with me, where they are, and whom I could ask along. Owner: W10.3.
import { MOST } from '../shared/messages.js';

const REST = 1000;                       // ms: a question that slides in under somebody's finger does not take that press for its answer
const SETTLE = 60;                       // ms: news that arrive together redraw the page once

/** party: { get, asked, waits, has, invite, request, take, watch } of party.js. */
export function createPartyPage(c, party) {
  const { app, kit } = c, { h, icon } = app.ui;

  /** Somebody who travels is on the way, whatever the server still knows of the place they come from. The same while they are in this room and not yet in the picture. */
  const placeText = p => (p.coming || (p.place.state === 'here' && !app.players.get(p.id)) ? 'on the way'
    : ({ here: 'here with you', offline: 'lost the connection, the place is kept for a while' })[p.place.state] ?? kit.whereText(p.place));
  const markOf = p => ({ here: 'here', offline: 'off' })[p.place.state] ?? 'on';
  const capital = text => text[0].toUpperCase() + text.slice(1);

  // ── members ─────────────────────────────────────────────────────────────
  /** Two of us are in different places: the way back together. The first one is the one the party is for, the second goes the other way. */
  function together(m, leads, mine) {
    const call = () => c.friends.call(m.id, m.name), join = () => c.friends.join(m.id), here = `Ask ${m.name} to come here`;
    const ask = () => kit.button(null, call, { icon: 'megaphone', kind: 'ghost', title: here });
    if (leads) return [kit.button(`Take me to ${m.name}`, party.take, { kind: 'good' }), ask()];
    if (m.coming) return [];                                    // their line says it
    if (!mine) return [m.place.join ? kit.button('Join', join, { kind: 'good', title: `Go to ${m.name}` }) : ask()];
    const out = [m.follow ? kit.button('Bring here', () => party.request('bring', { id: m.id }), { kind: 'good', title: `Bring ${m.name} here` }) : kit.button('Ask to come', call, { title: here })];
    if (m.place.join) out.push(kit.button(null, join, { icon: 'door-open', kind: 'ghost', title: `Go to ${m.name}` }));
    return out;
  }

  function memberRow(m, p, me) {
    const mine = p.leader === me, leads = m.id === p.leader, actions = [];
    if (m.id !== me) {
      if (m.place.state === 'online') actions.push(...together(m, leads, mine));
      if (mine && m.place.state !== 'offline') actions.push(kit.button(null, () => party.request('lead', { id: m.id }), { icon: 'crown', kind: 'ghost', title: `Let ${m.name} lead` }));
      if (mine) actions.push(kit.button(null, async () => {
        if (await app.ui.confirm(`Take ${m.name} out of the party?`, { yes: 'Take out', no: 'Keep' })) await party.request('kick', { id: m.id });
      }, { icon: 'user-round-minus', kind: 'ghost', title: `Take ${m.name} out of the party` }));
    }
    const words = [m.id === me ? 'you' : placeText(m)];
    if (!leads && !m.follow) words.push('does not follow the leader');
    const row = kit.personRow(m, { mark: markOf(m), actions, sub: capital(words.join(', ')), size: 44 });
    if (leads) row.querySelector('.social-name').append(h('span.badge.warn.social-party-lead', null, icon('crown', 13), 'Leads'));
    for (const b of row.querySelectorAll('button')) b.dataset.keep = `${m.id}|${b.title || b.textContent}`;
    return row;
  }

  function head(p, me) {
    const leader = p.members.find(m => m.id === p.leader), here = p.members.filter(m => m.place.state === 'here').length, left = MOST.party - p.members.length, mine = p.leader === me;
    const together = here === p.members.length ? 'Everybody is here.' : here > 1 ? `${here} of ${p.members.length} are here with you.` : p.members.some(m => m.id !== me && m.coming) ? 'Nobody else is here yet.' : 'Everybody is somewhere else.';
    const keep = (el, key) => { el.dataset.keep = key; return el; };
    return h('header.social-party-head', null,
      h('div.grow', null,
        h('h3', null, mine ? 'Your party' : `${leader?.name ?? 'Somebody'}'s party`),
        h('p.sub', null, `${together} ${left ? `Room for ${left} more.` : 'No room left.'}`),
        h('div.social-party-seats', { role: 'img', 'aria-label': `${p.members.length} of ${MOST.party} places taken` }, Array.from({ length: MOST.party }, (_, i) => h('i', { class: i < p.members.length ? 'is-lit' : null })))),
      h('div.row.gap-s', null,
        mine ? keep(kit.button('Everybody ready?', () => party.request('check'), { icon: 'list-checks', small: false }), 'check') : null,
        keep(kit.button('Leave', () => party.request('leave'), { icon: 'log-out', kind: 'ghost', small: false }), 'leave')));
  }

  function travel(p, me) {
    const self = p.members.find(m => m.id === me);
    if (!self) return null;
    if (p.leader === me) return h('p.social-party-note', null, icon('footprints', 20), 'Go through any door, also into your own private worlds: the others follow six seconds later, unless they choose to stay.');
    const box = h('input', { type: 'checkbox', checked: self.follow, data: { keep: 'follow' } });
    box.addEventListener('change', async () => {
      try { await party.request('follow', { on: box.checked }); } catch (err) { box.checked = !box.checked; app.ui.toast(err.message, { kind: 'bad' }); }
    });
    return h('label.social-party-note', null, icon('footprints', 20), h('span.grow', null, h('b', null, 'Travel together'), h('span.item-sub', null, 'When the leader goes through a door, you follow. You can still stay each time.')), box);
  }

  // ── who waits for me ────────────────────────────────────────────────────
  function waitRow(w) {
    const buttons = [kit.button(w.yes, () => w.answer(true), { kind: 'good' }), kit.button(w.no, () => w.answer(false), { kind: 'ghost' })], left = REST - (performance.now() - w.since);
    for (const b of buttons) {
      b.dataset.keep = `${w.id}|${b.textContent}`;
      if (left > 0) { b.disabled = true; setTimeout(() => { b.disabled = false; }, left); }
    }
    return kit.personRow(w.person, { sub: w.line, mark: 'on', actions: buttons });
  }

  // ── whom to ask ─────────────────────────────────────────────────────────
  /** Friends who are online and everybody around, each once. */
  function candidates() {
    const people = new Map(), waiting = new Map(party.asked().map(a => [a.id, a])), wants = new Set(party.waits().map(w => w.person.id));
    for (const a of waiting.values()) people.set(a.id, { person: a, sub: 'Has not answered yet', mark: 'on' });
    for (const f of c.friends.list()) if (f.place && f.place.state !== 'offline') people.set(f.id, { person: f, sub: capital(['friend', placeText(f)].join(', ')), mark: markOf(f) });
    for (const p of kit.around()) {
      if (people.has(p.id)) continue;
      people.set(p.id, { person: kit.personOf(p), sub: 'Here with you', mark: 'here' });
    }
    return [...people.values()].filter(e => !party.has(e.person.id) && !wants.has(e.person.id)).map(e => ({ ...e, waits: waiting.has(e.person.id) }));
  }
  function askRow({ person, sub, mark, waits }) {
    const action = waits ? h('span.badge.warn', null, icon('hourglass', 13), 'Invited') : kit.button('Invite', () => party.invite(person.id), { icon: 'user-round-plus' });
    const row = kit.personRow(person, { sub, mark, actions: [action] });
    for (const b of row.querySelectorAll('button')) b.dataset.keep = `ask|${person.id}|${b.textContent}`;
    return row;
  }

  // ── the page ────────────────────────────────────────────────────────────
  function draw(el) {
    const p = party.get(), me = kit.me(), people = !p || p.members.length < MOST.party ? candidates() : [], waits = party.waits(), out = [];
    const asks = waits.length ? [h('h3', null, 'Waiting for your answer'), h('div.list', null, waits.map(waitRow))] : [];
    if (p) {
      out.push(head(p, me), h('div.list', null, [...p.members].sort((a, b) => (b.id === p.leader) - (a.id === p.leader)).map(m => memberRow(m, p, me))), travel(p, me), ...asks);
      if (people.length) out.push(h('h3', null, 'Invite somebody'), h('div.list', null, people.map(askRow)));
    } else {
      out.push(h('div.social-party-alone', null, icon('users-round', 34), h('div', null, h('h3', null, 'You are on your own right now'),
        h('p.sub', null, 'A party of up to eight goes through every door together. Invite somebody, and it begins with the first yes.'))), ...asks);
      out.push(people.length ? h('div', null, h('h3', null, 'Invite somebody'), h('div.list', null, people.map(askRow)))
        : waits.length ? null : app.store.get('world')?.slug === 'overglass'
          ? kit.empty('footprints', 'The streets are yours right now. Ask a friend to come over.', kit.button('Friends', () => c.people.open('friends'), { icon: 'heart-handshake' }))
          : kit.empty('door-open', 'Nobody is around, and none of your friends are online. Somebody in the city may like company.', kit.button('Go to Overglass', () => app.travel.home(), { icon: 'house' })));
    }
    el.replaceChildren(...out.filter(Boolean));
  }

  c.people.tab({
    id: 'party', title: 'Party', icon: 'users-round', order: 30,
    mount(el) {
      let timer = 0;
      const redraw = kit.keepFocus(el);                       // a redraw must not take the keyboard away from somebody who walks through the list with it
      const soon = () => { timer ||= setTimeout(() => { timer = 0; redraw(() => draw(el)); }, SETTLE); };
      const offs = [party.watch(soon), ...['player:join', 'player:leave', 'player:update'].map(e => app.bus.on(e, soon)), ...['social.friends', 'social.presence'].map(t => app.net.on(t, soon))];
      el.classList.add('social-party-page');
      draw(el);
      return () => { clearTimeout(timer); for (const off of offs) off(); };
    },
  });
}
