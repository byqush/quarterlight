// The controls of a sky: twelve to start from, then the hour, the colours, the light, the weather and the air. Every change goes out as a patch of an Env.
import { DEFAULT_ENV } from '../../../../shared/constants.js';
import { percent } from '../controls.js';

const COLORS = [['zenith', 'Above you'], ['horizon', 'Horizon'], ['ground', 'Light from the ground'], ['sun', 'Sun and moon'], ['fog', 'Haze']];
const WEATHER = [['clear', 'Clear'], ['rain', 'Rain'], ['storm', 'Storm'], ['snow', 'Snow'], ['fog', 'Fog'], ['sand', 'Sand'], ['embers', 'Embers']];
const DAYS = [[0, 'Stands still'], [10, '10 min'], [24, '24 min'], [60, 'An hour'], [240, '4 hours']];
const THICKEST = 0.04;                       // haze per metre at the end of the slider
const GALE = 3;                              // metres per second, more only comes with the weather
const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const LIVE_MS = 400;

const wrap = hour => ((hour % 24) + 24) % 24;
const round = (v, by) => Math.round(v * by) / by + 0;                 // + 0: never a minus zero
const same = (a, b) => (Array.isArray(a) ? a.length === b?.length && a.every((v, i) => v === b[i]) : a === b);

/** The hour somebody sees under this sky at server time ms: a day that runs has moved on since env.time. */
export const hourAt = (env, ms) => (env.cycle > 0 ? wrap(env.time + ms / 60000 / env.cycle * 24) : env.time);
/** The env.time that makes a sky show this hour at server time ms. */
export const timeFor = (hour, cycle, ms) => (cycle > 0 ? round(wrap(hour - ms / 60000 / cycle * 24), 1e4) : round(hour, 100));

/** Is this sky, as it is, one of the list? */
export const presetOf = (list, env) => list.find(s => !(env.cycle > 0) && Object.entries(s.env).every(([key, v]) => same(v, env[key]))) ?? null;

/** Where wind blows to, in degrees from north (-Z) by east, and how strong it is. */
export function windOf([x, z]) {
  const force = Math.hypot(x, z);
  return { force, turn: force < 0.01 ? 0 : (Math.atan2(x, -z) * 180 / Math.PI + 360) % 360 };
}
export const windTo = (turn, force) => [round(Math.sin(turn * Math.PI / 180) * force, 100), round(-Math.cos(turn * Math.PI / 180) * force, 100)];

// ── a small painting of a sky ─────────────────────────────────────────────
/** The same handful of random numbers for every picture, so that tiles look alike from visit to visit. */
function* chance(seed) { for (let s = seed; ;) { s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0; yield ((s ^ (s >>> 13)) >>> 0) / 4294967296; } }

export function paintFace(canvas, env) {
  const { width: w, height: h } = canvas, g = canvas.getContext('2d'), rnd = chance(env.zenith.charCodeAt(2) * 77 + 5), next = () => rnd.next().value;
  const line = h * 0.76, up = Math.max(0, Math.cos((env.time - 12.3) / 24 * 2 * Math.PI)), day = env.time > 5.5 && env.time < 19.2;
  const fill = (style, x, y, a, b) => { g.fillStyle = style; g.fillRect(x, y, a, b); };
  const air = g.createLinearGradient(0, 0, 0, line);
  air.addColorStop(0, env.zenith); air.addColorStop(1, env.horizon);
  fill(air, 0, 0, w, line);

  if (!day && env.stars > 0) for (let i = 0; i < env.stars * 34; i++) { g.globalAlpha = 0.25 + 0.75 * next(); fill('#ffffff', next() * w, next() * line * 0.75, 1.2, 1.2); }
  const x = w * (env.time < 12 ? 0.26 : 0.74), y = day ? line - 6 - up * line * 0.62 : line * 0.32, r = day ? 7 : 6, dim = env.weather === 'clear' ? 1 : 0.35;
  const glow = g.createRadialGradient(x, y, 0, x, y, h * 0.62);
  glow.addColorStop(0, env.sun); glow.addColorStop(1, 'transparent');
  g.globalAlpha = 0.55 * dim; fill(glow, 0, 0, w, line);
  g.globalAlpha = dim; g.fillStyle = env.sun; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();

  g.fillStyle = day ? '#ffffff' : env.horizon;
  for (let i = 0; i < Math.round(env.clouds * 9); i++) {
    const cx = next() * w, cy = line * (0.12 + 0.6 * next()), long = w * (0.12 + 0.2 * next());
    g.globalAlpha = 0.16 + 0.16 * next();
    g.beginPath(); g.ellipse(cx, cy, long, 2.5 + 4 * next(), 0, 0, 7); g.fill();
  }
  // two hills in the haze, then the ground one stands on
  g.globalAlpha = 0.9; g.fillStyle = env.fog;
  g.beginPath(); g.moveTo(0, line); g.quadraticCurveTo(w * 0.22, line - h * 0.14, w * 0.5, line); g.quadraticCurveTo(w * 0.78, line - h * 0.1, w, line); g.fill();
  g.globalAlpha = 1; fill(env.ground, 0, line, w, h - line);

  const drops = { rain: 46, storm: 64, snow: 46, embers: 26, sand: 34 }[env.weather] ?? 0;
  g.lineWidth = 1; g.strokeStyle = 'rgba(225,238,255,.5)';
  for (let i = 0; i < drops; i++) {
    const px = next() * w, py = next() * h;
    g.globalAlpha = 0.4 + 0.6 * next();
    if (env.weather === 'rain' || env.weather === 'storm') { g.beginPath(); g.moveTo(px, py); g.lineTo(px - 3, py + 9); g.stroke(); }
    else if (env.weather === 'sand') fill('#ffdfa8', px, py, 9, 1); else fill(env.weather === 'snow' ? '#ffffff' : '#ff9a4c', px, py, 2, 2);
  }
  g.globalAlpha = 1;
  if (env.weather === 'fog') { g.globalAlpha = 0.55; fill(env.fog, 0, h * 0.4, w, h * 0.6); g.globalAlpha = 1; }
  if (env.weather === 'storm') { g.strokeStyle = '#fff6d8'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(w * 0.36, 4); g.lineTo(w * 0.31, line * 0.4); g.lineTo(w * 0.37, line * 0.44); g.lineTo(w * 0.32, line); g.stroke(); }
}

// ── what the hour itself looks like ───────────────────────────────────────
const byte = c => Math.round(255 * Math.min(1, Math.max(0, c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055))).toString(16).padStart(2, '0');
/** The colours over us right now, for the swatches nobody has touched. */
function overhead(engine) {
  const u = engine.scene.getObjectByName('sky')?.material?.uniforms, hex = c => (c ? `#${byte(c.r)}${byte(c.g)}${byte(c.b)}` : null);
  return { zenith: hex(u?.uZenith?.value), horizon: hex(u?.uHorizon?.value), sun: hex(u?.uSunTint?.value), fog: hex(engine.uniforms.uFogColor?.value) };
}

/**
 * Puts the editor into el. env: the sky to begin with. onChange(patch) comes with every change, also while a slider is dragged.
 * Returns what takes it away; its set(env) shows another sky without telling anybody.
 */
export function createEditor(app, a, el, env, onChange) {
  const { ui, net, engine } = app, { h } = ui, { slider, choice, swatch, tiles, clock, section } = a.controls;
  const list = app.reg.kind('skies').all();
  let now = { ...DEFAULT_ENV, ...env }, wind = windOf(now.wind);

  /** patch: what changes. whole: the other controls have to follow. */
  function change(patch, whole = false) {
    now = { ...now, ...patch };
    if (whole) paint(); else mark();
    onChange(patch);
  }

  // ── the parts ───────────────────────────────────────────────────────────
  const picks = tiles({
    label: 'Skies', value: null, change: id => change({ cycle: 0, ...list.find(s => s.id === id).env }, true),
    items: list.map(s => { const face = h('canvas', { width: 160, height: 90 }); paintFace(face, s.env); return { id: s.id, title: s.title, line: s.line, picture: face }; }),
  });
  const hour = clock({ value: hourAt(now, net.now()), input: v => change({ time: timeFor(v, now.cycle, net.now()) }) });
  const hourHelp = h('p.field-help');
  const days = h('div');                                              // built again when a world has a day of an unusual length
  function paintDays() {
    const known = DAYS.some(([v]) => v === now.cycle) ? DAYS : [...DAYS, [now.cycle, `${Math.round(now.cycle)} min`]];
    days.replaceChildren(choice({
      label: 'A day lasts', options: known, value: now.cycle,
      change(cycle) {
        const at = hourAt(now, net.now()), patch = { cycle, time: timeFor(at, cycle, net.now()) };
        // A day that runs is worth seeing only when the colours run with it.
        if (cycle > 0 && !(now.cycle > 0)) for (const [key] of COLORS) patch[key] = DEFAULT_ENV[key];
        change(patch, true);
      },
    }).el);
  }

  const swatches = COLORS.map(([key, label]) => [key, swatch({ label, value: now[key], input: v => change({ [key]: v }) })]);
  const free = h('button.small.ghost.atmos-sky-free', { onclick: () => change(Object.fromEntries(COLORS.map(([key]) => [key, DEFAULT_ENV[key]])), true) }, ui.icon('rotate-ccw', 16), 'Let them follow the hour');
  const colorHelp = h('p.field-help');

  const simple = {
    sunPower: slider({ label: 'Sun and moon', max: 3, step: 0.05, value: now.sunPower, input: v => change({ sunPower: v }) }),
    ambient: slider({ label: 'Light in the shadows', max: 1.5, value: now.ambient, input: v => change({ ambient: v }) }),
    bloom: slider({ label: 'Glow around lamps', max: 3, step: 0.05, value: now.bloom, input: v => change({ bloom: v }) }),
    clouds: slider({ label: 'Clouds', value: now.clouds, input: v => change({ clouds: v }) }),
  };
  const stars = slider({ label: 'Stars', value: now.stars / 2, help: 'They come out when it is dark.', input: v => change({ stars: round(v * 2, 100) }) });
  const haze = slider({ label: 'Haze', value: 0, input: v => change({ fogDensity: round(v * v * THICKEST, 1e5) }) });
  const weather = choice({ label: 'In the air', options: WEATHER, value: now.weather, change: v => change({ weather: v }) });
  const blow = () => change({ wind: windTo(wind.turn, wind.force) });
  const force = slider({ label: 'Wind', value: 0, read: v => (v === 0 ? 'still' : percent(v)), input: v => { wind.force = v * GALE; blow(); } });
  const turn = slider({ label: 'It blows to the', max: 360, step: 5, value: 0, read: v => POINTS[Math.round(v / 45) % 8], input: v => { wind.turn = v; blow(); } });

  // ── showing what is ─────────────────────────────────────────────────────
  const own = key => now[key] !== DEFAULT_ENV[key];
  /** What depends on several values at once. */
  function mark() {
    const some = COLORS.filter(([key]) => own(key)).length, runs = now.cycle > 0;
    picks.set(presetOf(list, now)?.id ?? null);
    free.hidden = !some;
    colorHelp.textContent = some === 0 ? 'The colours of the hour. Choose one of your own whenever you like.' : some === COLORS.length ? 'Your own colours. They stay, whatever the hour.' : 'Your own colours stay, the others follow the hour.';
    hourHelp.textContent = runs ? 'The hour it is now. It goes on from here for everybody.' : '';
    hourHelp.hidden = !runs;
    turn.el.hidden = wind.force < 0.01;
  }
  function paint() {
    wind = windOf(now.wind);
    hour.set(hourAt(now, net.now()));
    paintDays();
    for (const [key, s] of swatches) if (own(key)) s.set(now[key]);
    for (const [key, s] of Object.entries(simple)) s.set(now[key]);
    stars.set(now.stars / 2);
    haze.set(Math.sqrt(Math.min(1, now.fogDensity / THICKEST)));
    weather.set(now.weather);
    force.set(Math.min(1, wind.force / GALE));
    turn.set(Math.round(wind.turn / 5) * 5);
    live();
    mark();
  }
  /** Untouched colours and a running clock move by themselves. A control somebody holds is left alone. */
  function live() {
    const seen = overhead(engine), held = document.activeElement;
    for (const [key, s] of swatches) if (!own(key) && !s.el.contains(held)) s.set(seen[key] ?? now[key]);
    if (now.cycle > 0 && !hour.el.contains(held)) hour.set(hourAt(now, net.now()));
  }

  const body = h('div.atmos-sky', null,
    section('Start with one of these', picks.el),
    section('Time of day', hour.el, hourHelp, days),
    section('Colours', h('div.atmos-sky-colors', null, swatches.map(([, s]) => s.el)), colorHelp, free),
    section('Weather', weather.el, simple.clouds.el, haze.el, force.el, turn.el),
    section('Light', simple.sunPower.el, simple.ambient.el, stars.el, simple.bloom.el));
  paint();
  el.append(body);
  const timer = setInterval(live, LIVE_MS), off = () => { clearInterval(timer); body.remove(); };
  off.set = next => { now = { ...DEFAULT_ENV, ...next }; paint(); };
  return off;
}
