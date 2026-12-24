// Where every moving thing is, as a pure function of its prop, its public state and the server time. The server and every browser use
// exactly this file, so a platform, the people on it and the movement check agree without a word on the line.
//
//   parts(prop, state)     [{ id, h, pose(t), solid?(t) }]     the moving boxes; h half sizes, pose the middle in the world
//   still(prop)            boxes that never move: rails, frames, posts
//   restsFrom(prop, state) from which moment on nothing moves any more, Infinity when it never ends
//   createRig(colliders)   keeps all of that registered in the colliders of a room
//
// Public state (g.show in server/movers.js):
//   door, shutter   { open, track }        lift      { up, track }
//   platform, sweeper { run }              tile      { from, back } fades when stepped on, { solid, at } when a wire tells
import { arrival, clamp01, ease, phase, progress, shuttle } from './motion.js';

const TURN = Math.PI * 2;
const NOTHING = Object.freeze({});

// ── sizes that both sides need, in metres ─────────────────────────────────
export const LEAF = 0.09;                       // half the thickness of a door leaf
export const SLAT = 0.5;                        // height of one piece of a roller shutter
export const DECK = { w: 3, h: 0.3 };           // the floor of a lift
export const PLATFORM = 0.4;                    // thickness
export const ARM = { y: 0.85, h: 0.3, d: 0.24 };   // a sweeping arm: middle, half height, half depth. Its top is higher than a step and lower than a jump
export const DISC = { h: 0.3, sides: 12 };
export const TILE = { w: 2, h: 0.4 };
const MAST = 1.4;                               // rails of a lift: how far from the middle, and how far they reach above the upper floor

// ── how long things take ──────────────────────────────────────────────────
export const doorMs = d => Math.round(380 + 130 * d.w);
export const shutterMs = d => Math.round(400 + 260 * d.h);
export const liftMs = d => Math.max(700, d.rise / d.speed * 1000 * 1.25);         // soft starts and stops take their share
export const slatsOf = d => Math.min(8, Math.ceil(d.h / SLAT));

// ── the frame of a prop ───────────────────────────────────────────────────
const frameOf = p => ({ x: p.x, y: p.y, z: p.z, yaw: p.yaw || 0, k: p.scale || 1, c: Math.cos(p.yaw || 0), s: Math.sin(p.yaw || 0) });
/** Writes a place given relative to a prop into out, in world coordinates. */
function put(out, f, x, y, z, yaw) {
  out.x = f.x + (x * f.c + z * f.s) * f.k; out.y = f.y + y * f.k; out.z = f.z + (z * f.c - x * f.s) * f.k; out.yaw = f.yaw + yaw;
  return out;
}
const half = (f, x, y, z) => [x * f.k, y * f.k, z * f.k];
const spot = () => ({ x: 0, y: 0, z: 0, yaw: 0 });

// Every pose has one object of its own that it fills again and again: read it before you ask the same part for another moment.

const MAKERS = {
  'logic:door'(f, d, state) {
    const rest = state.open ? 1 : 0;
    return [-1, 1].map(side => {
      const out = spot();
      return { h: half(f, d.w / 4, d.h / 2, LEAF), pose: t => put(out, f, side * d.w * (0.25 + 0.5 * progress(state.track, t, rest)), d.h / 2, 0, 0) };
    });
  },
  /** The curtain is made of pieces that gather in the box above the opening. */
  'logic:shutter'(f, d, state) {
    const n = slatsOf(d), tall = d.h / n, rest = state.open ? 1 : 0;
    return Array.from({ length: n }, (_, i) => {
      const out = spot();
      return { h: half(f, d.w / 2, tall / 2, LEAF * 0.8), pose: t => put(out, f, 0, Math.min(tall * (i + 0.5) + progress(state.track, t, rest) * d.h, d.h + tall / 2), 0, 0) };
    });
  },
  'logic:lift'(f, d, state) {
    const out = spot(), rest = state.up ? 1 : 0;
    return [{ h: half(f, DECK.w / 2, DECK.h / 2, DECK.w / 2), pose: t => put(out, f, 0, DECK.h / 2 + d.rise * progress(state.track, t, rest), 0, 0) }];
  },
  'logic:platform'(f, d, state) {
    const out = spot(), ms = d.seconds * 1000, wait = d.wait * 1000, ahead = d.shift * 2 * (ms + wait);
    return [{
      h: half(f, d.w / 2, PLATFORM / 2, d.d / 2),
      pose(t) { const k = shuttle(phase(state.run, t) + ahead, ms, wait); return put(out, f, d.dx * k, PLATFORM / 2 + d.dy * k, d.dz * k, 0); },
    }];
  },
  'logic:spinner'(f, d, state) {
    const ms = d.seconds * 1000 * (d.back ? 1 : -1), angle = t => phase(state.run, t) / ms * TURN;
    if (d.kind === 'arm') { const out = spot(); return [{ h: half(f, d.length, ARM.h, ARM.d), pose: t => put(out, f, 0, ARM.y, 0, angle(t)) }]; }
    // A floor with twelve sides is exactly what six long boxes cover, each a little further round than the last.
    const n = DISC.sides / 2, a = Math.PI / DISC.sides;
    return Array.from({ length: n }, (_, i) => {
      const out = spot();
      return { h: half(f, d.length * Math.cos(a), DISC.h / 2, d.length * Math.sin(a)), pose: t => put(out, f, 0, DISC.h / 2, 0, angle(t) + i * 2 * a) };
    });
  },
  'logic:phase'(f, d, state) {
    const out = put(spot(), f, 0, TILE.h / 2, 0, 0), look = { solid: true, left: 0 };
    return [{ h: half(f, TILE.w / 2, TILE.h / 2, TILE.w / 2), pose: () => out, solid: t => tileAt(d, state, t, look).solid }];
  },
};
export const isMover = type => type in MAKERS;

/** The moving boxes of a prop. The poses keep reading `state`, but not the prop: ask again when that has changed. */
export function parts(prop, state = NOTHING) {
  const list = MAKERS[prop.type]?.(frameOf(prop), prop.data, state) ?? [];
  list.forEach((part, i) => { part.id = `logic:${prop.id}:${i}`; });
  return list;
}

/** A fading tile at a moment: is it there, and for how many ms does that hold (Infinity: until something happens)? Fills out. */
export function tileAt(d, state, t, out) {
  if (d.kind === 'beat') {
    const on = d.on * 1000, round = on + d.off * 1000, p = (((t + d.shift * round) % round) + round) % round;
    out.solid = p < on; out.left = (out.solid ? on : round) - p;
  } else if (d.kind === 'wire') {
    const { solid = true, at = 0 } = state;
    out.solid = t >= at ? solid : !solid; out.left = t >= at ? Infinity : at - t;
  } else {
    const { from = Infinity, back = Infinity } = state;
    out.solid = t < from || t >= back; out.left = t < from ? from - t : t < back ? back - t : Infinity;
  }
  return out;
}

const box = (f, x, y, z, hx, hy, hz) => { const p = put(spot(), f, x, y, z, 0); return { c: [p.x, p.y, p.z], h: half(f, hx, hy, hz), yaw: p.yaw }; };
/** What stands still: door posts and lintel, the rails of a lift, the post of a sweeper. */
export function still(prop) {
  const f = frameOf(prop), d = prop.data;
  switch (prop.type) {
    case 'logic:door': return [-1, 1].map(s => box(f, s * (d.w / 2 + 0.07), d.h / 2, 0, 0.07, d.h / 2, 0.15)).concat(box(f, 0, d.h + 0.09, 0, d.w / 2 + 0.14, 0.09, 0.15));
    case 'logic:shutter': { const tall = d.h / slatsOf(d) / 2; return [-1, 1].map(s => box(f, s * (d.w / 2 + 0.06), d.h / 2, 0, 0.06, d.h / 2, 0.13)).concat(box(f, 0, d.h + tall, 0, d.w / 2 + 0.12, tall, 0.26)); }
    case 'logic:lift': return [-1, 1].map(s => box(f, s * MAST, (d.rise + MAST) / 2, 0, 0.06, (d.rise + MAST) / 2, 0.06));
    case 'logic:spinner': return d.kind === 'arm' ? [box(f, 0, 0.62, 0, 0.3, 0.62, 0.3)] : [];
    default: return [];
  }
}
export { MAST };

/** Server time from which on the boxes stay where they are unless the state changes. */
export function restsFrom(prop, state) {
  switch (prop.type) {
    case 'logic:door': case 'logic:shutter': case 'logic:lift': return arrival(state.track);
    case 'logic:platform': case 'logic:spinner': return state.run && !state.run.on ? state.run.t0 : Infinity;
    default: return 0;
  }
}

// ── in the colliders of a room ────────────────────────────────────────────
const JUMP = 0.002;                             // metres; what is less is rounding
const AHEAD_MS = 250;                           // the body of a player may be this far ahead of the clock of the line
const same = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-9);

/** The way a box takes: its part, and for a while the rest of the distance to the way it took before. */
class Way {
  constructor(part) {
    this.part = part;
    this.old = null; this.from = 0; this.until = 0;             // the way before, which holds until `from`; the change is over at `until`
    this.dx = 0; this.dy = 0; this.dz = 0; this.dyaw = 0;
    this.rounds = 0;                                            // whole turns, so that a new speed does not throw the angle by a million of them
    this.out = spot();
  }
  at(t) {
    if (t < this.from && this.old) return this.old.at(t);
    const p = this.part.pose(t);
    if (t >= this.until && this.rounds === 0) return p;
    const k = t >= this.until ? 0 : 1 - ease(clamp01((t - this.from) / (this.until - this.from))), o = this.out;
    o.x = p.x + this.dx * k; o.y = p.y + this.dy * k; o.z = p.z + this.dz * k; o.yaw = p.yaw + this.rounds + this.dyaw * k;
    return o;
  }
}

/** One moving box that is registered. When its rule changes under way, it glides from the old way to the new one. */
class Slot {
  constructor(part) {
    this.h = part.h; this.on = false; this.way = new Way(part);
    this.read = 0;                                              // the latest moment somebody has asked for
    this.pose = t => { if (t > this.read) this.read = t; return this.way.at(t); };
  }
  /** When a change that comes now can begin: not in a past that somebody has already stood in, or it would slip away under their feet. */
  begin(now) { return this.read > now && this.read - now < AHEAD_MS ? this.read : now; }
  get part() { return this.way.part; }
  /** When the last change has been glided over. */
  get until() { return this.way.until; }
  /** Follows a new rule from now on. was: where it is at this moment. */
  follow(part, was, now) {
    const old = this.way, way = this.way = new Way(part), p = part.pose(now), turn = was.yaw - p.yaw;
    way.rounds = Math.round(turn / TURN) * TURN;
    way.dx = was.x - p.x; way.dy = was.y - p.y; way.dz = was.z - p.z; way.dyaw = turn - way.rounds;
    way.from = now;
    const far = Math.hypot(way.dx, way.dy, way.dz) + Math.abs(way.dyaw) * Math.max(this.h[0], this.h[2]);
    if (far < JUMP) return;                                     // the usual case: a decision that begins in the future
    old.old = null;
    way.old = old;
    way.until = now + Math.min(2500, 250 + far * 110);
  }
}

/** Keeps the boxes of all movers of a room in its colliders. put() whenever a prop or its state is new or has changed; step(t) in every tick. */
export function createRig(colliders) {
  const rigs = new Map(), fading = new Set();

  const tag = id => ({ kind: 'prop', id });
  function hang(slot, id, on) {
    if (slot.on === on) return;
    slot.on = on;
    if (on) colliders.mover(slot.part.id, { h: slot.h }, slot.pose, tag(id)); else colliders.remove(slot.part.id);
  }
  const copy = ({ id, type, x, y, z, yaw, scale, data }) => ({ id, type, x, y, z, yaw: yaw || 0, scale: scale || 1, data });
  const moved = (a, b) => a.x !== b.x || a.y !== b.y || a.z !== b.z || a.yaw !== (b.yaw || 0) || a.scale !== (b.scale || 1) || a.data !== b.data;

  function fade(rig, t) { for (const slot of rig.slots) hang(slot, rig.prop.id, slot.part.solid(t)); }

  const api = {
    /** Returns { prop, state, slots: [{ h, pose(t), on }] }. */
    put(prop, state, now) {
      let rig = rigs.get(prop.id);
      const fresh = !rig, change = fresh || moved(rig.prop, prop);
      if (fresh) rigs.set(prop.id, rig = { prop: null, state: null, slots: [] });
      const own = change ? copy(prop) : rig.prop, from = rig.slots.map(s => s.begin(now)), was = rig.slots.map((s, i) => ({ ...s.pose(from[i]) })), list = parts(own, rig.state = { ...state });
      rig.prop = own;
      if (list.length === rig.slots.length && list.every((p, i) => same(p.h, rig.slots[i].h))) list.forEach((p, i) => rig.slots[i].follow(p, was[i], from[i]));
      else {
        for (const slot of rig.slots) hang(slot, prop.id, false);
        rig.slots = list.map((p, i) => { const slot = new Slot(p); if (was[i]) slot.follow(p, was[i], from[i]); return slot; });
      }
      if (list[0]?.solid) { fading.add(rig); fade(rig, now); } else for (const slot of rig.slots) hang(slot, prop.id, true);
      if (change) {
        const boxes = still(own);
        if (boxes.length) colliders.set(`logic:${prop.id}:still`, boxes, tag(prop.id));
      }
      return rig;
    },
    /** Has the prop been moved, turned, scaled or set differently since put()? */
    differs(prop) { const rig = rigs.get(prop.id); return !rig || moved(rig.prop, prop); },
    get: id => rigs.get(id) ?? null,
    all: () => rigs.values(),
    remove(id) {
      const rig = rigs.get(id);
      if (!rig) return;
      for (const slot of rig.slots) hang(slot, id, false);
      colliders.remove(`logic:${id}:still`);
      fading.delete(rig);
      rigs.delete(id);
    },
    clear() { for (const id of [...rigs.keys()]) api.remove(id); },
    /** Tiles come and go. */
    step(t) { for (const rig of fading) fade(rig, t); },
  };
  return api;
}
