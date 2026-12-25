// The page of a world: what it looks like, who made it, who is there, the way in, and the guest book.
import { houseOf } from '../../shared/house.js';
import { number } from './list.js';

const LOOK_AGAIN = 12000;                              // ms: people come and go without this browser hearing of it

const names = list => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);

/** find({ tag }) or find({ search }): opens the list with it. at: 'book' shows the guest book first. */
export function mountPage(app, c, el, ref, { find, at }) {
  const { ui } = app, { h, icon } = ui;
  let card = null, closed = false, mini = null, shot = '', turning = false, offBook = null, focused = null, seen = '';
  const picture = h('div.worlds-page-picture'), head = h('div.worlds-page-head'), facts = h('div.worlds-page-facts'), book = h('section.worlds-page-book', { 'aria-label': 'Guest book' });
  el.classList.add('worlds-page');
  el.addEventListener('focusin', e => { focused = e.target.dataset?.do ?? null; });

  // ── the picture ───────────────────────────────────────────────────────────
  function stopMini() { mini?.stop(); mini = null; }
  function paintPicture() {
    const key = JSON.stringify([card.cover, card.updated, card.sky, turning]);
    if (key === shot) return;
    shot = key;
    stopMini();
    const place = houseOf(card), live = !(card.cover || place) || turning, still = c.picture(card);
    const turn = card.cover || place?.open ? h('button.small.worlds-page-turn', { data: { do: 'turn' }, 'aria-pressed': String(turning), onclick: () => { turning = !turning; paintPicture(); refocus('turn'); } }, icon(turning ? 'image' : 'rotate-3d', 16), turning ? 'Its picture' : 'Look around') : null;
    picture.replaceChildren(still, ...(turn ? [turn] : []));
    if (!live) return;
    const canvas = h('canvas.worlds-page-mini', { 'aria-hidden': 'true', style: { width: '100%', height: '100%' } }), w = Math.min(760, picture.clientWidth || 600);
    const mine = mini = c.mini.show({ width: w, height: Math.round(w * 9 / 16), canvas, source: { world: card.id, updated: card.updated }, env: card.sky, tilt: 0.36, near: 0.56, onReady: () => canvas.classList.add('is-there'), onError: () => { if (mini === mine) { stopMini(); canvas.remove(); } } });
    still.after(canvas);
    let from = null;
    canvas.addEventListener('pointerdown', e => { from = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => { if (!from) return; mine.drag(e.clientX - from[0], e.clientY - from[1]); from = [e.clientX, e.clientY]; });
    for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { from = null; });
  }

  // ── words and buttons ─────────────────────────────────────────────────────
  async function copyAddress() {
    const { url, note } = await c.parts.keep.address(card);               // the one a friend can use, and what to say when there is none
    if (!await c.copy(url)) { await ui.dialog({ title: 'The address of this world', fields: [{ key: 'url', label: 'Copy it from here', type: 'text', value: url }], actions: [{ id: 'ok', label: 'Done', primary: true }] }); return; }
    ui.toast(card.visibility === 'private' ? 'Address copied. While the world is private it opens only for you and your builders.'
      : note ? `Address copied. ${note}` : 'Address copied. Whoever opens it lands right there.', { kind: 'good' });
  }
  async function dropCoin(button) {
    button.disabled = true;
    try { await c.parts.ignite.ignite(card.id); } finally { if (button.isConnected) button.disabled = false; }
    if (!closed) again();
  }

  function maker() {
    if (card.house) return h('p.worlds-page-by.is-house', null, 'Built by the house');
    if (card.mine) return h('p.worlds-page-by.is-mine', null, 'Yours');
    if (!card.by) return h('p.worlds-page-by', null, 'Whoever built it has left');
    const accounts = app.tryUse('accounts');
    return h('p.worlds-page-by', null, 'by ', accounts?.profile ? h('button.ghost.worlds-page-link', { data: { do: 'wright' }, onclick: () => accounts.profile(card.ownerId) }, card.by) : h('b', null, card.by),
      h('button.ghost.worlds-page-link.is-quiet', { data: { do: 'more' }, onclick: () => find({ search: card.by }) }, 'More worlds'));
  }

  function paintHead() {
    const here = app.store.get('world')?.id === card.id, place = houseOf(card), closedTo = card.visibility === 'private' ? ['lock', 'Private: you and your builders'] : card.visibility === 'unlisted' ? ['link', 'Unlisted: whoever has the address'] : null;
    head.replaceChildren(...[
      h('h3.title.worlds-page-name', null, card.name),
      h('span.bulbs', { role: 'img', 'aria-label': card.lit ? 'Its marquee is lit' : 'Its marquee is dark', title: card.lit ? 'The more people come, the more bulbs burn' : 'No coin yet', style: { '--lit': card.lit ? `${Math.max(8, Math.round(card.glow * 100))}%` : '0%' } }),
      maker(),
      place ? h('p.worlds-page-blurb', null, h('span.worlds-atlas-does', null, place.does), ' ', place.line ?? card.blurb) : null,
      card.blurb && (!place || place.line) ? h('p.worlds-page-blurb', { class: place ? 'is-second' : '' }, card.blurb) : null,
      closedTo ? h('p', null, h('span.badge.warn', null, icon(closedTo[0], 13), closedTo[1])) : null,
      h('div.worlds-page-deeds', null,
        h('button.primary.big.worlds-page-go', { data: { do: 'go', autofocus: '' }, disabled: here, onclick: () => c.go(card) }, here ? 'You are here' : [icon('door-open', 20), 'Go there']),
        Object.assign(c.heart(card), { className: 'worlds-heart big' })),
      h('div.row.wrap.gap-s', null,
        h('button.small', { data: { do: 'copy' }, onclick: copyAddress }, icon('link', 16), 'Copy address'),
        ['owner', 'editor'].includes(card.role) ? h('button.small', { data: { do: 'keep' }, onclick: () => c.parts.keep.settings(card.id) }, icon('sliders-horizontal', 16), 'Settings') : null,
        !card.house && !card.mine && app.tryUse('accounts')?.report ? h('button.small.ghost', { data: { do: 'report' }, onclick: () => app.use('accounts').report({ kind: 'world', id: card.id, name: card.name }) }, icon('flag', 16), 'Report') : null),
      card.mine && !card.lit ? h('div.worlds-page-coin', null, h('p', null, h('b', null, 'The sign over your door is dark. '), card.visibility === 'public' ? 'A coin lights it, once and for ever.' : 'A coin lights it, once and for ever, and opens the world to everybody.'),
        h('button', { data: { do: 'coin' }, onclick: e => dropCoin(e.currentTarget) }, h('span.coins', null, 'Drop a coin in'))) : null,
    ].filter(Boolean));
    head.querySelector('.worlds-heart').dataset.do = 'heart';
  }

  function paintFacts() {
    const made = new Date(card.created).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), stat = (n, words) => h('div.stat', null, h('b', null, number(n)), h('span', null, words));
    facts.replaceChildren(...[
      h('div.worlds-page-stats', null, stat(card.people, card.people === 1 ? 'person there now' : 'people there now'), stat(card.visits, card.visits === 1 ? 'visit' : 'visits'), stat(card.likes, card.likes === 1 ? 'heart' : 'hearts')),
      card.friends.length ? h('p.worlds-page-friends', null, icon('users-round', 18), `${names(card.friends)} ${card.friends.length === 1 ? 'is' : 'are'} there right now.`) : null,
      card.tags.length ? h('div.row.wrap.gap-s', { role: 'group', 'aria-label': 'Words for this world' }, card.tags.map(t => h('button.chip', { data: { do: `tag-${t}` }, title: `More worlds with "${t}"`, onclick: () => find({ tag: t }) }, t))) : null,
      card.house ? null : h('p.dim', null, `Made on ${made}.`),
    ].filter(Boolean));
  }

  function refocus(what) { if (what) el.querySelector(`[data-do="${CSS.escape(what)}"]:not(:disabled)`)?.focus({ preventScroll: true }); }

  function paint(next) {
    card = next;
    paintPicture();
    const key = JSON.stringify([card, app.store.get('world')?.id]);
    if (key === seen) return;
    seen = key;
    const lost = head.contains(document.activeElement) || facts.contains(document.activeElement) || (document.activeElement === document.body && focused), had = focused;
    paintHead();
    paintFacts();
    if (lost) refocus(had);
  }

  // ── keeping it true ───────────────────────────────────────────────────────
  function sorry(err) {
    clearInterval(clock);
    stopMini(); offBook?.(); offBook = null; card = null;
    el.replaceChildren(h('div.empty', null, icon('telescope'), h('p', null, err.message), h('button', { onclick: () => find({}) }, 'Look at the others')));
  }
  /** The lines arrive a moment after the page, so it goes there twice. */
  function toBook() { for (const ms of [0, 350]) setTimeout(() => { if (!closed) book.scrollIntoView({ block: ms ? 'nearest' : 'start' }); }, ms); }
  const offline = () => { if (!card) wait.textContent = 'You are offline. The page opens when the connection is back.'; };
  async function again() {
    if (!app.net.online) { offline(); return; }                             // net:back looks again
    try {
      const { card: next } = await c.ask('card', { world: card?.id ?? ref });
      if (closed) return;
      if (!card) {
        el.replaceChildren(h('div.worlds-page-grid', null, picture, h('div.worlds-page-side', null, head, facts), book));
        book.append(h('h4', null, 'Guest book'));
        const lines = h('div');
        book.append(lines);
        paint(next);
        offBook = c.parts.wish.book(lines, next);
        if (at === 'book') { book.tabIndex = -1; book.focus({ preventScroll: true }); toBook(); }
        if (!el.contains(document.activeElement) && el.closest('.panel')?.contains(document.activeElement)) el.querySelector('[data-autofocus]')?.focus({ preventScroll: true });
      } else paint(next);
    } catch (err) {
      if (closed) return;
      if (err.offline || !app.net.online) { offline(); return; }            // the line dropped: what is on the page stays, the next look will tell
      if (!card || /not here/.test(err.message)) sorry(err); else app.log.debug('The page could not be brought up to date:', err.message);
    }
  }
  const clock = setInterval(again, LOOK_AGAIN);
  const off = app.bus.on('worlds:card', ({ card: news }) => { if (card && news?.id === card.id) paint({ ...card, ...news }); });
  const back = app.bus.on('net:back', again), wait = h('p.dim.worlds-page-wait', { role: 'status' }, 'Looking for the world...');
  el.append(wait);
  again();

  return () => {
    closed = true;
    clearInterval(clock);
    off();
    back();
    stopMini();
    offBook?.();
  };
}
