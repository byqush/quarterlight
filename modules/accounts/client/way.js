// The question about the way back, once for everybody: a password for a guest who has lit a world, a recovery code for an account, a password of one's own
// after somebody else has set one. The server decides who is due (server/way.js), this part waits for a quiet moment and shows one small card at the edge.
// It opens nothing by itself. "Later" is a full answer: it is not asked again. A card nobody has answered comes back once, another evening.
import { TELL } from '../shared/messages.js';

const LOOK_MS = 400;
const CALM_MS = 12000;                    // nothing on the screen and nothing going on for so long: whatever was just celebrated is over
const ARRIVED_MS = 60000;                 // nobody is asked at the door
const STILL_MS = 2500;                    // whoever only stops for a moment on the way is not asked in the middle of a step
const SLIP_MS = 2000;                     // "Later" sooner than this was a key meant for something else, and the card comes again another time
const STAND_MS = 75000, LEAST_MS = 20000; // how long the card can be read, all in all, and at least so long each time it comes

const WORDS = {
  password: (me, world) => ({
    icon: 'key-round', title: `Keep the name ${me.name}?`,
    text: `${world} belongs to ${me.name}, and only this browser knows who ${me.name} is. With a password you find both again from anywhere.`,
    yes: 'Add a password',
  }),
  code: me => ({
    icon: 'ticket', title: `A way back for ${me.name}`,
    text: 'Nobody can send you a forgotten password. A recovery code on paper lets you in without it.',
    yes: 'Print a recovery code',
  }),
  own: () => ({
    icon: 'key-round', title: 'A password of your own',
    text: 'The one you have now was made on the computer this place runs on. Choose one that only you know.',
    yes: 'Choose my own',
  }),
};
const WHERE = 'It waits for you in the menu, under You and your account, Sign-in.';

export function createWay(a) {
  const { app } = a, { ui } = app, began = performance.now();
  let due = null, timer = 0, calmSince = 0, stillSince = 0, stood = 0, spot = '';
  let fresh = false;                      // in a world of one's own, and nothing has been built since one came: whoever stands still there looks at it, and that may be the end of the Hunt
  let kept = false;                       // the name has just got its password, and the next question is the one of the menu about the code

  const guest = () => app.store.get('me')?.guest !== false;
  const settle = (kind, missed = false) => app.net.request('accounts.way', { kind, ...(missed && { missed }) }).catch(err => app.log.debug('the question about the way back will come once more:', err.message));

  function busy() {
    const { x, y, z, yaw, pitch } = app.player, here = [x, y, z, yaw, pitch].map(n => n.toFixed(1)).join(), now = performance.now();
    if (here !== spot || app.input._typing()) stillSince = now;
    spot = here;
    if (fresh || a.note.stands || a.note.engaged() || app.store.get('mode') !== 'play' || a.badges.badMoment() || a.badges.coming() || ui.root.matches('.has-banner') || ui.root.querySelector('.toast, .shell-slip')) { calmSince = 0; return true; }
    calmSince ||= now;
    return Boolean(app.interact.current()) || now - stillSince < STILL_MS || now - calmSince < CALM_MS || now - began < ARRIVED_MS;       // current: a thing to use is right there, and that comes first
  }
  function wait() {
    clearTimeout(timer);
    if (!due) return;
    if (due.kind === 'password' && !guest()) { due = null; return; }        // the name got its password meanwhile
    if (busy() || (due.kind !== 'password' && guest())) timer = setTimeout(wait, LOOK_MS); else show();
  }

  function show() {
    const { kind, world } = due, w = WORDS[kind](app.store.get('me'), world), since = performance.now(), gone = () => performance.now() - since;
    const over = () => { due = null; stood = 0; };
    const up = a.note.show({
      id: 'accounts.way', ...w, no: 'Later', seconds: Math.max(LEAST_MS, STAND_MS - stood) / 1000,
      onYes() { over(); settle(kind); a.panel.open('account', { now: kind }); },
      onNo() { over(); if (gone() < SLIP_MS) return; settle(kind); ui.toast(WHERE); },
      onGone() { over(); settle(kind, true); },
      onAside() { stood += gone(); calmSince = 0; wait(); },
    });
    if (up) return;
    over();                                                    // a server without the social module has no lane for cards
    settle(kind);
    ui.toast(`${w.text} ${WHERE}`);
  }

  app.bus.on('world:enter', ({ world }) => { const me = app.store.get('me')?.id; fresh = !!me && world?.ownerId === me; });
  app.bus.on('build:edit', () => { fresh = false; });
  app.net.on(TELL.way, news => { const stands = due && a.note.stands; due = stands ? due : news; if (!stands) { calmSince = 0; wait(); } });
  // The menu asks the same right after a new password, and so does the page "Sign-in". Once is enough. Other questions have a button "later" as well,
  // so only the first one after the password counts; "print" is said nowhere else than here and on the card of the host.
  const guestId = () => (app.store.get('me')?.guest ? app.store.get('me').id : null);       // signing in as somebody else is no new password
  let before = guestId();
  app.store.on('me', me => { if (before && me?.id === before && !me.guest) kept = true; before = guestId(); });
  app.bus.on('dialog:close', ({ action }) => {
    if (!guest() && (action === 'print' || (kept && action === 'later'))) asked('code');
    kept = false;
  });

  /** The question was put somewhere else, or is no question any more. */
  function asked(kind) {
    if (due?.kind === kind) due = null;
    settle(kind);
  }
  return { asked };
}
