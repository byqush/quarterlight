// "Tonight": the punch card the city hands to its regulars. The server knows which fields are done (server/tonight.js); this part finds the moment
// in which the card may be spoken of, and it never covers what somebody is doing: at the edge of the screen a small one hangs for a while, and the big one
// opens only for whoever asks for it. Everything here waits until the player stands still.
import { ORDER } from '../../../../shared/constants.js';
import { MSG } from '../../shared/ids.js';
import { RING, isFull, nextLine } from '../../shared/tonight.js';
import { inRound } from '../lib.js';
import { createGoal } from './goal.js';
import { celebrate } from './moment.js';
import { createPanel } from './panel.js';
import { createSlip } from './slip.js';
import { defineSounds } from './sounds.js';
import { defineWorn } from './worn.js';

const EVERY = 8;                   // frames between two looks at what is going on
const STILL_MS = 1200;             // so long nobody has moved: now there is time for a card
const SETTLE_MS = 3500;            // after an arrival the world speaks first
const QUIET_MS = 1500;             // after the last sentence of anybody else
const FIRST_QUIET_MS = 6000;       // the same before it comes out for the first time: what was just said wants to be read, and the best moment is left alone
const SLOW = 0.4;                  // m/s
const TRIES = 3;                   // so often it comes out for the first time when something keeps taking it away
const NOTHING = { fields: [], done: [], shown: false, away: false, full: false, paid: false, quarters: null, home: null, house: [] };
const HUB = 'overglass';

export function create(shell) {
  const { app, memory } = shell;
  let now = NOTHING, heard = false;          // what the server said last
  let told = null;                           // the holes this player has seen being punched; null until the server has spoken
  let party = false, asked = false;          // the full card has its moment coming, and has been put into the line of signs
  let frame = 0, still = 0, from = 0, tries = 0, coming = false, tapped = false;       // coming: the card has been put where it lives, and everybody shall see where. tapped: a finger opened the small one
  const card = () => now;

  // ── what the server says ────────────────────────────────────────────────
  function hear(next) {
    const before = now, fresh = heard ? next.done.filter(id => !before.done.includes(id)) : [];
    now = next = { ...next, shown: next.shown || before.shown, away: next.away || before.away };       // an answer may be older than what was done here
    if (!heard) {
      const kept = memory.get('tonight.told');
      told = new Set(Array.isArray(kept) ? kept : next.done);             // another computer: what was done elsewhere is no news here
      heard = true;
      if (next.full && !next.away && next.done.some(id => !told.has(id))) party = true;       // paid while the page was loading anew, and nobody has seen it
    }
    if (next.full && !next.away && (!next.paid || (fresh.length && !before.full))) party = true;
    if (next.away) party = false;
    if (panel.isOpen && fresh.length) for (const id of fresh) seen(id);
    panel.refresh(fresh);
    return next;
  }
  const quietly = err => { if (!err.offline) app.log.warn('The card did not answer:', err.message); };
  const ask = () => app.net.request(MSG.tonight, {}).then(hear, quietly);
  const did = what => app.net.request(MSG.card, { did: what }).then(hear, quietly);
  function seen(...ids) { for (const id of ids) told.add(id); memory.set('tonight.told', [...told]); }

  const goal = createGoal(shell, { card });
  /** What to do next. Whoever has no world yet is told of the door and the game that belong to one only when nothing else is left. */
  function line() {
    const open = now.fields.filter(id => !now.done.includes(id)), ready = now.home ? open : open.filter(id => id !== 'own' && id !== 'kit');
    return nextLine(ready.some(id => id !== RING) ? ready : open, goal.far, goal.atHome());
  }
  const panel = createPanel(shell, {
    card, goal,
    away() { now = { ...now, away: true, shown: true }; coming = true; app.ui.closeAll(); did('away'); },
    closed() { introduced(); seen(...now.done); if (tapped) coming = true; tapped = false; },
  });
  const slip = createSlip(shell, { card, line, open: () => { tapped = true; panel.open(); } });

  // ── the right moment ────────────────────────────────────────────────────
  /** Is there anything on the screen or in the hands of the player that a card would lie on? */
  function taken() {
    const { player, ui, store } = app, me = store.get('me')?.id;
    return store.get('mode') !== 'play' || app.travel.busy || ui.anyOpen() || ui.root.classList.contains('folk-called') || ui.root.classList.contains('has-banner') || ui.root.classList.contains('hidden-hud') || !!ui._filming?.()
      || !!store.get('logic.game') || inRound(shell) || shell.taken() || player.mode !== 'walk' || player.alive === false || Number.isFinite(app.players.get?.(me)?.extra?.hp);
  }
  /** Standing still, long enough, and nobody else is talking. */
  function idle(t) {
    const { player } = app;
    if (Math.hypot(player.vx, player.vz) > SLOW || !player.grounded || app.input._captured?.()) { still = t; return false; }
    return t - still > STILL_MS && t > from && shell.floor.free(now.shown ? QUIET_MS : FIRST_QUIET_MS) && !shell.praising() && !shell.hushed();
  }

  /** It has introduced itself. */
  function introduced() { if (!now.shown) { now = { ...now, shown: true }; did('shown'); } }

  function comeOut() {
    const tour = shell.tour, slug = app.store.get('world')?.slug;
    if (now.shown || now.away || !tour || tour.state === 'on' || !now.fields.length || !(slug === HUB || goal.atHome())) return;
    const holes = [...now.done];
    slip.first(holes, () => seen(...holes), introduced);       // a jump or a sign that takes it away too early does not count: it comes again,
    if (++tries === TRIES) introduced();                       // but not for ever
  }

  function look(t) {
    goal.walk(t);
    if (taken()) { still = t; if (slip.showing) slip.gone(); return; }
    if (coming) { coming = false; slip.goHome(); return; }                  // answers the hand that closed the card, so it does not wait
    if (slip.showing || !idle(t)) return;
    if (!now.shown) { comeOut(); return; }
    if (now.away) { if (told.size < now.done.length) seen(...now.done); return; }
    const fresh = now.done.filter(id => !told.has(id));
    if (party && isFull(now.fields, now.done)) {
      if (!asked) { asked = true; celebrate(shell, { card, last: fresh, begin: () => did('full'), seen: () => { party = false; seen(...now.done); }, over: () => { asked = false; } }); }
    } else if (fresh.length) slip.punch(fresh, () => seen(...fresh));
  }

  return {
    start() {
      defineSounds(app);
      defineWorn(app);
      app.net.on(MSG.tonight, hear);
      app.bus.on('world:enter', () => { from = performance.now() + SETTLE_MS; still = from; ask().then(() => goal.enter()); });
      app.bus.on('world:leave', () => slip.gone());
      app.engine.onUpdate(() => { if (++frame % EVERY === 0 && heard) look(performance.now()); }, ORDER.UI);
    },
  };
}
