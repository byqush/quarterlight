// The hand: striking, throwing, holding up a shield, changing arms. Owner: W15.2. Everything is seen, heard and felt at once; the server decides afterwards.
//
//   arena.arms.ready()      can we strike now?           arena.arms.felt(id)     did we just show a hit on this one ourselves? Then its sound has been heard
//   arena.arms.kick(...)    see arms/rack.js             arena.arms.muzzle(id)   see arms/moves.js
//   arena.arms.sign(action) the action whose key a sign has to name: for somebody without a mouse the second one
// Press: the arm is drawn back at once. Let go before HOLD: the light blow lands `at` ms after the PRESS. Hold on: it glows, clicks, and letting go is the heavy one.
import { ARMS, DUMMY, FIRST, HOLD, KIT, REEL, SWAP, WIND, fan, muzzle, throwAt } from '../shared/arms.js';
import { EXTRA, MSG, RES, TELL } from '../shared/ids.js';
import { KINDS, shotAt, turn } from '../shared/shapes.js';
import { createModels } from './arms/models.js';
import { createMoves } from './arms/moves.js';
import { createRack } from './arms/rack.js';
import { defineSounds } from './arms/sounds.js';

const DEG = Math.PI / 180;
const BUFFER = 260;                       // ms before the arm is free in which a press already counts
const LEAST = 35;                         // ms a swing takes at least after letting go: without them nobody sees it
const SAY_WIND = 50;                      // ms after which the others hear that we draw back: a tap is over by then
const FELT = 800, HEARD = 50;             // ms our own hit counts as shown; metres within which others are heard
const FAR = 70;                           // metres to which one aims
const HELP = { touch: 7, pad: 5, keys: 0 };                    // degrees the aim leans towards somebody, by what one plays with
const ARC = 18;                           // dots of the way a bulb will take
const BARE = { 'arena.strike': 'arena.bare.strike', 'arena.guard': 'arena.bare.guard' };       // the same without a mouse, on the keys that building has for it

export function create(arena) {
  const { app } = arena, { THREE, scene, camera } = app.engine, { h } = app.ui, models = createModels(app), moves = createMoves(arena, models), rack = createRack(arena, models);
  defineSounds(app);

  const mine = { arm: null, guard: null };                    // what we do before the server has said so
  const next = {}, felt = new Map();
  let draw = null, blow = null, queued = 0, reel = 0, combo = 0, comboAt = 0, shieldKey = false, alone = false, armSaid = 0, wasBout = null;

  const ready = () => { const me = arena.me(); return !!me.bout && me.state === 'up' && app.store.get('mode') === 'play' && app.player.mode !== 'seat'; };
  const kit = () => { const k = arena.me().view?.extra?.[KIT]; return Array.isArray(k) ? k : [FIRST.melee, FIRST.shot, FIRST.shield]; };
  const inHand = () => ARMS[mine.arm ?? arena.me().arm] ?? ARMS[FIRST.melee];
  const send = (msg, d) => app.net.request(msg, d);

  // ── who stands in front ─────────────────────────────────────────────────
  function targets() {
    const out = [...arena.targets()], { bout } = arena.me();
    if (bout) for (const e of app.ents.all(DUMMY.ent)) if (e.state.b === bout && e.state.act?.n !== 'fall') out.push({ id: e.id, kind: 'dummy', x: e.x, y: e.y, z: e.z, r: DUMMY.r, h: DUMMY.h });
    return out;
  }
  function open(x, y, z, t) {
    const from = [x, y + 1.3, z], d = [t.x - x, t.y + t.h * 0.6 - from[1], t.z - z], l = Math.hypot(...d);
    const hit = l > 0.5 && app.physics.ray(from, d, l, { solid: true, players: false });
    return !hit || hit.t > l - t.r - 0.45;
  }
  /** What a blow meets, the nearest first. */
  function inFront(b) {
    const { x, y, z, yaw } = app.player, out = [];
    for (const t of targets()) {
      const dx = t.x - x, dz = t.z - z, d = Math.hypot(dx, dz);
      if (d - t.r > b.reach || t.y - y > 2.6 || y - t.y > t.h + 0.6 || (d > t.r + 0.6 && Math.abs(turn(yaw, Math.atan2(-dx, -dz))) > b.wide * DEG + Math.asin(Math.min(1, t.r / d))) || !open(x, y, z, t)) continue;
      out.push([d, t]);
    }
    return out.sort((a, c) => a[0] - c[0]).slice(0, b.most).map(e => e[1]);
  }

  // ── where a shot goes ───────────────────────────────────────────────────
  const eye = new THREE.Vector3(), way = new THREE.Vector3();
  /** The point under the middle of the picture. With a finger or a stick it leans towards somebody who is nearly there. */
  function aim() {
    const { player } = app, me = player.eye();
    camera.getWorldPosition(eye); camera.getWorldDirection(way);
    // Nothing between the camera and us counts: the look begins beside our own head
    const skip = Math.max(0, (me[0] - eye.x) * way.x + (me[1] - eye.y) * way.y + (me[2] - eye.z) * way.z), from = [eye.x + way.x * skip, eye.y + way.y * skip, eye.z + way.z * skip], d = [way.x, way.y, way.z];
    let far = app.physics.ray(from, d, FAR, { solid: true })?.t ?? FAR, lean = Math.cos((HELP[app.input.device] ?? 0) * DEG), on = null;
    for (const t of targets()) {
      const cx = t.x - from[0], cy = t.y + t.h * 0.55 - from[1], cz = t.z - from[2], along = cx * d[0] + cy * d[1] + cz * d[2], l = Math.hypot(cx, cy, cz);
      if (along < 0.5 || along > far + 1) continue;
      const side = Math.hypot(cx - d[0] * along, cz - d[2] * along), up = Math.abs(cy - d[1] * along);
      if (side < t.r + 0.1 && up < t.h / 2) { far = Math.min(far, Math.max(0.6, along - t.r)); lean = 1; on = null; } else if (along / l > lean) { lean = along / l; on = [t.x, t.y + t.h * 0.55, t.z]; }
    }
    return on ?? [from[0] + d[0] * far, from[1] + d[1] * far, from[2] + d[2] * far];
  }
  function throwing(b) {
    const { x, y, z, yaw } = app.player, from = muzzle(x, y, z, yaw), def = KINDS[b.shot];
    return { from, dir: throwAt(from, aim(), def.speed * (b.power ?? 1), def.gravity) };
  }

  // ── one blow ────────────────────────────────────────────────────────────
  function begin() {
    if (!ready() || draw || blow) return;
    draw = { arm: inHand().id, t0: performance.now(), said: false, full: false };
    moves.wind(arena.me().id, true);
    if (mine.guard) lower();
  }
  function cancel() {
    if (draw?.said) send(WIND.ask, { on: false }).catch(() => {});
    if (draw) moves.wind(arena.me().id, false);
    draw = null; queued = 0;
  }
  function press() {
    const now = performance.now(), free = Math.max(next[inHand().id] ?? 0, reel);
    if (now >= free && !blow) { begin(); return; }
    if (free - now <= BUFFER) queued = 1; else app.audio.play('arena:arm-wait');
  }
  function release() {
    if (queued) { queued = 2; return; }
    if (draw) strike(performance.now() - draw.t0 >= HOLD ? 'heavy' : 'light');
  }
  function strike(how) {
    const now = performance.now(), arm = ARMS[draw.arm], b = arm[how], left = how === 'heavy' ? b.at : Math.max(LEAST, b.at - (now - draw.t0)), id = arena.me().id;
    let n = 1;
    if (how === 'light' && b.combo) { combo = now - comboAt <= b.combo.within && combo < b.combo.of ? combo + 1 : 1; comboAt = now + left; n = combo; }
    draw = null;
    blow = { arm, how, b, n, at: now + left };
    next[arm.id] = now + left + b.wait;
    moves.swing(id, arm.id, how, n, left);
    if (arm.kind === 'melee') app.audio.play(how === 'heavy' ? 'arena:arm-heavy' : `arena:arm-${arm.id}`, { rate: n === 3 ? 0.86 : 1 });
  }
  function land() {
    const { arm, how, b, n } = blow, { player } = app;
    blow = null;
    if (!ready()) return;
    const data = { arm: arm.id, how, dir: player.look(), seen: arena.seen(), hits: [] };
    if (arm.kind === 'shot') {
      const { from, dir } = throwing(b);
      data.dir = dir;
      for (const d of fan(dir, b)) arena.shots?.fire?.({ kind: b.shot, from, dir: d, power: b.power });
      app.audio.play(b.count ? 'arena:arm-fan' : `arena:arm-${arm.id}`);
      if (!arena.calm()) app.camera.shake(how === 'heavy' ? 0.12 : 0.04, 90);
      app.input.rumble(how === 'heavy' ? 0.35 : 0.08, 0.25, 70);
    } else {
      const met = inFront(b);
      data.hits = met.map(t => t.id);
      if (met.length) feel(met, how === 'heavy' || n === 3, COLORS[arm.id]);
    }
    send(MSG.act, data).catch(err => { if (/hand/.test(err.message)) mine.arm = null; });
  }
  const COLORS = { lever: '#ff6a5c', board: '#ffc873', plunger: '#ffe2a0' };
  /** Our own hit, before the server knows of it. Should it disagree, no number follows, and that is all. */
  function feel(met, hard, color) {
    const { x, y, z } = app.player, now = performance.now(), me = arena.me().id;
    for (const t of met.slice(0, 4)) {
      const dx = t.x - x, dz = t.z - z, d = Math.hypot(dx, dz) || 1, k = Math.max(0, d - t.r) / d;
      felt.set(t.id, now);
      app.fx.burst('hit', [x + dx * k, Math.min(t.y + t.h * 0.75, Math.max(t.y + 0.3, y + 1.15)), z + dz * k], { color, dir: [dx / d, 0.3, dz / d], scale: hard ? 1.25 : 0.8 });
      rack.kick(t.id, dx, dz, hard ? 6 : 3.2);
    }
    app.audio.play(hard ? 'arena:arm-hit-heavy' : 'arena:arm-hit');
    moves.stall(me, hard ? 75 : 40);
    if (!arena.calm()) app.camera.shake(hard ? 0.2 : 0.07, hard ? 150 : 90);
    app.input.rumble(hard ? 0.6 : 0.2, hard ? 0.5 : 0.35, hard ? 120 : 60);
  }

  // ── shield and swap ─────────────────────────────────────────────────────
  function raise() {
    if (!ready() || mine.guard || blow || performance.now() < reel) return;
    cancel();
    mine.guard = true;
    app.audio.play('arena:arm-shield-up');
    app.player.tune('arena.guard', { speed: ARMS[kit()[2]]?.slow ?? 0.6 });
    send(MSG.guard, { on: true }).catch(() => {});
  }
  function lower() {
    if (!mine.guard) return;
    mine.guard = false;
    app.player.tune('arena.guard', null);
    send(MSG.guard, { on: false }).catch(() => {});
  }
  function take(arm) {
    const old = inHand().id, now = performance.now();
    if (!ready() || arm === old || !ARMS[arm] || blow) return;
    cancel();
    mine.arm = arm; armSaid = now;
    next[arm] = Math.max(next[arm] ?? 0, now + SWAP + 20);
    combo = 0;
    app.audio.play('arena:arm-swap');
    send(MSG.arm, { arm }).catch(err => { mine.arm = null; app.ui.toast(err.message, { kind: 'warn' }); });
  }
  const other = () => { const [melee, shot] = kit(); return inHand().kind === 'shot' ? melee : shot; };

  const act = (id, d, on) => app.input.action(id, { group: 'Fighting', when: ready, priority: 10, ...d }, on);
  const hand = keys => ({ down: () => { alone = keys; press(); }, up: release }), arm = keys => ({ down: () => { alone = keys; shieldKey = true; raise(); }, up: () => { shieldKey = false; lower(); } });
  act('arena.strike', { label: 'Strike', keys: ['Mouse0'], pad: 'RT', touch: { label: 'Strike', order: 1 } }, hand(false));
  act('arena.guard', { label: 'Shield', keys: ['Mouse2'], pad: 'LT', touch: { label: 'Shield', order: 2 } }, arm(false));
  act('arena.bare.strike', { label: 'Strike without a mouse', keys: ['BracketLeft'] }, hand(true));
  act('arena.bare.guard', { label: 'Shield without a mouse', keys: ['BracketRight'] }, arm(true));
  /** Until a mouse has moved there may be none. After that, whatever struck last decides. */
  const sign = id => (BARE[id] && app.input.device === 'keys' && (alone || !app.input.mouse) ? BARE[id] : id);
  act('arena.swap', { label: 'Swap arms', keys: ['KeyQ'], pad: 'Y', touch: { label: 'Swap', order: 3 } }, { down: () => take(other()) });
  act('arena.first', { label: 'Take the arm to strike with', keys: ['Digit1'] }, { down: () => take(kit()[0]) });
  act('arena.second', { label: 'Take the arm to throw with', keys: ['Digit2'] }, { down: () => take(kit()[1]) });

  // ── what the others do ──────────────────────────────────────────────────
  const near = p => p && Math.hypot(p.x - app.player.x, p.y - app.player.y, p.z - app.player.z) < HEARD;
  app.net.on(TELL.acted, ({ by, arm, how, n }) => {
    const p = app.players.get(by);
    if (!ARMS[arm] || !near(p)) return;
    moves.swing(by, arm, how, n || 1);
    app.audio.play(arm === 'slinger' && how === 'heavy' ? 'arena:arm-fan' : how === 'heavy' && ARMS[arm].kind === 'melee' ? 'arena:arm-heavy' : `arena:arm-${arm}`, { at: [p.x, p.y + 1.2, p.z] });
  });
  app.net.on(WIND.tell, ({ by, on }) => moves.wind(by, on));
  app.net.on(TELL.hurt, d => {
    if (d.res !== RES.parry) return;
    const me = arena.me().id;
    moves.turn(d.to);
    if (d.to === me) { for (const id of Object.keys(next)) next[id] = 0; app.fx.label('Turned back!', [app.player.x, app.player.y + 2.1, app.player.z], { size: 0.34, color: '#ffd27a' }); }
    if (d.by === me && inHand().kind === 'melee') { reel = performance.now() + REEL; cancel(); app.fx.label('Turned back', [d.at[0], d.at[1] + 0.5, d.at[2]], { size: 0.32, color: '#ffd27a' }); }
  });

  // ── on the screen ───────────────────────────────────────────────────────
  const dot = h('div.arena-arm-dot', { 'aria-hidden': 'true' }), slots = [];
  app.ui.root.append(dot);
  const words = [['arena.first', 'Strike'], ['arena.second', 'Throw'], ['arena.guard', 'Shield']], bar = h('div.arena-arm-bar', { 'aria-label': 'Your arms' });
  for (const [action, word] of words) {
    const pic = h('span.arena-arm-pic'), key = h('kbd'), el = h('div.arena-arm-slot', { title: word }, pic, key, h('i.arena-arm-wait'));
    slots.push({ el, pic, key, action, id: null, glyph: '', wait: -1 });
    bar.append(el);
  }
  const hud = app.ui.hud({ id: 'arena.arms', slot: 'bottom-right', order: 10, mount(el) { el.append(bar); } });
  hud.show(false);
  let shown = false;
  function screen(now, on) {
    if (on !== shown) { shown = on; hud.show(on); }
    const arm = on ? inHand() : null, aims = arm?.kind === 'shot' && ready();
    dot.classList.toggle('is-on', !!aims);
    if (!on) return;
    const carried = kit(), full = !!draw?.full;
    slots.forEach((s, i) => {
      const id = carried[i];
      if (id !== s.id && ARMS[id]) { s.id = id; s.pic.replaceChildren(rack.picture(id, 64, 42)); s.el.title = ARMS[id].title; }
      // The arm one does not hold shows the key that brings it; the one in the hand shows what it does
      const glyph = app.input.glyph(i === 2 ? sign(s.action) : id === arm.id ? sign('arena.strike') : app.input.device === 'keys' ? s.action : 'arena.swap');
      if (glyph !== s.glyph) s.key.textContent = s.glyph = glyph;
      const active = i === 2 ? !!mine.guard : id === arm.id, left = i === 2 ? 0 : Math.max(0, Math.min(1, ((next[id] ?? 0) - now) / ARMS[id].light.wait)), wait = Math.round(left * 40) / 40;
      s.el.classList.toggle('is-on', active); s.el.classList.toggle('is-full', full && active && i < 2);
      if (wait !== s.wait) { s.wait = wait; s.el.style.setProperty('--wait', wait); }
    });
  }

  // The way of a bulb while it is drawn back: small lamps along the arc
  const lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, opacity: 0.85, depthWrite: false, fog: false }), ARC), m = new THREE.Matrix4(), p = [0, 0, 0];
  lamps.frustumCulled = false; lamps.visible = false;
  scene.add(lamps);
  function arc(now) {
    const def = draw && ARMS[draw.arm], on = def?.light.shot === 'bulb' && now - draw.t0 > 140;
    lamps.visible = on;
    if (!on) return;
    const b = now - draw.t0 >= HOLD ? def.heavy : def.light, { from, dir } = throwing(b), v = KINDS.bulb.speed * (b.power ?? 1), s = { kind: 'bulb', x: from[0], y: from[1], z: from[2], dx: dir[0] * v, dy: dir[1] * v, dz: dir[2] * v, at: 0 }, end = aim(), flat = Math.hypot(dir[0], dir[2]) * v, time = Math.min(3000, Math.hypot(end[0] - from[0], end[2] - from[2]) / Math.max(0.5, flat) * 1000);
    for (let i = 0; i < ARC; i++) { shotAt(s, time * (i + 1.5) / (ARC + 0.5), p); const k = i === ARC - 1 ? 2.4 : 0.7 + 0.5 * i / ARC; lamps.setMatrixAt(i, m.makeScale(k, k, k).setPosition(p[0], p[1], p[2])); }
    lamps.instanceMatrix.needsUpdate = true;
  }

  function teach() {
    const shell = app.tryUse('shell'), still = () => arena.me().state === 'up';                    // whoever lies there has other worries
    if (!still()) return;
    shell?.hint?.('arena.arms.strike', `[[${sign('arena.strike')}]] to hit. Hold it for a heavy blow.`, { once: true, still });
    shell?.hint?.('arena.arms.guard', `[[${sign('arena.guard')}]] stops what comes from the front.`, { once: true, still });
    shell?.hint?.('arena.arms.swap', '[[arena.swap]] to throw instead.', { once: true, still: () => still() && inHand().kind === 'melee' });       // with the thrower in the hand the same key does the opposite
  }

  // Before the avatars and the arms are moved in this frame (395)
  app.engine.onUpdate(() => {
    const now = performance.now(), me = arena.me(), on = ready();
    if (me.bout !== wasBout) { wasBout = me.bout; if (me.bout) teach(); else { cancel(); lower(); blow = null; mine.arm = null; } }
    if (!on) { if (draw) cancel(); if (mine.guard) lower(); blow = null; queued = 0; } else {
      if (mine.arm && (me.arm === mine.arm || now - armSaid > 1500)) mine.arm = null;
      if (blow && now >= blow.at) land();
      if (queued && !blow && now >= Math.max(next[inHand().id] ?? 0, reel)) { const tap = queued === 2; queued = 0; begin(); if (tap && draw) strike('light'); }
      if (draw && !draw.said && now - draw.t0 >= SAY_WIND) { draw.said = true; send(WIND.ask, { on: true }).catch(() => {}); }
      if (draw && !draw.full && now - draw.t0 >= HOLD) { draw.full = true; app.audio.play('arena:arm-full'); app.input.rumble(0.15, 0.4, 50); }
      // The key of the shield is still held after a blow: up again
      if (shieldKey && !mine.guard && !draw && !blow && !queued && now >= (next[inHand().id] ?? 0) - 120) raise();
    }
    moves.mine(me.bout ? mine : null);
  }, 390);
  app.engine.onUpdate(() => { const now = performance.now(); screen(now, !!arena.me().bout && arena.me().state === 'up'); arc(now); }, 615);
  app.bus.on('world:leave', () => { draw = blow = null; queued = 0; shieldKey = false; mine.arm = mine.guard = null; felt.clear(); app.player.tune('arena.guard', null); });

  return { api: { ready, felt: id => performance.now() - (felt.get(id) ?? -Infinity) < FELT, kick: rack.kick, muzzle: moves.muzzle, targets, sign } };
}
