// The list of worlds: everything the sky shows, as pictures with names, for people who would rather read. The atlas and the small
// chooser of c.parts.atlas.pick() use the same one.
//
//   const list = createList(app, c, el, { state, tabs, choose(card), change(state), make });     state: { tab, search, tag, sort }, kept by the caller
//                                                                                      make: a button to make a world of one's own beside the filters
//                                                                                      guide: the first shelf opens with the places where there is something to do
//   list.show(patch)     another tab, tag, search or order
//   list.stop()
import { houseOf } from '../../shared/house.js';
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
export const OFFLINE = 'You are offline. The worlds come back with the connection.';
export const number = n => Number(n || 0).toLocaleString('en-GB');
export const count = (n, one, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;
/** card: a card of a world or a light of the sky. */
export const madeBy = card => (card.house ? 'Built by the house' : card.mine ? 'Yours' : `${card.by ? `by ${card.by}` : 'by somebody who left'}${card.builds || card.role === 'editor' ? ', you build here' : ''}`);

/** A card in a list. A world of the house says in one word and one line what one does there, any other one what its wright wrote about it. */
export function cardOf(app, c, card, choose) {
  const { h, icon } = app.ui, closed = card.visibility !== 'public', place = houseOf(card), line = place?.line ?? card.blurb;
  const here = card.friends.length ? h('span.badge.good', null, icon('users-round', 13), card.friends.length === 1 ? `${card.friends[0]} is there` : `${card.friends.length} friends there`)
    : card.people ? h('span.badge.good', null, count(card.people, 'person', 'people'), ' there') : null;
  return h('button.card.worlds-atlas-card', { data: { world: card.id }, onclick: () => choose(card) },
    h('span.worlds-atlas-shot', null, c.picture(card), place ? h('span.worlds-atlas-does', null, place.does) : null, h('span.worlds-atlas-badges', null, here,
      closed ? h('span.badge.warn', null, icon(card.visibility === 'private' ? 'lock' : 'link', 13), card.visibility === 'private' ? 'Private' : 'Unlisted') : null,
      card.lit ? null : h('span.badge', null, 'Not lit yet'))),
    h('span.card-title.truncate', null, card.name),
    line ? h('span.worlds-atlas-about', null, line) : null,
    h('span.card-meta.worlds-atlas-line', null, h('span.truncate', { class: card.mine ? 'is-mine' : card.house ? 'is-house' : '' }, madeBy(card)),
      h('span.worlds-atlas-counts.num', null, h('span', { title: 'Visits', 'aria-label': count(card.visits, 'visit') }, icon('footprints', 14), number(card.visits)), h('span', { title: 'Hearts', 'aria-label': count(card.likes, 'heart') }, icon('heart', 14), number(card.likes)))));
}

export function createList(app, c, el, { state, tabs, choose, change = () => {}, autofocus = false, make = false, guide = false }) {
  const { h, icon } = app.ui, cards = new Map();
  let asked = 0, total = 0, timer = 0, stopped = false, waiting = false, halls = 0;        // waiting: for the connection. halls: how many cards stand under "Something to do"
  let busy = false, then = null;                                                          // busy: the server is being asked. then: 'click' or 'focus', what the first card gets as soon as it is there

  const pages = tabs.length > 1 ? h('div.tabs.worlds-atlas-tabs', { role: 'tablist', 'aria-label': 'Which worlds' }, tabs.map(id => h('button', { role: 'tab', data: { tab: id }, onclick: () => show({ tab: id }) }, TAB_WORDS[id]))) : null;
  const search = h('input', { type: 'search', placeholder: 'A name, or a word like race or club', 'aria-label': 'Search worlds', maxlength: 60, spellcheck: 'false', autocomplete: 'off', value: state.search ?? '', oninput: () => {
    then = null;
    clearTimeout(timer);
    timer = setTimeout(() => show({ search: search.value }), PAUSE);
  }, onkeydown: e => {
    // Enter goes to the page of the first world that is found, arrow down to its card. Both wait for an answer that is still on its way.
    const key = e.key === 'Enter' ? 'click' : e.key === 'ArrowDown' ? 'focus' : null;
    if (!key || e.isComposing || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat || (key === 'click' && !search.value.trim())) return;
    then = key;
    show({ search: search.value });
    first();
  } });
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

  /** What was asked for with Enter or the arrow, once the cards are those of the words in the field, and only while the cursor still stands there. */
  function first() {
    if (!then || busy) return;
    const key = then, [card] = cards.values();
    then = null;
    if (card && document.activeElement === search) { if (key === 'focus') card.focus({ focusVisible: true }); else card.click(); }
  }

  /** What stands in place of the cards when there are none, always with a way on. */
  function nothing() {
    const narrowed = state.search?.trim() || state.tag;
    const [name, text] = narrowed ? ['search-x', state.tag && !state.search?.trim() ? `No world here carries the word "${state.tag}".` : `Nothing here matches "${state.search.trim()}"${state.tag ? ` and carries the word "${state.tag}"` : ''}.`] : NOTHING[state.tab];
    const wider = narrowed && state.tab !== 'bright' && tabs.includes('bright');                    // the race is not among my own worlds, but it is there
    const all = narrowed ? h('button', { onclick: () => { search.value = ''; show({ search: '', tag: null }); } }, 'Show all') : null;
    const way = narrowed ? (wider ? h('div.row.wrap.gap-s', null, h('button.primary', { onclick: () => show({ tab: 'bright' }) }, icon('search', 18), 'Look in all worlds'), all) : all)
      : ['mine', 'new'].includes(state.tab) ? h('button.primary', { onclick: () => c.parts.wish.create() }, icon('plus', 18), 'Make a world') : null;
    return h('div.empty', null, icon(name), h('p', null, text), way);
  }

  /** Instead of cards, when they cannot be had. */
  function none(...what) {
    grid.removeAttribute('aria-busy');
    cards.clear(); foot.replaceChildren(); status.textContent = '';
    grid.replaceChildren(h('div.empty', null, ...what));
  }
  /** A question asked now would wait in silence until the server is back. So this is said at once, and asked then. */
  function offline() { waiting = true; busy = false; then = null; none(icon('unplug'), h('p', { role: 'status' }, OFFLINE)); }

  async function load(more = false) {
    const turn = ++asked, offset = more ? cards.size : 0, plain = state.tab === 'bright' && !state.search?.trim() && !state.tag && !state.sort;
    if (!app.net.online) { if (more) c.say({ message: OFFLINE }); else offline(); return; }
    waiting = false;
    busy = true;
    grid.setAttribute('aria-busy', 'true');
    const sort = state.sort ?? (plain && !guide ? 'glow' : null);                  // who chooses a world for something else wants no guide
    let answer;
    try {
      answer = await c.ask('list', { tab: state.tab, offset, limit: PAGE, ...(state.search?.trim() && { search: state.search.trim() }), ...(state.tag && { tag: state.tag }), ...(sort && { sort }) });
    } catch (err) {
      if (stopped || turn !== asked) return;
      busy = false;
      then = null;
      if (more) { grid.removeAttribute('aria-busy'); c.say(err); return; }
      if (err.offline || !app.net.online) { offline(); return; }
      none(icon('unplug'), h('p', null, err.message), h('button', { onclick: () => load() }, 'Try again'));
      return;
    }
    if (stopped || turn !== asked) return;                                 // somebody typed on in the meantime
    grid.removeAttribute('aria-busy');
    busy = false;
    if (!more) { cards.clear(); grid.replaceChildren(); halls = guide && plain ? answer.cards.filter(card => houseOf(card)?.hall).length : 0; }
    total = answer.total;
    let next = null;
    for (const card of answer.cards) {
      if (cards.has(card.id)) continue;                                    // the order may have changed between two pages
      const node = cardOf(app, c, card, choose);
      if (halls && !cards.size) grid.append(h('h3.worlds-atlas-part', null, 'Something to do'));
      if (halls && cards.size === halls) grid.append(h('h3.worlds-atlas-part', null, 'More worlds, the brightest first', h('span.dim.num', null, count(total - halls, 'world'))));
      cards.set(card.id, node);
      grid.append(node);
      next ??= node;
    }
    if (!cards.size) grid.append(nothing());
    status.textContent = total && !halls ? count(total, 'world') : '';
    const had = foot.contains(document.activeElement);
    foot.replaceChildren(...(answer.cards.length && cards.size < total ? [h('span.dim.num', null, `${number(cards.size)} of ${number(total)}`), h('button', { onclick: () => load(true) }, 'Show more')] : []));
    if (more && had) next?.focus();
    first();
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

  const back = app.bus.on('net:back', () => { if (waiting) load(); });

  paint();
  load();
  return { show, reload: () => load(), search, stop() { stopped = true; clearTimeout(timer); off(); gone(); back(); } };
}
