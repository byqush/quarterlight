// Everything the player presses: keyboard, mouse, gamepad and touch, seen by the game only as named actions.
// A key means one thing at a time: of all actions on a key exactly one gets it, first those with a fitting modifier (Ctrl+Z),
// then those whose when() holds, then the one with the higher priority, then the one registered last. One that yields comes after all others.
// While somebody builds, Ctrl belongs to the shortcuts: it moves nobody, and a letter with it is a shortcut or nothing at all.
// Nothing reaches the game while somebody types or a panel is open.
import { ORDER } from '../../shared/constants.js';
import { keyCode, keyLabel, padButton, padLabel, parseBinding } from './player-keys.js';
import { createPad } from './input-pad.js';
import { createTouch } from './player-touch.js';

const SAVED = 'input.bindings';
const MOUSE = 0.0022;            // radians per pixel at sensitivity 1
const SPIKE = 400;               // browsers sometimes report an absurd jump of the mouse right after locking it
const LOCK_PAUSE = 1300;         // after Escape the browser refuses to lock the mouse again for a moment
const TURN = 0.9, RUSH = 2.6, RUSH_MS = 450;       // radians per second a key turns the view: at the first touch, and after a moment
const KEEP = new Set(['F5', 'F11', 'F12']);       // these always belong to the browser
const OWN_KEYUP = /^(Mouse|Pad|Touch:|Call:|Shift|Control|Alt)/;        // these are always reported when they are let go of, also on a Mac with Cmd held

const MOVES = [
  ['forward', 'Walk forward', ['KeyW', 'ArrowUp']], ['back', 'Walk back', ['KeyS', 'ArrowDown']], ['left', 'Step left', ['KeyA', 'ArrowLeft']], ['right', 'Step right', ['KeyD', 'ArrowRight']],
  ['jump', 'Jump, hold to glide', ['Space'], 'A'], ['sprint', 'Sprint', ['ShiftLeft'], 'LS'], ['crouch', 'Crouch, slide, dive', ['ControlLeft', 'KeyC'], 'B'],
  // Keys that every keyboard has and nobody else wants. The number pad does the same.
  ['look.left', 'Turn the view left', ['Comma', 'Numpad4']], ['look.right', 'Turn the view right', ['Period', 'Numpad6']], ['look.up', 'Turn the view up', ['Semicolon', 'Numpad8']], ['look.down', 'Turn the view down', ['Slash', 'Numpad2']],
];

const WALK = new Set(['forward', 'back', 'left', 'right']);
/** What walking and turning are called on a gamepad: no button does it. */
const STICKS = {
  forward: 'Left stick up', back: 'Left stick down', left: 'Left stick left', right: 'Left stick right',
  'look.up': 'Right stick up', 'look.down': 'Right stick down', 'look.left': 'Right stick left', 'look.right': 'Right stick right',
};

/** True while the keyboard belongs to a text field. */
function typing(el = document.activeElement) {
  if (!el) return false;
  if (el.isContentEditable || el.localName === 'textarea' || el.localName === 'select') return true;
  return el.localName === 'input' && !['checkbox', 'radio', 'range', 'color', 'button', 'submit', 'file'].includes(el.type);
}

export function createInput(app) {
  const { canvas } = app.engine;
  const actions = new Map(), byCode = new Map(), down = new Map(), captures = [], onGlass = [], fresh = new Set(), warned = new Set();
  const move = { x: 0, z: 0 }, look = { x: 0, y: 0 }, mouse = { x: 0, y: 0 }, turned = { x: 0, y: 0 }, keyed = { x: 0, y: 0, ms: 0 }, waiting = new Set(), doubtful = new Set();
  let dirty = true, serial = 0, device = globalThis.matchMedia?.('(hover: none) and (pointer: coarse)').matches ? 'touch' : 'keys', locked = false, ours = false, wanted = false, lostAt = -Infinity, wasOpen = false, dragging = false, failures = 0, padRun = false, asking = false;

  // ── actions and their keys ────────────────────────────────────────────
  const overrides = () => { const all = app.settings.get(SAVED); return all && typeof all === 'object' ? all : {}; };
  const texts = keys => (keys ?? []).map(k => parseBinding(k).text);
  function adopt(rec) {
    const own = overrides()[rec.id];
    rec.keys = Array.isArray(own?.keys) ? texts(own.keys) : rec.defaults;
    rec.pad = own && 'pad' in own ? padButton(own.pad) : rec.defaultPad;
    dirty = true;
  }

  function action(id, d, handlers = {}) {
    if (typeof id !== 'string' || !d?.label || !Array.isArray(d.keys)) throw new Error('input.action needs an id, a label and keys.');
    if (actions.has(id)) throw new Error(`The action "${id}" is already registered.`);
    const rec = { id, label: d.label, group: d.group ?? 'Playing', when: d.when ?? null, yields: !!d.yields, priority: Math.max(-50, Math.min(50, Number(d.priority) || 0)), inUi: !!d.allowInUi, hidden: !!d.hidden, h: handlers, owner: app.owner, serial: ++serial, defaults: texts(d.keys), defaultPad: padButton(d.pad), keys: [], pad: null, count: 0, touch: d.touch?.label ? { label: String(d.touch.label), order: d.touch.order ?? 50, place: d.touch.place } : null };
    actions.set(id, rec);
    if (rec.touch) onGlass.push(rec);
    adopt(rec);
    return () => {
      if (actions.get(id) !== rec) return;
      letGo(rec);
      actions.delete(id);
      if (rec.touch) onGlass.splice(onGlass.indexOf(rec), 1);
      dirty = true;
    };
  }

  function index() {
    dirty = false;
    byCode.clear();
    const add = (code, rec, bind) => { const list = byCode.get(code); if (list) list.push({ rec, bind }); else byCode.set(code, [{ rec, bind }]); };
    for (const rec of actions.values()) {
      for (const text of rec.keys) { const bind = parseBinding(text); add(bind.code, rec, bind); }
      if (rec.pad) add(`Pad${rec.pad}`, rec, null);
    }
    for (const c of conflicts()) {
      const key = `${c.key}|${c.ids.join()}`;
      if (!warned.has(key)) { warned.add(key); app.log.warn(`${keyLabel(c.key)} is used by ${c.ids.join(' and ')}. Give one of them a when().`); }
    }
  }

  /** Pairs of actions that always want the same key at the same time, because neither says when it applies. */
  function conflicts() {
    const seen = new Map(), out = [];
    for (const rec of actions.values()) if (!rec.when) for (const key of rec.keys) {
      const other = seen.get(key);
      if (other) out.push({ key, ids: [other.id, rec.id], labels: [other.label, rec.label] }); else seen.set(key, rec);
    }
    return out;
  }

  function save(id, change) {
    const all = { ...overrides() }, next = { ...all[id], ...change };
    for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
    if (Object.keys(next).length) all[id] = next; else delete all[id];
    app.settings.set(SAVED, all);
  }
  app.settings.on(SAVED, () => { releaseAll(); for (const rec of actions.values()) adopt(rec); });

  // ── who may listen ────────────────────────────────────────────────────
  const uiOpen = () => !!app.ui?.anyOpen?.();
  const playing = () => { const m = app.store.get('mode'); return !app._halted && m !== 'title' && m !== 'travel' && m !== undefined; };
  const active = () => playing() && !captures.length && !uiOpen() && !typing();

  function wants(rec) {
    if (!rec.inUi && !active()) return false;
    if (!rec.when) return true;
    try { return !!rec.when(); } catch (err) { app._report(rec.owner, err, `action "${rec.id}" when`); return false; }
  }
  function tell(rec, step, e) {
    try { rec.h[step]?.(e); } catch (err) { app._report(rec.owner, err, `action "${rec.id}" ${step}`); }
  }

  // ── Ctrl while somebody builds ────────────────────────────────────────
  const building = () => app.store.get('mode') === 'build';
  const isCtrl = key => key === 'ControlLeft';
  /** A letter together with Ctrl. With Alt as well it is the AltGr of many keyboards, which writes and is no shortcut. */
  const shortcut = (code, e) => (e.ctrlKey || e.metaKey) && !e.altKey && /^Key[A-Z]$/.test(code) && building();
  /** Whoever presses Ctrl to take something back does not want to sink. Every other key of the same action does it still; if somebody gave it no other, Ctrl it is. */
  const stepsAside = (rec, code) => rec.id === 'crouch' && isCtrl(code) && building() && rec.keys.some(k => !isCtrl(k));

  function choose(code, e) {
    if (dirty) index();
    const only = shortcut(code, e);
    let best = null, most = -Infinity;
    for (const { rec, bind } of byCode.get(code) ?? []) {
      if (bind && ((bind.ctrl && !(e.ctrlKey || e.metaKey)) || (bind.shift && !e.shiftKey) || (bind.alt && !e.altKey))) continue;
      if ((only && !bind?.ctrl) || stepsAside(rec, code)) continue;
      if (!wants(rec)) continue;
      const rank = (bind?.mods ?? 0) * 1e7 + (rec.yields ? -1e6 : rec.when ? 1e6 : 0) + rec.priority * 1e4 + rec.serial;
      if (rank > most) { most = rank; best = rec; }
    }
    return best;
  }

  /** Returns true when an action took the key. */
  function press(code, e, rec = choose(code, e)) {
    if (down.has(code)) return down.get(code) !== null;
    down.set(code, rec);
    if (!rec) { if (shortcut(code, e)) waiting.add(code); return false; }
    rec.count++;
    if (rec.count === 1) { fresh.add(rec.id); tell(rec, 'down', e); }
    return true;
  }
  /** A walking key that was pressed while Ctrl was down, and is held still, counts from the moment Ctrl is let go of. */
  function walkOn(e) {
    for (const code of [...waiting]) {
      const rec = choose(code, e);
      if (rec && WALK.has(rec.id)) { down.delete(code); press(code, e, rec); }
    }
    waiting.clear();
  }
  function release(code, e) {
    const rec = down.get(code);
    down.delete(code);
    if (rec && rec.count > 0 && --rec.count === 0) tell(rec, 'up', e);
  }
  /**
   * A Mac tells nobody when a key is let go of while Cmd is down. So when Cmd comes up, no other key counts as held any more.
   * Somebody who does hold a walking key still walks on with its next repeat, see keydown.
   */
  function cmdUp(e) {
    for (const code of [...down.keys()]) if (!OWN_KEYUP.test(code)) { release(code, e); doubtful.add(code); }
    waiting.clear();
  }
  function letGo(rec) {
    for (const [code, r] of down) if (r === rec) down.set(code, null);
    if (rec.count > 0) { rec.count = 0; tell(rec, 'up', { type: 'released' }); }
  }
  // Ctrl that was held when building began or ended means nothing until it is pressed anew.
  app.store.on?.('mode', () => { if (down.get('ControlLeft')?.id === 'crouch') { release('ControlLeft', { type: 'released' }); down.set('ControlLeft', null); } });
  /** Lets go of everything: focus left, a panel opened, somebody took over. A key still held counts again only when pressed anew. */
  function releaseAll() {
    for (const rec of actions.values()) if (rec.count > 0) letGo(rec);
    fresh.clear(); waiting.clear(); doubtful.clear();
    padRun = false;
  }

  // ── somebody else takes everything ────────────────────────────────────
  const top = () => captures[captures.length - 1] ?? null;
  function capture(owner, h) {
    const rec = { owner, h };
    releaseAll();
    captures.push(rec);
    return () => { const i = captures.indexOf(rec); if (i >= 0) { captures.splice(i, 1); releaseAll(); } };
  }
  function pass(step, e) {
    const rec = top();
    if (!rec) return false;
    try { rec.h[step]?.(e); } catch (err) { app._report(typeof rec.owner === 'string' ? rec.owner : 'kernel', err, `capture ${step}`); }
    return true;
  }

  // ── keyboard ──────────────────────────────────────────────────────────
  /** Keys that never write anything, so they work even while a text field has the focus. */
  const silentKey = code => /^F\d+$/.test(code);
  const walksOn = (code, e) => doubtful.delete(code) && WALK.has(choose(code, e)?.id);

  window.addEventListener('keydown', e => {
    if (e.isComposing || e.defaultPrevented) return;
    const code = keyCode(e.code || e.key), held = top();
    if (held) {
      if (typing() && code !== 'Escape') return;
      if (!KEEP.has(code)) e.preventDefault();
      pass('key', e);
      if (code === 'Escape') { const i = captures.indexOf(held); if (i >= 0) captures.splice(i, 1); }
      return;
    }
    if (KEEP.has(code)) return;
    if (typing() && !silentKey(code)) return;
    device = 'keys';
    if (e.metaKey && !e.repeat && !OWN_KEYUP.test(code)) release(code, e);      // pressed anew with Cmd held: it was let go of in between, see cmdUp
    if (e.repeat && !walksOn(code, e) ? down.get(code) : press(code, e)) e.preventDefault();
    else if (locked) e.preventDefault();                            // no page search, no saving of the page, no reload in the middle of a run
  });
  window.addEventListener('keyup', e => {
    const code = keyCode(e.code || e.key);
    if (top() && !typing()) pass('key', e);
    if (/^Meta/.test(e.code)) cmdUp(e);
    release(code, e);
    waiting.delete(code); doubtful.delete(code);
    if (isCtrl(code)) walkOn(e);
  });
  // Ctrl is crouch and W is forward: together they would close the page, so the browser asks first.
  window.addEventListener('beforeunload', e => { if (locked && down.has('ControlLeft')) e.preventDefault(); });
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) navigator.keyboard?.lock?.(['KeyW', 'KeyN', 'KeyT', 'KeyR', 'KeyS', 'KeyD', 'Tab']).catch(() => {});
    else navigator.keyboard?.unlock?.();
  });
  document.addEventListener('focusin', () => { if (typing()) releaseAll(); });
  window.addEventListener('blur', () => { releaseAll(); down.clear(); dragging = false; mouse.x = mouse.y = turned.x = turned.y = 0; pad.rest(); touch.letGo(); });

  // ── mouse ─────────────────────────────────────────────────────────────
  const wheel = { sum: 0, at: 0 };
  const onPicture = e => locked || e.target === canvas;
  let mouseSeen = false;
  const seeMouse = e => { if (e.pointerType === 'mouse' && (e.type === 'pointerdown' || e.movementX || e.movementY)) { mouseSeen = true; for (const type of ['pointermove', 'pointerdown']) window.removeEventListener(type, seeMouse, true); } };
  for (const type of ['pointermove', 'pointerdown']) window.addEventListener(type, seeMouse, true);

  window.addEventListener('mousedown', e => {
    if (!onPicture(e)) return;
    if (typing()) document.activeElement.blur();
    e.preventDefault();
    device = 'keys';
    if (pass('mouse', e)) return;
    if (!locked && active()) {
      if (failures < 2) { lock(); return; }                         // this click only takes the mouse, it does not build or shoot
      dragging = true;                                              // no pointer lock here: look around by dragging
    }
    press(`Mouse${e.button}`, e);
  });
  window.addEventListener('mouseup', e => {
    dragging = false;
    if (top() && onPicture(e)) pass('mouse', e);
    release(`Mouse${e.button}`, e);
  });
  window.addEventListener('mousemove', e => {
    if (top()) { if (onPicture(e)) pass('mouse', e); return; }
    if (!(locked || dragging) || Math.abs(e.movementX) > SPIKE || Math.abs(e.movementY) > SPIKE) return;
    mouse.x += e.movementX; mouse.y += e.movementY;
  });
  window.addEventListener('wheel', e => {
    if (!onPicture(e)) return;
    e.preventDefault();
    if (pass('wheel', e)) return;
    // One notch of a wheel is one press. A trackpad sends a stream of small moves, which add up to notches.
    const delta = e.deltaY || (e.shiftKey ? e.deltaX : 0);          // with Shift held Chromium turns the wheel sideways
    if (e.timeStamp - wheel.at > 250 || wheel.sum * delta < 0) wheel.sum = 0;
    wheel.at = e.timeStamp;
    wheel.sum += delta * (e.deltaMode === 0 ? 1 : 33);
    if (Math.abs(wheel.sum) < 45) return;
    const code = wheel.sum < 0 ? 'WheelUp' : 'WheelDown';
    wheel.sum = 0;
    press(code, e); release(code, e);
  }, { passive: false });
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  // ── pointer lock ──────────────────────────────────────────────────────
  async function ask() {
    if (!canvas.requestPointerLock) throw new Error('no pointer lock');
    try { await canvas.requestPointerLock({ unadjustedMovement: true }); } catch (err) {
      if (err?.name !== 'NotSupportedError') throw err;
      await canvas.requestPointerLock();
    }
  }
  function lock() {
    wanted = true;
    if (locked || asking || device === 'touch') return;
    asking = true;
    const gesture = navigator.userActivation?.isActive !== false;        // Escape is none for the browser. Whoever closes the menu with it gets the mouse back with the next click
    ask().then(() => { asking = false; failures = 0; }, () => {
      asking = false;
      if (!gesture || locked || performance.now() - lostAt < LOCK_PAUSE) return;     // nobody clicked, or too soon after Escape: the next click works
      if (++failures === 2) app.ui.toast('This browser does not hand over the mouse. Hold a button and drag to look around.', { kind: 'warn', ms: 7000 });
    });
  }
  function unlock() {
    ours = locked;
    if (document.pointerLockElement) document.exitPointerLock();
  }
  document.addEventListener('pointerlockchange', () => {
    const now = document.pointerLockElement === canvas;
    if (now === locked) return;
    locked = now;
    mouse.x = mouse.y = 0;
    if (locked) { ours = false; failures = 0; if (uiOpen() || !playing()) unlock(); return; }
    const byUs = ours;
    ours = false;
    if (byUs) return;
    // The browser keeps the Escape that frees the mouse for itself. The rest of the page still wants to know about it.
    lostAt = performance.now();
    releaseAll();
    if (document.hasFocus()) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
  });

  // ── gamepad ───────────────────────────────────────────────────────────
  const pad = createPad(app, {
    /** The last screen of the page has one button, and A presses it. */
    press(code, e) { if (app._halted && code === 'PadA') document.querySelector('#ql-halt button')?.click(); return press(code, e); },
    release, used() { device = 'pad'; },
    playing: active, captured: () => !app._halted && top() !== null,
    run(code) { if (down.get(code) === actions.get('sprint')) padRun = true; },       // one push of the stick runs until one stops
    gone() {
      padRun = false;
      if (device !== 'pad') return;
      device = 'keys';
      if (playing()) app.ui.toast('The gamepad is gone. Keyboard and mouse take over.', { kind: 'warn' });
    },
  });
  /** Shakes the gamepad, or the phone, when that is what the player holds. strong and weak: the two motors, 0..1. inUi: also while a panel or a game on the whole screen is open. False when nothing shook. */
  const rumble = (strong, weak, ms = 120, { inUi = false } = {}) => (device === 'pad' || device === 'touch') && (inUi || !uiOpen()) && pad.rumble(strong, weak, ms, device === 'touch');

  // ── touch ─────────────────────────────────────────────────────────────
  const touchEvent = { type: 'touch' };
  const touch = createTouch(app, {
    unlock: () => unlock(),
    active: () => { const on = active(); if (on) device = 'touch'; return on; },
    press(id) { const rec = actions.get(id); device = 'touch'; if (rec && wants(rec)) press(`Touch:${id}`, touchEvent, rec); },
    release: id => release(`Touch:${id}`, touchEvent),
    look(dx, dy) { turned.x += dx; turned.y += dy; },
    tap(e) { press('Mouse0', e); release('Mouse0', e); },
    /** Actions that ask for a button of their own, and whether they apply right now. */
    extra: onGlass, wants,
  });

  /** One short press of a named action from a button on the screen, as if its key had been hit. False when it does not apply now. */
  const called = { type: 'call', preventDefault() {}, stopPropagation() {} };
  function call(id) {
    const rec = actions.get(id), code = `Call:${id}`;
    if (!rec || !wants(rec)) return false;
    press(code, called, rec);
    release(code, called);
    return true;
  }
  /** Whether a press of its key, or of its button on the device in use, would reach this action right now and no other one. */
  function wins(id) {
    const rec = actions.get(id);
    if (!rec || device === 'touch') return !!rec && wants(rec);
    const code = device === 'pad' && rec.pad ? `Pad${rec.pad}` : rec.keys.length ? parseBinding(rec.keys[0]).code : null;
    return code !== null && choose(code, called) === rec;
  }
  /** Whether an action applies here, open panels aside. */
  function fits(rec) { try { return !rec.when || !!rec.when(); } catch { return false; } }

  // ── once per frame ────────────────────────────────────────────────────
  const count = id => (actions.get(id)?.count > 0 ? 1 : 0);

  /** Keys that turn the view: slowly at first, so that a tap aims, and faster when held. Up is up, whatever the mouse is set to. */
  function turnByKeys(dt) {
    const x = Math.sign(count('look.right') + count('turn.right') - count('look.left') - count('turn.left')), y = count('look.down') - count('look.up');
    keyed.ms = x || y ? Math.min(RUSH_MS, keyed.ms + dt * 1000) : 0;
    const speed = (TURN + (RUSH - TURN) * (keyed.ms / RUSH_MS) ** 2) * dt;
    keyed.x = x * speed; keyed.y = y * speed * 0.7;
  }

  function poll(dt = 0) {
    pad.read(dt);
    const open = uiOpen();
    if (open !== wasOpen) {
      wasOpen = open;
      if (open) { releaseAll(); pad.still(); }
      else if (wanted && !locked && playing() && lostAt > 0 && device === 'keys') lock();   // the menu was closed: back into the game
    }
    const on = active();
    touch.update(on && device === 'touch');
    move.x = move.z = 0;
    if (on) {
      move.x = count('right') - count('left') + pad.move.x + touch.move.x;
      move.z = count('back') - count('forward') + pad.move.y + touch.move.z;
      const len = Math.hypot(move.x, move.z);
      if (len > 1) { move.x /= len; move.z /= len; }
      if (len < 0.3) padRun = false;
    }
    const k = app.settings.get('camera.sensitivity') ?? 1, flip = app.settings.get('camera.invert') ? -1 : 1;
    if (on) {
      turnByKeys(dt);
      look.x = (mouse.x * MOUSE + pad.turn.x + turned.x + keyed.x) * k;
      look.y = ((mouse.y * MOUSE + pad.turn.y + turned.y) * flip + keyed.y) * k;
    } else look.x = look.y = 0;
    mouse.x = mouse.y = turned.x = turned.y = 0;
  }
  app.engine.onUpdate(poll, ORDER.INPUT);

  const input = {
    action,
    held: id => (id === 'sprint' && (padRun || touch.move.run) ? true : count(id) > 0),
    /** What to show in a prompt for this action on the device in use. */
    glyph(id) {
      const rec = actions.get(id);
      if (!rec) return '';
      if (device === 'pad' && (rec.pad || STICKS[id])) return rec.pad ? padLabel(rec.pad) : STICKS[id];
      if (device === 'touch' && (id === 'jump' || id === 'crouch' || id === 'interact.use')) return 'Tap';
      if (device === 'touch' && rec.touch) return rec.touch.label;
      const key = rec.keys.find(k => !stepsAside(rec, k)) ?? rec.keys[0];
      if (key && device === 'pad' && keyLabel(key).length === 1) return `Key ${keyLabel(key)}`;         // no button has it, and a bare X would be read as the button X
      return key ? keyLabel(key) : rec.pad ? padLabel(rec.pad) : '';
    },
    /** Wished direction: x -1 left .. 1 right, z -1 forward .. 1 back, at most one long. */
    move,
    /** Turn of the view in this frame in radians, sensitivity included: x to the right, y downwards. */
    look,
    get locked() { return locked; },
    /** Also true while the browser is still being asked for the mouse. */
    get _locking() { return locked || asking; },
    lock, unlock, capture,
    press: call,
    wins,
    rumble,
    /** True once for every new press of an action. For movement modes and vehicles: cleared after each fixed step. */
    pressed: id => fresh.has(id),
    /** 'keys', 'pad' or 'touch': whatever was used last. */
    get device() { return device; },
    /** True as soon as a mouse has moved or was pressed on this page: before that, signs had better name keys. */
    get mouse() { return mouseSeen; },
    actions: () => [...actions.values()].map(a => ({ id: a.id, label: a.label, group: a.group, keys: a.keys.slice(), defaults: a.defaults.slice(), pad: a.pad, defaultPad: a.defaultPad, hidden: a.hidden, touch: a.touch, get usable() { return fits(a); } })),
    /** New keys for an action, null for its own ones, undefined leaves them. pad: gamepad button, undefined leaves it. */
    rebind(id, keys, pad) {
      if (!actions.has(id)) throw new Error(`There is no action "${id}".`);
      save(id, { ...(keys === undefined ? {} : { keys: keys === null ? undefined : texts(keys) }), ...(keys === null ? { pad: undefined } : pad === undefined ? {} : { pad }) });
    },
    conflicts,
    _poll: poll,
    _captured: () => captures.length > 0,
    _typing: () => typing(),
    _stepped() { fresh.clear(); },
  };

  for (const [id, label, keys, pad] of MOVES) action(id, { label, group: 'Moving', keys, pad });
  // Whoever plays without a mouse tries the arrows first, to turn and not to step aside. So they turn until a mouse has moved. At a wheel they steer.
  const bare = () => !mouseSeen && device === 'keys' && app.player.mode !== 'seat';
  for (const [id, label, key] of [['turn.left', 'Turn left', 'ArrowLeft'], ['turn.right', 'Turn right', 'ArrowRight']]) action(id, { label, group: 'Moving', keys: [key], hidden: true, when: bare });
  return input;
}
