// The house roads as one sees them, and how the Mile unrolls. The road itself never changes: wheels, walls and gates know nothing of this file. Owner: W14.2.
//
// While a race is on the Mile, every cart on it carries a stretch of road along: AHEAD metres in front of it lie open, BEHIND metres after it are wound up again. Stretches
// that nearly touch become one. Without a race everything lies open.
import { CHUTE, FEN, OBSTACLES, houseTracks } from '../../shared/defs/tracks.js';
import { LEVEL } from '../../shared/ribbon.js';
import { createFlaps } from './flaps.js';
import { PART, WINDOWS, namesFor, stripGeometry, stripMaterial } from '../strip.js';

export const AHEAD = 74, BEHIND = 26;        // metres
const SAFE_AHEAD = 34, SAFE_BEHIND = 10;     // so much is there at once, whatever else is still moving
const GRID = 56;                             // the end of the road on the grid, before GO
const MOST = 8;                              // carts; with more of them on it the whole road lies open
const OUT = 130, SHUT = 760;                 // metres per second: how fast it unrolls towards what is wanted, and how fast it rolls out as a whole after a race
const WIND = 3;                              // when a race begins it winds up by this part of the way per second, so the roll comes rushing and arrives softly
const JOIN = 40;                             // metres between two stretches that become one: two rolls need this much room
const PIECE = 190;                           // metres of road in one mesh, so that what is behind one is not drawn
const LAMPS = 8;                             // metres before the line over which the light of the start lies: there everybody waits
const FORGET = 2500;                         // ms a cart in the air keeps its place

/** The painted fields of a road: pads, warnings before what moves, and the lines. */
function patchesOf(track, ribbon) {
  const list = ribbon.pads.map(p => ({ ...p, part: PART.pad }));
  if (ribbon !== track.ribbon) return list;
  const lineAt = s => ({ s, u: 0, w: ribbon.at(s, {}).half * 2 - 0.8, l: 2.25, part: PART.line });
  if (track.closed) return [...list, lineAt(0.01)];
  list.push(lineAt(track.gates[0].s + startOf(track)), lineAt(track.gates.at(-1).s + startOf(track)));
  for (const o of OBSTACLES) list.push({ s: o.s - 17, u: 0, w: 8.5, l: 5, part: PART.warn });
  return list;
}
/** Metres on the ribbon at which the first gate stands. */
function startOf(track) { const spot = {}, g = track.gates[0]; let best = 0, least = Infinity; for (let s = 0; s < Math.min(120, track.ribbon.length); s += 0.5) { const p = track.ribbon.point(s, 0, -1, spot), d = Math.hypot(p.x - g.x, p.y - g.y, p.z - g.z); if (d < least) { least = d; best = s; } } return best; }

export function createRoad(race) {
  const { app } = race, { THREE } = app.engine, { tracks, road } = houseTracks(), mile = tracks.get('mile'), main = mile.ribbon, short = mile.branches[0].ribbon, change = tracks.get('change'), small = change.ribbon, high = change.branches[0].ribbon;
  const group = new THREE.Group(), mats = new Map(), pictures = [], spot = {};
  group.name = 'race.mile.road';

  /** Is there another road beside the edge of `ribbon` at s? Then no wall stands there. more: also when its edge is only this near, so that two walls never share a place. */
  const beside = (ribbon, other, more = 0) => (s, side) => {
    const f = ribbon.at(s, {}), p = ribbon.point(s, side * (f.half + 0.3), 0.2, {});
    spot.ribbon = null;
    return !(road.search(p.x, p.y, p.z, spot, ribbon) && spot.ribbon === other && spot.h > -LEVEL && spot.h < 1.6 && Math.abs(spot.u) < spot.half + more);
  };
  /** The deck of a branch is left out where it lies in the road it leaves. */
  const apart = (ribbon, from) => (s, u) => {
    const p = ribbon.point(s, u, 0.1, {});
    spot.ribbon = null;
    return !(road.search(p.x, p.y, p.z, spot, ribbon) && spot.ribbon === from && Math.abs(spot.h) < 1.2 && Math.abs(spot.u) < spot.half + 0.05);
  };

  const add = (track, ribbon, edge, opts) => {
    const painted = ribbon === track.ribbon ? track.places.filter(p => p.paint !== null) : [], names = painted.length ? namesFor(THREE, painted) : null, mat = stripMaterial(app, { edge, unroll: track === mile, names, start: ribbon !== track.ribbon ? null : track.closed ? track.ribbon.length - LAMPS : startOf(track) - LAMPS, ...(track.closed && { round: track.ribbon.length }) });
    mats.set(ribbon, mat);
    if (names) pictures.push(names.map);
    const patches = [...patchesOf(track, ribbon), ...names?.patches ?? []];
    for (let s = 0; s < ribbon.length - 0.5; s += PIECE) {
      const mesh = new THREE.Mesh(stripGeometry(THREE, ribbon, { from: s, to: Math.min(ribbon.length, s + PIECE), every: 1, patches, ...opts }), mat);
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
  };
  const nearFork = s => s > CHUTE.from - 12 && s < CHUTE.from + 60 || s > CHUTE.to - 60 && s < CHUTE.to + 12, open = beside(main, short);
  // The stretch at the fork where the Mile has no wall of its own: there the shutter stands.
  const mouth = [0, 0];
  for (let s = CHUTE.from - 12; s < CHUTE.from + 60; s += 0.5) if (!open(s, -1)) { if (!mouth[0]) mouth[0] = s - 0.5; mouth[1] = s + 0.5; }
  add(mile, main, '#ff7a3d', { wall: (s, side) => !(side < 0 && nearFork(s)) || open(s, side) });
  add(mile, short, '#38d6c4', { wall: beside(short, main, 0.6), deck: apart(short, main) });
  add(change, small, '#ffb04a', { every: 2, wall: beside(small, high) });
  const foot = change.gates[change.branches[0].from].s, shut = beside(small, high), flaps = createFlaps(race, { ribbon: small, side: -1, open: s => !shut(s, -1), from: foot, to: foot + 40 });
  group.add(flaps.object);
  add(change, high, '#b0713a', { wall: beside(high, small, 0.6), deck: apart(high, small) });        // it keeps its light low

  // ── what lies open ──────────────────────────────────────────────────────
  const carts = new Map();                   // cart id -> { spot, s, short, seen, main: window, side: window }
  const lists = new Map([[main, []], [short, []]]);
  let whole = true, closing = 0;
  const window_ = (from, to) => ({ from, to, on: false });
  const fen = window_(FEN.s - 24, FEN.s + 20);
  fen.on = true;
  // What still moves when a race has just begun or ended: the chute winds up from its top, and afterwards both roads roll out again as a whole.
  const rest = new Map([[main, window_(0, 0)], [short, window_(0, 0)]]);

  const racing = () => { for (const r of race.races()) if (r.track === 'mile' && r.phase !== 'done') return r; return null; };

  /** Moves a stretch towards what is wanted. It grows and shrinks at a speed one can follow, but around a cart it is there at once. here: the cart is on this very road, at `at`. */
  function lead(w, at, from, to, long, dt, here = true, safe = SAFE_AHEAD) {
    if (!w.on) { const all = here && (whole || closing > 0); w.on = true; w.from = all ? 0 : here ? at - SAFE_BEHIND : from; w.to = all ? long : here ? at + safe : from; }
    const shut = Math.max(50, Math.abs(to - w.to) * WIND);
    w.from += Math.max(-OUT * dt, Math.min(OUT * dt, from - w.from));
    w.to += Math.max(-shut * dt, Math.min(OUT * dt, to - w.to));
    if (here) { w.from = Math.min(w.from, Math.max(0, at - SAFE_BEHIND)); w.to = Math.max(w.to, Math.min(long, at + safe)); }
    w.from = Math.max(0, w.from); w.to = Math.min(long, Math.max(w.to, w.from + 0.5));
  }

  function follow(ent, now) {
    let c = carts.get(ent.id);
    if (!c) carts.set(ent.id, c = { spot: { ribbon: null, i: 0 }, x: ent.x, y: ent.y, z: ent.z, s: 0, short: false, seen: -Infinity, main: window_(0, 0), side: window_(0, 0) });
    if ((ent.x - c.x) ** 2 + (ent.y - c.y) ** 2 + (ent.z - c.z) ** 2 > 36) c.spot.ribbon = null;                     // it was put somewhere else
    c.x = ent.x; c.y = ent.y; c.z = ent.z; c.here = now;
    if (road.near(ent.x, ent.y, ent.z, c.spot) && mats.get(c.spot.ribbon).uniforms.uWindows) { c.s = c.spot.s; c.short = c.spot.ribbon === short; c.seen = now; }
    return c;
  }

  /** Is the service chute open for this racer? fen.js decides. */
  let chuteOpen = () => false;

  function update(dt) {
    flaps.update(dt);
    const run = racing(), now = race.now();
    let n = 0;
    // Also while everything rolls out again after a race: whoever is still driving keeps the road under the wheels until then.
    if (run || !whole) {
      if (whole) { closing = 2.6; Object.assign(rest.get(short), { on: true, from: 0, to: short.length }); rest.get(main).on = false; }
      const held = run && now < run.goAt;
      for (const ent of app.ents.all('race:cart')) {
        if (!ent.owner && !ent.state.house) continue;
        const c = follow(ent, now);
        if (now - c.seen > FORGET) { c.main.on = c.side.on = false; continue; }
        n++;
        const waits = held && c.s < 60, ahead = waits ? GRID - c.s : AHEAD;
        if (c.short) {
          lead(c.side, c.s, c.s - BEHIND, c.s + ahead, short.length, dt);
          const over = c.s + ahead - short.length;
          if (over > 0) lead(c.main, 0, CHUTE.to - 14, CHUTE.to + over, main.length, dt, false); else if (c.s > 60) c.main.on = false;
          else lead(c.main, CHUTE.from + c.s, CHUTE.from + c.s - BEHIND, CHUTE.from + 20, main.length, dt);
        } else {
          lead(c.main, c.s, c.s - BEHIND, c.s + ahead, main.length, dt, true, waits ? 14 : SAFE_AHEAD);
          const into = c.s + ahead - CHUTE.from;
          if (into > 0 && c.s < CHUTE.from + 40 && chuteOpen(ent.owner)) lead(c.side, 0, 0, into, short.length, dt, false); else c.side.on = false;
        }
      }
      closing = Math.max(0, closing - dt);
      const r = rest.get(short);
      if (run && r.on && (r.from += SHUT * 0.4 * dt) > r.to - 1) r.on = false;
      for (const [id, c] of carts) if (c.here !== now) carts.delete(id);
    }
    // Too many, or nobody we could follow: then everything is there. After a race it rolls out to both sides from where the last cart was.
    if (run) whole = n === 0 || n > MOST;
    else if (!whole) { const a = spread(main, 'main', dt), b = spread(short, 'side', dt); whole = a && b; if (whole) for (const r of rest.values()) r.on = false; }
    if (whole && !run && carts.size) carts.clear();
    write(main, 'main'); write(short, 'side');
  }

  function spread(ribbon, key, dt) {
    const r = rest.get(ribbon);
    if (!r.on) Object.assign(r, { on: true }, ends(ribbon, key));
    r.from = Math.max(0, r.from - SHUT * dt); r.to = Math.min(ribbon.length, r.to + SHUT * dt);
    return r.from <= 0 && r.to >= ribbon.length;
  }
  /** Where the opening begins: at the stretch that reaches farthest. */
  function ends(ribbon, key) {
    let best = null;
    for (const c of carts.values()) { if (c[key].on && (!best || c[key].to > best.to)) best = c[key]; }
    return best ? { from: best.from, to: best.to } : { from: 0, to: 0.5 };
  }

  /** Puts the stretches of a road in order, joins those that nearly touch, and hands them to the shader. */
  function write(ribbon, key) {
    const u = mats.get(ribbon).uniforms, list = lists.get(ribbon);
    list.length = 0;
    if (whole) { u.uWindows.value = -1; return; }
    for (const c of carts.values()) if (c[key].on) list.push(c[key]);
    if (rest.get(ribbon).on) list.push(rest.get(ribbon));
    if (ribbon === main) list.push(fen);
    list.sort(byFrom);
    let n = 0, from = 0, to = -1e9;
    const close = () => {
      if (to < from || n >= WINDOWS) return;
      u.uWindow.value[n].set(from, to);
      for (const [k, s] of [[0, from], [1, to]]) {
        const f = ribbon.at(s, frame), i = n * 2 + k;
        u.uEndAt.value[i].set(f.x, f.y, f.z); u.uEndWay.value[i].set(f.tx, f.ty, f.tz); u.uEndUp.value[i].set(f.ux, f.uy, f.uz);
      }
      n++;
    };
    for (const w of list) {
      if (w.from - to < JOIN) { to = Math.max(to, w.to); continue; }
      close(); from = w.from; to = w.to;
    }
    close();
    // The beginning and the end of a road have no roll of their own: there is nothing left to wind.
    u.uWindows.value = n;
  }
  const byFrom = (a, b) => a.from - b.from, frame = {};

  return {
    object: group, main, short, mouth,
    update,
    get whole() { return whole; },
    set chuteOpen(fn) { chuteOpen = fn; },
    /** Does the road lie open at s? 'main' or 'short'. */
    covers(which, s) {
      if (whole) return true;
      const u = mats.get(which === 'short' ? short : main).uniforms, n = u.uWindows.value;
      for (let i = 0; i < n; i++) { const w = u.uWindow.value[i]; if (s >= w.x && s <= w.y) return true; }
      return false;
    },
    /** The place of a cart on the Mile as it was found in this frame, or null: { s, short }. */
    placeOf: id => carts.get(id) ?? null,
    /** For tests: the open stretches of the Mile, [[from, to]]. */
    stretches: () => (whole ? [[0, main.length]] : Array.from({ length: mats.get(main).uniforms.uWindows.value }, (_, i) => mats.get(main).uniforms.uWindow.value[i].toArray())),
    /** Metres of the farthest open point, for the roll on the tower. */
    farthest() { const u = mats.get(main).uniforms; let best = 0; for (let i = 0; i < u.uWindows.value; i++) best = Math.max(best, u.uWindow.value[i].y); return best; },
    steady(on) { for (const m of mats.values()) m.uniforms.uFlow.value = on ? 0 : 1; },
    /** The state of a race that is on the Mile now, or null. */
    racing,
    dispose() { group.removeFromParent(); app.engine.dispose(group); for (const map of pictures) map.dispose(); carts.clear(); },
  };
}
