// What the player reads while the wires are visible: the name of what the crosshair rests on, what each key does right now,
// and for a few seconds after connecting the other ways these two machines could be connected.
import { cap as capOf } from '../caps.js';
import { nameOf, pairs, sentence, tryPort } from './words.js';

/** The first names of a list. The rest is only counted: the settings of the machine have them all, and the middle of the picture stays free. */
const first = (ports, n = 3) => (ports.length > n + 1 ? `${ports.slice(0, n).map(p => p.label).join(', ')} and ${ports.length - n} more` : ports.map(p => p.label).join(', '));

const INSTEAD = 'Connected. Something else instead?';
/** Stands where the deed of a click would, without a key: there is nothing to click yet. */
export const SEEK = 'Look at a machine or a lamp';

export function createBar(app, now) {
  const { ui, input, bus } = app, { h, icon } = ui;
  let label = null, box = null, seen = {};
  const small = () => ui.root.dataset.screen === 'small';

  const hint = (id, text, run) => h('button.logic-hint', { tabindex: '-1', onclick: run }, capOf(app, id), h('span', null, text));

  /** What a click would do right now, or null. "Connect it" stands only where something would be connected. */
  function deed() {
    const { machine: m, source } = now.view;
    if (!m) return null;
    if (!source) return m.def.outs.length || m.def.ins.length ? 'Start a wire' : null;
    if (m.id === source.id) return 'Put it back';
    return pairs(source.machine.def, m.def, source.port).length ? 'Connect it' : null;
  }

  function hints() {
    const { view } = now, { machine, wire, source } = view, list = [], main = deed();
    if (main) list.push(hint('logic.connect', main, now.click)); else if (source) list.push(h('span.logic-seek', null, SEEK));
    if (source) list.push(hint('logic.drop', 'Let go', now.release));
    else if (machine) {
      if (tryPort(machine.def)) list.push(hint('logic.try', 'Try it', now.tryIt));
    } else if (wire) list.push(hint('logic.cut', 'Cut', now.cut), hint('logic.try', 'Try it', now.tryIt));
    list.push(hint('logic.shelf', 'Machines and games', now.shelf), hint('logic.wires', 'Done', now.leave));
    return list;
  }

  /** Two lines under the crosshair: what this is, and what a click would mean. */
  function words() {
    const { view } = now, { machine: m, wire: w, source, thing } = view;
    if (now.choice) return null;                                   // the list of ways stands there
    const other = !m && thing && app.reg.props.get(thing.type);
    if (other) return ['unplug', other.title, other.light ? 'No switch on it' : 'No wire fits', 'is-wrong'];
    if (source && m && m.id !== source.id) {
      const [p] = pairs(source.machine.def, m.def, source.port);
      if (!p) return ['unplug', nameOf(m.prop, m.def), 'Does not fit this wire', 'is-wrong'];
      const [a, b] = p.flip ? [m, source.machine] : [source.machine, m];
      return [m.def.icon, nameOf(m.prop, m.def), sentence(a.def, p.o, nameOf(b.prop, b.def), b.def, p.i), `logic-${p.kind}`];
    }
    if (m) {
      if (small()) return null;                                    // the prompt for its settings names it already, and a phone has no room for both
      const parts = [];
      if (m.def.outs.length) parts.push(`Tells: ${first(m.def.outs)}`);
      if (m.def.ins.length) parts.push(`Can: ${first(m.def.ins)}`);
      return [m.def.icon, nameOf(m.prop, m.def), parts.join('.  ') || 'Works without wires', ''];
    }
    const a = w && view.machineOf(w.from), b = w && view.machineOf(w.to);
    if (a && b) return ['cable', nameOf(a.prop, a.def), sentence(a.def, w.out, nameOf(b.prop, b.def), b.def, w.in), `logic-${a.def.outs.find(p => p.id === w.out).kind}`];
    return null;
  }

  /** One way of the choice as a button. A pad steps through them with one button of its own, and a finger needs no sign at all. */
  function way(i) {
    const { options, made } = now.choice, next = (options.indexOf(made) + 1) % options.length, w = options[i];
    const cap = input.device === 'touch' ? '' : input.device !== 'pad' ? input.glyph(`logic.choice${i + 1}`) || String(i + 1) : i === next ? input.glyph('logic.other') : '';
    return h(`button.logic-way.logic-${w.kind}`, { tabindex: '-1', 'aria-pressed': String(w === made), onclick: () => now.pick(i) },
      cap ? h('kbd', null, cap) : null, h('i.logic-plug', { 'aria-hidden': 'true' }), h('span', null, w.text));
  }
  const choiceList = () => h('div.logic-choice', { role: 'group', 'aria-label': `Other ways to connect ${now.choice.title}` }, h('p', null, INSTEAD), h('div.logic-ways', null, now.choice.options.map((_, i) => way(i))));

  /**
   * On a small screen they stand in the line of the keys instead, at the lower edge: a list would lie over the middle of the picture and over the
   * round buttons. Only the best ones have room there; the settings of a machine have them all.
   */
  function few() {
    const { options, made } = now.choice, n = innerHeight <= 480 || now.own ? 3 : 4, list = options.slice(0, n);
    if (!list.includes(made)) list[n - 1] = made;
    return list.map(w => options.indexOf(w));
  }
  /** For the line of the build module, while the wires are its tool. Null when nothing is to be chosen, or when there is room for the list. */
  const entries = () => (now.choice && small()
    ? [{ keys: [], text: INSTEAD, press: false }, ...few().map(i => ({ keys: [`logic.choice${i + 1}`], text: now.choice.options[i].text, press: `logic.choice${i + 1}`, on: now.choice.options[i] === now.choice.made }))]
    : null);

  /** Draws only when something it shows has changed. */
  function render() {
    if (!label || !box) return;
    const { view, choice } = now, open = now.on && !now.carrying && !ui.anyOpen();
    const next = {
      open, own: now.own, machine: open ? view.machine : null, wire: open ? view.wire : null, source: open ? view.source : null, thing: open ? view.thing : null, choice: open ? choice : null, made: open ? choice?.made : null,
      count: open ? view.count : 0, wires: open ? view.wires.size : 0, device: input.device, small: small(),
    };
    if (Object.keys(next).every(k => next[k] === seen[k])) return;
    seen = next;
    const text = open ? words() : null;
    label.hidden = !text;
    if (text) {
      label.className = `logic-aim ${text[3]}`;
      label.replaceChildren(icon(text[0], 18), h('strong', null, text[1]), h('span', null, text[2]));
    }
    const inLine = choice && next.small;
    box.hidden = !open || !(now.own || (choice && !inLine));
    if (box.hidden) { box.replaceChildren(); return; }
    box.replaceChildren(...[
      choice && !inLine ? choiceList() : null,
      now.own ? h('div.logic-bar', null, h('span.logic-bar-name', null, icon('cable', 20), h('strong', null, 'Wires'), h('span', null, `${next.count} ${next.count === 1 ? 'machine' : 'machines'}, ${next.wires} ${next.wires === 1 ? 'wire' : 'wires'}`)),
        inLine ? [h('p', null, INSTEAD), ...few().map(way), hint('logic.connect', 'Start a wire', now.click)] : hints()) : null,
    ].filter(Boolean));
  }

  ui.hud({ id: 'logic.aim', slot: 'center', order: 50, mount(el) { label = h('div.logic-aim', { hidden: true }); el.append(label); return () => { label = null; }; } });
  ui.hud({ id: 'logic.wires', slot: 'bottom', order: 45, mount(el) { box = h('div.logic-wiring', { hidden: true }); el.append(box); return () => { box = null; }; } });
  for (const e of ['panel:open', 'panel:close']) bus.on(e, render);
  let was = false;
  app.engine.onUpdate(() => { if (!now.on) { was = false; return; } if (now.carrying !== was || input.device !== seen.device) { was = now.carrying; render(); } });
  return { render, entries, deed };
}
