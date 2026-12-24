// The gamepad: sticks with a dead zone and a curve, buttons as named actions, and the shaking of its motors.
// It is read once per frame. Whoever plugs it in or out, opens a panel or leaves the window never keeps a stuck button or a runaway walk.
import { PAD_BUTTONS, stick } from './player-keys.js';

const TURN = 3.2, RUSH = 1.6;            // radians per second with the stick at the rim, and how many times faster after a moment there
const RIM = 0.97, RUSH_MS = 420;
const PITCH = 0.72;                      // up and down is a shorter way than all around
const SOFT = 0.62;                       // how much of the push counts cubed: small movements aim, big ones turn
const NEAR = 0.16, SLOW = 0.42;          // radians from the crosshair within which the view slows down, and to what
const REACH = 9;                         // metres within which people slow it down
const DOWN = 0.55, UP = 0.35;            // a trigger counts as pressed above the first and let go below the second
const TOP = 1000;                        // ms, the longest rumble

const ESC = { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true };

/** 0..1 to 0..1: gentle in the middle, all of it at the rim. */
export const bend = r => r * (1 - SOFT) + r * r * r * SOFT;

/**
 * host: press(code, event) -> taken, release(code, event), playing() (nothing is open, the game listens), captured() (somebody took everything),
 * used() (this device is in the hands now), run(code) (a button that went to an action was pressed), gone() (the last one was unplugged).
 */
export function createPad(app, host) {
  const { settings } = app, left = { x: 0, y: 0 }, right = { x: 0, y: 0 }, turn = { x: 0, y: 0 }, held = new Array(PAD_BUTTONS.length).fill(false);
  let pad = null, index = -1, rush = 0, calm = 1, tired = false;             // tired: a stick counts again only after it has rested
  const shaking = { strong: 0, weak: 0, until: 0 };

  settings.define('pad.dead', { label: 'Dead zone of the sticks', group: 'Gamepad', type: 'range', default: 0.14, min: 0.04, max: 0.4, step: 0.01, help: 'Raise it when you walk or turn without touching the stick.' });
  settings.define('pad.slow', { label: 'Slow down near things and people', group: 'Gamepad', type: 'toggle', default: true, help: 'The view turns more slowly while something you could use is close to the crosshair.' });
  settings.define('pad.rumble', { label: 'Rumble', group: 'Gamepad', type: 'range', default: 0.7, min: 0, max: 1, step: 0.05, help: 'How strongly gamepad and phone shake. All the way to the left switches it off.' });

  const events = PAD_BUTTONS.map(button => ({ type: 'pad', button, pad: null }));
  const fits = p => !!p?.connected && p.buttons.length >= 12;
  const busy = p => { for (let i = 0; i < p.buttons.length; i++) if (p.buttons[i].pressed) return true; for (let i = 0; i < 4; i++) if (Math.abs(p.axes[i] ?? 0) > 0.5) return true; return false; };

  /** The one that was used last; until another one is touched the same stays in charge. */
  function find() {
    const all = navigator.getGamepads?.();
    if (!all) return null;
    let first = null, own = null, other = null;
    for (let i = 0; i < all.length; i++) {
      const p = all[i];
      if (!fits(p)) continue;
      first ??= p;
      if (p.index === index) own = p; else if (!other && busy(p)) other = p;
    }
    const next = own && !(other && !busy(own)) ? own : other ?? first;
    if ((next?.index ?? -1) !== index) { drop(); index = next?.index ?? -1; if (!next) host.gone(); }
    return next;
  }

  function drop() {
    for (let i = 0; i < held.length; i++) if (held[i]) { held[i] = false; host.release(`Pad${PAD_BUTTONS[i]}`, events[i]); }
    shaking.until = 0;
  }

  function buttons() {
    for (let i = 0; i < PAD_BUTTONS.length; i++) {
      const b = pad.buttons[i], on = !!b && (b.pressed || b.value > (held[i] ? UP : DOWN)), name = PAD_BUTTONS[i], e = events[i];
      if (on === held[i]) continue;
      held[i] = on;
      e.pad = pad;
      if (!on) { host.release(`Pad${name}`, e); continue; }
      host.used();
      if (host.captured()) { if (name === 'Start') window.dispatchEvent(new KeyboardEvent('keydown', ESC)); continue; }
      if (host.press(`Pad${name}`, e)) host.run(`Pad${name}`);
      else if (name === 'Start' && host.playing()) window.dispatchEvent(new KeyboardEvent('keydown', ESC));
    }
  }

  // ── slower beside a target ────────────────────────────────────────────
  /** Angle between the view and a point, seen from the camera. */
  function off(x, y, z) {
    const c = app.engine.camera, m = c.matrixWorld.elements, dx = x - c.position.x, dy = y - c.position.y, dz = z - c.position.z, d = Math.hypot(dx, dy, dz);
    return d < 0.3 ? 9 : Math.acos(Math.min(1, Math.max(-1, -(dx * m[8] + dy * m[9] + dz * m[10]) / d)));
  }
  let frame = 0, people = [];
  function brake(dt) {
    let goal = 1;
    if (settings.get('pad.slow') && app.store.get('mode') === 'play') {
      let least = NEAR;
      const at = app.interact?.current?.()?.at;
      if (at) least = Math.min(least, off(at[0], at[1], at[2]));
      if (frame++ % 30 === 0) people = app.players?.all?.() ?? [];
      for (let i = 0; i < people.length; i++) {
        const p = people[i];
        if (!p.me && p.distance < REACH) least = Math.min(least, off(p.x, p.y + 1.1, p.z) * 1.4);
      }
      goal = SLOW + (1 - SLOW) * least / NEAR;
    }
    calm += (goal - calm) * Math.min(1, dt * 12);
    return calm;
  }

  const api = {
    /** The left stick, 0..1 far; walking feels right in a straight line. */
    move: left,
    /** What the right stick turns the view in this frame, radians. */
    turn,
    read(dt) {
      left.x = left.y = turn.x = turn.y = 0;
      pad = find();
      if (!pad) return;
      buttons();
      const dead = settings.get('pad.dead');
      stick(pad.axes[0] ?? 0, pad.axes[1] ?? 0, left, dead);
      stick(pad.axes[2] ?? 0, pad.axes[3] ?? 0, right, dead);
      const pushed = left.x !== 0 || left.y !== 0 || right.x !== 0 || right.y !== 0;
      if (pushed) host.used();
      if (tired) { if (pushed) { left.x = left.y = 0; return; } tired = false; }
      const r = Math.hypot(right.x, right.y);
      rush = r >= RIM ? Math.min(1, rush + dt * 1000 / RUSH_MS) : 0;
      if (r === 0 || !host.playing()) { calm = 1; return; }
      const speed = bend(r) / r * TURN * (1 + (RUSH - 1) * rush * rush) * brake(dt) * dt;
      turn.x = right.x * speed; turn.y = right.y * speed * PITCH;
    },

    /** The window lost the focus: nothing that is held now counts until it has been let go of. */
    rest() { tired = true; rush = 0; api.still(); },
    still() { shaking.until = 0; if (index >= 0) try { navigator.getGamepads?.()[index]?.vibrationActuator?.reset?.(); } catch { /* it is gone, and quiet */ } },

    /** Shakes, 0..1 each, for ms. A strong one is never cut short by a weaker one. */
    rumble(strong, weak, ms, onPhone) {
      const k = settings.get('pad.rumble'), now = performance.now(), time = Math.min(TOP, Math.max(0, ms || 0));
      const s = Math.min(1, Math.max(0, strong || 0)) * k, w = Math.min(1, Math.max(0, weak || 0)) * k;
      if (!time || s + w < 0.02) return false;
      if (now < shaking.until && Math.max(s, w) < Math.max(shaking.strong, shaking.weak)) return false;
      if (onPhone) {
        // A phone only knows on and off: strength becomes length.
        if (!navigator.vibrate || !navigator.userActivation?.hasBeenActive) return false;
        navigator.vibrate(Math.round(Math.min(60, 8 + 40 * Math.max(s, w * 0.6))));
      } else {
        const motor = pad?.vibrationActuator;
        if (typeof motor?.playEffect !== 'function') return false;
        motor.playEffect(motor.type ?? 'dual-rumble', { startDelay: 0, duration: time, strongMagnitude: s, weakMagnitude: w })?.catch?.(() => {});
      }
      shaking.strong = s; shaking.weak = w; shaking.until = now + time;
      return true;
    },
    get present() { return index >= 0; },
  };

  window.addEventListener('gamepaddisconnected', e => { if (e.gamepad?.index === index) { drop(); index = -1; pad = null; left.x = left.y = turn.x = turn.y = 0; host.gone(); } });
  return api;
}
