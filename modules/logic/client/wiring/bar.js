// What the player reads while the wires are visible: the name of what the crosshair rests on, what each key does right now,
// and for a few seconds after connecting the other ways these two machines could be connected.
import { cap as capOf } from '../caps.js';
import { nameOf, pairs, sentence, tryPort } from './words.js';

export function createBar(app, now) {
  const { ui, input, bus } = app, { h, icon } = ui;
  let label = null, box = null, seen = {};

  const hint = (id, text, run) => h('button.logic-hint', { tabindex: '-1', onclick: run }, capOf(app, id), h('span', null, text));

  function hints() {
    const { view } = now, { machine, wire, source } = view, list = [];
    if (source) list.push(hint('logic.connect', machine && machine.id !== source.id ? 'connect it' : 'choose a machine', now.click), hint('logic.drop', 'let go', now.release));
    else if (machine) {
      list.push(hint('logic.connect', 'start a wire', now.click));
      if (tryPort(machine.def)) list.push(hint('logic.try', 'try it', now.tryIt));
    } else if (wire) list.push(hint('logic.cut', 'cut', now.cut), hint('logic.try', 'try it', now.tryIt));
    list.push(hint('logic.shelf', 'machines and games', now.shelf), hint('logic.wires', 'done', now.leave));
    return list;
  }

  /** Two lines under the crosshair: what this is, and what a click would mean. */
  function words() {
    const { view } = now, { machine: m, wire: w, source } = view;
    if (source && m && m.id !== source.id) {
      const [p] = pairs(source.machine.def, m.def, source.port);
      if (!p) return ['unplug', nameOf(m.prop, m.def), 'Does not fit this wire', 'is-wrong'];
      const [a, b] = p.flip ? [m, source.machine] : [source.machine, m];
      return [m.def.icon, nameOf(m.prop, m.def), sentence(a.def, p.o, nameOf(b.prop, b.def), b.def, p.i), `logic-${p.kind}`];
    }
    if (m) {
      const parts = [];
      if (m.def.outs.length) parts.push(`Tells: ${m.def.outs.map(p => p.label).join(', ')}`);
      if (m.def.ins.length) parts.push(`Can: ${m.def.ins.map(p => p.label).join(', ')}`);
      return [m.def.icon, nameOf(m.prop, m.def), parts.join('.  ') || 'Works without wires', ''];
    }
    const a = w && view.machineOf(w.from), b = w && view.machineOf(w.to);
    if (a && b) return ['cable', nameOf(a.prop, a.def), sentence(a.def, w.out, nameOf(b.prop, b.def), b.def, w.in), `logic-${a.def.outs.find(p => p.id === w.out).kind}`];
    return null;
  }

  function choiceList() {
    const { choice } = now, { options, made } = choice, next = (options.indexOf(made) + 1) % options.length;
    const cap = i => (input.device === 'touch' ? '' : input.device !== 'pad' ? input.glyph(`logic.choice${i + 1}`) || String(i + 1) : i === next ? input.glyph('logic.other') : '');      // a pad steps through them with one button
    return h('div.logic-choice', { role: 'group', 'aria-label': 'Other ways to connect' }, h('p', null, 'Connected. Something else instead?'),
      options.map((w, i) => h(`button.logic-way.logic-${w.kind}`, { tabindex: '-1', 'aria-pressed': String(w === made), onclick: () => now.pick(i) },
        cap(i) ? h('kbd', null, cap(i)) : null, h('i.logic-plug', { 'aria-hidden': 'true' }), h('span', null, w.text))));
  }

  /** Draws only when something it shows has changed. */
  function render() {
    if (!label || !box) return;
    const { view, choice } = now, open = now.on && !now.carrying && !ui.anyOpen();
    const next = {
      open, own: now.own, machine: open ? view.machine : null, wire: open ? view.wire : null, source: open ? view.source : null, choice: open ? choice : null, made: open ? choice?.made : null,
      count: open ? view.machines.length : 0, wires: open ? view.wires.size : 0, device: input.device,
    };
    if (Object.keys(next).every(k => next[k] === seen[k])) return;
    seen = next;
    const text = open ? words() : null;
    label.hidden = !text;
    if (text) {
      label.className = `logic-aim ${text[3]}`;
      label.replaceChildren(icon(text[0], 18), h('strong', null, text[1]), h('span', null, text[2]));
    }
    box.hidden = !open || !(now.own || choice);
    if (box.hidden) { box.replaceChildren(); return; }
    box.replaceChildren(...[
      choice ? choiceList() : null,
      now.own ? h('div.logic-bar', null, h('span.logic-bar-name', null, icon('cable', 20), h('strong', null, 'Wires'), h('span', null, `${next.count} ${next.count === 1 ? 'machine' : 'machines'}, ${next.wires} ${next.wires === 1 ? 'wire' : 'wires'}`)), hints()) : null,
    ].filter(Boolean));
  }

  ui.hud({ id: 'logic.aim', slot: 'center', order: 50, mount(el) { label = h('div.logic-aim', { hidden: true }); el.append(label); return () => { label = null; }; } });
  ui.hud({ id: 'logic.wires', slot: 'bottom', order: 45, mount(el) { box = h('div.logic-wiring', { hidden: true }); el.append(box); return () => { box = null; }; } });
  for (const e of ['panel:open', 'panel:close']) bus.on(e, render);
  let was = false;
  app.engine.onUpdate(() => { if (!now.on) { was = false; return; } if (now.carrying !== was || input.device !== seen.device) { was = now.carrying; render(); } });
  return { render };
}
