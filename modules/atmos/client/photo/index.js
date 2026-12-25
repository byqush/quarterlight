// Photo mode: P, and the eye leaves the body. Everything it borrows (camera, body, interface, hour, keys) goes back in end(), whatever ended it.
import { DEFAULT_ENV, ORDER } from '../../../../shared/constants.js';
import { LAYER } from '../../shared/messages.js';
import { FILMS, createFilms } from './films.js';
import { LENS, createEye, handsOn, within } from './camera.js';
import { FOCUS, createPanel, createSheet } from './panel.js';

const ACTION = 'atmos.photo', MODE = 'photo';
const AFTER_ALL = 960;                            // later than the last pass of the engine: the picture is on the canvas
const KEPT = /^(forward|back|left|right|jump|sprint|crouch|ui\.perf|atmos\.photo.*|social\.voice.*)$/;      // what still means what it always means
const STRIP_MS = 1500;                            // between two sets of small pictures while the view changes
const OWN_HOUR = 0.75;                            // hours around its own in which a world keeps the colours its owner chose
const LATE_MS = 6000;
const COLORS = ['zenith', 'horizon', 'ground', 'sun', 'fog'];

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const two = n => String(n).padStart(2, '0');

/** 'Quarterlight Lantern Pier 2026-12-23 18.36.05.png', without anything a file system could stumble over. */
export function fileName(world, date) {
  const clean = String(world ?? '').normalize('NFC').replace(/[\p{C}<>:"/\\|?*]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/[. ]+$/, '');
  return `Quarterlight${clean ? ` ${clean}` : ''} ${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}.${two(date.getMinutes())}.${two(date.getSeconds())}.png`;
}

/** The part of a sky that changes when somebody turns the clock for a picture. Far from its own hour a chosen dusk would only be a wrong noon, so there the colours of the day take over. */
export function hourPatch(env, hour) {
  const away = Math.abs(((hour - env.time) % 24 + 36) % 24 - 12);
  if (!(env.cycle > 0) && away <= OWN_HOUR) return { time: hour, cycle: 0 };
  return { time: hour, cycle: 0, sunPower: DEFAULT_ENV.sunPower, ambient: 0.6, ...Object.fromEntries(COLORS.map(key => [key, DEFAULT_ENV[key]])) };
}

/** A mirror goes up, a curtain runs, the mirror comes down. */
function shutterSound(ctx, out, at) {
  const noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.2), ctx.sampleRate), data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const hiss = (when, freq, q, gain, long) => {
    const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), vol = ctx.createGain();
    src.buffer = noise; band.type = 'bandpass'; band.frequency.value = freq; band.Q.value = q;
    vol.gain.setValueAtTime(0, when); vol.gain.linearRampToValueAtTime(gain, when + 0.002); vol.gain.exponentialRampToValueAtTime(0.0005, when + long);
    src.connect(band).connect(vol).connect(out);
    src.start(when); src.stop(when + long + 0.01);
  };
  const knock = (when, freq, gain) => {
    const osc = ctx.createOscillator(), vol = ctx.createGain();
    osc.type = 'triangle'; osc.frequency.setValueAtTime(freq, when); osc.frequency.exponentialRampToValueAtTime(freq * 0.55, when + 0.05);
    vol.gain.setValueAtTime(gain, when); vol.gain.exponentialRampToValueAtTime(0.0005, when + 0.06);
    osc.connect(vol).connect(out);
    osc.start(when); osc.stop(when + 0.07);
  };
  hiss(at, 2600, 1.4, 0.8, 0.03); knock(at, 240, 0.4);
  hiss(at + 0.045, 4800, 0.8, 0.28, 0.06);
  hiss(at + 0.105, 1900, 1.6, 0.7, 0.045); knock(at + 0.105, 170, 0.45);
}

export function setupPhoto(app, a) {
  const { ui, input, engine, bus, store } = app;
  let now = null;                                 // everything of the picture being made, null while nobody takes one

  app.audio.define('atmos:shutter', { bus: 'sfx', volume: 0.6, seconds: 0.2, variants: 2, jitter: 0.02, caption: 'a shutter', make: shutterSound });

  /** Why there can be no picture now, or null. */
  function whyNot() {
    const { player } = app, mode = store.get('mode');
    if (!a.inWorld() || app.travel.busy || mode === 'title' || mode === 'travel') return 'You are on your way. Take your picture when you have arrived.';
    if (!player.alive || player.mode === 'down') return 'Get back on your feet first, then take your picture.';
    if (player.mode === 'seat' && !player.seat) return 'Step out first, then take your picture.';                 // a vehicle nobody steers would go on
    if (mode === 'watch') return 'You are looking through somebody else\'s eyes. Come back to your own first.';
    if (ui.root.classList.contains('cinema')) return 'One moment, this has to end first.';
    return null;
  }

  // ── keys and buttons that mean something else meanwhile ─────────────────
  // This one has no key and stays for good: the round key of an action that is taken away again would stay on the glass of a phone.
  input.action('atmos.photo.down', { label: 'Sink', group: 'Pictures', hidden: true, keys: [], when: () => now !== null, touch: { label: 'Down', order: 1 } });
  /** All of them are registered now and so come after everybody else's: a key on which two actions wait goes to the last one. */
  function takeKeys() {
    const { does, panel } = now, all = input.actions(), used = { keys: new Set(), pads: new Set() }, offs = [];
    const add = (id, d, down) => {
      for (const key of d.keys ?? []) used.keys.add(key);
      if (d.pad) used.pads.add(d.pad);
      offs.push(input.action(`atmos.photo.${id}`, { group: 'Pictures', hidden: true, keys: [], when: () => now !== null, ...d }, { down }));
    };
    for (const x of all) if (KEPT.test(x.id)) { for (const key of x.keys) used.keys.add(key); if (x.pad) used.pads.add(x.pad); }
    const film = by => { const i = FILMS.findIndex(f => f.id === now.lens.film); now.lens.film = FILMS[(i + by + FILMS.length) % FILMS.length].id; does.changed({}); panel.set(); app.audio.play('ui:tab', { volume: 0.5 }); };
    add('take', { label: 'Take the picture', keys: ['Enter'], pad: 'RT' }, () => does.take());
    add('fold', { label: 'Hide the controls of the camera', keys: ['KeyH'], pad: 'Y' }, () => panel.fold(!panel.folded));
    add('panel', { label: 'Go to the controls of the camera', keys: ['Tab'] }, () => panel.enter());
    add('middle', { label: 'Sharpen the middle', pad: 'X' }, () => does.middle());
    add('nextFilm', { label: 'Next film', pad: 'Right' }, () => film(1));
    add('lastFilm', { label: 'Film before', pad: 'Left' }, () => film(-1));
    add('closer', { label: 'Longer lens', pad: 'Up' }, () => does.zoom(-1));
    add('wider', { label: 'Wider lens', pad: 'Down' }, () => does.zoom(1));
    add('leave', { label: 'Put the camera away', pad: 'Start' }, () => end());
    // The rest would use, build or open something where the body stands, unseen.
    const rest = all.filter(x => !KEPT.test(x.id)), keys = [...new Set(['Mouse0', ...rest.flatMap(x => x.keys)])].filter(key => !used.keys.has(key));
    offs.push(input.action('atmos.photo.quiet', { label: 'Nothing, while taking a picture', group: 'Pictures', hidden: true, keys, when: () => now !== null }, {}));
    for (const pad of new Set(rest.map(x => x.pad).filter(p => p && !used.pads.has(p)))) offs.push(input.action(`atmos.photo.quiet.${pad}`, { label: 'Nothing, while taking a picture', group: 'Pictures', hidden: true, keys: [], pad, when: () => now !== null }, {}));
    return () => { for (const off of offs) off(); };
  }

  // ── the interface goes, and comes back ──────────────────────────────────
  function takeStage() {
    const { root } = ui, wasHidden = root.classList.contains('hidden-hud'), was = store.get('mode'), building = was === 'build';
    if (building) app.tryUse('build')?.stop?.();
    store.set('mode', MODE);
    root.classList.add('cinema');                                                      // signs over the world wait until the picture is taken
    if (!wasHidden) { root.classList.add('hidden-hud'); bus.emit('ui:hidden', { hidden: true }); }
    return () => {
      root.classList.remove('cinema');
      if (!wasHidden) { root.classList.remove('hidden-hud'); bus.emit('ui:hidden', { hidden: false }); }
      if (store.get('mode') !== MODE) return;                                          // a journey has begun and knows better
      store.set('mode', building ? 'play' : was);
      if (building) app.tryUse('build')?.start?.();
    };
  }

  /** The mouse belongs to the panel. If it was in the world before, it goes back there. */
  function takeMouse() {
    let caught = input.locked;
    const { canvas } = engine, cursor = canvas.style.cursor, let_go = () => { if (document.pointerLockElement) { caught = true; input.unlock(); } };
    let_go();
    document.addEventListener('pointerlockchange', let_go);                            // the menu that was just closed may still be asking for it
    canvas.style.cursor = 'crosshair';
    return () => {
      document.removeEventListener('pointerlockchange', let_go);
      canvas.style.cursor = cursor;
      if (caught && a.inWorld() && !ui.anyOpen()) input.lock();
    };
  }

  // ── the picture ─────────────────────────────────────────────────────────
  /** Waits for the next finished frame and copies it. No interface is in it: that is made of paper that lies over the canvas. */
  function expose(mine) {
    return new Promise((resolve, reject) => {
      const late = setTimeout(() => { off(); reject(new Error('The picture did not come out. Try again.')); }, LATE_MS);
      const off = engine.pass({ id: 'atmos.photo.copy', order: AFTER_ALL, render() {
        off(); clearTimeout(late);
        const copy = document.createElement('canvas'), pen = copy.getContext('2d');
        copy.width = engine.canvas.width; copy.height = engine.canvas.height;
        pen.drawImage(engine.canvas, 0, 0);
        if (mine.lens.names) mine.sheet.names(pen, copy.width, copy.height);
        resolve(copy);
      } });
      mine.stopExposing = () => { off(); clearTimeout(late); };
    });
  }
  function save(blob, name) {
    const url = URL.createObjectURL(blob), link = ui.h('a', { href: url, download: name });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  async function take() {
    const mine = now;
    if (!mine || mine.busy) return;
    mine.busy = true;
    mine.panel.busy(true);
    try {
      const copy = await expose(mine);
      app.audio.play('atmos:shutter');
      if (!a.steady()) mine.sheet.blink();
      const blob = await app.use('core.pictures').blob(copy);                 // copy.toBlob would stop the page until the graphics card has done everything else
      if (!blob) throw new Error('This browser could not save the picture. Take it again, or use another browser.');
      const name = fileName(store.get('world')?.name, new Date());
      save(blob, name);
      if (now === mine) mine.panel.saved(copy, name);
    } catch (err) {
      app.log.warn('No picture:', err);
      app.audio.play('ui:error');
      if (now === mine) mine.panel.failed(err.message);
    } finally { mine.busy = false; if (now === mine) mine.panel.busy(false); }
  }

  // ── beginning and ending ────────────────────────────────────────────────
  function begin() {
    const why = whyNot();
    if (why) { ui.toast(why, { icon: 'camera-off' }); return; }
    if (ui.anyOpen()) ui.closeAll();
    const { player } = app, leave = [], start = { fov: clamp(engine.camera.fov, LENS.min, LENS.max), roll: 0, blur: 0, focus: 6, light: 0, film: 'none', me: true, names: false, thirds: false, hour: null };
    const lens = { ...start }, mine = now = { lens, busy: false, panel: null, sheet: null, does: null, stopExposing: null };
    let sky = null, fresh = true, looked = -Infinity, unseen = null;
    const inMe = () => within(player, player.avatar?.height ?? 1.8, engine.camera.position);

    try {
      const eye = createEye(app, a, { moved: () => end('Somebody moved you, so the camera is put away.'), stirred: () => { fresh = true; } });
      leave.push(() => eye.end());

      const does = mine.does = {
        take, leave: () => end(), now: () => engine.env.hour(),
        /** What the panel changed reaches the lens; films and focus read theirs in every frame. */
        changed(patch) { eye.eye.fov = lens.fov; eye.eye.roll = lens.roll * Math.PI / 180; if (!('film' in patch)) fresh = true; },
        hour(h) {
          const off = sky;
          lens.hour = h;
          fresh = true;
          sky = null;
          if (h !== null) { const world = store.get('world')?.env ?? DEFAULT_ENV; sky = engine.env.override('atmos.photo', hourPatch({ ...DEFAULT_ENV, ...world }, h), { priority: LAYER.photo, fade: 0.25 }); }
          else off?.();
          if (h === null) setTimeout(() => { if (now === mine) mine.panel.set(); }, 1700);          // the sky takes its time to go back
        },
        zoom(by) { lens.fov = clamp(lens.fov * 1.09 ** by, LENS.min, LENS.max); does.changed({}); mine.panel.set(); },
        /** A click on something makes it sharp and everything else a little less so. */
        sharpen(x, y) {
          lens.focus = clamp(eye.depthAt(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), FOCUS.min, FOCUS.max);
          if (lens.blur === 0) lens.blur = 0.45;
          mine.sheet.mark(x, y);
          app.audio.play('ui:tab', { volume: 0.4, rate: 1.3 });
          does.changed({});
          mine.panel.set();
        },
        middle: () => does.sharpen(innerWidth / 2, innerHeight / 2),
        reset() { const { hour } = lens; Object.assign(lens, start); if (hour !== null) does.hour(null); does.changed({}); mine.panel.set(); },
      };

      leave.push(takeStage(), takeMouse());
      const sheet = mine.sheet = createSheet(app, lens);
      leave.push(() => sheet.end());
      const panel = mine.panel = createPanel(app, a, lens, does);
      leave.push(() => panel.end());
      const films = createFilms(app, lens, { calm: a.calm, pictures: (id, data) => { if (now === mine) panel.film(id, data); } });
      leave.push(() => films.end(), () => mine.stopExposing?.(), () => sky?.());
      leave.push(takeKeys(), handsOn(engine.canvas, { turn: eye.turn, tap: does.sharpen, wheel: does.zoom }));

      leave.push(engine.onUpdate(dt => {
        const figure = app.player.avatar, t = performance.now(), seen = lens.me && !inMe();         // through the own eyes one goes on seeing what one saw, until the eye has left the head
        if (!seen && figure?.object.visible) { figure.visible(false); unseen = figure; }           // the camera shows it whenever it is outside of the head
        if (seen && unseen) { unseen.visible(true); unseen = null; }
        if (fresh && !panel.folded && t - looked > STRIP_MS) { fresh = false; looked = t; films.strip(); }
        panel.hold();
        sheet.draw(dt);
        if (!app.player.alive || app.player.mode === 'down') end();
      }, ORDER.LATE));
      leave.push(() => {
        const figure = unseen;
        unseen = null;
        // Still in the head: whoever looks through the own eyes stays in there, and only a change of the view in this very moment brings the figure back.
        if (figure && inMe()) setTimeout(() => { if (now === null && app.camera.mode === 'third' && app.player.avatar === figure) figure.visible(true); }, 600); else figure?.visible(true);
      });
      mine.leave = leave;
    } catch (err) {
      now = null;
      giveBack(leave);
      throw err;
    }
    app.audio.play('ui:open', { volume: 0.5 });
    bus.emit('atmos:photo', { on: true });
  }

  /** The last thing borrowed goes back first. One that fails does not keep the others. */
  function giveBack(leave) {
    while (leave.length) { try { leave.pop()(); } catch (err) { app.log.error('Photo mode did not clean up', err); } }
  }
  function end(reason = null) {
    if (!now) return;
    const { leave } = now;
    now = null;
    giveBack(leave);
    app.audio.play('ui:close', { volume: 0.5 });
    if (reason) ui.toast(reason, { icon: 'camera-off' });
    bus.emit('atmos:photo', { on: false });
  }
  const toggle = () => { if (now) end(); else begin(); };

  input.action(ACTION, { label: 'Take pictures', group: 'Pictures', keys: ['KeyP'], when: () => now !== null || a.inWorld() }, { down: toggle });
  // A phone has no P: the same thing as a line in the menu.
  const door = ui.panel({
    id: 'atmos.photo', title: 'Take a picture', icon: 'camera', size: 'sm', menu: { label: 'Take pictures', order: 40, group: 'play' }, when: () => a.inWorld(),
    mount() { queueMicrotask(() => { door.close(); ui.closeAll(); if (!now) begin(); }); },
  });

  // ── whatever ends it ────────────────────────────────────────────────────
  window.addEventListener('keydown', e => {
    if (!now || e.key !== 'Escape' || e.isComposing || ui.anyOpen()) return;
    e.preventDefault();
    e.stopImmediatePropagation();                                                      // or the menu would open as well
    if (!e.repeat) end();
  }, { capture: true });
  // Ctrl sinks and W flies: together they would close the page, so the browser asks first.
  window.addEventListener('beforeunload', e => { if (now && input.held('crouch')) e.preventDefault(); });
  bus.on('world:leave', () => end());
  bus.on('net:lost', () => end());
  bus.on('panel:open', ({ id }) => { if (id !== 'atmos.photo') end(); });
  bus.on('player:hurt', () => end('You were hurt, so the camera is put away.'));
  bus.on('respawn', () => end());
  app.net.on('you.warp', () => end('Somebody moved you, so the camera is put away.'));
  app.net.on('you.impulse', () => end('Somebody pushed you, so the camera is put away.'));

  return {
    get on() { return now !== null; },
    /** True while the photographer has taken his own figure out of the picture. */
    get hidesMe() { return now !== null && !now.lens.me; },
    toggle,
  };
}
