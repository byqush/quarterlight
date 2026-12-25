// The build mode itself: on or off, which tool is in the hand, what lies in the nine slots, and one frame that serves every tool.
// The parts of the module meet only here. They tell each other news on app.bus:
//   build:mode { active }        build:tool { tool, old }     build:tools {}            the list of tools changed
//   build:slots { slot }         build:style {}               shape, turn or tip changed
//   build:selection { box }      build:history {}             build:shelf {}            somebody wants to see the shelf
//   build:way { way }            what a finger does, see client/thumbs
//   build:refused { why }        build:edit { entry, cells, quiet, label }              build:thing { entry, step }
import { ORDER } from '../../../shared/constants.js';
import { SHAPE_NAMES } from '../../../shared/cells.js';
import { FIRST_SLOTS } from '../shared/ids.js';
import { orient } from '../shared/orient.js';
import { isSize } from './place/signs.js';
import { createAim } from './aim.js';
import { createEdit } from './edit.js';
import { createFrames } from './frames.js';
import { createHandles } from './handles.js';
import { createLine } from './line.js';

const HOOKS = ['enter', 'exit', 'frame', 'pointer', 'wheel', 'key', 'hud', 'arrows', 'keeps', 'press', 'doing'];         // and glass, an object: what fingers do with it, see client/thumbs/index.js
const nothing = { push() {}, undo() {}, redo() {}, clear() {}, get undos() { return 0; }, get redos() { return 0; } };

export function createCore(app) {
  const { bus, store, reg } = app, tools = [], held = new Map();
  let way = 'main', active = false, tool = null, wanted = null, slot = 0, selection = null;
  const known = s => s && (s[0] === 'prop' ? reg.props : reg.blocks).has(s[1]);
  const slots = Array.from({ length: 9 }, (_, i) => (known(FIRST_SLOTS[i]) ? { kind: FIRST_SLOTS[i][0], id: FIRST_SLOTS[i][1] } : null));
  // Every slot remembers its own shape, turn and tip: stairs in one slot, a full block in the next, and going from one to the other asks for nothing.
  const styles = slots.map(() => ({ shape: 0, turn: 0, tip: false }));
  // What another module has put into the bar for this visit, take(). slot -> what the player had there, with its shape: that comes back at the end of the visit.
  const lent = new Map();
  const twice = { slot: -1, tool: null };                          // the last number that was pressed, and what was in the hand then
  /** The slot whose block a click would place: the one in the hand, or the first block of the bar while a thing is in the hand. */
  const blockSlot = () => { if (slots[slot]?.kind === 'block') return slot; const i = slots.findIndex(q => q?.kind === 'block'); return i < 0 ? slot : i; };
  function restyle(s, next) {
    if (Number.isInteger(next?.shape)) s.shape = ((next.shape % 8) + 8) % 8;
    if (Number.isInteger(next?.turn)) s.turn = next.turn & 3;
    if (typeof next?.tip === 'boolean') s.tip = next.tip;
  }

  function lend(i, id) {
    if (!lent.has(i)) lent.set(i, { entry: slots[i], style: { ...styles[i] } });
    slots[i] = { kind: 'block', id };
    Object.assign(styles[i], { shape: 0, turn: 0, tip: false });
  }
  function giveBack() {
    if (!lent.size) return;
    for (const [i, { entry, style }] of lent) { slots[i] = entry; Object.assign(styles[i], style); }
    lent.clear();
    bus.emit('build:slots', { slot });
    bus.emit('build:style', {});
  }

  /** The aim as the tool in the hand wants it. With fingers there is no crosshair: what is touched counts, and nothing while no finger is down. */
  function look() {
    const fingers = core.finger !== null && core.glass && !tool?.glass?.turns;
    core.aim.ray = fingers ? core.finger() : null;
    core.aim.idle = fingers && !core.aim.ray;
    return core.aim.update(tool?.through === true);
  }

  /** Calls one function of a tool. A tool that fails is put away and the player goes on with the others. */
  function call(t, name, ...args) {
    if (typeof t?.[name] !== 'function') return undefined;
    try { return t[name](...args); } catch (err) {
      app.log.error(`The build tool "${t.id}" failed in ${name}()`, err);
      if (name !== 'exit' && tool === t) { app.ui.toast(`${t.title} stopped working. Try it again.`, { kind: 'warn' }); core.setTool(tools.find(q => q !== t && !q.hidden)?.id ?? null); }
      return undefined;
    }
  }

  const core = {
    get active() { return active; },
    /** The tool that building begins with. */
    get wanted() { return wanted; },
    frames: createFrames(app),
    aim: createAim(app),

    // ── on and off ────────────────────────────────────────────────────────
    /** A readable sentence that says why nobody can build here right now. */
    why() {
      const world = store.get('world');
      if (!world) return 'The world is still loading. Try again in a moment.';
      if (world.system) return 'This place belongs to everybody, so nobody can change it.';
      if (world.rules?.build === 'none') return 'Building is switched off in this world.';
      return 'Only its builders can change this world. The owner can make you one of them.';
    },
    /** True, and the player has been told why, when nothing may be changed right now: no right to build, or no line to the server. */
    refuse: () => core.line.refuse(),
    /** Why a click did nothing, in one sentence. The part "place" shows it right under the crosshair. */
    say(text) { app.ui.toast(text, { kind: 'warn' }); app.audio.play('ui:error'); },
    start() {
      if (active) return true;
      if (store.get('mode') !== 'play') return false;
      if (!app.player.can('build')) { bus.emit('build:refused', { why: core.why() }); return false; }
      active = true;
      store.set('mode', 'build');
      look();
      bus.emit('build:mode', { active });
      core.setTool(wanted ?? visible()[0]?.id ?? null);
      return true;
    },
    stop() {
      if (!active) return;
      core.setTool(null);
      active = false;
      held.clear();
      core.handles.hide();
      core.work = null;
      core.frames.update();
      if (store.get('mode') === 'build') store.set('mode', 'play');
      bus.emit('build:mode', { active });
    },
    toggle() { if (active) core.stop(); else core.start(); },

    // ── tools ─────────────────────────────────────────────────────────────
    /** The tool in the hand, or null. */
    tool: () => tool,
    /** Every tool in the order of the bar. Those with hidden: true are reached from inside other tools only. */
    tools: () => tools.slice(),
    /**
     * { id, title, icon, order, hidden?, takes?: 'block' | 'prop' | null, through?: true: its crosshair looks through things without a solid part,
     *   enter(data), exit(), frame(dt), pointer({ button: 'main' | 'alt' | 'pick', down, shift, ctrl, alt, cancelled }),
     *     (cancelled: the button came up only because a panel opened or the window lost the focus)
     *   wheel(step, { shift, ctrl, alt }) -> true when used, key(name, down) -> true when used, arrows() -> true while the arrow keys are needed,
     *   hud() -> [{ keys: [action id or plain text], text, press?: action id }],
     *   keeps() -> true while another block in the hand must not put this tool away (only for tools without takes: they give way to Blocks otherwise),
     *   press(): its button in the bar was pressed, doing() -> what a hidden tool is called in the bar }
     * Returns a function that takes the tool away again.
     */
    addTool(def) {
      if (!def?.id || !def.title || !def.icon) throw new Error('A build tool needs id, title and icon.');
      if (tools.some(t => t.id === def.id)) throw new Error(`The build tool "${def.id}" already exists.`);
      for (const name of HOOKS) if (def[name] !== undefined && typeof def[name] !== 'function') throw new Error(`The build tool "${def.id}": ${name} has to be a function.`);
      def.order ??= 100;
      tools.push(def);
      tools.sort((a, b) => a.order - b.order);
      bus.emit('build:tools', {});
      return () => {
        const i = tools.indexOf(def);
        if (i < 0) return;
        if (tool === def) core.setTool(visible().find(t => t !== def)?.id ?? null);
        tools.splice(i, 1);
        bus.emit('build:tools', {});
      };
    },
    /** Takes a tool into the hand; data goes to its enter(). Starts building when needed. */
    setTool(id, data) {
      const next = id === null ? null : tools.find(t => t.id === id) ?? null;
      if (next && !active) { wanted = next.hidden ? wanted : id; if (!core.start()) return false; if (tool === next && data === undefined) return true; }
      if (next === tool && data === undefined) return true;
      const old = tool;
      if (old) { call(old, 'exit'); core.handles.hide(); core.work = null; }
      held.clear();
      tool = next;
      if (old !== next) core.setWay('main');
      if (next) {
        if (!next.hidden) wanted = next.id;
        look();
        const s = slots[slot];
        if (next.takes && s?.kind !== next.takes) { const i = slots.findIndex(q => q?.kind === next.takes); if (i >= 0) { slot = i; bus.emit('build:slots', { slot }); } }
        call(next, 'enter', data);
      }
      if (tool === next) bus.emit('build:tool', { tool, old });
      return true;
    },
    nextTool(step) {
      const list = visible(), i = list.indexOf(tool);
      if (!list.length) return;
      core.setTool(list[((i < 0 && step < 0 ? 0 : i) + step + list.length) % list.length].id);
    },
    /** The tool at a place of the bar, counted from 0. */
    toolAt(i) { const t = visible()[i]; if (t) core.setTool(t.id); },

    // ── the nine slots ────────────────────────────────────────────────────
    slots: () => slots.map(s => (s ? { ...s } : null)),
    get slot() { return slot; },
    setSlot(i) {
      slot = ((i % 9) + 9) % 9;
      const s = slots[slot];
      bus.emit('build:slots', { slot });
      // Who reaches for a block wants to place it. A tool that does nothing with blocks gives way, unless it says that it is in the middle of something.
      if (!active || !s || tool?.takes === s.kind) return;
      if (s.kind === 'prop' || tool?.takes || call(tool, 'keeps') !== true) core.setTool(s.kind === 'prop' ? 'things' : 'blocks');
    },
    /**
     * A number was pressed. Once: that slot, and a tool that works with blocks goes on with the new material. The same number a second time: the tool Blocks,
     * for whoever wants to place what they have just taken. Never in the middle of a drawing.
     */
    chooseSlot(i) {
      const again = twice.slot === i && twice.tool === tool && slot === i;
      core.setSlot(i);
      if (again && tool && tool.id !== 'blocks' && slots[slot]?.kind === 'block' && !core.work) core.setTool('blocks');
      twice.slot = i; twice.tool = tool;
    },
    /** entry: { kind: 'block' | 'prop', id } or null. Unknown ids are ignored. style: { shape, turn, tip }, what is left out stays as it was in this slot. */
    putSlot(i, entry, style = null) {
      if (entry && !known([entry.kind, entry.id])) return false;
      lent.delete(i);                                              // the player's own choice, so it stays
      slots[i] = entry ? { kind: entry.kind, id: entry.id } : null;
      if (style) { restyle(styles[i], style); bus.emit('build:style', {}); }
      if (i === slot) core.setSlot(i); else bus.emit('build:slots', { slot });
      return true;
    },
    /**
     * Puts a block into the hand for this visit only: into the slot named (0 to 8), else where the bar holds that block already, else into the current slot.
     * Takes the tool Blocks and starts building. When the visit ends, what the player had there is back, with its shape. False when nothing came of it.
     */
    take(id, { slot: named } = {}) {
      if (!reg.blocks.has(id)) { app.log.warn(`There is no block "${id}" to take`); return false; }
      const own = slots.findIndex(s => s?.kind === 'block' && s.id === id), to = Number.isInteger(named) && named >= 0 && named < 9 ? named : own >= 0 ? own : slot;
      if (!core.setTool('blocks')) return false;                      // no right to build: the player has been told
      if (slots[to]?.kind !== 'block' || slots[to].id !== id) lend(to, id);
      core.setSlot(to);
      bus.emit('build:style', {});
      return true;
    },
    /** What is on loan: [slot, id of the block], for the line and for F5. */
    loans: () => [...lent.keys()].map(i => [i, slots[i].id]),
    /** Is this slot on loan until the visit ends? */
    lent: i => lent.has(i),
    /** The bar as the player made it, without what is on loan: { slots, styles }. This is what is remembered. */
    own: () => ({ slots: slots.map((s, i) => { const e = lent.has(i) ? lent.get(i).entry : s; return e ? { ...e } : null; }), styles: styles.map((s, i) => ({ ...(lent.get(i)?.style ?? s) })) }),
    /** What is in the hand: { kind, id, def } or null when the slot is empty. */
    selected() {
      const s = slots[slot], def = s && (s.kind === 'prop' ? reg.props : reg.blocks).get(s.id);
      return def ? { kind: s.kind, id: s.id, def } : null;
    },
    /** The block in the hand, or the first one of the bar while a thing is in the hand. Null when the bar holds no block at all. */
    block() {
      const s = slots[blockSlot()];
      return s?.kind === 'block' ? reg.blocks.get(s.id) : null;
    },

    // ── how blocks are put down ───────────────────────────────────────────
    get shape() { return styles[blockSlot()].shape; },
    get turn() { return styles[blockSlot()].turn; },
    get tip() { return styles[blockSlot()].tip; },
    shapeName: () => SHAPE_NAMES[core.shape],
    shapeNameOf: i => SHAPE_NAMES[i],
    /** Shape, turn and tip of every slot, copies. */
    styles: () => styles.map(s => ({ ...s })),
    /** Changes the block in the hand, and only that slot. */
    setStyle(next) { restyle(styles[blockSlot()], next); bus.emit('build:style', {}); },
    /** The cell that a click would place now, turned towards the player. 0 without a block. over: where, when it is not simply the aim. */
    cell(over = core.aim) {
      const def = core.block(), { aim } = core;
      return def ? orient(def.num, core.shape, { look: aim.dir, normal: over.kind === 'air' ? null : over.normal, height: over.height, turn: core.turn, tip: core.tip, def }) : 0;
    },

    // ── fingers, see client/thumbs ────────────────────────────────────────
    /** Is this a phone in the hand? The kernel says 'keys' until somebody touches the picture; the shell knows it before. */
    get glass() { return app.input?.device === 'touch' || (app.input?.device === 'keys' && app.ui?.root?.dataset?.device === 'touch'); },
    /** Set by the part thumbs: () -> the ray of the finger that builds, or null. */
    finger: null,
    /** Set by the part thumbs as well: what the finger is doing, for the line above the buttons. */
    thumbs: null,
    /** What a finger does, chosen with the big switch: 'main', 'alt' or 'pick'. With mouse, keys and gamepad always 'main'. */
    get way() { return way; },
    setWay(next) { if (next === way) return; way = next; bus.emit('build:way', { way }); },
    /** Everything as if this ray were the crosshair, at once. shown: the tool brings its preview there too. */
    point(ray, shown = false) {
      core.aim.ray = ray; core.aim.idle = false;
      core.aim.update(tool?.through === true);
      core.handles.update();
      if (shown) call(tool, 'frame', 0);
    },

    // ── shared by several tools ───────────────────────────────────────────
    /** The box that copy, fill and blueprints work on, or null. */
    get selection() { return selection; },
    select(box) { selection = box ? { min: [...box.min], max: [...box.max] } : null; bus.emit('build:selection', { box: selection }); },
    /** What was copied last: a clip of shared/clip.js. */
    clip: null,
    /** The box somebody is drawing right now. Friends see it. Set it while dragging, null afterwards. */
    work: null,
    /** A list on the screen that a gamepad goes through while the game runs on: { step(by), pick(), close() }, or null. */
    menu: null,
    /** Takes what was copied last into the hand, whatever tool is there now. */
    paste() {
      if (core.clip) core.setTool('stamp', { clip: core.clip, title: 'Copy' });
      else app.ui.toast(`Nothing is copied yet. Select something and ${app.input.device === 'keys' ? `press ${app.input.glyph('build.copy')}` : 'choose "Copy"'}.`);
    },
    /** Set by the selection part while mirrors stand: (cells) -> cells with their reflections. */
    symmetry: null,
    /** Set by the company part. push(entry), undo(), redo(), clear(), undos, redos. */
    history: nothing,
    /** Set by the blueprints part: what the service "build" offers as blueprints. */
    blueprints: null,

    /** Is there something whose size can be changed right now? The tool says so in its hud(), as "Shift + Wheel". */
    sizes() { const list = active ? call(tool, 'hud') : null; return Array.isArray(list) && list.some(e => isSize(e.keys)); },

    // ── from the keys ─────────────────────────────────────────────────────
    pointer(e) {
      if (!active || !tool) return;
      if (e.down) {
        if (e.button === 'main' && core.handles.press(true)) { held.set('main', 'handle'); return; }
        held.set(e.button, tool);
        call(tool, 'pointer', e);
        return;
      }
      const who = held.get(e.button);
      held.delete(e.button);
      if (who === 'handle') { if (e.cancelled) core.handles.cancel(); else core.handles.press(false); } else if (who && who === tool) call(tool, 'pointer', e);     // a release belongs to the tool that saw the press
    },
    wheel(step, e) {
      if (!active) return;
      if (e.alt) { core.nextTool(step); return; }
      if (call(tool, 'wheel', step, e) !== true) core.setSlot(slot + step);
    },
    key(name, down) {
      if (!active || call(tool, 'key', name, down) === true || !down) return;
      if (name === 'turn' || name === 'turnBack') core.setStyle({ turn: core.turn + (name === 'turn' ? 1 : 3) });
      else if (name === 'tip') core.setStyle({ tip: !core.tip });
      else if (name === 'shape' || name === 'shapeBack') core.setStyle({ shape: core.shape + (name === 'shape' ? 1 : 7) });
      else if (name === 'all' && selection) core.select(null);
      else if (name === 'paste') core.paste();
    },
  };
  const visible = () => tools.filter(t => !t.hidden);

  core.line = createLine(app, core);
  core.handles = createHandles(app, core.aim);
  Object.assign(core, { editor: createEdit(app, core) });
  core.edit = core.editor.edit;
  core.things = core.editor.things;

  app.engine.onUpdate(dt => {
    if (!active) return;
    if (!app.player.can('build')) { const why = core.why(); core.stop(); app.ui.toast(why, { kind: 'warn' }); return; }     // the owner changed the rules
    look();
    core.handles.update();
    call(tool, 'frame', dt);
    core.frames.update();
  }, ORDER.CAMERA + 10);

  bus.on('world:leave', () => {
    core.line.leave({ active, tool: wanted, slot, selection, lent: core.loans() });
    core.stop();
    giveBack();
    selection = null;
    core.frames.clear();
    core.frames.update();
  }, { order: -10 });
  // The same world again after the line broke: building goes on where it was. Late, so that everybody else has got the world first.
  bus.on('world:enter', ({ world }) => {
    const was = core.line.enter(world);
    if (!was || !app.player.can('build')) return;
    for (const [i, id] of was.lent ?? []) if (Number.isInteger(i) && i >= 0 && i < 9 && reg.blocks.has(id)) lend(i, id);
    if (was.lent?.length) { bus.emit('build:slots', { slot }); bus.emit('build:style', {}); }
    if (!was.active) return;
    if (tools.some(t => t.id === was.tool && !t.hidden)) wanted = was.tool;
    if (Number.isInteger(was.slot) && was.slot !== slot) core.setSlot(was.slot);
    if (core.start() && was.selection) core.select(was.selection);
  }, { order: 10 });
  return core;
}
