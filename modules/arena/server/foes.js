// The machines: their bodies, whom they look for, whose turn it is to strike. What each kind wants stands in foes/minds.js. Owner: W15.3.
//
//   foes.spawn(bout, kind, [x, y, z], { yaw, hp, amount, still, wait }) -> Target      frozen: the Ring and the builder's kit call it. kind: an id of shared/foes.js
//     hp, amount: factors on health and blows. still: it stands there and does nothing, for tests and practice. wait: ms until it begins to move
//   foes.count(bout) -> number of machines that still work
// bout.heat (a number, 0 when missing): how many more than usual may strike at the same time.
// Public state of an entity: { b: bout id, kind, hp, max, act: { n, at, until } or null }. The browser reads the rest from shared/foes.js.
//
// They never all strike at once: about as many as there are people standing, and never two blows in the same moment. A machine that waits for its turn goes round you.
// One that cannot get anywhere for some seconds hops, then stands again where it began, and in the end falls apart by itself: no wave hangs on a machine behind a heap.
import { ENT, RES, SIDE } from '../shared/ids.js';
import { CLOSED, FOES } from '../shared/foes.js';
import { ahead, towards, turn } from '../shared/shapes.js';
import { MINDS } from './foes/minds.js';
import { Body } from '../../../shared/physics.js';

const LOOK = 300;                         // ms between two looks for the nearest person
const HOLD = 3800;                        // ms a machine may keep its turn without having struck
const GAP = 520;                          // ms between two blows that begin, divided by the people
const GRIT_MS = 1500, STUN_MS = 650, FIRM_MS = 1500;     // how long blows add up; how long it is out of step; how long nothing can do that again
const SPIT = { out: 0.75, up: 0.78 };     // where a till has its mouth
const HOP = 7.5;
const FAST = Math.cos(CLOSED * Math.PI / 180);

export function create(arena) {
  const { k, fight } = arena, order = new WeakMap();
  k.ents.define(ENT.foe, { maxSpeed: 0 });

  /** Who may strike now, per fight: { near: Set, far: Set, next }. */
  const turns = bout => { let o = order.get(bout); if (!o) order.set(bout, o = { near: new Set(), far: new Set(), next: 0 }); return o; };

  function spawn(bout, kind, [x, y, z], { yaw = 0, hp = 1, amount = 1, still = false, wait = 0 } = {}) {
    const def = FOES[kind] ?? k.fail(`There is no machine "${kind}".`), max = Math.max(1, Math.round(def.hp * hp)), now = bout.room.now;
    const ent = bout.room.ents.spawn({ type: ENT.foe, x, y, z, yaw, state: { b: bout.id, kind, hp: max, max, ...(wait ? { act: { n: 'wait', at: now, until: now + wait } } : {}) } });
    const body = new Body(x, y, z);
    body.width = def.r * 1.7; body.height = def.h;
    const t = bout.foe(ent, { r: def.r, h: def.h, hp: max, side: SIDE.foe, kind, name: def.title, on: { hurt: (blow, dealt) => hurt(t, dealt), broken() { letGo(t); ent.remove(); } } });
    t.brain = {
      body, def, mind: MINDS[kind], yaw, face: yaw, amount, still, wake: now + wait, next: now + wait + 700 + Math.random() * 1200,
      target: null, far: Infinity, looked: 0, side: Math.random() < 0.5 ? -1 : 1, sideUntil: 0, wx: 0, wz: 0, rush: null, heavy: false, stopped: false,
      act: null, then: null, blow: null, stun: 0, sore: 0, soreAt: 0, firm: 0, asked: 0,
      alt: def.flies ?? 0, ground: y, groundAt: 0, home: [x, y, z], x0: x, z0: z, checked: now + wait, stuck: 0, lost: 0,
    };
    return t;
  }

  // ── what it is doing, for everybody to see ──────────────────────────────
  function act(t, n, ms) {
    const b = t.brain, at = t.now;
    b.act = n ? { n, at, until: at + ms } : null;
    t.ent.set({ act: b.act });
  }
  function letGo(t) {
    const b = t.brain, o = turns(t.bout);
    o.near.delete(t); o.far.delete(t);
    b.asked = 0; b.blow?.cancel(); b.blow = null; b.then = null;
  }

  function hurt(t, dealt) {
    const b = t.brain, { now } = t;
    if (dealt) t.ent.set({ hp: Math.ceil(t.hp) });
    if (!dealt || b.still || t.hp <= 0 || now < b.firm || (b.heavy && b.act?.n === 'charge')) return;
    b.sore = now - b.soreAt > GRIT_MS ? dealt : b.sore + dealt; b.soreAt = now;
    if (b.sore < b.mind.grit || b.act?.n === 'wait') return;
    b.sore = 0;
    b.mind.dropped?.(t, b, hand);
    letGo(t);
    const spent = b.act?.n === 'spent' ? b.act.until - now : 0, ms = Math.max(STUN_MS + (t.flat ? 0 : b.def.flies ? 900 : 0), spent);
    b.stun = now + ms; b.firm = b.stun + FIRM_MS; b.next = Math.max(b.next, b.stun + 500);
    act(t, 'stun', ms);
  }

  // Nothing gets through a turnstile from the front, while it is closed.
  fight.before((t, blow) => {
    const b = t.brain;
    if (!b || t.kind !== 'turnstile' || !blow.from || b.act?.n === 'spent' || b.stun > t.now) return;
    const dx = blow.from[0] - t.x, dz = blow.from[2] - t.z, [ax, az] = ahead(b.yaw);
    if ((dx * ax + dz * az) / (Math.hypot(dx, dz) || 1) < FAST) return;
    blow.amount = 0; blow.push = null; blow.res = RES.block;
  });

  // ── the hand that the minds work with, one for all of them ──────────────
  const eye = [0, 0, 0], way = [0, 0, 0];
  /** Metres from `eye` along `way` to whatever is in between, at most max. A thin ray: a cast of a body over such a distance looks at a thousand cells. */
  const clear = (room, max) => Math.min(max, room.voxels.raycast(eye, way, max)?.t ?? max, room.colliders.ray(eye, way, max)?.t ?? max);
  const hand = {
    now: 0, dt: 0.05,
    go(b, x, z, speed) {
      const dx = x - b.body.x, dz = z - b.body.z, d = Math.hypot(dx, dz) || 1, v = Math.min(speed, d * 6);
      b.wx = dx / d * v; b.wz = dz / d * v;
      if (d > 0.4) b.face = Math.atan2(-dx, -dz);
    },
    /** Is it its turn? Whoever gets one keeps it until the blow is over. */
    may(t) {
      const { bout, brain: b } = t, o = turns(bout), set = o[b.mind.pool], people = Math.max(1, bout.members.size);
      if (set.has(t)) return true;
      const most = Math.max(1, Math.round(people * (b.mind.pool === 'near' ? 0.9 : 0.6))) + (bout.heat ?? 0);
      if (set.size >= most || hand.now < o.next) return false;
      o.next = hand.now + GAP / Math.sqrt(people);
      set.add(t); b.asked = hand.now;
      return true;
    },
    done: letGo,
    strike(t, name, ms, blow, then) {
      const b = t.brain;
      b.wx = b.wz = 0; b.stopped = true; b.asked = 0;
      act(t, name, ms);
      b.then = then;
      if (blow) b.blow = t.bout.blow({ x: t.x, y: t.y, z: t.z, yaw: b.yaw, ms, kind: t.kind, by: t, ...blow, amount: blow.amount * b.amount });
    },
    rest: (t, name, ms) => act(t, name, ms),
    later(ms, fn) { if (ms) this.room.after(ms, fn); else fn(); },
    spit(t, f, amount) {
      const b = t.brain, [ax, az] = ahead(b.yaw), from = [t.x + ax * SPIT.out, t.y + SPIT.up, t.z + az * SPIT.out];
      arena.shots?.fire?.(t.bout, { kind: 'token', from, dir: [f.x - from[0], f.y + 1 - from[1], f.z - from[2]], amount: amount * b.amount, push: 2, name: b.def.title, blow: t.kind }, t);
    },
    /** Metres to the next wall in a direction, at most max. */
    free(t, yaw, max) { const [ax, az] = ahead(yaw); eye[0] = t.x; eye[1] = t.y + 0.6; eye[2] = t.z; way[0] = ax; way[1] = 0; way[2] = az; return clear(t.bout.room, max); },
    /** Would so many metres in a direction lead off the floor of the fight? */
    leaves: (t, yaw, m) => { const [ax, az] = ahead(yaw); return beside(t.bout, t.x + ax * m, t.z + az * m); },
    sees(t, f) {
      const b = t.brain;
      if (hand.now < (b.seenAt ?? 0)) return b.seen;
      b.seenAt = hand.now + 350;
      eye[0] = t.x; eye[1] = t.y + 0.8; eye[2] = t.z; way[0] = f.x - t.x; way[1] = f.y + 0.3 - t.y; way[2] = f.z - t.z;
      const far = Math.hypot(way[0], way[1], way[2]) || 1;
      for (let i = 0; i < 3; i++) way[i] /= far;
      return b.seen = clear(t.bout.room, far) > far - 0.4;
    },
  };

  /** The nearest person, a little less near for everyone who is busy with them already. */
  function look(t, b, people) {
    let best = null, least = Infinity;
    for (const f of people) {
      if (f.side === t.side) continue;
      let d = Math.hypot(f.x - t.x, f.z - t.z) + Math.abs(f.y - t.y) * 0.5 + (f === b.target ? -2 : 0);
      for (const o of t.bout.foes) if (o !== t && o.brain?.target === f) d += 1.5;
      if (d < least) { least = d; best = f; }
    }
    b.target = best;
  }

  /** Machines keep apart from each other, and do not stand on people. */
  function apart(t, b, people) {
    let px = 0, pz = 0;
    for (const o of t.bout.foes) {
      if (o === t || Math.abs(o.y - t.y) > 1.8) continue;
      const dx = t.x - o.x, dz = t.z - o.z, d = Math.hypot(dx, dz), room = t.r + o.r + 0.55;
      if (d >= room) continue;
      const k = (room - d) / room * 6, a = d > 0.05 ? d : 1;
      px += (d > 0.05 ? dx : Math.random() - 0.5) / a * k; pz += (d > 0.05 ? dz : Math.random() - 0.5) / a * k;
    }
    for (const f of people) {
      if (Math.abs(f.y - t.y) > 1.8) continue;
      const dx = t.x - f.x, dz = t.z - f.z, d = Math.hypot(dx, dz), room = t.r + 0.8;
      if (d < room && d > 0.05) { px += dx / d * (room - d) * 6; pz += dz / d * (room - d) * 6; }
    }
    b.wx += px; b.wz += pz;
  }

  /** Is a place beside the floor of this fight, behind a shutter for example? People are sent back from there, so no machine may stay. Height does not matter. */
  const beside = (bout, x, z) => {
    const a = bout.def.area;
    if (!a) return false;
    return a.round ? Math.hypot(x - a.x, z - a.z) > a.w / 2 : Math.abs(x - a.x) > a.w / 2 || Math.abs(z - a.z) > a.d / 2;
  };

  /** Where nothing moves although something wants to. */
  function unstick(t, b, now) {
    if (now - b.checked < 1000) return;
    const far = Math.hypot(t.x - b.x0, t.z - b.z0), wants = Math.hypot(b.wx, b.wz) > 0.8 && !b.act && !b.stun;
    b.checked = now; b.x0 = t.x; b.z0 = t.z;
    const fell = t.y < b.home[1] - 40 || t.y < -6;
    if (!fell && (!wants || far > 0.5 || (b.far < 5 && !beside(t.bout, t.x, t.z)))) { if (far > 0.5) b.stuck = 0; return; }
    b.stuck++;
    if (!fell && b.stuck < 6) { b.side = -b.side; if (b.body.grounded) { b.body.leaveGround(); b.body.vy = HOP; } return; }
    b.stuck = 0;
    if (++b.lost > 2) { t.hp = 0; fight.broken(t, { by: null, kind: 'fall', at: [t.x, t.y, t.z] }); return; }
    b.body.place(...b.home); b.next = now + 1500;
  }

  function step(t, dt, now, people) {
    const b = t.brain, { body, mind, def } = b, { room } = t.bout;
    hand.now = now; hand.dt = dt; hand.room = room;
    b.wx = b.wz = 0; b.rush = null; b.heavy = false; b.stopped = false;
    if (now >= b.looked || b.target?.state !== 'up') { b.looked = now + LOOK; look(t, b, people); }
    b.far = b.target ? Math.hypot(b.target.x - t.x, b.target.z - t.z) : Infinity;
    if (b.stun && now >= b.stun) b.stun = 0;

    if (b.act && now >= b.act.until) {
      const { then } = b, n = b.act.n;
      b.act = null; b.then = null; b.blow = null;
      if (then) letGo(t);
      then?.();
      if (!b.act) { act(t, null); if (n === 'wait') b.checked = now; }
    }
    if (b.act) { if (b.act.n !== 'wait' && b.act.n !== 'stun') mind.during?.(t, b, hand); b.stopped ||= b.act.n !== 'spent' || !def.flies; } else if (b.target) {
      mind.think(t, b, hand);
      if (!b.act && beside(t.bout, t.x, t.z)) { const { x, z } = t.bout.def.area; hand.go(b, x, z, def.speed); }
      if (b.asked && now - b.asked > HOLD) { letGo(t); b.next = now + 900; }
      if (!b.act) apart(t, b, people);
    }
    if (b.act?.n === 'spent' || b.act?.n === 'stun') b.face = b.yaw;

    // turning, then moving
    const off = turn(b.yaw, b.face), most = mind.turn * dt;
    if (b.act?.n !== 'charge' && b.act?.n !== 'hit' && b.act?.n !== 'sweep') b.yaw += Math.abs(off) < most ? off : Math.sign(off) * most;
    const s = t.shove;
    if (s[0] || s[1] || s[2]) {
      if (!b.heavy) { const w = def.r > 0.8 ? 0.35 : 1; body.vx += s[0] * w; body.vz += s[2] * w; if (!mind.flies) { body.leaveGround(); body.vy += s[1] * w; } }
      s[0] = s[1] = s[2] = 0;
    }
    if (b.stopped && !b.rush) b.wx = b.wz = 0;
    if (mind.flies) fly(t, b, dt, now);
    else if (b.rush) { [body.vx, body.vz] = b.rush; body.vy -= 24 * dt; room.space.move(body, dt); } else {
      room.space.stroll(body, b.wx, b.wz, dt);
      if (body.wall && body.grounded && b.target && b.target.y > t.y + 0.9 && b.far > 1.5 && Math.hypot(b.wx, b.wz) > 1) { body.leaveGround(); body.vy = HOP; }       // a step that is too high for its feet
    }
    t.ent.move({ x: body.x, y: body.y, z: body.z, yaw: b.yaw, vx: body.vx, vy: body.vy, vz: body.vz });
    unstick(t, b, now);
  }

  /** What hangs in the air falls when it is told to, and when somebody strikes it out of its step. */
  function fly(t, b, dt, now) {
    const { body } = b, { room } = t.bout;
    if (now >= b.groundAt) {
      b.groundAt = now + 250;
      const down = room.voxels.raycast([body.x, body.y + 0.3, body.z], [0, -1, 0], 40);
      if (down) b.ground = body.y + 0.3 - down.t;
    }
    const alt = b.stun || b.act?.n === 'spent' ? 0 : b.act?.n === 'wait' ? body.y - b.ground : b.alt, goal = b.ground + alt, k = 1 - Math.exp(-4 * dt);
    body.leaveGround();
    body.vx += (b.wx - body.vx) * k; body.vz += (b.wz - body.vz) * k;
    if (alt > 0) body.vy = Math.max(-4, Math.min(3.4, (goal - body.y) * 4));
    else if (b.act?.n === 'slam') body.vy = -Math.max(0, body.y - goal) / Math.max(dt, (b.act.until - now) / 1000 + 0.03);
    else body.vy = Math.max(-30, body.vy - 24 * dt);
    if (alt === 0 && body.y - goal < 0.02) { body.vx *= 0.5; body.vz *= 0.5; body.vy = 0; }
    room.space.move(body, dt);
  }

  k.bus.on('room:open', ({ room }) => room.onTick((dt, now) => {
    for (const bout of fight.bouts.get(room) ?? []) {
      if (!bout.foes.size) continue;
      const people = bout.people().filter(f => !f.lost);
      for (const t of bout.foes) {
        if (!t.brain || t.state !== 'up') continue;
        if (t.brain.still) { t.shove[0] = t.shove[1] = t.shove[2] = 0; continue; }
        step(t, dt, now, people);
      }
    }
  }));
  return { api: { spawn, count: bout => { let n = 0; for (const t of bout.foes) if (t.brain) n++; return n; } } };
}
