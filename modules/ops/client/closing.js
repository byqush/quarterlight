// The announcement that the lights go off for a moment, with the seconds that are left. Everybody sees it. Owner: the lead.
import { MSG } from '../shared/ids.js';

export function createClosing({ app }) {
  const { ui } = app, { h } = ui;
  let at = null, timer = 0, part = null, seconds = null, why = null, rest = null, last = null;

  function mount(el) {
    seconds = h('b.num');
    why = h('span');
    rest = h('small');
    el.append(h('div.ops-closing', { role: 'status' }, ui.icon('lamp', 20), h('div', null, why, rest), seconds));
  }
  function draw() {
    const left = Math.max(0, Math.ceil((at - app.net.now()) / 1000));
    if (left === last) return;
    last = left;
    seconds.textContent = left ? String(left) : '...';
  }
  function end() { clearInterval(timer); part?.remove(); part = null; at = last = null; }

  app.net.on(MSG.closing, d => {
    if (d.at === null) {
      if (at !== null) ui.toast('The lights stay on.', { kind: 'good', icon: 'lamp' });
      end();
      return;
    }
    at = d.at;
    last = null;
    // The line at the top lies under an open panel. Whoever reads the atlas or a letter should not be surprised by the dark.
    if (ui.anyOpen()) ui.toast(`${d.why} ${d.back ? 'What was made since then goes with it.' : 'Everything is saved.'}`, { kind: 'warn', icon: 'lamp', ms: 9000 });
    part ??= ui.hud({ id: 'ops.closing', slot: 'top', order: -90, mount });
    why.textContent = d.why;
    rest.textContent = d.back ? 'What was made since then goes with it. Whoever came later signs up again.' : 'Everything is saved. Stay here, you come back to the same spot.';
    clearInterval(timer);
    timer = setInterval(draw, 200);
    draw();
  });
  // Once the line is gone the kernel says so itself, and after it is back the announcement is over.
  app.bus.on('net:lost', end);
  return { get at() { return at; } };
}
