// The settings of one machine: what it is, how it is set, and its wires as sentences that can be changed word by word.
import { nameOf } from './words.js';

const SAVE_MS = 300;                       // typing and dragging a colour are one change, not twenty

export function createInspector(app, tools, { view, act }) {
  const { ui, bus, props, reg } = app, { h, icon } = ui;
  let shown = null;                        // id of the machine in the panel

  // ── settings ────────────────────────────────────────────────────────────
  /** One control. save(value) sends it; the returned set(value) shows what the server says, unless the player is in the middle of it. */
  function control(f, value, save) {
    const id = `logic-field-${f.key}`;
    let timer = 0, waiting = null;
    const flush = () => { clearTimeout(timer); if (waiting) { const { v } = waiting; waiting = null; save(v); } };
    const soon = v => { waiting = { v }; clearTimeout(timer); timer = setTimeout(flush, SAVE_MS); };
    const label = () => h('label.field-label', { for: id }, f.label);
    if (f.type === 'toggle') {
      const el = h('input', { id, type: 'checkbox', checked: value === true, onchange: () => save(el.checked) });
      return { el: h('div.field.is-toggle', null, label(), el), set: v => { el.checked = v === true; }, flush };
    }
    if (f.type === 'choice') {
      const options = (f.options ?? []).map(q => (typeof q === 'object' ? q : { value: q, label: String(q) }));
      const el = h('select', { id, onchange: () => save(options[el.selectedIndex].value) }, options.map(q => h('option', { selected: q.value === value }, q.label)));
      return { el: h('div.field', null, label(), el), set: v => { el.selectedIndex = options.findIndex(q => q.value === v); }, flush };
    }
    const number = f.type === 'number', color = f.type === 'color';
    const el = h('input', {
      id, type: number ? 'number' : color ? 'color' : 'text', value: value ?? '', ...(number ? { min: f.min, max: f.max, step: 'any' } : color ? {} : { maxlength: f.max, autocomplete: 'off', spellcheck: 'false' }),
      oninput: () => { if (!number) soon(el.value); else if (Number.isFinite(el.valueAsNumber)) soon(Math.max(f.min ?? -Infinity, Math.min(f.max ?? Infinity, el.valueAsNumber))); },
      onblur: () => { flush(); if (number) el.value = props.get(shown)?.data[f.key] ?? el.value; },
    });
    return { el: h(`div.field${color ? '.is-toggle' : ''}`, null, label(), el), set: v => { if (document.activeElement !== el && !waiting) el.value = v ?? ''; }, flush };
  }

  // ── wires ───────────────────────────────────────────────────────────────
  const change = (old, next) => async () => {
    try { if (!(await act.rewire(old, next))) draw?.(); } catch (err) { ui.toast(err.message, { kind: 'warn' }); draw?.(); }
  };

  /** "then [Door]: [Open or close v]" with a pair of scissors behind it. mine: the side of the wire that belongs to this machine. */
  function wireRow(w, mine) {
    const other = props.get(mine === 'out' ? w.to : w.from), def = tools.gadgets.def(other.type), list = mine === 'out' ? def.ins : def.outs, field = mine === 'out' ? 'in' : 'out';
    const select = h('select', {
      'aria-label': mine === 'out' ? `What ${def.title} does` : `When ${def.title} tells`, disabled: list.length < 2, data: { keep: `${w.key} port` },
      onchange: () => change(w, { ...w, [field]: list[select.selectedIndex].id })(),
    }, list.map(p => h('option', { selected: p.id === w[field] }, p.label)));
    const name = h('span.logic-wire-name', null, mine === 'out' ? `then ${nameOf(other, def)}:` : `when ${nameOf(other, def)} says:`);
    const point = () => view.point(w.key), away = () => view.point(null);
    return h('li.logic-wire', { onpointerenter: point, onpointerleave: away, onfocusin: point, onfocusout: away }, name, select,
      h('button.ghost.square.small', { title: 'Cut this wire', 'aria-label': `Cut the wire to ${def.title}`, data: { keep: `${w.key} cut` }, onclick: () => act.cut(w) }, icon('scissors', 16)));
  }

  function portBlock(m, side, p) {
    const wires = [...view.wires.values()].filter(w => (side === 'out' ? w.from === m.id && w.out === p.id : w.to === m.id && w.in === p.id));
    return h(`section.logic-port.logic-${p.kind}`, null,
      h('header', null, h('i.logic-plug', { 'aria-hidden': 'true' }), h('strong', null, p.label),
        h('button.small', { onclick: () => act.tryPort(m.id, p.id), data: { keep: `${side} ${p.id} try` }, title: side === 'out' ? 'Send this signal now' : 'Do this now' }, 'Try'),
        h('button.small', { onclick: () => { ui.closeAll(); act.grab(m.id, { side, id: p.id }); }, data: { keep: `${side} ${p.id} wire` }, title: 'Start a wire here, then choose another machine' }, icon('cable', 15), 'Wire')),
      wires.length ? h('ul', null, wires.map(w => wireRow(w, side))) : h('p.dim', null, side === 'out' ? 'No wire starts here yet.' : 'No wire ends here yet.'));
  }

  let draw = null;
  const panel = ui.panel({
    id: 'logic.inspector', title: 'Settings', icon: 'sliders-horizontal', side: 'right', size: 'md',
    mount(el, id) {
      const prop = props.get(id), gadget = prop && tools.gadgets.def(prop.type);
      if (!gadget) { el.append(h('div.empty', null, icon('unplug'), h('p', null, 'That machine is no longer there.'))); return undefined; }
      shown = id;
      const def = reg.props.get(prop.type), title = h('h3'), controls = new Map(), wires = h('div.logic-ports');
      const save = key => async value => {
        const back = () => controls.get(key)?.set(props.get(id)?.data[key]);
        try { if (!(await act.set(id, key, value))) back(); } catch (err) { ui.toast(err.message, { kind: 'warn' }); back(); }
      };
      for (const f of def.fields ?? []) if (f.type !== 'world') controls.set(f.key, control(f, prop.data[f.key], save(f.key)));

      draw = () => {
        const now = props.get(id);
        if (!now) return;
        title.textContent = nameOf(now, gadget);
        const m = { id }, keep = document.activeElement?.dataset?.keep, inside = wires.contains(document.activeElement);
        wires.replaceChildren(
          ...(gadget.outs.length ? [h('h4', null, 'When this happens'), ...gadget.outs.map(p => portBlock(m, 'out', p))] : []),
          ...(gadget.ins.length ? [h('h4', null, 'It can do this'), ...gadget.ins.map(p => portBlock(m, 'in', p))] : []));
        if (!inside) return;                                       // whoever works with the keyboard stays where he was
        const again = [...wires.querySelectorAll('[data-keep]')].find(b => b.dataset.keep === keep && !b.disabled);
        (again ?? el.closest('.panel')).focus({ preventScroll: true });
      };
      const offs = [
        bus.on('prop:update', ({ prop: p, patch }) => {
          if (p.id === id && patch.data) { for (const [key, c] of controls) c.set(p.data[key]); title.textContent = nameOf(p, gadget); }
        }),
        bus.on('prop:remove', ({ prop: p }) => { if (p.id === id) { panel.close(); ui.toast(`${gadget.title} was taken away.`, { icon: 'unplug' }); } }),
        bus.on('logic:view', () => draw?.()),
      ];
      const remove = h('button.danger', { onclick: async () => {
        remove.disabled = true;
        try { if (!(await act.remove(id))) remove.disabled = false; } catch (err) { remove.disabled = false; ui.toast(err.message, { kind: 'warn' }); }
      } }, icon('trash-2', 17), 'Take it away');

      el.append(
        h('div.logic-head', null, h('img', { src: props.icon(prop.type), alt: '', width: 72, height: 72 }), h('div', null, title, h('p.sub', null, gadget.blurb))),
        controls.size ? h('div.logic-fields', null, [...controls.values()].map(c => c.el)) : null,
        wires, h('div.foot', null, remove, h('button.primary', { onclick: () => panel.close() }, 'Done')));
      draw();
      return () => { for (const c of controls.values()) c.flush(); for (const off of offs) off(); shown = draw = null; view.point(null); };
    },
  });

  bus.on('world:leave', () => { if (panel.isOpen) panel.close(); });
  return {
    open: id => panel.open(id),
    close: () => { if (panel.isOpen) panel.close(); },
    get id() { return shown; },
  };
}
