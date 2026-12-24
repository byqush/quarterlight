// A faint stick at the lower left, where the left thumb will find the real one (client/kernel/player-touch.js). It goes for ever with the first
// walk, or as soon as the first steps say that this player has walked before.
const EVERY = 10;                 // frames between two looks

export function createStick(shell) {
  const { app, device, memory } = shell, { h } = app.ui;
  let el = null, off = null, frame = 0;

  const known = () => !!memory.get('stick') || !!shell.tour?.done.includes('walk');
  const wanted = () => device.kind === 'touch' && app.store.get('mode') === 'play' && !app.ui.anyOpen();

  function done() {
    memory.set('stick', true);
    el?.remove();
    el = null;
    off?.();
    off = null;
  }

  function tick() {
    if (frame++ % EVERY) return;
    if (known()) { done(); return; }
    const { move } = app.input;
    if (device.kind === 'touch' && (move.x || move.z)) { done(); return; }
    const on = wanted();
    if (on && !el) app.ui.root.prepend(el = h('div.shell-stick', { 'aria-hidden': 'true' }, h('i'), h('span', null, 'Walk')));
    if (el) el.hidden = !on;
  }

  return { start() { off = app.engine.onUpdate(tick, 720); } };
}
