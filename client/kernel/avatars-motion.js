// Decides every frame how a body moves: which pose, how poses melt into each other, where the feet are in their step,
// how far the body lags behind the eyes, how cloth and hair trail, and what the face does. No three.js in here.
import { FLAGS } from '../../shared/constants.js';
import { B, BONES, carry, POSE, DX, SMILE, OPEN, BROW, SHUT, toQuats, blendQuat, putQuat, solve, makeRig } from './avatars-rig.js';
import { clamp, mix, ramp } from './avatars-mesh.js';
import * as poses from './avatars-poses.js';
import { emoteOf } from './avatars-emotes.js';

const PI2 = Math.PI * 2, EXTRA = POSE - DX;                                // hips offset and face values follow the angles
const wrap = a => { a %= PI2; return a > Math.PI ? a - PI2 : a < -Math.PI ? a + PI2 : a; };
const toward = (v, goal, rate, dt) => v + (goal - v) * (1 - Math.exp(-rate * dt));
const STATES = { fly: poses.fly, swim: poses.swim, crawl: poses.crawl, climb: poses.climb, glide: poses.glide, seat: poses.seat, zero: poses.zero, down: poses.down, slide: poses.slide, grind: poses.grind, hook: poses.hook };
const SLOW = { down: 0.32, seat: 0.3, glide: 0.24, fly: 0.24, swim: 0.3, crawl: 0.3, zero: 0.35 };
const GRIPS = new Set(['ground', 'air', 'zero', 'seat', 'grind', 'slide']);  // states in which a hand can keep holding something up
const FREE = ['ground', 'air'];
const STANDS = new Set(['ground', 'seat', 'slide', 'down']);                // states with a floor under the body
const FEET = [B.footR, B.footL], SOLE = [-0.14, 0.06];                     // under the ball and under the heel
const GRACE = 0.45;                                                        // other people are drawn a little in the past: a move may be told before its owner is seen to stand still
const REST_BPM = 112;                                                      // what people dance to when no music plays

/** Two poses melting: keeps what was shown when the pose changed and fades from there. */
class Melt {
  constructor() {
    this.q = new Float32Array(BONES * 4); this.q0 = new Float32Array(BONES * 4); this.goal = new Float32Array(BONES * 4); this.next = new Float32Array(BONES * 4);
    this.x = new Float32Array(EXTRA); this.x0 = new Float32Array(EXTRA);
    this.fade = 1; this.time = 1;
  }
  start(seconds) { this.q0.set(this.q); this.goal.set(this.q); this.x0.set(this.x); this.fade = 0; this.time = seconds; }
  show(pose, dt) {
    const { q, q0, goal, next, x, x0 } = this;
    toQuats(pose, next);
    // The same turn has two quaternions. Staying with the one next to the last keeps fast limbs from changing their way halfway.
    for (let o = 0; o < next.length; o += 4) {
      const sign = goal[o] * next[o] + goal[o + 1] * next[o + 1] + goal[o + 2] * next[o + 2] + goal[o + 3] * next[o + 3] < 0 ? -1 : 1;
      for (let i = o; i < o + 4; i++) goal[i] = next[i] * sign;
    }
    this.fade = Math.min(1, this.fade + dt / this.time);
    const k = this.fade * this.fade * (3 - 2 * this.fade);
    for (let o = 0; o < goal.length; o += 4) {
      const a = mix(q0[o], goal[o], k), b = mix(q0[o + 1], goal[o + 1], k), c = mix(q0[o + 2], goal[o + 2], k), d = mix(q0[o + 3], goal[o + 3], k), l = 1 / (Math.hypot(a, b, c, d) || 1);
      q[o] = a * l; q[o + 1] = b * l; q[o + 2] = c * l; q[o + 3] = d * l;
    }
    for (let i = 0; i < EXTRA; i++) x[i] = mix(x0[i], pose[DX + i], k);
  }
}
/** How far a trunk bone nods, from its quaternion. */
const nodOf = (q, b) => Math.asin(clamp(2 * (q[b * 4 + 3] * q[b * 4] - q[b * 4 + 1] * q[b * 4 + 2]), -1, 1));

export class Animator {
  /** clock: server time in ms, so that dances run in step on every screen. beat: () => { bpm, beat, phase } or null. */
  constructor(pivots, { clock = () => performance.now(), beat = null, seed = Math.random(), flare = 0 } = {}) {
    this.clock = clock;
    this.beatOf = beat;
    this.pose = new Float32Array(POSE);
    this.pose2 = new Float32Array(POSE);
    this.base = new Melt();
    this.act = new Melt();
    this.out = new Float32Array(BONES * 4);
    this.offset = new Float32Array(EXTRA);
    this.face = { shut: 0, open: 0, brow: 0, smile: 0, gazeX: 0, gazeY: 0 };
    this.s = { t: seed * 100, v: 0, vy: 0, phase: seed, crouch: 0, dirX: 0, dirZ: -1, turn: 0, land: 0, glance: 0, stroke: 0, flap: 0, lookYaw: 0, lookPitch: 0, bank: 0, climb: 0, beat: 0, role: 0, scale: 1, mate: 1, shoulder: 0, hip: 0 };
    this.state = '';
    this.bodyYaw = this.lastYaw = 0;
    this.travel = null;                                                    // world direction of the last steps
    this.falling = 0; this.sat = 0; this.turning = false;
    this.emote = null; this.weight = 0; this.age = 0; this.loop = false; this.ending = false; this.since = null; this.grace = 0;
    this.facing = null; this.mate = 0; this.gaze = 1;
    this.grip = [0, 0]; this.wantGrip = [false, false];
    this.cape = 0; this.capeV = 0; this.hair = 0; this.hairV = 0; this.sway = 0;
    this.blinkIn = 1 + seed * 3; this.blink = 0; this.glanceIn = 2 + seed * 4; this.glanceTo = 0;
    this.fresh = true;
    this.probe = [0, 0, 0];
    this.skeleton(pivots, flare);
  }

  /** Joints of a new figure; flare: how far wide clothes push the hanging arms out. */
  skeleton(pivots, flare) {
    this.flare = flare;
    this.rig = makeRig(pivots);
    this.s.shoulder = pivots[B.armR * 3];
    this.s.hip = pivots[B.legR * 3];
  }

  /**
   * startedAt: server time at which the move began, so that every screen shows the same moment of it. face: the yaw a move of the whole body keeps while its
   * owner looks around. role and mate (size of the other body): for two people.
   */
  play(name, { loop, startedAt, role = 0, face = null, mate = 0 } = {}) {
    const move = emoteOf(name);
    if (!move) return false;
    if (this.emote && this.weight > 0.02) this.act.start(0.22);
    else this.act.fade = 1;
    this.emote = move;
    this.s.role = role;
    this.loop = loop ?? !!move.loop;
    this.since = Number.isFinite(startedAt) ? startedAt : null;
    this.age = this.since === null ? 0 : Math.max(0, (this.clock() - this.since) / 1000);
    this.grace = GRACE;
    this.facing = move.full && Number.isFinite(face) ? face : null;
    this.mate = mate > 0 ? mate : 0;
    this.ending = !this.loop && this.age > move.ms / 1000;
    return true;
  }
  stop() { this.ending = true; }

  /** m: what the player does. px, pz: where the body stands, to know which way it really moves. scale: size of the figure. */
  update(dt, m, px, pz, scale) {
    dt = Math.min(dt, 0.25);
    const s = this.s, flags = m.flags | 0, yaw = m.yaw || 0;
    s.t += dt;
    s.scale = scale; s.mate = this.mate || scale;
    s.lookPitch = clamp(m.pitch || 0, -1.4, 1.4);
    s.vy = m.vy || 0;
    const speed = Math.abs(m.speed || 0) / scale;
    s.v = this.fresh ? speed : toward(s.v, speed, 14, dt);
    if (s.v < 0.02) s.v = 0;
    s.crouch = toward(s.crouch, flags & FLAGS.CROUCH ? 1 : 0, 13, dt);
    this.follow(dt, m, px, pz, speed);

    const state = this.stateOf(m.mode, flags);
    if (state !== this.state) this.enter(state);
    this.heading(dt, yaw, speed);
    this.clocks(dt, speed);

    const p = this.pose;
    p.fill(0);
    (state === 'ground' ? poses.ground : state === 'air' ? poses.air : STATES[state])(p, s);
    this.habits(p, dt, flags);
    this.base.show(p, dt);
    this.perform(dt, state, speed);
    this.trail(dt, state, m);
    this.expression(dt, flags);
    this.fresh = false;
    const o = this.offset;
    solve(this.rig, this.out, o[0], o[1], o[2], wrap(this.bodyYaw - yaw), scale);
    const under = STANDS.has(state) ? this.sunk() : 0;
    if (under > 0.004 * scale) solve(this.rig, this.out, o[0], o[1] + under / scale, o[2], wrap(this.bodyYaw - yaw), scale);
  }

  /** How deep the lowest foot is in the floor. Happens for moments while one pose melts into another; the body is lifted by as much. */
  sunk() {
    let low = 0;
    for (const foot of FEET) for (const z of SOLE) low = Math.min(low, carry(this.rig, foot, this.rig.pivots[foot * 3], 0, z, this.probe)[1]);
    return -low;
  }

  stateOf(mode, flags) {
    if (mode === 'swim') return this.s.v > (this.state === 'crawl' ? 0.8 : 1.3) ? 'crawl' : 'swim';
    if (STATES[mode]) return mode;
    return flags & FLAGS.GROUND ? 'ground' : 'air';
  }

  enter(state) {
    const from = this.state;
    if (from === 'air' && state === 'ground') this.s.land = clamp((-this.falling - 3) / 15, 0.12, 1);
    if (state === 'seat') this.sat = 0;
    if (!this.fresh) this.base.start(from === 'air' && state === 'ground' ? 0.1 : state === 'air' ? 0.14 : SLOW[state] ?? SLOW[from] ?? 0.18);
    this.state = state;
    this.falling = 0;
  }

  /** Direction of travel from the way the body has really gone since the last call. */
  follow(dt, m, px, pz, speed) {
    const dx = px - this.px, dz = pz - this.pz, way = Math.hypot(dx, dz);
    this.px = px; this.pz = pz;
    if (way > 3 + speed * dt * 3) this.bodyYaw = m.yaw || 0;                   // sent somewhere else: arrive facing the right way
    if (speed < 0.3) this.travel = null;
    else if (way > speed * dt * 0.3 && way < 3 + speed * dt * 3) {
      const to = Math.atan2(-dx, -dz);
      this.travel = this.travel === null ? to : this.travel + wrap(to - this.travel) * (1 - Math.exp(-16 * dt));
    }
    if (this.state === 'air') this.falling = Math.min(this.falling, m.vy || 0);
  }

  heading(dt, yaw, speed) {
    const s = this.s, spin = this.fresh ? 0 : wrap(yaw - this.lastYaw) / Math.max(dt, 0.001);
    s.bank = toward(s.bank, clamp(spin * 0.16, -0.55, 0.55), 6, dt);
    this.lastYaw = yaw;
    if (this.fresh) this.bodyYaw = yaw;
    let off = wrap(yaw - this.bodyYaw), pivoting = 0;
    const faces = this.facing !== null && !!this.emote && !this.ending && this.state === 'ground' && speed < 0.6;
    if (faces) { this.bodyYaw += wrap(this.facing - this.bodyYaw) * (1 - Math.exp(-14 * dt)); this.turning = false; } else if (this.state === 'ground' || this.state === 'air') {
      if (speed > 0.4) {
        let aside = this.travel === null ? 0 : wrap(this.travel - yaw);
        const back = Math.abs(aside) > 1.75;
        if (back) aside = wrap(aside + Math.PI);
        const to = yaw + clamp(aside, -0.95, 0.95) * 0.85;
        this.bodyYaw += wrap(to - this.bodyYaw) * (1 - Math.exp(-13 * dt));
        const rel = this.travel === null ? 0 : wrap(this.travel - this.bodyYaw);
        s.dirX = toward(s.dirX, -Math.sin(rel), 18, dt); s.dirZ = toward(s.dirZ, -Math.cos(rel), 18, dt);
        this.turning = false;
      } else if (this.state === 'ground') {
        if (Math.abs(off) > 0.85) this.turning = true;
        if (this.turning) {
          const turn = Math.sign(off) * Math.min(Math.abs(off), Math.max(3.4, Math.abs(off) * 6.5) * dt);
          this.bodyYaw += turn; pivoting = 1;
          if (Math.abs(off - turn) < 0.06) this.turning = false;
        }
      }
    } else if (this.state === 'seat') {
      // In a moving vehicle the seat turns with its driver; on a bench only the head turns.
      this.sat += dt;
      if (this.sat < 0.35 || speed > 0.5) this.bodyYaw = yaw;
    } else if (this.state !== 'down') this.bodyYaw += off * (1 - Math.exp(-9 * dt));
    off = wrap(yaw - this.bodyYaw);
    s.turn = toward(s.turn, pivoting, 12, dt);
    // Whoever dances and walks the camera around to look at himself does not twist his neck: beyond the shoulder the head goes back to the middle.
    this.gaze = toward(this.gaze, faces ? 1 - ramp(1.5, 2.3, Math.abs(off)) : 1, 9, dt);
    s.lookYaw = clamp(off, -1.3, 1.3) * this.gaze;
  }

  clocks(dt, speed) {
    const s = this.s;
    s.phase = (s.phase + (poses.cadence(speed) + (speed < 0.4 ? s.turn * 2.1 : 0)) * dt) % 1;
    s.stroke = (s.stroke + mix(3.6, 6.4, ramp(1, 5, s.v)) * dt) % PI2;
    s.flap = (s.flap + (5 + Math.min(s.v, 12)) * dt) % PI2;                 // how fast cloth flutters
    s.land *= Math.exp(-6.5 * dt);
    s.climb = (s.climb + (Math.abs(s.vy) + speed) * 3.1 * dt) % PI2;
    // Now and then somebody who stands still looks around.
    if ((this.glanceIn -= dt) < 0) { this.glanceTo = this.glanceTo ? 0 : (Math.random() - 0.5) * 1.3; this.glanceIn = this.glanceTo ? 0.9 + Math.random() * 1.8 : 2.5 + Math.random() * 5; }
    s.glance = toward(s.glance, this.turning || s.v > 0.4 ? 0 : this.glanceTo, 6, dt);
  }

  /** Small things done on top of the main pose: holding, building, typing, being away. */
  habits(p, dt, flags) {
    const s = this.s, able = GRIPS.has(this.state);
    if (this.state === 'ground') { p[B.armR * 3 + 2] += this.flare; p[B.armL * 3 + 2] -= this.flare; }
    const building = flags & FLAGS.BUILDING, typing = flags & FLAGS.TYPING && s.v < 0.5 && this.state === 'ground';
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1, on = able && (this.wantGrip[i] || (building && !i) || typing);
      const w = this.grip[i] = toward(this.grip[i], on ? 1 : 0, 11, dt);
      if (w < 0.01) continue;
      const swing = p[(i ? B.armL : B.armR) * 3] * 0.2, reachUp = building && !i ? clamp(s.lookPitch * 0.7, -0.6, 0.8) : 0;
      if (typing) poses.pull(p, side, w, 0.62, 0.02, 1.2 + Math.max(0, Math.sin(s.t * 17 + i * 2.2)) * 0.12, 0.5);
      else poses.pull(p, side, w, (building && !i ? 0.92 : 0.5) + swing + reachUp, 0.1, building && !i ? 0.62 : 1.07, 0.1);
    }
    if (typing) p[B.head * 3] -= 0.3 * this.grip[0];
    if (flags & FLAGS.AWAY && this.state === 'ground') { p[B.head * 3] -= 0.42 + Math.sin(s.t * 0.9) * 0.05; p[B.chest * 3] -= 0.08; p[SHUT] = 1; }
  }

  /** Lays the running emote over the pose. */
  perform(dt, state, speed) {
    const { out, base, act, offset, s } = this, move = this.emote;
    if (move) {
      this.keepTime(dt);
      const length = move.ms / 1000, away = move.full && (speed > 0.6 || state !== 'ground' || s.crouch > 0.5), barred = away || !(FREE.includes(state) || (state === 'seat' && !move.full));
      this.grace -= dt;
      if ((barred && this.grace <= 0) || (!this.loop && this.age > length - 0.22)) this.ending = true;
      this.weight = clamp(this.weight + (this.ending || barred ? -dt : dt) / (away ? 0.14 : 0.2), 0, 1);
      if (this.weight <= 0 && this.ending) this.emote = null;
    }
    if (!this.emote) { this.weight = 0; out.set(base.q); offset.set(base.x); return; }
    const p = this.pose2, w = this.weight * this.weight * (3 - 2 * this.weight);
    p.set(this.pose);
    if (move.dance) s.beat = this.beatNow();
    move.run(p, this.loop && !move.dance ? this.age % (move.ms / 1000 * 64) : this.age, s);
    act.show(p, dt);
    for (let b = 0; b < BONES; b++) blendQuat(base.q, act.q, b, w, out);
    for (let i = 0; i < EXTRA; i++) offset[i] = mix(base.x[i], act.x[i], w);
  }

  /** Goes on by the time between two pictures and leans towards the server's clock; after a pause (a hidden page, somebody out of sight) it catches up at once. */
  keepTime(dt) {
    this.age += dt;
    if (this.since === null) return;
    const should = (this.clock() - this.since) / 1000, late = should - this.age;
    if (should <= 0) { this.age = 0; return; }                               // it begins in a moment: wait in the first pose
    this.age = Math.max(0, this.age + (Math.abs(late) > 0.3 ? late : late * (1 - Math.exp(-3 * dt))));
  }

  beatNow() {
    const b = this.beatOf?.();
    if (b && b.bpm > 0 && Number.isFinite(b.beat)) return b.beat + (b.phase || 0);
    return (this.clock() / 60000 * REST_BPM) % 4096;
  }

  /** Cloak, hair and tail follow with a delay. Their angles are measured against gravity, not against the body. */
  trail(dt, state, m) {
    const { s, out } = this, lean = nodOf(out, B.hips) + nodOf(out, B.chest), nod = nodOf(out, B.head), flat = state === 'fly' || state === 'glide' || state === 'crawl';
    const wind = Math.min(s.v * 0.062, 0.8) + clamp(-s.vy * 0.05, -0.12, 1.3) + (flat ? 0.25 : 0), flutter = Math.sin(s.flap) * (0.02 + Math.min(wind, 1) * 0.07);
    const step = Math.min(dt, 0.02), high = 1.19 + this.offset[1], back = ramp(0.5, 1.1, lean), stiff = 70 + back * 230;
    // Low down the cloak spreads over the ground; who lies on it, lies on it.
    const stands = STANDS.has(state), low = stands && high < 0.46 ? Math.acos(high / 0.46) : 0, goal = mix(-Math.max(0.05 + wind, low), lean + 0.26, back);
    for (let left = dt; left > 1e-5; left -= step) {
      const h = Math.min(step, left);
      this.capeV += ((goal - this.cape) * stiff - this.capeV * (11 + back * 22)) * h; this.cape += this.capeV * h;
      this.hairV += ((goal * 0.75 - this.hair) * 110 - this.hairV * 10) * h; this.hair += this.hairV * h;
    }
    if (back === 0 && this.cape > -low) { this.cape = -low; this.capeV = Math.min(this.capeV, 0); }
    this.sway = toward(this.sway, clamp(-s.bank * 1.2, -0.5, 0.5), 5, dt);
    const rest = clamp((high - 0.44) / 0.47, 0, 1), spread = stands ? Math.acos(rest) * ramp(0, 0.15, 1 - rest) * (1 - back) : 0;
    putQuat(out, B.cape, clamp(this.cape - lean, mix(-1.5, 0.05, back), 0.1 + back * 0.2) + flutter, 0, this.sway * 0.4);
    putQuat(out, B.hem, Math.max(-1.6, Math.min(clamp(this.cape * 0.25, -0.5, 0.02), -spread - this.cape)) - Math.sin(s.flap - 1.1) * (0.03 + Math.min(wind, 1) * 0.12), 0, this.sway * 0.5);
    putQuat(out, B.hair, clamp(this.hair - lean - nod, -1.3, 0.12) + flutter * 0.7, 0, this.sway * 0.7);
    const lively = 0.22 + Math.min(s.v * 0.03, 0.2);
    putQuat(out, B.tail, 0.25 - Math.min(s.v * 0.03, 0.2) - clamp(lean, -1, 0) * 0.4 + clamp(-(m.vy || 0) * 0.03, 0, 0.5), Math.sin(s.t * 1.7) * lively + this.sway, 0);
    putQuat(out, B.tip, 0.15 + Math.sin(s.t * 1.7 - 0.7) * 0.2, Math.sin(s.t * 1.7 - 1.1) * lively * 1.6, 0);
  }

  expression(dt, flags) {
    const f = this.face, x = this.offset, s = this.s;
    if ((this.blinkIn -= dt) < 0) { this.blink = 1; this.blinkIn = Math.random() < 0.18 ? 0.22 : 1.8 + Math.random() * 4; }
    this.blink = Math.max(0, this.blink - dt * 6.5);
    const lids = this.blink > 0 ? Math.sin(Math.min(1, this.blink * 1.15) * Math.PI) : 0;
    f.shut = Math.max(lids, clamp(x[SHUT - DX], 0, 1));
    const talk = flags & FLAGS.TALKING ? 0.16 + 0.34 * Math.abs(Math.sin(s.t * 9.3) * Math.sin(s.t * 5.1 + 1)) : 0;
    f.open = toward(f.open, Math.max(talk, x[OPEN - DX]), 24, dt);
    f.smile = toward(f.smile, x[SMILE - DX], 12, dt);
    f.brow = toward(f.brow, x[BROW - DX], 12, dt);
    f.gazeX = toward(f.gazeX, clamp(-s.lookYaw * 0.9 - this.glanceTo * (s.v < 0.4 ? 1.1 : 0), -1, 1), 22, dt);
    f.gazeY = toward(f.gazeY, clamp(s.lookPitch * 0.8, -1, 1), 22, dt);
  }
}
