// The tables: who stands where, of all time and today, how far it is to the next name, and three letters of one's own. The boards on the walls: scores/board.js. Owner: W16.4.
import { MSG, TICKET } from '../shared/ids.js';
import { GAMES, gameOf } from '../shared/games/index.js';
import { passes } from '../shared/defs/goals.js';
import { points } from './lib.js';
import { createBoards } from './scores/board.js';
import { letters } from './scores/letters.js';

export function create(arcade) {
  const { app } = arcade, { h, icon } = app.ui;
  let last = GAMES[0].id;                              // the game that was looked at last

  const panel = app.ui.panel({ id: 'arcade.tables', title: 'Best of the house', icon: 'trophy', size: 'lg', mount });

  function mount(el, gameId) {
    let game = gameOf(gameId) ?? gameOf(last), data = null, asked = 0;
    const tabs = h('div.tabs.arcade-tabs', { role: 'tablist', 'aria-label': 'Games', onkeydown: walk }), ever = h('ol.arcade-list'), today = h('ol.arcade-list'), way = h('p.arcade-way', { role: 'status' }), rule = h('p.sub'), own = h('div.arcade-letters'), purse = h('p.arcade-purse');
    const buttons = GAMES.map(g => h('button', { role: 'tab', id: `arcade-tab-${g.id}`, 'aria-controls': 'arcade-tables', onclick: () => show(g) }, g.title));
    tabs.append(...buttons);
    el.append(tabs, h('div#arcade-tables', { role: 'tabpanel' }, rule, h('div.arcade-pair', null, h('section', null, h('h3', null, 'Of all time'), ever), h('section', null, h('h3', null, 'Today'), today)), way), h('div.arcade-below', null, own, purse));
    const offLetters = letters(app, own);

    function walk(e) {
      const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!by) return;
      e.preventDefault();
      const next = GAMES[(GAMES.indexOf(game) + by + GAMES.length) % GAMES.length];
      show(next);
      buttons[GAMES.indexOf(next)].focus();
    }
    function show(g) {
      if (g !== game) app.audio.play('ui:tab');
      game = g; last = g.id; data = null;
      el.style.setProperty('--arcade-tone', g.color);
      buttons.forEach((b, i) => { const on = GAMES[i] === g; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
      tabs.nextElementSibling.setAttribute('aria-labelledby', `arcade-tab-${g.id}`);
      rule.textContent = g.line;
      load();
    }
    async function load() {
      const n = ++asked;
      try { const got = await app.net.request(MSG.tables, { game: game.id }); if (n === asked) { data = got; draw(); } } catch (err) {
        if (n !== asked) return;
        ever.replaceChildren(); today.replaceChildren();
        way.replaceChildren(`The tables are not here yet. ${err.message} `, h('button.small', { onclick: load }, 'Try again'));
      }
    }
    const me = () => app.store.get('me')?.id;
    const line = e => h('li', { class: `${e.ida ? 'is-ida' : ''}${e.userId && e.userId === me() ? ' is-me' : ''}` }, h('span.arcade-rank', null, String(e.rank)), h('b', null, e.initials), h('span.arcade-name', null, e.userId === me() ? 'You' : e.name), h('span.num', null, points(e.score)));
    const rows = (list, mine) => [...list.map(line), ...(mine && !list.some(e => e.userId === mine.userId) ? [h('li.arcade-gap', { 'aria-hidden': 'true' }, '...'), line(mine)] : [])];

    function draw() {
      ever.replaceChildren(...rows(data.ever, data.mine));
      today.replaceChildren(...(data.today.length ? rows(data.today, data.mineToday) : [h('li.arcade-none', null, h('strong', null, 'Nobody yet today'), 'The first run takes the top line until midnight.')]));
      way.replaceChildren(...words());
    }
    /** One sentence: what comes next here. */
    function words() {
      const { mine, next } = data;
      if (!mine) return [`You are not on this table yet. One run of ${game.title} is enough, and it costs nothing.`];
      if (mine.rank === 1) return ['The top line is yours. Until somebody comes along.'];
      return next ? [h('b', null, points(next.score - mine.score + 1)), ` points more than your best and you pass ${passes(next, next.name)}`] : ['You share the top score. One point more and the top line is yours.'];
    }
    function count() {
      const n = app.store.get('items', []).reduce((sum, s) => sum + (s.item === TICKET ? s.qty : 0), 0);
      purse.replaceChildren(icon('ticket', 20), h('b', null, points(n)), n === 1 ? ' ticket. ' : ' tickets. ', n >= 20 ? 'The prize counter in the hall has something for them.' : 'Every run pays a few. Prizes begin at 20.');
    }
    const offs = [offLetters, app.store.on('items', count, true), app.bus.on('state', ({ key }) => { if (key === 'arcade.lines') load(); })];
    show(game);
    return () => { asked++; for (const off of offs) off?.(); };
  }

  const open = (gameId = '') => { panel.open(gameId); };
  return {
    api: { /** Opens the tables, at one game if one is named. */ open },
    start() { createBoards(arcade, open); },
  };
}
