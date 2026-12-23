// The build mode itself: on or off, which tool is in the hand, what lies in the nine slots, and one frame that serves every tool.
// The parts of the module meet only here. They tell each other news on app.bus:
//   build:mode { active }        build:tool { tool, old }     build:tools {}            the list of tools changed
//   build:slots { slot }         build:style {}               shape, turn or tip changed
//   build:selection { box }      build:history {}             build:shelf {}            somebody wants to see the shelf
//   build:refused { why }        build:edit { entry, cells, quiet, label }              build:thing { entry, step }
import { ORDER } from '../../../shared/constants.js';
import { SHAPE_NAMES } from '../../../shared/cells.js';
import { FIRST_SLOTS } from '../shared/ids.js';
import { orient } from '../shared/orient.js';
import { createAim } from './aim.js';
import { createEdit } from './edit.js';
import { createFrames } from './frames.js';
import { createHandles } from './handles.js';

const HOOKS = ['enter', 'exit', 'frame', 'pointer', 'wheel', 'key', 'hud', 'arrows'];
const nothing = { push() {}, undo() {}, redo() {}, clear() {}, get undos() { return 0; }, get redos() { return 0; } };

export function createCore(app) {
  const { bus, store, reg } = app, tools = [], held = new Map();
  let active = false, tool = null, wanted = null, slot = 0, shape = 0, turn = 0, tip = false, selection = null;
  const known = s => s && (s[0] === 'prop' ? reg.props : reg.blocks).has(s[1]);
  const slots = Array.from({ length: 9 }, (_, i) => (known(FIRST_SLOTS[i]) ? { kind: FIRST_SLOTS[i][0], id: FIRST_SLOTS[i][1] } : null));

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
    frames: createFrames(app),
    aim: createAim(app),

    // ── on and off ────────────────────────────────────────────────────────
    /** A readable sentence that says why nobody can build here right now. */
    why() {
      const world = store.get('world');
      if (!world) return 'There is no ground under you yet.';
      if (world.rules?.build === 'none') return 'Building is switched off in this world.';
      if (world.system) return 'This place belongs to everybody, so nobody can change it. Build in a world of your own.';
      return 'Only its wrights can build in this world. Ask the owner to let you in.';
    },
    start() {
      if (active) return true;
      if (store.get('mode') !== 'play') return false;
      if (!app.player.can('build')) { bus.emit('build:refused', { why: core.why() }); return false; }
      active = true;
      store.set('mode', 'build');
      core.aim.update();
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
     * { id, title, icon, order, hidden?, takes?: 'block' | 'prop' | null,
     *   enter(data), exit(), frame(dt), pointer({ button: 'main' | 'alt' | 'pick', down, shift, ctrl, alt, cancelled }),
     *     (cancelled: the button came up only because a panel opened or the window lost the focus)
     *   wheel(step, { shift, ctrl, alt }) -> true when used, key(name, down) -> true when used, arrows() -> true while the arrow keys are needed,
     *   hud() -> [{ keys: [action id or plain text], text, press?: action id }] }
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
      if (next) {
        if (!next.hidden) wanted = next.id;
        const s = slots[slot];
        if (next.takes && s?.kind !== next.takes) { const i = slots.findIndex(q => q?.kind === next.takes); if (i >= 0) { slot = i; bus.emit('build:slots', { slot }); } }
        call(next, 'enter', data);
      }
      if (tool === next) bus.emit('build:tool', { tool, old });
      return true;
    },
    nextTool(step) {
      const list = visible(), i = list.indexOf(tool);
      if (list.length) core.setTool(list[(i + step + list.length) % list.length].id);
    },

    // ── the nine slots ────────────────────────────────────────────────────
    slots: () => slots.map(s => (s ? { ...s } : null)),
    get slot() { return slot; },
    setSlot(i) {
      slot = ((i % 9) + 9) % 9;
      const s = slots[slot];
      bus.emit('build:slots', { slot });
      if (active && s && tool?.takes !== s.kind && (tool?.takes || s.kind === 'prop')) core.setTool(s.kind === 'prop' ? 'things' : 'blocks');
    },
    /** entry: { kind: 'block' | 'prop', id } or null. Unknown ids are ignored. */
    putSlot(i, entry) {
      if (entry && !known([entry.kind, entry.id])) return false;
      slots[i] = entry ? { kind: entry.kind, id: entry.id } : null;
      if (i === slot) core.setSlot(i); else bus.emit('build:slots', { slot });
      return true;
    },
    /** What is in the hand: { kind, id, def } or null when the slot is empty. */
    selected() {
      const s = slots[slot], def = s && (s.kind === 'prop' ? reg.props : reg.blocks).get(s.id);
      return def ? { kind: s.kind, id: s.id, def } : null;
    },
    /** The block in the hand, or the first one of the bar while a thing is in the hand. Null when the bar holds no block at all. */
    block() {
      const s = slots[slot]?.kind === 'block' ? slots[slot] : slots.find(q => q?.kind === 'block');
      return s ? reg.blocks.get(s.id) : null;
    },

    // ── how blocks are put down ───────────────────────────────────────────
    get shape() { return shape; },
    get turn() { return turn; },
    get tip() { return tip; },
    shapeName: () => SHAPE_NAMES[shape],
    setStyle(next) {
      if (next.shape !== undefined) shape = ((next.shape % 8) + 8) % 8;
      if (next.turn !== undefined) turn = next.turn & 3;
      if (next.tip !== undefined) tip = next.tip === true;
      bus.emit('build:style', {});
    },
    /** The cell that a click would place now, turned towards the player. 0 without a block. */
    cell() {
      const def = core.block(), { aim } = core;
      return def ? orient(def.num, shape, { look: aim.dir, normal: aim.kind === 'air' ? null : aim.normal, height: aim.height, turn, tip, def }) : 0;
    },

    // ── shared by several tools ───────────────────────────────────────────
    /** The box that copy, fill and blueprints work on, or null. */
    get selection() { return selection; },
    select(box) { selection = box ? { min: [...box.min], max: [...box.max] } : null; bus.emit('build:selection', { box: selection }); },
    /** What was copied last: a clip of shared/clip.js. */
    clip: null,
    /** The box somebody is drawing right now. Friends see it. Set it while dragging, null afterwards. */
    work: null,
    /** Set by the selection part while mirrors stand: (cells) -> cells with their reflections. */
    symmetry: null,
    /** Set by the company part. push(entry), undo(), redo(), clear(), undos, redos. */
    history: nothing,
    /** Set by the blueprints part: what the service "build" offers as blueprints. */
    blueprints: null,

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
      if (name === 'turn' || name === 'turnBack') core.setStyle({ turn: turn + (name === 'turn' ? 1 : 3) });
      else if (name === 'tip') core.setStyle({ tip: !tip });
      else if (name === 'shape' || name === 'shapeBack') core.setStyle({ shape: shape + (name === 'shape' ? 1 : 7) });
      else if (name === 'all' && selection) core.select(null);
    },
  };
  const visible = () => tools.filter(t => !t.hidden);

  core.handles = createHandles(app, core.aim);
  Object.assign(core, { editor: createEdit(app, core) });
  core.edit = core.editor.edit;
  core.things = core.editor.things;

  app.engine.onUpdate(dt => {
    if (!active) return;
    if (!app.player.can('build')) { const why = core.why(); core.stop(); app.ui.toast(why, { kind: 'warn' }); return; }     // the owner changed the rules
    core.aim.update();
    core.handles.update();
    call(tool, 'frame', dt);
    core.frames.update();
  }, ORDER.CAMERA + 10);

  bus.on('world:leave', () => { core.stop(); selection = null; core.frames.clear(); core.frames.update(); }, { order: -10 });
  return core;
}
