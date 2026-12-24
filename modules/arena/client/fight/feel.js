// What a blow feels like: where it came from, the moment the struck one stands still, push, sound and light by what became of it.
import { EXTRA, RES } from '../../shared/ids.js';
import { clang, noise, tone } from '../lib.js';

const STOP_MS = 60, BACK_MS = 70;                             // the struck model stands still, then slides back to where it really is
const ARROW_MS = 1100, ARROWS = 4;
const SEE = 50;                                               // metres within which blows of others are drawn
const COLORS = { hit: '#ff4f7b', down: '#ff4f7b', block: '#6aa8ff', parry: '#ffd27a', safe: '#38d6c4', broken: '#ff7a3d' };

function sounds(app) {
  const add = (name, d, make) => app.audio.define(`arena:fight-${name}`, { bus: 'sfx', volume: 0.7, seconds: 0.6, near: 5, far: 60, priority: 2, ...d, make });
  add('dent', { caption: 'A blow lands on metal', seconds: 0.5 }, (ctx, out, at) => { tone(ctx, out, at, { f: 170, to: 58, gain: 0.6, d: 0.13 }); clang(ctx, out, at, { f: 260 + Math.random() * 60, gain: 0.26, d: 0.28, bright: 0.7 }); noise(ctx, out, at, { f: 1500, gain: 0.35, d: 0.05 }); });
  add('block', { caption: 'A shield holds' }, (ctx, out, at) => { clang(ctx, out, at, { f: 210, gain: 0.45, d: 0.4, bright: 0.5 }); tone(ctx, out, at, { f: 120, to: 70, gain: 0.5, d: 0.16 }); });
  add('parry', { caption: 'A shield throws the blow back', seconds: 1, priority: 3 }, (ctx, out, at) => { clang(ctx, out, at, { f: 640, gain: 0.45, d: 0.85, bright: 1.3 }); tone(ctx, out, at, { f: 420, to: 1260, gain: 0.25, d: 0.22, type: 'triangle' }); noise(ctx, out, at, { f: 5200, to: 2400, gain: 0.3, d: 0.12 }); });
  add('broken', { caption: 'A machine comes apart', seconds: 1.3, priority: 3, volume: 0.8 }, (ctx, out, at) => {
    tone(ctx, out, at, { f: 150, to: 34, gain: 0.8, d: 0.4 }); noise(ctx, out, at, { f: 2200, to: 300, gain: 0.6, d: 0.4, q: 0.6 });
    for (let i = 0; i < 6; i++) clang(ctx, out, at + 0.05 + i * 0.09 + Math.random() * 0.06, { f: 240 + Math.random() * 700, gain: 0.2 * (1 - i * 0.12), d: 0.25 });
  });
  add('safe', { caption: '', seconds: 0.3, volume: 0.4 }, (ctx, out, at) => tone(ctx, out, at, { f: 1500, to: 1900, gain: 0.3, d: 0.14, type: 'triangle' }));
  add('low', { caption: 'Your heart beats', seconds: 0.6, volume: 0.6 }, (ctx, out, at) => { for (const t of [0, 0.2]) tone(ctx, out, at + t, { f: 74, to: 42, gain: t ? 0.5 : 0.8, a: 0.008, d: 0.16 }); });
  add('tick', { caption: '', seconds: 0.2, volume: 0.45 }, (ctx, out, at) => { tone(ctx, out, at, { f: 520, gain: 0.35, d: 0.09, type: 'triangle' }); noise(ctx, out, at, { f: 2600, gain: 0.12, d: 0.02 }); });
}

export function createFeel(arena, { veil }) {
  const { app } = arena, { h } = app.ui, stopped = [];
  sounds(app);

  // ── where it came from ──────────────────────────────────────────────────
  // A wide arc round the middle of the picture. It turns with the view, so it still points at the right place after one has looked round.
  const NS = 'http://www.w3.org/2000/svg', layer = h('div.arena-blows', { 'aria-hidden': 'true' }), arrows = [];
  for (let i = 0; i < ARROWS; i++) {
    const svg = document.createElementNS(NS, 'svg'), arc = document.createElementNS(NS, 'path'), tip = document.createElementNS(NS, 'path');
    svg.setAttribute('viewBox', '-100 -100 200 200');
    arc.setAttribute('d', 'M-40.6 -78.4A88 88 0 0 1 40.6 -78.4L35.5 -68.6A77 77 0 0 0 -35.5 -68.6Z'); tip.setAttribute('d', 'M-11 -88L0 -100L11 -88Z');
    svg.append(arc, tip); svg.style.opacity = 0; layer.append(svg);
    arrows.push({ svg, x: 0, z: 0, round: false, until: 0 });
  }
  app.ui.root.append(layer);
  let next = 0;
  function arrow(from, res) {
    const { x, z } = app.player, a = arrows[next++ % ARROWS];
    a.x = from ? from[0] : x; a.z = from ? from[2] : z; a.until = performance.now() + ARROW_MS;
    a.round = Math.hypot(a.x - x, a.z - z) < 0.5;             // it came from where we stand: no direction, so the whole edge tells it
    a.svg.style.color = COLORS[res] ?? COLORS.hit;
    a.svg.classList.toggle('is-weak', res === RES.block || res === RES.safe || res === RES.parry);
  }
  function turnArrows(now) {
    const { x, z, yaw } = app.player, sin = Math.sin(yaw), cos = Math.cos(yaw);
    for (const a of arrows) {
      if (!a.until) continue;
      const left = (a.until - now) / ARROW_MS;
      if (left <= 0) { a.until = 0; a.svg.style.opacity = 0; continue; }
      const dx = a.x - x, dz = a.z - z;
      a.svg.style.opacity = a.round ? 0 : Math.min(1, left * 2.2);
      a.svg.style.transform = `rotate(${(Math.atan2(dx * cos - dz * sin, -dx * sin - dz * cos) * 180 / Math.PI).toFixed(1)}deg)`;
    }
  }
  function redden(n) {
    const most = Math.min(0.95, 0.35 + n / 50);
    if (arena.flashes()) veil.animate([{ opacity: most }, { opacity: 0 }], { duration: 380, easing: 'ease-out', pseudoElement: '::after' });
    else veil.animate([{ opacity: 0 }, { opacity: most * 0.4, offset: 0.4 }, { opacity: 0 }], { duration: 900, pseudoElement: '::after' });
  }

  // ── standing still for a moment ─────────────────────────────────────────
  // Only the drawn model stops. What has been added to its place is taken away again before anybody moves it in the next frame.
  function stop(id, dir, ms) {
    const t = arena.find(id), object = t?.player ? t.thing.avatar?.object : t?.thing.object;
    if (!object?.isObject3D || !object.parent) return;
    let s = stopped.find(e => e.object === object);
    if (!s) stopped.push(s = { object, x: 0, y: 0, z: 0, ox: 0, oy: 0, oz: 0, dx: 0, dz: 0, at: 0, ms: 0 });
    s.x = object.position.x - s.ox; s.y = object.position.y - s.oy; s.z = object.position.z - s.oz;
    s.dx = dir[0]; s.dz = dir[2]; s.at = performance.now(); s.ms = ms;
  }
  app.engine.onUpdate(() => { for (let i = 0; i < stopped.length; i++) { const s = stopped[i], p = s.object.position; p.x -= s.ox; p.y -= s.oy; p.z -= s.oz; s.ox = s.oy = s.oz = 0; } }, 90);
  app.engine.onUpdate(() => {
    const now = performance.now(), shake = arena.calm() ? 0 : 0.05;
    for (let i = stopped.length - 1; i >= 0; i--) {
      const s = stopped[i], p = s.object.position, t = now - s.at, k = t < s.ms ? 1 : 1 - (t - s.ms) / BACK_MS;
      if (k <= 0 || !s.object.parent || Math.abs(p.x - s.x) + Math.abs(p.z - s.z) > 3) { stopped.splice(i, 1); continue; }
      const sway = t < s.ms ? Math.sin(t * 0.32) * shake : 0;
      s.ox = (s.x - p.x) * k + s.dx * sway; s.oy = (s.y - p.y) * k; s.oz = (s.z - p.z) * k + s.dz * sway;
      p.x += s.ox; p.y += s.oy; p.z += s.oz;
    }
  }, 690);

  // ── one blow ────────────────────────────────────────────────────────────
  const dir = [0, 0, 0], over = [0, 0, 0], burst = { color: '', dir, scale: 1 }, sound = { at: null, rate: 1 };
  function away(d) {
    if (!d.from) { dir[0] = 0; dir[1] = 1; dir[2] = 0; return; }
    const x = d.at[0] - d.from[0], z = d.at[2] - d.from[2], l = Math.hypot(x, z) || 1;
    dir[0] = x / l; dir[1] = 0.45; dir[2] = z / l;
  }
  function light(name, at, color, scale = 1) { burst.color = color; burst.scale = scale; app.fx.burst(name, at, burst); }

  function hurt(d) {
    const me = arena.me(), toMe = d.to === me.id, byMe = !!d.by && d.by === me.id, { x, y, z } = app.player;
    if (!toMe && !byMe && Math.hypot(d.at[0] - x, d.at[1] - y, d.at[2] - z) > SEE) return;
    const { res, at, n } = d, metal = !arena.find(d.to)?.player && !toMe;
    away(d);
    const told = byMe && res === RES.hit && !!arena.arms?.felt?.(d.to);                    // our own arm has shown, sounded and shaken this one already, before the server knew: only the number is news
    sound.at = toMe ? undefined : at; sound.rate = 1.08 - Math.min(0.25, n / 200);        // a heavy blow is a deep one
    const name = res === RES.block ? 'arena:fight-block' : res === RES.parry ? 'arena:fight-parry' : res === RES.safe ? 'arena:fight-safe' : res === RES.broken ? 'arena:fight-broken' : res === RES.down ? 'fight:down' : toMe ? 'fight:hurt' : metal ? 'arena:fight-dent' : 'fight:hit';
    if (!told) app.audio.play(name, sound);

    if (told) { /* seen */ } else if (res === RES.hit) { if (metal) light('sparks', at, '#ffb648'); else light('hit', at, COLORS.hit); }
    else if (res === RES.block) light('sparks', at, COLORS.block);
    else if (res === RES.parry) { light('sparks', at, COLORS.parry, 1.5); light('shock', at, COLORS.parry); }
    else if (res === RES.broken) { light('sparks', at, '#ffb648', 1.6); light('smoke', at, '#5a5566', 0.7); }
    else if (res === RES.down) { light('hit', at, COLORS.down, 1.4); light('embers', at, COLORS.hit, 1.4); }
    else light('sparkle', at, COLORS.safe);
    if (n || res === RES.parry) stop(d.to, dir, res === RES.parry ? STOP_MS * 1.5 : STOP_MS);

    if (toMe) {
      if (res !== RES.safe) { arrow(d.from, res); if (n) redden(n); }
      if (!arena.calm()) app.camera.shake(res === RES.parry ? 0.12 : Math.min(0.6, 0.12 + n / 70), 180);
      app.input.rumble(Math.min(1, 0.25 + n / 45), 0.3, 140);
    } else if (byMe) {
      over[0] = at[0]; over[1] = at[1] + 0.55; over[2] = at[2];
      if (n) app.fx.label(String(n), over, { size: res === RES.broken || n >= 35 ? 0.48 : 0.34, color: res === RES.block ? COLORS.block : res === RES.broken ? COLORS.parry : '#f5ecdd' });
      else if (res === RES.safe) app.fx.label('Safe', over, { size: 0.3, color: COLORS.safe });
      if (told) return;
      if (n && !arena.calm()) app.camera.shake(res === RES.broken ? 0.16 : 0.07, 90);
      app.input.rumble(0.1, 0.35, 60);
    }
  }

  // ── what becomes of the others: a light that goes out, a friend who stands again, coins of the crowd ──
  const known = new Map();                                    // user id -> { state, shield, x, y, z }
  function watch() {
    for (const p of app.players.all()) {
      const e = p.extra, state = e?.[EXTRA.state] ?? null, sh = e?.[EXTRA.shield] ?? 0;
      let k = known.get(p.id);
      if (!k) { if (!state) continue; known.set(p.id, k = { state, shield: sh, x: 0, y: 0, z: 0 }); }
      if (state === 'up' && k.state === 'down') { app.fx.burst('heal', [p.x, p.y + 0.6, p.z]); app.audio.play('fight:respawn', { at: [p.x, p.y + 1, p.z], volume: 0.7 }); }
      else if (!state && k.state === 'down') { light('warp', [k.x, k.y + 0.5, k.z], '#ff7a3d'); app.audio.play('tape:click', { at: [k.x, k.y + 0.5, k.z] }); }
      if (state && sh > k.shield + 4) { app.fx.burst('coin', [p.x, p.y + 1.9, p.z]); app.audio.play('fight:shield', { at: [p.x, p.y + 1, p.z] }); }
      if (!state) { known.delete(p.id); continue; }
      k.state = state; k.shield = sh; k.x = p.x; k.y = p.y; k.z = p.z;
    }
    if (known.size) for (const id of known.keys()) if (!app.players.get(id)) known.delete(id);
  }
  /** What was struck a moment ago is over: nobody has to look for the one who did it. */
  function still() { for (const a of arrows) if (a.until) { a.until = 0; a.svg.style.opacity = 0; } }
  app.bus.on('world:leave', () => { known.clear(); stopped.length = 0; still(); });

  let beat = 0, look = 0;
  return {
    hurt, still,
    frame(me, now) {
      const t = performance.now();
      turnArrows(t);
      if (t >= look) { look = t + 100; watch(); }
      if (me.bout && me.state === 'up' && me.hp <= 30) { if (t >= beat) { beat = t + 950 + me.hp * 14; app.audio.play('arena:fight-low'); } } else beat = 0;
      void now;
    },
  };
}
