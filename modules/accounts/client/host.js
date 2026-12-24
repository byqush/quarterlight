// The card for whoever looks after this place: it comes once, in the moment the role begins, and says what it means.
// The server sends the news again with every visit until the card was closed, so a reload in the wrong moment loses nothing.
import { TELL } from '../shared/messages.js';

const LOOK_MS = 300;
const SETTLED_MS = 2500;                  // after an arrival: the city first, then the card
const TURN_MS = 700;                      // after a new password: the menu may still have its own question about the recovery code, and one card comes at a time

export function createHost(a, desk) {
  const { app } = a, { ui } = app, { h, icon } = ui;
  let timer = 0, calmSince = 0, open = false, wasThere = false;       // wasThere: the page "You" was open when the news came

  /** Somebody who has just typed a password reads it next, over the panel they are in, but not over a page they went on to: there they print the code. Whoever arrives has a quiet moment first. */
  function busy(now) {
    if (app.store.get('mode') !== 'play' || ui.root.classList.contains('has-banner')) return true;
    return now ? !!ui.root.querySelector('.dialog') || (a.panel.isOpen && !wasThere) : ui.anyOpen();
  }
  function wait(now) {
    clearTimeout(timer);
    const t = performance.now();
    if (busy(now)) calmSince = 0; else calmSince ||= t;
    if (calmSince && t - calmSince >= (now ? TURN_MS : SETTLED_MS)) show(); else timer = setTimeout(wait, LOOK_MS, now);
  }

  const line = (sign, text) => h('li', null, icon(sign, 20), h('span', null, text));
  async function show() {
    if (open) return;
    open = true;
    const answer = await ui.dialog({
      title: 'You look after this place now',
      body: h('div', null,
        h('p', null, 'Yours is the first name with a password on the computer this place runs on.'),
        h('ul.accounts-host', null,
          line('concierge-bell', 'Reports from players arrive at the Front desk, in the menu. There you can warn, mute or send somebody out.'),
          line('users', 'You can make others moderators there. It is good to be two: nobody is ever shown a report about themselves, not even you.'),
          line('globe', 'You may change every world here, the city too. Be gentle with what others have built.'),
          line('id-card', 'It is no secret: your card says "Runs this place".'))),
      actions: [{ id: 'desk', label: 'Show me the Front desk' }, { id: 'ok', label: 'All right', primary: true }],
    });
    open = false;
    if (!answer) return;                                       // closed without an answer, perhaps by a key meant for the menu: it comes again with the next visit
    app.net.request('accounts.host').catch(err => app.log.debug('the card will come once more:', err.message));
    if (answer.action === 'desk') desk.open();
  }

  app.net.on(TELL.host, ({ now }) => { if (!open) { calmSince = 0; wasThere = a.panel.isOpen; wait(now); } });
}
