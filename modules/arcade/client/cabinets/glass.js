// What the glasses of all the machines around show, except the one somebody plays on: idle machines play by themselves, and where somebody plays, that run is
// played again a quarter of a second late. At most four of them move, twelve pictures a second, never more than one picture in a frame. The others stand still.
import { gameOf } from '../../shared/games/index.js';
import { HZ } from '../../shared/sim.js';
import { Tape } from '../../shared/tape.js';
import { MSG, STATE } from '../../shared/ids.js';
import { C, box, glow, text } from '../paint.js';
import { show as draw, sound } from '../games.js';
import { points } from '../lib.js';
import { PX } from './model.js';

const MOVING = 4, EVERY = 1000 / 12, CHOOSE_MS = 400;
const NEAR = 26, WATCH = 20, HEAR = 11;              // metres: idle machines move, runs are played again, and can be heard
const LATE = 15;                                     // frames a run is shown behind what is known of it
const CATCH_MS = 2;                                  // per frame, to wind a tape somebody joins late
const SHY = 0.85;                                    // an idle machine stops playing before it reaches Ida's line: that one is for people
const REST_MS = 5200, CARD_MS = 3600;                // the last picture of a run, and the card between two runs of an idle machine

export function createGlasses(arcade) {
  const { app } = arcade, { engine } = app, recs = new Map(), queue = [];
  let moving = [], chosenAt = 0, own = null, shared = null, soundNear = null;

  /** A game that cannot be painted leaves a dark glass and one line in the log, not a broken machine. */
  const broken = new Set();
  function show(g, id, s, view) {
    if (broken.has(id)) return;
    try { draw(g, id, s, view); } catch (err) { broken.add(id); g.restore(); app.log.error(`The game "${id}" cannot be painted`, err); }
  }

  const stateOf = id => app.store.get('state')?.[STATE.cabinet(id)] ?? null;
  /** Somebody plays there. While the rules are being read the machine goes on playing by itself, as before. */
  const runs = id => { const st = stateOf(id); return st?.phase === 'play' && !st.waits; };
  const viewOf = (rec, big = false) => ({ t: engine.time, big, side: -1, players: [], calm: arcade.calm(), flashes: arcade.flashes(), fx: rec.fx });

  // ── one glass ───────────────────────────────────────────────────────────
  function attach(view, prop) {
    const a = view.userData.arcade, rec = { id: prop.id, prop, view, a, game: gameOf(a.game), fx: {}, tape: null, held: 0, at: 0, over: 0, live: null, last: null, paint: null, strip: '', dirty: true, d: 0 };
    recs.set(prop.id, rec);
    if (rec.game) { idle(rec); paint(rec); }
    return rec;
  }
  function detach(id, view) { if (recs.get(id)?.view === view) { recs.delete(id); moving = moving.filter(r => r.id !== id); } }

  /** An idle machine begins a run of its own, somewhere in the middle, so that no two show the same. */
  function idle(rec) {
    rec.tape = new Tape(rec.game, Math.floor(Math.random() * 4294967296), { players: 1 });
    rec.held = 0; rec.over = 0; rec.fx = {}; rec.at = performance.now();
    for (let i = 0; i < 90; i++) demo(rec);
  }
  function demo(rec) {
    const { tape } = rec, keys = rec.game.demo(tape.state, 0) | 0;
    if (keys !== rec.held) { rec.held = keys; tape.push(0, tape.frame, keys); }
    tape.step();
  }

  /** The line above the glass: who holds this machine. */
  function strip(rec) {
    const top = app.store.get('state')?.[STATE.tops]?.[rec.game?.id], words = top ? `${top.initials} ${points(top.score)}` : '';
    if (words === rec.strip) return false;
    const { g } = rec.a;
    rec.strip = words;
    g.setTransform(1, 0, 0, 1, 0, PX.h + 2);
    g.fillStyle = '#0a0912'; g.fillRect(0, -2, PX.w, PX.strip + 2);
    g.font = '400 22px VT323'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = top?.ida ? C.bulb : C.teal;
    if (words) g.fillText(words, PX.w / 2, PX.strip / 2 + 1);
    return true;
  }

  function card(g, title, words, color) {
    box(g, 0, 0, 320, 240, '#080a15cc');
    glow(g, 160, 96, 130, color, 0.3);
    let size = 40;
    do text(g, '', 0, 0, { size, font: 'Bungee' }); while (g.measureText(title).width > 290 && (size -= 2) > 16);
    text(g, title, 160, 96, { size, font: 'Bungee', color, align: 'center' });
    text(g, words, 160, 146, { size: 32, color: C.paper, align: 'center' });
  }

  /** show() asks the canvas how large it is, and here the picture is only a part of it. */
  function proxy(rec) {
    if (!rec.small) {
      const canvas = document.createElement('canvas');
      canvas.width = PX.w; canvas.height = PX.h;
      rec.small = canvas.getContext('2d', { alpha: false });
    }
    return rec.small;
  }

  function paint(rec) {
    const t = performance.now(), { g } = rec.a, small = proxy(rec);
    strip(rec);
    if (rec.paint) {
      small.setTransform(PX.w / 320, 0, 0, PX.h / 240, 0, 0);
      small.save();
      try { rec.paint(small, { id: rec.id, game: rec.game?.id ?? '', t: engine.time }); } catch (err) { app.log.error('A light show could not be painted', err); rec.paint = null; }
      small.restore();
    } else if (own?.id === rec.id) show(small, own.game.id, own.state(), own.view);
    else if (rec.live?.tape) {
      const { live } = rec;
      show(small, live.game.id, live.tape.state, { ...viewOf(rec), players: live.players });
      if (live.endAt) { small.save(); card(small, 'GAME OVER', `${live.players[0]?.initials ?? ''} ${points(live.tape.state.score)}`.trim(), live.game.color); small.restore(); }
    } else if (rec.game) {
      show(small, rec.game.id, rec.tape.state, viewOf(rec));
      if (rec.over && t - rec.over > 1200) { small.save(); card(small, rec.game.title, 'NO COIN NEEDED', rec.game.color); small.restore(); }
    } else { small.setTransform(1, 0, 0, 1, 0, 0); small.fillStyle = '#05060d'; small.fillRect(0, 0, PX.w, PX.h); }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(small.canvas, 0, 0);
    rec.a.tex.needsUpdate = true;
    rec.dirty = false;
  }

  // ── a run somebody else plays ───────────────────────────────────────────
  async function follow(rec) {
    const live = rec.live = { run: 0, game: null, tape: null, players: [], upto: 0, frame: 0, endAt: 0, asked: performance.now() };
    let a;
    try { a = await app.net.request(MSG.watch, { id: rec.id }); } catch { a = null; }
    if (rec.live !== live) return;
    const game = a && a.run ? gameOf(a.game) : null;
    if (!game) { rec.live = null; rec.askAgain = performance.now() + 1500; return; }
    const tape = new Tape(game, a.seed, a.opts);
    for (const [side, frame, keys] of a.keys) tape.push(side, frame, keys);
    Object.assign(live, { run: a.run, game, soon: tape, players: a.players, upto: a.upto, frame: Math.max(0, a.upto - LATE) });
    rec.fx = {};
  }
  app.net.on(MSG.live, d => {
    const live = recs.get(d.id)?.live;
    if (!live || live.run !== d.run) return;
    const tape = live.tape ?? live.soon;
    for (const [side, frame, keys] of d.keys) tape.push(side, frame, keys);
    live.upto = Math.max(live.upto, d.upto);
  });

  /** Winds a run on. Quarter of a second behind, a little faster when it falls back; whoever comes late catches up before anything is shown. */
  function wind(rec, dt) {
    const { live } = rec;
    if (!live.run) return;
    if (live.soon) {
      const until = performance.now() + CATCH_MS, tape = live.soon;
      do tape.advance(Math.min(live.frame, tape.frame + 30)); while (tape.frame < live.frame && !tape.over && performance.now() < until);
      if (tape.frame < live.frame && !tape.over) return;
      live.tape = tape; live.soon = null; live.frame = tape.frame;
      return;
    }
    const { tape } = live, ended = live.ended || tape.over, gap = live.upto - live.frame;
    if (gap > 4 * HZ) live.frame = live.upto - LATE;
    live.frame = Math.min(live.upto, live.frame + Math.min(12, dt * HZ * (gap > LATE * 2.4 ? 1.6 : gap < LATE * 0.5 && !ended ? 0.85 : 1)));
    const loud = rec.d < HEAR && rec === soundNear;
    tape.advance(Math.floor(live.frame), loud ? s => { if (s.ev.length) sound(app, live.game.id, s.ev, { at: [rec.prop.x, rec.prop.y + 1.3, rec.prop.z], volume: 0.5 }); } : null);
    if (!live.endAt && (tape.over || (live.ended && tape.frame >= live.upto))) live.endAt = performance.now();
  }

  /** What the server says about a machine: a run begins, or it is over. */
  function news(rec) {
    const st = stateOf(rec.id), { live } = rec;
    if (st?.phase === 'play') { if (live && live.run && live.run !== st.run) rec.live = null; } else if (live?.run) live.ended = true;
  }

  // ── which of them move ──────────────────────────────────────────────────
  function choose(now) {
    const eye = engine.camera.position, e = engine.camera.matrixWorld.elements, list = [];
    chosenAt = now;
    for (const rec of recs.values()) {
      const dx = rec.prop.x - eye.x, dy = rec.prop.y + 1.3 - eye.y, dz = rec.prop.z - eye.z;
      rec.d = Math.hypot(dx, dy, dz);
      const busy = runs(rec.id), before = -(dx * e[8] + dy * e[9] + dz * e[10]) > 0.2 * rec.d, faces = -(dx * Math.sin(rec.prop.yaw) + dz * Math.cos(rec.prop.yaw)) > 0;
      rec.rank = rec.paint || rec.dirty ? -50 : busy ? rec.d - 9 : rec.d;
      if (rec.id === own?.id) { if (rec.live) rec.live = null; if (own.painted) list.push(rec); continue; }
      if (rec.live && (rec.d > WATCH + 3 || (rec.live.endAt && now - rec.live.endAt > REST_MS))) { rec.live = null; if (rec.game) idle(rec); }
      if (rec.paint || (rec.d < (busy ? WATCH : NEAR) && (faces && (before || rec.d < 3)))) list.push(rec);
    }
    list.sort((a, b) => a.rank - b.rank);
    moving = list.slice(0, MOVING);
    soundNear = null;
    for (const rec of moving) {
      if (rec.id === own?.id) continue;
      if (rec.live && (!soundNear || rec.d < soundNear.d)) soundNear = rec;
      if (!rec.live && runs(rec.id) && now > (rec.askAgain ?? 0)) follow(rec);
    }
    for (const rec of recs.values()) if (rec.live && !moving.includes(rec)) rec.live = null;        // a tape nobody looks at is not wound
  }

  function step(rec, now) {
    const passed = Math.min(0.25, (now - rec.at) / 1000);
    rec.at = now;
    if (rec.paint || rec.id === own?.id) return;
    if (rec.live) { wind(rec, passed); if (rec.live?.tape) return; }
    if (!rec.game) return;
    if (rec.over) { if (now - rec.over > CARD_MS) idle(rec); return; }
    for (let n = Math.min(12, Math.round(passed * HZ)); n > 0 && !rec.tape.over; n--) demo(rec);
    if (rec.tape.over || rec.tape.frame > 100 * HZ || rec.tape.state.score > rec.game.ida * SHY) rec.over = now;
  }

  // ── the light show ──────────────────────────────────────────────────────
  /** One picture for every idle machine at once, painted a single time. */
  function together(now) {
    if (!shared?.paint || now - shared.at < EVERY) return;
    shared.at = now;
    const { g } = shared;
    g.setTransform(PX.w / 320, 0, 0, PX.h / 240, 0, 0);
    g.save();
    try { shared.paint(g, { id: null, game: '', t: engine.time }); } catch (err) { app.log.error('A light show could not be painted', err); shared.paint = null; }
    g.restore();
    shared.tex.needsUpdate = true;
    for (const rec of recs.values()) { const want = shared.paint && !rec.live && rec.id !== own?.id ? shared.tex : rec.a.tex; if (rec.a.mat.map !== want) rec.a.mat.map = want; }
  }
  function endTogether() { for (const rec of recs.values()) if (rec.a.mat.map !== rec.a.tex) rec.a.mat.map = rec.a.tex; }

  /**
   * Paints over idle machines: paint(g, { id, game, t }) in the 320 x 240 units of the games, twelve times a second. id: one machine, or null for all of
   * them at once, which costs as much as one. The answer ends it; so does glass(id, null). A machine somebody plays on keeps its run.
   */
  function glass(id, paint) {
    if (id === null) {
      if (!shared) {
        const canvas = document.createElement('canvas');
        canvas.width = PX.w; canvas.height = PX.h + 2 + PX.strip;
        const tex = new engine.THREE.CanvasTexture(canvas);
        tex.colorSpace = engine.THREE.SRGBColorSpace; tex.magFilter = engine.THREE.NearestFilter; tex.userData.shared = true;
        shared = { g: canvas.getContext('2d', { alpha: false }), tex, paint: null, at: 0 };
        shared.g.fillStyle = C.bulb; shared.g.fillRect(0, PX.h + 2, PX.w, PX.strip);
      }
      shared.paint = paint; shared.at = 0;
      if (!paint) endTogether();
      return () => { if (shared.paint === paint) { shared.paint = null; endTogether(); } };
    }
    const rec = recs.get(id);
    if (rec) { rec.paint = paint; rec.dirty = true; chosenAt = 0; }
    return () => { const now = recs.get(id); if (now && now.paint === paint) { now.paint = null; now.dirty = true; } };
  }

  // ── every frame ─────────────────────────────────────────────────────────
  function frame() {
    const now = performance.now();
    if (!recs.size) return;
    if (now - chosenAt > CHOOSE_MS) choose(now);
    together(now);
    let next = null;
    for (let i = 0; i < moving.length; i++) { const rec = moving[i]; if (rec.live?.soon) { wind(rec, 0); continue; } if (now - rec.at >= EVERY - 4 && (!next || rec.at < next.at)) next = rec; }
    if (next) { step(next, now); if (!shared?.paint || next.live || next.id === own?.id) paint(next); return; }
    if (!queue.length) return;
    const rec = queue.pop();
    if (recs.get(rec.id) === rec && strip(rec)) rec.a.tex.needsUpdate = true;
  }

  function onState({ key }) {
    if (key === STATE.tops) { queue.length = 0; queue.push(...recs.values()); return; }
    if (!key.startsWith('arcade.cab.')) return;
    const rec = recs.get(key.slice(11));
    if (rec) { news(rec); if (runs(rec.id)) chosenAt = Math.min(chosenAt, performance.now() - CHOOSE_MS + 60); }
  }

  return {
    attach, detach, glass, frame, onState, show,
    has: id => recs.has(id),
    /** After a broken line: what was missed is asked for. */
    again() { for (const rec of recs.values()) rec.live = null; chosenAt = 0; },
    /** The machine of one's own: { id, game, state(), view }, painted only while painted is true, or null. */
    own(o) { const old = own; own = o; if (old && !o) { const rec = recs.get(old.id); if (rec) { rec.dirty = true; rec.at = 0; if (rec.game && rec.tape?.over) idle(rec); } } chosenAt = 0; },
    /** The run that is being played again on a glass, for tests: { run, frame, upto, state } or null. */
    watched(id) { const live = recs.get(id)?.live; return live?.tape ? { run: live.run, frame: live.tape.frame, upto: live.upto, over: live.tape.over, state: live.tape.state } : null; },
    moving: () => moving.map(r => r.id),
    recs,
  };
}
