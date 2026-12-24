// The form of a selected thing, built from what the thing says about itself. Whatever is changed shows at once and is sent after a rest,
// together, as one step of the history. Only the keys that were touched are sent and only these are taken back: wires and other
// settings that friends or modules keep in the same thing stay as they are.
import { createField, problem } from './fields.js';
import { STEP, degrees, nextScale } from './spot.js';

const REST = 650;                      // ms without another change until it is sent
const SIZES = [];
for (let s = 0.1; ;) { SIZES.push(s); const next = nextScale(s, 1); if (next <= s) break; s = next; }

const nearest = scale => SIZES.reduce((best, s, i) => (Math.abs(s - scale) < Math.abs(SIZES[best] - scale) ? i : best), 0);
const percent = v => `${Math.round(v * 100)} %`;

/** tool(): what things.js offers. */
export function createForm(app, core, { tool }) {
  const { h, icon } = app.ui, { props, reg } = app;
  let fields = new Map(), waiting = {}, timer = 0, about = null, sizes = null;

  const dataOf = prop => ({ ...reg.props.get(prop.type)?.data, ...prop.data });

  function send() {
    clearTimeout(timer);
    timer = 0;
    const data = waiting;
    waiting = {};
    return store(about, data);
  }
  async function store(id, data) {
    const prop = id && props.get(id);
    if (!prop) return;
    const now = dataOf(prop), changed = Object.keys(data).filter(k => now[k] !== data[k]);
    if (!changed.length) return;
    const pick = from => Object.fromEntries(changed.map(k => [k, from[k]]));
    const done = await core.things.update(id, { data: pick(data) }, { label: `Changing: ${reg.props.get(prop.type)?.title ?? 'a thing'}`, before: { ...core.things.copy(prop), data: pick(now) } });
    if (!done && about === id && props.get(id)) refresh(props.get(id));        // refused, and the kernel has said why: show what is true
  }
  /** atOnce: a choice made in another panel, during which this form may have been closed. */
  function change(id, def, field, value, atOnce) {
    const wrong = problem(def, field, value);
    fields.get(field.key)?.say(wrong);
    if (atOnce && !wrong) { store(id, { [field.key]: value }).then(() => { if (tool().selected()?.id === id && !panel.isOpen && !app.ui.anyOpen()) panel.open(); }); return; }
    if (wrong) { delete waiting[field.key]; return; }
    waiting[field.key] = value;
    clearTimeout(timer);
    timer = setTimeout(send, REST);
  }

  /** News from outside: everything that nobody is busy with here takes the new value. */
  function refresh(prop) {
    if (prop.id !== about) return;
    const data = dataOf(prop);
    for (const [key, f] of fields) if (!(key in waiting) && !f.busy) { f.set(data[key]); f.say(''); }
  }

  // ── size and turn ─────────────────────────────────────────────────────
  function createSizes(state) {
    const row = (label, max, text, pull) => {
      const out = h('output.num'), el = h('input', { type: 'range', min: 0, max, step: 1, 'aria-label': label, oninput: () => { pull(Number(el.value)); } });
      const set = v => { if (Number(el.value) !== v) el.value = v; el.style.setProperty('--fill', `${v / max * 100}%`); out.textContent = text(); };
      return { el: h('div.build-thing-row', null, h('span.field-label', null, label), el, out), set };
    };
    const now = { ...state };
    const size = row('Size', SIZES.length - 1, () => percent(now.scale), i => tool().change({ scale: SIZES[i] })), turn = row('Turn', 23, () => `${degrees(now.yaw)}°`, i => tool().change({ yaw: i * STEP }));
    const place = s => { Object.assign(now, s); size.set(nearest(s.scale)); turn.set(Math.round(degrees(s.yaw) / 15) % 24); };
    place(state);
    return { el: h('div.build-thing-sizes', null, size.el, turn.el), place };
  }

  const panel = app.ui.panel({
    id: 'build.thing', title: 'Change it', icon: 'sliders-horizontal', side: 'right', size: 'md', when: () => core.active && tool().selected() !== null,
    mount(el) {
      const prop = tool().selected(), def = prop && reg.props.get(prop.type);
      if (!prop || !def) { queueMicrotask(() => panel.close()); return undefined; }
      about = prop.id;
      waiting = {};
      fields = new Map();
      const data = dataOf(prop);
      for (const f of def.fields ?? []) { const c = createField(app, def, f, data[f.key], (value, atOnce) => change(prop.id, def, f, value, atOnce)); if (c) fields.set(f.key, c); }
      sizes = createSizes(tool().state());
      const again = h('button', { title: 'Into your hand, to put down one more', onclick() { const p = tool().selected(); tool().letGo(); if (p) tool().take(p); } }, icon('copy', 18), 'Take one like this');
      const away = h('button.danger', { onclick: () => tool().remove() }, icon('trash-2', 18), 'Take away');
      el.append(h('div.build-thing-form', null,
        h('header', null, h('img', { alt: '', src: props.icon(def.id) }), h('div', null, h('b', null, def.title), h('span', null, def.category))),
        fields.size ? h('div.col', null, [...fields.values()].map(f => f.el)) : null, sizes.el), h('div.foot.build-thing-foot', null, again, away));
      const off = app.bus.on('build:mode', ({ active }) => { if (!active) panel.close(); });
      return () => { off(); send(); fields = new Map(); sizes = null; about = null; };
    },
  });

  return {
    open: () => { if (!panel.isOpen) panel.open(); },
    close: () => { if (panel.isOpen) panel.close(); },
    flush: send, refresh,
    place(state) { sizes?.place(state); },
    get isOpen() { return panel.isOpen; },
    /** The thing is gone: nothing is left to send. */
    forget() { clearTimeout(timer); timer = 0; waiting = {}; },
  };
}
