// Building where the finger is. A tap works on what it touches, a finger that holds still until the ring is full takes hold of it and draws from there, and
// everything that moves before belongs to the kernel: walking on the left, looking around on the right (client/kernel/player-touch.js).
// What a finger does with the tool in the hand stands in tool.glass, see index.js.
import { ORDER } from '../../../../shared/constants.js';
import { REST_MS, createReading } from './reading.js';

const DRAW_PX = 8;                     // so far a finger that holds has to go before a drawing begins: until then it may still be let go of
const EDGE = 34, TURN = 1.15, NOD = 0.7;       // px from the edge of the picture at which it goes along with the finger, and how fast, radians a second
const TURN_FRAMES = 24, NEAR_ENOUGH = 0.004;   // a tap that turns the view takes at most so many frames, or ends this close, radians
const SIGHT = 400, AGAIN_MS = 4000;     // metres up to which a finger lies on something, if out of reach, and how often it is told so
const OFF = { finger: true, shift: false, ctrl: false, alt: false, cancelled: false };

export function createFingers(app, core) {
  const { bus, engine, input, player } = app, { canvas, camera, THREE } = engine, { h } = app.ui, { aim } = core;
  const ring = h('div.build-ring', { hidden: true, 'aria-hidden': 'true' }), to = new THREE.Vector3(), ahead = new THREE.Vector3();
  let ray = null, start = null, button = 'main', begun = false, how = 'press', turning = null, down = null, toldAt = -Infinity;
  app.ui.root.append(ring);

  const ready = () => core.active && core.glass && !app.ui.anyOpen() && !input._captured?.();
  const glass = () => core.tool()?.glass ?? {};
  const send = (what, more) => core.pointer({ ...OFF, button, down: what, ...more });
  /** The words of the tools appear beside the finger, see thumbs.css. */
  const mark = f => { const { style } = app.ui.root; style.setProperty('--finger-x', `${Math.round(f.x)}px`); style.setProperty('--finger-y', `${Math.round(f.y)}px`); };

  /** Pressed and let go of on one spot, whatever the crosshair would say. */
  function press(at) {
    button = core.way;
    core.point(at, true);
    send(true);
    core.point(at);
    send(false);
    if (core.way === 'pick' || (core.way === 'alt' && glass().once && aim.kind !== 'none')) core.setWay('main');          // one of them, and then one builds with it
  }

  /** The finger is ours from here on: the kernel forgets it, so the picture stands still under it and another finger can turn the view. */
  function steal(id) {
    try { canvas.dispatchEvent(new PointerEvent('pointercancel', { pointerId: id, pointerType: 'touch' })); } catch (err) { app.log.warn('The finger could not be taken over', err); }
  }

  const reading = createReading({
    touch(f) {
      mark(f);
      if (glass().turns) return 'view';
      f.ray = aim.rayAt(f.x, f.y);                                     // the picture may tremble along until the finger is lifted: what it lay on at first is meant
      core.point(f.ray);
      if (core.way === 'main' && core.handles.hover) return 'grip';
      return aim.kind !== 'none' ? 'face' : app.physics.ray(aim.origin, aim.dir, SIGHT) ? 'far' : 'air';
    },
    ring(f) {
      ring.hidden = !f;
      ray = f?.ray ?? null;                                            // the ghost comes with the ring, so one sees what the finger covers
      if (!f) return;
      ring.style.transform = `translate(${f.x}px,${f.y}px)`;
      ring.classList.toggle('is-less', core.way === 'alt');
      ring.classList.remove('is-full');
    },
    tap(f) {
      if (!ready()) return;
      if (glass().turns) turnTo(f); else press(f.ray);
    },
    deaf(f) {
      if (!ready()) return;
      if (f.corner) { core.say('This corner is for walking. Put the finger further in.'); return; }
      const now = performance.now();
      if (Math.hypot(player.vx, player.vz) > 0.5 || now - toldAt < AGAIN_MS) return;      // a thumb that waits on the hills while the other one walks
      toldAt = now;
      core.say('That is too far away. Go closer, then hold.');
    },
    hold(f) {
      steal(f.id);
      button = core.way === 'pick' ? 'main' : core.way;
      begun = false;
      ray = start = aim.rayAt(f.x, f.y);
      down = { x: f.x, y: f.y };
      const { hold } = glass(), grip = f.what === 'grip';
      how = grip ? 'press' : (typeof hold === 'function' ? hold() : hold) ?? 'press';
      if (!grip) {
        ring.hidden = false;
        ring.classList.add('is-full');
        input.rumble(0.3, 0.5, 30);
        app.audio.play('ui:hover');
      }
      if (how === 'press') begin(); else core.point(ray, true);
      bus.emit('build:way', { way: core.way });
    },
    drop(f, { cancelled, ms }) {
      if (begun) { if (!cancelled) core.point(aim.rayAt(f.x, f.y), true); send(false, { cancelled }); } else if (!cancelled && (how === 'carry' || ms < REST_MS)) { ray = how === 'carry' ? aim.rayAt(f.x, f.y) : start; press(ray); }
      ray = start = null;
      begun = false;
      ring.hidden = true;
      bus.emit('build:way', { way: core.way });
    },
  });

  function begin() { begun = true; core.point(start, true); send(true); }

  /** Whoever draws a long wall comes to the edge of the glass: there the view goes along. */
  function lean(f, dt) {
    const x = f.x < EDGE ? 1 : f.x > innerWidth - EDGE ? -1 : 0, y = f.y < EDGE ? 1 : f.y > innerHeight - EDGE ? -1 : 0;
    if (x) player.yaw += x * TURN * dt;
    if (y) player.pitch = Math.max(-1.4, Math.min(1.4, player.pitch + y * NOD * dt));
  }

  // ── tools that look through the crosshair themselves ────────────────────
  /** Wires and machines ask the camera and not core.aim. For them a tap turns the view to the place first, and presses once the crosshair lies on it. */
  function turnTo(f) {
    const way = aim.rayAt(f.x, f.y), hit = app.physics.ray([way.from.x, way.from.y, way.from.z], [way.dir.x, way.dir.y, way.dir.z], 60);
    to.copy(way.from).addScaledVector(way.dir, hit?.t ?? 40);
    turning = { left: TURN_FRAMES, wait: 6, tool: core.tool() };
  }
  function turn() {
    const t = turning;
    if (core.tool() !== t.tool || !ready()) { turning = null; return; }
    camera.getWorldDirection(ahead);
    const dx = to.x - camera.position.x, dy = to.y - camera.position.y, dz = to.z - camera.position.z;
    let yaw = Math.atan2(-dx, -dz) - Math.atan2(-ahead.x, -ahead.z);
    yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    const pitch = Math.atan2(dy, Math.hypot(dx, dz)) - Math.asin(Math.max(-1, Math.min(1, ahead.y)));
    if (t.left > 0 && Math.hypot(yaw, pitch) > NEAR_ENOUGH) { t.left--; player.yaw += yaw * 0.45; player.pitch = Math.max(-1.4, Math.min(1.4, player.pitch + pitch * 0.45)); return; }
    if (t.wait-- > 0) return;                                          // they look only every few frames
    turning = null;
    let does = false;
    try { does = t.tool.hud?.().some(e => e.keys?.includes('build.main')) === true; } catch { /* the line above the buttons has reported it */ }
    if (does) { button = 'main'; send(true); send(false); }            // where a press would only be refused, the buttons say what there is to do
  }

  // ── the fingers themselves ──────────────────────────────────────────────
  // On the window and not caught early: the kernel has seen the same finger by then, and may be told to forget it.
  addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || e.target !== canvas) return;
    if (!ready()) return;
    if (thumbs.outside?.()) return;                                    // a tray was open: this finger has closed it, and does nothing else
    turning = null;
    reading.down(e.pointerId, e.clientX, e.clientY, e.timeStamp, innerWidth, innerHeight);
  });
  addEventListener('pointermove', e => { if (e.pointerType === 'touch') reading.move(e.pointerId, e.clientX, e.clientY); }, { passive: true });
  addEventListener('pointerup', e => { if (e.pointerType === 'touch') reading.up(e.pointerId, e.timeStamp); });
  addEventListener('pointercancel', e => { if (e.isTrusted) reading.cancel(e.pointerId); });
  addEventListener('blur', () => reading.cancel());
  bus.on('panel:open', () => reading.cancel());
  bus.on('build:mode', () => { reading.cancel(); turning = null; });
  bus.on('build:tool', () => { turning = null; });
  bus.on('world:leave', () => reading.cancel(), { order: -20 });

  engine.onUpdate(dt => {
    if (turning) turn();
    const f = reading.finger;
    if (!f) return;
    if (!ready()) { reading.cancel(); return; }
    reading.tick(performance.now());
    if (!reading.held) return;
    lean(f, dt);
    if (!begun && how === 'draw' && Math.hypot(f.x - down.x, f.y - down.y) > DRAW_PX) begin();
    ray = aim.rayAt(f.x, f.y);
    if (begun || how !== 'draw') ring.hidden = how !== 'press' || !!core.work;
    if (!ring.hidden) ring.style.transform = `translate(${f.x}px,${f.y}px)`;
    mark(f);
  }, ORDER.CAMERA + 9);

  core.finger = () => ray;
  const thumbs = {
    /** Set by deck.js: closes an open tray, true when there was one. */
    outside: null,
    /** Does a finger hold something, and has it begun to work? */
    get held() { return reading.held; }, get begun() { return begun; }, get how() { return how; },
    cancel: () => reading.cancel(),
  };
  return thumbs;
}
