// Everybody in the room: where they are right now, their figure in the scene and the name above their head.
// Other people are drawn a little in the past, between two reports of the server, so their steps look smooth on any line.
import { FLAGS, ORDER } from '../../shared/constants.js';

export const DELAY = 120;          // ms between the server clock and what is drawn, until the line has been measured
const SOONEST = 100, LATEST = 250; // ms; the measured delay stays between these
const CARRY = 200;                 // ms worth of way a body still goes when reports are late: at full speed for half of it, then it comes to rest
const TICK = 50;                   // ms between two reports of a moving body near by
const PAUSE = 650;                 // ms; the slowest bodies are reported twice a second, so a longer silence was the line
const SEATS = 2;                   // figures made in one frame while people pour in: each also costs its first drawing, so a full bus would stop the picture
const MOVING = 0.3;                // m/s
const RING = 24;
const DEEP = -100000, AWAY = 1e6;  // where a hidden person stands, metres
const PI2 = Math.PI * 2;

/** Shortest way from angle a to angle b. */
const turn = (a, b) => { let d = (b - a) % PI2; if (d > Math.PI) d -= PI2; if (d < -Math.PI) d += PI2; return d; };

/** The second longest of four gaps: one lost report says nothing yet about how often a body is reported. */
function usual(gaps) {
  let most = 0, next = 0;
  for (let i = 0; i < 4; i++) { const g = gaps[i]; if (g > most) { next = most; most = g; } else if (g > next) next = g; }
  return next;
}

/**
 * How far behind the server the others are drawn on this line. Every report says how much delay it would have needed to be there in time: its way through the net
 * plus the time since the report before it. The delay follows what nearly all of them need, so slowly that nobody sees it: time only runs a little slower or faster.
 */
export class Lag {
  constructor() {
    this.delay = this.goal = DELAY;
    this.needs = new Float32Array(32);   // how many reports needed 0, 10, 20 ... ms, fading
    this.heard = 0;
    this.drawn = this.missed = 0;        // moments of moving bodies on this screen, and those for which no report had come in time, fading
  }
  hear(ms) {
    if (!Number.isFinite(ms)) return;
    this.needs[Math.max(0, Math.min(31, Math.ceil(ms / 10)))]++;
    this.heard++;
  }
  saw(late) { this.drawn++; if (late) this.missed++; }
  /** Once per frame. */
  step(dt) {
    const { needs } = this, fade = Math.exp(-dt / 2.5), forget = Math.exp(-dt / 4);
    if (this.heard >= 20) {
      let over = this.heard * 0.03, i = 31;
      while (i > 0 && (over -= needs[i]) > 0) i--;
      this.goal = Math.max(SOONEST, Math.min(LATEST, i * 10 + 5));
      for (let k = 0; k < 32; k++) needs[k] *= fade;
      this.heard *= fade;
    }
    this.delay += Math.max(-30 * dt, Math.min(100 * dt, this.goal - this.delay));
    this.drawn *= forget; this.missed *= forget;
  }
  get late() { return this.drawn < 1 ? 0 : Math.min(1, this.missed / this.drawn); }
}
const lags = new WeakMap();
/** People and things share one line, so they share one delay: whoever rides something stays on it. */
export function lagOf(app) {
  let lag = lags.get(app);
  if (!lag) lags.set(app, lag = new Lag());
  return lag;
}

/**
 * The recent path of one moving body. push() takes reports with server times, sample() answers where it was at any moment in between.
 * Teleports are recognised by a distance no speed explains; they are shown as a cut and never smeared across the world.
 * Bodies far away in a crowd are reported less often. Such a track notices it and is drawn a little further in the past than the others.
 */
export class Track {
  constructor() {
    this.ring = Array.from({ length: RING }, () => ({ t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, qx: 0, qy: 0, qz: 0, qw: 1, mode: 'walk', flags: 0, cut: false }));
    this.count = 0;                // reports ever written; the newest is count - 1
    this.late = false;             // the last drawn moment was a guess
    this.moving = false;
    this.ex = this.ey = this.ez = 0;   // leftover of a guess that turned out wrong, faded out instead of jumping
    this.gaps = [0, 0, 0, 0];      // ms between the last reports while it moved
    this.turn = 0;
    this.wait = 0; this.extra = 0; // ms it should be, and is, drawn later than people near by
    this.shown = -Infinity;        // the moment that was drawn last
    this.open = false; this.knew = 0;  // whether that was beyond the newest report, and how many there were
  }
  at(i) { return this.ring[i % RING]; }
  /** Guessed because of the line. While a track is still getting used to being told less often, the line is not to blame. */
  get missed() { return this.late && this.wait - this.extra < 20; }

  write(t, s, cut) {
    const r = this.at(this.count++);
    r.t = t; r.x = s.x; r.y = s.y; r.z = s.z; r.vx = s.vx ?? 0; r.vy = s.vy ?? 0; r.vz = s.vz ?? 0;
    r.yaw = s.yaw ?? 0; r.pitch = s.pitch ?? 0; r.qx = s.qx ?? 0; r.qy = s.qy ?? 0; r.qz = s.qz ?? 0; r.qw = s.qw ?? 1;
    r.mode = s.mode ?? 'walk'; r.flags = s.flags ?? 0; r.cut = cut;
  }

  /** Returns the ms since the report before it, less what this track already waits for; null when that says nothing about the line. */
  push(t, s) {
    if (!this.count) { this.write(t, s, true); return null; }
    const last = this.at(this.count - 1), gap = t - last.t;
    if (!(gap > 0)) return null;
    const speed = Math.hypot(last.vx, last.vy, last.vz), next = Math.hypot(s.vx ?? 0, s.vy ?? 0, s.vz ?? 0);
    const moved = Math.hypot(s.x - last.x, s.y - last.y, s.z - last.z);
    const cut = moved > 4 + Math.max(speed, next) * (gap / 1000) * 2.5;
    // Bodies at rest are not reported. After such a silence the movement began only just now, not at the last report: as long ago as the way took at this speed.
    if (!cut && speed < MOVING && gap > TICK * 2.2) {
      const { x, y, z, yaw, pitch, qx, qy, qz, qw, mode, flags } = last, took = next < MOVING ? TICK : Math.max(TICK, Math.min(gap * 0.9, 500, moved / next * 1000));
      this.write(Math.max(t - took, Math.min(this.shown, t - TICK), last.t + 1), { x, y, z, yaw, pitch, qx, qy, qz, qw, mode, flags }, false);
    }
    this.write(t, s, cut);
    if (cut || speed < MOVING || gap > PAUSE) return null;
    this.gaps[this.turn++ & 3] = gap;
    this.wait = Math.max(0, usual(this.gaps) - TICK * 2.2);
    return gap - this.wait;
  }

  /** The moment to draw. Its own delay is reached by walking slower for a while, never by jumping. */
  moment(t, dt) {
    if (this.extra !== this.wait) {
      const rest = this.open && !this.moving && t - this.wait > this.at(this.count - 1).t;       // whoever stands still does not notice
      this.extra = rest ? this.wait : this.extra + Math.max(-100 * dt, Math.min(250 * dt, this.wait - this.extra));
    }
    t -= this.extra;
    if (t < this.shown && this.shown - t < 100) t = this.shown;
    return this.shown = t;
  }

  /** Writes the state at server time t into out, which holds what was drawn last. Returns true when the body jumped since the last call. */
  sample(time, dt, out) {
    if (!this.count) return false;
    const t = this.moment(time, dt), oldest = Math.max(0, this.count - RING);
    let i = this.count - 1;
    while (i > oldest && this.at(i).t > t) i--;
    const a = this.at(i), b = i + 1 < this.count ? this.at(i + 1) : null, open = !b && t > a.t;
    let x = a.x, y = a.y, z = a.z;
    out.yaw = a.yaw; out.pitch = a.pitch; out.qx = a.qx; out.qy = a.qy; out.qz = a.qz; out.qw = a.qw;
    out.vx = a.vx; out.vy = a.vy; out.vz = a.vz; out.mode = a.mode; out.flags = a.flags;
    this.moving = a.vx !== 0 || a.vy !== 0 || a.vz !== 0;
    if (b && !b.cut && t > a.t) {
      const k = (t - a.t) / (b.t - a.t);
      x += (b.x - a.x) * k; y += (b.y - a.y) * k; z += (b.z - a.z) * k;
      out.vx += (b.vx - a.vx) * k; out.vy += (b.vy - a.vy) * k; out.vz += (b.vz - a.vz) * k;
      out.yaw = a.yaw + turn(a.yaw, b.yaw) * k; out.pitch = a.pitch + (b.pitch - a.pitch) * k;
      const side = a.qx * b.qx + a.qy * b.qy + a.qz * b.qz + a.qw * b.qw < 0 ? -k : k, rest = 1 - k;
      const qx = a.qx * rest + b.qx * side, qy = a.qy * rest + b.qy * side, qz = a.qz * rest + b.qz * side, qw = a.qw * rest + b.qw * side;
      const n = 1 / (Math.hypot(qx, qy, qz, qw) || 1);
      out.qx = qx * n; out.qy = qy * n; out.qz = qz * n; out.qw = qw * n;
    } else if (open) {
      const over = t - a.t, half = CARRY / 2, u = Math.min(CARRY, Math.max(0, over - half));
      const ahead = (Math.min(over, half) + u - u * u / (CARRY * 2)) / 1000, slope = 1 - u / CARRY;
      x += a.vx * ahead; y += a.vy * ahead; z += a.vz * ahead;
      out.vx *= slope; out.vy *= slope; out.vz *= slope;      // the legs come to rest together with the body
    }
    let jumped = false;
    if (this.seen === undefined || i - this.seen > RING) this.ex = this.ey = this.ez = 0;
    else {
      for (let k = this.seen + 1; k <= i; k++) if (this.at(k).cut) jumped = true;
      if (jumped) this.ex = this.ey = this.ez = 0;
      else if (this.open && this.count !== this.knew) { this.ex = out.x + a.vx * dt - x; this.ey = out.y + a.vy * dt - y; this.ez = out.z + a.vz * dt - z; }
    }
    this.seen = i;
    this.open = open; this.knew = this.count;
    this.late = open && this.moving;
    this.settle(dt, a);
    out.x = x + this.ex; out.y = y + this.ey; out.z = z + this.ez;
    return jumped;
  }

  /** Fades a wrong guess out. Whoever was drawn too far ahead goes on slower until the truth has caught up, whoever is behind hurries: nobody walks backwards or leaps. */
  settle(dt, { vx, vy, vz }) {
    const off = Math.hypot(this.ex, this.ey, this.ez);
    if (off < 1e-5) { this.ex = this.ey = this.ez = 0; return; }
    const speed = Math.hypot(vx, vy, vz);
    let step = off * (1 - Math.exp(-dt * 14));
    if (speed > MOVING) step = Math.min(step, speed * dt * (this.ex * vx + this.ey * vy + this.ez * vz > 0 ? 0.6 : 1.4));
    const keep = 1 - step / off;
    this.ex *= keep; this.ey *= keep; this.ez *= keep;
  }
}

/**
 * The moment that is drawn, `lag.delay` behind the server. It goes on by exactly the time between two pictures and only leans towards the clock,
 * because the clock is read a few milliseconds early or late in every frame and steady steps would tremble.
 */
export function playhead(net, lag = null) {
  let t = null;
  return dt => {
    const goal = net.now() - (lag?.delay ?? DELAY);
    t = t === null ? goal : t + dt * 1000;
    if (Math.abs(goal - t) > 100) t = goal; else t += (goal - t) * 0.08;
    return t;
  };
}

const ELSEWHERE = 40;              // metres between the body and the camera from which on the eyes are somewhere else

/** Where this person looks from: the own body, or the camera when it follows somebody far away. */
export function eyesOf(app) {
  const { player } = app, at = app.engine.camera?.position;
  if (!at) return player;
  const dx = at.x - player.x, dy = at.y - player.y, dz = at.z - player.z;
  return dx * dx + dy * dy + dz * dz > ELSEWHERE * ELSEWHERE ? at : player;
}

/** How often something this far away is animated: every frame, every second frame, ... */
export const stride = distance => (distance < 24 ? 1 : distance < 48 ? 2 : distance < 90 ? 4 : 8);

export function createPlayers(app) {
  const { THREE, scene, camera } = app.engine;
  const byId = new Map(), byNet = new Map(), group = new THREE.Group();
  const motion = { mode: 'walk', speed: 0, vy: 0, flags: 0, yaw: 0, pitch: 0 };
  const body = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0, qx: 0, qy: 0, qz: 0, qw: 1, mode: 'walk', flags: 0 };
  const hidden = new Set(), plates = createPlates(app), lag = lagOf(app), clock = playhead(app.net, lag);
  let list = [], frame = 0, seated = 0;
  const waiting = new Map();                                    // id -> what the server said about somebody whose figure is not made yet
  group.name = 'players';
  scene.add(group);

  // ── figures ───────────────────────────────────────────────────────────
  /** If a figure cannot be made, its owner must still be visible to everyone else. */
  function plainFigure(p) {
    const object = new THREE.Group(), geo = new THREE.CapsuleGeometry(0.3, 1.1, 4, 12);
    geo.translate(0, 0.85, 0);
    object.add(new THREE.Mesh(geo, app.engine.material({ color: p.color, rough: 0.7 })));
    const anchor = new THREE.Object3D();
    anchor.position.y = 1.5;
    object.add(anchor);
    const nothing = () => {};
    return { object, height: 1.75, motion: nothing, update: nothing, play: nothing, stop: nothing, hold: nothing, recipe: nothing,
      anchor: () => anchor, visible: on => { object.visible = on; }, dispose: () => app.engine.dispose(object) };
  }
  function figure(p) {
    let a;
    try { a = app.avatars.create(p.avatar, { name: p.name }); } catch (err) { app._report('avatars', err, 'create'); a = plainFigure(p); }
    a.object.position.set(p.x, p.y, p.z);
    a.object.rotation.y = p.yaw;
    group.add(a.object);
    return a;
  }

  function add(P) {
    if (byId.has(P.id)) remove(P.id);
    const me = P.id === app.store.get('me')?.id;
    const p = {
      id: P.id, netId: P.netId, me, name: P.name, color: P.color, initials: P.initials, role: P.role,
      x: P.x ?? 0, y: P.y ?? 0, z: P.z ?? 0, yaw: P.yaw ?? 0, pitch: P.pitch ?? 0, vx: 0, vy: 0, vz: 0, mode: P.mode ?? 'walk', flags: P.flags ?? 0,
      equipped: P.equipped ?? {}, extra: P.extra ?? {}, recipe: P.avatar, avatar: null, distance: 0,
    };
    const hidden = { value: null, writable: true };
    Object.defineProperties(p, { _track: { value: me ? null : new Track() }, _wait: { ...hidden, value: 0 }, _plate: hidden, _open: { ...hidden, value: true }, _y: { ...hidden, value: p.y } });
    p.avatar = figure({ ...p, avatar: P.avatar });
    p._track?.push(app.net.now() - LATEST * 2, p);
    byId.set(p.id, p);
    byNet.set(p.netId, p);
    list = [...byId.values()];
    if (me) app.player.avatar = p.avatar;
    return p;
  }

  function remove(id) {
    const p = byId.get(id);
    if (!p) return null;
    byId.delete(id);
    if (byNet.get(p.netId) === p) byNet.delete(p.netId);
    list = [...byId.values()];
    plates.release(p);
    p.avatar.object.removeFromParent();
    if (p.me && app.player.avatar === p.avatar) app.player.avatar = null;
    try { p.avatar.dispose(); } catch (err) { app._report('avatars', err, 'dispose'); }
    return p;
  }

  function patch(id, d) {
    const p = byId.get(id);
    if (!p) return;
    const { extra, avatar, ...rest } = d;
    for (const key of ['name', 'color', 'initials', 'role', 'equipped']) if (key in rest) p[key] = rest[key];
    if (extra) { p.extra = { ...p.extra, ...extra }; for (const k of Object.keys(p.extra)) if (p.extra[k] === null) delete p.extra[k]; }
    // Who never chose a look is drawn from the name: a new name is a new figure, here as everywhere else.
    const drawn = 'name' in rest && avatar === undefined && !p.recipe?.kind && !p.recipe?.from && !p.recipe?.mannequin;
    if (drawn) try { p.avatar.recipe({ ...p.recipe, from: rest.name }); } catch (err) { app._report('avatars', err, 'recipe'); }
    if (avatar !== undefined) {
      p.recipe = avatar;
      try { p.avatar.recipe(avatar); } catch (err) { app._report('avatars', err, 'recipe'); }
    }
    plates.release(p);                                          // drawn anew with the new name and colour
    app.bus.emit('player:update', { player: p, patch: d });
  }

  // ── whoever comes in ──────────────────────────────────────────────────
  function seat(P) {
    const known = byId.has(P.id), p = add(P);
    seated++;
    if (!known) app.bus.emit('player:join', { player: p });
  }
  /** Those who wait, first come, first served. */
  function seatSome(most) {
    for (const [id, P] of waiting) {
      if (seated >= most) return;
      waiting.delete(id);
      seat(P);
    }
  }
  /** News about somebody who still waits. */
  function amend(P, { extra, ...rest }) {
    Object.assign(P, rest);
    if (extra) { P.extra = { ...P.extra, ...extra }; for (const k of Object.keys(P.extra)) if (P.extra[k] === null) delete P.extra[k]; }
  }

  // ── every frame ───────────────────────────────────────────────────────
  const away = (p, eyes) => Math.hypot(p.x - eyes.x, p.y - eyes.y, p.z - eyes.z);

  function move(p, dt, t) {
    if (p.me) {
      const s = app.player;
      p.x = s.x; p.y = s.y; p.z = s.z; p.yaw = s.yaw; p.pitch = s.pitch; p.vx = s.vx; p.vy = s.vy; p.vz = s.vz; p.mode = s.mode; p.flags = s.flags;
      return;
    }
    body.x = p.x; body.y = p.y; body.z = p.z;                   // the track measures its corrections against what was drawn last
    p._track.sample(t, dt, body);
    if (p._track.moving) lag.saw(p._track.missed);
    p.x = body.x; p.y = body.y; p.z = body.z; p.yaw = body.yaw; p.pitch = body.pitch;
    p.vx = body.vx; p.vy = body.vy; p.vz = body.vz; p.mode = body.mode; p.flags = body.flags;
  }

  function animate(p, dt, i) {
    const { avatar } = p, o = avatar.object;
    o.position.set(p.x, p.y, p.z);
    o.rotation.y = p.yaw;
    p._wait += dt;
    if (!p.me && (frame + i) % stride(p.distance)) return;
    const step = p._wait;
    p._wait = 0;
    motion.mode = p.mode; motion.speed = Math.hypot(p.vx, p.vz); motion.vy = p.vy; motion.flags = p.flags; motion.yaw = p.yaw; motion.pitch = p.pitch;
    try { avatar.motion(motion); avatar.update(step); } catch (err) { app._report('avatars', err, 'update'); }
  }

  /**
   * Somebody this screen shall not show: no figure, no name, no E prompt, no steps. All of these go by height and distance, so a hidden person stands
   * far below the world for everybody but the track, which needs the true height (_y) to measure the next movement.
   */
  function hide(id, on = true) {
    if (on === hidden.has(id)) return;
    const p = byId.get(id);
    if (on) { hidden.add(id); if (p) p._y = p.y; } else { hidden.delete(id); if (p) { p.y = p._y; p.distance = away(p, eyesOf(app)); } }
    if (p) plates.release(p);
  }

  app.engine.onUpdate(dt => {
    lag.step(dt);
    const t = clock(dt), far = (app.engine.quality.get('view') ?? 288) * 0.9, eyes = eyesOf(app);
    frame++;
    seated = 0;
    if (waiting.size) seatSome(SEATS);
    for (let i = 0; i < list.length; i++) {
      const p = list[i], gone = hidden.size > 0 && !p.me && hidden.has(p.id);
      if (gone) p.y = p._y;
      move(p, dt, t);
      if (gone) {
        p._y = p.y; p.y = DEEP; p.distance = AWAY;
        if (p._open) { p._open = false; p.avatar.visible(false); }
        continue;
      }
      p.distance = p.me ? 0 : away(p, eyes);
      if (!p.me) {
        const near = p.distance < far;
        if (near !== p._open) { p._open = near; p.avatar.visible(near); }
        if (!near) continue;
      }
      animate(p, dt, i);
    }
  }, ORDER.ENTITIES);
  app.engine.onUpdate(() => plates.draw(list, camera, frame), ORDER.UI);

  return {
    get: id => byId.get(id) ?? null,
    byNet: netId => byNet.get(netId) ?? null,
    all: () => list.slice(),
    hide,
    near: (at, r) => list.filter(p => (p.x - at[0]) ** 2 + (p.y - at[1]) ** 2 + (p.z - at[2]) ** 2 <= r * r),

    _enter(people) { for (const P of people) add(P); },
    /** At once, unless many come in the same moment. */
    _join(P) { if (seated < SEATS && !waiting.size) seat(P); else { waiting.delete(P.id); waiting.set(P.id, { ...P }); } },
    /** Everybody who waits, now. */
    _settle() { seatSome(Infinity); },
    _leaveOne(id, reason) {
      waiting.delete(id);
      const p = byId.get(id);
      if (!p) return;
      app.bus.emit('player:leave', { player: p, reason });       // first the news, so listeners can still take their things off the figure
      remove(id);
    },
    _patch(id, d) { const P = waiting.get(id); if (P) amend(P, d); if (!P || byId.has(id)) patch(id, d); },
    _snap(states, serverTime) {
      if (waiting.size) for (const P of waiting.values()) { const s = states.find(v => v.netId === P.netId); if (s) for (const key of ['x', 'y', 'z', 'yaw', 'pitch', 'mode', 'flags']) P[key] = s[key]; }
      const way = app.net.now() - serverTime;
      for (let i = 0; i < states.length; i++) {
        const p = byNet.get(states[i].netId);                      // in a crowd the own body is among them, because neighbours get the same frame
        if (!p || p.me) continue;
        const gap = p._track.push(serverTime, states[i]);
        if (gap !== null) lag.hear(way + gap);
      }
    },
    /** delay: ms the others are drawn behind the server. late: share (0..1) of the drawn moments of moving bodies for which no report had come in time. */
    _stats: () => ({ delay: Math.round(lag.delay), late: lag.late }),
    /** How many ms ago the server knew this person where they are drawn now. */
    _behind: p => (p._track ? lag.delay + p._track.extra : 0),
    _clear() { waiting.clear(); for (const id of [...byId.keys()]) remove(id); },
  };
}

// ── name plates ───────────────────────────────────────────────────────────
// Real text above the picture instead of textures in the scene: sharp at every distance, no draw calls, and photos stay clean.
const PLATES = 24, SEEN = 40, THROUGH_WALLS = 6;

function createPlates(app) {
  const { THREE } = app.engine, at = new THREE.Vector3(), used = new Set(), free = [];
  let layer = null, order = [], turnOf = 0;
  app.settings.define('players.names', { label: 'Names above people', group: 'Interface', type: 'toggle', default: true });

  function make() {
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'layer is-hud';                          // disappears together with the rest of the HUD
      layer.style.cssText = 'display:block;padding:0;overflow:hidden;z-index:0;contain:strict';
      app.ui.root.prepend(layer);
    }
    const el = document.createElement('div'), dot = document.createElement('i'), name = document.createElement('b'), state = document.createElement('span');
    el.style.cssText = 'position:absolute;left:0;top:0;display:flex;align-items:center;gap:.4em;white-space:nowrap;transition:opacity 160ms;'
      + 'font:600 15px/1.2 var(--font-ui);color:var(--paper);text-shadow:0 1px 2px #03040a,0 0 5px #03040a,0 0 1px #03040a';
    dot.style.cssText = 'width:.5em;height:.5em;border-radius:50%;box-shadow:0 0 0 1.5px rgba(3,4,10,.65)';
    name.style.fontWeight = '600';
    state.style.cssText = 'font-weight:500;color:var(--bulb)';
    el.append(dot, name, state);
    layer.append(el);
    return { el, dot, name, state, says: '', size: 0, seen: true, shown: '' };
  }
  function take(p) {
    const plate = free.pop() ?? make();
    plate.name.textContent = p.name;
    plate.dot.style.background = p.color;
    plate.seen = visible(p);
    plate.el.style.display = 'flex';
    used.add(p);
    p._plate = plate;
  }
  function release(p) {
    if (!p._plate) return;
    p._plate.el.style.display = 'none';
    free.push(p._plate);
    p._plate = null;
    used.delete(p);
  }

  const from = [0, 0, 0], dir = [0, 0, 0];
  function visible(p) {
    if (p.distance < THROUGH_WALLS) return true;
    const c = app.engine.camera.position, y = p.y + p.avatar.height;
    const dx = p.x - c.x, dy = y - c.y, dz = p.z - c.z, d = Math.hypot(dx, dy, dz) || 1;
    from[0] = c.x; from[1] = c.y; from[2] = c.z;
    dir[0] = dx / d; dir[1] = dy / d; dir[2] = dz / d;
    return d < 1 || !app.physics.ray(from, dir, d - 0.5);
  }

  const doing = flags => (flags & FLAGS.TALKING ? 'speaking' : flags & FLAGS.TYPING ? 'typing...' : flags & FLAGS.AWAY ? 'away' : '');

  function place(p, camera, w, h) {
    const plate = p._plate, d = p.distance;
    at.set(p.x, p.y + p.avatar.height + 0.28, p.z).project(camera);
    const inView = at.z < 1 && Math.abs(at.x) < 1.15 && Math.abs(at.y) < 1.15;
    const shown = !inView || !plate.seen ? '0' : (Math.min(1, (SEEN - d) / 8)).toFixed(1);
    if (shown !== plate.shown) { plate.shown = shown; plate.el.style.opacity = shown; }
    if (!inView) return;
    const size = Math.round(Math.max(11, 17 - d * 0.17)), says = doing(p.flags);
    if (size !== plate.size) { plate.size = size; plate.el.style.fontSize = `${size}px`; }
    if (says !== plate.says) { plate.says = says; plate.state.textContent = says; }
    plate.el.style.transform = `translate(${Math.round((at.x + 1) * w / 2)}px,${Math.round((1 - at.y) * h / 2)}px) translate(-50%,-100%)`;
  }

  /** Every half second the nearest people get the plates; in between only positions change, and one wall check is done per frame. */
  function draw(list, camera, frame) {
    if (frame % 30 === 0 || used.size === 0) {
      const on = app.settings.get('players.names') && !app.tryUse('avatars')?.plates?.draws;        // a module may draw the names itself
      order = on ? list.filter(p => !p.me && p.distance < SEEN).sort((a, b) => a.distance - b.distance).slice(0, PLATES) : [];
      for (const p of [...used]) if (!order.includes(p)) release(p);
    }
    if (!order.length) return;
    const w = innerWidth, h = innerHeight;
    turnOf = (turnOf + 1) % order.length;
    for (let i = 0; i < order.length; i++) {
      const p = order[i];
      if (!p._plate) { if (app.players.get(p.id) !== p) continue; take(p); }
      if (i === turnOf) p._plate.seen = visible(p);
      place(p, camera, w, h);
    }
  }
  return { draw, release };
}
