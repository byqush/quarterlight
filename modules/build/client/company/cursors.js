// What friends are building at: a frame on the cell they look at, the box they are drawing, their name and their tool.
// And the other way round: what I point at goes out at most ten times a second, only when it changed and only when somebody is there to see it.
import { ORDER } from '../../../../shared/constants.js';
import { OP } from '../../shared/ids.js';
import { FRAME_MAX, decodeCursor, encodeCursor } from '../../shared/cursor.js';

const SEND_MS = 100;
const STAY = 3, FADE = 0.7;               // seconds a cursor stands after the last news, and how long it takes to go
const EASE = 16;                          // how quickly a frame follows: most of the way in a tenth of a second
const MOST = 14;                          // friends shown at once, the nearest first come first served
const REACH = 90;                         // metres
const FLAT = 0.07;                        // half the thickness of the mark on a face
const ASIDE = 70, TOP = 34, BOTTOM = 0.74;   // the name stays in this part of the window: px, px, share of the height

/** A colour somebody chose for a dark room can be very dark: a frame of light needs some light. */
function lit(THREE, hex) {
  const c = new THREE.Color(hex), hsl = c.getHSL({ h: 0, s: 0, l: 0 });
  return `#${(hsl.l < 0.55 ? c.setHSL(hsl.h, hsl.s, 0.55) : c).getHexString()}`;
}

export function createCursors(app, core) {
  const { h, icon } = app.ui, { THREE, camera } = app.engine, { frames, aim } = core, views = new Map(), at = new THREE.Vector3(), opts = { color: '#ffffff', fill: false, width: 1, exact: true };
  const layer = h('div.build-co-names', { 'aria-hidden': 'true' });
  let drew = false;
  app.ui.root.append(layer);
  app.bus.on('ui:hidden', ({ hidden }) => layer.classList.toggle('is-away', hidden));

  // ── mine goes out ─────────────────────────────────────────────────────
  const out = new Uint8Array(FRAME_MAX), last = new Uint8Array(FRAME_MAX), mine = { tool: '', cell: null, normal: null, work: null, selection: null };
  let lastLength = 0, sentAt = 0;
  const alone = () => app.players.all().length < 2;
  const forget = () => { lastLength = 0; };

  function put(n) {
    last.set(out);
    lastLength = n;
    sentAt = performance.now();
    app.net.sendBinary(out.slice(0, n));
  }
  function tell() {
    const now = performance.now();
    if (now - sentAt < SEND_MS || !app.voxels.world || alone()) return;
    mine.tool = core.tool()?.id ?? '';
    mine.cell = aim.kind === 'none' || !app.voxels.world.inside(...aim.cell) ? null : aim.cell;
    mine.normal = aim.normal;
    mine.work = core.work;
    mine.selection = core.selection;
    const n = encodeCursor(mine, out);
    let same = n === lastLength;
    for (let i = 0; same && i < n; i++) same = out[i] === last[i];
    if (!same) put(n);
  }
  /** Building is over: one empty frame takes everything away at once on the other screens. */
  function goodbye() {
    if (lastLength && app.voxels.world && !alone()) put(encodeCursor({}, out));
    forget();
  }
  app.bus.on('build:mode', ({ active }) => { if (!active) goodbye(); });
  app.bus.on('player:join', forget);                                       // whoever comes in sees at once what is going on

  // ── theirs comes in ───────────────────────────────────────────────────
  function open(p) {
    const name = h('b'), sign = h('span'), el = h('div.build-co-name', { hidden: true }, sign, name);
    layer.append(el);
    const v = { id: `company:${p.netId}`, netId: p.netId, el, name, sign, icons: '', color: '', raw: '', fresh: true, lo: [0, 0, 0], hi: [0, 0, 0], boxLo: [0, 0, 0], boxHi: [0, 0, 0], aim: null, box: null, hadAim: false, hadBox: false, age: 0, shown: false, x: NaN, y: NaN, fade: 1, cell: { min: null, max: null }, frame: { min: null, max: null } };
    v.cell.min = v.lo; v.cell.max = v.hi; v.frame.min = v.boxLo; v.frame.max = v.boxHi;
    views.set(p.netId, v);
    return v;
  }
  function close(v) {
    frames.set(`${v.id}:aim`, null); frames.set(`${v.id}:box`, null);
    v.el.remove();
    views.delete(v.netId);
    drew = true;                                                            // one more look, so that the frame really goes
  }

  app.net.binary(OP.CURSOR, bytes => {
    const { world } = app.voxels, c = world && decodeCursor(bytes, world.size), p = c && app.players.byNet(c.netId);
    if (!p || p.me) return;
    let v = views.get(c.netId);
    if (!c.cell && !c.box) { if (v) v.age = Math.max(v.age, STAY); return; }
    if (!v) { if (views.size >= MOST || p.distance > REACH) return; v = open(p); }
    if (v.age >= STAY) v.fresh = true;
    v.age = 0;
    v.aim = c.cell && { lo: c.cell.map((q, i) => face(q, c.normal[i])[0]), hi: c.cell.map((q, i) => face(q, c.normal[i])[1]) };
    v.box = c.box && { lo: c.box.min.map(q => q), hi: c.box.max.map(q => q + 1) };
    if (v.raw !== p.color) { v.raw = p.color; v.color = lit(THREE, p.color); v.el.style.setProperty('--who', v.color); }
    if (v.name.textContent !== p.name) v.name.textContent = p.name;
    const tool = core.tools().find(t => t.id === c.tool), sign = tool?.icon ?? 'hammer';
    if (v.icons !== sign) { v.icons = sign; v.sign.replaceChildren(icon(sign)); }
  });
  /** The face somebody looks at is a flat square, as it is on their own screen. Lowest and highest metre along one axis. */
  const face = (cell, n) => (n > 0 ? [cell + 1 - FLAT, cell + 1 + FLAT] : n < 0 ? [cell - FLAT, cell + FLAT] : [cell, cell + 1]);

  const leave = netId => { const v = views.get(netId); if (v) close(v); };
  app.bus.on('player:leave', ({ player }) => leave(player.netId));
  app.bus.on('world:leave', () => { for (const v of [...views.values()]) close(v); forget(); });

  function glide(now, goal, k) { for (let i = 0; i < 3; i++) now[i] += (goal[i] - now[i]) * k; }

  function sign(v) {
    const lo = v.hadAim ? v.lo : v.boxLo, hi = v.hadAim ? v.hi : v.boxHi;
    at.set((lo[0] + hi[0]) / 2, hi[1] + 0.12, (lo[2] + hi[2]) / 2).project(camera);
    const on = at.z < 1 && Math.abs(at.x) < 1.05 && Math.abs(at.y) < 1.15;
    if (on !== v.shown) { v.shown = on; v.el.hidden = !on; }
    if (!on) return;
    const x = Math.round(Math.min(innerWidth - ASIDE, Math.max(ASIDE, (at.x + 1) * innerWidth / 2))), y = Math.round(Math.min(innerHeight * BOTTOM, Math.max(TOP, (1 - at.y) * innerHeight / 2)));
    if (x !== v.x || y !== v.y) { v.x = x; v.y = y; v.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`; }
  }

  function draw(dt) {
    for (const v of views.values()) {
      v.age += dt;
      const fade = v.age < STAY ? 1 : 1 - (v.age - STAY) / FADE;
      if (fade <= 0) { close(v); continue; }
      const k = v.fresh ? 1 : 1 - Math.exp(-dt * EASE);
      if (v.aim) { glide(v.lo, v.aim.lo, v.hadAim ? k : 1); glide(v.hi, v.aim.hi, v.hadAim ? k : 1); }
      if (v.box) { glide(v.boxLo, v.box.lo, v.hadBox ? k : 1); glide(v.boxHi, v.box.hi, v.hadBox ? k : 1); }
      v.hadAim = v.aim !== null; v.hadBox = v.box !== null; v.fresh = false;
      opts.color = v.color;
      opts.width = 1.35 * fade; opts.fill = fade > 0.5;
      frames.set(`${v.id}:aim`, v.aim ? v.cell : null, opts);
      opts.width = fade; opts.fill = false;
      frames.set(`${v.id}:box`, v.box ? v.frame : null, opts);
      if (fade !== v.fade) { v.fade = fade; v.el.style.opacity = fade.toFixed(2); }
      sign(v);
      drew = true;
    }
  }

  // Just before the build mode draws its frames; and after it, when the crosshair of this picture is known.
  app.engine.onUpdate(dt => {
    if (views.size) draw(dt);
    if (drew && !core.active) { frames.update(); drew = views.size > 0; }   // somebody who only watches sees them too
  }, ORDER.CAMERA + 9);
  app.engine.onUpdate(() => { if (core.active) tell(); }, ORDER.CAMERA + 11);

  return { get views() { return views; } };
}
