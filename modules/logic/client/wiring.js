// The wiring tool. N shows every machine and every wire; click one machine, click another, and they are connected.
//
//   wiring/view.js        what is drawn, and what the crosshair rests on
//   wiring/cables.js      the cables and corners themselves
//   wiring/inspector.js   E: settings and wires of one machine as sentences
//   wiring/shelf.js       Q: ready games and all machines
//   wiring/bar.js         what the keys do right now, and the small choice after connecting
//
// The view has two homes: on its own (N), or as a tool in the bar of the build module. Without that module nothing is missing.
import { wireKey } from '../shared/ports.js';
import { SEEK, createBar } from './wiring/bar.js';
import { createInspector } from './wiring/inspector.js';
import { createShelf } from './wiring/shelf.js';
import { sounds } from './wiring/sounds.js';
import { createView } from './wiring/view.js';
import { TOOL as CARRY } from './placer.js';
import { brief, labelOf, misfit, nameOf, pairs, portless, tryPort } from './wiring/words.js';

const CHOICE_MS = 9000;
const TELL_MS = 2500;
const DIM_MS = 500;                      // until the server has said what the wire does to the lamp
const EYE = 1.5;
const TOOL = 'logic.wires';

export function wiring(app, tools) {
  const { bus, input, net, ui } = app, { placer } = tools, spot = [0, 0, 0];
  let host = 'own', choice = null, sending = false, told = { text: '', at: 0 }, obeyed = false;
  sounds(app);

  const keyOf = w => wireKey(w.from, { o: w.out, to: w.to, i: w.in });
  const plain = w => ({ from: w.from, out: w.out, to: w.to, in: w.in });
  const say = (text, kind = 'warn') => { ui.toast(text, { kind }); if (kind === 'warn') app.audio.play('ui:error'); };
  const placeOf = id => { const p = app.props.get(id); return p ? [p.x, p.y + 1, p.z] : undefined; };
  const guard = fn => async (...args) => { try { return await fn(...args); } catch (err) { say(err.message); return undefined; } };

  // ── what one can do with wires ──────────────────────────────────────────
  /** In build mode every change is a step of its history, so that taking back takes back this and not the wall from before. Elsewhere null. */
  const steps = () => { const build = app.tryUse('build'); return build?.active ? build.things : null; };
  /** The build module says itself why something was refused, so what follows returns false then. Without it a refusal is thrown. */
  const update = async (id, data, label) => { const things = steps(); return things ? !!(await things.update(id, { data }, { label })) : !!(await app.props.update(id, { data })); };

  /** Lays a wire. old: the one between the same two machines that it replaces, in the same moment. */
  async function link(w, old = null) {
    const d = { ...plain(w), ...(old && { oldOut: old.out, oldIn: old.in }) };
    if (steps()) {
      const { wires } = await net.request('logic.wire', { ...d, ask: true });            // the server checks, the history writes it down
      if (wires && !(await update(w.from, { wires }, old ? 'Changing a wire' : 'Laying a wire'))) return false;
    } else await net.request('logic.wire', d);
    view.now();
    view.cables.flash(keyOf(w));
    app.audio.play('logic:clunk', { at: placeOf(w.to) });
    bus.emit('logic:wired', {});
    return true;
  }
  async function unlink(w) {
    if (steps()) {
      const { wires } = await net.request('logic.unwire', { ...plain(w), ask: true });
      if (!(await update(w.from, { wires }, 'Cutting a wire'))) return false;
    } else await net.request('logic.unwire', plain(w));
    view.now();
    return true;
  }

  const act = {
    grab(id, port) { const m = view.machineOf(id); if (!m) return; choose(null); view.grab(m, port); app.audio.play('logic:pull', { at: placeOf(id) }); },
    /** Another port for the same two machines. If it is refused the old wire is still there. */
    rewire: async (old, next) => keyOf(old) === keyOf(next) || link(next, old),
    cut: guard(async w => { if (await unlink(w)) app.audio.play('logic:snip', { at: placeOf(w.from) }); }),
    tryPort: guard(async (id, port) => { app.audio.play('relay:click', { at: placeOf(id) }); await net.request('logic.try', { id, port }); }),
    /** A setting. False when it was refused and the player knows why already. */
    set: (id, key, value) => update(id, { [key]: value }, 'Setting a machine'),
    async remove(id) {
      const at = placeOf(id), things = steps();
      if (things) return things.remove([id], { label: 'Taking a machine away' });
      await app.props.remove([id]);
      app.audio.play('break:metal', { at });
      return true;
    },
  };

  /** The second click: the best pair of ports at once, and a small choice when there are others. */
  const connect = guard(async second => {
    const { source } = view, first = source.machine, list = pairs(first.def, second.def, source.port);
    if (!list.length) { say(misfit(first.def, second.def)); return; }
    const options = list.map(p => {
      const [a, b] = p.flip ? [second, first] : [first, second];
      return { from: a.id, out: p.o, to: b.id, in: p.i, kind: p.kind, tells: labelOf(a.def.outs, p.o), does: labelOf(b.def.ins, p.i) };
    });
    brief(options).forEach((text, i) => { options[i].text = text; });
    const next = options.find(w => !view.wires.has(keyOf(w)));
    if (!next) { say('These two are connected in every way there is.', 'info'); view.release(); return; }
    if (sending) return;
    const lamp = view.machineOf(next.to), fresh = !!lamp?.def.lamp && !lamp.wired;
    sending = true;
    try { if (!(await link(next))) return; } finally { sending = false; }
    view.release();
    if (fresh && !obeyed) dimmed(next.to);
    if (options.length > 1) choose({ title: `${nameOf(first.prop, first.def)} and ${nameOf(second.prop, second.def)}`, options, made: next });
  });

  /** A lamp that shone a moment ago goes out when it gets its first wire. Told once, so that nobody thinks it is broken. */
  function dimmed(id) {
    setTimeout(() => {
      const prop = app.props.get(id), def = prop && tools.gadgets.def(prop.type);
      if (obeyed || !def?.lamp || !tools.gadgets.stateOf(id).off) return;
      obeyed = true;
      say(`The ${def.title.toLowerCase()} listens to its wire now: dark until a signal comes.`, 'info');
    }, DIM_MS);
  }

  function choose(next) {
    if (!next && !choice) return;
    clearTimeout(choice?.timer);
    choice = next;
    if (choice) choice.timer = setTimeout(() => choose(null), CHOICE_MS);
    bar.render();
  }
  const pick = guard(async i => {
    const mine = choice, next = mine?.options[i];
    if (!next || sending) return;
    if (next !== mine.made) {
      if (view.wires.has(keyOf(next))) { say('That wire is there already.', 'info'); return; }
      sending = true;
      try { if (!(await act.rewire(mine.made, next))) return; } finally { sending = false; }
      mine.made = next;
    }
    if (choice === mine) choose(mine);                              // time to read it, and to change one's mind again
  });

  // ── what the keys do ────────────────────────────────────────────────────
  /** No press without an answer: why it did nothing, in one sentence. Whoever goes on pressing hears only the sound. */
  function nothing(text) {
    const t = performance.now();
    if (text === told.text && t - told.at < TELL_MS) { app.audio.play('ui:error'); return; }
    told = { text, at: t };
    say(text);
  }
  function click() {
    const m = view.machine, { source, thing } = view;
    if (!m && !source && choice) { choose(null); return; }
    if (!m) { nothing(source ? portless(thing && app.reg.props.get(thing.type)) : view.count ? 'Look at a machine or a lamp first. A wire starts there.' : 'No machine stands here yet. Put one down first, a button for example.'); return; }
    choose(null);
    if (!source && !m.def.outs.length && !m.def.ins.length) nothing(`The ${m.def.title.toLowerCase()} works by itself, without wires.`);
    else if (!source) act.grab(m.id); else if (source.id === m.id) release(); else connect(m);
  }
  function release() { if (!view.source) return false; view.release(); app.audio.play('logic:pull', { rate: 0.8 }); return true; }
  function cut() { if (view.wire) act.cut(view.wire); else nothing('Look at a wire to cut it.'); }
  function tryIt() {
    const { machine: m, wire: w } = view, port = m && tryPort(m.def);
    if (w) act.tryPort(w.from, w.out); else if (port) act.tryPort(m.id, port.id); else nothing(m ? `The ${m.def.title.toLowerCase()} has nothing to try.` : 'Look at a machine or a wire to try it.');
  }
  function inspect() { const id = view.machine?.id ?? view.wire?.from; if (id) { choose(null); view.release(); inspector.open(id); } }

  // ── coming and going ────────────────────────────────────────────────────
  const watch = on => net.request('logic.watch', { on }).catch(err => { if (on && view.on) app.log.warn('The wires do not light up', err); });

  function open(where) {
    if (view.on) return;
    host = where;
    view.open();
    watch(true);
    app.audio.play('logic:pull', { rate: 1.3 });
    bar.render();
  }
  function close() {
    if (!view.on) return;
    choose(null);
    view.close();
    inspector.close();
    if (net.online) watch(false);
    bar.render();
  }
  function whyNot() {
    const world = app.store.get('world');
    if (!world || world.system) return 'This place belongs to everybody. Machines and wires work in a world of your own.';
    return world.rules?.build === 'none' ? 'Building is switched off in this world, and so are its wires.' : 'Only the builders of this world can touch its wires. Ask the owner to let you build.';
  }
  function toggle() {
    const build = app.tryUse('build');
    if (view.on) { if (host === 'build') build?.stop(); else close(); return; }
    if (!app.player.can('build')) { say(whyNot()); return; }
    if (build?.active) { build.use(TOOL); return; }
    open('own');
    if (view.on && !view.count) shelf.open();           // nothing to connect yet: begin with something to put down
  }

  /** Everything out of the hands: what is carried, the build mode, the wires. */
  tools.away = () => { placer.stop(); app.tryUse('build')?.stop(); close(); };
  const view = tools.wiring = createView(app, tools, { changed() { bar.render(); bus.emit('logic:view', {}); } });
  const inspector = createInspector(app, tools, { view, act });
  const shelf = createShelf(app, tools, { carried(run, game) {
    if (view.on && game && host === 'own') close();                  // a whole game is put down to be played
    run();
  } });
  const bar = createBar(app, {
    get on() { return view.on; }, get view() { return view; }, get choice() { return choice; }, get own() { return host === 'own'; }, get carrying() { return placer.active; },
    click, release, cut, tryIt, inspect, shelf: () => shelf.open(), leave: close, pick,
  });

  const own = () => view.on && host === 'own' && !placer.active, group = 'Machines', free = () => view.on && (!placer.active || placer.inside) && !ui.anyOpen();       // inside the build mode Q is the shelf, and never "put it away"
  /** For the button in the bar of the build mode: while the wires are to be seen, Q is their shelf, also with a machine from it in the hands. */
  const ownShelf = placer.shelf = () => (view.on ? { title: 'Machines and games', text: 'Machines', icon: 'cable', action: 'logic.shelf', open: () => shelf.open() } : null);
  input.action('logic.wires', { label: 'Wires and machines', group, keys: ['KeyN'], pad: 'Left' }, { down: toggle });
  input.action('logic.connect', { label: 'Connect', group, keys: ['Mouse0'], pad: 'RT', when: own }, { down: click });
  input.action('logic.drop', { label: 'Let go of the wire, or cut it', group, keys: ['Mouse2'], pad: 'LT', when: own }, { down: () => { if (!release()) cut(); } });
  input.action('logic.try', { label: 'Try a machine', group, keys: ['KeyT'], pad: 'RB', when: own }, { down: tryIt });
  input.action('logic.cut', { label: 'Cut the wire', group, keys: ['KeyX'], when: own }, { down: cut });
  input.action('logic.shelf', { label: 'Machines and games', group, keys: ['KeyQ'], pad: 'Y', allowInUi: true, priority: 1, when: () => shelf.isOpen || free() }, { down: () => { if (shelf.isOpen) shelf.close(); else shelf.open(); } });
  input.action('logic.back', { label: 'Leave the wires', group, keys: [], pad: 'B', when: own }, { down: () => { if (!release()) close(); } });
  input.action('logic.other', { label: 'Other way to connect', group, keys: [], pad: 'LB', when: () => view.on && !!choice }, { down: () => pick((choice.options.indexOf(choice.made) + 1) % choice.options.length) });
  for (let i = 0; i < 9; i++) input.action(`logic.choice${i + 1}`, { label: `Way ${i + 1} to connect`, group, keys: [`Digit${i + 1}`], hidden: i > 0, when: () => view.on && !!choice?.options[i] }, { down: () => pick(i) });

  // E goes through the one prompt of the platform. It reaches farther than a hand, and it wins over "Press" on the same button.
  app.interact.add({
    id: 'logic.wiring', range: 6, priority: 50, run: inspect,
    label: () => { const m = view.machine ?? view.machineOf(view.wire?.from); return m ? `Settings: ${nameOf(m.prop, m.def)}` : 'Settings'; },
    at() {
      // Also while other ways are offered, though its sign is hidden then (wiring.css): otherwise the same key would suddenly play the game or press the button.
      if (!view.on || placer.active || view.source || !(view.machine || view.wire)) return null;
      if (!view.machine && app.ui.root.dataset.screen === 'small') return null;          // a wire says what it does under the crosshair, and a phone has no room for both
      const p = app.player, flat = Math.cos(p.pitch) * 0.6;
      spot[0] = p.x - Math.sin(p.yaw) * flat; spot[1] = p.y + EYE + Math.sin(p.pitch) * 0.6; spot[2] = p.z - Math.cos(p.yaw) * flat;
      return spot;
    },
  });

  const check = () => { if (view.on && !app.player.can('build')) { const why = whyNot(); if (host === 'build') app.tryUse('build')?.stop(); close(); say(why); } };
  bus.on('world:leave', close, { order: -5 });
  bus.on('world:enter', () => { check(); if (view.on) watch(true); });
  bus.on('world:update', check);
  bus.on('net:back', () => { if (view.on) watch(true); });
  bus.on('build:mode', ({ active }) => { if (active && host === 'own') close(); });
  // The wires stay in sight while a machine from their shelf is put down; with any other tool, or none, they go.
  bus.on('build:tool', ({ tool }) => { if (host === 'build' && tool?.id !== TOOL && tool?.id !== CARRY) close(); });
  bus.on('logic:lost', () => say('That machine has just been taken away.', 'info'));
  bus.on('prop:remove', ({ prop }) => { if (choice?.options.some(w => w.from === prop.id || w.to === prop.id)) choose(null); });

  tools.later(() => {
    app.tryUse('build')?.tool({
      id: TOOL, title: 'Wires', icon: 'cable', order: 110,
      enter() { if (host !== 'build') close(); open('build'); }, exit() { choose(null); release(); }, shelf: ownShelf,
      pointer({ button, down }) { if (!down) return; if (button === 'main') click(); else if (button === 'alt' && !release()) cut(); },
      key(name, down) {
        if (name !== 'tip' && name !== 'shape') return false;
        if (down) { if (name === 'tip') tryIt(); else cut(); }
        return true;
      },
      hud() {
        const ways = bar.entries(), { source, machine, wire } = view, deed = bar.deed(), list = [];
        if (ways) return [...ways, { keys: ['build.main'], text: 'Start a wire' }];
        // Only what would do something to what one looks at.
        if (deed) list.push({ keys: ['build.main'], text: deed }); else if (source || !(machine || wire)) list.push({ keys: [], text: SEEK, press: false });
        if (source) return [...list, { keys: ['build.alt'], text: 'Let go' }];
        if (wire || (machine && tryPort(machine.def))) list.push({ keys: ['build.tip'], text: 'Try it' });
        if (wire) list.push({ keys: ['build.shape'], text: 'Cut' });
        return [...list, { keys: ['logic.shelf'], text: 'Machines and games', press: 'logic.shelf' }];
      },
    });
  });
}
