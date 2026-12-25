// The pieces every panel of the economy is made of: a tile, a price, a rarity mark, the description of a thing. Styles in style/economy.css.
import { KINDS, RARITY, kindOf } from '../shared/rules.js';
import { storyOf } from '../shared/presents.js';

/** A phone or tablet: no sentence names a key there. The page knows it from the start, the input only after the first touch. */
export const onTouch = app => (app.ui.root.dataset.device ?? app.input.device) === 'touch';

export const fmt = n => Math.round(Number(n) || 0).toLocaleString('en-US');

/** ms a big button rests after a purchase, or when something else has come under it by itself. The second half of a double click then does nothing. */
export const REST_MS = 1000;
/** { on, start(), clear() }: start() lets redraw run now and once more when the rest is over. */
export function createRest(redraw) {
  let timer = 0;
  const rest = {
    on: false,
    start() { clearTimeout(timer); rest.on = true; timer = setTimeout(() => { rest.on = false; redraw(); }, REST_MS); redraw(); },
    clear() { clearTimeout(timer); rest.on = false; },
  };
  return rest;
}

/** Nothing has the focus: the control that had it is asleep or gone. Then the keyboard would start again at the top of the panel. */
export const adrift = () => !document.activeElement || document.activeElement === document.body;
/** Gives the focus to the first of these that is there, but never takes it from something else. */
export function land(...places) {
  if (!adrift()) return;
  for (const el of places) if (el?.isConnected) { el.focus({ preventScroll: true }); if (!adrift()) return; }
}
/** Draws a part of a panel anew. The field somebody is typing in keeps the focus, also as a new element. */
export function keepField(el, draw) {
  const old = el.contains(document.activeElement) && document.activeElement.matches('input') ? document.activeElement.getAttribute('aria-label') : null;
  draw();
  if (old) land([...el.querySelectorAll('input')].find(i => i.getAttribute('aria-label') === old));
}

/** What the corner marks of a tile mean, for those who cannot see them. */
const MARKS = { hand: 'in your pocket', shirt: 'in use' };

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
    const no = Number.isInteger(meta?.no) ? `No. ${meta.no}` : null, { gift } = defOf(item)?.data ?? {};
    if (gift) sub ??= gift === 'parcel' ? 'For somebody else' : meta?.from ? `From ${meta.from}` : null;
    // The label takes the place of everything inside the button, so it says all of it: two offers of the same thing differ only in seller and price.
    const coins = cost === null ? null : `${fmt(cost)} ${currency ? title(currency) : 'coin'}${cost === 1 ? '' : 's'}`;
    const label = [title(item), qty > 1 && `${fmt(qty)} pieces`, no, sub, MARKS[mark], coins].filter(Boolean).join(', ');
    return h('button.economy-tile', { data: { rarity: defOf(item)?.rarity ?? 'common' }, 'aria-pressed': String(on), disabled, onclick, 'aria-label': label },
      pictures.picture(item, 84, meta), qty > 1 ? h('span.economy-qty.num', null, `×${fmt(qty)}`) : null, mark ? h('span.economy-mark', null, icon(mark, 16)) : null,
      h('span.economy-name', null, storyOf(defOf(item), meta).title ?? title(item)), sub || no ? h('span.economy-sub', null, sub ?? no) : null, cost === null ? null : price(cost, currency));
  }

  /** From whom a present came, when and where. It stays with the thing for good. */
  const giver = meta => (meta?.from ? h('p.economy-from', null, `From ${meta.from}`, h('span.dim', null, `${new Date(meta.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}${meta.world ? `, in ${meta.world}` : ''}`)) : null);

  /** Name, rarity, kind, number, story. The caller puts a turntable above and buttons below. */
  function about({ item, meta = null }) {
    const def = defOf(item), gift = !!def?.data?.gift, { title: name = title(item), blurb } = storyOf(def, meta);
    return h('div.economy-about', null, h('h3.economy-title', null, name),
      h('div.row.wrap.gap-s', null, gift ? null : rarity(item), h('span.dim', null, KINDS[kindOf(def)] ?? ''), number(meta)), gift ? giver(meta) : null,
      blurb ? h('p.sub', null, blurb) : null, def?.data?.label ? h('p.economy-label', { title: 'A label in Ida\'s hand' }, def.data.label) : null);
  }

  const empty = (name, text, ...more) => h('div.empty', null, icon(name), h('p', null, text), ...more);
  return { tile, price, rarity, number, about, empty, title, defOf };
}
