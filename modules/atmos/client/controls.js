// The controls that the sky editor and photo mode have in common. Frozen by L02. Every one is { el, set(value) }; set changes what is shown and tells nobody.
//
//   slider({ label, min, max, step, value, read(v) -> text, help, input(v) while dragging, change(v) when let go })
//   choice({ label, options: [[value, text]], value, change(v) })            a row of buttons, one is pressed
//   swatch({ label, value: '#rrggbb', input(v), change(v) })                 a colour
//   tiles({ label, items: [{ id, title, line, picture: element or CSS background }], value: id, change(id) })
//   clock({ value: hour, input(h), change(h) })                              the day as a strip from midnight to midnight, with the hour in words
//   section(title, ...children) -> element

let count = 0;

/** 18.6 -> '18:36' */
export function clockText(hour) {
  const minutes = Math.round(((hour % 24) + 24) % 24 * 60) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
export const percent = v => `${Math.round(v * 100)} %`;

export function createControls(ui) {
  const { h } = ui, newId = () => `atmos-c${++count}`;

  function slider({ label, min = 0, max = 1, step = 0.01, value, read = percent, help, input, change }) {
    const id = newId(), out = h('output.num', { for: id }), el = h('input', { id, type: 'range', min, max, step, value });
    const paint = () => { const v = el.valueAsNumber; out.textContent = read(v); el.setAttribute('aria-valuetext', read(v)); el.style.setProperty('--fill', `${(v - min) / (max - min) * 100}%`); };
    el.addEventListener('input', () => { paint(); input?.(el.valueAsNumber); });
    el.addEventListener('change', () => change?.(el.valueAsNumber));
    paint();
    return {
      el: h('div.atmos-line', null, h('div.row.spread', null, h('label', { for: id }, label), out), el, help ? h('p.field-help', null, help) : null),
      set(v) { el.value = v; paint(); },
    };
  }

  function choice({ label, options, value, change }) {
    const row = h('div.seg', { role: 'group', 'aria-label': label }, options.map(([v, text]) => h('button', { onclick: () => { set(v); change?.(v); } }, text)));
    function set(v) { options.forEach(([one], i) => row.children[i].setAttribute('aria-pressed', one === v)); }
    set(value);
    return { el: h('div.atmos-line', null, h('span.atmos-name', null, label), row), set };
  }

  function swatch({ label, value, input, change }) {
    const id = newId(), el = h('input', { id, type: 'color', value });
    el.addEventListener('input', () => input?.(el.value));
    el.addEventListener('change', () => change?.(el.value));
    return { el: h('div.atmos-swatch', null, el, h('label', { for: id }, label)), set(v) { el.value = v; } };
  }

  function tiles({ label, items, value, change }) {
    const buttons = new Map(items.map(({ id, title, line, picture }) => {
      const face = picture instanceof Node ? h('i.atmos-face', { 'aria-hidden': 'true' }, picture) : h('i.atmos-face', { 'aria-hidden': 'true', style: { background: picture } });
      return [id, h('button.atmos-tile', { title: line, onclick: () => { set(id); change?.(id); } }, face, h('span', null, title))];
    }));
    function set(id) { for (const [one, b] of buttons) b.setAttribute('aria-pressed', one === id); }
    set(value);
    return { el: h('div.atmos-tiles', { role: 'group', 'aria-label': label }, ...buttons.values()), set };
  }

  function clock({ value, input, change }) {
    const s = slider({ label: 'Hour', min: 0, max: 23.95, step: 0.05, value, read: clockText, input, change });
    s.el.classList.add('atmos-clock');
    return s;
  }

  const section = (title, ...children) => h('section.atmos-section', null, h('h3', null, title), ...children);

  return { slider, choice, swatch, tiles, clock, section };
}
