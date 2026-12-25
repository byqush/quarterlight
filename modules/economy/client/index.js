// The economy in the browser. The parts are independent: one that breaks is reported and left out, the others and the service carry on.
import { createLooks } from './looks.js';
import { createPictures } from './pictures.js';
import { createCards } from './cards.js';
import { createUse } from './use.js';
import { createPay } from './pay.js';

const PARTS = {
  goods: () => import('./models/goods.js'),        // W11.1
  relics: () => import('./models/artifacts.js'),   // W11.5
  bag: () => import('./bag.js'),                   // W11.1
  show: () => import('./show.js'),                 // W11.1
  shops: () => import('./shops.js'),               // W11.2
  stalls: () => import('./stalls.js'),             // W11.2
  bench: () => import('./bench.js'),               // W11.3
  toys: () => import('./toys.js'),                 // W11.3
  parts: () => import('./parts.js'),               // W11.3
  board: () => import('./board.js'),               // W11.4
  trade: () => import('./trade.js'),               // W11.4
  artifacts: () => import('./artifacts.js'),       // W11.5
  presents: () => import('./presents.js'),         // one present a day
};
const STYLES = ['economy', 'bag', 'shops', 'bench', 'board', 'artifacts'], STYLE_LIMIT = 4000;

function loadStyles(app) {
  return Promise.all(STYLES.map(name => new Promise(done => {
    const link = document.createElement('link');
    Object.assign(link, { rel: 'stylesheet', href: app.url(`style/${name}.css`), onload: done, onerror: done });
    setTimeout(done, STYLE_LIMIT);
    document.head.append(link);
  })));
}

export default {
  async setup(app) {
    const names = Object.keys(PARTS), styles = loadStyles(app), files = await Promise.allSettled(names.map(name => PARTS[name]()));
    await styles;
    const looks = createLooks(app), pictures = createPictures(app, looks), cards = createCards(app, pictures), use = createUse(app, cards);
    /** What every part gets. Other parts are reached through eco at call time, for example eco.bag.open(). */
    const eco = { app, looks, pictures, cards, use };
    createPay(app, cards);
    names.forEach((name, i) => {
      try {
        if (files[i].status === 'rejected') throw files[i].reason;
        eco[name] = files[i].value.create(eco) ?? {};
      } catch (err) { eco[name] = {}; app.log.error(`The part "${name}" could not be set up`, err); }
    });

    app.provide('economy', {
      bag: () => eco.bag.open?.(), shop: id => eco.shops.open?.(id), trade: userId => eco.trade.ask?.(userId),
      itemIcon: itemId => pictures.url(itemId), picture: pictures.picture, tile: cards.tile, look: looks.set, model: looks.build,
      usable: use.on,
    });
    this.eco = eco;
  },
  start() { for (const name of Object.keys(PARTS)) this.eco[name].start?.(); },
};
