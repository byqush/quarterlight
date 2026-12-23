// Looking through a telescope: the camera moves to its lens, the mouse aims, the wheel zooms, any other key lets go.

const NEAREST = 38, FARTHEST = 6;          // field of view in degrees
const HEIGHT = 1.45;

export function createTelescope(app) {
  let end = null;

  function look(prop) {
    if (end) return;
    const { camera } = app.engine, k = prop.scale || 1, eye = [prop.x, prop.y + HEIGHT * k, prop.z];
    let yaw = prop.yaw, pitch = 0.05, zoom = 20, shown = 20;
    const { h } = app.ui, words = 'display:flex;gap:.6rem;align-items:center;position:absolute;left:50%;bottom:max(1.2rem,var(--safe-b));transform:translateX(-50%);white-space:nowrap;color:var(--paper-dim);font-size:var(--t-sm)';
    const lens = h('div.core-lens', null, h('p', { style: words }, app.input.device === 'touch' ? null : 'Mouse to look around, wheel to come closer',
      h('button.small', { tabindex: '-1', style: { pointerEvents: 'auto' }, onclick: () => stop() }, 'Step back')));
    lens.style.cssText = 'position:fixed;inset:0;z-index:30;pointer-events:none;background:radial-gradient(circle at 50% 50%, transparent 0 41vmin, rgb(13 16 32 / .55) 43vmin, #0d1020 46vmin)';
    const leave = [
      () => { lens.remove(); app.ui.root.classList.remove('cinema'); },               // the name for scenes nobody may talk over
      app.camera.push('core.telescope', {
        update(cam, dt) {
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
          pitch = Math.max(-0.6, Math.min(1.2, pitch - (e.movementY ?? 0) * speed));
        },
        wheel(e) { zoom = Math.max(FARTHEST, Math.min(NEAREST, zoom * (e.deltaY > 0 ? 1.18 : 0.85))); },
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
