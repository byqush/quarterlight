// The grid of a sequencer: sixteen steps, eight notes. One taps or draws lights into it, alone or together, while it plays.
// Every light travels alone and the server puts it into the rows as they are then, so nobody wipes out what a friend taps in the same moment.
import { MSG, PROP } from '../../shared/ids.js';
import { CHANNELS, INSTRUMENTS, PER_BEAT, REFUSED, ROWS, STEPS, WIRELESS, lit, stepAt } from '../../shared/defs/make.js';
import { toneOf } from './notes.js';

const ICONS = { felt: 'piano', bell: 'bell', pluck: 'guitar', bass: 'audio-lines', drums: 'drum' };
const TEMPO = [50, 180], REST_MS = 260;
const DIRS = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], Up: [1, 0], Down: [-1, 0], Left: [0, -1], Right: [0, 1] };
const EMPTY = Array(ROWS).fill('0'.repeat(STEPS));

/** A pattern worth keeping, by chance: strong steps are likelier, a melody moves in small steps, drums know their places. */
export function surprise(instrument, rnd = Math.random) {
  const cells = Array.from({ length: ROWS }, () => Array(STEPS).fill('0')), on = (row, step) => { cells[row][step] = '1'; };
  if (instrument === 'drums') {
    const kick = [[0, 8], [0, 4, 8, 12], [0, 6, 8], [0, 7, 10]][Math.floor(rnd() * 4)];
    for (const s of kick) on(0, s);
    for (const s of [4, 12]) on(rnd() < 0.5 ? 1 : 2, s);
    for (let s = 0; s < STEPS; s++) if (s % 2 === 0 ? rnd() < 0.8 : rnd() < 0.25) on(s % 4 === 2 && rnd() < 0.4 ? 7 : rnd() < 0.75 ? 6 : 5, s);
    if (rnd() < 0.6) on(4, 3 + 4 * Math.floor(rnd() * 3));
    if (rnd() < 0.5) { on(3, 14); on(3, 15); }
  } else {
    const low = instrument === 'bass';
    let row = Math.floor(rnd() * 5);
    for (let s = 0; s < STEPS; s++) {
      if (rnd() > (s === 0 ? 1 : s % 4 === 0 ? 0.75 : s % 2 === 0 ? 0.5 : 0.14)) continue;
      on(row, s);
      if (!low && s % 8 === 0 && row + 2 < ROWS) on(row + 2, s);
      row = Math.min(ROWS - 1, Math.max(0, row + Math.round((rnd() - 0.5) * 5)));
    }
  }
  return cells.map(r => r.join(''));
}

export function createGrid(club, player, sounds) {
  const { app } = club, { h, icon } = app.ui;

  function mount(el, id) {
    let prop = app.props.get(id);
    if (!prop) { queueMicrotask(() => panel.close()); return undefined; }
    const mine = new Map(), cells = [], labels = [], offs = [];           // mine: cells that are on their way to the server, "row:step" -> { on, n }
    let notes = [], painting = null, column = -1, bright = [], waiting = {}, timer = 0, before = null, said = '', told = 0, sent = 0;
    const builder = () => app.player.can('build'), may = () => builder() || prop.data.open;
    const shown = (row, step) => mine.get(`${row}:${step}`)?.on ?? lit(prop.data.rows, row, step);

    // ── the lights ────────────────────────────────────────────────────────
    const board = h('div.club-grid', { role: 'grid', 'aria-label': 'Steps', onpointerdown: press, onpointermove: drag, onpointerup: lift, onpointercancel: lift, onkeydown: keys });
    const head = h('i.club-grid-now', { 'aria-hidden': 'true' });
    for (let row = ROWS - 1; row >= 0; row--) {
      labels[row] = h('span.club-grid-label', { style: `grid-row:${ROWS - row};grid-column:1` });
      board.append(labels[row]);
      cells[row] = Array.from({ length: STEPS }, (_, step) => {
        const b = h('button.club-cell', { type: 'button', tabindex: row === 0 && step === 0 ? 0 : -1, class: Math.floor(step / PER_BEAT) % 2 ? 'is-even' : '', style: `grid-row:${ROWS - row};grid-column:${step + 2}` });
        b.dataset.row = row; b.dataset.step = step;
        board.append(b);
        return b;
      });
    }
    board.append(head);
    const line = h('p.club-grid-line', { role: 'status' });

    function draw(row, step, news) {
      const b = cells[row][step], on = shown(row, step), was = b.getAttribute('aria-pressed') === 'true';
      b.setAttribute('aria-pressed', on);
      if (news && on && !was) { b.classList.remove('is-new'); void b.offsetWidth; b.classList.add('is-new'); }
    }
    function drawAll(news) { for (let row = 0; row < ROWS; row++) for (let step = 0; step < STEPS; step++) draw(row, step, news); }
    function name() {
      notes = player.notesOf(prop.data);
      notes.forEach((what, row) => {
        labels[row].textContent = what.label;
        const tone = toneOf(what);
        labels[row].style.setProperty('--tone', tone);
        cells[row].forEach((b, step) => { b.style.setProperty('--tone', tone); b.setAttribute('aria-label', `${what.label}, step ${step + 1}`); });
      });
    }

    async function set(row, step, on) {
      if (shown(row, step) === on) return;
      const key = `${row}:${step}`, n = ++sent;
      mine.set(key, { on, n });
      draw(row, step);
      if (on) { const v = sounds.voice(prop.data.instrument, notes[row]); app.audio.play(v.id, { volume: 0.4, rate: v.rate, when: club.now() }); } else app.audio.play('ui:click', { volume: 0.5, rate: 0.8 });
      try { await app.net.request(MSG.step, { id, row, step, on }); } catch (err) { say(err.message, true); }
      if (mine.get(key)?.n === n) { mine.delete(key); draw(row, step); }      // from here on only what the server knows counts
    }
    /** Nobody is left guessing why nothing happens. */
    function refused() { say(REFUSED, true); app.audio.play('ui:error', { volume: 0.6 }); }

    const cellOf = target => (target?.classList?.contains('club-cell') && board.contains(target) ? target : null);
    function press(e) {
      const b = cellOf(e.target);
      if (!b || e.button > 0) return;
      e.preventDefault();
      focus(b);
      if (!may()) { refused(); return; }
      painting = b.getAttribute('aria-pressed') !== 'true';
      board.setPointerCapture(e.pointerId);
      set(+b.dataset.row, +b.dataset.step, painting);
    }
    function drag(e) {
      if (painting === null) return;
      const b = cellOf(document.elementFromPoint(e.clientX, e.clientY));
      if (b) set(+b.dataset.row, +b.dataset.step, painting);
    }
    function lift() { painting = null; }

    function focus(b) {
      const old = board.querySelector('.club-cell[tabindex="0"]');
      if (old) old.tabIndex = -1;
      b.tabIndex = 0;
      b.focus({ preventScroll: true });
    }
    /** One step in the grid; false at its edge, where the common navigation takes over. */
    function go(b, dir) {
      const next = cells[+b.dataset.row + dir[0]]?.[+b.dataset.step + dir[1]];
      if (!next) return false;
      focus(next);
      return true;
    }
    function toggle(b) { if (may()) set(+b.dataset.row, +b.dataset.step, b.getAttribute('aria-pressed') !== 'true'); else refused(); }
    function keys(e) {
      const b = cellOf(e.target);
      if (!b) return;
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) toggle(b); } else if (DIRS[e.key] && !e.ctrlKey && !e.altKey && go(b, DIRS[e.key])) { e.preventDefault(); e.stopPropagation(); }
    }
    board.addEventListener('ui:pad', e => {
      const b = cellOf(e.target);
      if (!b) return;
      if (e.detail?.button === 'A') { e.preventDefault(); if (!e.detail.repeat) toggle(b); } else if (DIRS[e.detail?.button] && go(b, DIRS[e.detail.button])) e.preventDefault();
    });
    board.addEventListener('click', e => { if (cellOf(e.target)) e.preventDefault(); });

    // ── the controls ──────────────────────────────────────────────────────
    async function change(data) { try { await app.props.update(id, { data }); } catch (err) { say(err.message, true); refresh(); } }
    function soon(data) { Object.assign(waiting, data); clearTimeout(timer); timer = setTimeout(flush, REST_MS); }
    function flush() { clearTimeout(timer); const data = waiting; waiting = {}; if (Object.keys(data).length && app.props.get(id)) change(data); }

    const run = h('button.club-grid-run', { type: 'button', onclick: () => change({ on: !prop.data.on }) });
    const tempoOut = h('output.num'), tempo = h('input', { type: 'range', min: TEMPO[0], max: TEMPO[1], step: 1, 'aria-label': 'Beats a minute', oninput: () => { speed(+tempo.value); soon({ bpm: +tempo.value }); } });
    const speed = v => { tempoOut.textContent = v; tempo.value = v; tempo.style.setProperty('--fill', `${(v - TEMPO[0]) / (TEMPO[1] - TEMPO[0]) * 100}%`); };
    const pick = (label, list, key, face) => h('div.seg', { role: 'group', 'aria-label': label, 'data-key': key }, list.map(o => h('button', { type: 'button', 'data-value': o.value, title: o.label, 'aria-label': o.label, onclick: () => change({ [key]: o.value }) }, face(o))));
    const kind = pick('Instrument', INSTRUMENTS, 'instrument', o => [icon(ICONS[o.value], 18), h('span', null, o.label)]);
    const lane = pick('Speakers it plays through', CHANNELS, 'channel', o => h('i.club-lane', { style: `--tone:${player.color(o.value)}` }));
    const open = h('button.chip', { type: 'button', onclick: () => change({ open: !prop.data.open }) }, icon('users', 16), 'Everybody may play');
    const rewrite = rows => { before = prop.data.rows; change({ rows }).then(refresh); };
    const dice = h('button.small', { type: 'button', onclick: () => rewrite(surprise(prop.data.instrument)) }, icon('dices', 16), 'Surprise me');
    const clear = h('button.small', { type: 'button', onclick: () => rewrite(EMPTY) }, icon('eraser', 16), 'Clear');
    const back = h('button.small.ghost', { type: 'button', onclick: () => { const rows = before; before = null; change({ rows }).then(refresh); } }, icon('undo-2', 16), 'Put it back');
    const desk = h('div.club-grid-desk', null, run, h('label.club-grid-tempo', null, h('span.label', null, 'Tempo'), tempo, tempoOut), kind);
    const shelf = h('div.club-grid-shelf', null, h('div.club-grid-lanes', null, h('span.label', null, 'Speakers'), lane), open, h('span.grow'), back, dice, clear);

    /** The line under the grid: what is going on, or for a while why something did not work. */
    function say(text, bad = false) {
      if (bad) told = performance.now();
      else if (performance.now() - told < 3500) return;
      if (text === said) return;
      said = text;
      line.textContent = text;
      line.classList.toggle('is-bad', bad);
    }
    function news() {
      const { data } = prop, boxes = [...player.speakers.values()].filter(b => b.source?.prop.id === id).length;
      if (!may()) return `${REFUSED} You can listen, and look over their shoulder.`;
      if (!data.on) return builder() ? 'It stands still. Press Start and it falls into step with everything around it.' : 'It stands still. A builder can start it.';
      if (data.rows.every(t => !t.includes('1'))) return 'Tap a light, or draw a line of them. The bright column is what you hear right now.';
      if (!builder()) return 'Everybody may play here: what you tap, all of you hear.';
      return boxes ? `Everybody hears it through ${boxes === 1 ? 'one speaker' : `${boxes} speakers`}.` : `No speaker of this colour within ${WIRELESS} metres, so it sounds by itself.`;
    }
    function refresh() {
      const { data } = prop, own = builder();
      desk.hidden = shelf.hidden = !own;
      board.classList.toggle('is-locked', !may());
      run.replaceChildren(icon(data.on ? 'square' : 'play', 18), data.on ? 'Stop' : 'Start');
      run.className = `club-grid-run ${data.on ? '' : 'primary'}`;
      if (!('bpm' in waiting)) speed(data.bpm);
      for (const seg of [kind, lane]) for (const b of seg.children) b.setAttribute('aria-pressed', b.dataset.value === data[seg.dataset.key]);
      open.setAttribute('aria-pressed', data.open);
      back.hidden = !before;
      clear.disabled = data.rows.every(t => !t.includes('1'));
      board.style.setProperty('--lane', player.color(data.channel));
      say(news());
    }

    // ── in time ───────────────────────────────────────────────────────────
    let look = 0;
    offs.push(app.engine.onUpdate(() => {
      const { on, bpm } = prop.data, step = on ? ((Math.floor(stepAt(club.now(), bpm)) % STEPS) + STEPS) % STEPS : -1;
      if (step !== column) {
        for (const b of bright) b.classList.remove('is-hit');
        bright = [];
        column = step;
        head.hidden = step < 0;
        if (step >= 0) {
          head.style.gridColumn = step + 2;
          for (let row = 0; row < ROWS; row++) if (shown(row, step)) { cells[row][step].classList.add('is-hit'); bright.push(cells[row][step]); }
        }
      }
      if (++look % 40 === 0) refresh();
    }));
    offs.push(app.bus.on('prop:update', ({ prop: p, patch }) => {
      if (p.id !== id || !patch.data) return;
      prop = p;
      if ('instrument' in patch.data) name();
      if ('rows' in patch.data) drawAll(true);
      refresh();
    }));
    offs.push(app.bus.on('prop:remove', ({ prop: p }) => { if (p.id === id) { waiting = {}; panel.close(); app.ui.toast('Somebody took the sequencer away.', { icon: 'grid-3x3' }); } }));
    offs.push(app.bus.on('world:leave', () => { waiting = {}; panel.close(); }));

    el.append(h('div.club-grid-page', null, desk, board, line, shelf));
    name(); drawAll(); refresh();
    if (app.input.device === 'pad' || app.input.device === 'keyboard') queueMicrotask(() => focus(cells[ROWS - 1][0]));
    return () => { flush(); for (const off of offs) off(); };
  }

  const panel = app.ui.panel({ id: 'club.sequencer', title: 'Step sequencer', icon: 'grid-3x3', size: 'lg', mount });
  return { open(prop) { if (prop.type === PROP.sequencer) panel.open(prop.id); }, panel };
}
