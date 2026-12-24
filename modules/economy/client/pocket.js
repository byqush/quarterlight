// W11.1: what is ready in the pocket, at the lower right: its picture, the key that uses it, how many are left, and a ring that fills until the next one.
import { ORDER } from '../../../shared/constants.js';
import { onTouch } from './cards.js';

const NAME_MS = 2600;                            // how long the name stays beside a new thing
const COUNT_FROM = 10000;                        // from this waiting time on the seconds are written as well

/** 95 seconds as '1:35'. */
export const clock = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function createPocket(eco) {
  const { app, cards, pictures, use } = eco, { h } = app.ui;
  const picture = h('span.economy-pocket-pic'), key = h('kbd'), qty = h('span.economy-pocket-qty.num'), left = h('span.economy-pocket-wait.num'), name = h('span.economy-pocket-name');
  const button = h('button.economy-pocket', { tabindex: '-1', onclick(e) { e.currentTarget.blur(); use.use(use.ready()); } }, h('i.economy-pocket-ring', { 'aria-hidden': 'true' }), picture, left, qty, key);
  let stack = null, item = '', filling = false, written = -1, seconds = '', timer = 0;

  const part = app.ui.hud({ id: 'economy.pocket', slot: 'bottom-right', order: 5, modes: ['play'], mount(el) { el.append(h('div.economy-pocket-row', null, name, button)); } });
  part.show(false);

  function draw() {
    const next = use.ready();
    part.show(!!next);
    stack = next;
    if (!next) { item = ''; filling = false; return; }
    if (next.item !== item) {
      item = next.item;
      picture.replaceChildren(pictures.picture(item, 56));
      button.dataset.rarity = cards.defOf(item)?.rarity ?? 'common';
      name.textContent = cards.title(item);
      name.classList.add('is-on');
      clearTimeout(timer);
      timer = setTimeout(() => name.classList.remove('is-on'), NAME_MS);
      written = -1;
    }
    qty.textContent = next.qty > 1 ? `×${next.qty}` : '';
    key.textContent = onTouch(app) ? '' : app.input.glyph('economy.use');       // on a phone the picture itself is the button
    key.hidden = !key.textContent;
    button.setAttribute('aria-label', `Use ${cards.title(item)}${next.qty > 1 ? `, ${next.qty} left` : ''}`);
    filling = true;                              // one look is enough to find out that nothing has to be waited for
  }

  /** Runs every frame, but does something only while the ring is filling, and touches the page only when a step can be seen. */
  function tick() {
    if (!filling || !stack) return;
    const now = use.charge(stack), step = Math.round(now * 90), wait = use.waiting(stack), text = wait > COUNT_FROM ? clock(wait) : '';
    if (step !== written) {
      button.style.setProperty('--charge', `${step / 90 * 360}deg`);
      button.classList.toggle('is-waiting', step < 90);
      if (step === 90 && written >= 0) { button.classList.remove('is-ready'); void button.offsetWidth; button.classList.add('is-ready'); app.audio.play('economy:ready'); }
      written = step;
    }
    if (text !== seconds) left.textContent = seconds = text;
    if (now >= 1) filling = false;
  }

  app.store.on('items', draw, true);
  app.bus.on('panel:close', draw);               // the key may have been changed in the settings
  use.onUsed(() => { filling = true; button.classList.remove('is-used'); void button.offsetWidth; button.classList.add('is-used'); });
  app.engine.onUpdate(tick, ORDER.UI);
  return { draw };
}
