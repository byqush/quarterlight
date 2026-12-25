// Whoever stands about is asked for something: once, by one person, and never while anything else is going on. Owner: W19.4.
import { personOf } from '../../shared/people.js';

const STAND_MS = 45000;                       // of standing about until somebody calls
const QUIET_MS = 10 * 60 * 1000;              // after a no, or no answer
const AFTER_YES_MS = 4 * 60 * 1000;           // whoever has just promised something has enough to do
const NOBODY_MS = 3 * 60 * 1000;              // when nobody has anything to ask
const MOVED = 0.6;                            // metres that count as having walked
const LOOK = 0.25;                            // seconds between two looks
const EARSHOT = 40;                           // metres: from farther away nobody calls, they send word
const ANSWER_S = 25;
const QUIET = 'folk.quiet';                   // in the session storage, so that F5 does not wake them up again
const CALLS = ['You there! Have you got a minute?', 'Psst. Over here.', 'Excuse me! You look like somebody with two hands.', 'Hello! May I ask you something?'];

export function createIdle(folk, favours) {
  const { app } = folk, { root } = app.ui;
  let x = NaN, y = 0, z = 0, stood = 0, wait = 0, asking = false, over = null, asked = false, turn = 0;

  const now = () => Date.now();
  let quiet = 0;
  try { quiet = Number(sessionStorage.getItem(QUIET)) || 0; } catch { /* then it only lasts until the page is closed */ }
  function hush(ms) { quiet = now() + ms; try { sessionStorage.setItem(QUIET, String(quiet)); } catch { /* see above */ } }

  const typing = () => Boolean(document.activeElement?.closest?.('input, textarea, select, [contenteditable]'));
  /** A line of the shell that says what to do next: the first steps, a hunt, a race. Whoever has a goal is not standing about. */
  const guided = () => { const line = root.querySelector('[data-hud="shell.objective"]'); return Boolean(line && !line.hidden); };
  const filming = () => { const c = root.classList; return c.contains('cinema') || c.contains('has-banner') || c.contains('hidden-hud'); };

  /** Why nobody may ask right now, or '' when somebody may. */
  function reason() {
    if (!folk.inCity()) return 'not in the city';
    if (app.store.get('mode') !== 'play' || app.travel.busy) return 'not playing';
    if (app.player.mode !== 'walk' || app.player.alive === false) return 'not on foot';
    if (app.ui.anyOpen()) return 'a panel is open';
    if (typing()) return 'typing';
    if (filming()) return 'a scene';
    if (folk.talk?.with?.()) return 'talking';
    if (guided()) return 'has a goal';
    if (app.store.get('logic.game') || root.querySelector('.social-ask')) return 'another question';
    if (app.store.get('state')?.['folk.raid'] || root.classList.contains('folk-called') || folk.evening()) return 'a raid';
    return '';
  }

  async function call() {
    asking = true;
    try {
      const { favour } = await folk.ask('offer');
      if (!favour) { hush(NOBODY_MS); return; }
      if (reason()) return;                                                  // something has begun while the server was thinking
      asked = true;
      ask(favour);
    } catch (err) { if (!err.offline) app.log.warn('Nobody could ask for a favour:', err.message); hush(NOBODY_MS); } finally { asking = false; }
  }

  function ask(card) {
    const who = personOf(card.who), at = folk.street?.where(card.who), d = at ? Math.hypot(at.x - app.player.x, at.y - app.player.y, at.z - app.player.z) : Infinity, near = d < EARSHOT;
    const name = favours.nameOf(card.who), title = near ? `${name} calls you` : `A message from ${name}`;
    if (near) { folk.figures?.get(card.who)?.say(CALLS[turn++ % CALLS.length], 6000); app.audio.play('folk:call', { at: [at.x, at.y + 1.6, at.z], rate: who?.pitch ?? 1 }); }
    const yes = async () => { over = null; hush(await favours.take(card.id) ? AFTER_YES_MS : NOBODY_MS); }, no = () => { over = null; hush(QUIET_MS); };
    const social = app.tryUse('social');
    if (typeof social?.ask !== 'function') {
      over = () => {};
      app.ui.dialog({ title, body: card.ask, actions: [{ id: 'no', label: 'Not now' }, { id: 'yes', label: 'I will do it', primary: true }] }).then(a => (a?.action === 'yes' ? yes() : no()));
      return;
    }
    const face = app.ui.h('span.folk-face.is-small');
    folk.face(card.who, 128).then(url => { if (url) face.replaceChildren(app.ui.h('img', { src: url, alt: '', draggable: 'false' })); });
    over = social.ask({ id: 'folk.offer', face, title, text: card.ask, tone: 'bulb', yes: 'I will do it', no: 'Not now', seconds: ANSWER_S, onYes: yes, onNo: no, onGone: no });
  }

  function look() {
    const { player } = app, moved = !(Math.hypot(player.x - x, player.y - y, player.z - z) < MOVED);
    if (moved) { x = player.x; y = player.y; z = player.z; stood = 0; asked = false; return; }
    if (over || asking || asked) return;                                     // one question for one time of standing about
    if (reason()) { stood = 0; return; }
    stood += LOOK * 1000;
    if (stood >= STAND_MS && now() >= quiet) { stood = 0; call(); }
  }

  app.bus.on('world:leave', () => { over?.(); over = null; stood = 0; x = NaN; });

  return {
    update(dt) { wait += dt; if (wait < LOOK) return; wait = Math.min(wait - LOOK, LOOK); look(); },
    /** For tests and for whoever wonders: { stood, reason, quiet, open }. */
    state: () => ({ stood, reason: reason(), quiet: Math.max(0, quiet - now()), open: Boolean(over) }),
  };
}
