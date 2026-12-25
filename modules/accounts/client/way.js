// The question about the way back, once for everybody: a password for a guest who has made a world, a recovery code for an account. The server decides
// who is due (server/way.js), this part waits for a quiet moment and shows it. "Later" is a full answer: it is not asked again.
import { TELL } from '../shared/messages.js';

const LOOK_MS = 400;
const CALM_MS = 12000;                    // nothing on the screen and nothing going on for so long: whatever was just celebrated is over
const ARRIVED_MS = 60000;                 // nobody is asked at the door
const STILL_MS = 2500;                    // whoever only stops for a moment on the way is not asked in the middle of a step
const READ_MS = 2000;                    // closed sooner than this it was a key meant for something else, and it comes again another time

const WORDS = {
  password: (me, world) => ({
    title: `Keep the name ${me.name}?`,
    body: `${world} belongs to ${me.name}, and only this browser knows who ${me.name} is. With a password you find both again from anywhere.`,
    yes: 'Add a password',
  }),
  code: me => ({
    title: `A way back for ${me.name}`,
    body: 'Nobody can send you a forgotten password. A recovery code on paper lets you in without it.',
    yes: 'Print a recovery code',
  }),
};

export function createWay(a) {
  const { app } = a, { ui } = app, began = performance.now();
  let due = null, timer = 0, calmSince = 0, stillSince = 0, open = false, spot = '';
  let fresh = false;                      // in a world of one's own, and nothing has been built since one came: whoever stands still there looks at it, and that may be the end of the Hunt
  let kept = false;                       // the name has just got its password, and the next question is the one of the menu about the code

  const guest = () => app.store.get('me')?.guest !== false;
  const settle = kind => app.net.request('accounts.way', { kind }).catch(err => app.log.debug('the question about the way back will come once more:', err.message));

  function busy() {
    const { x, y, z, yaw, pitch } = app.player, here = [x, y, z, yaw, pitch].map(n => n.toFixed(1)).join(), now = performance.now();
    if (here !== spot || app.input._typing()) stillSince = now;
    spot = here;
    if (fresh || app.store.get('mode') !== 'play' || a.badges.badMoment() || a.badges.coming() || ui.root.matches('.has-banner, .worlds-igniting') || ui.root.querySelector('.toast, .shell-slip')) { calmSince = 0; return true; }
    calmSince ||= now;
    return now - stillSince < STILL_MS || now - calmSince < CALM_MS || now - began < ARRIVED_MS;
  }
  function wait() {
    clearTimeout(timer);
    if (!due || open) return;
    if (due.kind === 'password' && !guest()) { due = null; return; }        // the name got its password meanwhile
    if (busy() || (due.kind === 'code' && guest())) timer = setTimeout(wait, LOOK_MS); else show();
  }

  async function show() {
    const { kind, world } = due, w = WORDS[kind](app.store.get('me'), world), since = performance.now();
    open = true;
    const answer = await ui.dialog({ title: w.title, body: w.body, actions: [{ id: 'not-now', label: 'Later' }, { id: 'go', label: w.yes, primary: true }] });
    open = false;
    due = null;
    if (!answer && performance.now() - since < READ_MS) return;
    settle(kind);
    if (answer?.action === 'go') a.panel.open('account', { now: true });
    else ui.toast('It waits for you in the menu, under You and your account, Sign-in.');
  }

  app.bus.on('world:enter', ({ world }) => { const me = app.store.get('me')?.id; fresh = !!me && world?.ownerId === me; });
  app.bus.on('build:edit', () => { fresh = false; });
  app.net.on(TELL.way, news => { if (!open) { due = news; calmSince = 0; wait(); } });
  // The menu asks the same right after a new password, and so does the page "Sign-in". Once is enough. Other questions have a button "later" as well,
  // so only the first one after the password counts; "print" is said nowhere else than here and on the card of the host.
  const guestId = () => (app.store.get('me')?.guest ? app.store.get('me').id : null);       // signing in as somebody else is no new password
  let before = guestId();
  app.store.on('me', me => { if (before && me?.id === before && !me.guest) kept = true; before = guestId(); });
  app.bus.on('dialog:close', ({ action }) => {
    if (!guest() && (action === 'print' || (kept && action === 'later'))) asked();
    kept = false;
  });

  /** The question about the code was put somewhere else. */
  function asked() {
    if (due?.kind === 'code') due = null;
    settle('code');
  }
  return { asked };
}
