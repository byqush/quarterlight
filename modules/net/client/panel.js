// The network panel under the performance panel (F3), and the small sign for a poor line. Owner: W08.5.
//
// createPanel(c) -> { shown() -> boolean }      true while the network panel can be seen
//
// Nothing here runs per frame. The panel comes and goes with the performance panel, is drawn when traffic.js has taken a look, once a second,
// and asks the server how it is doing only while somebody can see the answer.
import { gradeOf } from '../shared/messages.js';

const ASK_EVERY = 2000, OLD = 7000;      // ms between two questions to the server, and after which its last answer is no longer shown
const TICK_BUDGET = 4, TICK_LENGTH = 50; // ms one step of the server may take by the budget, and ms until the next one is due
const KINDS = 5, REFUSED = 5;
const POOR_FOR = 5000, WELL_FOR = 4000;  // ms a line has to be poor before the sign appears, and well again before it leaves
const MARGIN = 1.25;                     // well again means: by a quarter better than the limit
const PAUSE = 3500;                      // ms without a look: the page was asleep, and nobody knows what the line was like
const SCALES = [50, 100, 200, 400, 800, 1600, 3200];

const GRADES = { good: 'Good', fair: 'Fair', poor: 'Poor', gone: 'Offline' };
const REASONS = { speed: 'too fast', jump: 'jumped', wall: 'through a wall', rise: 'too high', hover: 'hovered', fly: 'flew', outside: 'outside', frames: 'broken messages', flood: 'far too many messages' };

// ── what travels over the line, in plain words ────────────────────────────
const KERNEL_KINDS = {
  snap: 'People moving', pstate: 'Your steps', estate: 'What you drive', edits: 'Blocks', chunk: 'The ground', answer: 'Answers', kept: 'Sent again',
  clock: 'Clock', hello: 'Greeting', travel: 'Travel', resume: 'Coming back', state: 'Things that change', notice: 'Notices', me: 'About you', wallet: 'Coins', items: 'Your things',
  'edit.reject': 'Blocks', 'you.warp': 'Your place', 'you.impulse': 'Your place', respawn: 'Your place', 'client.error': 'Error reports',
};
const GROUPS = { world: 'The world', player: 'People coming, going', prop: 'Placed things', ent: 'Moving things', me: 'About you' };
const MODULE_BINARY = [[32, 39, 'build'], [40, 47, 'race'], [48, 55, 'arena'], [56, 63, 'arcade'], [64, 71, 'social'], [72, 79, 'club'], [80, 87, 'folk']];      // the ranges of docs/CONTRACT.md

/** titleOf(id) is the title of a module, or nothing. */
export function wordsOf(kind, titleOf = () => null) {
  if (typeof kind === 'number') {
    const owner = MODULE_BINARY.find(([from, to]) => kind >= from && kind <= to)?.[2];
    return owner === 'social' ? 'Voices' : (owner && titleOf(owner)) || 'Other things';
  }
  if (Object.hasOwn(KERNEL_KINDS, kind)) return KERNEL_KINDS[kind];
  const group = kind.split('.')[0];
  if (Object.hasOwn(GROUPS, group)) return GROUPS[group];
  return group === 'net' ? 'This panel, rooms of the world' : titleOf(group) || 'Other things';
}

/** Kinds with the same words count together: nobody cares that somebody coming and somebody going are two messages. */
export function largest(kinds, titleOf, most = KINDS) {
  const sums = new Map();
  for (const { way, kind, bytes } of kinds) {
    const words = wordsOf(kind, titleOf), key = `${way} ${words}`, sum = sums.get(key);
    if (sum) sum.bytes += bytes; else sums.set(key, { way, words, bytes });
  }
  return [...sums.values()].sort((a, b) => b.bytes - a.bytes).slice(0, most);
}

// ── when the sign for a poor line stands there ────────────────────────────
/** step(line, now) -> whether it stands. It takes a while to come and a while to go, so a line on the edge does not make it blink. */
export function createVerdict() {
  let shown = false, from = null, last = -Infinity;          // from: when the reason to change our mind began
  const clear = () => { shown = false; from = null; };
  return {
    clear,
    step(line, now) {
      if (!line.online) { clear(); last = now; return false; }                      // offline has a sign of its own
      if (now - last > PAUSE) from = null;
      last = now;
      const wants = shown ? gradeOf({ ...line, ping: line.ping * MARGIN, jitter: line.jitter * MARGIN, late: line.late * MARGIN }) !== 'poor' : gradeOf(line) === 'poor';
      if (!wants) from = null;
      else if (from === null) from = now;
      else if (now - from >= (shown ? WELL_FOR : POOR_FOR)) { shown = !shown; from = null; }
      return shown;
    },
  };
}
/** The worst side of the line in one sentence. alone: nobody else is here, so there is no word about others, and an unsteady line is nothing one could notice: ''. */
export function complaint({ ping, jitter, late }, alone = false) {
  const slow = ping / 350, rough = Math.max(jitter / 150, late / 0.25);
  if (alone) return slow >= rough ? 'Your connection is slow.' : '';
  return slow >= rough ? 'Your connection is slow. The others see you late.' : 'Your connection is unsteady. The others may move in jumps.';
}

const kb = v => `${v > 0 && v < 50 ? '< 0.1' : (v / 1000).toFixed(v >= 99950 ? 0 : 1)} kB/s`;
const ms = v => `${v.toFixed(v >= 99.95 ? 0 : 1)} ms`;
const percent = v => `${v > 0 && v < 0.01 ? '< 1' : Math.round(v * 100)} %`;
const count = v => v.toLocaleString('en-US');

export function createPanel(c) {
  const { app } = c, { ui, net } = app, { h } = ui;
  let part = null, view = null;                               // the part of the HUD, and what is inside
  let health = null, healthAt = -Infinity, askedAt = -Infinity, asking = false;

  const titleOf = id => app.modules.get(id)?.title;
  const slot = ui.root.querySelector('.hud-slot.at-left');
  /** False also behind F8, while travelling and in a tab nobody looks at. */
  const visible = () => Boolean(view) && !document.hidden && view.box.checkVisibility({ visibilityProperty: true });

  // ── the panel ───────────────────────────────────────────────────────────
  function mount(el) {
    const cells = {};
    const line = (key, label) => h('div.net-panel-line', null, h('span', null, label), cells[key] = h('span'));
    const grade = h('span.net-panel-grade'), canvas = h('canvas', { 'aria-hidden': 'true' }), scale = h('span.net-panel-scale', { 'aria-hidden': 'true' });
    const kinds = Array.from({ length: KINDS }, () => {
      const words = h('span'), rate = h('span'), row = h('div.net-panel-line.net-panel-kind', { hidden: true }, h('span', null, ui.icon('arrow-down', 13), ui.icon('arrow-up', 13), words), rate);
      return { row, words, rate };
    });
    const staff = h('section.net-panel-staff', { hidden: true });
    const box = h('div.net-panel', { 'aria-label': 'Your connection' },
      h('div.net-panel-head', null, h('span', null, 'Your connection'), grade), h('div.net-panel-curve', null, canvas, scale),
      line('trip', 'There and back'), line('late', 'Late updates'), line('in', 'Coming in'), line('out', 'Going out'),
      h('section.net-panel-kinds', null, kinds.map(k => k.row)),
      h('section', null, line('usual', 'Server step'), line('slow', 'Slowest 5%'), line('here', 'People here'), line('house', 'Everybody online')), staff);
    el.append(box);
    const style = getComputedStyle(box), color = name => style.getPropertyValue(name).trim();
    view = { box, cells, grade, canvas, scale, kinds, staff, ctx: canvas.getContext('2d'), colors: { good: color('--teal'), fair: color('--bulb'), poor: color('--rose'), gone: color('--rose'), quiet: color('--line') } };
    draw(c.traffic.now());
    ask();
    return () => { view = null; };
  }

  function draw(line) {
    const { cells, grade } = view;
    view.box.dataset.grade = line.grade;
    grade.textContent = GRADES[line.grade];
    cells.trip.textContent = line.online ? `${line.ping} ms ± ${line.jitter}` : '–';
    cells.late.textContent = line.online ? percent(line.late) : '–';
    cells.in.textContent = kb(line.in);
    cells.out.textContent = kb(line.out);
    const top = largest(line.kinds, titleOf);
    view.kinds.forEach(({ row, words, rate }, i) => {
      const k = top[i];
      row.hidden = !k;
      if (!k) return;
      row.dataset.way = k.way;
      words.textContent = k.words;
      rate.textContent = kb(k.bytes);
    });
    drawHealth();
    drawCurve(c.traffic.history());
  }

  function drawHealth() {
    const { cells, staff } = view, known = health && net.online && performance.now() - healthAt < OLD ? health : null;
    cells.usual.textContent = known ? ms(known.tick.p50) : '–';
    cells.slow.textContent = known ? `${known.tick.p95.toFixed(1)} of ${TICK_BUDGET} ms` : '–';
    cells.slow.dataset.state = !known || known.tick.p95 <= TICK_BUDGET ? '' : known.tick.p95 > TICK_LENGTH / 2 ? 'poor' : 'fair';
    cells.here.textContent = known ? count(known.here) : '–';
    cells.house.textContent = known ? count(known.people) : '–';
    const list = known?.refused?.slice(0, REFUSED) ?? [];     // the server sends it to staff only
    staff.hidden = !list.length;
    staff.replaceChildren(...(list.length ? [h('div.net-panel-title', null, 'Turned back, last ten minutes'),
      ...list.map(r => h('div.net-panel-line', null, h('span', null, `${r.name}, ${REASONS[r.what] ?? r.what}`), h('span', null, `${count(r.count)}×`)))] : []));
  }

  /** The last minute: the round trip as a line, its scatter as a band around it. Now is on the right. A gap is a time without a line. */
  function drawCurve(past) {
    const { canvas, ctx, colors, scale } = view, dpr = window.devicePixelRatio || 1;
    const w = Math.round(canvas.clientWidth * dpr), hgt = Math.round(canvas.clientHeight * dpr);
    if (!w || !hgt) return;
    if (canvas.width !== w || canvas.height !== hgt) { canvas.width = w; canvas.height = hgt; } else ctx.clearRect(0, 0, w, hgt);
    const highest = past.reduce((m, p) => Math.max(m, p.ping + p.jitter), 0), top = SCALES.find(s => s >= highest * 1.1) ?? SCALES.at(-1);
    scale.textContent = `${top} ms`;
    const n = 60, step = w / (n - 1), first = n - past.length, x = i => (first + i) * step, y = v => hgt - dpr - Math.min(1, Math.max(0, v) / top) * (hgt - 2 * dpr);
    ctx.fillStyle = colors.quiet;
    ctx.fillRect(0, Math.round(y(top / 2)), w, dpr);
    ctx.lineWidth = 2 * dpr;
    ctx.lineCap = 'round';
    for (let i = 0; i < past.length; i++) {
      const p = past[i], before = past[i - 1];
      if (!p.online) { ctx.globalAlpha = 0.45; ctx.fillStyle = colors.gone; ctx.fillRect(x(i) - step, hgt - 4 * dpr, step + 1, 4 * dpr); ctx.globalAlpha = 1; continue; }
      if (!before?.online) continue;
      ctx.fillStyle = ctx.strokeStyle = colors[p.grade];
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.moveTo(x(i - 1), y(before.ping + before.jitter));
      ctx.lineTo(x(i), y(p.ping + p.jitter));
      ctx.lineTo(x(i), y(p.ping - p.jitter));
      ctx.lineTo(x(i - 1), y(before.ping - before.jitter));
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.moveTo(x(i - 1), y(before.ping));
      ctx.lineTo(x(i), y(p.ping));
      ctx.stroke();
    }
  }

  // ── asking the server ───────────────────────────────────────────────────
  async function ask() {
    const sent = performance.now();
    if (asking || !net.online || sent - askedAt < ASK_EVERY - 200) return;
    asking = true;
    askedAt = sent;
    try {
      const answer = await net.request('net.health', {}, { timeout: 5000 });
      const got = performance.now();
      if (got - sent > 0) c.traffic.note(got - sent);         // the answer itself is the closest look at the round trip we have
      health = answer;
      healthAt = got;
      if (view) drawHealth();
    } catch { /* what we know grows old and is taken off the panel */ } finally { asking = false; }
  }

  // ── coming and going with the performance panel ─────────────────────────
  function follow() {
    const wanted = Boolean(slot?.querySelector('.perf'));
    if (wanted && !part) part = ui.hud({ id: 'net.panel', slot: 'left', order: 101, mount });
    else if (!wanted && part) { const old = part; part = null; old.remove(); }
  }
  if (slot) { new MutationObserver(follow).observe(slot, { childList: true }); follow(); }
  else app.log.warn('The HUD has no place on the left, so there is no network panel');

  // ── the sign ────────────────────────────────────────────────────────────
  // The open panel says the same in numbers, so the sign stands only where the panel does not.
  const verdict = createVerdict();
  let poor = false;
  let words = null, keys = null, stands = false, alone = false;       // alone: nobody else was here when the words were chosen
  const sign = ui.hud({
    id: 'net.poor-line', slot: 'top', order: 5,
    mount(el) {
      words = h('span');
      keys = h('span.net-line-key');
      el.append(h('div.net-line', { role: 'status' }, ui.icon('activity', 18), words, keys));
    },
  });
  sign.show(false);
  function setSign(on, line) {
    const lone = on && !app.players.all().some(p => !p.me), text = on && (!stands || lone !== alone) ? complaint(line, lone) : null;
    if (text === '') on = false;
    if (on === stands && text === null) return;
    stands = on; alone = lone;
    if (on) {
      words.textContent = text;
      const key = app.input.device === 'touch' ? '' : app.input.glyph('ui.perf');
      keys.replaceChildren(...(key ? [h('kbd', null, key)] : []));
      keys.hidden = !key;
    }
    sign.show(on);
  }
  const quiet = () => { verdict.clear(); poor = false; setSign(false); };
  app.bus.on('net:lost', quiet);
  app.bus.on('world:leave', quiet);

  c.traffic.onSample((line, at) => {
    if (!document.hidden && app.store.get('mode') !== 'travel') poor = verdict.step(line, at);
    setSign(poor && !part, line);
    if (!visible()) return;
    draw(line);
    ask();
  });

  return { shown: visible };
}
