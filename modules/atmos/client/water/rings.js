// Rings on the water: who makes them, how they run and when they are gone. Every screen makes them itself from the bodies it sees.
// The pool (createRings) knows nothing about the platform, so it can be tested in Node.

export const MOST = 32;
const REACH = 70;                     // metres from the eye beyond which nobody would see one
const LOOK_MS = 66;                   // between two looks at the bodies
const BODY_HEIGHT = 1.8;
const STROKE = 0.8, STEP = 0.62;      // metres between two rings of somebody who swims, who wades
const TREAD = 1.5;                    // seconds between two rings of somebody who only stays afloat
const PLUNGE = 3;                     // metres per second downwards from which one falls into the water instead of walking in

/** Seconds until a ring has gone. A strong one runs further. */
export const lifeOf = strength => 1.5 + 1.9 * strength;
/** Metres from its middle after so many seconds: quick at first, then slower. */
export const radiusOf = age => 0.12 + 1.55 * age - 0.14 * age * age;

/**
 * At most `most` rings. data holds four numbers for each: x, z, radius, height now; the first `count` of them are alive.
 * box: x0, z0, x1, z1 around all of them, so that a shader can leave the rest of the sea alone.
 */
export function createRings(most = MOST) {
  const data = new Float32Array(most * 4), born = new Float64Array(most), power = new Float32Array(most), box = new Float32Array(4);
  let count = 0;

  function copy(from, to) {
    data[to * 4] = data[from * 4]; data[to * 4 + 1] = data[from * 4 + 1];
    born[to] = born[from]; power[to] = power[from];
  }
  const left = (i, now) => power[i] * Math.max(0, 1 - (now - born[i]) / lifeOf(power[i]));

  return {
    data, box,
    get count() { return count; },
    add(x, z, strength, now) {
      if (!Number.isFinite(x + z + strength) || strength <= 0) return;
      let slot = count;
      if (count < most) count++;
      else { slot = 0; for (let i = 1; i < most; i++) if (left(i, now) < left(slot, now)) slot = i; }       // the faintest makes room
      data[slot * 4] = x; data[slot * 4 + 1] = z; data[slot * 4 + 2] = radiusOf(0); data[slot * 4 + 3] = 0;
      born[slot] = now; power[slot] = Math.min(1, strength);
    },
    /** Lets them run, takes out what is over. */
    step(now) {
      box[0] = box[1] = Infinity; box[2] = box[3] = -Infinity;
      for (let i = 0; i < count; i++) {
        while (i < count && now - born[i] >= lifeOf(power[i])) copy(--count, i);
        if (i >= count) break;
        const age = Math.max(0, now - born[i]), rest = 1 - age / lifeOf(power[i]), o = i * 4, r = radiusOf(age), far = r + 0.4 + r * 0.25;
        data[o + 2] = r;
        data[o + 3] = power[i] * rest * rest * Math.min(1, age * 7);
        box[0] = Math.min(box[0], data[o] - far); box[1] = Math.min(box[1], data[o + 1] - far);
        box[2] = Math.max(box[2], data[o] + far); box[3] = Math.max(box[3], data[o + 1] + far);
      }
    },
    clear() { count = 0; },
  };
}

/** True while the surface at height `level` cuts through a body that stands at `feet`. */
export const wades = (feet, level) => level > feet + 0.06 && level < feet + BODY_HEIGHT + 0.1;

/** Turns the movement of everybody in the room into rings. */
export function createBodies(app, a, rings) {
  const seen = new Map(), at = [0, 0, 0], splash = { count: 0, scale: 1 };
  let last = 0, round = 0;

  function look(p, dt, now) {
    let s = seen.get(p.id);
    if (!s) seen.set(p.id, s = { way: 0, rest: 0, side: 1, wet: true, fall: 0, round: 0 });      // whoever is met in the water did not just jump in
    s.round = round;
    const level = a.columns.water(p.x, p.z), wet = level >= 0 && wades(p.y, level);
    if (!wet) {
      if (level < 0 || p.y > level) { s.wet = false; s.fall = Math.min(p.vy, s.fall * 0.6); }      // the fastest moment of the fall counts, not the last one
      return;
    }
    const fall = Math.min(p.vy, s.fall), speed = Math.hypot(p.vx, p.vz);
    s.fall = 0;
    if (!s.wet) {
      s.wet = true; s.way = s.rest = 0;
      if (fall < -PLUNGE) plunge(p, level, Math.min(1, -fall / 13), now); else rings.add(p.x, p.z, 0.3, now);
      return;
    }
    const swims = p.mode === 'swim';
    s.rest += dt;
    if (speed > 0.5) {
      s.way += speed * dt;
      if (s.way < (swims ? STROKE : STEP)) return;
      s.way = 0; s.rest = 0; s.side = -s.side;
      const off = 0.14 * s.side / speed;                                       // left and right in turn, like legs and arms
      rings.add(p.x - p.vz * off, p.z + p.vx * off, Math.min(0.75, (swims ? 0.3 : 0.24) + speed * 0.05), now);
    } else if (swims && s.rest > TREAD) { s.rest = 0; rings.add(p.x, p.z, 0.22, now); }
  }

  function plunge(p, level, hard, now) {
    rings.add(p.x, p.z, 0.5 + hard * 0.5, now);
    rings.add(p.x, p.z, 0.3 + hard * 0.4, now + 0.22);
    if (p.me) return;                                                          // the kernel throws up the drops of one's own body
    at[0] = p.x; at[1] = level; at[2] = p.z;
    splash.count = Math.round(8 + hard * 26); splash.scale = 0.7 + hard * 0.7;
    app.fx.burst('splash', at, splash);
  }

  return {
    /** t: seconds on the clock of the rings. */
    tick(t) {
      const ms = t * 1000;
      if (ms - last < LOOK_MS) return;
      const dt = Math.min(0.25, (ms - last) / 1000), eye = app.engine.camera.position, everybody = app.players.all();
      last = ms; round++;
      for (let i = 0; i < everybody.length; i++) {
        const p = everybody[i];
        if (Math.abs(p.x - eye.x) < REACH && Math.abs(p.z - eye.z) < REACH) look(p, dt, t);
      }
      for (const [id, s] of seen) if (s.round !== round) seen.delete(id);
    },
    clear() { seen.clear(); },
  };
}
