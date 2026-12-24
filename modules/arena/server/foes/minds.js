// What each machine wants: where it goes, when it asks to strike, and what its blow is. The body, the turns and the order among them belong to ../foes.js. Owner: W15.3.
//
// A mind is { pool, turn, grit, think(t, b, c), during?(t, b, c), dropped?(t, b, c) }.
//   pool   whose turn it waits for: 'near' or 'far'. foes.js never lets all of one pool strike at once
//   turn   radians per second. grit: damage in short time that throws it out of its step
//   think  runs while it is free to do what it likes. It sets b.wx, b.wz (the way it wants to go, m/s) and b.face (where it looks)
//   during runs while an act goes on, dropped when it was struck out of one
// t is the Target of fight.js, b = t.brain with b.target and b.far (metres to it). c is the hand of foes.js:
//   c.now, c.dt, c.go(b, x, z, speed), c.may(t), c.strike(t, name, ms, blow, then), c.rest(t, name, ms), c.done(t), c.free(t, yaw, max), c.leaves(t, yaw, m), c.sees(t, f)
// Everything that hurts goes through c.strike (a sign on the floor first) or c.spit (a shot one can see coming).
import { ahead, towards, turn } from '../../shared/shapes.js';

const between = (a, b) => a + Math.random() * (b - a);

/** Goes round somebody at a distance, looking at them, until it is its turn. */
function circle(t, b, c, wide, speed) {
  const f = b.target, away = towards(f, t), out = b.far - wide, [ox, oz] = ahead(away);          // ox, oz: from the person to the machine
  const side = b.side, k = Math.max(-1, Math.min(1, out / 1.5));
  b.wx = (-ox * k + oz * side * (1 - Math.abs(k) * 0.6)) * speed;
  b.wz = (-oz * k - ox * side * (1 - Math.abs(k) * 0.6)) * speed;
  b.face = towards(t, f);
  if (c.now > b.sideUntil) { b.side = Math.random() < 0.5 ? -1 : 1; b.sideUntil = c.now + between(1800, 4200); }
}

// ── Meter: walks up and hits ──────────────────────────────────────────────
const meter = {
  pool: 'near', turn: 7, grit: 14,
  think(t, b, c) {
    const f = b.target, { speed } = b.def;
    if (b.far > 5.5) { c.go(b, f.x, f.z, speed); return; }
    if (c.now < b.next || !c.may(t)) { circle(t, b, c, 3.5, speed * 0.42); return; }
    if (b.far > 1.75) { c.go(b, f.x, f.z, speed * 1.1); return; }
    b.face = towards(t, f);
    if (Math.abs(turn(b.yaw, b.face)) > 0.35) return;
    c.strike(t, 'hit', 720, { shape: 'cone', r: 2.5, w: 44, amount: 10, push: 5, word: 'When its window turns rose, take two steps back.' }, () => { b.next = c.now + between(1100, 2000); });
  },
};

// ── Till: keeps away and spits ────────────────────────────────────────────
const TOKENS = 3, BEAT = 190;              // shots of one breath, ms between them
const till = {
  pool: 'far', turn: 5, grit: 18,
  think(t, b, c) {
    const f = b.target, { speed } = b.def, sees = c.sees(t, f);
    if (b.far < 6.5) {                                          // too close: backwards, along the wall when there is one
      const back = towards(f, t), [ax, az] = ahead(back), open = c.free(t, back, 2.5) > 1.4 && !c.leaves(t, back, 1.4);
      b.wx = (open ? ax : az * b.side) * speed; b.wz = (open ? az : -ax * b.side) * speed;
      b.face = towards(t, f);
    } else if (b.far > 13 || !sees) c.go(b, f.x, f.z, speed);
    else circle(t, b, c, 9.5, speed * 0.55);
    if (c.now < b.next || b.far > 16 || b.far < 2.2 || !sees || !c.may(t)) return;
    b.face = towards(t, f);
    c.strike(t, 'spit', 850, null, () => {
      for (let i = 0; i < TOKENS; i++) c.later(i * BEAT, () => { if (t.state === 'up' && b.stun < t.now) c.spit(t, f, 7); });
      c.rest(t, 'spent', TOKENS * BEAT + 500);
      b.next = c.now + between(2600, 4200);
    });
  },
  during(t, b, c) { if (b.act?.n === 'spit' && b.target) b.face = towards(t, b.target); },
};

// ── Clamp: lines up and charges ───────────────────────────────────────────
const RUN = 420;                           // ms the charge itself takes, at the end of the sign
const clamp = {
  pool: 'near', turn: 4.5, grit: 34,
  think(t, b, c) {
    const f = b.target, { speed } = b.def;
    if (b.far > 13 || !c.sees(t, f)) { c.go(b, f.x, f.z, speed); return; }
    if (c.now < b.next || !c.may(t)) { circle(t, b, c, 7.5, speed * 0.5); return; }
    b.face = towards(t, f); b.wx = b.wz = 0;
    if (Math.abs(turn(b.yaw, b.face)) > 0.06) return;
    const len = Math.min(Math.max(8, b.far + 4), Math.max(2.5, c.free(t, b.yaw, 17) - 0.4)), [ax, az] = ahead(b.yaw);
    b.run = { x: t.x + ax * len, z: t.z + az * len, len, from: c.now + 1050 - RUN };
    c.strike(t, 'charge', 1050, { shape: 'line', len, w: 0.95, amount: 17, push: 9, up: 4, word: 'It cannot turn while it runs. One step to the side is enough.' }, () => { b.run = null; c.rest(t, 'spent', 1500); b.next = c.now + between(2600, 4000); });
  },
  during(t, b, c) {
    if (!b.run || c.now < b.run.from) return;
    const left = Math.max(c.dt, (b.act.until - c.now) / 1000), dx = b.run.x - t.x, dz = b.run.z - t.z, d = Math.hypot(dx, dz) || 1, v = Math.min(34, d / left);
    b.heavy = true;                                             // nothing pushes it aside now
    b.rush = [dx / d * v, dz / d * v];
  },
  dropped(t, b) { b.run = null; },
};

// ── Stamp: hangs over somebody and drops ──────────────────────────────────
const DROP = 280;                          // ms of the fall, at the end of the sign
const stamp = {
  pool: 'near', turn: 3, grit: 24, flies: true,
  think(t, b, c) {
    const f = b.target, { speed, flies } = b.def;
    b.alt = flies;
    if (c.now < b.next || !c.may(t)) { circle(t, b, c, 4.5, speed * 0.5); return; }
    c.go(b, f.x, f.z, Math.min(speed, b.far * 3));
    if (b.far > 0.7 || t.y < b.ground + flies - 0.8) return;
    b.wx = b.wz = 0;
    c.strike(t, 'slam', 980, { shape: 'circle', y: b.ground, r: 2.5, amount: 18, push: 7, up: 5, word: 'Its shadow comes before it does. Walk out of the circle, then strike it while it sits there.' }, () => { b.alt = 0; c.rest(t, 'spent', 2300); b.next = c.now + between(4200, 6000); });
  },
  during(t, b, c) {
    if (b.act.n === 'slam') { b.stopped = true; b.alt = b.act.until - c.now > DROP ? b.def.flies + 0.35 : 0; } else b.alt = 0;
  },
  dropped(t, b) { b.alt = 0; },
};

// ── Turnstile: closed in front ────────────────────────────────────────────
const turnstile = {
  pool: 'near', turn: 1.45, grit: 60,
  think(t, b, c) {
    const f = b.target, { speed } = b.def, off = Math.abs(turn(b.yaw, towards(t, f)));
    b.face = towards(t, f);
    if (b.far > 2.6) { const [ax, az] = ahead(b.yaw), k = off > 1 ? 0.25 : 1; b.wx = ax * speed * k; b.wz = az * speed * k; }
    if (b.far > 3.2 || off > 0.6 || c.now < b.next || !c.may(t)) return;
    b.wx = b.wz = 0;
    c.strike(t, 'sweep', 1080, { shape: 'cone', r: 3.9, w: 68, amount: 20, push: 11, up: 3.5, word: 'Behind it you are safe, and it is open there.' }, () => { c.rest(t, 'spent', 1800); b.next = c.now + between(2400, 3400); });
  },
};

export const MINDS = { meter, till, clamp, stamp, turnstile };
