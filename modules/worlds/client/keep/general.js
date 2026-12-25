// W07.2: what a world is like. The tabs World, Sky, Rules and Take down. Every function draws into el and works with the session of index.js.
import { DEFAULT_ENV, DEFAULT_RULES, LIMITS } from '../../../../shared/constants.js';
import { COVER, MOST, TAGS } from '../../shared/messages.js';

const NARROW = '(max-width: 760px)';
const AFTER_ALL = 950;                                       // later than the last pass of the engine: the picture is on the canvas

/** A slider with its name, its value in words and a line of help. read turns the number into words. */
export function slider(ui, { label, help, min, max, step, value, read, input, change, disabled }) {
  const { h } = ui, id = `wk-${Math.random().toString(36).slice(2, 8)}`, out = h('output.num', { for: id }, read(value));
  const el = h('input', { id, type: 'range', min, max, step, value, disabled });
  const paint = () => { out.textContent = read(el.valueAsNumber); el.style.setProperty('--fill', `${(el.valueAsNumber - min) / (max - min) * 100}%`); };
  el.addEventListener('input', () => { paint(); input?.(el.valueAsNumber); });
  el.addEventListener('change', () => change?.(el.valueAsNumber));
  paint();
  return { el: h('div.worlds-keep-line', null, h('div.row.spread', null, h('label', { for: id }, label), out), el, help ? h('p.field-help', null, help) : null), input: el, set(v) { el.value = v; paint(); } };
}
function toggle(ui, { label, help, value, change }) {
  const { h } = ui, id = `wk-${Math.random().toString(36).slice(2, 8)}`, el = h('input', { id, type: 'checkbox', role: 'switch', checked: value, onchange: () => change(el.checked, el) });
  return h('div.worlds-keep-line.is-toggle', null, h('div', null, h('label', { for: id }, label), help ? h('p.field-help', null, help) : null), el);
}

// ── World ─────────────────────────────────────────────────────────────────

/** The view as it is, without the interface and without my own back in it, as base64 small enough to send. */
function photograph(app) {
  return new Promise((resolve, reject) => {
    const { engine, player } = app, body = player.avatar?.object, small = document.createElement('canvas');
    let hidden = false, off = null;
    small.width = COVER.w;
    small.height = COVER.h;
    const step = engine.onUpdate(() => { step(); if (body?.visible) { hidden = true; body.visible = false; } }, 990);
    const stop = () => { clearTimeout(late); step(); off?.(); if (hidden) body.visible = true; };
    const late = setTimeout(() => { stop(); reject(new Error('The picture did not come out. Try again.')); }, 4000);
    off = engine.pass({ id: 'worlds.keep.cover', order: AFTER_ALL, render() {
      if (body && !hidden && body.visible) return;                            // one frame too early
      const { width: w, height: h } = engine.canvas, cut = Math.min(w / COVER.w, h / COVER.h), pw = COVER.w * cut, ph = COVER.h * cut, pen = small.getContext('2d');
      pen.imageSmoothingQuality = 'high';
      pen.drawImage(engine.canvas, (w - pw) / 2, (h - ph) / 2, pw, ph, 0, 0, COVER.w, COVER.h);
      stop();
      for (const quality of [0.86, 0.72, 0.55, 0.38, 0.2]) {
        const url = small.toDataURL('image/webp', quality), data = url.slice(url.indexOf(',') + 1);
        if (data.length <= MOST.picture) { resolve(data); return; }
      }
      reject(new Error('This view has too much in it for a small picture. Try another one.'));
    } });
  });
}

export function worldTab(s, el) {
  const { app, c, ui, h, icon, d } = s, { card, may } = d;
  if (!may.settings) { worldForBuilders(s, el); return; }

  const frame = h('div.worlds-keep-cover', null, c.picture(card));
  const shutter = async data => {
    const { card: next } = await app.http.post('/api/worlds/cover', { world: card.id, data });
    await s.fresh(next);
    s.draw();
  };
  const take = h('button.small', { disabled: !s.here(), onclick: () => s.try(async () => {
    const data = await photograph(app);
    app.audio.play('switch:flip');
    await shutter(data);
    ui.toast('That is the picture of your world now.', { kind: 'good', icon: 'camera' });
  }, take) }, icon('camera', 17), card.cover ? 'Take another' : 'Take this view');
  if (may.manage) {
    frame.append(h('div.row.wrap.gap-s', null, take, card.cover ? h('button.small.ghost', { onclick: e => s.try(() => shutter(''), e.currentTarget) }, 'Remove it') : null,
      h('span.field-help.grow', null, s.here() ? (card.cover ? '' : 'Drawn from the blocks until you take one.') : 'Go there to take a picture.')));
  }

  if (d.wait) el.append(h('p.worlds-keep-note', { role: 'status' }, d.wait));
  const now = { name: card.name, blurb: card.blurb, tags: card.tags }, was = JSON.stringify(now), draft = { ...now, ...s.draft.world };
  const save = h('button.primary', { onclick: () => s.try(async () => {
    const patch = Object.fromEntries(Object.entries(draft).filter(([key, v]) => JSON.stringify(v) !== JSON.stringify(now[key])));
    await s.patch(patch);
    delete s.draft.world;
    app.audio.play('relay:click');
    s.paintRail();
    s.draw();
  }, save) }, 'Save');
  const undo = h('button.ghost', { onclick: () => { delete s.draft.world; s.paintRail(); s.draw(); } }, 'Undo');
  const foot = h('div.foot', null, h('span.worlds-keep-waits', null, 'Not saved yet'), undo, save);
  function touched() {
    const dirty = JSON.stringify({ name: draft.name, blurb: draft.blurb, tags: draft.tags }) !== was, before = !!s.draft.world;
    // Only what differs: a word another tab or device has saved meanwhile is not put back.
    if (dirty) s.draft.world = Object.fromEntries(Object.entries(draft).filter(([key, v]) => JSON.stringify(v) !== JSON.stringify(now[key]))); else delete s.draft.world;
    foot.hidden = !dirty;
    save.disabled = !draft.name.trim();
    if (before !== dirty) s.paintRail();
  }

  const name = h('input', { id: 'worlds-keep-name', type: 'text', maxlength: LIMITS.worldName, value: draft.name, autocomplete: 'off', spellcheck: 'false', oninput: () => { draft.name = name.value; touched(); } });
  const count = h('span.field-count.num'), blurb = h('textarea', { id: 'worlds-keep-blurb', maxlength: LIMITS.blurb, rows: 3, value: draft.blurb, placeholder: 'What is there to see or do?', oninput: () => { draft.blurb = blurb.value; tally(); touched(); } });
  const tally = () => { count.textContent = `${blurb.value.length} / ${LIMITS.blurb}`; };
  tally();

  const tags = h('div.row.wrap.gap-s'), own = h('input', { type: 'text', maxlength: 24, placeholder: 'A word of your own', 'aria-label': 'A word of your own', onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); add(own.value); } } });
  const plus = h('button.square', { 'aria-label': 'Add this word', title: 'Add this word', onclick: () => add(own.value) }, icon('plus'));
  function add(word) {
    const tag = word.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!tag) return;
    if (!draft.tags.includes(tag)) {
      if (draft.tags.length >= MOST.tags) { ui.toast(`${MOST.tags} words are enough. Take one off first.`, { kind: 'warn' }); return; }
      draft.tags = [...draft.tags, tag];
    }
    own.value = '';
    paintTags();
    touched();
  }
  function paintTags() {
    tags.replaceChildren(...[...draft.tags.filter(t => !TAGS.includes(t)), ...TAGS].map(t => h('button.chip', { 'aria-pressed': draft.tags.includes(t), onclick: () => {
      const at = [...tags.children].findIndex(b => b === document.activeElement);
      if (draft.tags.includes(t)) { draft.tags = draft.tags.filter(x => x !== t); paintTags(); touched(); } else add(t);
      tags.children[Math.min(at, tags.children.length - 1)]?.focus();
    } }, t)));
  }
  paintTags();

  const arrive = h('button', { disabled: !s.here(), onclick: () => s.try(async () => {
    await s.ask('spawn');
    app.fx.burst('sparks', [app.player.x, app.player.y + 0.1, app.player.z], { count: 24 });
    ui.toast('From now on people arrive right here.', { kind: 'good', icon: 'map-pin' });
    paintWay();
  }, arrive) }, icon('map-pin', 18), 'People arrive where I stand'), way = h('p.field-help');
  function paintWay() {
    if (!s.here()) { way.textContent = 'Go there and stand where people should arrive.'; return; }
    const { player } = app, far = Math.round(Math.hypot(player.x - d.spawn[0], player.y - d.spawn[1], player.z - d.spawn[2]));
    way.textContent = far < 2 ? 'You are standing on the arrival point.' : `The arrival point is ${far} metres away from you. They will look the way you look now.`;
  }
  paintWay();

  el.append(frame,
    h('div.field', null, h('label.field-label', { for: 'worlds-keep-name' }, 'Name'), name),
    h('div.field', null, h('div.row.spread', null, h('label.field-label', { for: 'worlds-keep-blurb' }, 'About this world'), count), blurb),
    h('div.field', { role: 'group', 'aria-label': 'Words people find it by' }, h('span.field-label', null, `Words people find it by, up to ${MOST.tags}`), tags, h('div.row.gap-s.worlds-keep-own', null, own, plus)),
    h('div.field', null, h('span.field-label', null, 'Arrival point'), arrive, way),
    foot);
  touched();
}

/** Builders see what the owner wrote, without controls that would only say no. */
function worldForBuilders(s, el) {
  const { c, h, d: { card } } = s;
  el.append(h('div.worlds-keep-cover', null, c.picture(card)), h('p', null, card.blurb || 'Nothing is written about this world yet.'),
    ...(card.tags.length ? [h('div.row.wrap.gap-s', null, card.tags.map(t => h('span.chip', null, t)))] : []),
    h('p.worlds-keep-note', null, `You are a builder here. The name, the sky and the rules are for ${card.by || 'the owner'} to change. You can save states before you try something big, and ask people to come.`));
}

// ── Sky ───────────────────────────────────────────────────────────────────
const COLORS = ['zenith', 'horizon', 'ground', 'sun', 'fog'];
const NATURAL = { ...Object.fromEntries(COLORS.map(key => [key, DEFAULT_ENV[key]])), sunPower: DEFAULT_ENV.sunPower, ambient: 0.6 };
const WEATHER = [['clear', 'Clear'], ['rain', 'Rain'], ['storm', 'Storm'], ['snow', 'Snow'], ['fog', 'Fog'], ['embers', 'Embers'], ['sand', 'Sand']];
const CYCLES = [[0, 'Time stands still'], [10, '10 minutes'], [24, '24 minutes'], [60, 'An hour'], [240, '4 hours']];
const FOG = 0.04;                                            // the thickest the slider offers, in density per metre
const clock = t => { const min = Math.round(t * 60) % 1440; return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`; };
const share = v => `${Math.round(v)} %`;
const fits = (mood, env) => Object.entries(mood.env).every(([key, v]) => JSON.stringify(v) === JSON.stringify(env[key]));

export function skyTab(s, el) {
  const { app, c, ui, h, d } = s, env = () => ({ ...d.env, ...s.draft.sky });
  const narrow = matchMedia(NARROW).matches;

  // While I am in this world the real sky changes behind the panel. From elsewhere, or when the panel covers everything, a miniature shows it.
  let mini = null;
  if (!s.here() || narrow) {
    const width = Math.max(240, el.clientWidth - 2 * parseFloat(getComputedStyle(el).paddingLeft));
    mini = c.mini.show({ width, height: Math.round(width * (narrow ? 0.42 : 0.5)), source: { world: d.card.id, updated: d.card.updated }, env: env(), spin: 0.05 });
    mini.ready.catch(() => {});
    s.onPage(() => mini.stop());
    el.append(h('div.worlds-keep-mini', null, mini.canvas));
  }
  function show(fade = 0.5) {
    mini?.set({ env: env() });
    if (!s.here()) return;
    s.skyOff?.();
    s.skyOff = s.draft.sky ? app.engine.env.override('worlds.keep', s.draft.sky, { priority: 50, fade }) : null;
    if (!s.skyGuard) { s.skyGuard = true; s.onClose(() => { s.skyOff?.(); s.skyOff = null; }); }
  }

  const moods = c.skies();
  const cards = h('div.worlds-keep-moods', { role: 'group', 'aria-label': 'Skies' }, moods.map(m => {
    const { zenith, horizon, ground } = { ...DEFAULT_ENV, ...m.env };
    return h('button.worlds-keep-mood', { title: m.line, data: { mood: m.id }, onclick: () => change({ cycle: 0, ...m.env }, true) },
      h('i', { 'aria-hidden': 'true', style: { background: `linear-gradient(${zenith}, ${horizon} 74%, ${ground} 75%)` } }), h('span', null, m.title));
  }));

  const lines = h('div'), foot = h('div.foot'), keepIt = h('button.primary', { onclick: () => s.try(async () => {
    await s.patch({ env: s.draft.sky });
    delete s.draft.sky;
    show(0);
    app.audio.play('relay:click');
    ui.toast('The sky stays like this.', { kind: 'good', icon: 'cloud-sun' });
    s.paintRail();
    paint(true);
  }, keepIt) }, 'Keep this sky');
  // The whole editor works on the sky one stands under, so it is offered only there.
  const more = s.here() && !s.draft.sky && app.tryUse('atmos')?.paintSky ? h('button.ghost', { onclick: () => app.tryUse('atmos').paintSky() }, 'Every colour') : null;
  foot.append(h('span.worlds-keep-waits', null, 'Not saved yet'), h('button.ghost', { onclick: () => { delete s.draft.sky; show(); s.paintRail(); paint(true); } }, 'Put it back'), keepIt);

  /** patch: what changes now. whole: the controls themselves have to follow. */
  function change(patch, whole = false) {
    const next = { ...s.draft.sky, ...patch }, before = !!s.draft.sky;
    for (const key of Object.keys(next)) if (JSON.stringify(next[key]) === JSON.stringify(d.env[key])) delete next[key];
    if (Object.keys(next).length) s.draft.sky = next; else delete s.draft.sky;
    show(whole ? 0.8 : 0.2);
    if (before !== !!s.draft.sky) s.paintRail();
    paint(whole);
  }
  function paint(whole) {
    const e = env();
    foot.hidden = !s.draft.sky;
    for (const b of cards.children) b.setAttribute('aria-pressed', fits(moods.find(m => m.id === b.dataset.mood), e));
    if (!whole) return;
    const runs = e.cycle > 0;
    const pick = (label, options, value, set) => {
      const sel = h('select', { 'aria-label': label, onchange: () => set(options[sel.selectedIndex][0]) }, options.map(([v, text]) => h('option', { selected: v === value }, text)));
      return h('label.worlds-keep-line.is-pick', null, h('span', null, label), sel);
    };
    const cycles = CYCLES.some(([v]) => v === e.cycle) ? CYCLES : [...CYCLES, [e.cycle, `${Math.round(e.cycle)} minutes`]];
    lines.replaceChildren(
      pick('A day lasts', cycles, e.cycle, v => change({ ...NATURAL, cycle: v }, true)),
      slider(ui, { label: 'Hour', min: 0, max: 23.75, step: 0.25, value: e.time, read: v => (runs ? 'on the move' : clock(v)), disabled: runs, help: runs ? 'The clock runs by itself.' : 'The sky takes the colours of the hour.', input: v => change({ ...NATURAL, time: v }) }).el,
      pick('Weather', WEATHER, e.weather, v => change({ weather: v }, true)),
      slider(ui, { label: 'Clouds', min: 0, max: 100, step: 1, value: e.clouds * 100, read: share, input: v => change({ clouds: v / 100 }) }).el,
      slider(ui, { label: 'Stars', min: 0, max: 100, step: 1, value: e.stars * 50, read: share, help: 'They come out when it is dark.', input: v => change({ stars: v / 50 }) }).el,
      slider(ui, { label: 'Haze', min: 0, max: 100, step: 1, value: Math.sqrt(Math.min(1, e.fogDensity / FOG)) * 100, read: share, input: v => change({ fogDensity: Math.round((v / 100) ** 2 * FOG * 1e5) / 1e5 }) }).el,
    );
  }
  el.append(cards, lines, more ? h('div', null, more) : '', foot);
  show();
  paint(true);
}

// ── Rules ─────────────────────────────────────────────────────────────────
const BUILD = [['owner', 'Only me'], ['editors', 'Me and my builders'], ['everyone', 'Everybody who comes'], ['none', 'Nobody, not even me']];
const times = v => (Math.abs(v - 1) < 0.01 ? 'normal' : `${Math.round(v * 100) / 100} ×`);

export function rulesTab(s, el) {
  const { app, ui, h, d } = s, { rules } = d;
  /** Rules hold at once. A refused one goes back to what it was. */
  const set = patch => s.try(async () => { await s.patch({ rules: patch }); app.audio.play('switch:flip'); }).then(ok => { if (!ok) s.draw(); return ok; });

  const builders = d.members.filter(m => m.role === 'editor').length, warn = h('p.field-help');
  const say = () => { warn.textContent = d.rules.build === 'owner' && builders ? `Your ${builders === 1 ? 'builder' : `${builders} builders`} cannot build then.` : d.rules.build === 'everyone' ? 'Anybody can change everything. Save a state first.' : ''; warn.hidden = !warn.textContent; };
  const build = h('select', { 'aria-label': 'Who may build', onchange: () => set({ build: BUILD[build.selectedIndex][0] }).then(say) }, BUILD.map(([v, text]) => h('option', { selected: v === rules.build }, text)));
  say();

  const flip = (key, label, help) => toggle(ui, { label, help, value: rules[key], change: on => set({ [key]: on }) });
  const scale = (key, label, { min, max, base = 1, step = 0.05, help }) => slider(ui, { label, help, min, max, step, value: Math.min(max, Math.max(min, rules[key] / base)), read: times, change: v => set({ [key]: Math.round(v * base * 100) / 100 }) }).el;
  const body = ['gravity', 'speed', 'jump'], back = h('button.small.ghost', { onclick: async () => { if (await set(Object.fromEntries(body.map(key => [key, DEFAULT_RULES[key]])))) s.draw(); } }, 'Back to normal');

  el.append(
    h('section', null, h('h3', null, 'Building'), h('label.worlds-keep-line.is-pick', null, h('span', null, 'Who may build'), build), warn),
    h('section', null, h('h3', null, 'What visitors may do'),
      flip('fly', 'Fly', 'Builders always can.'), flip('glide', 'Glide and coin line', 'Off, nobody glides and nobody swings.'), flip('pvp', 'Fight each other', 'Matters only where there is something to fight with.'),
      slider(ui, { label: 'Places', min: 1, max: 100, step: 1, value: rules.maxPlayers, read: v => `${v} ${v === 1 ? 'person' : 'people'}`, help: 'When it is full, a second room of it opens for the next ones.', change: v => set({ maxPlayers: v }) }).el),
    h('section', null, h('div.row.spread', null, h('h3', null, 'How a body moves'), back),
      scale('gravity', 'Gravity', { min: 0.1, max: 2.5, base: DEFAULT_RULES.gravity, help: 'The moon would be about 0.15.' }), scale('speed', 'Speed', { min: 0.5, max: 3 }), scale('jump', 'Jump', { min: 0.5, max: 3 })),
  );
}

// ── Take down ─────────────────────────────────────────────────────────────
export function removeTab(s, el) {
  const { app, c, ui, h, d: { card } } = s, same = v => v.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase() === card.name.normalize('NFKC').toLowerCase();
  const field = h('input', { id: 'worlds-keep-gone', type: 'text', maxlength: LIMITS.worldName + 10, autocomplete: 'off', spellcheck: 'false', oninput: () => { go.disabled = !same(field.value); }, onkeydown: e => { if (e.key === 'Enter' && !go.disabled) go.click(); } });
  const go = h('button.danger.primary', { disabled: true, onclick: () => s.try(async () => {
    const inside = s.here();                                  // whoever is inside hears it from the kernel already
    await c.ask('remove', { world: card.id, name: field.value });
    app.audio.play('door:close');
    ui.closeAll();
    if (!inside) ui.toast(`${card.name} is gone.`, { icon: 'power-off' });
    app.bus.emit('worlds:gone', { id: card.id });
  }, go) }, `Take down ${card.name}`);
  el.append(
    h('h3', null, 'Take this world down'),
    h('p.sub', null, 'Everything built here goes, with its saved states, its guest book, its hearts and its invitations. Whoever is inside is brought to Overglass. Nobody can bring it back, not even you.'),
    ...(card.visibility === 'private' ? [] : [h('p.sub', null, 'If you only want to be alone in it, make it private under People. Nothing is lost then.')]),
    h('div.field', null, h('label.field-label', { for: 'worlds-keep-gone' }, 'Type the name of the world to go on: ', h('b.worlds-keep-word', null, card.name)), field),
    h('div', null, go));
}
