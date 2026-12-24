// How it went: time, place, medal, the difference to one's own best, how the others did, and one next thing. It stands in the line of signs over the world, so nothing covers it. Owner: W14.4.
import { RULES, STATE } from '../../shared/ids.js';
import { clock } from '../../shared/track.js';
import { MEDAL_NAMES, nextOf, placeText, verdict } from '../../shared/defs/control.js';
import { TITLES } from '../../shared/defs/tracks.js';

const STAYS = 20000;                         // ms, longer while somebody points at it or the others are still out there

export const medalIcon = (h, medal, big = false) => h('span', { class: `race-medal is-${medal || 'none'}${big ? ' is-big' : ''}`, 'aria-hidden': 'true' }, h('i'));

export function createResult(race, { follow }) {
  const { app } = race, { ui } = app, { h, icon } = ui;
  let sign = null;                           // { gone, close, redraw, next }: waiting in line or on the screen

  const WORDS = { gone: 'line broke', quit: 'gave up', time: 'ran out of time' };
  function rows(state, d) {
    const me = app.store.get('me')?.id, list = [...(state?.racers ?? [])];
    const order = r => (r.ms || (r.out ? Infinity : 1e12));
    list.sort((a, b) => order(a) - order(b));
    return list.map(r => h('li', { class: r.id === me ? 'is-me' : '' }, h('span.race-end-n', null, r.ms ? String(r.place || '') : ''), h('i.race-end-dot', { style: { background: r.color }, 'aria-hidden': 'true' }), h('b', null, r.id === me ? 'You' : r.name),
      h('span.race-end-t', { class: r.ms ? '' : 'is-word' }, r.ms ? clock(r.id === me && d ? d.ms : r.ms) : WORDS[r.out] ?? 'on the road')));
  }

  /** d: RESULT, or { race, track, late: true } for somebody whom the time has run out for. */
  function show(d) {
    clear();
    const track = race.track(d.track), next = d.late ? { id: 'again', label: 'Again', text: 'The road is free again. Take it at your own pace.' } : nextOf(d, track?.medals ?? null);
    const mine = sign = { gone: false, close: null, redraw: null, next };
    let state = race.raceOf(d.race);
    ui.banner(({ layer, end }) => {
      if (mine.gone) { end(); return; }
      const title = track?.title ?? TITLES[d.track] ?? 'The race', key = h('kbd', { 'aria-hidden': 'true' }), list = h('ol.race-end-list'), many = () => (state?.racers?.length ?? 1) > 1;
      const go = h('button.primary', { type: 'button', onclick: () => leave(true) }, key, next.label), shut = h('button.ghost.race-end-shut', { type: 'button', 'aria-label': 'Close', onclick: () => leave(false) }, icon('x', 18));
      const place = d.late ? null : h('p.race-end-place', null, d.count > 1 ? [h('b', null, placeText(d.place)), ` of ${d.count}`] : d.medal ? h('b', null, MEDAL_NAMES[d.medal]) : null);
      const el = h('section.race-end', { role: 'status', 'aria-label': `Result of ${title}`, class: d.medal ? `is-${d.medal}` : '' },
        h('header.race-end-head', null, h('span', null, title), d.coins ? h('strong.race-end-coins', { 'aria-label': `${d.coins} coins` }, h('span.coins', { 'aria-hidden': 'true' }), `+${d.coins}`) : null, shut),
        h('div.race-end-main', null, d.late ? null : medalIcon(h, d.medal, true),
          h('div.race-end-time', null, h('strong', null, d.late ? 'TIME IS UP' : clock(d.ms)), h('p', null, d.late ? (state?.racers?.some(r => r.ms) ? `The first is through, and everybody else had ${RULES.after / 1000} seconds.` : `${RULES.longest / 60000} minutes are all a race gets.`) : verdict(d))),
          h('div.race-end-side', null, place, d.rank ? h('p', null, d.best ? `${placeText(d.rank)} on the table` : `Your best is ${placeText(d.rank)} on the table`) : null)),
        list,
        h('footer.race-end-next', null, h('p.grow', null, next.text), go));
      const draw = () => { list.hidden = !many(); if (many()) list.replaceChildren(...rows(state, d)); };
      let left = STAYS, last = performance.now(), over = false;
      const tick = setInterval(() => {
        const now = performance.now(), wins = app.input.wins('race.next');
        if (!el.matches(':hover, :focus-within') && !(state?.phase === 'run' && many())) left -= now - last;
        last = now;
        key.hidden = !wins || app.input.device === 'touch';
        if (wins) key.textContent = app.input.glyph('race.next');
        if (left <= 0) leave(false);
      }, 150);
      function leave(yes) {
        if (over) return;
        over = true;
        clearInterval(tick);
        if (sign === mine) sign = null;
        el.classList.add('is-leaving');
        setTimeout(() => { el.remove(); end(); }, 240);
        if (yes) follow(next.id, d.track);
      }
      mine.close = leave;
      mine.redraw = s => { if (s) state = s; draw(); };
      draw();
      layer.append(el);
    });
  }
  function clear() { const s = sign; sign = null; if (s) { s.gone = true; s.close?.(false); } }

  app.bus.on('state', ({ key, value }) => { if (sign?.redraw && value && STATE.isRace(key)) { const s = sign; if (value.id === raceId) s.redraw(value); } });
  let raceId = '';
  return {
    show(d) { raceId = d.race; show(d); },
    clear,
    get open() { return !!sign?.close; },
    /** The key for the next thing. */
    next() { sign?.close?.(true); },
  };
}
