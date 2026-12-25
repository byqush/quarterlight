// Small things several parts of this module use.
import { colourName } from '../shared/colours.js';

/** Fingers instead of a mouse: then no sentence may speak of keys or wheels. */
export const byTouch = app => app.input.device === 'touch' || (app.input.device !== 'pad' && matchMedia('(hover: none) and (pointer: coarse)').matches);

export function loadCss(app, file) {
  const href = app.url(file);
  if ([...document.styleSheets].some(s => s.href?.endsWith(href)) || document.querySelector(`link[href="${href}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  document.head.append(link);
}

/**
 * A field of colours to pick from. value: the chosen colour or null; onPick(hex) after a click, onHover(hex or null) for a preview, free: also offers any colour.
 * Returns { el, set(hex) }.
 */
export function swatches(app, { colors, value = null, label, onPick, onHover = null, free = false }) {
  const { h } = app.ui, buttons = new Map();
  const el = h('div.avatars-swatches', { role: 'radiogroup', 'aria-label': label });
  const own = free ? h('input.avatars-swatch-free', { type: 'color', title: 'Any colour', 'aria-label': `${label}: any colour`, oninput: e => pick(e.target.value) }) : null;
  function pick(hex) { set(hex); onPick(hex); }
  function set(hex) {
    for (const [c, b] of buttons) b.setAttribute('aria-checked', String(c === hex));
    if (own) { own.classList.toggle('is-on', !!hex && !buttons.has(hex)); if (hex) own.value = hex; }
  }
  for (const c of colors) {
    const name = colourName(c), b = h('button.avatars-swatch', { type: 'button', role: 'radio', title: name, 'aria-label': `${label}: ${name}`, 'data-colour': c, onclick: () => pick(c) });
    b.style.setProperty('--c', c);
    if (onHover) { b.addEventListener('pointerenter', () => onHover(c)); b.addEventListener('pointerleave', () => onHover(null)); }
    buttons.set(c, b);
    el.append(b);
  }
  if (own) el.append(own);
  set(value);
  return { el, set };
}

/** A square tile with a picture that arrives later: load() -> Promise<url>. until: an element that stands in its place until then. */
export function tile(app, { label, sub = '', load, on = false, onclick, tone = null, until = null }) {
  const { h } = app.ui, img = h('img', { alt: '', draggable: 'false' });
  const el = h('button.avatars-tile', { type: 'button', 'aria-pressed': String(on), title: label, onclick }, h('span.avatars-tile-pic', null, until, img), h('span.avatars-tile-name', null, label), sub ? h('span.avatars-tile-sub', null, sub) : null);
  if (tone) el.style.setProperty('--tone', tone);
  Promise.resolve(load?.()).then(url => { if (url) { img.src = url; el.classList.add('is-ready'); } }, () => el.classList.add('is-blank'));
  return el;
}
