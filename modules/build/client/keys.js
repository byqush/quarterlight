// Every key of the build mode in one place. Tools never register keys: they are told by name through tool.key(name, down).
//
// Names: turn, turnBack, tip, shape, shapeBack, copy, cut, paste, all, remove, up, down, left, right, further, closer, extra.

import { hands } from './hands.js';

const BUILDING = [
  // name, label, keys, pad
  ['turn', 'Turn', ['KeyR'], 'Right'], ['turnBack', 'Turn the other way', ['Shift+KeyR']], ['tip', 'Upside down', ['KeyT']],
  ['shape', 'Next shape', ['KeyX'], 'Left'], ['shapeBack', 'Previous shape', ['Shift+KeyX']], ['extra', 'Change what the tool does', ['KeyG']],
  ['copy', 'Copy', ['Ctrl+KeyC']], ['cut', 'Cut', ['Ctrl+KeyX']], ['paste', 'Paste', ['Ctrl+KeyV']], ['all', 'Unselect', ['Ctrl+KeyD']], ['remove', 'Take away what is selected', ['Delete', 'Backspace']],
  ['left', 'Move left', ['ArrowLeft']], ['right', 'Move right', ['ArrowRight']], ['further', 'Move away', ['ArrowUp']], ['closer', 'Move closer', ['ArrowDown']],
  ['up', 'Move up', ['PageUp']], ['down', 'Move down', ['PageDown']],
];

/** What the buttons of a gamepad do while LB is held: name, button. The bar shows them, see place/signs.js. The last two only while the tool has a size, core.sizes(). */
export const LAYER = [['shelf', 'Y'], ['tool', 'X'], ['undo', 'B'], ['redo', 'A'], ['extra', 'Up'], ['smaller', 'Left'], ['larger', 'Right']];
/**
 * The mouse without a mouse. Actions of their own, not a second key of the others: so the settings, the handbook and the signs of the bar can name them, and
 * place/signs.js shows these to whoever builds with the keyboard alone. name, label, keys: the second one lies between the numbers that turn the view.
 */
export const BARE = [
  ['main', 'Place without a mouse', ['BracketLeft', 'Numpad5']], ['alt', 'Take away without a mouse', ['BracketRight', 'Numpad0']], ['pick', 'Take one like it without a mouse', ['Backslash']],
  ['prev', 'Higher without a mouse', ['Equal', 'NumpadAdd']], ['next', 'Lower without a mouse', ['Minus', 'NumpadSubtract']],
];
const GROW_WAIT = 380, GROW_MS = 90;   // held longer than the first, the size goes on changing, once every so many ms
const TAP_MS = 400;                    // LB held longer than this was held to look at the signs, not to change the slot

export function bindKeys(app, core) {
  const { input } = app, group = 'Building', when = () => core.active;
  const mods = e => ({ shift: !!e?.shiftKey, ctrl: !!(e?.ctrlKey || e?.metaKey), alt: !!e?.altKey, cancelled: e?.type === 'released' });

  input.action('build.toggle', { label: 'Build', group, keys: ['KeyB'], pad: 'RS' }, { down: () => core.toggle() });

  // The kernel turns a tap into a click at the crosshair. Here a finger means the place it touches: client/thumbs/fingers.js.
  for (const [button, label, keys, pad] of [['main', 'Place', ['Mouse0'], 'RT'], ['alt', 'Take away', ['Mouse2'], 'LT'], ['pick', 'Take one like what you look at', ['Mouse1'], 'Y']]) {
    input.action(`build.${button}`, { label, group, keys, pad, when }, {
      down: e => { if (e?.pointerType === 'touch') return; if (e?.type === 'mousedown') hands.mouse(); core.pointer({ button, down: true, ...mods(e) }); }, up: e => core.pointer({ button, down: false, ...mods(e) }),
    });
  }
  for (const [name, label, keys] of BARE) {
    const turn = name === 'prev' ? -1 : name === 'next' ? 1 : 0;
    input.action(`build.bare.${name}`, { label, group, keys, when }, {
      down: e => { hands.keys(); if (turn) core.wheel(turn, mods(e)); else core.pointer({ button: name, down: true, ...mods(e) }); },
      up: e => { if (!turn) core.pointer({ button: name, down: false, ...mods(e) }); },
    });
  }
  input.action('build.next', { label: 'Next in the bar', group, keys: ['WheelDown'], pad: 'RB', when }, { down: e => { if (e?.type === 'wheel') hands.mouse(); core.wheel(1, mods(e)); } });
  // On a gamepad LB is two things: a tap goes back in the bar, and while it is held the four buttons mean something else (LAYER below).
  let layer = false, used = false, since = 0;
  input.action('build.prev', { label: 'Previous in the bar', group, keys: ['WheelUp'], pad: 'LB', when }, {
    down(e) { if (e?.type === 'pad') { layer = true; used = false; since = performance.now(); return; } if (e?.type === 'wheel') hands.mouse(); core.wheel(-1, mods(e)); },
    up(e) { if (layer && !used && e?.type !== 'released' && performance.now() - since < TAP_MS) core.wheel(-1, mods(e)); layer = false; },
  });
  for (let i = 0; i < 9; i++) input.action(`build.slot${i + 1}`, { label: `Slot ${i + 1}`, group, keys: [`Digit${i + 1}`], when, hidden: i > 0 }, { down: () => core.chooseSlot(i) });

  input.action('build.tool', { label: 'Next tool', group, keys: ['KeyZ'], when }, { down: () => core.nextTool(1) });
  input.action('build.toolBack', { label: 'Previous tool', group, keys: ['Shift+KeyZ'], when }, { down: () => core.nextTool(-1) });
  for (let i = 0; i < 9; i++) input.action(`build.tool${i + 1}`, { label: `Tool ${i + 1}`, group, keys: [`Alt+Digit${i + 1}`], when, hidden: i > 0 }, { down: () => core.toolAt(i) });
  // Q opens the shelf: that key belongs to the panel, because it also has to close it. Its action is called 'panel.build.shelf'.
  // Outside of building U opens a panel, whose key has a condition too. Priority, so that while building it is always the step back.
  const priority = 20;
  input.action('build.undo', { label: 'Take back', group, keys: ['Ctrl+KeyZ', 'KeyU'], when, priority }, { down: () => core.history.undo() });
  input.action('build.redo', { label: 'Bring back', group, keys: ['Ctrl+KeyY', 'Ctrl+Shift+KeyZ', 'Shift+KeyU'], when, priority }, { down: () => core.history.redo() });

  let growing = 0;
  /** One step of the size, and more of them while the button stays down. */
  function grow(step, wait = GROW_WAIT) {
    clearTimeout(growing);
    if (!core.active || !layer || !core.sizes()) return;
    core.wheel(step, { shift: true, ctrl: false, alt: false });
    growing = setTimeout(grow, wait, step, GROW_MS);
  }
  const DEEDS = { smaller: down => (down ? grow(1) : clearTimeout(growing)), larger: down => (down ? grow(-1) : clearTimeout(growing)), tool: () => core.nextTool(1), undo: () => core.history.undo(), redo: () => core.history.redo(), extra: down => core.key('extra', down), shelf: () => app.bus.emit('build:shelf', {}) };
  const LASTS = new Set(['extra', 'smaller', 'larger']);                      // these also want to know when the button comes up
  for (const [name, pad] of LAYER) {
    const sized = name === 'smaller' || name === 'larger';
    input.action(`build.pad.${name}`, { label: `Second meaning: ${name}`, group, keys: [], pad, hidden: true, priority: 50, when: () => core.active && layer && (!sized || core.sizes()) }, {
      down() { used = true; DEEDS[name](true); }, up() { if (LASTS.has(name)) DEEDS[name](false); },
    });
  }

  // A list of deeds beside the view, core.menu. RT does what A does: whoever builds has the finger there already.
  const MENU = { up: ['Up', () => core.menu.step(-1)], down: ['Down', () => core.menu.step(1)], pick: ['A', () => core.menu.pick()], pull: ['RT', () => core.menu.pick()], close: ['B', () => core.menu.close()] };
  for (const [name, [pad, run]] of Object.entries(MENU)) input.action(`build.menu.${name}`, { label: `List: ${name}`, group, keys: [], pad, hidden: true, priority: 50, when: () => core.active && !!core.menu && !layer }, { down: run });

  // The arrows also walk. They belong to a tool only while it says that it needs them (tool.arrows()).
  const ARROWS = new Set(['left', 'right', 'further', 'closer']);
  for (const [name, label, keys, pad] of BUILDING) {
    const mine = ARROWS.has(name) ? () => core.active && core.tool()?.arrows?.() === true : when;
    input.action(`build.${name}`, { label, group, keys, pad, when: mine, hidden: ARROWS.has(name) }, { down: () => { used = true; core.key(name, true); }, up: () => core.key(name, false) });
  }
}
