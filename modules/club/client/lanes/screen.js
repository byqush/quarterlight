// What lies over the picture while somebody sits at the lanes: choosing a song, the few words during it, the result. Only drawing and buttons;
// what they mean is decided in client/lanes.js.
import { CHART, LEVELS, SONGS, songOf, stampOf } from '../../shared/chart.js';
import { GRADES, MISS } from '../../shared/beat.js';
import { LANE_COLORS } from './bed.js';

export const LANES = ['club.lane1', 'club.lane2', 'club.lane3', 'club.lane4'];
const fmt = n => Math.round(n).toLocaleString('en-US');
/** Is this a phone in the hand? The kernel only knows after the first finger on the world itself. */
export const byTouch = app => app.input.device === 'touch' || (app.input.device !== 'pad' && matchMedia('(pointer: coarse)').matches);
const WORDS = { perfect: 'PERFECT', good: 'GOOD', close: 'CLOSE', miss: 'MISSED' };

/** do: { pick(song, level), ready(), timing(), leave(), again(), press(lane, event), release(lane, event) } */
export function createScreen(club, act) {
  const { app } = club, { h, icon } = app.ui, ID = 'club.lanes';
  let root = null, live = null, view = '';

  /** Opens the takeover if need be and puts one view into it. */
  function mount(name, ...children) {
    view = name;
    if (!root) app.ui.screen(ID, el => {
      root = el;
      el.classList.add('club-lanes-screen');
      el.addEventListener('escape', e => { e.preventDefault(); act.leave(); });
      el.addEventListener('ui:pad', e => { if (view === 'play') { e.preventDefault(); if (e.detail.button === 'Start' || e.detail.button === 'Back') act.leave(); } else if (e.detail.button === 'B' && !e.detail.repeat) { e.preventDefault(); act.leave(); } });
      return () => { root = null; };
    });
    root.replaceChildren(...children.filter(Boolean));
    root.dataset.view = name;
    (root.querySelector('[data-autofocus]') ?? root).focus({ preventScroll: true });
  }
  const board = list => (list.length
    ? h('ol.club-lanes-board', null, list.map((e, i) => h('li', { class: e.id === app.store.get('me')?.id ? 'is-me' : '' }, h('span', null, `${i + 1}`), h('b', null, e.name), h('span.num', null, fmt(e.score)))))
    : h('p.club-lanes-none', null, 'No score yet. The first place is free.'));

  // ── choosing ────────────────────────────────────────────────────────────
  /** m: { song, level, mine, top, ready, rival (public player or null), quiet } */
  function choose(m) {
    if (view !== 'choose' || !live) {
      const songs = SONGS.map(s => {
        const best = h('span.club-lanes-best');
        const el = h('button.club-lanes-song', { style: { '--tone': s.color }, onclick: () => act.pick(s.id, live.m.level) }, h('i'),
          h('span.club-lanes-names', null, h('strong', null, s.title), h('small', null, `${s.mood}, ${s.bpm} beats a minute`)), best);
        return { s, el, best };
      });
      const levels = CHART.levels.map(id => ({ id, el: h('button', { onclick: () => act.pick(live.m.song, id) }, LEVELS[id].title) }));
      const about = h('p.club-lanes-about'), top = h('div'), rival = h('p.club-lanes-rival'), quiet = h('p.club-lanes-quiet', null, 'Your music is off, so you will play by sight.');
      const go = h('button.primary.big', { 'data-autofocus': '', onclick: () => act.ready() });
      live = { m, songs, levels, about, top, rival, quiet, go };
      mount('choose', h('section.club-lanes-panel', { 'aria-label': 'The lanes' },
        h('header', null, h('h2', null, 'THE LANES'), h('p', null, 'Pick a song. You play its tune.')),
        h('div.club-lanes-songs', { role: 'group', 'aria-label': 'Songs' }, songs.map(s => s.el)),
        h('div.club-lanes-side', null,
          h('div.seg', { role: 'group', 'aria-label': 'Level' }, levels.map(l => l.el)), about,
          h('h3', null, 'Best on this level'), top, rival, quiet),
        h('footer', null, go, h('button', { onclick: () => act.timing() }, icon('timer'), 'Timing'), h('button.ghost', { onclick: () => act.leave() }, 'Leave'))));
    }
    live.m = m;
    for (const { s, el, best } of live.songs) {
      const score = m.mine[`${s.id}|${m.level}`];
      el.setAttribute('aria-pressed', String(s.id === m.song));
      best.replaceChildren(...(score ? [h('small', null, 'your best'), h('b.num', null, fmt(score))] : []));
    }
    for (const l of live.levels) l.el.setAttribute('aria-pressed', String(l.id === m.level));
    live.about.textContent = `${LEVELS[m.level].about}. Up to ${fmt(LEVELS[m.level].top)} points.`;
    live.top.replaceChildren(board(m.top));
    live.quiet.hidden = !m.quiet;
    live.rival.hidden = !m.rival;
    if (m.rival) live.rival.replaceChildren(h('b', { style: { color: m.rival.color } }, m.rival.name), m.rival.ready ? ` is ready, on ${LEVELS[m.rival.level].title}.` : ` stands opposite, on ${LEVELS[m.rival.level].title}.`);
    live.go.disabled = m.ready;
    live.go.textContent = m.ready ? `Waiting for ${m.rival?.name ?? 'the start'}` : m.rival ? 'I am ready' : 'Play';
  }

  // ── playing ─────────────────────────────────────────────────────────────
  /** m: { song, level, rival } */
  function play(m) {
    const song = songOf(m.song), touch = byTouch(app);
    const score = h('b.num', null, '0'), bar = h('i'), streak = h('p.club-lanes-streak'), word = h('p.club-lanes-word', { 'aria-hidden': 'true' }), count = h('p.club-lanes-count', { role: 'status' });
    const rivalScore = h('b.num', null, '0'), lead = h('span');
    const fields = LANES.map((id, i) => {
      const cap = h('kbd', null, touch ? '' : app.input.glyph(id)), el = h('div.club-lanes-field', { style: { '--tone': LANE_COLORS[i] } }, cap);
      el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture?.(e.pointerId); act.press(i, e); });
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(type, e => act.release(i, e));
      return el;
    });
    const rival = m.rival && h('div.club-lanes-plate.is-rival', { style: { '--tone': m.rival.color } }, h('span', null, m.rival.name), rivalScore, lead);
    mount('play', ...fields, streak, word, count,
      h('div.club-lanes-plate.is-song', null, h('span', null, song.title), h('small', null, LEVELS[m.level].title), h('div.club-lanes-bar', null, bar)),
      h('div.club-lanes-plate.is-score', null, h('span', null, 'Score'), score), rival,
      h('button.small.club-lanes-out', { tabindex: '-1', onclick: () => act.leave() }, touch ? 'Leave' : app.input.device === 'pad' ? 'Leave (Menu)' : 'Leave (Esc)'));
    live = { score, bar, streak, word, count, fields, rivalScore, lead, rival, shown: 0, mine: 0, theirs: 0, percent: -1, said: null, calm: club.calm() };
    root.classList.toggle('is-touch', touch);
    place(spots);
  }

  let spots = null;
  /** Where the four buttons of the table are in the window: [x, y, half width] in px each. The key caps stand there, the fields around them. */
  function place(next) {
    spots = next;
    if (view !== 'play' || !live || !next) return;
    const wide = root.clientWidth;
    live.fields.forEach((el, i) => {
      const [x, y, half] = next[i], left = i ? (next[i - 1][0] + x) / 2 : 0, right = i < 3 ? (x + next[i + 1][0]) / 2 : wide;
      el.style.left = `${left}px`; el.style.width = `${right - left}px`;
      el.style.setProperty('--x', `${x - left}px`); el.style.setProperty('--y', `${y}px`); el.style.setProperty('--half', `${half}px`);
    });
    const mid = (next[1][0] + next[2][0]) / 2;
    for (const el of [live.streak, live.word, live.count]) el.style.left = `${mid}px`;
  }
  function replay(el, name) { el.classList.remove(name); void el.offsetWidth; el.classList.add(name); }

  const during = {
    count(n) {
      if (view !== 'play' || live.said === n) return;
      live.said = n;
      live.count.textContent = n;
      live.count.classList.toggle('is-words', String(n).length > 2);
      if (n && !live.calm) replay(live.count, 'is-new');
    },
    progress(part) {
      if (view !== 'play') return;
      const p = Math.floor(part * 200);
      if (p !== live.percent) { live.percent = p; live.bar.style.transform = `scaleX(${p / 200})`; }
    },
    score(r) {
      if (view !== 'play') return;
      live.score.textContent = fmt(r.score); live.mine = r.score;
      live.streak.textContent = r.streak >= 5 ? `${r.streak} in a row` : '';
      during.gap();
    },
    rival(p) {
      if (view !== 'play' || !live.rival || !p) return;
      live.theirs = p.score; live.rivalScore.textContent = fmt(p.score); live.rival.classList.toggle('is-gone', !!p.gone);
      if (p.gone) live.lead.textContent = 'has left'; else during.gap();
    },
    gap() {
      if (!live.rival || live.rival.classList.contains('is-gone')) return;
      const d = live.mine - live.theirs;
      live.lead.textContent = d === 0 ? 'same score as you' : d > 0 ? `${fmt(d)} behind you` : `${fmt(-d)} ahead of you`;
    },
    hit(g, off) {
      if (view !== 'play') return;
      live.word.dataset.grade = g.id;
      live.word.replaceChildren(WORDS[g.id], ...(g.id === 'good' || g.id === 'close' ? [h('small', null, off < 0 ? 'early' : 'late')] : []));
      replay(live.word, live.calm ? 'is-still' : 'is-new');
    },
    down(lane, on) { if (view === 'play') live.fields[lane].classList.toggle('is-down', on); },
  };

  // ── the result ──────────────────────────────────────────────────────────
  /** r: the message club.lanes.result, me: { name, color } */
  function result(r, rivalColor) {
    const stamp = stampOf(r.part), c = r.counts, rows = [...GRADES, MISS].map(g => h('div', { 'data-grade': g.id }, h('dt', null, WORDS[g.id].charAt(0) + WORDS[g.id].slice(1).toLowerCase()), h('dd.num', null, fmt(c[g.id] ?? 0))));
    const won = r.rival && (r.score > r.rival.score ? 'You win' : r.score < r.rival.score ? `${r.rival.name} wins` : 'A draw'), most = r.rival ? Math.max(r.score, r.rival.score, 1) : 1;
    const beam = (name, score, color) => h('div.club-lanes-beam', { style: { '--tone': color, '--part': `${score / most * 100}%` } }, h('span', null, name), h('b.num', null, fmt(score)), h('i'));
    const news = [r.full && c.miss === 0 ? 'Every light hit' : null, r.best ? 'Your best so far' : null, r.rank > 0 && r.rank <= 100 ? `Place ${r.rank} on the board` : null].filter(Boolean);
    live = null;
    mount('result', h('section.club-lanes-panel.is-result', { 'aria-label': 'Result' },
      h('header', null, h('h2', { class: `is-${stamp.id}` }, stamp.title), h('p', null, `${songOf(r.song).title}, ${LEVELS[r.level].title}. ${stamp.words}`)),
      h('div.club-lanes-main', null,
        r.rival ? h('div.club-lanes-duel', null, h('strong', null, won), beam('You', r.score, 'var(--bulb)'), beam(r.rival.name, r.rival.score, rivalColor ?? 'var(--teal)'))
          : h('p.club-lanes-total', null, h('b.num', null, fmt(r.score)), h('span', null, 'points')),
        news.length ? h('ul.club-lanes-news', null, news.map(n => h('li', null, n))) : null,
        r.coins ? h('p.club-lanes-coins', null, h('span.coins', null, `+${r.coins}`), ' for playing') : null),
      h('div.club-lanes-side', null, h('dl.club-lanes-counts', null, rows, h('div', null, h('dt', null, 'Longest streak'), h('dd.num', null, fmt(r.streak)))), h('h3', null, 'Best on this level'), board(r.top)),
      h('footer', null, h('button.primary.big', { 'data-autofocus': '', onclick: () => act.again() }, 'Again'), h('button', { onclick: () => act.other() }, 'Another song'), h('button.ghost', { onclick: () => act.leave() }, 'Leave'))));
  }

  return {
    choose, play, result, place, during,
    get view() { return view; },
    close() { view = ''; live = null; if (root) app.ui.screen(ID, null); root = null; },
  };
}
