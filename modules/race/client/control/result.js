// How it went: time, place, medal, the difference to one's own best, the bend in which most was lost, how the others did, and one next thing. It stands in the line of signs over the world, so nothing covers it.
// A race that ended without a finish has the same card. Owner: W14.4.
import { RULES, STATE } from '../../shared/ids.js';
import { clock } from '../../shared/track.js';
import { MEDAL_NAMES, keptText, lostText, nextOf, placeText, verdict } from '../../shared/defs/control.js';
import { DRIVERS, driverOf } from '../../shared/defs/drivers.js';
import { TITLES } from '../../shared/defs/tracks.js';

const STAYS = 20000;                         // ms, longer while somebody points at it, and after a finish while the others are still out there
const SEEN = 2000, ROLLS = 11000;            // ms: from here on a new press on the pedal closes it, and so long it stays for whoever has never let go of it: a first card has some thirty words
const RESTS = 800;                           // ms after it has gone in which its key does nothing else

export const medalIcon = (h, medal, big = false) => h('span', { class: `race-medal is-${medal || 'none'}${big ? ' is-big' : ''}`, 'aria-hidden': 'true' }, h('i'));

/** What the card says about a race without a finish: why -> [in large letters, the sentence below, or a function of the state of the race, and beside the button]. */
const ENDED = {
  time: ['TIME IS UP', state => (!state ? 'It ran out while you were offline.' : state.racers?.some(r => r.ms && !r.house) ? `Once the first one has finished, the others have ${RULES.after / 1000} seconds.` : `A race ends after ${RULES.longest / 60000} minutes.`), 'The road is free again. Take it at your own pace.'],
  quit: ['GIVEN UP', 'This try does not count.', 'You stand before the start again.'],
  gone: ['OFFLINE', 'Your race ended while you were offline. It does not count.', 'You stand before the start again.'],
  odd: ['NOT COUNTED', 'No cart drives this road like that, so the time is not written down and pays nothing.', 'If it was only the connection, just drive again.'],
};
/** The place in the table of all times, which has nothing to do with the place in this race: no driver of the house stands in it. Whoever is first there and not here reads why. */
export const everText = d => (d.best ? (d.rank === 1 ? `Fastest visitor so far${d.place > 1 ? ', drivers of the house not counted' : ''}` : `${placeText(d.rank)} best time of all visitors`) : `Your best is ${d.rank === 1 ? 'first' : placeText(d.rank)} of all visitors`);

/** Ahead of drivers of the house for the first time, what that is worth, and how many are left. beat: [id]. */
export function beatText(beat, left = 0) {
  const all = DRIVERS.filter(d => beat?.includes(d.id));
  if (!all.length) return '';
  const names = all.map(d => d.name), last = names.pop();
  return `Ahead of ${names.length ? `${names.join(', ')} and ` : ''}${last} for the first time. ${all.length > 1 ? 'Their horns are' : 'That horn is'} yours now, in the garage. ${left ? `${['', 'One', 'Two', 'Three', 'Four'][left]} to go.` : 'You have all five.'}`;
}

/**
 * The racers as the card lists them, best first. d: my own RESULT, or nothing. The state of the room comes a moment later than the result, so my own time and place are taken from
 * the result: without that somebody read "on the road" about themselves after the finish.
 */
export function orderOf(racers, me, d) {
  const order = r => r.ms || (r.out ? Infinity : 1e12);
  return racers.map(r => (r.id === me && d?.ms ? { ...r, ms: d.ms, place: d.place, out: '' } : r)).sort((a, b) => order(a) - order(b));
}

/** follow(id, track): the next thing was chosen. stay(track): the card has gone without that. */
export function createResult(race, { follow, stay }) {
  const { app } = race, { ui } = app, { h, icon } = ui;
  let sign = null;                           // { gone, close, redraw, next }: waiting in line or on the screen
  let closedAt = -Infinity;

  const WORDS = { gone: 'offline', quit: 'gave up', time: 'ran out of time', road: 'the road changed', left: 'left', odd: 'does not count' };
  function rows(state, d) {
    const me = app.store.get('me')?.id;
    return orderOf(state?.racers ?? [], me, d).map(r => h('li', { class: r.id === me ? 'is-me' : '' }, h('span.race-end-n', null, r.ms ? String(r.place || '') : ''), h('i.race-end-dot', { style: { background: r.color }, 'aria-hidden': 'true' }), h('b', null, r.id === me ? 'You' : r.name, r.house ? h('small', null, driverOf(r.id)?.trade ?? '') : null),
      h('span.race-end-t', { class: r.ms ? '' : 'is-word' }, r.ms ? clock(r.ms) : WORDS[r.out] ?? 'on the road')));
  }

  /** d: RESULT, or { race, track, ended } for a race without a finish, see ENDED. */
  /** pause: ms until the card is seen. The place in the line of signs is taken at once, or a badge would come first. */
  function show(d, pause = 0) {
    clear();
    const track = race.track(d.track), cut = ENDED[d.ended], next = cut ? { id: 'again', label: 'Again', text: cut[2] } : nextOf(d, track?.medals ?? null);
    const mine = sign = { gone: false, close: null, redraw: null, next };
    let state = race.raceOf(d.race);
    ui.banner(turn => { if (pause) setTimeout(put, pause, turn); else put(turn); });
    function put({ layer, end, hold }) {
      if (mine.gone) { end(); if (pause) stay(d.track); return; }        // whoever opens something in that moment wants to go on, and finds the way back in the small line
      state = race.raceOf(d.race) ?? state;                                   // while the card waited, the others have come in
      const title = track?.title ?? TITLES[d.track] ?? 'The race', key = h('kbd', { 'aria-hidden': 'true' }), lost = cut ? '' : beatText(d.beat, d.left) || (d.helped ? keptText(d) : lostText(d.lost)), list = h('ol.race-end-list'), many = () => (state?.racers?.length ?? 1) > 1;
      const go = h('button.primary', { type: 'button', onclick: () => leave(true) }, key, next.label), shutKey = h('kbd', { 'aria-hidden': 'true' }), word = h('span', null, 'Close'), cross = h('span.race-end-cross', null, icon('x', 18)), shut = h('button.small.ghost.race-end-shut', { type: 'button', 'aria-label': 'Close', onclick: () => leave(false) }, shutKey, word, cross);
      const place = cut ? null : h('p.race-end-place', null, d.count > 1 ? [h('b', null, placeText(d.place)), ` of ${d.count}`] : d.medal ? h('b', null, MEDAL_NAMES[d.medal]) : null);
      const el = h('section.race-end', { role: 'status', 'aria-label': `Result of ${title}`, class: d.medal ? `is-${d.medal}` : '' },
        h('header.race-end-head', null, h('span', null, title), d.coins ? h('strong.race-end-coins', { 'aria-label': `${d.coins} coins` }, h('span.coins', { 'aria-hidden': 'true' }), `+${d.coins}`) : null, shut),
        h('div.race-end-main', null, cut ? null : medalIcon(h, d.medal, true),
          h('div.race-end-time', null, h('strong', null, cut ? cut[0] : clock(d.ms)), h('p', null, cut ? (typeof cut[1] === 'function' ? cut[1](state) : cut[1]) : verdict(d)), lost ? h('p.race-end-lost', null, lost) : null),
          h('div.race-end-side', null, place, d.rank ? h('p', null, everText(d)) : null)),
        list,
        h('footer.race-end-next', null, h('p.grow', null, next.text), go));
      const draw = () => { list.hidden = !many(); list.classList.toggle('is-few', (state?.racers?.length ?? 0) <= 4); if (many()) list.replaceChildren(...rows(state, d)); };
      let left = STAYS, last = performance.now(), over = false, gas = true, rolls = 0;
      const born = last;
      /** In a cart the mouse belongs to the game: there the key stands on the button, and without a key and a free pointer there is no button. */
      function keys() {
        const { input } = app, touch = input.device === 'touch', wins = input.wins('race.next'), shuts = !touch && input.wins('race.shut');
        key.hidden = !wins || touch;
        if (wins) key.textContent = input.glyph('race.next');
        shutKey.hidden = word.hidden = !shuts; cross.hidden = shuts; shut.hidden = !shuts && input.locked;
        if (shuts) shutKey.textContent = input.glyph('race.shut');
      }
      /** Whoever drives on has seen it. The foot that was still down at the line gets a little longer. */
      function drivesOn(now, dt) {
        const was = gas;
        gas = race.drive.active && race.drive.cart.gas > 0.5;
        rolls = gas ? rolls + dt : 0;
        return gas && (!was && now - born > SEEN || rolls > ROLLS);
      }
      const tick = setInterval(() => {
        const now = performance.now(), dt = now - last;
        hold();                              // it may stand there for a minute, while the others are still on the road
        if (!el.matches(':hover, :focus-within') && (cut || !(state?.phase === 'run' && many()))) left -= dt;      // whoever is out of it does not wait for the others
        last = now;
        keys();
        if (left <= 0 || drivesOn(now, dt)) leave(false);
      }, 150);
      function leave(yes) {
        if (over) return;
        over = true;
        clearInterval(tick);
        closedAt = performance.now();
        if (sign === mine) sign = null;
        el.classList.add('is-leaving');
        setTimeout(() => { el.remove(); end(); }, 240);
        if (yes) follow(next.id, d.track); else stay(d.track);
      }
      mine.close = leave;
      mine.redraw = s => { if (s) state = s; draw(); };
      draw();
      keys();
      layer.append(el);
    }
  }
  function clear() { const s = sign; sign = null; if (s) { s.gone = true; s.close?.(false); } }

  app.bus.on('state', ({ key, value }) => { if (sign?.redraw && value && STATE.isRace(key)) { const s = sign; if (value.id === raceId) s.redraw(value); } });
  let raceId = '';
  return {
    show(d, pause) { raceId = d.race; show(d, pause); },
    clear,
    get open() { return !!sign?.close; },
    /** Does the key that closes it belong to it? Also for a moment afterwards, so that the second press opens nothing. */
    get holds() { return !!sign?.close || performance.now() - closedAt < RESTS; },
    /** The key for the next thing. */
    next() { sign?.close?.(true); },
    shut() { sign?.close?.(false); },
  };
}
