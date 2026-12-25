// What a driver reads: the place, lap, time and splits, the speed with the charge of a drift, and a plate for whoever goes the wrong way or does not get on. Owner: W14.5.
//
// Four parts of the HUD that are built once and only shown while one drives. frame() runs with every picture, so everything in it compares numbers first and touches the page
// only when something reads differently: the clock ten times a second, the speed at most fifteen times.
import { MSG } from '../../shared/ids.js';
import { DRIVE } from '../../shared/defs/drive.js';
import { clock, nextGate, onTrack } from '../../shared/track.js';
import { placeText } from '../../shared/defs/control.js';
import { FEN } from '../../shared/defs/tracks.js';
import { bendAt } from '../../shared/places.js';

const SPLIT = 2800;                          // ms a split stays
const WRONG = 1.5, TURNED = 0.35;            // seconds in the wrong direction until it is said, and back in the right one until it goes
const STUCK = 2, STANDS = 1.6, GOES = 4, REST = 24, HERS = 46;      // seconds at a standstill until one reads what helps; m/s below which one stands and from which one drives again; metres around Fen in which standing is what one wants, and in which she calls whoever is past her back
const AGAINST = 3;                           // m/s against the road that count as the wrong way
const SLOW = 66;                             // ms between two looks at the speed
const ARC = 100, STEPS = 50;                 // length of the arcs as the page knows it, and in how many steps they fill
const KMH = 3.6, FULL = DRIVE.boost * KMH;   // km/h at which the arc is full

/** 0:42.3 while it runs: hundredths nobody can read would only flicker. */
export const running = ms => { const t = Math.max(0, Math.floor(ms / 100)), s = Math.floor(t / 10); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}.${t % 10}`; };
/** The difference to my best, with its sign. */
export const against = ms => `${Math.abs(ms) < 5 ? '\u00b1' : ms < 0 ? '\u2212' : '+'}${(Math.abs(ms) / 1000).toFixed(2)}`;

/**
 * 1: along the track, -1: against it, 0: standing, or nobody can say. cart: of shared/drive.js. run: RUN.
 * On a road its own direction counts, on open ground the next checkpoint.
 */
export function headingOf(track, run, cart) {
  const v = Math.hypot(cart.vx, cart.vy, cart.vz);
  if (v < AGAINST) return 0;
  if (cart.on === 'air') return 0;
  if (cart.on === 'road' && !onTrack(track, run, cart.ribbon)) return 0;              // on another road one is lost, and drive.js says so
  const r = cart.on === 'road' ? cart.ribbon : null, way = r ? (track.house ? 1 : track.flow?.get(r.id) ?? 0) : 0;
  if (r && way) {
    r.at(cart.s, frame);
    const along = (cart.vx * frame.tx + cart.vy * frame.ty + cart.vz * frame.tz) * way;
    return along < -AGAINST ? -1 : along > 1 ? 1 : 0;
  }
  if (track.house || track.flow) return 0;                                            // beside the road of a ring: how one gets back is one's own business
  const gate = nextGate(track, run)?.gate;
  if (!gate) return 0;
  const dx = gate.x - cart.x, dz = gate.z - cart.z, d = Math.hypot(dx, dz), to = d > 12 ? (cart.vx * dx + cart.vz * dz) / d : v;
  return to < -Math.max(AGAINST, v * 0.6) ? -1 : to > 0 ? 1 : 0;
}
const frame = {};

export function createHud(race) {
  const { app } = race, { ui, input } = app, { h } = ui, el = {}, parts = {}, seen = { on: false, speed: -1, fill: -1, charge: -1, level: '', time: '', place: '', plate: '', racing: false, device: '' };
  let speedAt = 0, wrong = 0, right = 0, still = 0, off = false, splitTimer = 0, splits = 0, lapAt = 0, lap = 0, places = null, was = null, mark = 0;      // still: seconds at a standstill; off: has driven since GO; mark: how far behind my best I was where this bend began, null: nobody knows

  // ── the parts ───────────────────────────────────────────────────────────
  const svg = (tag, attrs, ...children) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.append(...children); return e; };
  const arc = (cls, r) => { const a = Math.PI * 0.75, p = t => `${(60 + Math.cos(a + t * Math.PI * 1.5) * r).toFixed(2)} ${(60 + Math.sin(a + t * Math.PI * 1.5) * r).toFixed(2)}`; return svg('path', { class: cls, pathLength: ARC, d: `M ${p(0)} A ${r} ${r} 0 1 1 ${p(1)}` }); };

  parts.place = ui.hud({
    id: 'race.place', slot: 'top', order: 10,
    mount(root) {
      el.place = h('strong.race-show-rank'); el.of = h('span.race-show-of');
      root.append(h('div.race-show-place', { role: 'status', 'aria-label': 'Your place' }, el.place, el.of));
    },
  });
  parts.wrong = ui.hud({
    id: 'race.wrong', slot: 'top', order: 11,
    mount(root) { root.append(el.plate = h('div.race-show-wrong', { role: 'alert' })); },
  });
  // A phone has the road, or the buttons under the thumb, where a wide screen has room at the side. There the same panel is one low strip:
  // under the place when it is held upright, under the name of the world when it lies on its side.
  parts.strip = ui.hud({ id: 'race.strip', slot: 'top', order: 10.5, mount(root) { root.append(el.strip = h('div.race-show-top')); } });
  parts.corner = ui.hud({ id: 'race.corner', slot: 'top-left', order: 10, mount(root) { el.corner = root; } });
  parts.laps = ui.hud({
    id: 'race.laps', slot: 'right', order: 0,
    mount(root) {
      el.side = root;
      el.lap = h('b'); el.laps = h('span'); el.time = h('strong.race-show-time', { role: 'timer' }); el.way = h('i.race-show-way', { 'aria-hidden': 'true' }); el.split = h('p.race-show-split', { role: 'status' }); el.best = h('p.race-show-best');
      root.append(el.panel = h('section.race-show-laps', { 'aria-label': 'Your race' }, h('header', null, el.word = h('span.race-show-word'), el.lap, el.laps), el.time, el.way, el.split, el.best));
    },
  });
  parts.gauge = ui.hud({
    id: 'race.gauge', slot: 'bottom-right', order: 0,
    mount(root) {
      el.dial = root;
      el.fill = arc('race-show-speed', 50); el.charge = arc('race-show-charge', 40); el.speed = h('strong');
      const dial = svg('svg', { viewBox: '0 0 120 108', 'aria-hidden': 'true' }, arc('race-show-rail', 50), el.fill, arc('race-show-rail is-thin', 40), el.charge);
      el.gauge = h('div.race-show-gauge', { 'aria-label': 'Speed' }, dial, el.speed, h('span', null, 'km/h'));
      root.append(el.gauge);
    },
  });
  for (const p of Object.values(parts)) p.show(false);
  const upright = matchMedia('(max-width: 760px) and (min-height: 481px)'), flat = matchMedia('(max-height: 480px)');
  function settle() {
    const at = flat.matches ? 'corner' : upright.matches ? 'strip' : 'laps';
    ({ corner: el.corner, strip: el.strip, laps: el.side })[at].append(el.panel);
    el.panel.classList.toggle('is-strip', at !== 'laps');
    el.panel.hidden = !seen.racing;
    for (const id of ['corner', 'laps']) parts[id].show(seen.racing && id === at);
    // On glass, held upright or as large as a tablet, the thumb has its buttons where the dial would be, so it goes up to the strip.
    seen.device = input.device;
    const up = at === 'strip' || (at === 'laps' && seen.device === 'touch');
    if (up) el.strip.prepend(el.gauge); else el.dial.append(el.gauge);
    parts.strip.show(seen.on && up && (seen.racing || !race.run));                         // the card of the race hangs there until it starts
    parts.gauge.show(seen.on && !up);
  }
  for (const m of [upright, flat]) m.addEventListener('change', settle);

  // ── what a message changes ──────────────────────────────────────────────
  function openRun(run) {
    splits = run.splits.length; ({ lap, lapAt } = run);
    off = splits > 0; still = 0;
    seen.time = '';
    was = at(run); mark = splits ? null : 0;
    clearTimeout(splitTimer);
    el.split.className = 'race-show-split'; el.split.textContent = '';
    el.best.textContent = run.best ? `Your best ${clock(run.best)}` : 'First time on this road';
    write(run);
  }
  const at = ({ lap, branch, gate }) => ({ lap, branch, gate });
  /** One gate further. The name of a bend comes as it begins, and once there is a best run, what the bend has cost against it as it ends: that is how one learns a road. */
  function passed(run, before) {
    const i = run.splits.length - 1, ms = run.splits[i], best = run.against[i], behind = best ? ms - best : null, one = i === before, track = race.track(run.track), look = track && one ? bendAt(track, was, run) : null;
    was = at(run);
    if (behind !== null) el.best.textContent = Math.abs(behind) < 5 ? 'Level with your best' : `${(Math.abs(behind) / 1000).toFixed(2)} ${behind > 0 ? 'behind' : 'ahead of'} your best`;
    if (run.lap > lap) {                                                              // a whole lap: its own time, and how it stands against my best
      say(`Lap ${lap}  ${clock(ms - lapAt)}`, best ? (ms <= best ? 'is-fast' : 'is-slow') : 'is-even');
      ({ lap, lapAt } = run);
    } else if (!look) { if (behind !== null) say(against(behind), behind <= 0 ? 'is-fast' : 'is-slow'); } else if (look.begins) {
      // Whoever has stopped for somebody has not lost that time, nor what it took to brake for it: her lay-by begins a few metres behind her.
      if (!run.best) say(look.begins, 'is-even'); else if (behind !== null && mark !== null && !(run.helped && (look.bend === 'lay-by' || look.begins === 'lay-by'))) say(`${look.bend} ${against(behind - mark)}`, Math.abs(behind - mark) < 5 ? 'is-even' : behind < mark ? 'is-fast' : 'is-slow');
    }
    if (!one) mark = null; else if (look?.begins) mark = behind;
  }
  function write(run) {
    const once = run.laps < 2;                          // a road that is driven once has no laps to count, so it says its name
    el.word.textContent = once ? race.track(run.track)?.title ?? 'The race' : 'Lap';
    el.lap.textContent = once ? '' : String(run.lap);
    el.laps.textContent = once ? '' : `/ ${run.laps}`;
    el.panel.classList.toggle('is-once', once);
    el.way.style.setProperty('--done', String(Math.round(Math.min(1, run.gate / Math.max(1, run.gates)) * 100) / 100));
  }
  function say(text, tone) {
    el.split.textContent = text;
    el.split.className = `race-show-split is-on ${tone}`;
    clearTimeout(splitTimer);
    splitTimer = setTimeout(() => { el.split.className = 'race-show-split'; }, SPLIT);
  }
  let current = null;
  app.bus.on('race:run', ({ run }) => {
    const old = current;
    current = run;
    if (!run) { places = null; settle(); return; }
    if (old?.race !== run.race || run.startAt !== old.startAt) { openRun(run); settle(); return; }
    write(run);
    if (run.splits.length <= splits) return;
    const before = splits;
    splits = run.splits.length;
    passed(run, before);
  });
  app.net.on(MSG.order, d => { places = d; });

  // ── every picture ───────────────────────────────────────────────────────
  function showRace(on) {
    if (seen.racing === on) return;
    seen.racing = on;
    settle();
  }
  /** what: '', 'wrong', 'stuck' or 'held'. Whoever stands reads both ways on: back onto the road, and out of this race to begin it again. held: the key of the second means something else here, Fen for example. */
  function showPlate(what) {
    if (seen.plate === what) return;
    seen.plate = what;
    const key = id => h('kbd', null, input.glyph(id));
    if (what === 'wrong') el.plate.replaceChildren(h('strong', null, 'Wrong way'), h('span', null, key('race.back'), 'turns you round'));
    const stuck = what === 'stuck' || what === 'held';
    if (stuck) el.plate.replaceChildren(h('span', null, key('race.back'), 'puts you back on the road'), what === 'stuck' ? h('span.is-less', null, key('race.leave'), 'twice gives up this race') : '');
    el.plate.classList.toggle('is-stuck', stuck);
    parts.wrong.show(!!what);
  }
  /** Is Fen within so many metres? */
  const byFen = (cart, run, track, metres) => run.track === 'mile' && cart.ribbon === track.ribbon && Math.abs(cart.s - FEN.s) < metres;
  /** Stands somewhere on the way, and not beside Fen. Before the first metre the tip on the grid says what to do. */
  function stands(cart, run, track, dt) {
    const v = Math.hypot(cart.vx, cart.vy, cart.vz);
    if (v > GOES) { off = true; still = 0; } else if (v < STANDS && off && !byFen(cart, run, track, REST)) still += dt;
    return still > STUCK;
  }
  function placeNow(run) {
    const id = app.store.get('me')?.id, state = run && race.raceOf(run.race), mine = state && places?.race === run.race ? places.list.findIndex(([user]) => user === id) : -1;
    return state?.phase === 'run' && places?.list.length > 1 && mine >= 0 ? `${mine + 1}/${places.list.length}` : '';
  }
  function writePlace(text) {
    if (seen.place === text) return;
    const was = Number.parseInt(seen.place, 10) || 0;
    seen.place = text;
    parts.place.show(text !== '');
    if (!text) return;
    const [n, of] = text.split('/').map(Number);
    el.place.textContent = placeText(n);
    el.of.textContent = `of ${of}`;
    const box = el.place.parentNode;
    box.classList.toggle('is-first', n === 1);
    if (was && was !== n && !race.calm()) box.animate([{ transform: `translateY(${n < was ? 0.5 : -0.5}rem)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }

  function hide() {
    if (!seen.on) return;
    seen.on = false;
    seen.racing = false;
    settle(); showPlate(''); writePlace('');
    wrong = right = still = 0;
  }

  return {
    hide,
    /** cart: my own, as shared/drive.js moves it. */
    frame(cart, dt) {
      if (!seen.on) { seen.on = true; settle(); seen.speed = seen.fill = seen.charge = -1; }
      const now = performance.now();
      if (seen.device !== input.device) settle();
      if (now - speedAt >= SLOW) {
        speedAt = now;
        const kmh = Math.round(Math.hypot(cart.vx, cart.vy, cart.vz) * KMH), fill = Math.round(Math.min(1, kmh / FULL) * STEPS), charge = cart.drift ? Math.round(Math.min(1, cart.charge) * STEPS) : 0;
        const level = cart.rub > 0.3 ? 'is-rubbed' : cart.boost > 0 ? 'is-pushed' : cart.drift && cart.charge >= 1 ? 'is-full' : cart.drift && cart.charge >= 0.5 ? 'is-half' : '';
        if (kmh !== seen.speed) el.speed.textContent = String(seen.speed = kmh);
        if (fill !== seen.fill) { seen.fill = fill; el.fill.style.strokeDashoffset = String(ARC - fill / STEPS * ARC); }
        if (charge !== seen.charge) { seen.charge = charge; el.charge.style.strokeDashoffset = String(ARC - charge / STEPS * ARC); }
        if (level !== seen.level) { seen.level = level; el.gauge.className = `race-show-gauge ${level}`; }
        writePlace(placeNow(race.run));
      }
      const { run } = race;
      showRace(!!run && (!upright.matches || race.now() >= run.startAt));              // until it starts, a phone shows the card of the race there
      if (!run) { showPlate(''); wrong = still = 0; return; }
      if (current !== run) { current = run; openRun(run); settle(); }                          // the message came before this part could hear it
      const ms = race.now() - run.startAt, text = running(ms);
      if (text !== seen.time) el.time.textContent = seen.time = text;

      const track = ms > 0 ? race.track(run.track) : null, hers = !!track && !run.helped && byFen(cart, run, track, HERS), way = track && !hers ? headingOf(track, run, cart) : 0;      // whoever rolls back to her does what she asks for
      if (way < 0) { wrong += dt; right = 0; } else if (way > 0) { right += dt; if (right > TURNED) wrong = 0; } else if (seen.plate !== 'wrong') wrong = 0; else if ((right += dt / 3) > TURNED) wrong = 0;      // whoever stands has understood it
      const stuck = !!track && stands(cart, run, track, dt) && !race.drive.asks;
      showPlate(wrong > WRONG ? 'wrong' : stuck ? (input.wins('race.leave') ? 'stuck' : 'held') : '');
    },
    dispose() { clearTimeout(splitTimer); for (const m of [upright, flat]) m.removeEventListener('change', settle); for (const p of Object.values(parts)) p.remove(); },
  };
}
