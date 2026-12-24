// The first ten minutes, told step by step: one line, one mark in the world, one dry word when it is done. Owner: W18.2.
// The server knows which steps are taken. This file listens, waits for a quiet moment, and speaks through the objective line and big().
import { ORDER } from '../../../../shared/constants.js';
import { MSG, TOLD } from '../../shared/ids.js';
import { OWN_DOOR, PRIZE, VISIT, stepOf } from '../../shared/steps.js';
import { inRound } from '../lib.js';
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
const AFTER_FINALE_MS = 3500;     // after the last sign: modules/worlds asks where to go next, and that comes first
const REST_MS = 8000;             // of quiet after the last sign, before the badge for the whole tour may come
const RETRY_MS = 5000;
const READ_MS = 10000;            // after this long the line has been read and draws back
const VISIT_MS = 40000;           // of looking around in a world of somebody else, before the guide goes on
const AT_HAND = 7;                // metres: with a use sign on the screen, whoever is this close has found it, and the mark would lie on its name
const STOOD = 6;                  // metres from one's own door that count as having stood in front of it
const DOOR_MS = 6500;             // for the one sentence that is said there
const PRAISED_MS = 4800;          // after a step whose badge is the praise: first its sign, then the next sentence
// A telephone rings on the terrace, and that is the better invitation. The guide waits until somebody has picked it up or walked on, but not for ever.
const PHONE = { mark: 'hunt.ringing', prop: 'hunt:machine', trace: 'first', near: 14, at: 3, first: 5000, new: 2, rings: 12000, after: 2600 };
const RING_DOOR = 'worlds:door';  // the mark modules/worlds sets on the door in the ring right after the coin

export function create(shell) {
  const { app, api } = shell, guide = createGuide(shell);
  const cheers = [];              // steps done that have not been praised yet: { id, at }
  let finale = false, closing = false, resting = false, noise = 0, quietAt = 0, cheerEnds = 0, shown = '', frame = 0;
  let px = NaN, pz = NaN, sampled = 0, walked = 0, walkSent = -Infinity;
  let waiting = false;            // for the first word of the server after an arrival: what it said before was about another place
  let news = '', readFor = 0, spoke = 0;                     // what the line is about, how long it has stood there in full, when it was last looked at
  let arrived = 0, rang = -Infinity, ringing = -Infinity;    // since when nothing else has the ear, when the telephone began, when its mark was last seen
  let place = '', visitFor = 0, stood = false;               // the world we are in, how long we have been asked to look around in it

  /** One celebration at a time: a badge comes with a sign of its own. */
  const pinned = step => !!step.pin && !!app.tryUse('accounts') && !!app.reg.kind?.('badges')?.has(step.pin);

  // ── what the server says ────────────────────────────────────────────────
  function hear(tour) {
    const before = shell.tour;
    if (stood) tour.seen = true;
    shell.tour = tour;
    if (before && before.step !== tour.step && performance.now() >= cheerEnds) silence();       // a sign may hide the line for a while, but not its mark
    if (before && tour.state !== 'skipped') {
      for (const id of tour.done) {
        if (before.done.includes(id) || !tour.steps.includes(id)) continue;
        if (pinned(stepOf(id))) quietAt = Math.max(quietAt, performance.now() + PRAISED_MS); else cheers.push({ id, at: performance.now() });
      }
      while (cheers.length > 2) cheers.shift();
      if (tour.state === 'finished' && before.state !== 'finished') finale = true;
    }
    if (tour.state === 'skipped') { cheers.length = 0; finale = false; cheerEnds = 0; }
    panel.refresh();
    return tour;
  }
  const ask = () => app.net.request(MSG.first, { has: services(app) }).then(hear, err => { if (!err.offline) app.log.warn('The first steps are not available:', err.message); }).finally(() => { waiting = false; });
  const did = step => app.net.request(MSG.did, { step }).then(hear, err => { if (!err.offline) app.log.warn(`"${step}" was not counted:`, err.message); });
  const turn = on => app.net.request(MSG.tour, { on }).then(hear);
  const panel = createPanel(shell, { guide, turn });

  // ── the line on the screen ──────────────────────────────────────────────
  function say(text, more = {}) {
    const { label = '', keys = [], at = null, step = null, form = 'full', short = '', sound } = more, look = text === null ? '' : [text, label, keys, !!at, step, form].join('|');
    if (look === shown) return;
    shown = look;
    api.objective(text, { id: LINE, priority: PRIORITY, label, keys, at, step, form, short, sound });
  }
  const silence = () => { say(null); guide.forget(); news = ''; };
  /** [which one this is, how many there are] */
  const count = tour => { const left = tour.steps.filter(id => !tour.done.includes(id)).length; return [Math.min(tour.steps.length, tour.steps.length - left + 1), tour.steps.length]; };

  /**
   * How much room the line may take. 'full' while it is news; 'short' once it has been read, or 'dots' where a mark in the world says the rest;
   * and 'dots' at once while hands and eyes are busy: building, driving, or in front of something that can be used.
   */
  function formOf(step, at, now, making) {
    if (news !== step.id) { news = step.id; readFor = 0; spoke = now; }
    const mode = app.store.get('mode'), passed = Math.min(1000, now - spoke);
    spoke = now;
    if (making) return 'full';
    if (mode !== 'play' || app.player.mode === 'seat' || app.interact.current()) return 'dots';
    if (!app.ui.root.querySelector('.social-ask')) readFor += passed;                       // a question is read first, and on a phone held sideways it hides the line
    if (step.id === 'walk' || readFor < READ_MS) return 'full';                             // whoever has not walked yet still needs the keys
    return at ? 'dots' : 'short';
  }

  function tell(step, now, lamps) {
    const { text, short, label, keys, at, making } = guide.line(step, now, shell.tour.home);
    const found = at && app.interact.current() && guide.distance() < AT_HAND;
    say(text, { label, keys, at: found ? null : at, short, form: formOf(step, at, now, making), step: lamps });
  }

  /** The way to one's own door, and one sentence in front of it. */
  function showDoor(now) {
    tell(OWN_DOOR, now, null);
    if (guide.distance() > STOOD) return;
    shell.tour.seen = stood = true;
    guide.forget();
    news = '';
    say(OWN_DOOR.done, { sound: null });
    cheerEnds = now + DOOR_MS;
    app.audio.play('game:success', { volume: 0.55 });
    did(OWN_DOOR.id);
  }

  function cheer(step, now) {
    const { tour } = shell;
    guide.forget();
    news = '';
    say(step.done, { step: tour.step ? count(tour) : null, sound: null });
    cheerEnds = now + CHEER_MS;
    app.audio.play('game:success', { volume: 0.55 });
    if (!shell.calm()) app.fx.burst('coin', [app.player.x, app.player.y + 1.9, app.player.z]);
  }

  function finish(tour) {
    const wright = tour.done.includes('world') || tour.done.includes('block'), coins = tour.paid ? `Here are ${PRIZE} coins.` : '';
    silence();
    closing = resting = true;
    noise = performance.now();
    quietAt = performance.now() + AFTER_FINALE_MS;
    if (wright) api.big('YOU ARE A WRIGHT NOW', 'A wright is somebody who builds worlds. What will you build next?', { tone: 'bulb', sound: 'game:levelup', ms: 5200 });
    else api.big('YOU KNOW YOUR WAY NOW', `${coins} The city is yours.`.trim(), { tone: 'bulb', sound: 'game:levelup', ms: 5200 });
    did(TOLD.sign);
  }

  /** One celebration at a time: the badge for the tour comes when signs, questions and messages have been away for a while. */
  function rest(now) {
    const { floor } = shell, { ui, store } = app;
    floor.look();
    if (ui.anyOpen() || ui._filming?.() || ui.root.classList.contains('has-banner') || store.get('logic.game') || inRound(shell) || now < cheerEnds) noise = now;
    if (now - noise < REST_MS || !floor.free(REST_MS)) return;
    resting = false;
    did(TOLD.rest);
  }

  /** Somebody else has the better sentence right now: the telephone, or a voice. What already stands there may stay. */
  function outspoken(now) {
    if (shell.floor.speaking) return true;
    if (shell.marked(PHONE.mark)) {
      if (now - ringing > PHONE.rings) rang = now;
      ringing = now;
      return now - rang < PHONE.rings || phone(PHONE.at);
    }
    if (now - ringing < PHONE.after) return true;              // picked up: the voice needs a moment to begin
    return now - arrived < PHONE.first && ringing < arrived && shell.tour.done.length <= PHONE.new && phone(PHONE.near);       // it needs a moment to ring for somebody new
  }
  /** Does the machine that rings stand so close? */
  const phone = metres => app.props.all(PHONE.prop).some(p => p.data?.trace === PHONE.trace && Math.hypot(p.x - app.player.x, p.y - app.player.y, p.z - app.player.z) < metres);

  /** Praise grows old only while it could have been said. */
  const fresh = now => { for (const c of cheers) c.at = now; };

  function speak(now) {
    const { tour } = shell;
    if (now < cheerEnds) return;
    closing = false;
    if (outspoken(now) && (!shown || cheers.length)) return;
    while (cheers.length && now - cheers[0].at > STALE_MS) cheers.shift();
    if (cheers.length) { cheer(stepOf(cheers.shift().id), now); return; }
    if (finale) { finale = false; finish(tour); return; }
    if (tour.state !== 'skipped' && !tour.seen && !shell.goal && guide.ownDoor(now)) { if (shell.marked(RING_DOOR)) silence(); else showDoor(now); return; }       // one mark for one door
    const step = tour.state === 'on' ? stepOf(tour.step) : null;
    if (!step) { silence(); return; }
    if (guide.visiting() && !tour.liked && visitFor < VISIT_MS && typeof app.tryUse('worlds')?.page === 'function') {
      visitFor += news === VISIT.id ? Math.min(1000, now - spoke) : 0;
      tell(guide.visit(), now, count(tour));
      return;
    }
    tell(step, now, count(tour));
  }

  // ── what the browser notices ────────────────────────────────────────────
  function watchWalk(now) {
    const { x, z, mode, alive } = app.player, dt = (now - sampled) / 1000, d = Math.hypot(x - px, z - pz);
    px = x; pz = z; sampled = now;
    if (!(d > 0) || dt <= 0 || d / dt > TOO_FAST || mode === 'seat' || alive === false) return;
    walked += d;
    if ((walked < WALKED && !(walked > 3 && shell.tour.step === 'walk' && guide.distance() < ARRIVED)) || now - walkSent < RETRY_MS) return;
    walkSent = now;
    did('walk');
  }

  function arrive() {
    const id = app.store.get('world')?.id ?? '';
    if (id !== place) { place = id; visitFor = 0; }
    quietAt = performance.now() + SETTLE_MS;
    arrived = performance.now();
    cheers.splice(0, cheers.length - 1);
    fresh(quietAt);
    px = pz = NaN;
    waiting = true;
    ask();
    if (stood) did(OWN_DOOR.id);                             // perhaps the line was gone when we stood there
  }

  const playing = () => { const mode = app.store.get('mode'); return !!mode && mode !== 'title' && mode !== 'travel' && !app.travel.busy; };

  function tick() {
    if (++frame % EVERY || !shell.tour || !playing()) return;
    const { tour } = shell, now = performance.now();
    if (!tour.done.includes('walk') && tour.state !== 'finished') watchWalk(now);
    if (resting) rest(now);
    if (app.store.get('logic.game') || inRound(shell)) { fresh(now); quietAt = Math.max(quietAt, now + AFTER_SIGN_MS); if (shown) silence(); return; }       // a game has its own goal, and so has a trial, a race or a fight
    if (tour.state !== 'on' && !finale && !cheers.length && now >= cheerEnds && (tour.state === 'skipped' || tour.seen || shell.goal || !guide.ownDoor(now))) { if (shown) silence(); return; }
    if (app.ui._filming?.() || app.ui.anyOpen() || app.ui.root.classList.contains('has-banner')) arrived = Math.max(arrived, now);       // the telephone holds back for the same things
    if (app.ui._filming?.()) { fresh(now); quietAt = Math.max(quietAt, now + AFTER_SIGN_MS); cheerEnds = 0; if (shown) silence(); return; }       // a scene, or a look through the telescope: what was said before is over
    if (app.ui.root.classList.contains('has-banner')) { quietAt = Math.max(quietAt, now + (closing ? AFTER_FINALE_MS : AFTER_SIGN_MS)); if (now < cheerEnds) cheerEnds = Math.max(cheerEnds, now + CHEER_MS / 2); else cheers.length = 0; return; }      // a sign hides the line: nothing is said behind it
    if (now >= quietAt && !waiting && !app.ui.anyOpen()) speak(now);
  }

  shell.praising = () => finale || cheers.length > 0 || performance.now() < cheerEnds;
  return {
    start() {
      app.net.on(MSG.first, hear);
      app.bus.on('world:enter', arrive);
      app.bus.on('world:leave', silence);
      app.engine.onUpdate(tick, ORDER.UI);
    },
  };
}
