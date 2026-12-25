// The announcement that the lights go off, for a moment or for tonight, with the seconds that are left. Everybody sees it. Owner: the lead.
import { MSG } from '../shared/ids.js';

const HERE = /^(127\.0\.0\.1|localhost|\[::1\])$/;       // this browser runs on the computer of the server: closed doors do not concern it
const ASK_MS = 1000;                    // so often a browser asks whether the server knows it after everything went back

export function createClosing({ app }) {
  const { ui } = app, { h } = ui;
  let told = false, at = null, back = null, out = false, shut = false, final = false, over = false, timer = 0, part = null, seconds = null, why = null, rest = null, last = null;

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
  function end() { clearInterval(timer); part?.remove(); part = null; at = last = back = null; out = final = false; }

  /** The last page of somebody whom the copy does not know. to: the moment of the copy, in words. */
  function tooNew(to) {
    if (told) return;
    told = true;
    app.net._stop();
    document.getElementById('ql-halt')?.remove();                                            // the kernel may have been quicker, but it only knows that nobody is signed in
    app._halt('EVERYTHING WENT BACK', `${to ? `This place is as it was on ${to} again.` : 'This place is as it was earlier.'} ${app.store.get('me')?.role === 'guest'
      ? 'You came later than that, so it does not know you yet. A name is enough to come in again.'
      : 'You signed in later than that. Is your account older? Then sign in with your password. If it is not, create it once more.'}`, 'Back to the title', () => location.assign(location.pathname));
  }
  /**
   * A copy does not know anybody who came after it was made. The kernel would knock for them for a while and promise that they come back by themselves,
   * so after an announcement this asks as soon as the server answers again, and says what happened.
   */
  async function stillKnown(to) {
    while (!app.net.online) {
      await new Promise(done => setTimeout(done, ASK_MS));
      if (app.net.online) return;
      let boot;
      try { boot = await app.http.get('/api/boot'); } catch { continue; }                    // the server is still away
      if (!boot?.me) tooNew(to);
      return;
    }
  }
  // Without an announcement: the window at the server offered a copy after three crashes, or this page was asleep when it was said.
  app.net.on('kicked', d => { if (d.ended && d.back) tooNew(d.back.to); });

  app.net.on(MSG.closing, d => {
    if (d.at === null) {
      if (at !== null) ui.toast('It was called off. The server keeps running.', { kind: 'good', icon: 'lamp' });
      end();
      return;
    }
    at = d.at;
    back = d.back ? { to: d.to ?? '' } : null;
    out = d.shut && !HERE.test(location.hostname);
    final = !!d.over;
    last = null;
    const words = d.back ? 'Whatever was made after that will be gone. Whoever came later signs up again.'
      : d.over ? 'Everything is saved. Come back when it is opened again.'
      : out ? 'Everything is saved. You can play from this device again when the doors are open.'
        : 'Everything is saved. Stay here, you come back to the same spot.';
    // The line at the top lies under an open panel. Whoever reads the atlas or a letter should not be surprised by the dark.
    if (ui.anyOpen()) ui.toast(`${d.why} ${words}`, { kind: 'warn', icon: 'lamp', ms: 9000 });
    part ??= ui.hud({ id: 'ops.closing', slot: 'top', order: -90, mount });
    why.textContent = d.why;
    rest.textContent = words;
    clearInterval(timer);
    timer = setInterval(draw, 200);
    draw();
  });
  // Once the line is gone the kernel says so itself, and after it is back the announcement is over.
  app.bus.on('net:lost', () => { const went = back; shut = out; over = final; end(); if (went) stillKnown(went.to); });
  app.bus.on('net:back', () => { shut = over = false; });
  return {
    get at() { return at; },
    /** The line is gone because the doors were closed for this device. The sign of the line asks, or it would promise that one comes back soon. */
    get shut() { return shut; },
    /** The line is gone because the place was closed for tonight, as announced. */
    get over() { return over; },
  };
}
