// The card for whoever looks after this place: it comes once, in the moment the role begins, and says what it means.
// The server sends the news again with every visit until the card was closed, so a reload in the wrong moment loses nothing.
import { TELL } from '../shared/messages.js';

const LOOK_MS = 300;
const SETTLED_MS = 2500;                  // after an arrival: the city first, then the card
const TURN_MS = 700;                      // after a new password: the menu may still have its own question about the recovery code, and one card comes at a time
const STAND_S = 75;
const JUST_MS = 10000;                    // so long after that question its answer still counts
const WAVED = 'ql.accounts.host';         // whose card was closed without an answer in this visit. A visit ends with its tab, not with a new connection or a reload

export function createHost(a, desk) {
  const { app } = a, { ui } = app, { h, icon } = ui;
  let timer = 0, calmSince = 0, open = false, offering = false, wasThere = false;       // wasThere: the page "You" was open when the news came
  let notNow = -Infinity;                                             // when the menu got "Not now" for the recovery code

  const waved = () => { try { return sessionStorage.getItem(WAVED) === app.store.get('me')?.id; } catch { return false; } };
  const wave = () => { try { sessionStorage.setItem(WAVED, app.store.get('me').id); } catch { /* then it comes back sooner */ } };

  /** Somebody who has just typed a password reads it next, over the panel they are in, but not over a page they went on to: there they print the code. Whoever arrives has a quiet moment first. */
  function busy(now) {
    if (app.store.get('mode') !== 'play' || ui.root.classList.contains('has-banner')) return true;
    return now ? !!ui.root.querySelector('.dialog') || (a.panel.isOpen && !wasThere) : a.note.stands || a.note.engaged() || a.badges.coming();
  }
  function wait(now) {
    clearTimeout(timer);
    const t = performance.now();
    if (busy(now)) calmSince = 0; else calmSince ||= t;
    if (!calmSince || t - calmSince < (now ? TURN_MS : SETTLED_MS)) timer = setTimeout(wait, LOOK_MS, now); else if (now || !offer()) show(now);
  }

  /** Whoever comes back is doing something else by now: nothing opens over that, a small card offers it. False where there is no lane for cards. */
  const offer = () => offering = a.note.show({
    id: 'accounts.host', icon: 'concierge-bell', title: 'You look after this place now', text: 'What you can do here, and what to do first.', yes: 'Read it', no: 'Later', seconds: STAND_S,
    onYes() { offering = false; show(true); }, onNo() { offering = false; wave(); }, onGone() { offering = false; wave(); }, onAside() { offering = false; calmSince = 0; wait(false); },
  });

  const line = (sign, text) => h('li', null, icon(sign, 20), h('span', null, text));
  async function show(now) {
    if (open) return;
    open = true;
    const printed = await app.http.get('/api/account').then(info => info.hasRecovery, () => false);
    if (busy(now)) { open = false; calmSince = 0; wait(now); return; }       // something else came while the server was answering
    const print = printed ? null : { id: 'print', label: 'Print a recovery code', primary: performance.now() - notNow > JUST_MS };
    let body;
    const asked = ui.dialog({
      title: 'You look after this place now',
      body: body = h('div', null,
        h('p', null, 'Yours is the first name with a password on the computer this place runs on.'),
        h('ul.accounts-host', null,
          print && line('ticket', 'If you forget your password, nobody can send it to you, and nobody looks after this place until you are back in. A recovery code on paper lets you in without it.'),
          line('concierge-bell', 'Reports from players arrive at the Front desk, in the menu. There you can warn, mute or send somebody out.'),
          line('users', 'You can make others moderators there. They have to give their name a password first. Make at least one: nobody is ever shown a report about themselves, not even you.'),
          line('globe', 'You may change every world here, the city too. Be gentle with what others have built.'),
          line('id-card', 'It is no secret: your card says "Runs this place".'))),
      actions: [{ id: 'desk', label: 'Front desk' }, { id: 'ok', label: 'All right', primary: !print?.primary }, print].filter(Boolean),
    });
    for (let el = body; el; el = el.parentElement) el.scrollTop = 0;       // on a small screen the button with the focus would pull the title out of sight
    const answer = await asked;
    open = false;
    if (!answer) { wave(); return; }                           // closed without an answer, perhaps by a key meant for the menu: it comes again with the next visit
    app.net.request('accounts.host').catch(err => app.log.debug('the card will come once more:', err.message));
    if (answer.action === 'desk') desk.open();
    if (answer.action === 'print') a.panel.open('account', { now: true });
  }

  app.bus.on('dialog:close', ({ action }) => { if (action === 'later') notNow = performance.now(); });
  app.net.on(TELL.host, ({ now }) => { if (!open && !offering && (now || !waved())) { calmSince = 0; wasThere = a.panel.isOpen; wait(now); } });
}
