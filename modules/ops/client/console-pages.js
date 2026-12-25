// The pages Now and Trouble of the control room, and the rules by which they judge. Owner: W20.3.
//
// A page is page({ ops, go }, el) -> end. It asks the server only while it can be seen. Everything above "the page Now" is plain
// arithmetic without a document, so the tests read it in Node. What nobody knows is null and is shown as a dash, never as a zero.
import { MSG, SCHEMA, SECONDS_BEFORE } from '../shared/ids.js';
import { bytes, span } from '../shared/words.js';
import { act, many, when } from './lib.js';

const LOOK_MS = 2000, TROUBLE_MS = 5000;
export const WINDOW_MS = 300000;         // the curve shows five minutes
const RECENT_MS = 60000, GAP_MS = 9000;  // two samples further apart than this are not joined by a line
const STEP_BUDGET = 4, STEP_BAD = 16;    // ms; the contract allows 4 with 30 players, and a room has 50 for everything
const SLOW_FOR_MS = 30000;               // a world that opens or people who arrive cost more for a moment. That is no news
const LATE_OFTEN = 3;                    // so often in a minute the server has to stand still before it is news: once, when a world opens, nobody feels
const TRAFFIC_BUDGET = 60 * 1024;        // bytes per second and person
const JUST_NOW = 600000;                 // a fall of the last ten minutes still counts as news
const LOG = '/api/ops/log';
const MAX_SAY = Number(/\.\.(\d+)$/.exec(SCHEMA.say.text)[1]);
const STEP_KEYS = { ArrowRight: 1, ArrowLeft: -1 };
const DASH = '–';
const UNSAVED = { full: 'The disk is full: make room on it.', locked: 'Another program holds the file with the worlds, perhaps a backup: close that program.', other: 'The end of the log says why.' };
const TONES = { good: 'circle-check', warn: 'triangle-alert', bad: 'octagon-alert', wait: 'hourglass' };

// ── arithmetic ────────────────────────────────────────────────────────────
const digits = v => (v < 10 ? v.toFixed(1).replace('.0', '') : String(Math.round(v)));

/** One look at the server, from the answers of ops.now and /metrics. Either may be missing. */
export function sampleOf(now, metrics, t) {
  const c = metrics?.counters ?? {}, has = metrics !== null && metrics !== undefined;
  return {
    t, uptime: metrics?.uptime ?? now?.uptime ?? null, people: now?.online ?? metrics?.online ?? null,
    step: metrics?.timings?.['server.tick']?.p95 ?? null, memory: metrics?.memory?.rss ?? null,
    out: has ? c['net.bytesOut'] ?? 0 : null, errors: has ? (c.errors ?? 0) + (c['client.errors'] ?? 0) : null, late: has ? c['server.lateTicks'] ?? 0 : null,
    traffic: null,                       // bytes per second and person since the look before
  };
}

/** Adds a sample. Counters only grow, so the news is the difference; after a restart they begin again and the old curve is worth nothing. */
export function remember(trace, s) {
  const last = trace.at(-1);
  if (last && s.uptime !== null && last.uptime !== null && s.uptime < last.uptime) trace.length = 0;
  const from = trace.at(-1), dt = from ? (s.t - from.t) / 1000 : 0;
  if (from && dt >= 0.5 && dt * 1000 <= GAP_MS && s.out !== null && from.out !== null && s.people > 0) s.traffic = Math.max(0, s.out - from.out) / dt / s.people;
  trace.push(s);
  while (trace[0].t < s.t - WINDOW_MS) trace.shift();
  return s;
}

/** What the server noted before we came, in front of what comes now. t: our clock at this moment. */
export function recall(trace, past, t) {
  trace.length = 0;
  for (const look of past ?? []) remember(trace, sampleOf(null, look, t - look.ago));
}

/** How much a counter grew in the last minute, as far as somebody looked. */
export function grown(trace, key) {
  const last = trace.at(-1), first = trace.find(s => s.t >= last?.t - RECENT_MS && s[key] !== null);
  return first && last[key] !== null ? Math.max(0, last[key] - first[key]) : 0;
}

/** True when the steps of the server have taken too long without a pause for half a minute. Where nobody looked, nobody knows. */
export function slow(trace) {
  const end = trace.at(-1)?.t;
  let from = end;
  for (let i = trace.length - 1; i >= 0 && trace[i].step > STEP_BUDGET && from - trace[i].t <= GAP_MS; i--) from = trace[i].t;
  return end - from >= SLOW_FOR_MS;
}

/** The one sentence at the top: { tone, text, trouble }. trouble: the page Trouble knows more. The worst thing wins. */
export function judge({ now, metrics, trace, clock }) {
  const s = trace.at(-1), off = (metrics?.modules ?? []).filter(m => !m.on), falls = (now?.crashes ?? []).filter(c => clock - c.at < JUST_NOW);
  const say = (tone, text, trouble = false) => ({ tone, text, trouble });
  if (!s) return say('wait', 'Asking the server how it is.');
  if (now?.saving) return say('bad', `${now.saving.worlds === 1 ? 'One world' : `${now.saving.worlds} worlds`} cannot be saved. ${UNSAVED[now.saving.why] ?? UNSAVED.other} Leave the server running until it saves again.`, now.saving.why === 'other');
  if (off.length) return say('bad', off.length === 1 ? `${off[0].title} is switched off. Everything else runs.` : `${off.length} parts are switched off: ${off.map(m => m.title).join(', ')}.`, true);
  if (s.step > STEP_BAD && slow(trace)) return say('bad', `The server is far too slow: a step takes ${digits(s.step)} ms, and people feel it. Close other programs on its computer.`);
  if (now?.closing) return say('warn', 'The server stops soon, and everybody has been warned.');
  if (falls.length) return say('warn', `The server crashed ${falls.length === 1 ? 'once' : `${falls.length} times`} in the last ten minutes. It runs again.`, true);
  if (slow(trace)) return say('warn', `The server is working hard: a step takes ${digits(s.step)} ms, and ${STEP_BUDGET} would be comfortable.`);
  const late = grown(trace, 'late'), errors = grown(trace, 'errors');
  if (late >= LATE_OFTEN) return say('warn', `The server stood still for a moment, ${late} times in the last minute. Perhaps another program keeps its computer busy.`);
  if (errors) return say('warn', `${many(errors, 'error')} in the last minute. Everything still runs.`, true);
  if (s.traffic > TRAFFIC_BUDGET) return say('warn', `Each person receives ${bytes(s.traffic)} per second. On a slow connection that will stutter.`);
  if (!metrics || !now) return say('warn', 'It runs, but some of the numbers did not arrive.');
  return say('good', s.people > 1 ? `All is well. ${s.people} people are here, and the server has room to spare.` : 'All is well. You have the place to yourself.');
}

/** Everything that went wrong, for the page Trouble. */
export function troubleOf(now, metrics) {
  const modules = metrics?.modules ?? [], c = metrics?.counters ?? {}, sum = modules.reduce((n, m) => n + (m.errors ?? 0), 0);
  return {
    parts: modules.length, off: modules.filter(m => !m.on), erring: modules.filter(m => m.on && m.errors > 0),
    kernel: Math.max(0, (c.errors ?? 0) - sum), browsers: c['client.errors'] ?? 0, crashes: [...now?.crashes ?? []].reverse(),
  };
}

/** Asks a function of another squad in this browser. Whatever it does, the answer is a number, a short text or null. */
export function valueOf(fn) {
  try {
    const v = fn();
    if (typeof v?.then === 'function') { v.then(() => {}, () => {}); return null; }      // promises have no place here: nobody waits for them
    return typeof v === 'number' ? (Number.isFinite(v) ? v : null) : typeof v === 'string' && v.trim() ? v.trim().slice(0, 60) : null;
  } catch { return null; }
}
const shown = v => (v === null || v === undefined ? DASH : typeof v === 'number' ? v.toLocaleString('en-GB', { maximumFractionDigits: 2 }) : String(v));

/** What the curve can show. scale: the least the axis covers, so that a quiet server does not look like a mountain range. */
export const MEASURES = [
  { id: 'step', label: 'Server step', scale: STEP_BUDGET * 1.25, limit: STEP_BUDGET, text: v => `${digits(v)} ms` },
  { id: 'traffic', label: 'Traffic', scale: TRAFFIC_BUDGET * 1.25, limit: TRAFFIC_BUDGET, text: v => `${bytes(v)}/s` },
  { id: 'people', label: 'People', scale: 4, whole: true, text: v => many(v, 'person', 'people') },
  { id: 'memory', label: 'Memory', scale: 1, text: v => bytes(v) },
];

/** The curve as an SVG path in a box of w by h, newest at the right edge. Returns the points as well, for the finger that asks. */
export function curve(trace, m, w, h, t) {
  const known = trace.filter(s => s[m.id] !== null && t - s.t <= WINDOW_MS);
  const top = Math.max(m.scale, ...known.map(s => s[m.id] * 1.15));
  const points = known.map(s => ({ s, x: w * (1 - (t - s.t) / WINDOW_MS), y: h * (1 - s[m.id] / top) }));
  let line = '', fill = '', start = null, last = null;
  const close = () => { if (start) fill += ` L${last.x.toFixed(1)} ${h} L${start.x.toFixed(1)} ${h} Z`; };
  for (const p of points) {
    const at = `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    if (!last || p.s.t - last.s.t > GAP_MS) { close(); start = p; line += `M${at}`; fill += `M${at}`; }
    else { const to = m.whole ? ` L${p.x.toFixed(1)} ${last.y.toFixed(1)} L${at}` : ` L${at}`; line += to; fill += to; }
    last = p;
  }
  close();
  return { top, points, line, fill };
}

// ── pieces both pages use ─────────────────────────────────────────────────
/** Changes a text only when it is another one, so that nothing flickers and screen readers stay quiet. */
const put = (el, text) => { if (el.textContent !== text) el.textContent = text; };
const swap = (box, key, ...children) => { if (box.dataset.is !== key) { box.dataset.is = key; box.replaceChildren(...children); } };

/** Calls look() now and then again, never twice at once, and not while the page is covered or the window is hidden. */
function watch(el, ms, look) {
  let timer = 0, over = false;
  async function turn() {
    const t0 = performance.now();
    if (!document.hidden && el.checkVisibility()) await look(() => over);
    if (!over) timer = setTimeout(turn, Math.max(250, ms - (performance.now() - t0)));
  }
  turn();
  return () => { over = true; clearTimeout(timer); };
}

/** Both questions at once. Either may fail alone. */
async function lookAt(app, ask, ...more) {
  const answers = await Promise.allSettled([app.net.request(MSG.now, ask), app.http.get('/metrics'), ...more.map(path => app.http.get(path))]);
  return answers.map(a => (a.status === 'fulfilled' ? a.value : null));
}

function verdictBar({ h, icon }, go) {
  const sign = h('span.ops-console-sign'), text = h('p', { role: 'status' }), more = h('button.small', { hidden: true, onclick: () => go('ops.trouble') }, icon('wrench', 16), 'Look at Trouble');
  const bar = h('div.ops-console-verdict', null, sign, text, more);
  return {
    bar,
    show(v, link = false) {
      swap(sign, v.tone, icon(TONES[v.tone], 26));
      bar.dataset.tone = v.tone;
      put(text, v.text);
      more.hidden = !(link && v.trouble);
    },
  };
}

// ── the page Now ──────────────────────────────────────────────────────────
/** The two ways to stop the server. seconds: how long people are warned when nobody chooses. Before the end of the evening they want to finish something. */
const ENDS = {
  restart: { ask: MSG.restart, yes: 'Restart', seconds: SECONDS_BEFORE, title: 'Restart Quarterlight?', body: 'Everybody reads it first and sees the seconds run down. Nothing is lost: they come back to the same spot by themselves.' },
  close: { ask: MSG.close, yes: 'Close for tonight', seconds: 60, title: 'Close Quarterlight for tonight?', body: 'Everybody reads it first and sees the seconds run down. Everything is saved, and the window of the server closes. To open again, double-click START.bat on its computer.' },
};
const trace = [];                        // survives closing the panel, so the curve is still there a moment later

export function nowPage({ ops, go }, el) {
  const { app } = ops, { ui } = app, { h, icon } = ui;
  const verdict = verdictBar(ui, go), seen = { now: null, at: 0 };

  const tile = (name, sign) => {
    const value = h('b', null, DASH), word = h('span.ops-console-word'), box = h('div.ops-console-tile', null, h('span.ops-console-name', null, icon(sign, 16), name), value, word);
    return { box, set(v, tone, text) { put(value, v); box.dataset.tone = tone ?? ''; swap(word, `${tone}:${text}`, tone && tone !== 'good' ? icon(TONES[tone], 14) : '', tone === 'good' ? icon('check', 14) : '', h('span', null, text)); } };
  };
  const tiles = { people: tile('People here', 'users'), step: tile('Server step', 'timer'), traffic: tile('To each person', 'arrow-up-down'), memory: tile('Memory', 'memory-stick'), uptime: tile('Running for', 'power') };

  const chart = createChart(app), rooms = h('ul.ops-console-rooms'), roomCount = h('span.dim');
  const numbers = h('section.ops-console-numbers', { hidden: true });

  // Say something, and the switch of the whole place.
  const line = h('input#ops-console-say', { type: 'text', maxlength: MAX_SAY, autocomplete: 'off', placeholder: 'The city closes at midnight. Finish what you build.', oninput: () => { sayIt.disabled = !line.value.trim(); } });
  const sayIt = h('button', { type: 'submit', disabled: true }, icon('megaphone', 18), 'Say it');
  const say = h('form.ops-console-act', { onsubmit: e => { e.preventDefault(); if (line.value.trim()) speak(); } }, h('label.field-label', { for: line.id }, 'Say to everybody'), h('div.row', null, h('div.grow', null, line), sayIt),
    h('p.field-help', null, 'Everybody reads it with your name, in every world. Whoever is in a race or a fight reads it right after.'));
  const dark = h('button', { onclick: () => act(app, dark, async () => { const { text } = await app.net.request(MSG.great, {}); ui.toast(text, { kind: 'good', icon: 'lamp' }); }) }, icon('lamp', 18), 'Begin the evening');
  const evening = h('div.ops-console-act', { role: 'group', 'aria-label': 'Every lamp at once' }, h('span.field-label', null, 'Every lamp at once'), h('div.row', null, dark), h('p.field-help', null, 'The evening everybody wins together. It takes four to eight minutes, also alone.'));
  const lever = (e, sign) => { const button = h('button.danger', { onclick: () => stop(e, button), disabled: true, 'aria-describedby': 'ops-console-why' }, icon(sign, 18), e.yes); return button; };
  const again = lever(ENDS.restart, 'rotate-ccw'), shut = lever(ENDS.close, 'moon'), stay = h('button.good', { onclick: keep, hidden: true }, icon('undo-2', 18), 'Take it back');
  const why = h('p.field-help', { id: 'ops-console-why' }, 'Asking whether START.bat is there.');
  const power = h('div.ops-console-act', { role: 'group', 'aria-label': 'Restart and close' }, h('span.field-label', null, 'The whole server'), h('div.row.wrap', null, again, shut, stay), why);

  el.classList.add('ops-console-now');
  el.append(verdict.bar, h('div.ops-console-tiles', null, Object.values(tiles).map(t => t.box)),
    h('div.ops-console-middle', null, chart.el, h('section.ops-console-where', null, h('h4', null, 'Where they are ', roomCount), rooms)),
    numbers, h('div.ops-console-acts', null, say, evening, power));

  async function speak() {
    let heard = 0;
    if (await act(app, sayIt, async () => { ({ heard } = await app.net.request(MSG.say, { text: line.value })); })) {
      line.value = '';
      ui.toast(heard === 1 ? 'Said. Nobody but you is here.' : `Said. It went to ${heard} people, you included.`, { kind: 'good', icon: 'megaphone' });
    }
    sayIt.disabled = !line.value.trim();
    line.focus();
  }

  async function stop({ ask, title, body, yes, seconds }, button) {
    const answer = await ui.dialog({
      title, body,
      fields: [{ key: 'seconds', label: 'Warn them', type: 'choice', value: seconds, options: [{ value: SECONDS_BEFORE, label: `${SECONDS_BEFORE} s` }, { value: 60, label: '1 min' }, { value: 300, label: '5 min' }] }],
      actions: [{ id: 'no', label: 'Leave it running' }, { id: 'yes', label: yes, primary: true, danger: true }],
    });
    if (answer?.action !== 'yes') return;
    await act(app, button, () => app.net.request(ask, { seconds: answer.values.seconds }));
    showPower();
    if (!stay.hidden && el.isConnected) stay.focus();
  }
  async function keep() {
    const hadFocus = document.activeElement === stay;
    await act(app, stay, () => app.net.request(MSG.stay));
    showPower();
    if (hadFocus && el.isConnected) (stay.hidden ? again : stay).focus();
  }

  /** The button that can be used now, and why the other one sleeps. */
  function showPower() {
    const at = ops.closing.at, launcher = seen.now?.launcher;
    again.hidden = shut.hidden = at !== null || ops.closing.over;
    stay.hidden = at === null;
    again.disabled = shut.disabled = !launcher || !app.net.online;
    if (at !== null) {
      const left = Math.max(0, Math.ceil((at - app.net.now()) / 1000));
      put(why, left ? `The server stops in ${left < 120 ? `${left} s` : span(left)}. Until then you can take it back.` : 'The server is stopping now.');
      stay.disabled = left === 0;
    } else if (ops.closing.over) put(why, 'Closed for tonight. Double-click START.bat on its computer to open it again.');
    else if (!app.net.online) put(why, 'The server is away right now.');
    else put(why, seen.now === null ? 'Asking whether START.bat is there.' : launcher ? 'Everybody is warned first, and everything is saved.' : 'Not possible right now: the window of START.bat does both, and the server was started without it.');
  }
  // After the announcement itself has been taken in by ../closing.js.
  const offs = [app.net.on(MSG.closing, () => queueMicrotask(showPower)), ...['net:lost', 'net:back'].map(event => app.bus.on(event, () => queueMicrotask(showPower)))], clock = setInterval(() => { if (ops.closing.at !== null) showPower(); }, 250);

  function showTiles(s) {
    const list = seen.now?.rooms ?? [], busy = list.filter(r => r.players).length;
    tiles.people.set(shown(s.people), null, seen.now ? (busy ? `in ${many(busy, 'world')}` : 'nobody is in a world') : 'the worlds are unknown');
    const over = s.step > STEP_BUDGET, long = slow(trace);
    tiles.step.set(s.step === null ? DASH : `${digits(s.step)} ms`, s.step === null || (over && !long) ? null : !over ? 'good' : s.step > STEP_BAD ? 'bad' : 'warn',
      s.step === null ? 'unknown' : !over ? `of ${STEP_BUDGET} ms it may take` : long ? `over the ${STEP_BUDGET} ms it may take` : 'busy for a moment');
    tiles.traffic.set(s.traffic === null ? DASH : `${bytes(s.traffic)}/s`, s.traffic === null ? null : s.traffic > TRAFFIC_BUDGET ? 'warn' : 'good',
      s.traffic === null ? 'measuring' : s.traffic > TRAFFIC_BUDGET ? 'a lot for a slow connection' : 'easy for any connection');
    const first = trace.find(x => x.memory !== null), minutes = first ? (s.t - first.t) / 60000 : 0, more = first && s.memory !== null ? s.memory - first.memory : 0, still = Math.abs(more) < 0.1 * (first?.memory ?? 0);
    tiles.memory.set(s.memory === null ? DASH : bytes(s.memory), minutes >= 1 && still ? 'good' : null,
      s.memory === null ? 'unknown' : minutes < 1 ? 'in use now' : still ? 'steady' : `${more > 0 ? 'up' : 'down'} ${bytes(Math.abs(more))} in ${Math.round(minutes)} min`);
    tiles.uptime.set(s.uptime === null ? DASH : span(s.uptime), null, s.uptime === null ? 'unknown' : `since ${when(Date.now() - s.uptime * 1000)}`);
  }

  function showRooms() {
    const list = seen.now?.rooms ?? null;
    put(roomCount, list?.length ? String(list.length) : '');
    swap(rooms, JSON.stringify(list), ...(!list ? [h('li.dim', null, 'Unknown: the server did not say.')] : !list.length ? [h('li.dim', null, 'No world is open.')] : list.map(r =>
      h('li', { class: r.players ? '' : 'is-empty' }, icon('globe', 16), h('span.grow.truncate', { title: r.name }, r.name, r.instance === 'main' ? null : h('span.dim', null, ' another room')), h('span.num', null, r.players ? many(r.players, 'person', 'people') : 'empty')))));
  }

  function showNumbers() {
    const here = ops.stats().map(([name, fn]) => ({ name, value: valueOf(fn) })), there = seen.now?.numbers ?? [];
    const group = (title, list) => (list.length ? [h('h4', null, title), h('dl', null, list.map(n => h('div', null, h('dt', null, n.name), h('dd', null, shown(n.value), n.value === null ? h('span.sr-only', null, ' unknown') : null))))] : []);
    numbers.hidden = !here.length && !there.length;
    swap(numbers, JSON.stringify([here, there]), ...group('On the server', there), ...group('In this browser', here));
  }

  const off = watch(el, LOOK_MS, async over => {
    const last = trace.at(-1), past = !last || performance.now() - last.t > GAP_MS, [now, metrics] = await lookAt(app, { past });
    if (over()) return;
    if (!now && !metrics) {
      const since = seen.at ? ` What you see is from ${new Date(seen.at).toLocaleTimeString('en-GB')}.` : '';
      verdict.show(ops.closing.over ? { tone: 'good', text: 'Quarterlight has been closed for tonight, and everything is saved.' } : { tone: 'bad', text: `The server does not answer.${since}` });
      return;
    }
    seen.now = now;
    seen.at = Date.now();
    if (past && now?.past) recall(trace, now.past, performance.now());
    const s = remember(trace, sampleOf(now, metrics, performance.now()));
    verdict.show(judge({ now, metrics, trace, clock: Date.now() }), true);
    showTiles(s); showRooms(); showNumbers(); showPower();
    chart.draw();
  });
  verdict.show(judge({ trace: [], clock: 0 }));
  showPower();
  chart.draw();
  return () => { off(); for (const end of offs) end(); clearInterval(clock); chart.end(); };
}

/** The last five minutes of one measure. Point at it to read a moment. */
function createChart(app) {
  const { h } = app.ui;
  let m = MEASURES[0], now = null, w = 0, high = 0;
  const [fill, line, limit, cross] = [h('path.ops-console-fill'), h('path.ops-console-line'), h('line.ops-console-limit'), h('line.ops-console-cross', { visibility: 'hidden' })];
  const svg = h('svg', { 'aria-hidden': 'true' }, fill, limit, line, cross), dot = h('i.ops-console-dot', { hidden: true }), tip = h('div.ops-console-tip', { hidden: true });
  const limitText = h('span.ops-console-limit-text'), note = h('p.ops-console-hint', null, 'The curve grows while you watch.');
  const plot = h('div.ops-console-plot', { onpointermove: point, onpointerdown: point, onpointerleave: () => aim(null) }, svg, limitText, note, dot, tip), summary = h('p.ops-console-summary');
  const picks = MEASURES.map(x => h('button', { role: 'radio', onclick: () => pick(x) }, x.label));
  const seg = h('div.seg', { role: 'radiogroup', 'aria-label': 'What the curve shows', onkeydown: e => {
    const step = STEP_KEYS[e.key];
    if (!step) return;
    e.preventDefault(); e.stopPropagation();
    pick(MEASURES[(MEASURES.indexOf(m) + step + MEASURES.length) % MEASURES.length]);
    picks[MEASURES.indexOf(m)].focus();
  } }, picks);

  function pick(x) {
    m = x;
    picks.forEach((b, i) => { const on = MEASURES[i] === m; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
    aim(null);
    draw();
  }
  function draw() {
    if (!w || !high) return;
    now = curve(trace, m, w, high, trace.at(-1)?.t ?? 0);
    line.setAttribute('d', now.line);
    fill.setAttribute('d', now.fill);
    const y = m.limit ? high * (1 - m.limit / now.top) : -9;
    for (const [key, v] of [['x1', 0], ['x2', w], ['y1', y], ['y2', y]]) limit.setAttribute(key, v);
    limitText.hidden = !m.limit;
    limitText.style.top = `${y}px`;
    put(limitText, m.limit ? `${m.text(m.limit)} is the limit` : '');
    note.hidden = now.points.length > 4;
    const values = now.points.map(p => p.s[m.id]), end = values.at(-1);
    put(summary, values.length ? `Now ${m.text(end)}. Highest ${m.text(Math.max(...values))}, lowest ${m.text(Math.min(...values))} on this curve.` : 'Nothing measured yet.');
    if (!tip.hidden) aim(null);
  }
  function aim(p) {
    tip.hidden = dot.hidden = !p;
    cross.setAttribute('visibility', p ? 'visible' : 'hidden');
    if (!p) return;
    for (const [key, v] of [['x1', p.x], ['x2', p.x], ['y1', 0], ['y2', high]]) cross.setAttribute(key, v);
    dot.style.left = `${p.x}px`; dot.style.top = `${p.y}px`;
    const ago = Math.round((trace.at(-1).t - p.s.t) / 1000);
    tip.replaceChildren(h('b', null, m.text(p.s[m.id])), h('span', null, ago ? `${ago < 90 ? `${ago} s` : span(ago)} ago` : 'now'));
    tip.classList.toggle('is-left', p.x > w / 2);
    tip.style.left = `${p.x}px`;
  }
  function point(e) {
    if (!now?.points.length) return;
    const x = e.clientX - plot.getBoundingClientRect().left;
    aim(now.points.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)));
  }

  const sizes = new ResizeObserver(() => { w = plot.clientWidth; high = plot.clientHeight; draw(); });
  sizes.observe(plot);
  pick(m);
  return { el: h('section.ops-console-chart', { 'aria-label': 'The last five minutes' }, seg, plot, h('div.ops-console-axis', { 'aria-hidden': 'true' }, h('span', null, '5 min ago'), h('span', null, 'now')), summary), draw, end: () => sizes.disconnect() };
}

// ── the page Trouble ──────────────────────────────────────────────────────
export function troublePage({ ops }, el) {
  const { app } = ops, { ui } = app, { h, icon } = ui;
  const verdict = verdictBar(ui, () => {}), list = h('ul.ops-console-troubles'), book = h('section.ops-console-book'), at = h('span.dim'), pre = h('pre', { tabindex: '0', 'aria-label': 'The last lines of the log' }), silence = h('p.sub', { hidden: true });
  const notes = h('p.sub', { hidden: true }, 'Lines marked warn are notes, most of them about speed. The server went on by itself. If one needs something from you, it says so.');
  book.append(h('h4', null, 'What the server wrote down ', at), silence, notes, pre);
  el.classList.add('ops-console-trouble');
  el.append(verdict.bar, list, book);

  const row = (tone, sign, title, text, more = null) => h('li', { data: { tone } }, icon(sign, 20), h('div.grow', null, h('b', null, title), h('p', null, text), more));
  const tail = t => (Array.isArray(t) ? t.join('\n') : typeof t === 'string' ? t : '').trim();
  const since = 'since the server started';

  function rows(d, launcher, written) {
    const see = written ? ' The lines below say what happened.' : '';
    return [
      ...d.off.map(m => row('bad', 'power', `${m.title} is switched off`, `${sentence(m.reason ?? 'the reason was not written down')} It comes back with the next restart, once the cause is gone.`)),
      ...d.crashes.map(c => row('warn', 'rotate-ccw', `The server crashed ${when(c.at)}`, `It ended with ${c.code === null || c.code === undefined ? 'no code' : `code ${c.code}`}, and START.bat started it again.`,
        tail(c.tail) ? h('details', null, h('summary', null, 'The last lines before that'), h('pre', { tabindex: '0' }, tail(c.tail))) : null)),
      ...d.erring.map(m => row('warn', 'bug', `${m.title}: ${many(m.errors, 'error')} ${since}`, `It still runs.${see}`)),
      d.kernel ? row('warn', 'bug', `The core of the server: ${many(d.kernel, 'error')} ${since}`, `Everything still runs.${see}`) : null,
      d.browsers ? row('warn', 'bug', `Browsers of players: ${many(d.browsers, 'error')} ${since}`, `Something broke on the screen of a player.${see}`) : null,
      launcher === false ? row('note', 'file-text', 'Nobody is looking after the server', 'Only START.bat starts the server again after a crash, and it was started without it.') : null,
    ].filter(Boolean);
  }

  return watch(el, TROUBLE_MS, async over => {
    const [now, metrics, log] = await lookAt(app, {}, LOG);
    if (over()) return;
    if (!now && !metrics) { verdict.show({ tone: 'bad', text: 'The server does not answer.' }); return; }
    const d = troubleOf(now, metrics), wrong = d.off.length + d.crashes.length + d.erring.length + (d.kernel ? 1 : 0) + (d.browsers ? 1 : 0);
    verdict.show(!metrics ? { tone: 'warn', text: 'The server did not say how its parts are doing.' }
      : !wrong ? { tone: 'good', text: `Nothing is wrong. ${d.parts === 1 ? 'The only part runs' : `All ${d.parts} parts run`}, and none has complained ${since}.` }
        : { tone: d.off.length ? 'bad' : 'warn', text: `${wrong === 1 ? 'One thing' : `${wrong} things`} went wrong.${d.off.length ? '' : ' Everything still runs.'}` });
    const lines = log?.lines ?? [];
    swap(list, JSON.stringify([d, now?.launcher ?? null, lines.length > 0]), ...rows(d, now?.launcher, lines.length > 0));
    const low = pre.scrollHeight - pre.scrollTop - pre.clientHeight < 30, text = lines.join('\n');
    silence.hidden = lines.length > 0;
    notes.hidden = !lines.some(l => /\bwarn\b/.test(l));
    pre.hidden = !lines.length;
    put(silence, !log ? 'The log could not be read.' : now?.launcher === false ? 'There is no log: START.bat keeps it, and the server was started without it. Look into the window in which it runs.' : wrong ? 'The log is empty.' : 'Not a line. The server had nothing to complain about.');
    put(at, log?.at && lines.length ? `last line ${when(log.at)}` : '');
    if (pre.dataset.is !== text) {
      swap(pre, text, ...lines.map(l => h('span', { class: /\berror\b/.test(l) ? 'is-error' : /\bwarn\b/.test(l) ? 'is-warn' : '' }, `${l}\n`)));
      if (low) pre.scrollTop = pre.scrollHeight;                       // whoever reads further up is not pulled away
    }
  });
}

const sentence = s => { const t = String(s).trim(); return `${t.charAt(0).toUpperCase()}${t.slice(1)}${/[.!?]$/.test(t) ? '' : '.'}`; };
