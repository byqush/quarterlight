// W11.1: the money page of the bag: what you have, how much of today's pay is used up, and every coin that came or went.
import { DAY_CAP } from '../shared/rules.js';
import { fmt } from './cards.js';

const LINES = 100;                               // as many as the server sends at most
const AGAIN = 250;                               // ms after a payment before the page asks again, so that ten payments are one question
/** The word before the first colon of a reward key, in the words of a player. Others are shown as they are. */
const SOURCES = {
  daily: 'First visit of the day', visit: 'Visitors in your worlds', like: 'Hearts for your worlds', friend: 'New friends', ignite: 'A lit marquee', build: 'Building', race: 'Racing', combat: 'The Breakers', arena: 'The Breakers',
  arcade: 'The Tuppenny', hunt: 'The Hunt', folk: 'Townsfolk', logic: 'Games in worlds', club: 'The Float', motion: 'Courses', terrain: 'First Light', other: 'Everything else',
};
export const nameOf = source => SOURCES[source] ?? `${source[0].toUpperCase()}${source.slice(1)}`;
export const capOf = (source, each) => (source === 'all' ? each : DAY_CAP[source] ?? each);

const dayKey = d => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
/** 'Today', 'Yesterday', or the date. */
export function dayName(at, now) {
  const d = new Date(at), today = new Date(now), before = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (dayKey(d) === dayKey(today)) return 'Today';
  if (dayKey(d) === dayKey(before)) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() === today.getFullYear() ? {} : { year: 'numeric' }) });
}
/** 'in 5 h 20 min'. */
export function untilText(ms) {
  const min = Math.max(1, Math.ceil(ms / 60000)), hours = Math.floor(min / 60);
  return `in ${[hours ? `${hours} h` : '', min % 60 ? `${min % 60} min` : ''].filter(Boolean).join(' ')}`;
}

export function createMoney(eco) {
  const { app, cards } = eco, { h, icon } = app.ui;

  const meter = (n, most, label) => h('span.meter', { role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': most, 'aria-valuenow': n, 'aria-label': label }, h('i', { style: { width: `${Math.min(100, n / most * 100)}%` } }));

  function today({ sources, all, each, resets }) {
    const list = Object.entries(sources).sort((a, b) => b[1] - a[1]), sum = list.reduce((n, [, coins]) => n + coins, 0), full = sum >= all;
    return h('section.economy-today', null,
      h('div.economy-purse', null, h('span.label', null, 'In your purse'), h('span.coins', null, fmt(app.store.get('coins', 0)))),
      h('div.economy-pay', null,
        h('div.row.spread', null, h('h3', null, 'Today\'s pay'), h('span.num', null, h('b', null, fmt(sum)), ` of ${fmt(all)}`)), meter(sum, all, 'Today\'s pay'),
        h('p.sub', null, full ? `That was all the pay for today. It starts again ${untilText(resets - app.net.now())}.` : `The limits start again ${untilText(resets - app.net.now())}. Trading, and prizes you can win only once, do not count.`)),
      list.length ? h('ul.economy-sources', null, list.map(([source, coins]) => {
        const most = capOf(source, each);
        return h('li', null, h('span', null, nameOf(source)), h('span.num.sub', null, `${fmt(coins)} of ${fmt(most)}`), meter(coins, most, nameOf(source)));
      })) : h('p.economy-sources.sub', null, 'Nothing earned today so far. Visitors in your worlds, hearts and new friends all pay a little.'));
  }

  function line({ amount, balance, reason, other, at }) {
    const time = new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    return h('li.item.economy-line', null, h('span.economy-way', { class: amount < 0 ? 'is-out' : 'is-in' }, icon(amount < 0 ? 'arrow-up-right' : 'arrow-down-left', 18)),
      h('div.item-main', null, h('div.item-title', null, reason), h('div.item-sub', null, other ? `${time}, ${amount < 0 ? 'to' : 'from'} ${other}` : time)),
      h('span.economy-sum', null, h('b', { class: amount < 0 ? 'is-out' : 'is-in' }, `${amount < 0 ? '−' : '+'}${fmt(Math.abs(amount))}`), h('span', { title: 'What you had afterwards' }, fmt(balance))));
  }

  function ledger(rows) {
    if (!rows.length) return cards.empty('coins', 'No coin has come or gone yet. Everything you earn and spend will be written down here.');
    const out = [], now = app.net.now();
    let list = null, last = '';
    for (const row of rows) {
      const name = dayName(row.at, now);
      if (name !== last) { last = name; out.push(h('h3.label', null, name), list = h('ul.list')); }
      list.append(line(row));
    }
    if (rows.length >= LINES) out.push(h('p.sub.economy-ledger-end', null, `These are the last ${LINES} lines.`));
    return out;
  }

  /** Fills an element with the page and keeps it up to date. Returns what ends that. */
  function mount(el) {
    const head = h('div'), book = h('div.economy-ledger', { tabindex: '0', role: 'region', 'aria-label': 'Coins that came and went' });
    let run = 0, timer = 0, gone = false;
    el.replaceChildren(h('div.economy-money', null, head, book));

    async function load() {
      const mine = ++run;
      try {
        const { rows, day } = await app.net.request('economy.ledger');
        if (gone || mine !== run) return;
        const top = book.scrollTop;
        head.replaceChildren(today(day));
        book.replaceChildren(...[ledger(rows)].flat());
        book.scrollTop = top;
      } catch (err) {
        if (gone || mine !== run) return;
        book.replaceChildren(cards.empty('unplug', err.message, h('button', { onclick: load }, 'Try again')));
      }
    }
    const off = app.store.on('coins', () => { clearTimeout(timer); timer = setTimeout(load, AGAIN); });
    load();
    return () => { gone = true; off(); clearTimeout(timer); };
  }
  return { mount };
}
