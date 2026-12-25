// What lies over the picture while one stands at a machine: the sharp glass exactly over the glass of the cabinet, the rule before a run, the count for two,
// the result, and stick and buttons on a phone. Only drawing and buttons; what they mean is decided in client/cabinets.js.
import { STATE } from '../../shared/ids.js';
import { GAMES } from '../../shared/games/index.js';
import { GOALS, passes } from '../../shared/defs/goals.js';
import { points } from '../lib.js';
import { byTouch } from '../stick.js';
import { rectFor } from './layout.js';

const SHARP = 1280;                                  // real pixels of the glass at most, across
const NOTE = 44;                                     // pixels a line under the glass needs

/** act: { leave(), again(), begin(), closed() } */
export function createScreen(arcade, stick, act) {
  const { app } = arcade, { h, icon } = app.ui;
  let s = null;                                      // { el, glass, canvas, g, card, over, note, thumbs, touch, layout, game, rect, view }

  function open(layout, game) {
    close();
    const canvas = h('canvas', { 'aria-hidden': 'true' }), card = h('div.arcade-card', { role: 'status', onclick: () => { if (s?.view === 'rule') act.begin(); } }), over = h('div.arcade-over', { hidden: true }), note = h('p.arcade-note', { role: 'status' });
    const glass = h('div.arcade-glass', { 'aria-label': game.title, 'data-legend': 'off' }, canvas, h('i.arcade-lines-over', { 'aria-hidden': 'true' }), card, over), away = h('button.arcade-away', { tabindex: '-1', type: 'button', 'aria-label': 'Leave the machine', onclick: () => act.leave() });
    s = { el: null, glass, canvas, g: canvas.getContext('2d', { alpha: false }), card, over, note, away, left: h('div.arcade-left'), right: h('div.arcade-right'), touch: null, layout, game, rect: null, vw: 0, vh: 0, view: '' };
    app.ui.screen('arcade', el => {
      s.el = el;
      el.classList.add('arcade-screen');
      el.addEventListener('escape', e => { e.preventDefault(); act.leave(); });
      el.addEventListener('ui:pad', e => {
        e.preventDefault();
        const { button, repeat } = e.detail;
        if (!repeat && (button === 'Start' || button === 'Back' || (button === 'B' && s?.view === 'result'))) act.leave();
      });
      el.append(glass, note, s.left, s.right, away);
      return () => { if (s?.el === el) { s = null; act.closed(); } };
    });
    place();
  }
  function close() { if (!s) return; s = null; app.ui.screen('arcade', null); }

  /** Follows the size of the window and the device in the hands. */
  function place() {
    if (!s) return;
    const vw = innerWidth, vh = innerHeight, touch = byTouch(app);
    if (vw === s.vw && vh === s.vh && touch === s.touch) return;
    const fresh = touch !== s.touch, { layout, glass, canvas } = s, r = s.rect = rectFor(vw, vh, touch, layout);
    s.vw = vw; s.vh = vh; s.touch = touch;
    Object.assign(glass.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
    const below = r.y + r.h + 10, beside = vh - below < NOTE;                  // a phone held sideways has no room under the glass, only next to it
    s.note.classList.toggle('is-beside', beside);
    s.note.style.top = beside ? '' : `${below}px`;
    s.note.style.maxWidth = beside ? `${r.x}px` : '';
    const wide = Math.round(Math.min(SHARP, r.w * Math.min(2, devicePixelRatio || 1)) / 4) * 4;
    canvas.width = wide; canvas.height = wide * 3 / 4;
    if (!fresh) return;
    s.el.classList.toggle('is-touch', touch);
    s.away.replaceChildren(...(touch ? [icon('x')] : [h('kbd', null, app.input.device === 'pad' ? 'Menu' : 'Esc'), 'Leave']));
    if (s.view === 'rule') s.ruled?.();
    s.left.replaceChildren(); s.right.replaceChildren();
    if (touch) { const { left, right } = stick.thumbs(s.game, s.el); if (left) s.left.append(left); s.right.append(...right); }
  }

  /** view: 'rule', 'count', 'play', 'wait', 'result' */
  function show(view, ...children) {
    if (!s) return;
    s.view = view;
    s.el.dataset.view = view;
    s.card.replaceChildren(...children.filter(Boolean));
    s.card.hidden = !children.length;
    if (view !== 'result') { s.over.hidden = true; s.over.replaceChildren(); }
  }

  /** The keys of this game. On a phone they are written on the buttons themselves. */
  const keys = () => (s.touch ? null : h('ul.arcade-keys', null, stick.signs(s.game).map(k => h('li', null, k.signs.map(t => h('kbd', null, t)), h('span', null, k.words)))));
  /** The rule stands there until somebody presses, with the keys of this game. A click or a finger anywhere on it begins as well. what: 'begin', 'go on', or '' when it begins by itself in a moment, because somebody has just pressed "Again". */
  function rule(words = '', what = 'begin') {
    const press = s.touch ? [`Tap to ${what}`] : ['Press ', h('kbd', null, app.input.glyph('arcade.a')), ` to ${what}`];
    show('rule', h('h2', null, s.game.title), h('p', null, s.game.line), words ? h('p.arcade-news', null, words) : null, keys(), what ? h('button.arcade-again', { type: 'button', tabindex: '-1' }, press) : null);
    s.ruled = () => rule(words, what);
  }
  let counted = null;
  /** Two begin together. Whoever was playing already hears who comes; whoever comes has not seen the keys yet. */
  function count(n, players, side, words = '') {
    if (s.view === 'count' && counted?.isConnected) { if (counted.textContent !== String(n)) counted.textContent = String(n); return; }
    counted = h('b.arcade-count', null, String(n));
    const name = (p, i) => h('span', { class: i === side ? 'is-me' : '', style: { '--tone': i ? s.game.color2 : s.game.color } }, p.name);
    show('count', h('p.arcade-names', null, name(players[0], 0), h('small', null, s.game.mode === 'together' ? 'with' : 'against'), name(players[1], 1)), counted, h('p', null, s.game.line), words ? h('p.arcade-news', null, words) : keys());
  }
  const wait = words => show('wait', h('h2', null, s.game.title), h('p', null, words));

  // ── the result ──────────────────────────────────────────────────────────
  function headline(r, players, side) {
    const other = r.partner ?? players?.[1 - side]?.name ?? '';
    if (r.left) return r.won ? `${other} left. The game is yours.` : `${other} left.`;
    if (r.won === true) return 'You win.';
    if (r.won === false) return `${other} wins.`;
    if (r.sides) return 'Nobody wins.';
    return other ? `You and ${other}` : '';
  }
  /** The next machine on which nobody has passed Ida yet, or ''. */
  function idas(but) {
    const tops = app.store.get('state')?.[STATE.tops] ?? {}, from = GAMES.findIndex(g => g.id === but);
    return GAMES.map((g, i) => GAMES[(from + 1 + i) % GAMES.length]).find(g => g.id !== but && tops[g.id]?.ida)?.title ?? '';
  }
  function next(r) {
    if (r.record) { const ida = idas(r.game); return `The top line of this machine is yours.${ida ? ` Ida still holds ${ida}.` : ''}`; }
    if (r.next && r.next.score >= r.score && r.score > 0) return [h('b', null, points(r.next.score - r.score + 1)), ` more and you pass ${passes(r.next)}`];
    if (!(r.score > 0) && !r.sides) return GOALS[r.game]?.zero ?? '';
    return '';
  }
  /** r: arcade.result. */
  function result(r, { players, side }) {
    const me = app.store.get('me'), top = (r.top ?? []).slice(0, 5), inTop = e => !e.ida && e.userId === me?.id, line = headline(r, players, side), more = next(r), waits = r.waiting;
    const row = e => h('li', { class: inTop(e) ? 'is-me' : e.ida ? 'is-ida' : '' }, h('span', null, String(e.rank)), h('b', null, e.initials), h('span.num', null, points(e.score)));
    const again = h('button.arcade-again', { type: 'button', tabindex: '-1', onclick: () => act.again() }, s.touch ? null : h('kbd', null, app.input.glyph('arcade.a')), waits ? 'Coin on the glass' : 'Again');
    show('result');
    s.over.replaceChildren(...[
      h('header', null, h('small', null, s.game.title), line ? h('strong.arcade-won', null, line) : null),
      h('div.arcade-score', null, h('b', null, r.sides ? r.sides.map(points).join(' : ') : points(r.score)), r.tickets > 0 ? h('span.arcade-tickets', null, `+${points(r.tickets)} ${r.tickets === 1 ? 'ticket' : 'tickets'}`) : null),
      h('p.arcade-next', null, more || (r.best ? 'Your best run so far.' : '')),
      r.why ? h('p.arcade-why', null, r.why) : r.best && more && !r.record ? h('p.arcade-best', null, 'Your best run so far.') : !r.sides && r.mine > r.score ? h('p.arcade-best', null, `Your best is ${points(r.mine)}.`) : null,
      top.length ? h('ol.arcade-top', { 'aria-label': 'The best of this machine' }, top.map(row), r.rank > 5 && !top.some(inTop) && r.mine > 0 ? row({ rank: r.rank, initials: me?.initials ?? '', score: r.mine, userId: me?.id }) : null) : null,
      h('footer', null, waits ? h('p', null, `${waits} has next.`) : null, again),
    ].filter(Boolean));
    s.over.hidden = false;
    s.over.setAttribute('role', 'status');
    s.over.classList.toggle('is-record', !!r.record);
    // When there is much to say the table is what gives way, from below; one's own line and the button stay.
    const rest = [...s.over.querySelectorAll('.arcade-top > :not(.is-me)')];
    while (rest.length > 1 && s.over.scrollHeight > s.over.clientHeight) rest.pop().remove();
  }

  return {
    open, close, place, rule, count, wait, result,
    play() { if (s && s.view !== 'play') show('play'); },
    /** A line under the glass: whose coin has just been put there, or that the line is gone. */
    note(words, coins = 0) {
      if (!s || s.note.dataset.words === words) return;
      s.note.dataset.words = words;
      s.note.replaceChildren(...(words ? [h('span', null, Array.from({ length: coins }, () => h('i')), words)] : []));
    },
    get now() { return s; },
    get view() { return s?.view ?? ''; },
  };
}
