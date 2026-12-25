// The panel "Favours": what you have promised, how to get there, how to get out of it, and who in the city knows you how well. Owner: W19.4.
import { PEOPLE, personOf } from '../../shared/people.js';

export function createPanel(folk, favours) {
  const { app } = folk, { h, icon } = app.ui;
  let body = null, known = false;             // known: has the server said who asks? Until then everybody stands there in the order of the list

  const panel = app.ui.panel({
    id: 'folk.favours', title: 'Favours', icon: 'heart-handshake', size: 'lg', menu: { label: 'Favours', order: 30, group: 'yours' },
    mount(el) { body = el; known = false; draw(); favours.refresh(); return () => { body = null; }; },
  });

  function face(id, small = false) {
    const el = h('span.folk-face', { class: small ? 'is-small' : '', 'aria-hidden': 'true' });
    folk.face(id, 128).then(url => { if (url) el.replaceChildren(h('img', { src: url, alt: '', draggable: 'false' })); });
    return el;
  }

  /** Words on the button that leads there, or null when it can be done right here. */
  function way(c) {
    const { where } = c, here = app.store.get('world');
    if (!where) return null;
    if (where.home) return where.home.id === here?.id ? null : `Go to ${where.home.name}`;
    if (where.world && where.world === here?.slug) return null;
    return folk.inCity() ? 'Show me where' : 'Back to the city';
  }

  /** For a control that is drawn again and again: its name, under which it gets the focus back, and whether the focus begins there. */
  const keep = (name, first) => ({ 'data-keep': name, ...(first && { 'data-autofocus': '' }) });

  function promise(c, i) {
    const words = way(c);
    return h('li.folk-promise', { class: c === favours.current() ? 'is-on' : '' }, face(c.who),
      h('div.grow', null,
        h('h4', null, c.title, c.goal > 1 ? h('span.badge.num', null, `${c.n} of ${c.goal}`) : null),
        h('p', null, c.hint),
        h('p.item-sub', null, `For ${favours.nameOf(c.who)}.`, c.thing && c.to.length ? ` You are carrying: ${c.thing.title.toLowerCase()}, for ${c.to.map(favours.nameOf).join(', ')}.` : '', c.coins ? ` Worth ${c.coins} coins.` : c.later ? ' Pays in friendship today: coins come again after midnight.' : '')),
      h('div.folk-promise-keys', null,
        words ? h('button.small.primary', { ...keep(`way:${c.id}`, i === 0), onclick: () => favours.show({ favour: c.id }) }, words) : null,
        h('button.small.ghost', { ...keep(`drop:${c.id}`, i === 0 && !words), 'aria-label': `Give up: ${c.title}`, onclick: () => giveUp(c) }, 'Give up')));
  }
  async function giveUp(c) {
    if (await app.ui.confirm(`Give up "${c.title}"? ${favours.nameOf(c.who)} will not mind, and may ask you again today.`, { yes: 'Give it up', no: 'Keep it' })) favours.giveUp(c.id);
  }

  function friend({ id, word, asks, points }, first) {
    const p = personOf(id), said = asks ? 'Has something to ask' : points ? word : 'You have not met yet';
    return h('button.card.folk-friend', { ...keep(`who:${id}`, first), class: asks ? 'asks' : '', onclick: () => favours.show({ who: id }), 'aria-label': `${p.name}, ${p.trade}. ${points ? `${word}. ` : ''}${asks ? 'Has something to ask. ' : ''}Show me where.` },
      face(id, true), h('span.grow', null, h('b', null, p.name), h('span.item-sub', null, p.trade), h('span.folk-friend-word', null, said), asks && points ? h('span.item-sub', null, word) : null));
  }

  function draw() {
    if (!body) return;
    const { open, today, most, dry, people } = favours.get(), waiting = people?.filter(p => p.asks).length ?? 0;
    const held = body.contains(document.activeElement) ? document.activeElement : null, name = held?.dataset.keep, seen = app.input.device === 'pad' || Boolean(held?.matches(':focus-visible'));      // whoever has a gamepad in the hands always sees where they are
    const waits = !known && Boolean(held?.hasAttribute('data-autofocus'));      // nobody has moved yet, and only now it is known who comes first
    const state = today >= most ? 'ALL PAID FAVOURS OF TODAY ARE DONE' : dry ? 'COINS COME AGAIN AFTER MIDNIGHT' : `${today} OF ${most} PAID FAVOURS TODAY`;
    body.replaceChildren(
      h('div.folk-glass.screen', { role: 'status' }, h('span', null, state), h('span', null, waiting ? `${waiting} WAITING TO ASK` : open.length ? `${open.length} PROMISED` : people ? 'COME BACK TOMORROW' : '')),
      open.length ? h('ul.folk-promises', null, ...open.map(promise))
        : h('p.folk-nothing', null, icon('hand-heart', 22), h('span', null, waiting ? 'You have promised nothing. Somebody below has something to ask: choose them, and a mark leads you there.' : 'You have promised nothing, and nobody needs anything more today. A talk is always free.')),
      h('h3', null, 'Friends in the city'),
      h('div.cards.folk-friends', null, ...(people ?? PEOPLE.map(p => ({ id: p.id, word: '', asks: false, points: true }))).toSorted((a, b) => b.asks - a.asks).map((p, i) => friend(p, i === 0 && !open.length))));
    known = Boolean(people);
    if (!held) return;
    const all = [...body.querySelectorAll('[data-keep]')], first = all.find(el => el.hasAttribute('data-autofocus'));
    (waits ? first : all.find(el => el.dataset.keep === name) ?? first)?.focus({ focusVisible: seen });
  }

  return { open: () => panel.open(), refresh: draw };
}
