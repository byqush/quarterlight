// How companions walk. Nobody sends where they are: every browser lets them run after the people it sees anyway, so they cost the line nothing.
//   A machine trots beside its owner on the side away from the camera, over the ground it finds there. When the straight way is blocked it follows the
//   crumbs its owner has left behind; when that does not help either, it comes in one leap. While the owner rides, flies or fights it is not there at all.
// Owner: W19.3.
import { FLAGS, ORDER } from '../../../../shared/constants.js';
import { hash } from '../../../../shared/rng.js';
import { Space } from '../../../../shared/physics.js';
import { BENCH_REACH, PETS, kindOf } from '../../shared/defs/pets.js';
import { PET_SLOT, PROP } from '../../shared/ids.js';
import { BUILD, MINI, slotOf, stillPose } from './bodies.js';

const MOST = 12, SEEN = 46;                    // machines drawn at once, and metres from which one is
const LOST = 14, STUCK = 1.4;                  // metres behind its owner, and seconds without getting closer, after which it leaps
const SIDE = 1.15, CLEAR = 0.8;                // metres beside its owner, and the least it keeps from them
const SPOTS = [[1, 1], [-1, 1], [1, -1], [-1, -1]];     // where it may stand when its own place is taken by a wall: side, and before or behind
const CRUMBS = 40, CRUMB = 0.7;
const PULL = 22;                               // m/s²: it is small, so it falls a little more softly than people do
const TOO_NEAR = 0.75;                         // metres from the camera: then it is not drawn, it would fill the picture
const NAMES = 5, READ = 10;                    // names at once, and metres from which one is read
const STRIDE = { mutt: 6.4, moth: 5, kettle: 8, radio: 4.6, crab: 8, kite: 4 };
const FIGHT = 'arena.b';                       // public field of a player in a fight

const ease = (v, to, dt, rate) => v + (to - v) * Math.min(1, dt * rate);
const turn = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2; return d; };

/** hop(f) hears of every leap and landing out of nowhere. scent() -> { x, y, z } of the lost thing its owner is being pulled to, or null. */
export function createFollow(folk, bodies, { scent, hop }) {
  const { app } = folk, { engine, player } = app, { THREE, scene, camera } = engine, { h } = app.ui;
  const pets = new Map(), spare = new Map(), group = new THREE.Group(), eye = new THREE.Vector3(), spot = { x: 0, y: 0, d: 0, front: false };
  const space = new Space(null, app.physics.colliders), probe = { x: 0, y: 0, z: 0, width: 0.26, height: 0.4 };
  const known = new Map();                     // user id -> kind they had when we last looked, to see who has just been given one
  const layer = h('div.folk-pet-names.layer.is-hud', { 'aria-hidden': 'true' }), plates = [];
  let list = [], near = null, frame = 0, wait = 0, entered = 0;
  group.name = 'folk.pets';
  scene.add(group);
  app.ui.root.prepend(layer);

  /** Height of the ground below a point, NaN when there is none within max metres. */
  function ground(x, y, z, max) {
    probe.x = x; probe.y = y; probe.z = z;
    const d = space.drop(probe, max);
    return d > max - 0.002 ? NaN : y - d;
  }

  // ── who has one ─────────────────────────────────────────────────────────
  function add(p, kind) {
    const pool = spare.get(kind), b = pool?.pop() ?? bodies.make(kind), n = hash(p.id);
    if (!b.lit) { b.lit = true; engine.lit(b.mesh, { every: 260 }); }
    const f = {
      p, kind, b, build: BUILD[kind], name: '', n, lane: n % 2 ? 1 : -1, x: p.x, y: p.y, z: p.z, vx: 0, vz: 0, vy: 0, yaw: p.yaw, floor: p.y, size: 0, hidden: true, flying: BUILD[kind].hover > 0,
      going: false, still: 0, placed: false, sx: 0, sz: 0, k: 1, direct: true, stuck: 0, think: (n % 7) * 0.02, gx: 0, gz: 0,
      crumbs: new Float32Array(CRUMBS * 3), head: 0, tail: 0, leap: null, wantsHop: 0, joy: 0, joyUntil: 0, spot: 0, home: 0, fresh: true, feel: false, dance: false, crowded: false, tight: false, late: 0, px: -1, py: -1, sitUntil: 0, lead: false, alert: 0, named: 0, pose: stillPose(), d: 0, plate: null,
    };
    f.pose.t = (n % 100) / 7;
    group.add(b.mesh);
    b.mesh.visible = false;
    pets.set(p.id, f);
    return f;
  }
  function drop(f) {
    if (pets.get(f.p.id) === f) pets.delete(f.p.id);
    unname(f);
    f.b.mesh.removeFromParent();
    const pool = spare.get(f.kind) ?? [];
    if (!spare.has(f.kind)) spare.set(f.kind, pool);
    if (pool.length < 2) pool.push(f.b); else f.b.dispose();
    if (near === f) near = null;
  }

  /** Four times a second: the nearest people with a companion get one on this screen. */
  function choose() {
    eye.setFromMatrixPosition(camera.matrixWorld);
    const all = app.players.all(), want = [];
    for (const p of all) {
      const kind = kindOf(p.equipped?.[PET_SLOT]?.item);
      if (kind && bodies.has(kind) && p.y > -1000) { p._pet = p.me ? -1 : p.distance; if (p._pet < SEEN) want.push(p); }
      if (!kind) known.set(p.id, null);
    }
    want.sort((a, b) => a._pet - b._pet);
    want.length = Math.min(want.length, MOST);
    for (const f of [...pets.values()]) if (!want.includes(f.p) || kindOf(f.p.equipped?.[PET_SLOT]?.item) !== f.kind) drop(f);
    for (const p of want) {
      let f = pets.get(p.id);
      if (!f) { f = add(p, kindOf(p.equipped[PET_SLOT].item)); arrive(f); }
      const name = p.equipped[PET_SLOT].meta?.name ?? PETS[f.kind].name;
      if (name !== f.name) { if (f.name) f.named = engine.time + 4; f.name = name; if (f.plate) f.plate.textContent = name; }
    }
    list = [...pets.values()];
    space.voxels = app.voxels.world;
  }

  /** The first moment: somebody who has just been given one sees it hop off the bench; everybody else finds it standing there already. */
  function arrive(f) {
    const { p } = f, fresh = known.has(p.id) && known.get(p.id) !== f.kind;
    known.set(p.id, f.kind);
    beside(f);
    if (!fresh || engine.time - entered < 2) { f.hidden = hides(f); f.size = f.hidden ? 0 : 1; return; }
    f.named = engine.time + 6;
    f.hidden = false;
    const bench = app.props.all(PROP.bench).find(b => Math.hypot(b.x - p.x, b.z - p.z) < BENCH_REACH + 2);
    if (bench) {
      const at = slotOf(f.kind), c = Math.cos(bench.yaw), s = Math.sin(bench.yaw);
      f.x = bench.x + at[0] * c + at[2] * s; f.y = bench.y + at[1]; f.z = bench.z + at[2] * c - at[0] * s; f.size = MINI;
      leap(f, 0.95, 0.8);
    } else { f.size = 0.1; f.vy = 4; }
  }

  // ── where it wants to be ────────────────────────────────────────────────
  /** The side of its owner that is away from the camera and from what is aimed at. */
  function sideOf(f) { return f.p.me && app.camera.side ? -app.camera.side : f.lane; }
  function offer(f, right, ahead) {
    const spot = SPOTS[f.spot];
    right *= spot[0];
    if (spot[1] < 0) ahead = -Math.max(0.6, Math.abs(ahead));
    const s = Math.sin(f.p.yaw), c = Math.cos(f.p.yaw);
    f.sx = c * right - s * ahead; f.sz = -s * right - c * ahead;
  }
  /** Straight to a place beside the owner, for whoever has to be there at once. */
  function beside(f) {
    const { p } = f;
    offer(f, sideOf(f) * SIDE, 0.2);
    f.gx = p.x + f.sx; f.gz = p.z + f.sz;
    think(f);
    f.x = p.x + f.sx * f.k; f.z = p.z + f.sz * f.k; f.y = p.y;
    const g = ground(f.x, p.y + 1.1, f.z, 6);
    f.floor = Number.isNaN(g) ? p.y : g;
    f.y = f.floor + f.build.hover;
    f.vx = f.vz = f.vy = 0; f.head = f.tail = 0; f.leap = null; f.stuck = 0; f.yaw = p.yaw;
  }
  function leap(f, seconds, high) { f.leap = { x: f.x, y: f.y, z: f.z, t: 0, seconds, high }; hop?.(f); }

  /** Is this a moment in which it would only be in the way? Whoever rides stays without until they stand on their feet again. */
  function hides(f) {
    const { p } = f, { mode } = p, speed = p.vx * p.vx + p.vz * p.vz;
    if (p.y < -1000 || p.extra?.[FIGHT]) return true;
    if (mode === 'glide' || mode === 'hook' || mode === 'grind' || mode === 'down') return true;
    if (mode === 'seat') return speed > 2.5 || (f.hidden && f.size < 0.5);
    if (mode === 'fly') return speed > (f.hidden ? 36 : 110);
    return false;
  }

  /** How much of the way from the owner to the wanted place is free, 0 to 1. */
  function way(f, up) {
    const { p } = f, dx = f.gx - p.x, dz = f.gz - p.z;
    let k = space.cast(p.x, p.y + up, p.z, 0.2, dx, 0, dz);
    if (k < 1) k = Math.max(0, k - 0.15);
    if (!f.flying && k > 0.3 && (p.flags & FLAGS.GROUND) && Number.isNaN(ground(p.x + dx * k, p.y + 1.1, p.z + dz * k, 2.9))) k = 0.3;
    return k;
  }
  /** A few times a second: is the way free, is there ground, does it stand in the picture? */
  function think(f) {
    const { p } = f, up = f.flying ? f.build.hover : 0.55;
    let k = way(f, up);
    f.fresh = true;
    f.crowded = f.lead && k * Math.hypot(f.gx - p.x, f.gz - p.z) < CLEAR;
    if (!f.lead) {
      if (f.spot && engine.time > f.home) { f.spot = 0; f.placed = false; f.home = engine.time + 2.5; } else if (k * SIDE < CLEAR) {
        for (let i = 1; i < SPOTS.length && k * SIDE < CLEAR; i++) {              // a wall is where it wanted to be: the other side, or behind
          f.spot = (f.spot + 1) % SPOTS.length;
          offer(f, sideOf(f) * SIDE, 0.55);
          f.gx = p.x + f.sx; f.gz = p.z + f.sz;
          k = way(f, up);
        }
        f.home = engine.time + 2.5;
      }
    }
    f.k = k;
    f.tight = !f.lead && k * SIDE < CLEAR;                                       // no room anywhere: then it waits where it is
    const dx = f.gx - p.x, dz = f.gz - p.z;
    const tx = p.x + dx * k, tz = p.z + dz * k, far = Math.hypot(tx - f.x, tz - f.z);
    f.direct = far < 0.35 || (far < 7 && Math.abs(f.y - f.build.hover - p.y) < 1.7 && space.cast(f.x, Math.max(f.y - f.build.hover, p.y) + up, f.z, 0.14, tx - f.x, 0, tz - f.z) === 1);
    if (f.direct) f.tail = f.head;
    if (f.placed) {                                                             // it never settles down in the middle of the picture
      const s = Math.sin(p.yaw), c = Math.cos(p.yaw), rx = f.x - p.x, rz = f.z - p.z, ahead = -rx * s - rz * c, right = rx * c - rz * s;
      if (!f.lead && ahead > 0.1 && Math.abs(right) < ahead * 0.62) f.placed = false;
    }
  }

  function aim(f, dt, speed) {
    const { p } = f, lost = p.me ? scent() : null, moving = speed > 0.6;
    f.lead = Boolean(lost);
    if (lost && f.alert <= 0 && !f.crowded) {                                   // ahead of its owner towards the thing, but never out of sight; at last beside the thing
      const dx = lost.x - p.x, dz = lost.z - p.z, d = Math.hypot(dx, dz) || 1, close = d < 2, reach = close ? d : Math.min(4.2, d - 0.75), beside = close ? 0.85 * f.lane : 0;
      f.gx = p.x + dx / d * reach - dz / d * beside; f.gz = p.z + dz / d * reach + dx / d * beside;
      f.placed = true; f.still = d < 5 ? f.still + dt : 0;
      return;
    }
    if (moving) { f.still = 0; f.placed = false; offer(f, sideOf(f) * SIDE, 0.55); } else {
      f.still += dt;
      if (!f.placed) {
        f.placed = true;
        const first = p.me && app.camera.mode === 'first', work = p.flags & FLAGS.BUILDING;
        offer(f, sideOf(f) * (work ? 1.5 : 1.2), work ? -0.9 : first ? 1.35 : 0.65);
      }
    }
    f.gx = p.x + f.sx; f.gz = p.z + f.sz;
  }

  // ── one step ────────────────────────────────────────────────────────────
  function trail(f) {
    const { p, crumbs: c } = f, i = ((f.head - 1 + CRUMBS) % CRUMBS) * 3;         // the last one also counts when it has been reached: whoever stands leaves no more
    if ((c[i] - p.x) ** 2 + (c[i + 2] - p.z) ** 2 < CRUMB * CRUMB) return;
    const o = (f.head % CRUMBS) * 3;
    c[o] = p.x; c[o + 1] = p.y; c[o + 2] = p.z;
    f.head++;
    if (f.head - f.tail > CRUMBS) f.tail = f.head - CRUMBS;
  }

  function step(f, dt) {
    const { p, pose, build } = f, speed = Math.hypot(p.vx, p.vz), hidden = hides(f);
    pose.t += dt;
    if (hidden !== f.hidden) {
      f.hidden = hidden;
      if (!hidden) { beside(f); f.vy = f.flying ? 0 : 4.5; f.size = Math.max(f.size, 0.15); hop?.(f); }
    }
    f.size = ease(f.size, f.hidden ? 0 : 1, dt, f.leap ? 4 : 9);
    if (f.hidden) { if (f.size < 0.05) return; draw(f, dt, 0); return; }

    aim(f, dt, speed);
    trail(f);
    if ((f.think -= dt) <= 0) { f.think = f.still > 4 ? 0.8 : p.me ? 0.16 : 0.3; think(f); }
    if (f.leap) { fly(f, dt); draw(f, dt, 0); return; }

    // the next point on the way: the place itself, or the oldest crumb
    let tx = p.x + (f.gx - p.x) * f.k, tz = p.z + (f.gz - p.z) * f.k;
    const toOwner = Math.hypot(p.x - f.x, p.z - f.z), high = Math.abs(p.y + build.hover - f.y);
    if (!f.direct && f.tail < f.head) {
      const o = (f.tail % CRUMBS) * 3;
      tx = f.crumbs[o]; tz = f.crumbs[o + 2];
      if ((tx - f.x) ** 2 + (tz - f.z) ** 2 < 0.3) f.tail++;
    }
    const dx = tx - f.x, dz = tz - f.z, far = Math.hypot(dx, dz), top = Math.min(13, Math.max(2.8, speed * 1.35 + 1.2));
    f.going = far > (f.going ? 0.14 : 0.42) && f.alert <= 0 && !(f.tight && toOwner < 2.2 && toOwner > 0.7);
    // It keeps step with its owner and only makes up what is missing, otherwise it would trail behind by as much as they are fast.
    const along = f.direct && speed > 0.6 && f.alert <= 0 ? 1 : 0, v = f.going ? Math.min(far * 4.2, top) : 0;
    let wx = (far > 0.01 ? dx / far * v : 0) + p.vx * along, wz = (far > 0.01 ? dz / far * v : 0) + p.vz * along;
    const wish = Math.hypot(wx, wz), most = top + 2;
    if (wish > most) { wx *= most / wish; wz *= most / wish; }
    f.vx = ease(f.vx, wx, dt, 8); f.vz = ease(f.vz, wz, dt, 8);
    const now = Math.hypot(f.vx, f.vz);
    f.stuck = (toOwner > 3 || high > 2.2) && (p.flags & FLAGS.GROUND) && now < 0.7 ? f.stuck + dt : 0;
    if (toOwner > LOST || f.stuck > STUCK || f.y < p.y - 9) {
      f.stuck = 0;
      if (toOwner > LOST + 8 || high > 9) { beside(f); f.size = 0.15; f.vy = f.flying ? 0 : 4.5; hop?.(f); } else leap(f, 0.55, 1.5);
      draw(f, dt, 0);
      return;
    }
    f.x += f.vx * dt; f.z += f.vz * dt;
    if (p.vy > 5 && p.mode === 'air' && f.wantsHop === 0 && now < 9) f.wantsHop = 0.16;       // jumps are catching
    rise(f, dt);
    draw(f, dt, now);
  }

  /** Feet on the ground, or wings above it. */
  function rise(f, dt) {
    const { p, build } = f, float = p.mode === 'zero' || p.mode === 'swim' || p.mode === 'fly';
    if (f.fresh || f.vy !== 0 || (f.vx * f.vx + f.vz * f.vz > 0.01 && (f.feel = !f.feel))) {             // whoever sits still need not feel for the ground in every frame
      const g = ground(f.x + f.vx * 0.12, Math.min(f.y - build.hover, p.y + 1) + 1.15, f.z + f.vz * 0.12, 7);
      if (!Number.isNaN(g)) f.floor = g; else if (float || f.flying) f.floor = p.y; else f.floor = -1e4;
      f.fresh = false;
    }
    if (f.flying || float) {
      const to = (float ? p.y : Math.max(f.floor, p.y - 1.2)) + (f.flying ? build.hover : 0.55) + Math.sin(f.pose.t * 1.7) * 0.07;
      f.y = ease(f.y, to, dt, 3.5);
      f.vy = 0;
      f.pose.air = ease(f.pose.air, f.flying ? 0 : 0.7, dt, 5);
      return;
    }
    const step = f.floor - f.y, standing = f.vy === 0 && step > -0.3;
    if (standing) {
      if (f.wantsHop > 0 && (f.wantsHop -= dt) <= 0) { f.wantsHop = -0.5; f.vy = 6; } else if (step > 0.3) f.vy = Math.sqrt(2 * PULL * (step + 0.28)); else f.y = ease(f.y, f.floor, dt, 18);
    }
    if (f.wantsHop < 0 && (f.wantsHop += dt) >= 0) f.wantsHop = 0;
    if (!standing || f.vy !== 0) {
      f.vy -= PULL * dt;
      f.y += f.vy * dt;
      if (f.vy < 0 && f.y <= f.floor) { f.y = f.floor; f.vy = 0; f.pose.beat = 1; }
    }
    f.pose.air = ease(f.pose.air, f.vy === 0 ? 0 : 1, dt, 14);
  }

  function fly(f, dt) {
    const l = f.leap, { p } = f, k = Math.min(1, (l.t += dt) / l.seconds), tx = p.x + (f.gx - p.x) * f.k, tz = p.z + (f.gz - p.z) * f.k, g = ground(tx, p.y + 1.1, tz, 5);
    const ty = (Number.isNaN(g) ? p.y : g) + f.build.hover, ox = f.x, oz = f.z;
    f.x = l.x + (tx - l.x) * k; f.z = l.z + (tz - l.z) * k; f.y = l.y + (ty - l.y) * k + l.high * 4 * k * (1 - k);
    f.vx = (f.x - ox) / Math.max(dt, 0.001); f.vz = (f.z - oz) / Math.max(dt, 0.001);
    f.pose.air = 1;
    if (k === 1) { f.leap = null; f.vx = f.vz = f.vy = 0; f.head = f.tail = 0; f.floor = ty - f.build.hover; f.pose.beat = 1; f.direct = true; }
  }

  const beatOf = () => { const b = app.audio.music.beat(); return b.bpm > 0 ? (1 - b.phase) ** 3 : 0; };

  function draw(f, dt, speed) {
    const { p, pose, b: { mesh } } = f, t = engine.time, dance = f.dance || danceFloor, calm = folk.calm();
    f.joy = t < f.joyUntil ? 1 : 0;
    if (f.alert > 0) f.alert -= dt;
    const resting = f.still > 3.2 && speed < 0.2 && !f.leap, away = resting && (p.flags & FLAGS.AWAY) !== 0, lost = f.lead ? scent() : null;
    const atThing = lost && speed < 0.4 && (lost.x - f.x) ** 2 + (lost.z - f.z) ** 2 < 12;
    pose.pace = ease(pose.pace, Math.min(1, speed / 4.6), dt, 10);
    pose.gait += speed * dt * STRIDE[f.kind];
    pose.joy = ease(pose.joy, dance ? Math.max(f.joy, 0.45) : f.joy, dt, 6);
    pose.sleep = ease(pose.sleep, away && !f.joy ? 1 : 0, dt, 2);
    pose.sit = ease(pose.sit, (resting || t < f.sitUntil) && !dance && !f.joy && !lost && !away ? 1 : 0, dt, 5);
    pose.point = ease(pose.point, atThing || f.alert > 0 ? 1 : 0, dt, 7);
    pose.beat = Math.max(ease(pose.beat, 0, dt, 7), !calm && !away && (dance || (f.kind === 'radio' && resting)) ? beatOf() * (dance ? 1 : 0.6) : 0);

    // the body turns where it goes, the head to whoever matters
    let goal = f.yaw;
    if (speed > 0.5) {
      goal = Math.atan2(-f.vx, -f.vz);
      if (f.kind === 'crab') goal += Math.abs(turn(f.yaw, goal + Math.PI / 2)) < Math.PI / 2 ? Math.PI / 2 : -Math.PI / 2;
    } else if (lost) goal = Math.atan2(f.x - lost.x, f.z - lost.z); else if (f.still > 0.7) goal = Math.atan2(f.x - p.x, f.z - p.z) + f.lane * 0.35;
    f.yaw += turn(f.yaw, goal) * Math.min(1, dt * (speed > 0.5 ? 9 : 4));
    const facing = lost || speed > 1.5 ? 0 : Math.max(-0.85, Math.min(0.85, turn(f.yaw, Math.atan2(f.x - p.x, f.z - p.z))));
    pose.look = ease(pose.look, away ? 0 : facing + (resting ? Math.sin(pose.t * 0.4) * 0.12 : 0), dt, 4);
    pose.nod = ease(pose.nod, lost ? -0.5 : resting && !f.flying ? 0.55 : 0, dt, 3);

    f.d = Math.hypot(f.x - eye.x, f.y + 0.4 - eye.y, f.z - eye.z);
    mesh.visible = f.size > 0.05 && f.d > TOO_NEAR;
    if (!mesh.visible) return;
    mesh.castShadow = f.d < 22;
    mesh.position.set(f.x, f.y, f.z);
    mesh.rotation.y = f.yaw;
    mesh.scale.setScalar(f.size);
    f.b.pose(pose);
  }

  // ── names, and the one that can be stroked ──────────────────────────────
  function unname(f) { if (f.plate) { f.plate.classList.remove('on'); plates.push(f.plate); f.plate = null; f.px = -1; } }
  function label(f, on) {
    if (!on) { unname(f); return; }
    if (!f.plate) { f.plate = plates.pop() ?? layer.appendChild(h('span')); f.plate.textContent = f.name; }
    folk.project(f.x, f.y + f.build.tall * f.size + 0.16, f.z, spot);
    const x = spot.front ? Math.round(spot.x * 2) / 2 : -1, y = Math.round(spot.y * 2) / 2;
    if (x === f.px && y === f.py) return;                                       // the page is only touched when something has moved
    if ((x === -1) !== (f.px === -1)) f.plate.classList.toggle('on', x !== -1);
    f.px = x; f.py = y;
    f.plate.style.transform = `translate(-50%, -100%) translate(${x}px, ${y}px)`;
  }
  /** Who stands still and looks down at one of them. */
  function pick() {
    near = null;
    if (player.vx * player.vx + player.vz * player.vz > 2.5) return;
    const flat = Math.cos(player.pitch), lx = -Math.sin(player.yaw) * flat, ly = Math.sin(player.pitch), lz = -Math.cos(player.yaw) * flat, ey = player.y + 1.62;
    let best = 0.7;
    for (let i = 0; i < list.length; i++) {
      const f = list[i], dx = f.x - player.x, dy = f.y + (f.flying ? 0 : 0.4) - ey, dz = f.z - player.z, d = Math.hypot(dx, dy, dz) || 1;
      if (f.hidden || f.leap || d > 2.7) continue;
      const s = (dx * lx + dy * ly + dz * lz) / d;
      if (s > best) { best = s; near = f; }
    }
  }

  /** Whoever is far away or sits still is moved less often than every frame; one's own always. */
  const strideOf = f => (f.p.me || f.leap || f.vy !== 0 ? 1 : f.still > 5 ? 3 : f.d > 13 ? 2 : 1);
  let danceFloor = false;
  engine.onUpdate(dt => {
    if (!entered) return;
    if ((wait -= dt) <= 0) { wait = 0.25; choose(); }
    if (!list.length) return;
    dt = Math.min(dt, 0.05);
    frame++;
    eye.setFromMatrixPosition(camera.matrixWorld);
    if (frame % 4 === 0) pick();
    let shown = 0;
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      f.late += dt;
      if ((frame + f.n) % strideOf(f) === 0) { step(f, Math.min(f.late, 0.05)); f.late = 0; }
      const read = f.b.mesh.visible && f.size > 0.6 && f.d < READ && shown < NAMES && (!f.p.me || near === f || engine.time < f.named);
      if (read) shown++;
      if (read || f.plate) label(f, read);
    }
  }, ORDER.ENTITIES + 5);

  app.bus.on('world:enter', () => { entered = engine.time; wait = 0; danceFloor = app.store.get('world')?.slug === 'float'; });
  app.bus.on('world:leave', () => { entered = 0; near = null; for (const f of [...pets.values()]) drop(f); list = []; known.clear(); for (const pool of spare.values()) for (const b of pool) b.dispose(); spare.clear(); });
  app.bus.on('player:leave', ({ player: p }) => { const f = pets.get(p.id); if (f) { drop(f); list = [...pets.values()]; } known.delete(p.id); });
  app.bus.on('player:update', ({ patch }) => { if ('equipped' in patch) wait = 0; });

  return {
    of: userId => pets.get(userId) ?? null,
    get list() { return list; },
    /** The machine somebody stands before and looks at, or null. */
    near: () => near,
    /** It is glad for a while: stroked, or somebody beside it danced. */
    cheer(userId, seconds = 2.4) { const f = pets.get(userId); if (f) f.joyUntil = engine.time + seconds; return f ?? null; },
    /** What its owner does: dance (as long as it lasts), sit, or anything else that is worth a hop. */
    copy(userId, how) {
      const f = pets.get(userId);
      if (!f) return;
      f.dance = how === 'dance';
      if (how === 'sit') f.sitUntil = engine.time + 20; else if (how === 'cheer') { f.joyUntil = engine.time + 1.3; if (f.wantsHop === 0) f.wantsHop = 0.2; }
    },
    /** It has smelled something: it stops, stares and hops once. */
    alarm(userId) { const f = pets.get(userId); if (f) { f.alert = 1.3; f.named = engine.time + 5; if (f.wantsHop === 0) f.wantsHop = 0.05; } return f ?? null; },
  };
}
