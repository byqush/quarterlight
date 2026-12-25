// The mirror room: choosing who you are and what you wear. Everything here happens on a draft; the others see it after Done.
//   draft.look    the plain parts, without `worn`
//   draft.wear    { slot: { item, stack } or null }; stack is null while something is only tried on
import { SLOTS, wornEntry, isWorn } from '../../shared/closet.js';
import { createStage, registerMoves } from './stage.js';
import { createEditor, createPlain, createThumbs, somebody, SAME_PLACE, TABS } from './editor.js';
import { createCloset, BODY, VIEW_OF } from './closet.js';
import { createOutfits } from './outfits.js';
import { mirrorModel } from './prop.js';
import { createKeep } from './keep.js';
import { byTouch } from '../parts.js';
import { NAME_COLORS, colourName } from '../../shared/colours.js';

const MORE_TABS = [{ id: 'closet', title: 'Closet', icon: 'door-open' }, { id: 'outfits', title: 'Outfits', icon: 'layout-grid' }];
/** On a phone the colour and the initials would push the buttons off the glass, or leave no room for the choices: there they have a tab of their own. */
const SIGN = { id: 'sign', title: 'Name tag', icon: 'id-card' }, SMALL = '(max-height: 480px), (max-width: 560px)';
const STEPS = 80, JOIN_MS = 700;                     // steps back; quick changes of one kind closer than this are one step
const ARRIVAL_MS = 2600;                             // so long the picture of an arrival lies over the world
const copy = v => JSON.parse(JSON.stringify(v)), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const names = list => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);

function defineSounds(app) {
  /** Filtered noise with a soft beginning and end: cloth, or the brush of a curtain. */
  const brush = (ctx, out, at, { from, to, gain, long }) => {
    const n = Math.ceil(ctx.sampleRate * long), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / n) ** 2;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; f.type = 'bandpass'; f.Q.value = 0.8; g.gain.value = gain;
    f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + long);
    src.connect(f).connect(g).connect(out);
    src.start(at);
  };
  const ping = (ctx, out, at, freq, gain, long, type = 'sine') => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0005, at + long);
    o.connect(g).connect(out);
    o.start(at); o.stop(at + long + 0.02);
  };
  app.audio.define('avatars:mirror-cloth', { bus: 'ui', volume: 0.5, seconds: 0.4, jitter: 0.08, make(ctx, out, at) { brush(ctx, out, at, { from: 900, to: 2600, gain: 0.5, long: 0.16 }); brush(ctx, out, at + 0.12, { from: 2200, to: 700, gain: 0.35, long: 0.2 }); } });
  app.audio.define('avatars:mirror-coins', { bus: 'ui', volume: 0.5, seconds: 0.8, make(ctx, out, at) { for (const [t, f] of [[0, 2217], [0.07, 2794], [0.15, 2349]]) { ping(ctx, out, at + t, f, 0.22, 0.32); ping(ctx, out, at + t, f * 2.58, 0.07, 0.16); } } });
  app.audio.define('avatars:mirror-bulbs', { soon: true, bus: 'ui', volume: 0.45, seconds: 1.3, make(ctx, out, at) { [294, 440, 587, 740].forEach((f, i) => { ping(ctx, out, at + i * 0.08, f, 0.16, 0.8, 'triangle'); brush(ctx, out, at + i * 0.08, { from: 3000, to: 1800, gain: 0.12, long: 0.03 }); }); } });
}

export function createMirror(app, parts) {
  const { h, icon } = app.ui;
  const me = () => app.store.get('me'), chosen = () => !!me()?.avatar?.kind, skipKey = () => `avatars.skipped:${me()?.id}`;
  const memory = {};                                 // colours of the kinds of bodies that were looked at
  const keep = createKeep(app);
  let parked = null;                                 // a draft whose panel was closed, or whose page was loaded anew, before anybody decided about it: { draft, first, tab, sign }
  let room = null, guard = null;                     // guard: asks before the open panel may be closed

  defineSounds(app);
  registerMoves(app);

  /** The plain parts of who I am now. Who never chose sees the body drawn from the name, as everybody else does. */
  function plainNow() {
    const a = me().avatar, { worn, ...look } = app.avatars.normalize(a?.kind ? a : app.avatars.random(a?.from ?? me().name));
    return look;
  }
  const defOf = id => { const def = app.reg.items.get(id); return isWorn(def) ? def : null; };
  const stacks = () => (app.store.get('items') ?? []).filter(s => defOf(s.item));
  function wearNow() {
    const out = {};
    for (const { id } of SLOTS) { const s = stacks().find(x => x.equipped === id); out[id] = s ? { item: s.item, stack: s.id } : null; }
    return out;
  }

  // ── the draft and everything that can be done with it ───────────────────
  function createRoom({ stage, start, changed }) {
    let base = { look: plainNow(), wear: wearNow() }, draft = start ? copy(start) : copy(base), past = [], future = [], over = null, lastKey = '', lastAt = 0;

    /** What is in a place: { def, stack, c, f }, stack null while only trying on. A thing bought in the meantime counts as owned at once. */
    function entry(slot) {
      const w = draft.wear[slot], def = w && defOf(w.item);
      if (!def) return null;
      const all = stacks(), stack = all.find(s => s.id === w.stack) ?? all.find(s => s.item === w.item) ?? null;
      return { def, stack, ...colorsOf(stack ?? { item: w.item }) };
    }
    function colorsOf(stack) { const { c, f } = wornEntry(defOf(stack.item), stack.meta); return { c, f }; }
    function full() {
      const worn = {};
      for (const { id } of SLOTS) { const e = entry(id); if (e) worn[id] = { id: e.def.id, c: e.c, f: e.f }; }
      if (over) worn[over.slot] = over.piece;
      return { ...draft.look, worn };
    }
    const show = () => stage.set(full());

    function step(next, { key = '', focus = null, react = null } = {}) {
      if (same(next, draft)) { if (focus) stage.focus(focus); return; }
      const t = performance.now();
      if (!key || key !== lastKey || t - lastAt > JOIN_MS || !past.length) { past.push(draft); if (past.length > STEPS) past.shift(); }
      lastKey = key; lastAt = t;
      future = [];
      draft = next;
      show();
      if (focus) stage.focus(focus, { turn: !key });
      if (react) { stage.react(react); app.audio.play('avatars:mirror-cloth'); }
      changed();
    }
    function travel(from, to) {
      if (!from.length) return;
      to.push(draft);
      draft = from.pop();
      lastKey = '';
      show();
      changed();
    }

    /** What the server has to hear. Things only tried on are not part of it. */
    function news() {
      const clothes = {};
      for (const { id } of SLOTS) {
        const e = entry(id), was = base.wear[id]?.stack ?? '', want = e ? e.stack?.id : '';
        if (want !== undefined && want !== was) clothes[id] = want;
      }
      const look = same(draft.look, base.look) ? null : draft.look;
      return { look, clothes, any: !!look || Object.keys(clothes).length > 0 };
    }
    const tried = () => SLOTS.map(s => entry(s.id)).filter(e => e && !e.stack).map(e => e.def.title);

    const api = {
      entry, colorsOf, full, stacks, defOf, tried,
      look: () => draft.look, draft: () => draft, dirty: () => news().any,
      canUndo: () => past.length > 0, canRedo: () => future.length > 0,
      undo: () => travel(past, future), redo: () => travel(future, past),
      focus: (view, opts) => stage.focus(view, opts),
      change(look, opts) { const { worn, ...plain } = app.avatars.normalize(look); step({ look: plain, wear: draft.wear }, opts); },
      wear(slot, what, opts) { step({ look: draft.look, wear: { ...draft.wear, [slot]: what } }, opts); },
      strip() { step({ look: draft.look, wear: Object.fromEntries(SLOTS.map(s => [s.id, null])) }, { focus: 'full', react: 'full' }); },
      /** Back to how the others see me. A step like any other, so it can be undone. */
      reset() { step(copy(base), { focus: 'full', react: 'full' }); },
      /** A colour that is only being considered at the dye bench. */
      preview(slot, piece) { const next = piece ? { slot, piece } : null; if (same(next, over)) return; over = next; show(); },
      async buy(def) {
        const { stack } = await app.net.request('avatars.buy', { item: def.id, price: def.price });
        const w = draft.wear[def.slot];
        if (w?.item === def.id) draft = { look: draft.look, wear: { ...draft.wear, [def.slot]: { item: def.id, stack: stack.id } } };
        changed();
        return stack;
      },
      /** Sends the draft. always: also when nothing was changed, which is how a first look is accepted as it is. */
      async send({ always = false } = {}) {
        const { look, clothes, any } = news();
        if (!any && !always) return;
        const sent = copy(draft);
        await app.net.request('avatars.dress', { ...(look || always || !chosen() ? { look: sent.look } : {}), ...(Object.keys(clothes).length ? { clothes } : {}) });
        base = { look: sent.look, wear: Object.fromEntries(SLOTS.map(({ id }) => { const e = entry(id); return [id, id in clothes ? (e?.stack ? { item: e.def.id, stack: e.stack.id } : null) : base.wear[id]]; })) };
        changed();
      },
      /** The server put on a whole outfit. */
      adopt() {
        const next = { look: plainNow(), wear: wearNow() };
        base = copy(next);
        step(next, { focus: 'full', react: 'full' });
      },
      /** The bag changed. Places nobody touched here follow it. */
      items() {
        const now = wearNow(), wear = { ...draft.wear };
        for (const { id } of SLOTS) if (same(draft.wear[id], base.wear[id])) wear[id] = now[id];
        base = { ...base, wear: now };
        draft = { ...draft, wear };
        show();
      },
    };
    return api;
  }

  // ── the panel ───────────────────────────────────────────────────────────
  const panel = app.ui.panel({
    id: 'avatars', title: 'Wardrobe', icon: 'shirt', size: 'full', key: 'KeyK', menu: { label: 'Wardrobe', order: 20, group: 'yours' }, bare: true,
    when: () => !!me(),
    /** K, the cross or a click beside it while something was changed: ask first, and stay where one is until there is an answer. */
    before: () => guard?.() !== false,
    mount(el, data) { return openRoom(el, { first: !!data?.first, tab: data?.tab }); },
  });

  function openRoom(el, { first, tab: wanted }) {
    const from = parked;
    parked = null;
    clearTimeout(from?.timer);
    first ||= !!from?.first;
    const frame = el.closest('[role=dialog]') ?? el, tabsHere = first ? [...TABS, SIGN] : [...TABS, ...MORE_TABS];
    let tab = null, tabId = '', done = false, busy = false, colour = from?.sign?.colour ?? me().color;
    const start = from?.draft ?? null, stage = createStage(app, { look: me().avatar, name: me().name });
    room = createRoom({ stage, start, changed: () => { tab?.update(); buttons(); remember(); } });
    stage.set(room.full());

    // left: the stage and what works on the whole figure
    const tool = (id, name, label, run) => h('button.square', { 'data-act': id, 'aria-label': label, title: label, onclick: run }, icon(name, 20));
    const undo = tool('undo', 'undo-2', 'Undo', () => room.undo()), redo = tool('redo', 'redo-2', 'Redo', () => room.redo());
    const shuffle = h('button', { 'data-act': 'shuffle', 'data-autofocus': first, onclick: () => room.change(somebody(app, room.full()), { focus: 'full', react: 'full' }) }, icon('dices', 20), 'Somebody else');
    const strip = first ? null : tool('strip', 'archive-restore', 'Take off everything from the closet', () => room.strip());
    const left = h('div.avatars-mirror-left', null, stage.el, h('div.avatars-mirror-tools', null, shuffle, undo, redo, strip));

    // right: the choices
    const body = h('div.avatars-mirror-body'), foot = h('div.avatars-mirror-foot');
    const tabs = h('div.tabs', { role: 'tablist' }, tabsHere.map(t => h('button', { role: 'tab', 'data-tab': t.id, onclick: () => show(t.id) }, icon(t.icon, 18), t.title)));
    const close = h('button.ghost.square.small', { 'aria-label': 'Close the wardrobe', title: 'Close', onclick: leave }, icon('x'));
    const head = first
      ? h('header.avatars-mirror-head.is-first', null, h('div.grow', null, h('h2', null, 'Who are you today?'), h('p.sub', null, 'You can change all of it later, in your wardrobe.')))
      : h('header.avatars-mirror-head', null, icon('shirt', 24), h('h2.grow', null, 'Wardrobe'), close);
    const root = h('div.avatars-mirror', { class: first ? 'is-first' : '' }, left, h('div.avatars-mirror-right', null, head, tabs, body, foot));
    const thumbs = createThumbs(app, root, stage.shown);

    const hidden = place => room.entry(place)?.def.title ?? null;
    const signPage = h('div.avatars-mirror-sections');
    const MAKE = { closet: () => createCloset(app, parts, room), outfits: () => createOutfits(app, parts, room), sign: () => ({ el: signPage, update() {}, view: () => 'full', off() { signPage.remove(); } }) };
    function show(id) {
      if (!tabsHere.some(t => t.id === id)) id = tabsHere[0].id;
      tab?.off();
      tabId = id;
      tab = MAKE[id]?.() ?? createPlain(app, { tab: id, get: room.look, change: room.change, focus: room.focus, thumbs, memory, hidden, uncover: slot => room.wear(slot, null, { focus: VIEW_OF[slot], react: VIEW_OF[slot] }) });
      for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.tab === id));
      tabs.querySelector(`[data-tab=${id}]`).scrollIntoView({ block: 'nearest', inline: 'nearest' });       // large letters on a phone: the last names stand beyond the edge
      body.replaceChildren(tab.el);
      body.scrollTop = 0;
      stage.focus(tab.view());
      buttons();
      remember();
    }

    // the line at the bottom
    const status = h('p.sub.grow', { 'aria-live': 'polite' }), go = h('button.primary.big', { 'data-act': 'done', onclick: () => finish() });
    const initials = first ? h('input.avatars-mirror-initials', { type: 'text', maxlength: 3, value: from?.sign?.initials ?? me().initials ?? '', 'aria-label': 'Your three initials', autocomplete: 'off', spellcheck: 'false',
      oninput: () => { initials.value = initials.value.toUpperCase(); wrong.textContent = ''; initials.removeAttribute('aria-invalid'); remember(); }, onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); finish(); } } }) : null;
    const wrong = h('p.field-error', { role: 'alert' }), small = matchMedia(SMALL);
    let fold = null;
    if (first) {
      const dots = h('div.avatars-mirror-dots', { role: 'radiogroup', 'aria-label': 'Your colour' }, NAME_COLORS.map(c => h('button.avatars-swatch', { type: 'button', role: 'radio', title: colourName(c), 'aria-label': `Your colour: ${colourName(c)}`, 'data-colour': c, style: { '--c': c }, onclick: () => { colour = c; paintDots(); remember(); } })));
      const paintDots = () => { for (const b of dots.children) b.setAttribute('aria-checked', String(b.dataset.colour === colour)); initials.style.setProperty('--tone', colour); };
      paintDots();
      go.append('Step through');
      const sign = h('div.avatars-mirror-sign', null, h('div.field', null, h('span.field-label', null, 'Your colour'), dots), h('div.field', null, h('span.field-label', null, 'Your initials'), initials));
      foot.append(wrong, h('div.avatars-mirror-go', null, h('button.ghost', { 'data-act': 'skip', onclick: leave }, 'Skip'), go));
      fold = () => {
        tabs.querySelector('[data-tab=sign]').hidden = !small.matches;
        if (small.matches) signPage.append(sign); else foot.prepend(sign);
        if (!small.matches && tabId === 'sign') show('body');
      };
      fold();
      small.addEventListener('change', fold);
    } else { go.append('Done'); foot.append(status, h('button.ghost', { 'data-act': 'reset', onclick: () => room.reset() }, 'Undo all'), go); }

    function buttons() {
      if (!room) return;
      undo.disabled = !room.canUndo();
      redo.disabled = !room.canRedo();
      const dirty = room.dirty(), tried = room.tried(), odd = SLOTS.map(s => room.entry(s.id)).filter(e => e?.stack && !app.avatars.fits(room.look(), e.def.id)).map(e => e.def.title);
      if (first) return;
      foot.querySelector('[data-act=reset]').hidden = !dirty;
      status.textContent = odd.length ? `${BODY[room.look().kind] ?? 'This body'} cannot wear this: ${names(odd)}. Out of sight until you change.`
        : tried.length ? `Only trying on: ${names(tried)}.` : dirty ? 'Others see this once you press Done.' : '';
    }

    const signNow = () => (first ? { colour, initials: initials.value.trim() } : null);
    /** Is there anything here that would be missed? */
    const unsaved = () => room.dirty() || (first && (room.canUndo() || Object.keys(signNews(signNow())).length > 0));
    /** What is not decided yet outlives F5. */
    function remember() {
      if (!room || done || !tabId) return;
      if (unsaved()) keep.save({ draft: room.draft(), first, tab: tabId, sign: signNow() }); else keep.drop();
    }

    /** Sends everything and leaves. Returns true when it worked. */
    async function finish() {
      if (busy) return false;
      busy = true;
      go.disabled = true;
      const fresh = !chosen();                       // whoever skipped the first visit and is happy as they are has chosen now, too
      let ok = false;
      try {
        if (first) {
          const patch = signNews(signNow());
          if (Object.keys(patch).length) {
            try { await app.net.request('me.update', patch); } catch (err) { if (small.matches) show('sign'); wrong.textContent = err.message; initials.setAttribute('aria-invalid', 'true'); initials.focus(); initials.select(); throw null; }
          }
        }
        const tried = room.tried();
        await room.send({ always: first || fresh });
        done = ok = true;
        keep.drop();
        if (parked) { clearTimeout(parked.timer); parked = null; }               // the panel was closed while the answer was on its way
        app.audio.play('avatars:mirror-bulbs');
        if (tried.length) app.ui.toast(`Only tried on, so not worn: ${names(tried)}.`);
      } catch (err) { if (err) app.ui.toast(err.message, { kind: 'warn' }); }
      busy = false;
      go.disabled = false;
      if (ok) { panel.close(); if (!fresh) arrive(); }       // a first look is put together by faces/arrivals.js, for everybody to see
      return ok;
    }
    async function leave() {
      if (!room.dirty() && !first) { panel.close(); return; }
      if (first && !unsaved()) { done = true; skipped(); panel.close(); return; }
      const answer = await ask();
      if (!panel.isOpen || answer === 'back') return;
      if (answer === 'keep') { await finish(); return; }
      done = true;
      keep.drop();
      if (first) skipped();
      panel.close();
    }

    const keys = e => {
      const letter = e.key.toLowerCase();
      if (e.key === 'Escape' && !e.isComposing) {
        if (tab?.back?.()) { e.stopPropagation(); e.preventDefault(); return; }
        if (room.dirty() || first) { e.stopPropagation(); e.preventDefault(); leave(); }
        return;
      }
      if (!(e.ctrlKey || e.metaKey) || e.target === initials || !['z', 'y'].includes(letter)) return;
      e.preventDefault();
      if (letter === 'y' || e.shiftKey) room.redo(); else room.undo();
    };
    frame.addEventListener('keydown', keys);
    guard = () => { if (done || busy || !(room.dirty() || first)) return true; leave(); return false; };
    const offs = [app.store.on('items', () => { room.items(); tab?.items?.(); buttons(); }), app.store.on('coins', () => tab?.update())];

    el.append(root);
    show(wanted ?? (from?.tab === 'sign' && !small.matches ? 'body' : from?.tab));
    if (!from && !first) stage.react('full');

    return () => {
      const draft = !done && unsaved() ? room.draft() : null, sign = signNow();
      for (const off of offs) off();
      if (fold) small.removeEventListener('change', fold);
      frame.removeEventListener('keydown', keys);
      tab?.off();
      thumbs.dispose();
      stage.dispose();
      room = guard = null;
      if (done) return;
      if (draft) park({ draft, first, tab: tabId, sign }); else if (first) skipped();
    };
  }

  const ask = () => app.ui.dialog({
    title: 'Keep this look?', body: 'You changed something, and nobody has seen it yet.',
    actions: [{ id: 'back', label: 'Back to the wardrobe' }, { id: 'drop', label: 'Throw it away', danger: true }, { id: 'keep', label: 'Wear it', primary: true }],
  }).then(a => a?.action ?? 'back');

  /** The panel was closed from outside (a journey, another module) while something was changed: ask as soon as there is somebody to answer. */
  function park(p, wait = 0) {
    parked = p;
    const decide = async () => {
      if (parked !== p) return;
      if (['travel', 'title'].includes(app.store.get('mode'))) { app.bus.once('world:enter', () => { if (parked === p) p.timer = setTimeout(decide, 900); }); return; }
      const answer = await ask();
      if (parked !== p) return;
      if (answer === 'back') { panel.open(); return; }
      parked = null;
      if (answer === 'keep') { sendParked(p); return; }
      keep.drop();
      if (p.first) skipped();
    };
    p.timer = setTimeout(decide, wait);
  }
  async function sendParked(p) {
    const { draft, sign } = p, nothing = () => {}, r = createRoom({ stage: { set: nothing, focus: nothing, react: nothing }, start: draft, changed: nothing }), fresh = !chosen();
    try {
      const patch = signNews(sign);
      if (Object.keys(patch).length) await app.net.request('me.update', patch);
      await r.send({ always: fresh });
      if (!room) keep.drop();
      if (!fresh) arrive();
    } catch (err) {
      if (!room && !parked) parked = p;              // it did not get through: the mirror opens with it next time, also after F5
      app.ui.toast(parked === p ? `${err.message} Your look waits in the wardrobe.` : err.message, { kind: 'warn' });
    }
  }
  /** What the server has to hear about colour and initials. */
  function signNews(sign) {
    return { ...(sign?.initials !== undefined && sign.initials !== null && sign.initials !== (me().initials ?? '') ? { initials: sign.initials } : {}), ...(sign?.colour && sign.colour !== me().color ? { color: sign.colour } : {}) };
  }

  function skipped() {
    keep.drop();
    try { localStorage.setItem(skipKey(), '1'); } catch { /* private window: then the question comes again next time */ }
    const key = app.input.device === 'keys' && !byTouch(app) ? app.input.glyph('panel.avatars') : '';       // typing the name on a phone counts as keys
    app.ui.toast(key ? `As you are, then. ${key} opens your wardrobe whenever you like.` : 'As you are, then. Your wardrobe is in the menu, whenever you like.');
  }
  function wasSkipped() { try { return localStorage.getItem(skipKey()) === '1'; } catch { return false; } }

  /** A small flourish where you stand, after the mirror has let you go. */
  function arrive() {
    const p = app.player;
    app.fx.burst('sparks', [p.x, p.y + 1, p.z], { color: me().color });
  }

  app.bus.on('ready', () => {
    if (app.params.auto || !me()) return;
    const left = keep.load(), first = !chosen() && !wasSkipped();
    if (first) { if (left) parked = { ...left, first }; panel.open({ first: true }); }
    else if (left && !left.first) park(left, ARRIVAL_MS);                // a change of clothes in the wardrobe: asked about as soon as one stands in a world and can see it
    else keep.drop();
  });
  app.props.model('avatars:mirror', mirrorModel(app, { open: () => panel.open(), isOpen: () => panel.isOpen }));

  return {
    /** Opens the mirror room. tab: body, face, hair, clothes, closet or outfits. first: the screen of the first visit. */
    wardrobe: data => { if (me()) panel.open(data?.tab || data?.first ? { tab: data.tab, first: data.first } : undefined); },
    editor: (el, opts) => createEditor(app, el, opts),
  };
}
