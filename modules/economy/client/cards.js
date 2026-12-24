// The pieces every panel of the economy is made of: a tile, a price, a rarity mark, the description of a thing. Styles in style/economy.css.
import { KINDS, RARITY } from '../shared/rules.js';

/** A phone or tablet: no sentence names a key there. The page knows it from the start, the input only after the first touch. */
export const onTouch = app => (app.ui.root.dataset.device ?? app.input.device) === 'touch';

export const fmt = n => Math.round(Number(n) || 0).toLocaleString('en-US');

export function createCards(app, pictures) {
  const { h, icon } = app.ui, defOf = id => app.reg.items.get(id);
  const title = id => defOf(id)?.title ?? 'Something unknown';

  /** 120 with a coin in front, or a number of another thing (tickets). */
  function price(n, currency = null) {
    return currency ? h('span.economy-price', null, pictures.picture(currency, 22), fmt(n)) : h('span.coins', null, fmt(n));
  }
  /** 'Rare' with a lamp in its colour. */
  const rarity = id => { const r = defOf(id)?.rarity ?? 'common'; return h('span.economy-rarity', { data: { rarity: r } }, RARITY[r]?.label ?? r); };
  /** 'No. 3 of 24' for numbered things, otherwise null. */
  const number = meta => (Number.isInteger(meta?.no) ? h('span.economy-no.num', null, meta.of === 1 ? 'The only one' : `No. ${meta.no} of ${meta.of}`) : null);

  /**
   * One thing as a button with a lit edge in the colour of its rarity.
   * { item, qty, meta, price, currency, sub, on, disabled, mark, onclick }   sub: small line, mark: icon name in the corner
   */
  function tile({ item, qty = 1, meta = null, price: cost = null, currency = null, sub = null, on = false, disabled = false, mark = null, onclick }) {
    const no = Number.isInteger(meta?.no) ? `No. ${meta.no}` : null;
    return h('button.economy-tile', { data: { rarity: defOf(item)?.rarity ?? 'common' }, 'aria-pressed': String(on), disabled, onclick, 'aria-label': `${title(item)}${qty > 1 ? `, ${qty}` : ''}` },
      pictures.picture(item, 84, meta), qty > 1 ? h('span.economy-qty.num', null, `×${fmt(qty)}`) : null, mark ? h('span.economy-mark', null, icon(mark, 16)) : null,
      h('span.economy-name', null, title(item)), sub || no ? h('span.economy-sub', null, sub ?? no) : null, cost === null ? null : price(cost, currency));
  }

  /** Name, rarity, kind, number, story. The caller puts a turntable above and buttons below. */
  function about({ item, meta = null }) {
    const def = defOf(item);
    return h('div.economy-about', null, h('h3.economy-title', null, title(item)),
      h('div.row.wrap.gap-s', null, rarity(item), h('span.dim', null, KINDS[def?.kind] ?? ''), number(meta)),
      def?.blurb ? h('p.sub', null, def.blurb) : null, def?.data?.label ? h('p.economy-label', { title: 'A label in Ida\'s hand' }, def.data.label) : null);
  }

  const empty = (name, text, ...more) => h('div.empty', null, icon(name), h('p', null, text), ...more);
  return { tile, price, rarity, number, about, empty, title, defOf };
}
