// The scene of the gift: eight seconds in which a quarter goes from one hand to the other and the fourth pane lights. Both see it from the side; everybody
// else in the room sees it in the world, without the words. Everything is a function of the time of the server, so all of them see the same. Owner: W13.1.
import { ORDER } from '../../../../shared/constants.js';
import { MSG } from '../../shared/ids.js';
import { GIFT, TELL } from '../../shared/defs/journal.js';
import { lightOf } from '../lib.js';
import { quarterModel } from './quarter.js';
import { announce, signOf } from './sign.js';

const SHAKE = 'avatars:handshake';
const REACH = 1.15, PASSED = 1.75;           // seconds: the quarter leaves one hand, and lies in the other
const RISE = 3.0, TOP = 4.1, GONE = 5.2;     // it goes up between them, is at the top, has become light
const END = GIFT.scene / 1000 - 0.4;          // its light stays until the words go
const HIGH = 0.42, GROWN = 2.3;              // metres above the heads, and times its size
const SIDE = 3.9, CLOSE = 1.6;               // metres between them and the eye: wanted, and the least that shows both
const BODY = 1.83;                           // metres of a figure of size 1: the moves for two count in sizes
const LAND = 700;                            // ms the two have to come to stand after the server has put them face to face
const LATE = 9000;                           // ms after which nobody waits for a scene that never came

const clamp = v => Math.min(1, Math.max(0, v)), soft = v => { const t = clamp(v); return t * t * (3 - 2 * t); };

export function createScene(hunt, { after }) {
  const { app } = hunt, { h } = app.ui, { THREE } = app.engine;
  const queue = [], passes = new Set();
  let running = null, waiting = null;

  // ── in the world, for everybody ─────────────────────────────────────────
  /** The two shake hands and the quarter travels. -> end() */
  function pass({ from, to, at, face }) {
    const a = app.players.get(from), b = app.players.get(to);
    if (!a?.avatar || !b?.avatar) return () => {};
    const model = quarterModel(app.props.kit), p = new THREE.Vector3(), q = new THREE.Vector3(), top = new THREE.Vector3();
    app.engine.scene.add(model);
    app.engine.lit(model);
    const start = () => {
      if (!face || !app.avatars.emoteOf(SHAKE)) return;
      a.avatar.play(SHAKE, { startedAt: at, role: 0, face: face[0], mate: b.avatar.height / BODY });
      b.avatar.play(SHAKE, { startedAt: at, role: 1, face: face[1], mate: a.avatar.height / BODY });
    };
    const lamp = `hunt.gift.${from}`;
    let begun = false, sparkled = false, shines = false;
    const off = app.engine.onUpdate(() => {
      const t = (app.net.now() - at) / 1000, one = app.players.get(from), two = app.players.get(to);
      if (!one?.avatar || !two?.avatar || t > END) { end(); return; }
      if (!begun && t > -0.05) { begun = true; start(); }
      one.avatar.anchor('handR').getWorldPosition(p);
      two.avatar.anchor('handR').getWorldPosition(q);
      const go = soft((t - REACH) / (PASSED - REACH)), up = soft((t - RISE) / (TOP - RISE));
      p.lerp(q, go);
      if (!face) p.y += Math.sin(go * Math.PI) * 0.35;                   // no hands that meet: it flies
      top.set((one.x + two.x) / 2, Math.max(one.y + one.avatar.height, two.y + two.avatar.height) + HIGH, (one.z + two.z) / 2);
      model.position.copy(p).lerp(top, up);
      const fade = 1 - soft((t - TOP - 0.3) / (GONE - TOP - 0.3));
      model.scale.setScalar(Math.max(0.001, (1 + up * (GROWN - 1)) * fade));
      const eye = app.engine.camera.position;                            // turning, until it shows its face at the top
      model.rotation.y = Math.atan2(eye.x - model.position.x, eye.z - model.position.z) + (1 - up) * Math.PI * 2 * soft((t - PASSED) / 0.6);
      if (!shines && t > RISE + 0.4) { shines = true; app.voxels.emitter(lamp, [top.x, top.y, top.z], lightOf('#ffb48a', 8), { wave: false }); }      // the sky grows dark now: it lights both faces
      if (!sparkled && t > TOP) { sparkled = true; app.fx.burst('sparkle', [top.x, top.y, top.z], { color: '#ff4f7b', scale: 1.4 }); }
    }, ORDER.FX);
    let over = false;
    function end() { if (over) return; over = true; off(); app.voxels.emitter(lamp, null); app.engine.dispose(model); model.removeFromParent(); passes.delete(end); }
    passes.add(end);
    return end;
  }

  // ── the eye at the side ─────────────────────────────────────────────────
  function watch(from, to) {
    const a = app.players.get(from), b = app.players.get(to);
    if (!a || !b) return null;
    const cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2, y = Math.max(a.y, b.y) + 1.45, axis = Math.atan2(b.x - a.x, b.z - a.z), eye = app.engine.camera.position;
    const wide = SIDE + Math.max(0, Math.hypot(b.x - a.x, b.z - a.z) - 1) * 0.9;
    const seen = [axis + Math.PI / 2, axis - Math.PI / 2].map(way => {
      const d = [Math.sin(way), 0.08, Math.cos(way)], free = (app.physics.ray([cx, y, cz], d, wide + 0.4)?.t ?? wide + 0.4) - 0.35;
      return { d, far: Math.min(wide, free), near: Math.hypot(cx + d[0] * wide - eye.x, cz + d[2] * wide - eye.z) };
    }).filter(s => s.far >= CLOSE).sort((m, n) => (Math.abs(m.far - n.far) > 0.5 ? n.far - m.far : m.near - n.near));
    if (!seen.length) return null;                                        // too narrow for a view from the side: one keeps the own
    const { d, far } = seen[0], look = new THREE.Vector3(cx, y - 0.2, cz);
    return app.camera.push('hunt.gift', { update(cam) {
      cam.position.set(cx + d[0] * far, y + d[1] * far, cz + d[2] * far);
      cam.lookAt(look);
      cam.fov = 46;
    } }, { blend: 650, priority: 30 });
  }

  // ── for the two ─────────────────────────────────────────────────────────
  function words(m) {
    const mine = m.to.id === app.store.get('me')?.id, got = (hunt.page?.quarters ?? []).map(q => q.id);
    if (mine) return { title: `From ${m.from.name}`, line: m.line, sub: 'Their name stays on it for good.', got: [...new Set([...got, 'fourth'])], pane: 'fourth', tone: 'rose' };
    return { title: `${m.to.name} holds your quarter`, line: m.line, sub: 'Your name stays on it.', got: ['fourth'], pane: 'fourth', tone: 'rose' };
  }

  function play(m) {
    const offs = [], sign = signOf(hunt, words(m)), glyph = app.input.device === 'touch' ? '' : app.input.glyph('hunt.skip');
    const box = h('div.hunt-journal-scene', null, h('div.hunt-journal-scene-low', null, sign.el), h('button.small.ghost.hunt-journal-skip', { onclick: () => over() }, glyph ? h('kbd', { 'aria-hidden': 'true' }, glyph) : null, 'Skip'));
    const calm = hunt.calm(), left = () => m.at - app.net.now(), later = (ms, fn) => { const t = setTimeout(fn, Math.max(0, ms)); offs.push(() => clearTimeout(t)); };
    app.ui.root.append(box);
    app.ui.root.classList.add('cinema');
    // A body that is held before it stands would hang in the air for the whole scene.
    let end = () => app.ui.root.classList.remove('cinema');
    const asked = performance.now(), stand = setInterval(() => {
      if (!app.player.grounded && performance.now() - asked < LAND) return;
      clearInterval(stand);
      end = hunt.scene('gift');
    }, 60);
    offs.push(() => clearInterval(stand));
    function over() {
      if (running !== over) return;
      running = null;
      for (const fn of offs.splice(0)) fn?.();
      box.remove();
      end();
      after?.(m);
      if (queue.length) play(queue.shift());
    }
    running = over;
    if (!calm) {
      offs.push(pass({ from: m.from.id, to: m.to.id, at: m.at, face: m.face }));
      later(left() - 250, () => offs.push(watch(m.from.id, m.to.id)));       // both have been put face to face by then
      later(left() + REACH * 1000, () => app.audio.play('coin:one'));
      later(left() + (RISE - 0.3) * 1000, () => box.classList.add('has-words'));
      later(left() + TOP * 1000, () => sign.light());
    } else { box.classList.add('has-words', 'is-still'); later(600, () => sign.light()); }
    later(left() + GIFT.scene, over);
  }

  app.input.action('hunt.skip', { label: 'Skip a scene of the Hunt', group: 'The Hunt', keys: ['KeyE'], priority: 50, when: () => !!running }, { down: () => running?.() });
  app.bus.on('panel:open', () => running?.());                             // whoever opens something wants to go on

  /** The words without the scene: for the gift of a townsperson, and when the two were torn apart before it began. */
  const tell = (name, line) => announce(hunt, { title: `From ${name}`, line, sub: 'Their name stays on it for good.', got: (hunt.page?.quarters ?? []).map(q => q.id), pane: 'fourth', tone: 'rose' }, { ms: 7000, after });

  app.net.on(MSG.handover, m => {
    if (m.refused) return;
    if (m.to.id === app.store.get('me')?.id) { clearTimeout(waiting); waiting = null; }
    app.ui.closeAll();
    if (running) queue.push(m); else play(m);
  });
  app.net.on(TELL.pass, m => pass(m));
  hunt.onNews(news => {
    if (news.kind !== 'quarter' || news.quarter !== 'fourth') return;
    const line = hunt.page?.quarters.find(q => q.id === 'fourth')?.line ?? '', name = news.from?.name ?? 'somebody';
    if (String(news.from?.id ?? '').startsWith('folk:')) { tell(name, line); return; }
    clearTimeout(waiting);
    waiting = setTimeout(() => { waiting = null; tell(name, line); }, LATE);
  });

  function stop() { queue.length = 0; running?.(); for (const end of [...passes]) end(); }
  app.bus.on('world:leave', stop);
  app.bus.on('net:lost', stop);
}
