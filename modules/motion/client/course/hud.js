// The clock of a run, the sign at its end, and the table of records as a page. Only there while somebody runs. Owner: W03.5.
import { HUD, MEDALS } from '../../shared/ids.js';
import { FLIGHT, TIMES, clockText, medalOf, splitText } from '../../shared/defs/course.js';

const SPLIT_MS = 2600, RESULT_MS = 6500;
const NAMES = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };

export function createHud(app, state, { again, quit }) {
  const { ui } = app, { h } = ui, el = {};
  let part = null, splitTimer = 0, sign = null;             // sign: { cancelled, go } of the last result, waiting in line or on the screen

  const medalIcon = (medal, big = false) => h('span', { class: `motion-medal is-${medal || 'none'}${big ? ' is-big' : ''}`, 'aria-hidden': 'true' }, h('i'));
  const key = (id, text, run) => h('button.ghost.small', { type: 'button', onclick: run }, h('kbd', null, app.input.glyph(id)), text);

  // ── the clock ───────────────────────────────────────────────────────────
  function mount(root) {
    el.name = h('header.motion-run-name'); el.gate = h('span.motion-run-gate'); el.time = h('strong.motion-run-time', { role: 'timer' }); el.split = h('p.motion-run-split'); el.goal = h('p.motion-run-goal');
    root.append(h('section.motion-run', { 'aria-label': 'Your run' }, h('div.motion-run-head', null, el.name, el.gate), el.time, el.split, el.goal,
      h('footer.motion-run-keys', null, key('motion.again', 'Again', again), key('motion.quit', 'Stop', quit))));
    return () => { for (const k of Object.keys(el)) delete el[k]; };
  }
  function open(run) {
    close();
    part = ui.hud({ id: 'motion.run', slot: HUD.run.slot, order: HUD.run.order, mount });
    ui.root.classList.add('motion-runs');                    // hints step aside for the keys, course.css
    el.name.textContent = FLIGHT[run.course].name;
    el.box = el.name.closest('.motion-run');
    el.box.style.setProperty('--flight', FLIGHT[run.course].color);
    gate(run);
    goal(run);
  }
  function close() { clearTimeout(splitTimer); part?.remove(); part = null; ui.root.classList.remove('motion-runs'); }

  function gate(run) { if (part) el.gate.textContent = `${run.gate} / ${run.of}`; }
  /** What there is to win: the next better medal than one's own best, or that best itself. */
  function goal({ course, best }) {
    const have = best ? MEDALS.indexOf(medalOf(course, best)) : -1, next = !best || have < 0 ? 2 : have - 1;
    if (next >= 0) el.goal.replaceChildren(medalIcon(MEDALS[next]), `${NAMES[MEDALS[next]]} ${clockText(TIMES[course][next])}`); else el.goal.replaceChildren(medalIcon('gold'), `Your best ${clockText(best)}`);
  }
  /** ms against one's own best at the same gate. */
  function split(ms) {
    if (!part) return;
    el.split.textContent = splitText(ms);
    el.split.className = `motion-run-split is-on ${ms <= 0 ? 'is-fast' : 'is-slow'}`;
    clearTimeout(splitTimer);
    splitTimer = setTimeout(() => { if (part) el.split.className = 'motion-run-split'; }, SPLIT_MS);
  }
  let shown = '';
  function tick() {
    if (!part) return;
    const text = clockText(app.net.now() - state.run.startedAt);
    if (text !== shown) el.time.textContent = shown = text;
  }

  // ── the end ─────────────────────────────────────────────────────────────
  function verdict({ course, ms, medal, best, before }) {
    if (!before) return 'Your first time on this flight.';
    if (best) return `${clockText(before - ms)} faster than you ever were.`;
    return ms === before ? 'Exactly your best. Twice.' : `${clockText(ms - before)} behind your best, ${clockText(before)}.`;
  }
  /** The next better medal; with gold the next place on the table, and at the top of it the ghost. */
  function toNext({ course, ms, medal, rank }) {
    const i = medal ? MEDALS.indexOf(medal) - 1 : 2;
    if (i < 0) return rank > 1 ? `Next: place ${rank - 1}` : 'Next: your own ghost';
    return `${clockText(ms - TIMES[course][i])} to ${NAMES[MEDALS[i]].toLowerCase()}`;
  }
  function result(d) {
    clear();
    const mine = sign = { cancelled: false, go: null };
    ui.banner(({ layer, end }) => {
      if (mine.cancelled) { end(); return; }
      const next = toNext(d), label = d.medal ? `${NAMES[d.medal]}, flight ${FLIGHT[d.course].name}` : `Flight ${FLIGHT[d.course].name}`;
      const el = h('div.motion-result', { role: 'status', style: { '--flight': FLIGHT[d.course].color } },
        medalIcon(d.medal, true),
        h('div.motion-result-main', null, h('span.motion-result-label', null, label), h('strong.motion-result-time', null, clockText(d.ms)), h('span.motion-result-line', null, verdict(d))),
        h('div.motion-result-side', null, d.rank ? h('span', null, d.best ? '' : 'Your best: ', h('b', null, `Place ${d.rank}`), ' on the table') : null, h('span', null, next),
          h('span', null, h('kbd', null, app.input.glyph('motion.again')), 'for another go')));       // on a phone the key itself is called Again
      layer.append(el);
      const timer = setTimeout(() => mine.go(), RESULT_MS);
      mine.go = () => { mine.go = null; clearTimeout(timer); el.classList.add('is-leaving'); setTimeout(() => { el.remove(); end(); }, 260); };
    });
  }
  /** The sign makes room as soon as the next run begins or the world is left. */
  function clear() { if (sign) { sign.cancelled = true; sign.go?.(); sign = null; } }

  // ── the table ───────────────────────────────────────────────────────────
  const page = ui.panel({
    id: 'motion.records', title: 'Records', icon: 'timer', size: 'md',
    mount(root, course = 'stairs') {
      let on = true, asked = '';
      const tabs = h('div.tabs', { role: 'tablist' }), body = h('div.motion-table'), buttons = new Map();
      for (const [id, { name }] of Object.entries(FLIGHT)) { const b = h('button', { type: 'button', role: 'tab', onclick: () => show(id) }, name); buttons.set(id, b); tabs.append(b); }
      root.append(tabs, body);
      async function show(id) {
        asked = id;
        for (const [k, b] of buttons) b.setAttribute('aria-selected', String(k === id));
        try {
          const d = await state.board(id);
          if (on && asked === id) body.replaceChildren(...table(id, d));
        } catch (err) { if (on && asked === id) body.replaceChildren(h('p.motion-table-empty', null, err.message)); }
      }
      show(course);
      return () => { on = false; };
    },
  });
  function table(id, { medals, mine, top }) {
    const me = app.store.get('me'), row = r => h('li', { class: r.rank === mine?.rank ? 'is-me' : '' }, h('span.motion-table-rank', null, String(r.rank)), h('b', null, r.initials), h('span.motion-table-name', null, r.name), medalIcon(medalOf(id, r.ms)), h('span.motion-table-time', null, clockText(r.ms)));
    const rows = top.map(row);
    if (mine && !top.some(r => r.rank === mine.rank)) rows.push(h('li.motion-table-gap', { 'aria-hidden': 'true' }), row({ ...mine, name: me?.name ?? 'You', initials: me?.initials ?? '' }));
    return [
      h('p.motion-table-line', null, FLIGHT[id].line),
      h('ul.motion-table-medals', null, MEDALS.map((m, i) => h('li', { class: mine && mine.ms <= medals[i] ? 'is-won' : '' }, medalIcon(m), h('span', null, NAMES[m]), h('b', null, clockText(medals[i]))))),
      rows.length ? h('ol.motion-table-rows', null, rows) : h('p.motion-table-empty', null, 'Nobody has finished this flight yet. YOU\u2019VE GOT NEXT.'),
    ];
  }

  return { open, close, gate, split, tick, result, clear, records: course => page.open(course) };
}
