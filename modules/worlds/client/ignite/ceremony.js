// Twelve seconds that belong to the one who dropped the coin: the coin rolls in, it is quiet, relays wake up one by one, bulbs run around
// the board, the name catches light. The marquee plays its part by itself (slot.js); here are the camera, the coin in the air and the words.
// However it ends, by itself, by a key, by a lost line or by a mistake, everything borrowed is given back in finish().
import { SHOW, SLOT_AT } from './slot.js';

const DEAF_MS = 500;                // the key that dropped the coin must not skip the show
const CALM_MS = 5200;

// Camera by seconds, in metres relative to the marquee, its front towards +Z: [s, eye, looks at, field of view]
const SHOTS = [
  [0, [0.62, 1.66, 1.75], [-0.13, 1.36, 0.3], 46],
  [1.5, [0.42, 1.52, 1.45], [-0.13, 1.33, 0.3], 44],
  [2.7, [0.6, 1.45, 1.9], [-0.1, 1.45, 0.2], 46],
  [4.2, [2.3, 1.35, 4.3], [0, 2.1, 0], 54],
  [5.6, [2.9, 1.55, 6.2], [0, 2.75, 0], 56],
  [8.1, [1.5, 1.8, 6.5], [0, 3.05, 0], 55],
  [9.2, [1.35, 1.8, 6.6], [0, 3.05, 0], 55],
  [12.6, [0.7, 2.1, 8.2], [0, 3, 0], 53],
];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = k => k * k * (3 - 2 * k);

// People put their first blocks right here, between the arrival place and the marquee. So the camera goes over them: by one height for the close part and one
// for the wide part, chosen before the show begins, so that it never jumps.
const LIFTS = [0, 0.5, 1, 1.6, 2.3, 3, 4, 5.2, 6.5], CLOSE_TO = 2.7, WIDE_FROM = 4.2, LOWER = 0.18;      // metres up; seconds; how far the gaze goes down for every metre up
const SLOT_SEEN = [SLOT_AT[0], 1.36, 0.5], BOARD_SEEN = [[-1.7, 3.3, 0.6], [1.7, 3.3, 0.6], [0, 2.4, 0.9], [0, 0.4, 1]];       // the last one is its foot: a block close to the lens hides that first

/**
 * The lowest height above the way of the camera from which most can be seen. eyes, seen: points relative to the marquee, free(a, b): nothing stands between them.
 */
export function liftOver(eyes, seen, free) {
  let best = 0, least = Infinity;
  for (const up of LIFTS) {
    let hidden = 0;
    for (const [x, y, z] of eyes) for (const p of seen) if (!free(p, [x, y + up, z])) hidden++;
    if (hidden < least) { least = hidden; best = up; }
    if (!hidden) break;
  }
  return best;
}
/** Where the camera is after s seconds: { at, goal, fov }, before anything stands in its way. side: 1 or -1. */
function shotAt(s, side) {
  let i = 0;
  while (i < SHOTS.length - 2 && SHOTS[i + 1][0] <= s) i++;
  const a = SHOTS[i], b = SHOTS[i + 1], k = smooth(clamp((s - a[0]) / (b[0] - a[0]), 0, 1)), mix = n => [0, 1, 2].map(c => a[n][c] + (b[n][c] - a[n][c]) * k), at = mix(1);
  at[0] *= side;
  return { at, goal: mix(2), fov: a[3] + (b[3] - a[3]) * k };
}

export function createCeremony(app, c, slot) {
  const { ui, engine } = app, { h } = ui, { THREE } = engine;
  let running = null;

  const { calm } = c;

  /** Ida's coin, small: brass, with the window in it. */
  function coin() {
    const { kit } = app.props, gold = kit.mat({ color: '#e0a94f', rough: 0.25, metal: 0.8 }), dark = kit.mat({ color: '#3a2412', rough: 0.6 }), light = kit.mat({ color: '#ffd27a', glow: true, glowPower: 1.6 });
    const g = kit.group(), disc = kit.cyl(0.085, 0.085, 0.016, gold, [0, 0, 0], 28);
    disc.rotation.x = Math.PI / 2;
    g.add(disc);
    for (const z of [-0.0085, 0.0085]) for (const [x, y] of [[-0.02, 0.02], [0.02, 0.02], [-0.02, -0.026], [0.02, -0.026]]) g.add(kit.box(0.032, 0.038, 0.002, x > 0 && y < 0 ? light : dark, [x, y, z], { bevel: 0 }));
    return kit.join(g);
  }

  function words() {
    const title = h('div.worlds-ignite-title'), sub = h('div.worlds-ignite-sub'), box = h('div.worlds-ignite-words', { role: 'status' }, title, sub);
    let shown = '';
    return {
      box,
      say(a, b = '') {
        if (shown === a + b) return;
        shown = a + b;
        title.textContent = a; sub.textContent = b;
        for (const el of [title, sub]) { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }
      },
    };
  }

  /**
   * Plays it in front of a marquee of this world. Resolves with true when it was seen to the end, false when it was cut short. Never rejects.
   * p: the prop, name: of the world, house: the coin was lent.
   */
  function run(p, { name, house }) {
    if (running) return Promise.resolve(false);
    return new Promise(resolve => {
      const quiet = calm(), t0 = performance.now(), length = quiet ? CALM_MS : SHOW.end * 1000, offs = [], text = words();
      const eye = new THREE.Vector3(), look = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3(), base = app.player;
      // The camera stands on the side where the player is not.
      const local = (base.x - p.x) * Math.cos(p.yaw) - (base.z - p.z) * Math.sin(p.yaw), side = local > 0.35 ? -1 : 1;
      let over = false, piece = null;

      function finish(seen) {
        if (over) return;
        over = true;
        running = null;
        for (const off of offs.splice(0).reverse()) { try { off(); } catch (err) { app.log.warn('The ceremony left something behind:', err.message); } }
        resolve(seen);
      }
      const skip = () => { if (performance.now() - t0 > DEAF_MS) { slot.finish(); finish(false); } };
      running = { finish };

      const free = (a, b) => {
        from.fromArray(slot.point(p, a));
        const far = to.fromArray(slot.point(p, b)).sub(from).length();
        return !app.physics.ray(from.toArray(), to.toArray(), far + 0.5);            // a little farther: the lens itself needs room
      };
      const eyes = (first, last) => { const list = []; for (let s = first; s <= last; s += 0.8) list.push(shotAt(s, side).at); return list; };
      let near = 0, wide = 0;                                                        // metres the camera goes up
      function overThings() {
        const k = p.scale || 1, x = local / k, z = ((base.x - p.x) * Math.sin(p.yaw) + (base.z - p.z) * Math.cos(p.yaw)) / k;
        const self = Math.hypot(x, z) < 6 ? [0.4, 1.5].map(y => [x, (base.y + y - p.y) / k, z]) : [];                // whoever lit it from far away is not in the picture anyway
        if (!quiet) near = liftOver(eyes(0, CLOSE_TO), [SLOT_SEEN], free);
        wide = liftOver(quiet ? [shotAt(9.2, side).at] : eyes(WIDE_FROM, SHOW.end), [SLOT_SEEN, ...BOARD_SEEN, ...self], free);
      }

      function place(s) {
        const { at, goal, fov } = shotAt(s, side), up = near + (wide - near) * smooth(clamp((s - CLOSE_TO) / (WIDE_FROM - CLOSE_TO), 0, 1));
        at[1] += up;
        goal[1] -= up * LOWER;
        eye.fromArray(slot.point(p, at));
        look.fromArray(slot.point(p, goal));
        // Never through a wall or into a hill: from the marquee outwards as far as it is free.
        from.fromArray(slot.point(p, [0, 2.4, 0.9]));
        to.copy(eye).sub(from);
        const far = to.length(), hit = far > 1.2 ? app.physics.ray(from.toArray(), to.divideScalar(far).toArray(), far + 0.4) : null;
        if (hit) eye.copy(from).addScaledVector(to, Math.max(0.6, hit.t - 0.4));
        return fov;
      }
      function speak(s) {
        if (s < SHOW.coin + 0.2) return;
        if (s < SHOW.relays + 1.2) text.say('', house ? '1 COIN IN, LENT BY THE HOUSE' : '1 COIN IN');
        else if (s < SHOW.name + 0.9) text.say('');
        else text.say('LIT, ONCE AND FOR EVER', 'NOW FOLLOW THE COIN');
      }
      function fly(s) {
        if (!piece) return;
        const k = clamp(s / SHOW.coin, 0, 1), e = smooth(k);
        piece.visible = s < SHOW.coin + 0.12;
        const [x, y, z] = slot.point(p, [SLOT_AT[0] + side * 0.42 * (1 - e), SLOT_AT[1] - 0.3 * (1 - e) + Math.sin(k * Math.PI) * 0.16, SLOT_AT[2] + 0.72 * (1 - e) - Math.max(0, s - SHOW.coin) * 1.4]);
        piece.position.set(x, y, z);
        piece.rotation.y = p.yaw + Math.PI / 2 + (1 - e) * 11;
      }

      try {
        overThings();
        ui.root.classList.add('worlds-igniting');
        offs.push(() => ui.root.classList.remove('worlds-igniting'));
        const hud = ui.hud({
          id: 'worlds-ignite', slot: 'center',
          mount(el) { el.append(h('div.worlds-ignite', null, text.box, h('button.worlds-ignite-skip', { onclick: skip }, app.input.device === 'touch' ? 'Tap to skip' : 'Any key: skip'))); },
        });
        offs.push(() => hud.remove());
        base.hold('worlds.ignite', true);
        offs.push(() => base.hold('worlds.ignite', false));
        offs.push(app.input.capture('worlds.ignite', { key(e) { if (e.type === 'keydown' && !e.repeat) skip(); }, mouse(e) { if (e.type === 'mousedown') skip(); } }));
        const now = app.audio.music.now();
        let record = now.own ? now.id : '';                                        // somebody may have put on a record only for themselves
        app.audio.music.stop(900);
        offs.push(() => app.audio.music.play(record));
        offs.push(app.bus.on('net:lost', () => finish(false)), app.bus.on('world:leave', () => { record = ''; finish(false); }));      // a record ends with the world it was put on in

        // whoever dropped the coin looks up at it
        base.yaw = Math.atan2(base.x - p.x, base.z - p.z);
        base.pitch = 0.16;
        offs.push(() => base.avatar?.visible(true));
        const far = Math.hypot(base.x - p.x, base.z - p.z) > 22;
        if (!quiet) {
          piece = coin();
          engine.scene.add(piece);
          engine.lit(piece);
          offs.push(() => engine.dispose(piece));
        }
        offs.push(app.camera.push('worlds.ignite', {
          update(cam) {
            const s = (performance.now() - t0) / 1000, asked = place(quiet ? 9.2 : s) * Math.PI / 180;
            // An upright screen gets a taller picture, or the ends of the board would be missing.
            const fov = Math.atan(Math.tan(asked / 2) * Math.max(1, 0.8 / cam.aspect)) * 360 / Math.PI;
            cam.position.copy(eye);
            cam.lookAt(look);
            if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
          },
        }, { blend: quiet || far ? 0 : 650, priority: 900 }));

        let pad = null;
        offs.push(engine.onUpdate(() => {
          const s = (performance.now() - t0) / 1000;
          fly(s);
          if (quiet) text.say('LIT, ONCE AND FOR EVER', house ? 'THE HOUSE LENT THE COIN' : '1 COIN IN'); else speak(s);
          // Up close the one with the coin would stand in the picture; from farther away they belong into it.
          base.avatar?.visible(quiet || s >= 3.1);
          let pressed = false;
          for (const g of navigator.getGamepads?.() ?? []) if (g?.connected && g.buttons.some(b => b.pressed)) pressed = true;
          if (pressed && pad === false) skip();
          pad = pressed;
        }, 660));
        // By the clock and not by frames: a hidden tab draws none, and still has to come to an end.
        const timer = setTimeout(() => finish(true), length);
        offs.push(() => clearTimeout(timer));
      } catch (err) {
        app.log.error('The ceremony broke off:', err.message);
        slot.finish();
        finish(false);
      }
    });
  }

  return { run, get running() { return !!running; } };
}
