// Looking through a telescope: the camera moves to its lens, which opens wide and drifts in slowly. Moving, a finger or a stick aims, rolling or pushing forward zooms, anything pressed lets go.

const NEAREST = 38, FARTHEST = 6;          // field of view in degrees
const REST = 23, REST_CALM = 38;           // where the slow drift comes to rest. With less motion there is none
const WAIT = 0.9, DRIFT = 0.32;            // seconds before it sets out, and the part of the way it goes in a second
const HEIGHT = 1.45;

const rest = v => (Math.abs(v) < 0.2 ? 0 : v);
/** What the gamepads do right now: x and y of the right stick, z of the left one (-1 is forward), down when any button is. */
function padNow() {
  const out = { x: 0, y: 0, z: 0, down: false };
  for (const pad of navigator.getGamepads?.() ?? []) if (pad) { out.x += rest(pad.axes[2] ?? 0); out.y += rest(pad.axes[3] ?? 0); out.z += rest(pad.axes[1] ?? 0); out.down ||= pad.buttons.some(b => b.pressed); }
  return out;
}

export function createTelescope(app) {
  let end = null;

  function look(prop) {
    if (end) return;
    const { camera } = app.engine, k = prop.scale || 1, eye = [prop.x, prop.y + HEIGHT * k, prop.z], calm = app.ui.root.classList.contains('calm');
    let yaw = prop.yaw, pitch = 0.05, zoom = NEAREST, shown = NEAREST, open = 0, mine = false;       // mine: the visitor has zoomed, from then on nothing moves by itself
    const aim = down => { pitch = Math.max(-0.6, Math.min(1.2, pitch - down)); };
    const nearer = by => { if (!mine) zoom = shown; mine = true; zoom = Math.max(FARTHEST, Math.min(NEAREST, zoom * by)); };
    const { h } = app.ui, words = 'display:flex;gap:.6rem;align-items:center;position:absolute;left:50%;bottom:max(1.2rem,var(--safe-b));transform:translateX(-50%);white-space:nowrap;color:var(--paper-dim);font-size:var(--t-sm)';
    const button = (text, run) => h('button.small', { tabindex: '-1', style: { pointerEvents: 'auto' }, onclick: run }, text);
    const line = h('p', { style: words }), lens = h('div.core-lens', null, line);
    /** What helps depends on what is in the hands, and that may change while somebody looks. */
    let device = '';
    const say = () => {
      device = app.input.device;
      lens.style.pointerEvents = device === 'touch' ? 'auto' : 'none';
      const how = device === 'touch' ? [button('Closer', () => nearer(0.7)), button('Wider', () => nearer(1.4))] : [device === 'pad' ? 'Look around, push forward to come closer' : 'Look around, scroll to come closer'];
      line.replaceChildren(...how, button('Step back', () => stop()));
    };
    let held = padNow().down;                                                          // the button that brought somebody here does not count
    /** The sticks of a gamepad: right one aims, left one zooms, any button steps back. The capture below keeps them from everybody else. */
    const sticks = dt => {
      if (app.input.device !== device) say();
      if (device !== 'pad') return;
      const now = padNow();
      yaw -= now.x * dt * 1.6 * shown / 60;
      aim(now.y * dt * 1.2 * shown / 60);
      if (now.z) nearer(Math.exp(now.z * dt * 1.4));
      if (now.down && !held) stop();
      held = now.down;
    };
    /** One finger drags the picture. */
    let finger = null;
    lens.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && e.target === lens) finger = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
    lens.addEventListener('pointermove', e => {
      if (finger?.id !== e.pointerId) return;
      const speed = 0.005 * shown / 60;
      yaw += (e.clientX - finger.x) * speed;
      aim((finger.y - e.clientY) * speed);
      finger.x = e.clientX; finger.y = e.clientY;
    });
    lens.style.cssText = 'position:fixed;inset:0;z-index:calc(var(--z-hud) + 1);touch-action:none;background:radial-gradient(circle at 50% 50%, transparent 0 41vmin, rgb(13 16 32 / .55) 43vmin, #0d1020 46vmin)';
    say();
    const leave = [
      () => { lens.remove(); app.ui.root.classList.remove('cinema'); },               // the name for scenes nobody may talk over
      app.camera.push('core.telescope', {
        update(cam, dt) {
          sticks(dt);
          if (!end) return;                                                              // a button has just led back
          open += dt;
          if (!mine && open > WAIT) zoom += ((calm ? REST_CALM : REST) - zoom) * Math.min(1, dt * DRIFT);
          shown += (zoom - shown) * Math.min(1, dt * 9);
          cam.position.set(eye[0] - Math.sin(yaw) * 0.6 * k, eye[1] + Math.sin(pitch) * 0.6 * k, eye[2] - Math.cos(yaw) * 0.6 * k);
          cam.rotation.set(pitch, yaw, 0, 'YXZ');
          if (cam.fov !== shown) { cam.fov = shown; cam.updateProjectionMatrix(); }
        },
      }, { blend: 350, priority: 50 }),
      app.input.capture('core.telescope', {
        key(e) { if (e.type === 'keydown' && !e.repeat) stop(); },
        mouse(e) {
          if (e.type === 'mousedown') { stop(); return; }
          const speed = 0.0022 * shown / 60;
          yaw -= (e.movementX ?? 0) * speed;
          aim((e.movementY ?? 0) * speed);
        },
        wheel(e) { nearer(e.deltaY > 0 ? 1.18 : 0.85); },
      }),
      app.bus.on('world:leave', () => stop()),
    ];
    app.ui.root.append(lens);
    app.ui.root.classList.add('cinema');
    app.player.hold('core.telescope', true);
    app.player.avatar?.visible(false);
    app.audio.play('relay:click', { volume: 0.5 });
    end = () => {
      for (const off of leave) off();
      app.player.hold('core.telescope', false);
      app.player.avatar?.visible(true);
      camera.updateProjectionMatrix();
    };
  }

  function stop() {
    const fn = end;
    end = null;
    fn?.();
  }

  return { look, stop };
}
