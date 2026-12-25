// The economy on the server. The parts below are independent: one that breaks is reported and left out, the others and the service carry on.
import { createGoods } from './goods.js';
import { createPay } from './pay.js';
import { createUse } from './use.js';
import { createOffers } from './offers.js';

const PARTS = {
  bag: () => import('./bag.js'),               // W11.1
  shops: () => import('./shops.js'),           // W11.2
  bench: () => import('./bench.js'),           // W11.3
  toys: () => import('./toys.js'),             // W11.3
  parts: () => import('./parts.js'),           // W11.3
  board: () => import('./board.js'),           // W11.4
  trade: () => import('./trade.js'),           // W11.4
  artifacts: () => import('./artifacts.js'),   // W11.5
  presents: () => import('./presents.js'),     // one present a day
};

export default {
  async setup(k) {
    const goods = createGoods(k), pay = createPay(k, goods), use = createUse(k, goods), offers = createOffers(k, goods);
    /** What every part gets. Later parts are reached through eco at call time, for example eco.shops.open(). */
    const eco = { k, goods, use, offers, reward: pay.reward, day: pay.day };
    const names = Object.keys(PARTS), files = await Promise.allSettled(names.map(name => PARTS[name]()));
    names.forEach((name, i) => {
      try {
        if (files[i].status === 'rejected') throw files[i].reason;
        eco[name] = files[i].value.create(eco) ?? {};
      } catch (err) { eco[name] = null; k.log.error(`the part "${name}" could not be set up:`, err); }
    });

    k.provide('economy', {
      reward: pay.reward, payLeft: pay.payLeft, toldOf: pay.toldOf,
      shop: def => eco.shops?.shop(def),
      open: (player, shopId) => eco.shops?.open(player, shopId),
      give: goods.give, handOver: (from, to, lots, how) => goods.handOver(from, to, lots, how), mayGive: goods.mayGive, left: goods.left, history: goods.history,
      usable: use.usable, quiet: use.quiet,
    });
    this.eco = eco;
  },
  start() { for (const name of Object.keys(PARTS)) this.eco[name]?.start?.(); },
};
