// What came in, said once and briefly. The coin box of the kernel shows the number; this says what it was for.
import { TELL } from '../shared/rules.js';
import { nameOf } from './bag-money.js';
import { fmt } from './cards.js';

/** '3 × Rocket' */
const lot = (cards, item, qty) => `${qty > 1 ? `${fmt(qty)} × ` : ''}${cards.title(item)}`;

export function createPay(app, cards) {
  const warned = new Set();                      // each limit is mentioned once a day

  app.net.on(TELL.paid, ({ coins, items, full, reason, quiet }) => {
    if (coins && !quiet) app.ui.toast(`+${fmt(coins)}  ${reason}`, { kind: 'coin' });
    for (const { item, qty, meta } of items) {
      const no = meta?.no ? `, No. ${meta.no} of ${meta.of}` : '';
      app.ui.toast(`${lot(cards, item, qty)}${no}${coins ? '' : `. ${reason}`}`, { kind: 'good', icon: 'package-open' });
    }
    const limit = full && `${full} ${new Date(app.net.now()).toDateString()}`;
    if (!limit || warned.has(limit)) return;
    warned.add(limit);
    app.ui.toast(full === 'all' ? 'That was all the pay for today. Playing goes on, coins start again at midnight.' : full === 'folk' ? 'Townsfolk: that was all the pay for today. Favours still make friends, and pay again after midnight.' : `${nameOf(full)}: that was all the pay for today. Other things still pay, and this does again after midnight.`, { icon: 'moon' });
  });

  app.net.on(TELL.sold, ({ sales, away }) => {
    if (away) return;                            // the summary after an absence belongs to the board
    for (const s of sales) app.ui.toast(`${s.buyer} bought ${lot(cards, s.item, s.qty)} for ${fmt(s.price)}${s.fee ? `. You get ${fmt(s.price - s.fee)}, the board keeps ${fmt(s.fee)}.` : ''}`, { kind: 'coin' });
  });
}
