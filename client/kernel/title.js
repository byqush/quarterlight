// The first minute: a dark arcade, one lit cabinet, PRESS START, a name, and the fall through the glass into the world.
import { LIMITS } from '../../shared/constants.js';
import { SIGN_IN } from './net.js';
import { eyeButton } from './ui-dom.js';
import { readLast, watchLast } from './ui-last.js';
import { createStage } from './ui-title-stage.js';
import { WARP_FRAG } from './ui-title-glsl.js';
import { samples } from './engine-samples.js';

const HOME = 'overglass';
const FALL = 1.05;                // seconds from the form to the inside of the glass
const LAMPS = [0.1, 0.45];         // seconds after the form: the shaft begins to shine, and is all there is. The room goes dark as soon as the server answers, and nobody shall look at black
const TUNNEL = 2.2;               // shortest time in the shaft, so that it is a journey and not a flicker
const LIT = 6000;                 // ms after which the modules no longer wait for the light in the room
const FIRST = ['Copper', 'Velvet', 'Paper', 'Midnight', 'Lucky', 'Amber', 'Static', 'Tin', 'Quiet', 'Rainy', 'Loose', 'Second', 'Late', 'Brass', 'Tilted', 'Sunday'];
const FONTS = ['20px Bungee', '20px VT323', '500 16px Barlow'], FONTS_LATE = 2500;       // ms after which the title stands there in whatever letters there are
const LAST = ['Fox', 'Moth', 'Lantern', 'Comet', 'Otter', 'Kite', 'Button', 'Relay', 'Sparrow', 'Marble', 'Umbrella', 'Biscuit', 'Heron', 'Pocket', 'Whistle', 'Magpie'];
const pick = list => list[Math.floor(Math.random() * list.length)];
const tidy = name => String(name).normalize('NFC').replace(/\s+/g, ' ').trim();

export function createTitle(app) {
  const { ui } = app, { h, icon } = ui, last = id => readLast(window.localStorage, id);
  let toCity = false, lit = null;   // toCity: the second choice under CONTINUE. lit: the room is in the picture
  const light = new Promise(done => { lit = done; });
  // The room is made here, long before it is seen: its shaders are built and the letters come while the scripts of the modules are still on their way.
  const stage = app.params.auto ? null : createStage(app);
  const letters = Promise.race([Promise.all(FONTS.map(f => document.fonts.load(f, 'Aığ'))), new Promise(done => setTimeout(done, FONTS_LATE))]).catch(() => {});
  watchLast(app);

  /** Where the way through the glass ends for this player, for app.js: { world, name, at, ... }, or null when nobody knows better than the address of the page. */
  function goal() {
    if (toCity) return { world: HOME };
    return app.params.world ? null : last(app.store.get('me')?.id);
  }

  async function run(boot) {
    app.store.set('mode', 'title');
    await letters;
    const calmSky = app.engine.env.override('title', { fogDensity: 0, stars: 0, clouds: 0, weather: 'clear', bloom: 1.15 }, { priority: 1000, fade: 0 });
    const warp = createWarp();
    setTimeout(lit, LIT);
    stage.open().then(() => { lit(); app.engine._later([...app.engine.scene.children, ...samples(app.engine)]); });       // now nobody is in a hurry: what the world will need is built
    const me = await new Promise(resolve => ui.screen('title', el => mount(el, stage, boot?.me ?? null, resolve)));
    app.store.set('me', me);
    leave(stage, me, calmSky, warp);
    return me;
  }

  // ── pages on the glass ──────────────────────────────────────────────────
  function mount(root, stage, known, done) {
    const crt = h('div.crt', { hidden: true }), prompt = h('button.title-start', { onclick: start, data: { autofocus: '' } }, 'PRESS START');
    const corner = h('button.ghost.title-settings', { onclick: () => ui._settings.open() }, icon('sliders-horizontal'), 'Settings');
    let page = null, started = false, over = false, typed = '', held = null, asked = false, early = '';      // held: the name with a password somebody asked for, as the server tells it. asked: the way to "Sign in" led over that question. early: letters typed while the glass is still coming closer
    /** Whoever comes from "You are signed out" finds the form open, with their name in it. */
    let signIn = null;
    try { signIn = known ? null : sessionStorage.getItem(SIGN_IN); sessionStorage.removeItem(SIGN_IN); } catch { /* no storage: PRESS START */ }
    root.classList.add('title');
    root.append(h('h1.sr-only', null, 'Quarterlight. What would you build?'), prompt, corner, crt);

    const fit = () => { const r = stage.rect(); for (const k in r) crt.style[k] = `${r[k]}px`; };
    const onKey = e => {
      if (!started && !e.repeat && !ui._panelOpen() && ['Enter', ' ', 'Space'].includes(e.key) && document.activeElement !== corner) { e.preventDefault(); start(); }
      else if (started && crt.inert && !e.ctrlKey && !e.altKey && !e.metaKey) { if (e.key.length === 1) early += e.key; else if (e.key === 'Backspace') early = early.slice(0, -1); }
    };
    window.addEventListener('resize', fit);
    window.addEventListener('keydown', onKey);
    app.engine.canvas.addEventListener('click', start);           // not pointerdown: the click after it would press what the glass shows by then
    root.addEventListener('escape', e => { if (over) return; e.preventDefault(); back(); });       // the last second of the fall belongs to the world already
    fit();
    if (signIn) { typed = signIn; setTimeout(start, 350); }

    function start() {
      if (started || over) return;
      started = true;
      ui._sound('coin:insert');
      prompt.hidden = true;
      if (app.settings.get('shell.flashes') !== false) stage.flash();
      stage.go('glass', 1.25);
      setTimeout(() => { stage.idle(false); crt.hidden = false; show(known ? 'continue' : signIn ? 'signin' : 'guest'); }, ui._calm() ? 60 : 720);
      crt.inert = !ui._calm();
      early = '';
      if (crt.inert) setTimeout(() => {
        crt.inert = false;
        focusFirst();
        const name = crt.querySelector('input[name=name]');
        if (early.trim() && name && !name.value) { name.value = early.trimStart(); name.dispatchEvent(new Event('input')); }
      }, 1050);
    }

    function back() {
      if (page === 'signin' || page === 'signup' || page === 'taken') { show(page === 'taken' ? 'guest' : before()); return; }
      if (page === 'guest' && known) { show('continue'); return; }
      if (!started) return;
      started = false;
      page = null;
      crt.hidden = true;
      prompt.hidden = false;
      stage.idle(true);
      stage.go('room', 1);
      prompt.focus();
    }

    /** Whoever signs in for a name that is not theirs after all goes back to the question, where the other name waits. */
    const before = () => (page === 'signin' && asked ? 'taken' : known ? 'continue' : 'guest');
    const link = (label, to) => h('button.crt-link', { onclick: () => show(to) }, label);

    /** One form on the glass: fields, one big button, and a place beside each field for what went wrong with it. */
    function form({ title, sub, fields, action, send, after }) {
      const rows = fields.map(f => {
        const error = h('p.crt-error', { role: 'alert', id: `crt-${f.key}-error` }), full = h('p.crt-full', { role: 'status' });       // the field takes no more letters, and says so
        const input = h('input', { id: `crt-${f.key}`, name: f.key, type: f.type ?? 'text', maxlength: f.max, autocomplete: f.autocomplete, autocapitalize: 'off', spellcheck: 'false', value: f.value ?? '', placeholder: f.placeholder, 'aria-describedby': error.id, oninput: () => { error.textContent = ''; input.removeAttribute('aria-invalid'); if (f.type !== 'password') full.textContent = input.value.length >= f.max ? `${f.max} of ${f.max} letters` : ''; } });
        return { key: f.key, input, error, el: h('div.crt-field', null, h('label', { for: input.id }, f.label), h('div.crt-line', null, input, f.extra?.(input)), h('div.crt-under', null, full, error)) };
      });
      const button = h('button.primary.big', { type: 'submit' }, action);
      const el = h('form.crt-page', { novalidate: true, onsubmit: async e => {
        e.preventDefault();
        if (button.disabled) return;
        for (const r of rows) { r.error.textContent = ''; r.input.removeAttribute('aria-invalid'); }
        const values = Object.fromEntries(rows.map(r => [r.key, r.input.value]));
        button.disabled = true;
        try { finish((await send(values)).me); } catch (err) {
          button.disabled = false;
          if (err.status === 409 && err.data?.taken) { held = { ...err.data, name: values.name }; show('taken'); return; }
          const at = (/password/i.test(err.message) && rows.find(r => r.key === 'password')) || rows[0];     // the sentence goes to the field it talks about
          at.error.textContent = err.message;
          at.input.setAttribute('aria-invalid', 'true');
          at.input.focus();
          at.input.select();
          ui._sound('ui:error');
        }
      } }, h('h2', null, title), sub ? h('p.crt-sub', null, sub) : null, rows.map(r => r.el), h('div.crt-actions', null, button), after ? h('div.crt-links', null, after) : null);
      return el;
    }

    const dice = input => h('button.ghost.square', { onclick: () => { input.value = `${pick(FIRST)} ${pick(LAST)}`; input.dispatchEvent(new Event('input')); input.focus(); }, 'aria-label': 'Pick a name for me', title: 'Pick a name for me' }, icon('dices', 26));
    const eye = input => eyeButton(input, 26);
    const nameField = { key: 'name', label: 'YOUR NAME', max: LIMITS.name, autocomplete: 'username' };

    /** CONTINUE is a promise, so it says where it leads, and the city is the second choice. */
    function goOn() {
      const place = app.params.world ? null : last(known.id), away = app.params.world ? app.params.world !== HOME : place !== null && !place.city;
      const where = app.params.world && away ? 'through the door of your link' : `in ${place?.name ?? 'Overglass'}`;
      return h('div.crt-page', null, h('h2', null, 'CONTINUE?'), h('p.crt-name', null, known.name), h('p.crt-sub', null, 'NO COIN NEEDED. IT NEVER IS.'),
        h('div.crt-actions', null, h('button.primary.big', { onclick: () => finish(known), data: { autofocus: '' }, 'aria-describedby': 'crt-where' }, 'CONTINUE'), h('p.crt-where', { id: 'crt-where' }, where)),
        h('div.crt-links', null, away ? h('button.crt-link', { onclick: () => { toCity = true; finish(known); } }, 'To the city') : null, link('Somebody else is playing', 'guest')));
    }

    /** Somebody typed a name that has a password. Most often it is their own. */
    function taken() {
      const error = h('p.crt-error', { role: 'alert' }), other = held.free ? h('button.big', { onclick: async () => {
        if (other.disabled) return;
        other.disabled = true;
        error.textContent = '';
        try { finish((await app.http.post('/api/guest', { name: held.name, another: true })).me); } catch (err) {
          other.disabled = false;
          error.textContent = err.message;
          ui._sound('ui:error');
        }
      } }, `PLAY AS ${held.free}`) : null;
      return h('div.crt-page', null, h('h2', null, 'IS THAT YOU?'), h('p.crt-name', null, held.taken), h('p.crt-sub', null, 'This name has a password.'),
        h('div.crt-actions', null, h('button.primary.big', { onclick: () => { typed = held.taken; show('signin'); }, data: { autofocus: '' } }, 'SIGN IN'), other), error,
        h('div.crt-links', null, link('Choose another name', 'guest')));
    }

    const pages = {
      continue: goOn, taken,
      guest: () => form({
        title: 'WHO HAS NEXT?', fields: [{ ...nameField, autocomplete: 'nickname', extra: dice }], action: 'PLAY',
        sub: known?.guest ? `${known.name} has no password. Take a new name, and that one is gone for good.` : 'A name is enough. You can add a password later.',
        async send({ name }) {
          const answer = await app.http.post('/api/guest', { name }), mine = answer.me.name;
          if (mine !== tidy(name) && answer.me.id !== known?.id) ui.toast(`Somebody here is called ${tidy(name)} already, so you are ${mine}. Was that you? Then go on in the browser you used before.`, { ms: 9000 });       // waits until the world is there
          return answer;
        },
        after: [link('Sign in', 'signin'), link('Create an account', 'signup'), known ? link('Back', 'continue') : null],
      }),
      signin: () => form({
        title: 'WELCOME BACK', sub: known?.guest ? `${known.name} has no password. Sign in as somebody else, and that one is gone for good.` : null, fields: [nameField, { key: 'password', label: 'PASSWORD', type: 'password', max: 200, autocomplete: 'current-password', extra: eye }], action: 'SIGN IN',
        send: v => app.http.post('/api/login', v), after: [link('Create an account', 'signup'), link('Back', before())],
      }),
      signup: () => form({
        title: 'A NAME OF YOUR OWN',
        sub: `${known?.guest ? 'Under this name you keep everything. A new name starts from nothing. ' : 'Your password goes only to the computer this place runs on. '}Nobody can send you a forgotten password, so write it down.`,
        fields: [{ ...nameField, value: known?.guest ? known.name : '' }, { key: 'password', label: 'PASSWORD, 8 CHARACTERS OR MORE', type: 'password', max: 200, autocomplete: 'new-password', extra: eye }], action: 'CREATE ACCOUNT',
        send: v => app.http.post('/api/signup', v), after: [link('I have one already', 'signin'), link('Back', known ? 'continue' : 'guest')],
      }),
    };

    function show(next) {
      if (over) return;
      typed = crt.querySelector('input[name=name]')?.value ?? typed;
      asked = next === 'signin' && page === 'taken';
      page = next;
      crt.replaceChildren(pages[next]());
      const name = crt.querySelector('input[name=name]');
      if (name && typed && (next === 'signup' || !known?.guest || typed !== known.name)) { name.value = typed; name.dispatchEvent(new Event('input')); }       // the old name is no proposal for a new one
      if (next === 'signup' && known?.guest && name.value === known.name) { name.focus(); name.select(); } else focusFirst();      // whoever is somebody else types over it
    }
    function focusFirst() { ([...crt.querySelectorAll('input')].find(i => !i.value) ?? crt.querySelector('[data-autofocus], button.primary'))?.focus(); }

    function finish(me) {
      if (over) return;
      over = true;
      crt.hidden = corner.hidden = true;
      const place = page === 'signin' && !app.params.world ? last(me.id) : null, back = place?.city ? null : place;
      root.append(h('p.title-hello', { role: 'status' }, `YOU'VE GOT NEXT, ${me.name}`, back ? h('span', null, `BACK TO ${back.name}`) : null));
      done(me);
    }

    return () => {
      window.removeEventListener('resize', fit);
      window.removeEventListener('keydown', onKey);
      app.engine.canvas.removeEventListener('click', start);
    };
  }

  // ── through the glass ───────────────────────────────────────────────────
  /** The shaft. Its shader is ordered while the title stands: ordered with PLAY, the picture would stay black between the glass and the first lamps. */
  function createWarp() {
    const u = { uTravel: { value: 0 }, uIn: { value: 0 }, uHole: { value: 0 }, uAspect: { value: 1.7 }, uTwist: { value: 0 } };
    return { u, material: app.engine._screen(u, WARP_FRAG, { transparent: true }) };
  }
  /** Runs beside the loading of the first world. The interface asks for the picture back through fade(0), see ui._warp. */
  function leave(stage, me, calmSky, { u, material }) {
    const calm = ui._calm();
    const began = performance.now();
    let t = 0, gone = false, opening = -1, openFor = 0.9, ended = null;
    ui._sound('portal:warp');
    ui.root.classList.add('is-warping');
    stage.idle(false);
    stage.go('inside', calm ? 0.01 : FALL);

    const covered = calm ? ui._cover(1, 300) : null;
    const offPass = app.engine.pass({
      id: 'title.warp', order: 40, enabled: () => u.uIn.value > 0,
      render(ctx) { u.uAspect.value = ctx.width / ctx.height; ctx.blend(material); },
    });
    const drop = () => { if (gone) return; gone = true; stage.dispose(); calmSky(); };

    const offFrame = app.engine.onUpdate(dt => {
      t = (performance.now() - began) / 1000;                 // by the clock: dt leaves out most of a long picture, and while a world is being built there are many
      if (calm) { if (t > 0.32) drop(); return; }
      u.uIn.value = Math.min(1, Math.max(0, (t - LAMPS[0]) / (LAMPS[1] - LAMPS[0])));
      u.uTravel.value += dt * Math.min(9, 1.5 + t * 4.5);
      u.uTwist.value = Math.sin(t * 0.55) * 0.35;
      if (t > FALL * 1.02) drop();
      if (opening >= 0 && t > TUNNEL) { opening += dt / openFor; u.uHole.value = Math.min(1, opening); if (opening >= 1) finish(); }
    }, 0);

    function finish() {
      if (!ended) return;
      const tell = ended;
      ended = null;
      drop();
      offFrame();
      offPass();
      material.dispose();
      ui.screen('title', null);
      ui.root.classList.remove('is-warping');
      tell();
    }
    function open(ms) {
      ui._warp(null);
      if (opening >= 0) return over;
      opening = 0;
      openFor = Math.max(0.6, (ms ?? 600) / 1000);
      if (calm) covered.then(() => ui._cover(0, ms ?? 400)).then(finish);
      return over;
    }
    const over = new Promise(resolve => { ended = resolve; });
    ui._warp(open);
    app.bus.once('world:shown', () => open());                   // a travel effect of a module may never ask for the picture back
    app.log.info(`Hello, ${me.name}.`);
  }

  return { _run: run, _goal: goal, _lit: () => light };
}
