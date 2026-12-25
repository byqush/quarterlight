// The first ten minutes, told step by step: one line, one mark in the world, one dry word when it is done. Owner: W18.2.
// The server knows which steps are taken. This file listens, waits for a quiet moment, and speaks through the objective line and big().
import { ORDER } from '../../../../shared/constants.js';
import { MSG, TOLD, WAYS } from '../../shared/ids.js';
import { OWN_DOOR, PRIZE, VISIT_SHOP, stepOf } from '../../shared/steps.js';
import { inRound } from '../lib.js';
import { createGuide, services } from './guide.js';
import { createPanel } from './panel.js';
import { watchUse } from './using.js';

const LINE = 'shell.first', PRIORITY = -1;       // below everybody: the journal, the lever of the machine, whatever somebody has begun. The guide goes on when they are done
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
const VISIT_MS = 20000;           // so long the one sentence in the Repair Shop stands. Whoever uses something there has looked
const INDOORS = 12;               // metres from the way in of the Repair Shop: its doorways stand behind that
// Races, fights, courses and letters say so on the root. A cart that only stands around counts as well: whoever sits in it wants the road.
const BESIDE = ['travel', 'panel', 'scene', 'typing', 'down', 'watch', 'build', 'raid', 'round'];      // the steps may be read beside these, or look for themselves; not in a race, a fight, a flight
const COVERS = ['.social-ask', '[data-hud="shell.hint.small"]'];
const AT_HAND = 7;               // metres: with a use sign on the screen, whoever is this close has found it, and the mark would lie on its name
const STOOD = 6;                  // metres from one's own door that count as having stood in front of it
const DOOR_MS = 6500;             // for the one sentence that is said there
const PRAISED_MS = 4800;          // after a step whose badge is the praise: first its sign, then the next sentence
// A telephone rings on the terrace, and that is the better invitation. The guide waits until somebody has picked it up or walked on, but not for ever.
const PHONE = { mark: 'hunt.ringing', prop: 'hunt:machine', trace: 'first', near: 14, at: 3, first: 5000, new: 2, rings: 12000, after: 2600 };
const TWICE = 2;                  // so often in an evening a step is spoken of. After that somebody has heard it and does something else
const HEARD_MS = 4000;            // of standing there in full count as said
const EVENING_MS = 6 * 3600000;
const RING_DOOR = 'worlds:door';  // the mark modules/worlds sets on the door in the ring right after the coin

export function create(shell) {
  const { app, api } = shell, guide = createGuide(shell);
  const cheers = [];              // steps done that have not been praised yet: { id, at }
  let finale = false, closing = false, resting = false, noise = 0, quietAt = 0, cheerEnds = 0, shown = '', frame = 0;
  let px = NaN, pz = NaN, sampled = 0, walked = 0, walkSent = -Infinity;
  let telling = false;            // the server is hearing of the first thing used
  let waiting = false;            // for the first word of the server after an arrival: what it said before was about another place
  let news = '', spoke = 0;                                  // what the line is about, when it was last looked at
  let hush = 0;                                              // until then nobody is taught anything: the Hunt has just ended
  const read = new Map();                                    // step -> ms its line has stood there in full since we are in this world
  let arrived = 0, rang = null, ringing = -Infinity;    // since when nothing else has the ear, when the telephone began, when its mark was last seen
  let place = '', visitFor = 0, visitAt = 0, stood = false;  // the world we are in, how long we have been in it, when that was last counted
  let came = null;                // [x, z] where we came in
  let call = false;               // the line speaks of the telephone
  let praised = 0;                // since when the line is praise. It is said once: whoever takes the word after it does not find it there again

  /** One celebration at a time: a badge comes with a sign of its own. */
  const pinned = step => !!step.pin && !!app.tryUse('accounts') && !!app.reg.kind?.('badges')?.has(step.pin);

  // ── what the server says ────────────────────────────────────────────────
  function hear(tour) {
    const before = shell.tour;
    if (stood) tour.seen = true;
    shell.tour = tour;
    hush = performance.now() + (tour.hush ?? 0);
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
  const using = watchUse(app, id => {
    visitFor = Infinity;
    if (!shell.tour || shell.tour.done.includes('use') || telling) return;
    const calls = caller();                                  // the story of the city begins with that call: whoever looks through the telescope first is still sent to pick up
    if (calls && id !== calls) return;
    telling = true;
    did('use').finally(() => { telling = false; });
  });

  // ── the line on the screen ──────────────────────────────────────────────
  function say(text, more = {}) {
    const { label = '', keys = [], at = null, step = null, form = 'full', short = '', sound } = more, look = text === null ? '' : [text, label, keys, !!at, step, form].join('|');
    if (look === shown) return;
    shown = look;
    praised = 0;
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
    if (news !== step.id) { news = step.id; spoke = now; }
    const mode = app.store.get('mode'), passed = Math.min(1000, now - spoke);
    spoke = now;
    if (making) return 'full';
    if (mode !== 'play' || app.player.mode === 'seat' || (app.interact.current() && step.id !== 'walk')) return 'dots';      // people stand where one arrives, and their sign may not swallow the very first sentence
    if (!COVERS.some(q => app.ui.root.querySelector(q))) hears(step.id, passed);            // a question or a hint is read first, and on a small screen it hides the line
    if (step.id === 'walk' || (read.get(step.id) ?? 0) < READ_MS) return 'full';                             // whoever has not walked yet still needs the keys
    return at ? 'dots' : 'short';
  }

  /** What has been said this evening: { at: when last, n: { step: how often } }. F5 does not begin a new evening. */
  function evening() { const e = shell.memory.get('first.told'); return e?.n && Date.now() - e.at < EVENING_MS ? e : { at: 0, n: {} }; }
  /** The line of a step has stood there a little longer. A drive or a scene in between does not make it a new line; another world does. */
  function hears(id, ms) {
    const was = read.get(id) ?? 0;
    read.set(id, was + ms);
    if (was < HEARD_MS && was + ms >= HEARD_MS) { const { n } = evening(); shell.memory.set('first.told', { at: Date.now(), n: { ...n, [id]: (n[id] ?? 0) + 1 } }); }
  }
  /** May a step be spoken of? Whoever cannot walk yet still needs the keys, however often. */
  const due = id => id === 'walk' || read.has(id) || (evening().n[id] ?? 0) < TWICE;

  function tell(step, now, lamps) {
    if (called(now)) { call = true; say(guide.turning(step, step.ring), { keys: step.keys, step: lamps }); return; }
    const { text, short, label, keys, at, making } = guide.line(step, now, shell.tour.home);
    if (!making && !due(step.id)) { silence(); return; }
    const found = at && app.interact.current() && guide.distance() < AT_HAND;
    say(text, { label, keys, at: found ? null : at, short, form: formOf(step, at, now, making), step: lamps });
  }

  /** The way to one's own door, and one sentence in front of it. A door of the ring with the same name counts as well, and has its own words. */
  function showDoor(now) {
    if (guide.byRingDoor(STOOD)) { shell.tour.seen = stood = true; silence(); did(OWN_DOOR.id); return; }
    if (shell.marked(RING_DOOR) || WAYS.some(shell.marked)) { silence(); return; }       // one mark for one door, and one way at a time
    tell(OWN_DOOR, now, null);
    if (guide.distance() > STOOD) return;
    shell.tour.seen = stood = true;
    guide.forget();
    news = '';
    say(OWN_DOOR.done, { sound: null });
    praised = now;
    cheerEnds = now + DOOR_MS;
    app.audio.play('game:success', { volume: 0.55 });
    did(OWN_DOOR.id);
  }

  function cheer(step, now) {
    const { tour } = shell;
    guide.forget();
    news = '';
    say(step.done, { step: tour.step ? count(tour) : null, sound: null });
    praised = now;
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
    const { floor } = shell, { ui } = app;
    floor.look();
    if (ui.anyOpen() || ui._filming?.() || ui.root.classList.contains('has-banner') || busy() || now < cheerEnds) noise = now;
    if (now - noise < REST_MS || !floor.free(REST_MS)) return;
    resting = false;
    did(TOLD.rest);
  }

  /** Somebody else has the better sentence right now: the telephone, or a voice. What already stands there may stay. */
  function outspoken(now) {
    if (shell.floor.speaking || shell.asking) return true;
    if (shell.marked(PHONE.mark)) {
      rang ??= now;                                            // once for each arrival: a page that was read for a while does not make it a new call
      ringing = now;
      return (now - rang < PHONE.rings && !called(now)) || (phone(PHONE.at) && !elsewhere());
    }
    if (now - ringing < PHONE.after) return true;              // picked up: the voice needs a moment to begin
    return now - arrived < PHONE.first && ringing < arrived && shell.tour.done.length <= PHONE.new && phone(PHONE.near);       // it needs a moment to ring for somebody new
  }
  /** The machine that rings in this city, when it stands so close. */
  const machine = metres => app.props.all(PHONE.prop).find(p => p.data?.trace === PHONE.trace && Math.hypot(p.x - app.player.x, p.y - app.player.y, p.z - app.player.z) < metres) ?? null;
  const phone = metres => machine(metres) !== null;
  /** The id of its prompt while it rings nearby: then the sentence, the key and the tick of the step are all about this one thing. */
  const caller = () => { const m = shell.marked(PHONE.mark) ? machine(PHONE.near) : null; return m && `prop:${m.id}`; };
  /** The sentence asks for one thing, so the key means that one while it is within reach. */
  const wanted = () => (shell.tour?.state === 'on' ? caller() ?? (shown ? guide.thing() : null) : null);

  /** It rings, and a few metres away stands somebody who has not walked yet: then the first sentence is the way to it, with the keys that walk. Whoever can walk hears of it after letting it ring for a while. */
  const called = now => shell.tour.state === 'on' && (shell.tour.step === 'walk' || (shell.tour.step === 'use' && rang !== null && now - rang >= PHONE.rings)) && !!caller() && (!phone(PHONE.at) || elsewhere());

  /** Beside the telephone stands a telescope: whoever has that at hand is not about to pick up. */
  function elsewhere() { const id = app.interact.current()?.id; return !!id && app.props.get(id.replace('prop:', ''))?.type !== PHONE.prop; }

  /** Praise grows old only while it could have been said. */
  const fresh = now => { for (const c of cheers) c.at = now; };

  function speak(now) {
    const { tour } = shell;
    if (now < cheerEnds) return;
    closing = false;
    if (call && !called(now)) { call = false; silence(); }      // whoever stands before it, or has picked it up, needs no more words about it
    if (outspoken(now) && (!shown || cheers.length || praised)) { if (praised) silence(); return; }
    while (cheers.length && now - cheers[0].at > STALE_MS) cheers.shift();
    if (cheers.length) { cheer(stepOf(cheers.shift().id), now); return; }
    if (finale) { finale = false; finish(tour); return; }
    if (tour.state !== 'skipped' && !tour.seen && !shell.goal && due(OWN_DOOR.id) && guide.ownDoor(now)) { showDoor(now); return; }
    const step = tour.state === 'on' ? stepOf(tour.step) : null;
    if (step && foyer()) { tell(VISIT_SHOP, now, count(tour)); return; }
    if (!step || WAYS.some(shell.marked) || !(guide.inCity() || guide.atHome())) { silence(); return; }       // a world of somebody else speaks for itself, and nobody is called away from it
    tell(step, now, count(tour));
  }

  // ── what the browser notices ────────────────────────────────────────────
  function watchWalk(now) {
    const { x, z, mode, alive } = app.player, dt = (now - sampled) / 1000, d = Math.hypot(x - px, z - pz);
    px = x; pz = z; sampled = now;
    if (!(d > 0) || dt <= 0 || d / dt > TOO_FAST || mode === 'seat' || alive === false) return;
    walked += d;
    const there = shell.tour.step === 'walk' && ((walked > 3 && guide.distance() < ARRIVED) || (walked > 0.8 && shell.marked(PHONE.mark) && phone(PHONE.at)));
    if ((walked < WALKED && !there) || now - walkSent < RETRY_MS) return;
    walkSent = now;
    did('walk');
  }

  function arrive() {
    const id = app.store.get('world')?.id ?? '';
    if (id !== place) { place = id; visitFor = 0; read.clear(); }
    visitAt = performance.now();
    quietAt = performance.now() + SETTLE_MS;
    arrived = performance.now();
    rang = came = null;
    cheers.splice(0, cheers.length - 1);
    fresh(quietAt);
    px = pz = NaN;
    waiting = true;
    ask();
    if (stood) did(OWN_DOOR.id);                             // perhaps the line was gone when we stood there
  }

  /** Just come into the Repair Shop, and not yet through one of its doorways. Nothing has begun there, and nobody else says a word. */
  const foyer = () => guide.workshop() && visitFor < VISIT_MS && !!came && Math.hypot(app.player.x - came[0], app.player.z - came[1]) < INDOORS;

  /** Something has begun that has its own words: a game, a race, a fight, a course, a letter in the hand, a trial of the Hunt. */
  const busy = () => !!app.store.get('logic.game') || (foyer() ? shell.held() : inRound(shell)) || app.ui.occupied(...BESIDE) !== '';

  const playing = () => { const mode = app.store.get('mode'); return !!mode && mode !== 'title' && mode !== 'travel' && !app.travel.busy; };

  function tick() {
    using.key();
    if (++frame % EVERY) return;
    using.look();
    if (!shell.tour || !playing()) return;
    const { tour } = shell, now = performance.now();
    visitFor += Math.min(1000, now - visitAt);
    visitAt = now;
    came ??= [app.player.x, app.player.z];
    if (!tour.done.includes('walk') && tour.state !== 'finished') watchWalk(now);
    if (resting) rest(now);
    if (shell.hushed()) { cheers.length = 0; if (shown) silence(); return; }
    if (busy()) { visitFor = Infinity; fresh(now); quietAt = Math.max(quietAt, now + AFTER_SIGN_MS); if (shown) silence(); return; }
    if (tour.state !== 'on' && !finale && !cheers.length && now >= cheerEnds && (tour.state === 'skipped' || tour.seen || shell.goal || !guide.ownDoor(now))) { if (shown) silence(); return; }
    if (app.ui._filming?.() || app.ui.anyOpen() || app.ui.root.classList.contains('has-banner')) arrived = Math.max(arrived, now);       // the telephone holds back for the same things
    if (app.ui._filming?.()) { fresh(now); quietAt = Math.max(quietAt, now + AFTER_SIGN_MS); cheerEnds = 0; if (shown) silence(); return; }       // a scene, or a look through the telescope: what was said before is over
    if (app.ui.root.classList.contains('has-banner')) { quietAt = Math.max(quietAt, now + (closing ? AFTER_FINALE_MS : AFTER_SIGN_MS)); if (praised && now - praised >= CHEER_MS / 2) { cheerEnds = 0; silence(); } else if (now < cheerEnds) { praised &&= now; cheerEnds = Math.max(cheerEnds, now + CHEER_MS / 2); } else cheers.length = 0; return; }      // a sign hides the line: nothing is said behind it
    if (app.ui.anyOpen()) fresh(now);                        // whoever reads for a minute what a thing opened is still told that it counted
    else if (now >= quietAt && !waiting) speak(now);
  }

  shell.hushed = () => performance.now() < hush;
  shell.praising = () => finale || cheers.length > 0 || performance.now() < cheerEnds;
  return {
    start() {
      app.net.on(MSG.first, hear);
      app.bus.on('world:enter', arrive);
      app.bus.on('world:leave', silence);
      app.engine.onUpdate(tick, ORDER.UI);
      app.interact.prefer?.(wanted);
    },
  };
}
