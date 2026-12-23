// The banner editor: a field, a sign, three colours, and a button for people who cannot decide. Owner: W10.4.
//
// createBannerEditor(app, { look, onChange }) -> { el, look() }     onChange(look) runs after every choice
import { COLOURS, FIELDS, SIGNS, brightness, cleanLook } from '../shared/banner.js';
import { drawField, drawSign } from './banner-draw.js';

const FIELD_NAMES = { plain: 'Plain with a ribbon', halves: 'Two halves', stripes: 'Stripes', chevron: 'Chevrons', checks: 'Checks', sunrise: 'Sunrise', border: 'Frame', waves: 'Waves' };
const SIGN_NAMES = { cabinet: 'Arcade cabinet', coin: 'Coin', window: 'Window', lamp: 'Lamp', bolt: 'Lightning', star: 'Star', moon: 'Moon', bird: 'Bird', wrench: 'Wrench', joystick: 'Joystick', cup: 'Cup', cat: 'Cat' };
const COLOUR_NAMES = ['Ember', 'Bulb yellow', 'Rose', 'Teal', 'Sky blue', 'Paper', 'Dusk', 'Ink', 'Plum', 'Bottle green', 'Brick', 'Harbour blue'];
const PARTS = [['a', 'Cloth colour'], ['b', 'Pattern colour'], ['c', 'Sign colour']];

const pick = list => list[Math.floor(Math.random() * list.length)];
const apart = (x, y) => Math.abs(brightness(x) - brightness(y));

/** A banner nobody has to be ashamed of: two colours that differ, and a sign that stands out from both. */
export function surprise(before = null) {
  const a = pick(COLOURS), b = pick(COLOURS.filter(c => apart(a, c) > 0.16));
  const c = pick(COLOURS.filter(x => x !== a && x !== b).sort((x, y) => Math.min(apart(y, a), apart(y, b)) - Math.min(apart(x, a), apart(x, b))).slice(0, 3));
  return { field: pick(FIELDS.filter(f => f !== before?.field)), a, b, sign: pick(SIGNS.filter(s => s !== before?.sign)), c };
}

export function createBannerEditor(app, { look: start, onChange }) {
  const { h, icon } = app.ui, repaint = [];
  let look = cleanLook(start);

  function change(patch) {
    look = cleanLook({ ...look, ...patch });
    for (const fn of repaint) fn();
    onChange(look);
  }
  /** One of several: the chosen one is marked, all are drawn in the colours of the moment. */
  function choice(cls, title, on, press, paint) {
    const canvas = paint ? h('canvas', { 'aria-hidden': 'true' }) : null;
    const el = h(`button.social-banner-${cls}`, { title, 'aria-label': title, onclick: press }, canvas);
    repaint.push(() => { el.setAttribute('aria-pressed', String(on())); paint?.(canvas); });
    return el;
  }
  const line = (label, cls, ...content) => h('div.social-banner-line', { role: 'group', 'aria-label': label }, h('span.field-label', null, label), h(`div.social-banner-${cls}`, null, content));

  const el = h('div.social-banner-editor', null,
    line('Field', 'fields', FIELDS.map(id => choice('field', FIELD_NAMES[id], () => look.field === id, () => change({ field: id }), c => drawField(c, { ...look, field: id }, 108)))),
    line('Sign', 'signs', SIGNS.map(id => choice('sign', SIGN_NAMES[id], () => look.sign === id, () => change({ sign: id }), c => drawSign(c, { ...look, sign: id }, 88)))),
    PARTS.map(([key, label]) => line(label, 'colours', COLOURS.map((color, i) => {
      const dot = choice('colour', COLOUR_NAMES[i], () => look[key] === color, () => change({ [key]: color }));
      dot.setAttribute('aria-label', `${label}: ${COLOUR_NAMES[i]}`);
      dot.style.setProperty('--tone', color);
      dot.classList.toggle('is-light', brightness(color) > 0.5);
      return dot;
    }))));
  const dice = h('button.small', { onclick: () => change(surprise(look)) }, icon('dices', 18), 'Surprise me');
  for (const fn of repaint) fn();

  return { el, dice, look: () => look };
}
