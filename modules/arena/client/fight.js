// What a fight feels like for the one who is in it: health, being hurt, lying there, lifting friends, what ended it, and what somebody who watches can do. Owner: W15.1.
//
// arena.fight in the browser:
//   advice(kind, sentence)      the word of advice on the card for a kind of blow (`kind` of fight.hurt or bout.blow). A blow may also bring its own as `word`
//   still()                     a wave, a round or a match is over: takes the arcs away that show where a blow came from
//   next(kind, fn)              what the card offers after a kind of bout: fn({ by, name, kind, bout }) -> { text, label, run? }. run may return a promise; its error is shown
import { CHEER, EXTRA, LIFT_REACH, MSG, STATE, TELL, TIME } from '../shared/ids.js';
import { PLACE } from '../shared/plan.js';
import { createHud } from './fight/hud.js';
import { createFeel } from './fight/feel.js';
import { createOut } from './fight/out.js';

const TICKS = 8;                          // clicks one hears while the ring fills
const FAR = 0.8;                          // metres one may move after a tap on the prompt before it counts as letting go
const SURE_MS = 4000;                     // giving up takes two presses within this time while a friend could still come
const CROWD = 46, AIM = Math.cos(0.2);    // metres and angle within which somebody who watches can throw a coin

export function create(arena) {
  const { app } = arena;
  let safeUntil = 0, sure = 0, wasBout = null, wasState = null;

  function drop() {
    const me = arena.me();
    if (me.state !== 'down') return;
    const now = performance.now(), friend = app.players.all().some(p => !p.me && p.extra?.[EXTRA.bout] === me.bout && p.extra[EXTRA.side] === me.side && p.extra[EXTRA.state] === 'up');
    if (friend && now - sure > SURE_MS) { sure = now; hud.sure(SURE_MS); return; }
    sure = 0;
    app.net.request(MSG.drop, {}).catch(err => app.ui.toast(err.message, { kind: 'warn' }));
  }
  app.input.action('arena.drop', { label: 'Lying down: give up', group: 'Fighting', keys: ['KeyR'], pad: 'Y', priority: 20, when: () => arena.me().state === 'down' }, { down: drop });

  const hud = createHud(arena, { drop }), feel = createFeel(arena, hud), out = createOut(arena);

  app.net.on(TELL.bout, ({ id, kind }) => { arena.setKind(id ? kind : null); });
  app.net.on(TELL.hurt, feel.hurt);
  app.net.on(TELL.out, out.show);

  // ── lifting a friend: hold on until the ring is full ────────────────────
  let help = null;                        // { id, name, held, x, z, since, seen, tick }
  /** The nearest friend who lies within reach. */
  function fallen() {
    const me = arena.me();
    if (!me.bout || me.state !== 'up') return null;
    let best = null;
    for (const p of app.players.all()) {
      if (p.me || p.extra?.[EXTRA.bout] !== me.bout || p.extra[EXTRA.side] !== me.side || p.extra[EXTRA.state] !== 'down') continue;
      const lift = p.extra[EXTRA.lift];
      if (p.distance <= LIFT_REACH && (!best || p.distance < best.distance) && (!lift || lift.by === me.id)) best = p;
    }
    return best;
  }
  function begin() {
    const p = fallen();
    if (help) { let_go(); return; }                           // a second tap on the prompt
    if (!p) return;
    const mine = help = { id: p.id, name: p.name, held: app.input.held('interact.use'), x: app.player.x, z: app.player.z, since: performance.now(), seen: false, tick: 0 };
    app.net.request(MSG.lift, { id: p.id, on: true }).catch(err => { if (help === mine) help = null; app.ui.toast(err.message, { kind: 'warn' }); });
  }
  function let_go() {
    if (!help) return;
    const { id } = help;
    help = null;
    app.net.request(MSG.lift, { id, on: false }).catch(() => {});
  }
  function lifting(me, now) {
    if (!help) { hud.showLift(null, 0); return; }
    const p = app.players.get(help.id), state = p?.extra?.[EXTRA.state], lift = p?.extra?.[EXTRA.lift];
    if (state === 'up') { app.ui.toast(`${help.name} stands again.`, { kind: 'good' }); app.input.rumble(0.2, 0.6, 160); help = null; return; }
    if (state !== 'down' || me.state !== 'up') { let_go(); return; }
    const gone = help.held ? !app.input.held('interact.use') : Math.hypot(app.player.x - help.x, app.player.z - help.z) > FAR;
    if (gone || p.distance > LIFT_REACH + 0.8) { let_go(); return; }
    if (lift?.by === me.id) {
      help.seen = true;
      const k = (now - lift.from) / TIME.lift, tick = Math.floor(k * TICKS);
      if (tick > help.tick && tick < TICKS) { help.tick = tick; app.audio.play('arena:fight-tick', { rate: 1 + tick * 0.09 }); }
      hud.showLift(help.name, k);
    } else if (help.seen || performance.now() - help.since > 1500) {              // the server ended it: we were hit, or pushed away
      help = null;
      app.ui.toast('That blow made you let go. Hold on again.', { kind: 'warn' });
    } else hud.showLift(help.name, 0);
  }
  app.interact.add({
    id: 'arena.lift', range: LIFT_REACH + 2, priority: 20,
    at: () => { const p = fallen(); return p ? [p.x, p.y + 0.6, p.z] : null; },
    label: () => (help ? `Lifting ${help.name}` : `Hold to lift ${fallen()?.name ?? 'them'}`),
    enabled: () => !!fallen(), run: begin,
  });

  // ── a coin of the crowd ─────────────────────────────────────────────────
  const spent = new Map();                // user id -> the bout for which our coins are used up
  let aimed = null, aimedAt = 0;
  const inCourt = p => { const [x0, z0, x1, z1] = PLACE.court; return arena.inYard() && p.x >= x0 && p.x <= x1 + 1 && p.z >= z0 && p.z <= z1 + 1; };
  /** Is there a way for a coin? It flies in an arc, so it also gets over the rim of the Pit, and past the posts of a rail. The common check of the prompt knows only the straight line. */
  function open(eye, p) {
    const { world } = app.voxels;
    if (!world) return true;
    for (const high of [1, 6]) {
      const dx = p.x - eye[0], dy = p.y + high - eye[1], dz = p.z - eye[2], d = Math.hypot(dx, dy, dz) || 1, flat = Math.hypot(dx, dz) || 1;
      for (const side of [0, 0.4, -0.4]) if (!world.raycast([eye[0] - dz / flat * side, eye[1], eye[2] + dx / flat * side], [dx / d, dy / d, dz / d], d - 0.9)) return true;
    }
    return false;
  }
  /** In the Ring and the Lot two sides shall be equal: there the server takes no coin (server/rings.js), so nobody is offered to give one. */
  function equal(bout) { const s = app.store.get('state'); return bout === s?.[STATE.ring]?.match?.bout || bout === s?.[STATE.lot]?.match?.bout; }
  /** The fighter in the middle of our view, while we only watch. */
  function watched() {
    const t = performance.now();
    if (t < aimedAt) return aimed;
    aimedAt = t + 120; aimed = null;
    const me = arena.me();
    if (me.bout && me.kind !== 'court') return null;
    const eye = app.engine.camera.position.toArray(), [ex, ey, ez] = eye, [, , , , , , , , bx, by, bz] = app.engine.camera.matrixWorld.elements, lx = -bx, ly = -by, lz = -bz;      // what stands in the middle of the picture, not what the head looks at
    let best = AIM;
    for (const p of app.players.all()) {
      const e = p.extra;
      if (p.me || !e?.[EXTRA.bout] || e[EXTRA.state] !== 'up' || spent.get(p.id) === e[EXTRA.bout] || inCourt(p) || equal(e[EXTRA.bout])) continue;
      const dx = p.x - ex, dy = p.y + 1 - ey, dz = p.z - ez, d = Math.hypot(dx, dy, dz);
      const cos = (dx * lx + dy * ly + dz * lz) / (d || 1);
      if (d < CROWD && cos > best && open(eye, p)) { best = cos; aimed = p; }
    }
    return aimed;
  }
  async function cheer() {
    const p = watched();
    if (!p) return;
    const bout = p.extra?.[EXTRA.bout], eye = app.player.eye();
    try {
      const { left } = await app.net.request(MSG.cheer, { id: p.id });
      if (!left) spent.set(p.id, bout);
      app.fx.beam([eye[0], eye[1] - 0.4, eye[2]], [p.x, p.y + 1.2, p.z], { color: '#ffd27a', ms: 380, width: 0.06 });
      app.audio.play('coin:insert');
    } catch (err) {
      if (/last coin/.test(err.message)) spent.set(p.id, bout);
      app.ui.toast(err.message, { kind: 'warn' });
    }
  }
  app.interact.add({
    id: 'arena.cheer', priority: -1,
    at: () => { if (!watched()) return null; const e = app.player.eye(), l = app.player.look(); return [e[0] + l[0] * 0.9, e[1] + l[1] * 0.9, e[2] + l[2] * 0.9]; },      // right before the eye: open() has looked already
    label: () => `Shield for ${watched()?.name ?? 'the fighter'}, ${CHEER.price} coins`, enabled: () => !!watched(), run: cheer,
  });

  // ── the picture belongs to the fight ────────────────────────────────────
  // Whatever the guide or another part wants to have done next waits, with its mark in the world, until one is out again. The Ring says its own goal.
  // Everybody else can read it from the class arena-fights on #ui, for example to keep an offer or a badge until the hands are free again.
  let quiet = null, fights = false;
  function hush(on) {
    if (on !== fights) app.ui.root.classList.toggle('arena-fights', fights = on);
    if (on === !!quiet) return;
    if (on) quiet = app.tryUse('shell')?.objective?.('Fight', { id: 'arena.fight', priority: 38, sound: null, form: 'dots' }) ?? null;
    else { quiet(); quiet = null; }
  }

  app.bus.on('world:leave', () => { quiet = null; help = null; aimed = null; spent.clear(); safeUntil = 0; wasBout = wasState = null; });
  app.bus.on('net:lost', () => { help = null; });

  app.engine.onUpdate(() => {
    const me = arena.me(), now = arena.now(), { player } = app, down = me.state === 'down';
    if (me.bout !== wasBout || me.state !== wasState) {
      if (me.bout && me.state === 'up') safeUntil = now + TIME.safe;             // just arrived, or on one's feet again
      if (me.bout && !wasBout && (player.mode === 'glide' || player.mode === 'hook')) player.setMode('air');
      if (me.bout !== wasBout || me.state !== 'up') feel.still();
      wasBout = me.bout; wasState = me.state;
    }
    hush(!!me.bout && !!me.kind && me.kind !== 'court');
    if (down !== (player.mode === 'down')) player.setMode(down ? 'down' : 'air');
    lifting(me, now);
    hud.frame(me, now, safeUntil);
    feel.frame(me, now);
  }, 700);
  return { api: { advice: out.advice, next: out.next, still: feel.still } };
}
