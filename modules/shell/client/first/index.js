// The first ten minutes, told step by step: one line, one mark in the world, one dry word when it is done. Owner: W18.2.
// The server knows which steps are taken. This file listens, waits for a quiet moment, and speaks through the objective line and big().
import { ORDER } from '../../../../shared/constants.js';
import { MSG } from '../../shared/ids.js';
import { PRIZE, stepOf } from '../../shared/steps.js';
import { createGuide, services } from './guide.js';
import { createPanel } from './panel.js';

const LINE = 'shell.first', PRIORITY = 10;
const EVERY = 8;                  // frames between two looks at what is going on
const WALKED = 8;                 // metres that count as having walked
const ARRIVED = 2.8;              // or this close to where the mark points, after at least a few steps
const TOO_FAST = 45;              // m/s: that was a jump through space and no walking
const SETTLE_MS = 1600;           // after an arrival the world speaks first
const CHEER_MS = 2600;
const STALE_MS = 9000;            // praise that comes later than this belongs to nothing any more
const AFTER_SIGN_MS = 500;        // a breath between a sign over the world and the next sentence
const RETRY_MS = 5000;

export function create(shell) {
  const { app, api } = shell, guide = createGuide(shell);
  const cheers = [];              // steps done that have not been praised yet: { id, at }
  let finale = false, quietAt = 0, cheerEnds = 0, shown = '', frame = 0;
  let px = NaN, pz = NaN, sampled = 0, walked = 0, walkSent = -Infinity, lens = false;

  // ── what the server says ────────────────────────────────────────────────
  function hear(tour) {
    const before = shell.tour;
    shell.tour = tour;
    if (before && tour.state !== 'skipped') {
      for (const id of tour.done) if (!before.done.includes(id) && tour.steps.includes(id)) cheers.push({ id, at: performance.now() });
      while (cheers.length > 2) cheers.shift();
      if (tour.state === 'finished' && before.state !== 'finished') finale = true;
    }
    if (tour.state === 'skipped') { cheers.length = 0; finale = false; cheerEnds = 0; }
    panel.refresh();
    return tour;
  }
  const ask = () => app.net.request(MSG.first, { has: services(app) }).then(hear, err => { if (!err.offline) app.log.warn('The first steps are not available:', err.message); });
  const turn = on => app.net.request(MSG.tour, { on }).then(hear);
  const panel = createPanel(shell, { guide, turn });

  // ── the line on the screen ──────────────────────────────────────────────
  function say(text, more = {}) {
    const { label = '', keys = [], at = null, step = null, sound } = more, look = text === null ? '' : [text, label, keys, !!at, step].join('|');
    if (look === shown) return;
    shown = look;
    api.objective(text, { id: LINE, priority: PRIORITY, label, keys, at, step, sound });
  }
  const silence = () => { say(null); guide.forget(); };
  /** [which one this is, how many there are] */
  const count = tour => { const left = tour.steps.filter(id => !tour.done.includes(id)).length; return [Math.min(tour.steps.length, tour.steps.length - left + 1), tour.steps.length]; };

  function cheer(step, now) {
    const { tour } = shell;
    guide.forget();
    say(step.done, { step: tour.step ? count(tour) : null, sound: null });
    cheerEnds = now + CHEER_MS;
    app.audio.play('game:success', { volume: 0.55 });
    if (!shell.calm()) app.fx.burst('coin', [app.player.x, app.player.y + 1.9, app.player.z]);
  }

  function finish(tour) {
    const wright = tour.done.includes('world') || tour.done.includes('block'), coins = tour.paid ? `${PRIZE} coins for the road. ` : '';
    silence();
    if (wright) api.big('YOU ARE A WRIGHT NOW', `${coins}What will you build next?`, { tone: 'bulb', sound: 'game:levelup', ms: 5200 });
    else api.big('YOU KNOW YOUR WAY NOW', `${coins}The city is yours.`, { tone: 'bulb', sound: 'game:levelup', ms: 5200 });
  }

  /** Praise grows old only while it could have been said. */
  const fresh = now => { for (const c of cheers) c.at = now; };

  function speak(now) {
    const { tour } = shell;
    if (now < cheerEnds) return;
    while (cheers.length && now - cheers[0].at > STALE_MS) cheers.shift();
    if (cheers.length) { cheer(stepOf(cheers.shift().id), now); return; }
    if (finale) { finale = false; finish(tour); return; }
    const step = tour.state === 'on' ? stepOf(tour.step) : null;
    if (!step) { silence(); return; }
    const { text, label, keys, at } = guide.line(step, now, tour.home);
    say(text, { label, keys, at, step: count(tour) });
  }

  // ── what the browser notices ────────────────────────────────────────────
  function watchWalk(now) {
    const { x, z, mode, alive } = app.player, dt = (now - sampled) / 1000, d = Math.hypot(x - px, z - pz);
    px = x; pz = z; sampled = now;
    if (!(d > 0) || dt <= 0 || d / dt > TOO_FAST || mode === 'seat' || alive === false) return;
    walked += d;
    if ((walked < WALKED && !(walked > 3 && shell.tour.step === 'walk' && guide.distance() < ARRIVED)) || now - walkSent < RETRY_MS) return;
    walkSent = now;
    app.net.request(MSG.did, { step: 'walk' }).then(hear, err => { if (!err.offline) app.log.warn('Walking was not counted:', err.message); });
  }

  /** Nobody talks to somebody who looks through a telescope. */
  function watchLens() { lens = !!app.ui.root.querySelector('.core-lens'); }

  const playing = () => { const mode = app.store.get('mode'); return !!mode && mode !== 'title' && mode !== 'travel' && !app.travel.busy; };

  function tick() {
    if (++frame % EVERY || !shell.tour || !playing()) return;
    const { tour } = shell, now = performance.now();
    if (!tour.done.includes('walk') && tour.state !== 'finished') watchWalk(now);
    watchLens();
    if (app.store.get('logic.game')) { fresh(now); quietAt = Math.max(quietAt, now + AFTER_SIGN_MS); if (shown) silence(); return; }       // a game has its own goal
    if (tour.state !== 'on' && !finale && !cheers.length && now >= cheerEnds) { if (shown) silence(); return; }
    if (app.ui.root.classList.contains('has-banner') || app.ui._filming?.()) { fresh(now); quietAt = Math.max(quietAt, now + AFTER_SIGN_MS); if (now < cheerEnds) cheerEnds = Math.max(cheerEnds, now + CHEER_MS / 2); return; }      // a sign or a scene hides the line: nothing is said behind it
    if (now >= quietAt && !lens && !app.ui.anyOpen()) speak(now);
  }

  return {
    start() {
      app.net.on(MSG.first, hear);
      app.bus.on('world:enter', () => { quietAt = performance.now() + SETTLE_MS; cheers.splice(0, cheers.length - 1); fresh(quietAt); px = pz = NaN; ask(); });
      app.bus.on('world:leave', silence);
      app.engine.onUpdate(tick, ORDER.UI);
    },
  };
}
