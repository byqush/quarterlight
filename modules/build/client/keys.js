// Every key of the build mode in one place. Tools never register keys: they are told by name through tool.key(name, down).
//
// Names: turn, turnBack, tip, shape, shapeBack, copy, cut, paste, all, remove, up, down, left, right, further, closer, extra.

const BUILDING = [
  // name, label, keys, pad
  ['turn', 'Turn', ['KeyR'], 'Right'], ['turnBack', 'Turn the other way', ['Shift+KeyR']], ['tip', 'Upside down', ['KeyT']],
  ['shape', 'Next shape', ['KeyX'], 'Left'], ['shapeBack', 'Previous shape', ['Shift+KeyX']], ['extra', 'Other way of this tool', ['KeyG']],
  ['copy', 'Copy', ['Ctrl+KeyC']], ['cut', 'Cut', ['Ctrl+KeyX']], ['paste', 'Paste', ['Ctrl+KeyV']], ['all', 'Let go of the selection', ['Ctrl+KeyD']], ['remove', 'Remove', ['Delete', 'Backspace']],
  ['left', 'Move left', ['ArrowLeft']], ['right', 'Move right', ['ArrowRight']], ['further', 'Move away', ['ArrowUp']], ['closer', 'Move closer', ['ArrowDown']],
  ['up', 'Move up', ['PageUp']], ['down', 'Move down', ['PageDown']],
];

export function bindKeys(app, core) {
  const { input } = app, group = 'Building', when = () => core.active;
  const mods = e => ({ shift: !!e?.shiftKey, ctrl: !!(e?.ctrlKey || e?.metaKey), alt: !!e?.altKey, cancelled: e?.type === 'released' });

  input.action('build.toggle', { label: 'Build', group, keys: ['KeyB'], pad: 'RS' }, { down: () => core.toggle() });

  for (const [button, label, keys, pad] of [['main', 'Place', ['Mouse0'], 'RT'], ['alt', 'Take away', ['Mouse2'], 'LT'], ['pick', 'Pick up what you look at', ['Mouse1'], 'Y']]) {
    input.action(`build.${button}`, { label, group, keys, pad, when }, {
      down: e => core.pointer({ button, down: true, ...mods(e) }), up: e => core.pointer({ button, down: false, ...mods(e) }),
    });
  }
  input.action('build.next', { label: 'Next in the bar', group, keys: ['WheelDown'], pad: 'RB', when }, { down: e => core.wheel(1, mods(e)) });
  input.action('build.prev', { label: 'Previous in the bar', group, keys: ['WheelUp'], pad: 'LB', when }, { down: e => core.wheel(-1, mods(e)) });
  for (let i = 0; i < 9; i++) input.action(`build.slot${i + 1}`, { label: `Slot ${i + 1}`, group, keys: [`Digit${i + 1}`], when, hidden: i > 0 }, { down: () => core.setSlot(i) });

  input.action('build.tool', { label: 'Next tool', group, keys: ['KeyZ'], when }, { down: () => core.nextTool(1) });
  input.action('build.toolBack', { label: 'Previous tool', group, keys: ['Shift+KeyZ'], when }, { down: () => core.nextTool(-1) });
  // Q opens the shelf: that key belongs to the panel, because it also has to close it. Its action is called 'panel.build.shelf'.
  input.action('build.undo', { label: 'Take back', group, keys: ['Ctrl+KeyZ', 'KeyU'], when }, { down: () => core.history.undo() });
  input.action('build.redo', { label: 'Bring back', group, keys: ['Ctrl+KeyY', 'Ctrl+Shift+KeyZ', 'Shift+KeyU'], when }, { down: () => core.history.redo() });

  // The arrows also walk. They belong to a tool only while it says that it needs them (tool.arrows()).
  const ARROWS = new Set(['left', 'right', 'further', 'closer']);
  for (const [name, label, keys, pad] of BUILDING) {
    const mine = ARROWS.has(name) ? () => core.active && core.tool()?.arrows?.() === true : when;
    input.action(`build.${name}`, { label, group, keys, pad, when: mine, hidden: ARROWS.has(name) }, { down: () => core.key(name, true), up: () => core.key(name, false) });
  }
}
