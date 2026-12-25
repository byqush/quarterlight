// The world maker: one panel. On the left the world as a turning miniature, on the right everything that can be chosen about it.
// Whatever is chosen here is remembered until a world has been made from it, also when the panel is closed in between.
import { LIMITS } from '../../../../shared/constants.js';
import { MOST, TAGS } from '../../shared/messages.js';

const QUIET_MS = 140;                    // fast clicking: only the choice somebody stops at is asked for
const LATE_MS = 220;                     // a picture that takes longer than this says that it is on its way
const BUILD_LIMIT_MS = 45000;            // a large world on a busy computer
const CLOCKS_MS = 1500;                  // so far the clock of the page may be off
const FLIGHT_MS = 2600;
const NEAR = 0.88;                       // how far the camera stands from the model, as a share of its width
const SEEDS = 1e6;                       // six digits: short enough to tell a friend
const THUMB = { width: 200, height: 112, turn: 0.7, tilt: 0.36, near: 0.56 };
const OWN = { id: 'own', title: 'Its own light', line: 'The hour this land was made for', env: null };

// Names to begin with. first + last, by land; a land nobody wrote words for takes the last row.
const WORDS = {
  studio: [['Quiet', 'Open', 'Second', 'Evening', 'Patient', 'Empty'], ['Stage', 'Floor', 'Rehearsal', 'Horizon', 'Workshop', 'Room']],
  meadow: [['Long', 'Lazy', 'Slow', 'Barefoot', 'Sunday', 'Borrowed'], ['Meadow', 'Afternoon', 'Hill', 'Pond', 'Picnic', 'Clearing']],
  islands: [['Drifting', 'Loose', 'High', 'Nearly', 'Hanging', 'Upper'], ['Islands', 'Gardens', 'Harbour', 'Bridges', 'Lanterns', 'Steps']],
  canyon: [['Red', 'Copper', 'Echoing', 'Deep', 'Rusty', 'Striped'], ['Canyon', 'River', 'Echo', 'Ledge', 'Crossing', 'Bend']],
  harbour: [['Night', 'Lantern', 'Late', 'Rainy', 'Last Boat', 'Salt'], ['Harbour', 'Quay', 'Pier', 'Lighthouse', 'Ferry', 'Tide']],
  snow: [['First', 'Silent', 'White', 'Woollen', 'Paper', 'Early'], ['Snow', 'Cabin', 'Winter', 'Peak', 'Pines', 'Morning']],
  desert: [['Buried', 'Amber', 'Forgotten', 'Dusty', 'Golden', 'Far'], ['Dunes', 'Arcade', 'Mirage', 'Station', 'Sundown', 'Palms']],
  void: [['One', 'Small', 'Last', 'Stubborn', 'Midnight', 'Lonely'], ['Lamp', 'Light', 'Spark', 'Window', 'Star', 'Platform']],
  other: [['Hidden', 'Late', 'Second', 'Quiet', 'Lucky', 'Velvet'], ['Place', 'Corner', 'Garden', 'Avenue', 'Lantern', 'Hour']],
};
/** Asks once the line is there, and again when it breaks before the answer, however long that takes: whoever gave up in between would make the same world twice. */
export async function whenBack({ net, bus }, ask) {
  for (let n = 1; ; n++) {
    if (!net.online) await new Promise(done => { bus.once('net:back', done); });
    try { return await ask(); } catch (err) { if (net.online && (!err.offline || n > 20)) throw err; }
    await new Promise(done => { setTimeout(done, 250); });
  }
}
const one = list => list[Math.floor(Math.random() * list.length)];
const newSeed = () => Math.floor(Math.random() * SEEDS);

/** A name worth keeping for a land; never the one that stands there already. */
export function suggestName(template, before = '', me = '') {
  const [first, last] = WORDS[String(template).split(':').pop()] ?? WORDS.other;
  for (let i = 0; i < 8; i++) {
    const dice = Math.random(), a = one(first), b = one(last);
    const name = dice < 0.16 && me && me.length <= 14 ? `${me}'s ${b}` : dice < 0.62 ? `The ${a} ${b}` : `${a} ${b}`;
    if (name !== before && a !== b) return name;
  }
  return `The ${one(first)} ${one(last)}`;
}

/** A group of buttons of which one is chosen: Tab reaches the chosen one, arrows choose another. leave(by) finds what comes above (-1) or below (1). */
function choices(ui, { label, cls, items, pick, leave }) {
  const buttons = new Map(items.map(({ value, content, title }) => [value, ui.h(`button.${cls}`, { role: 'radio', 'aria-checked': 'false', tabindex: '-1', title, onclick: () => pick(value) }, content)]));
  const all = [...buttons.values()], values = [...buttons.keys()];
  /** True when the key was used up. */
  function step(key, from) {
    const at = all.indexOf(from);
    if (at < 0) return false;
    const beside = all.findIndex((b, i) => i > 0 && b.offsetTop > all[0].offsetTop + 4), row = beside < 0 ? all.length : beside;
    const to = { ArrowRight: (at + 1) % all.length, ArrowLeft: (at - 1 + all.length) % all.length, ArrowDown: at + row, ArrowUp: at - row, Home: 0, End: all.length - 1 }[key];
    if (to === undefined) return false;
    if (to < 0 || to >= all.length) {                                 // nearest is not always next: a reel that runs sideways hides its chosen button far to the side
      const next = leave(to < 0 ? -1 : 1);
      next.focus({ focusVisible: true });
      next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      return true;
    }
    pick(values[to]);
    all[to].focus({ focusVisible: true });
    return true;
  }
  const used = (e, key) => { if (key && step(key, e.target.closest('button'))) { e.preventDefault(); e.stopPropagation(); } };
  const el = ui.h(`div.${cls}s`, { role: 'radiogroup', 'aria-label': label, onkeydown: e => { if (!e.ctrlKey && !e.altKey && !e.metaKey) used(e, e.key); } }, all);
  el.addEventListener('ui:pad', e => used(e, { Up: 'ArrowUp', Down: 'ArrowDown' }[e.detail.button]));
  return {
    el,
    get chosen() { return all.find(b => b.tabIndex === 0) ?? all[0]; },
    set(value) {
      for (const [v, b] of buttons) { b.setAttribute('aria-checked', String(v === value)); b.tabIndex = v === value ? 0 : -1; }
      const chosen = buttons.get(value);
      if (chosen && el.scrollWidth > el.clientWidth + 4) el.scrollTo({ left: chosen.offsetLeft - (el.clientWidth - chosen.offsetWidth) / 2, behavior: 'smooth' });
    },
  };
}

/** The miniature. want(source, env, now) asks for a world; the old one stays until the new one is there, and only the last wish is ever shown. */
function createStage(app, c, host, { onLate, onShown, onError }) {
  const { ui } = app, calm = () => ui.root.classList.contains('calm');
  const keyOf = s => `${s.template}#${s.seed}`;
  let view = null, wish = null, shown = null, timer = 0, lateTimer = 0, sizeTimer = 0, asked = -Infinity, dead = false, size = [0, 0], flight = 0;

  const canvas = () => ui.h('canvas', { style: { width: '100%', height: '100%' } });
  const measure = () => [Math.max(120, Math.round(host.clientWidth)), Math.max(120, Math.round(host.clientHeight))];
  function open(env, turn) { size = measure(); return c.mini.show({ width: size[0], height: size[1], canvas: canvas(), env, turn, tilt: 0.46, near: NEAR }); }

  /** The picture has a fixed number of pixels, so another size of the panel needs another picture. The old one is stretched until it is ready. */
  async function resize() {
    const [w, h] = measure();
    if (dead || flight || !view || (Math.abs(w - size[0]) < 12 && Math.abs(h - size[1]) < 12)) return;
    const old = view, next = open(shown?.env ?? wish?.env ?? {}, old.turn);
    if (shown) await next.set({ source: shown.source, still: true });
    if (dead || view !== old) { next.stop(); return; }
    view = next;
    old.canvas.replaceWith(next.canvas);
    old.stop();
  }
  const eyes = new ResizeObserver(() => { clearTimeout(sizeTimer); sizeTimer = setTimeout(resize, 180); });
  eyes.observe(host);

  function settled() { clearTimeout(lateTimer); lateTimer = 0; onLate(false); }
  async function load() {
    const mine = wish;
    asked = performance.now();
    try {
      // Made ready first and handed over only while it is still the wish: a world somebody has clicked away is never seen.
      const mesh = await c.mini.mesh(mine.source, mine.env);
      if (!dead && mine.key === wish.key) {
        const now = wish;
        await view.set({ env: now.env, source: now.source, still: shown?.key === now.key });
        shown = now;
        settled();
        onShown(now.source, mesh.mini);
      }
      mesh.dispose();
    } catch (err) { if (!dead && mine.key === wish.key) { settled(); onError(err); } }
  }

  let from = null;
  host.addEventListener('pointerdown', e => { if (e.button || flight || e.target.closest('button')) return; from = [e.clientX, e.clientY]; host.setPointerCapture(e.pointerId); host.classList.add('is-held'); });
  host.addEventListener('pointermove', e => { if (!from) return; view?.drag(e.clientX - from[0], e.clientY - from[1]); from = [e.clientX, e.clientY]; });
  for (const evt of ['pointerup', 'pointercancel']) host.addEventListener(evt, () => { from = null; host.classList.remove('is-held'); });

  return {
    /** mood: true when the light was chosen for its own sake, then the old world may already wear it. */
    want(source, env, mood) {
      wish = { key: keyOf(source), source, env };
      if (!view) { view = open(env, 0.7); host.prepend(view.canvas); }
      clearTimeout(timer);
      if (shown?.key === wish.key) { shown = wish; settled(); view.set({ env }); return; }
      if (mood) view.set({ env });
      if (!lateTimer) lateTimer = setTimeout(() => onLate(true), LATE_MS);
      timer = setTimeout(load, performance.now() - asked > QUIET_MS * 2 ? 0 : QUIET_MS);
    },
    turn(dx, dy = 0) { view?.drag(dx, dy); },
    get idle() { return !!shown && shown.key === wish?.key; },
    /** Down towards the land while the server builds. Returns the way back. */
    fly() {
      if (!view || calm()) return () => {};
      view.set({ near: NEAR / 1.9, over: FLIGHT_MS / 1000 });
      const start = performance.now();
      let sunk = 0;
      const sink = () => {
        const t = Math.min(1, (performance.now() - start) / FLIGHT_MS), goal = 46 * t * t * (3 - 2 * t);
        view?.drag(0, sunk - goal);
        sunk = goal;
        flight = t < 1 ? requestAnimationFrame(sink) : -1;
      };
      flight = requestAnimationFrame(sink);
      return () => { cancelAnimationFrame(flight); flight = 0; view?.set({ near: NEAR }); view?.drag(0, sunk); resize(); };
    },
    /** The picture leaves the panel, fills the window and gives way to the journey. Resolves when it covers everything. */
    async dive() {
      if (!view || calm() || !host.isConnected) return () => {};
      const r = host.getBoundingClientRect(), box = ui.root.getBoundingClientRect(), px = v => `${v}px`;
      const at = { left: px(r.left - box.left), top: px(r.top - box.top), width: px(r.width), height: px(r.height) }, full = { left: '0px', top: '0px', width: px(box.width), height: px(box.height) };
      const cover = ui.h('div.worlds-wish-dive', { style: at, 'aria-hidden': 'true' }, view.canvas);
      ui.root.append(cover);
      await cover.animate([at, full], { duration: 420, easing: 'cubic-bezier(0.5, 0, 0.2, 1)', fill: 'forwards' }).finished.catch(() => {});
      return () => cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 460, fill: 'forwards' }).finished.catch(() => {}).then(() => cover.remove());
    },
    stop() {
      dead = true;
      eyes.disconnect();
      if (flight > 0) cancelAnimationFrame(flight);
      for (const t of [timer, lateTimer, sizeTimer]) clearTimeout(t);
      view?.stop();
    },
  };
}

export function createMaker(app, c) {
  const { ui, audio } = app, { h, icon } = ui;
  const thumbs = new Map();                                   // template -> { seed, url }, one small picture per land
  const fixed = new Set();                                    // lands that look the same whatever the dice say
  let lands = null, draft = null, building = false;

  const myName = () => app.store.get('me')?.name ?? '';
  const landOf = id => lands.find(t => t.id === id);
  const seedOf = id => { const s = draft.seeds[id] ??= { list: [newSeed()], at: 0 }; return s.list[s.at]; };
  function begin() {
    const land = one(lands.filter(t => !/studio|void/.test(t.id))) ?? lands[0];
    return { land: land.id, seeds: {}, mood: OWN.id, name: suggestName(land.id, '', myName()), named: false, blurb: '', tags: [], more: false };
  }

  function mount(el, wanted) {
    el.classList.add('worlds-wish');
    let gone = false, stop = null;
    const start = () => {
      el.replaceChildren(h('p.screen.worlds-wish-wait', { role: 'status' }, 'LOOKING FOR LAND'));
      c.ask('templates').then(({ templates, left, wait }) => {
        if (gone) return;
        if (!templates.length) throw new Error('There is no land to build on right now.');
        lands = templates;
        if (!draft || !landOf(draft.land)) draft = begin();
        if (wanted && landOf(wanted.template)) { draft.land = wanted.template; if (!draft.named) draft.name = suggestName(draft.land, '', myName()); }
        if (Number.isInteger(wanted?.seed)) draft.seeds[draft.land] = { list: [wanted.seed >>> 0], at: 0 };
        if (typeof wanted?.name === 'string' && wanted.name) { draft.name = wanted.name.slice(0, LIMITS.worldName); draft.named = true; }
        el.replaceChildren();
        stop = fill(el, left, wait);
      }).catch(err => {
        if (gone) return;
        el.replaceChildren(h('div.empty', null, icon('circle-alert'), h('p', null, err.message), h('button', { onclick: start }, 'Try again')));
      });
    };
    start();
    return () => { gone = true; stop?.(); };
  }

  function fill(el, left, wait) {
    const sky = [OWN, ...c.skies()];
    if (!sky.some(m => m.id === draft.mood)) draft.mood = OWN.id;
    const moodOf = () => sky.find(m => m.id === draft.mood), envOf = () => moodOf().env ?? landOf(draft.land).env, sourceOf = () => ({ template: draft.land, seed: seedOf(draft.land) });
    let gone = false, painting = false, thumbTimer = 0, mark = null;

    // ── the picture ───────────────────────────────────────────────────────
    const title = h('h3.worlds-wish-title'), blurb = h('p.worlds-wish-line'), note = h('p.screen.worlds-wish-note', { role: 'status' }), number = h('span.screen.worlds-wish-number');
    const back = h('button.small.square', { 'aria-label': 'Back to the one before', title: 'Back to the one before', onclick: () => roll(-1) }, icon('undo-2'));
    const dice = h('button.small', { onclick: () => roll(1) }, icon('dices'), 'Another one');
    const host = h('div.worlds-wish-stage', { tabindex: '0', role: 'group', 'aria-label': 'The world as a model. Left and right turn it.', onkeydown(e) {
      const by = { ArrowLeft: 26, ArrowRight: -26 }[e.key];
      if (e.target !== host || !by) return;
      e.preventDefault(); e.stopPropagation();
      stage.turn(by);
    } }, h('div.worlds-wish-words', null, title, blurb), h('div.worlds-wish-seed', null, number, back, dice), note);
    host.addEventListener('ui:pad', e => {
      const by = { Left: 26, Right: -26 }[e.detail.button];
      if (e.target === host && by) { e.preventDefault(); stage.turn(by); }
    });
    // From the picture and from the name straight to what is chosen, whatever lies nearer.
    const onward = (el, key, to) => {
      const go = e => { if (e.target !== el && !el.contains(e.target)) return; e.preventDefault(); e.stopPropagation(); const next = to(); next.focus({ focusVisible: true }); next.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
      el.addEventListener('keydown', e => { if (e.key === `Arrow${key}`) go(e); });
      el.addEventListener('ui:pad', e => { if (e.detail.button === key) go(e); });
    };
    onward(host, 'Down', () => (document.activeElement === host && !dice.hidden ? dice : reel.chosen));
    const stage = createStage(app, c, host, {
      onLate(on) { host.classList.toggle('is-late', on); if (!building) note.textContent = on ? 'FINDING THE PLACE' : ''; },
      onError(err) { if (!building) note.textContent = `${err.message.toUpperCase()} YOU CAN STILL MAKE IT.`; },
      onShown(source, mini) {
        const print = `${mini.cells.length}:${mini.cells.reduce((n, v) => (Math.imul(n, 31) + v) | 0, 7)}:${mini.trees.length}:${mini.lamps.join()}`;
        if (mark?.template === source.template && mark.seed !== source.seed && mark.print === print) { fixed.add(source.template); words(); }
        mark = { ...source, print };
        clearTimeout(thumbTimer);
        thumbTimer = setTimeout(paintThumbs, 350);
      },
    });

    function words() {
      const land = landOf(draft.land), s = draft.seeds[draft.land], same = fixed.has(draft.land);
      title.textContent = land.title;
      blurb.textContent = land.blurb;
      number.textContent = same ? 'THE SAME EVERYWHERE' : `NO. ${String(seedOf(draft.land)).padStart(6, '0')}`;
      if (same && host.contains(document.activeElement)) host.focus();
      dice.hidden = same;
      back.hidden = same || !s || s.at === 0;
    }
    const look = mood => { words(); stage.want(sourceOf(), envOf(), mood); };

    function roll(by) {
      const s = draft.seeds[draft.land];
      if (by < 0) { if (!s.at) return; s.at--; if (!s.at) dice.focus(); } else {
        s.list.length = s.at + 1;
        s.list.push(newSeed());
        if (s.list.length > 30) s.list.shift();
        s.at = s.list.length - 1;
        audio.play('worlds:wish-dice');
      }
      look(false);
    }

    // ── lands and light ───────────────────────────────────────────────────
    const pictures = new Map(lands.map(t => [t.id, h('span.worlds-wish-thumb', { style: { background: `linear-gradient(${t.env.zenith ?? 'var(--dusk)'}, ${t.env.horizon ?? 'var(--ember)'} 72%, ${t.env.ground ?? 'var(--ink)'} 73%)` } })]));
    const showThumb = id => { const img = h('img', { src: thumbs.get(id).url, alt: '', draggable: false }); pictures.get(id).replaceChildren(img); };
    for (const id of thumbs.keys()) if (pictures.has(id)) showThumb(id);
    const reel = choices(ui, { label: 'Land', cls: 'worlds-wish-land', leave: by => (by < 0 ? name : dial.chosen), items: lands.map(t => ({ value: t.id, content: [pictures.get(t.id), h('span', null, t.title)] })), pick(id) {
      if (id === draft.land) return;
      draft.land = id;
      reel.set(id);
      if (!draft.named) { draft.name = suggestName(id, '', myName()); name.value = draft.name; }
      audio.play('relay:click', { volume: 0.6 });
      look(false);
    } });
    const dial = choices(ui, { label: 'Light', cls: 'worlds-wish-mood', leave: by => (by < 0 ? reel.chosen : more), items: sky.map(m => ({ value: m.id, title: m.line, content: [h('i', { style: skyStyle(m.env) }, m.env ? null : icon('sparkles', 16)), h('span', null, m.title)] })), pick(id) {
      draft.mood = id;
      dial.set(id);
      moodLine.textContent = moodOf().line;
      look(true);
    } });
    const moodLine = h('span.worlds-wish-hint', { 'aria-live': 'polite' }, moodOf().line);

    /** One after the other, and never while the large picture is still on its way: that one is what people are waiting for. */
    async function paintThumbs() {
      if (painting) return;
      painting = true;
      try {
        for (const t of [landOf(draft.land), ...lands]) {
          const seed = seedOf(t.id);
          if (thumbs.get(t.id)?.seed === seed) continue;
          while (!gone && !building && !stage.idle) await new Promise(r => { setTimeout(r, 120); });
          if (gone || building) return;
          const blob = await c.mini.still({ template: t.id, seed }, t.env, THUMB);
          const old = thumbs.get(t.id), url = URL.createObjectURL(blob);
          thumbs.set(t.id, { seed, url });
          if (old) setTimeout(() => URL.revokeObjectURL(old.url), 4000);
          if (gone) return;
          showThumb(t.id);
          await new Promise(r => { setTimeout(r, 60); });
        }
      } catch { /* the sky of the land stays, which is a picture too */ } finally { painting = false; }
    }

    // ── words ─────────────────────────────────────────────────────────────
    let entering = false;                                              // the pointer that is down now brings the focus into the name
    const wrong = h('p.field-error', { role: 'alert' });
    const name = h('input.worlds-wish-name', { type: 'text', maxlength: LIMITS.worldName, value: draft.name, autocomplete: 'off', spellcheck: 'false', id: 'worlds-wish-name',
      oninput: () => { draft.name = name.value; draft.named = name.value.trim() !== ''; wrong.textContent = ''; name.removeAttribute('aria-invalid'); },
      onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); make(); } },
      // A name nobody has typed is a suggestion: the first letter replaces all of it. With a mouse only the click is late enough, the press before it sets the caret.
      onpointerdown: () => { entering = document.activeElement !== name; },
      onclick: () => { if (entering && !draft.named && name.selectionStart === name.selectionEnd) name.select(); entering = false; },
      onfocus: () => { if (!draft.named) name.select(); } });
    const another = h('button.square', { 'aria-label': 'Suggest another name', title: 'Suggest another name', onclick() {
      draft.name = name.value = suggestName(draft.land, name.value, myName());
      draft.named = false;
      wrong.textContent = '';
      name.removeAttribute('aria-invalid');
    } }, icon('shuffle'));

    onward(name, 'Down', () => reel.chosen);
    const room = h('span.num.dim'), count = () => { room.textContent = `${LIMITS.blurb - about.value.length} left`; };
    const about = h('textarea', { maxlength: LIMITS.blurb, rows: 3, id: 'worlds-wish-about', value: draft.blurb, placeholder: 'What will people find here?', oninput: () => { draft.blurb = about.value; count(); told(); } });
    count();
    const chips = TAGS.map(tag => h('button.chip', { 'aria-pressed': String(draft.tags.includes(tag)), onclick() {
      draft.tags = draft.tags.includes(tag) ? draft.tags.filter(t => t !== tag) : [...draft.tags, tag];
      paintTags();
    } }, tag));
    function paintTags() {
      const full = draft.tags.length >= MOST.tags;
      chips.forEach((chip, i) => { const on = draft.tags.includes(TAGS[i]); chip.setAttribute('aria-pressed', String(on)); chip.disabled = full && !on; });
      told();
    }
    const said = h('span.dim.truncate'), extra = h('div.col.worlds-wish-extra', { id: 'worlds-wish-extra', hidden: !draft.more },
      h('label.field', { for: 'worlds-wish-about' }, h('span.row.spread', null, h('span.field-label', null, 'What it is about'), room), about),
      h('div.field', { role: 'group', 'aria-label': 'Tags' }, h('span.field-label', null, `Up to ${MOST.tags} words to find it by`), h('div.row.wrap.gap-s', null, chips)));
    const more = h('button.ghost.small.worlds-wish-more', { 'aria-expanded': String(draft.more), 'aria-controls': 'worlds-wish-extra', onclick() {
      draft.more = !draft.more;
      more.setAttribute('aria-expanded', String(draft.more));
      extra.hidden = !draft.more;
      told();
      if (draft.more) extra.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } }, icon('chevron-down'), 'More', said);
    function told() { said.textContent = draft.more ? '' : [draft.blurb.trim(), draft.tags.join(', ')].filter(Boolean).join(' · ') || 'a description and tags'; }
    paintTags();

    // ── the button ────────────────────────────────────────────────────────
    const limit = app.store.get('me')?.role === 'guest' ? MOST.guestWorlds : MOST.worlds;
    const go = h('button.primary.worlds-wish-go', { onclick: () => make(), 'data-autofocus': true, disabled: left < 1 }, 'MAKE IT');
    const small = h('p.worlds-wish-left', { class: left < 1 || wait ? 'is-full' : '' }, wait && left > 0 ? wait : left < 1
      ? `You own ${limit} worlds, and that is the limit${limit === MOST.guestWorlds ? ' for a guest' : ''}. Take one down to make room.`
      : `Private until you open it. You can make ${left} ${left === 1 ? 'more, the last one' : 'more'}.`);

    const many = `Light, ${sky.length} of them`, lights = h('section', null, h('h3.label', null, many, moodLine), dial.el);
    const side = h('div.worlds-wish-side', null,
      h('div.worlds-wish-form', null,
        h('section', null, h('label.label', { for: 'worlds-wish-name' }, 'What is it called?'), h('div.row.gap-s', null, h('div.grow', null, name), another), wrong),
        h('section', null, h('h3.label', null, 'Land'), reel.el),
        lights,
        h('section.worlds-wish-moreover', null, more, extra)),
      h('div.worlds-wish-foot', null, go, small));

    async function make() {
      if (building || left < 1) return;
      const wish = { name: name.value.trim(), ...sourceOf(), blurb: draft.blurb.trim(), tags: draft.tags };
      const light = moodOf().env;
      if (light) wish.env = light;
      if (!wish.name) { wrong.textContent = 'A world needs a name.'; name.setAttribute('aria-invalid', 'true'); name.focus(); return; }
      building = true;
      wrong.textContent = '';
      side.inert = true;
      dice.disabled = back.disabled = true;
      host.classList.add('is-building');
      go.textContent = 'BUILDING';
      note.textContent = `BUILDING ${wish.name.toUpperCase()}`;
      audio.play('worlds:wish-rise');
      const up = stage.fly(), t0 = performance.now(), since = app.net.now();
      try {
        const { card, party } = await app.net.request('worlds.create', wish, { timeout: BUILD_LIMIT_MS }).catch(err => afterAll(err, since, performance.now() - t0));
        draft = null;
        thumbs.get(wish.template) && (thumbs.get(wish.template).seed = -1);          // the next world of this land is another one
        c.changed(card);
        await new Promise(r => { setTimeout(r, Math.max(0, 1100 - (performance.now() - t0))); });
        building = false;
        if (gone) { await offer(card); return; }
        const fade = await stage.dive(), trip = c.go(card);
        fade();
        await trip;
        if (app.store.get('world')?.id === card.id) ui.toast(`${card.name} is yours. ${party ? 'Only you and your party can come in.' : 'Nobody else can see it yet.'}`, { kind: 'good', icon: 'sparkles', ms: 7000 });
      } catch (err) {
        building = false;
        if (gone) { c.say(err); return; }
        up();
        side.inert = false;
        dice.disabled = back.disabled = false;
        host.classList.remove('is-building');
        go.textContent = 'MAKE IT';
        note.textContent = '';
        wrong.textContent = err.message;
        audio.play('ui:error');
        go.focus();
        wrong.scrollIntoView({ block: 'nearest' });
      }
    }
    /** Somebody closed the panel while the server was still building. They are not pulled out of whatever they do now. */
    async function offer(card) {
      if (await ui.confirm(`${card.name} is ready. Go there now?`, { yes: 'Go there', no: 'Later' })) await c.go(card); else await later(card);
    }
    /** No answer came, but the server may have built it all the same. It is asked, so that nobody makes the same world twice. */
    async function afterAll(err, since, waited) {
      if (!err.offline && app.net.online && waited < BUILD_LIMIT_MS) throw err;
      note.textContent = 'ASKING WHETHER IT IS THERE';
      const { world } = await whenBack(app, () => c.ask('unseen')).catch(() => { throw err; });
      if (!world || world.created < since - CLOCKS_MS) throw err;
      return { card: (await c.ask('card', { world: world.id })).card, party: world.party };
    }

    el.append(host, side);
    const unsign = moreSign(side.firstElementChild, lights, many);
    reel.set(draft.land);
    dial.set(draft.mood);
    look(true);
    if (go.disabled) host.focus({ preventScroll: true }); else if (el.contains(document.activeElement) || document.activeElement === el.closest('.panel') || document.activeElement === document.body) go.focus({ preventScroll: true });
    return () => { gone = true; unsign(); clearTimeout(thumbTimer); stage.stop(); };
  }

  /** The sign of the main menu at the lower edge, while something lies below it. While `part` cannot be seen at all the sign says what it is: words. */
  function moreSign(list, part, words) {
    const label = h('span');
    const sign = h('button.cab-more.worlds-wish-below', { tabindex: '-1', 'aria-hidden': 'true', onclick: () => list.scrollBy({ top: list.clientHeight * 0.7, behavior: c.calm() ? 'auto' : 'smooth' }) }, icon('chevron-down', 18), label);
    const look = () => {
      sign.style.visibility = list.scrollHeight - list.scrollTop - list.clientHeight > 10 ? 'visible' : 'hidden';
      label.textContent = part.offsetTop - list.offsetTop + part.firstElementChild.offsetHeight > list.scrollTop + list.clientHeight - sign.offsetHeight * 0.6 ? words : 'More';
    }, sizes = new ResizeObserver(look);
    for (const el of [list, ...list.children]) sizes.observe(el);                 // a longer description moves what lies below
    list.append(sign);
    list.addEventListener('scroll', look, { passive: true });
    look();
    return () => sizes.disconnect();
  }

  /** A small sky: above, the horizon, and the ground under it. */
  const skyStyle = env => (env ? { background: `linear-gradient(${env.zenith}, ${env.horizon} 74%, ${env.ground} 75%)` } : {});

  async function later(world) {
    ui.toast(`${world.name} is in your atlas, under Mine.`, { icon: 'orbit' });
    await c.ask('unseen', { later: world.id });
  }

  const panel = ui.panel({ id: 'worlds-wish', title: 'Make a world', icon: 'wand-sparkles', size: 'full', menu: { label: 'Make a world', order: 12, group: 'play' }, mount });
  return {
    later,
    /** opts: { template, seed, name }, all optional. */
    open(opts) {
      if (building) { ui.toast('Your last world is still being built. One moment.'); return; }
      panel.open(opts && !(opts instanceof Event) && typeof opts === 'object' ? opts : undefined);
    },
  };
}
