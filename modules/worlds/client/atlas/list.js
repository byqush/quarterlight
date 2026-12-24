// The list of worlds: everything the sky shows, as pictures with names, for people who would rather read. The atlas and the small
// chooser of c.parts.atlas.pick() use the same one.
//
//   const list = createList(app, c, el, { state, tabs, choose(card), change(state), make });     state: { tab, search, tag, sort }, kept by the caller
//                                                                                      make: a button to make a world of one's own beside the filters
//   list.show(patch)     another tab, tag, search or order
//   list.stop()
import { SORTS, TAGS } from '../../shared/messages.js';

const PAGE = 24, PAUSE = 260;                          // cards at a time; ms after the last letter before the server is asked
export const TAB_WORDS = { bright: 'Brightest', new: 'New', friends: 'Friends here', mine: 'Mine', liked: 'Your hearts', house: 'Built by the house' };
const SORT_WORDS = { glow: 'Brightest first', new: 'Newest first', likes: 'Most hearts', visits: 'Most visited', name: 'By name' };
const NOTHING = {
  bright: ['moon-star', 'No lights yet.'],
  new: ['sparkles', 'Nobody has opened a world yet. The first one could be yours.'],
  friends: ['users-round', 'None of your friends is in an open world right now.'],
  mine: ['orbit', 'You have not made a world yet. It takes less than a minute.'],
  liked: ['heart', 'Worlds you give a heart to are kept here. The heart is on the page of every world.'],
  house: ['house', 'The house has nothing open right now.'],
};
export const number = n => Number(n || 0).toLocaleString('en-GB');
export const count = (n, one, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;
/** card: a card of a world or a light of the sky. */
export const madeBy = card => (card.house ? 'Built by the house' : card.mine ? 'Yours' : `${card.by ? `by ${card.by}` : 'by somebody who left'}${card.builds || card.role === 'editor' ? ', you build here' : ''}`);

/** A card in a list. */
export function cardOf(app, c, card, choose) {
  const { h, icon } = app.ui, closed = card.visibility !== 'public';
  const here = card.friends.length ? h('span.badge.good', null, icon('users-round', 13), card.friends.length === 1 ? `${card.friends[0]} is there` : `${card.friends.length} friends there`)
    : card.people ? h('span.badge.good', null, count(card.people, 'person', 'people'), ' there') : null;
  return h('button.card.worlds-atlas-card', { data: { world: card.id }, onclick: () => choose(card) },
    h('span.worlds-atlas-shot', null, c.picture(card), h('span.worlds-atlas-badges', null, here,
      closed ? h('span.badge.warn', null, icon(card.visibility === 'private' ? 'lock' : 'link', 13), card.visibility === 'private' ? 'Private' : 'Unlisted') : null,
      card.lit ? null : h('span.badge', null, 'Not lit yet'))),
    h('span.card-title.truncate', null, card.name),
    h('span.card-meta.worlds-atlas-line', null, h('span.truncate', { class: card.mine ? 'is-mine' : card.house ? 'is-house' : '' }, madeBy(card)),
      h('span.worlds-atlas-counts.num', null, h('span', { title: 'Visits', 'aria-label': count(card.visits, 'visit') }, icon('footprints', 14), number(card.visits)), h('span', { title: 'Hearts', 'aria-label': count(card.likes, 'heart') }, icon('heart', 14), number(card.likes)))));
}

export function createList(app, c, el, { state, tabs, choose, change = () => {}, autofocus = false, make = false }) {
  const { h, icon } = app.ui, cards = new Map();
  let asked = 0, total = 0, timer = 0, stopped = false;

  const pages = tabs.length > 1 ? h('div.tabs.worlds-atlas-tabs', { role: 'tablist', 'aria-label': 'Which worlds' }, tabs.map(id => h('button', { role: 'tab', data: { tab: id }, onclick: () => show({ tab: id }) }, TAB_WORDS[id]))) : null;
  const search = h('input', { type: 'search', placeholder: 'World, builder or word', 'aria-label': 'Search worlds', maxlength: 60, spellcheck: 'false', autocomplete: 'off', value: state.search ?? '', oninput: () => {
    clearTimeout(timer);
    timer = setTimeout(() => show({ search: search.value }), PAUSE);
  }, onkeydown: e => { if (e.key === 'Enter') { clearTimeout(timer); show({ search: search.value }); } } });
  if (autofocus) search.dataset.autofocus = '';
  const tag = h('select', { 'aria-label': 'Only worlds with this word', onchange: () => show({ tag: tag.value || null }) });
  const sort = h('select', { 'aria-label': 'Order', onchange: () => show({ sort: sort.value || null }) }, h('option', { value: '' }, 'Usual order'), SORTS.map(id => h('option', { value: id }, SORT_WORDS[id])));
  const grid = h('div.cards.worlds-atlas-cards'), status = h('p.dim.worlds-atlas-status', { role: 'status' }), foot = h('div.worlds-atlas-more');
  el.append(...[pages, h('div.worlds-atlas-tools', null, h('label.search', null, icon('search'), search), tag, sort, make ? h('button', { onclick: () => c.parts.wish.create() }, icon('plus', 18), 'Make a world') : null), status, grid, foot].filter(Boolean));

  function paint() {
    for (const b of pages?.children ?? []) b.setAttribute('aria-selected', String(b.dataset.tab === state.tab));
    pages?.querySelector('[aria-selected=true]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });         // on a phone the row is wider than the window
    const words = state.tag && !TAGS.includes(state.tag) ? [state.tag, ...TAGS] : TAGS;             // wrights may use words of their own
    tag.replaceChildren(h('option', { value: '' }, 'Every kind'), ...words.map(t => h('option', { value: t }, t[0].toUpperCase() + t.slice(1))));
    tag.value = state.tag ?? '';
    sort.value = state.sort ?? '';
    if (search.value.trim() !== (state.search ?? '').trim()) search.value = state.search ?? '';
  }

  /** What stands in place of the cards when there are none, always with a way on. */
  function nothing() {
    const narrowed = state.search?.trim() || state.tag;
    const [name, text] = narrowed ? ['search-x', state.tag && !state.search?.trim() ? `No world here carries the word "${state.tag}".` : `Nothing here matches "${state.search.trim()}"${state.tag ? ` and carries the word "${state.tag}"` : ''}.`] : NOTHING[state.tab];
    const way = narrowed ? h('button', { onclick: () => { search.value = ''; show({ search: '', tag: null }); } }, 'Show all')
      : ['mine', 'new'].includes(state.tab) ? h('button.primary', { onclick: () => c.parts.wish.create() }, icon('plus', 18), 'Make a world') : null;
    return h('div.empty', null, icon(name), h('p', null, text), way);
  }

  async function load(more = false) {
    const turn = ++asked, offset = more ? cards.size : 0;
    grid.setAttribute('aria-busy', 'true');
    let answer;
    try {
      answer = await c.ask('list', { tab: state.tab, offset, limit: PAGE, ...(state.search?.trim() && { search: state.search.trim() }), ...(state.tag && { tag: state.tag }), ...(state.sort && { sort: state.sort }) });
    } catch (err) {
      if (stopped || turn !== asked) return;
      grid.removeAttribute('aria-busy');
      if (more) { c.say(err); return; }
      cards.clear(); foot.replaceChildren(); status.textContent = '';
      grid.replaceChildren(h('div.empty', null, icon('unplug'), h('p', null, err.message), h('button', { onclick: () => load() }, 'Try again')));
      return;
    }
    if (stopped || turn !== asked) return;                                 // somebody typed on in the meantime
    grid.removeAttribute('aria-busy');
    if (!more) { cards.clear(); grid.replaceChildren(); }
    total = answer.total;
    let first = null;
    for (const card of answer.cards) {
      if (cards.has(card.id)) continue;                                    // the order may have changed between two pages
      const node = cardOf(app, c, card, choose);
      cards.set(card.id, node);
      grid.append(node);
      first ??= node;
    }
    if (!cards.size) grid.append(nothing());
    status.textContent = total ? count(total, 'world') : '';
    const had = foot.contains(document.activeElement);
    foot.replaceChildren(...(answer.cards.length && cards.size < total ? [h('span.dim.num', null, `${number(cards.size)} of ${number(total)}`), h('button', { onclick: () => load(true) }, 'Show more')] : []));
    if (more && had) first?.focus();
  }

  function show(patch) {
    clearTimeout(timer);
    const before = JSON.stringify(state);
    Object.assign(state, patch);
    paint();
    if (before === JSON.stringify(state) && cards.size) return;
    change(state);
    load();
  }

  // Likes, covers, names: whoever changes a card says so, and the picture in the list follows.
  const off = app.bus.on('worlds:card', ({ card }) => {
    const old = cards.get(card?.id);
    if (!old) return;
    const node = cardOf(app, c, card, choose), focused = old === document.activeElement;
    old.replaceWith(node);
    cards.set(card.id, node);
    if (focused) node.focus();
  });
  const gone = app.bus.on('panel:close', ({ id }) => { if (id === 'worlds-keep' || id === 'worlds-page') { const top = el.closest('.panel-body')?.scrollTop; if (state.tab === 'mine') load().then(() => { if (top) el.closest('.panel-body')?.scrollTo(0, top); }); } });

  paint();
  load();
  return { show, reload: () => load(), search, stop() { stopped = true; clearTimeout(timer); off(); gone(); } };
}
