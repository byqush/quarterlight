// The rules of a fight: who fights whom, health, blows, going down and being lifted. Owner: W15.1. The members named here are frozen, everybody builds on them.
//
// A Bout is one fight in a room: the people in it, the machines in it, and what shall happen to them. Nobody outside a bout can hurt or be hurt.
//   fight.open(room, { id, kind, area, auto, side, most, mend, hold, on }) -> Bout
//     hold  whoever loads the page anew, or closes it, keeps the place for HOLD ms, as after a broken line. Until they are back nothing hurts them
//     area  { x, y, z, w, h, d, round } middle of the floor and full size; round: a circle w wide. auto: whoever steps into the area is in, whoever leaves it is out
//     idle  fn(player) -> true for whoever stands in the area for another reason and is left alone: not taken in, and let go again while they stand
//     side  a string, or fn(player) -> string: friends have the same side. most: people. mend: false = nobody heals by waiting
//     on    { join(f), leave(f, why), hurt(target, blow, result), down(f, blow), out(f, blow), broken(foe, blow), outside(f) }, all optional.
//           out: the light went out. Whoever handles it decides where the person goes; without it they leave the bout and stand at the spawn
//   bout.join(player, { side, at: [x, y, z, yaw], hp }) -> Fighter       refuses with a sentence
//   bout.leave(player, why)   bout.close()   bout.people() -> [Fighter] standing   bout.members, bout.foes (Set of Target)
//   bout.foe(ent, { r, h, hp, side, kind, name, flat, on }) -> Target    makes an entity something that can be hit. flat: shoves do not move it
//   bout.blow({ shape, x, y, z, yaw, r, w, len, ms, amount, push, up, kind, word, by, side, tone, on }) -> { cancel(), sign }
//     shows the sign to everybody at once and lands ms later. on(targets) hears who was hit. by: a Target or Fighter. This is how every blow of a machine is made
//   bout.sweep(sign, side) -> [Target] hostile to that side inside a shape, now
//   fight.of(player) -> Fighter or null      fight.target(room, id) -> Fighter or foe by user id or entity id
//   fight.hurt(target, amount, { by, kind, name, word, push: [x, y, z], from: [x, y, z], at }) -> { res, dealt }    word: one sentence of advice for the card that names what ended it
//   fight.heal(target, n)   fight.shield(target, n)   fight.up(fighter, hp)   fight.hostile(a, b)
//   fight.reaches(a, b, { reach, wide, dir, seen }) -> could a have hit b, who was drawn `seen` ms in the past, looking along dir?
//   fight.call(room, player, text, asked)   tells everybody else in the room who is free that something has begun which they can join. asked: ids of those who know it already
//   fight.before(fn(target, blow))   may change blow.amount, blow.push and blow.res before it lands: shields
// While the line of a person is broken nothing hurts them (45 s in one fight at most) and the time they lie there stands still. In a fight nobody glides or throws the coin line.
// A Target has { id, bout, side, kind, hp, max, sh, r, h, state, x, y, z, foe, name, at(msAgo), eye() }. A Fighter is a Target with { player }.
import { EXTRA, FULL, LIFTED, LIFT_REACH, MEND, MSG, NEAR, RES, SCHEMA, SIDE, TELL, TIME } from '../shared/ids.js';
import { ahead, inside } from '../shared/shapes.js';

const DEG = Math.PI / 180;
const PAST = 24;                          // ticks a machine remembers where it was, a little more than a second
const SLACK = 1.1;                        // metres of kindness for a bad line
const SIGHT = 0.12;                       // half the width of what has to pass between two bodies
const LOOK_MS = 200;                      // how often areas and long things are looked after
const NOBODY = { push: null };
const SPARED = 45000;                     // ms in one fight during which a broken line protects: long enough for every accident, too short for a trick
const GROUNDED = ['glide', 'hook'];
const HOLD = 15000;                       // ms a page may take to load anew: as long as a match waits for a broken line (RULES.lost)

/** Something that can be hit. */
class Target {
  constructor(bout, { id, side, kind, name, r, h, hp }) {
    this.bout = bout; this.id = id; this.side = side; this.kind = kind; this.name = name; this.r = r; this.h = h;
    this.hp = this.max = hp; this.sh = 0; this.state = 'up'; this.safeUntil = 0; this.hurtAt = 0; this.last = null;
  }
  get now() { return this.bout.room.now; }
  eye() { return [this.x, this.y + this.h * 0.8, this.z]; }
}

class Fighter extends Target {
  constructor(bout, player, side, hp) {
    super(bout, { id: player.id, side, kind: 'player', name: player.name, r: 0.35, h: 1.8, hp: FULL });
    this.player = player; this.hp = hp; this.foe = false; this.lift = null; this.until = 0; this.told = -1;
    this.away = 0; this.spared = SPARED;  // when the line broke, and how long that may still protect
    this.reads = 0;                       // until when somebody alone is left in peace who has a panel open (pit.js)
    this.absent = 0;                      // when the page was closed: `player` is the body that has gone, until a new one comes
  }
  /** To another place; a body that has gone only remembers it. */
  put(x, y, z, yaw) { if (this.absent) Object.assign(this.player, { x, y, z, yaw }); else this.player.teleport(x, y, z, yaw); }
  get x() { return this.player.x; }
  get y() { return this.player.y; }
  get z() { return this.player.z; }
  at(ms) { return this.player.at(ms); }
  /** Not here at the moment: machines look past them, and nothing hurts. */
  get lost() { return this.now < this.reads || (this.away > 0 && this.now - this.away < this.spared); }
}

class Foe extends Target {
  constructor(bout, ent, def) {
    super(bout, { id: ent.id, side: def.side ?? SIDE.foe, kind: def.kind ?? 'foe', name: def.name ?? 'A machine', r: def.r, h: def.h, hp: def.hp });
    this.ent = ent; this.foe = true; this.flat = !!def.flat; this.on = def.on ?? {};
    this.shove = [0, 0, 0];               // what blows have pushed it by, m/s. Whoever moves it takes it and sets it back to 0
    this.past = new Float64Array(PAST * 4); this.n = 0;
  }
  get x() { return this.ent.x; }
  get y() { return this.ent.y; }
  get z() { return this.ent.z; }
  remember() { const i = (this.n++ % PAST) * 4, p = this.past; p[i] = this.now; p[i + 1] = this.x; p[i + 2] = this.y; p[i + 3] = this.z; }
  at(ms) {
    const t = this.now - ms, p = this.past;
    for (let k = this.n - 1; k >= 0 && k > this.n - PAST; k--) { const i = (k % PAST) * 4; if (p[i] <= t) return { x: p[i + 1], y: p[i + 2], z: p[i + 3] }; }
    return this;
  }
}

class Bout {
  constructor(fight, room, def) {
    this.fight = fight; this.room = room; this.def = def; this.id = def.id; this.kind = def.kind; this.on = def.on ?? {};
    this.members = new Map(); this.foes = new Set(); this.blows = new Set(); this.closed = false;
  }
  has(x, y, z, more = 0) {
    const a = this.def.area;
    if (!a) return true;
    const high = Math.max(0, more);                             // asking for room inside the rim says nothing about steps in the ground
    if (y < a.y - 1.5 - high || y > a.y + a.h + high) return false;
    return a.round ? Math.hypot(x - a.x, z - a.z) <= a.w / 2 + more : Math.abs(x - a.x) <= a.w / 2 + more && Math.abs(z - a.z) <= a.d / 2 + more;
  }
  sideOf(player) { const { side = SIDE.crew } = this.def; return typeof side === 'function' ? side(player) : side; }

  join(player, { side = this.sideOf(player), at, hp = FULL } = {}) {
    const { k } = this.fight, old = this.fight.of(player);
    if (this.closed) k.fail('That fight is over.');
    if (old?.bout === this) return old;
    if (this.members.size >= (this.def.most ?? 40)) k.fail('Everybody who fits is in there already. You can watch, or wait for a place.');
    old?.bout.leave(player, 'other');
    const f = new Fighter(this, player, side, hp);
    f.safeUntil = this.room.now + TIME.safe;
    this.members.set(player.id, f);
    player.data.arena = f;
    player.extra({ [EXTRA.hp]: Math.ceil(f.hp), [EXTRA.bout]: this.id, [EXTRA.side]: side, [EXTRA.state]: 'up', [EXTRA.shield]: null });
    this.fight.ground(player, this.kind !== 'court');
    if (at) player.teleport(...at);
    player.send(TELL.bout, { id: this.id, kind: this.kind, side });
    this.call('join', f);
    return f;
  }
  leave(player, why = 'left') {
    const f = this.members.get(player.id);
    if (!f) return;
    this.members.delete(player.id);
    f.state = 'gone';
    if (player.data.arena === f) player.data.arena = null;
    if (f.absent) this.fight.absent.delete(player.id);
    else {
      player.extra(Object.fromEntries(Object.values(EXTRA).map(key => [key, null])));
      player.send(TELL.bout, { id: null, why });
      this.fight.ground(player, false);
    }
    this.call('leave', f, why);
    if (!this.closed) this.fight.rethink(this);
  }
  people() { const out = []; for (const f of this.members.values()) if (f.state === 'up') out.push(f); return out; }
  call(name, ...args) { try { return this.on[name]?.(...args); } catch (err) { this.fight.k.log.error(`bout ${this.id}, ${name}:`, err); return undefined; } }

  foe(ent, def) {
    const t = new Foe(this, ent, def);
    this.foes.add(t);
    this.fight.foes.set(ent.id, t);
    ent.data.arena = t;
    return t;
  }
  drop(t) { this.foes.delete(t); this.fight.foes.delete(t.id); t.state = 'gone'; }

  // ── blows with a sign before them ───────────────────────────────────────
  blow({ ms = 700, amount = 0, push = 0, up = 2.5, kind = 'blow', word, by = null, side = by?.side ?? SIDE.foe, tone = 'foe', on, ...shape }) {
    const { room } = this, id = this.fight.k.uid('s'), sign = { id, tone, yaw: 0, ...shape, from: room.now, until: room.now + ms };
    const e = { sign, off: null };
    const end = () => { e.off?.(); this.blows.delete(e); };
    e.off = room.after(ms + TIME.grace, () => {
      end();
      if (this.closed || (by && by.state !== 'up')) return;
      const hit = this.sweep(sign, side);
      for (const t of hit) {
        const dx = t.x - sign.x, dz = t.z - sign.z, d = Math.hypot(dx, dz), [ax, az] = d > 0.3 && sign.shape !== 'line' ? [dx / d, dz / d] : ahead(sign.yaw);
        if (amount) this.fight.hurt(t, amount, { by, kind, word, push: push ? [ax * push, up, az * push] : null, from: [sign.x, sign.y + 1, sign.z] });
      }
      on?.(hit);
    });
    e.cancel = () => { if (!this.blows.has(e)) return; end(); room.send(TELL.unsign, { id }); };
    this.blows.add(e);
    room.send(TELL.sign, sign, { near: [sign.x, sign.y, sign.z, NEAR] });
    return { sign, cancel: e.cancel };
  }
  sweep(sign, side) {
    const out = [], take = t => { if (t.state === 'up' && t.side !== side && inside(sign, t.x, t.y, t.z, t.r)) out.push(t); };
    this.members.forEach(take); this.foes.forEach(take);
    return out;
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    for (const e of [...this.blows]) e.cancel();
    for (const f of [...this.members.values()]) this.leave(f.player, 'over');
    for (const t of [...this.foes]) { this.drop(t); if (!t.ent.gone) t.ent.remove(); }
    this.fight.bouts.get(this.room)?.delete(this);
  }

  tick(dt, now, slow) {
    for (const t of this.foes) { if (t.ent.gone) this.drop(t); else t.remember(); }
    for (const f of this.members.values()) this.fight.look(f, dt, now, slow);
    if (!slow) return;
    for (const f of [...this.members.values()]) if (f.absent && now - f.absent > HOLD) this.leave(f.player, 'line');
    if (!this.def.area) return;
    for (const f of [...this.members.values()]) if (!this.has(f.x, f.y, f.z, 1.5)) { if (this.on.outside) this.call('outside', f); else this.leave(f.player, 'outside'); }
    const { idle } = this.def;
    if (idle) for (const f of [...this.members.values()]) if (f.state === 'up' && idle(f.player)) this.leave(f.player, 'busy');
    if (this.def.auto) for (const p of this.room.players.values()) {
      if (this.fight.of(p) || !this.has(p.x, p.y, p.z) || p.mode === 'fly' || p._lostAt || idle?.(p) || this.members.size >= (this.def.most ?? 40)) continue;
      this.join(p);
    }
  }
}

export function create(arena) {
  const { k } = arena, hooks = [];
  const fight = {
    k, bouts: new Map(), foes: new Map(), absent: new Map(),      // absent: user id -> Fighter whose page was closed
    of: player => (player?.data.arena?.state && player.data.arena.state !== 'gone' ? player.data.arena : null),
    target(room, id) { const p = room.players.get(id); return p ? fight.of(p) : fight.foes.get(id)?.bout.room === room ? fight.foes.get(id) : null; },
    before(fn) { hooks.push(fn); },
    hostile: (a, b) => a !== b && a.bout === b.bout && a.side !== b.side,

    open(room, def) {
      const bout = new Bout(fight, room, { id: k.uid('b'), kind: 'free', ...def });
      let set = fight.bouts.get(room);
      if (!set) fight.bouts.set(room, set = new Set());
      set.add(bout);
      return bout;
    },

    // ── a blow ────────────────────────────────────────────────────────────
    hurt(t, amount, opts = NOBODY) {
      const { by = null, kind = 'blow', from = by ? by.eye() : null, at = null, name = by?.name ?? null } = opts;
      if (!t || t.state !== 'up' || !(amount > 0)) return { res: RES.miss, dealt: 0 };
      const now = t.now, blow = { by, kind, name, from, at: at ?? [t.x, t.y + t.h * 0.6, t.z], amount, push: opts.push ?? null, word: opts.word ?? null, res: RES.hit };
      if (now < t.safeUntil || t.lost) blow.res = RES.safe;
      else for (const fn of hooks) fn(t, blow);
      if (blow.res === RES.safe) blow.amount = 0;
      const dealt = Math.max(0, Math.round(blow.amount)), soaked = Math.min(t.sh, dealt);
      t.sh -= soaked;
      t.hp = Math.max(0, t.hp - (dealt - soaked));
      if (dealt) { t.hurtAt = now; t.last = blow; }
      if (blow.push && blow.res !== RES.safe) {
        if (t.foe) { if (!t.flat) for (let i = 0; i < 3; i++) t.shove[i] += blow.push[i]; } else t.player.impulse(...blow.push);
      }
      if (t.hp <= 0) blow.res = t.foe ? RES.broken : RES.down;
      const r = v => Math.round(v * 100) / 100;
      t.bout.room.send(TELL.hurt, { to: t.id, by: by?.id ?? null, n: dealt, hp: Math.ceil(t.hp), sh: Math.ceil(t.sh), res: blow.res, kind, at: blow.at.map(r), from: from?.map(r) ?? null }, { near: [t.x, t.y, t.z, NEAR] });
      if (t.foe) t.on.hurt?.(blow, dealt);
      t.bout.call('hurt', t, blow, { res: blow.res, dealt });
      if (t.hp <= 0) { if (t.foe) fight.broken(t, blow); else fight.down(t, blow); } else if (!t.foe) fight.tell(t);
      return { res: blow.res, dealt };
    },
    heal(t, n) { if (!t || t.state !== 'up') return; t.hp = Math.min(t.max, t.hp + n); if (!t.foe) fight.tell(t); },
    shield(t, n) { if (!t || t.state === 'gone') return; t.sh = Math.min(FULL, t.sh + n); if (!t.foe) fight.tell(t, true); },
    /** Something begins that others can join: everybody in the room who is free hears about it, and about the one thing that takes them there too. */
    call(room, but, text, asked = null) { for (const p of room.players.values()) if (p !== but && !asked?.has(p.id) && (!fight.of(p) || fight.of(p).bout.kind === 'court')) p.send('notice', { text, kind: 'info' }); },
    /** Public numbers of a person: only when they changed for the eye. */
    tell(f, now = false) {
      const hp = Math.ceil(f.hp), sh = Math.ceil(f.sh);
      if (!now && f.told === hp * 1000 + sh) return;
      f.told = hp * 1000 + sh;
      f.player.extra({ [EXTRA.hp]: hp, [EXTRA.shield]: sh || null });
    },

    broken(t, blow) {
      t.state = 'broken';
      t.bout.call('broken', t, blow);
      t.on.broken?.(blow);
      if (blow.by?.player) k.bus.emit('combat:kill', { room: t.bout.room, by: blow.by.id, target: t.id, kind: t.kind });
      t.bout.drop(t);
    },

    // ── down, lifted, out ─────────────────────────────────────────────────
    down(f, blow) {
      const helpers = f.bout.people().some(o => o !== f && o.side === f.side);
      f.state = 'down'; f.until = f.now + (helpers ? TIME.down : TIME.alone); f.lift = null;
      f.player.extra({ [EXTRA.hp]: 0, [EXTRA.shield]: null, [EXTRA.state]: 'down', [EXTRA.until]: f.until, [EXTRA.guard]: null });
      f.sh = 0;
      f.bout.call('down', f, blow);
      fight.rethink(f.bout);
    },
    /** Somebody went down or left: whoever lies there and has nobody left to lift them need not wait. */
    rethink(bout) {
      for (const o of bout.members.values()) {
        if (o.state !== 'down' || o.until <= o.now + TIME.alone) continue;
        let friend = false;
        for (const p of bout.members.values()) if (p.state === 'up' && p.side === o.side) { friend = true; break; }
        if (friend) continue;
        o.until = o.now + TIME.alone;
        o.player.extra({ [EXTRA.until]: o.until });
      }
    },
    /** Whoever fights stands on the ground: nobody glides out of a fight or swings away on the coin line. */
    ground(player, on) { try { k.tryUse('motion')?.deny(player, 'arena', on ? GROUNDED : null); } catch (err) { k.log.error('motion.deny:', err); } },
    up(f, hp = LIFTED) {
      f.state = 'up'; f.hp = Math.min(f.max, hp); f.lift = null; f.safeUntil = f.now + TIME.safe; f.hurtAt = f.now;
      f.player.extra({ [EXTRA.state]: 'up', [EXTRA.until]: null, [EXTRA.lift]: null });
      fight.tell(f, true);
    },
    out(f) {
      const { bout, player } = f, blow = f.last, by = blow?.by ?? null;
      if (f.state !== 'down') return;
      f.state = 'out';
      player.extra({ [EXTRA.lift]: null, [EXTRA.until]: null });
      player.send(TELL.out, { by: by?.id ?? null, name: blow?.name ?? null, kind: blow?.kind ?? 'blow', word: blow?.word ?? null, bout: bout.kind });
      if (by?.player) k.bus.emit('combat:kill', { room: bout.room, by: by.id, target: f.id, kind: 'player' });
      if (bout.on.out) bout.call('out', f, blow); else { bout.leave(player, 'out'); player.respawn('fight'); }
    },
    look(f, dt, now, slow) {
      if (f.state === 'down') {
        const { lift } = f;
        if (lift) {
          const by = f.bout.members.get(lift.by);
          if (!by || by.state !== 'up' || by.away || Math.hypot(by.x - f.x, by.y - f.y, by.z - f.z) > LIFT_REACH + SLACK || by.hurtAt > lift.from) fight.letGo(f); else if (now >= lift.to) fight.up(f);
        } else if (now >= f.until && !f.lost) fight.out(f);
        return;
      }
      if (f.state === 'up' && !f.away && now >= f.reads && f.bout.def.mend !== false && f.hp < f.max && now - f.hurtAt > TIME.mendAfter) { f.hp = Math.min(f.max, f.hp + MEND * dt); if (slow) fight.tell(f); }
    },
    letGo(f) { if (!f.lift) return; f.lift = null; f.until = Math.max(f.until, f.now + 1500); f.player.extra({ [EXTRA.lift]: null, [EXTRA.until]: f.until }); },

    /** Could this have been a hit? The other one is taken from where it was drawn; the wall between them from where they are. */
    reaches(a, b, { reach, wide = 180, dir = null, seen = 0 }) {
      const p = b.at(Math.min(seen, 600)), dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz), gap = d - b.r;
      if (gap > reach + SLACK || p.y > a.y + a.h + reach || p.y + b.h < a.y - reach * 0.6) return false;
      if (dir && wide < 180 && d > b.r + 0.6) {
        const l = Math.hypot(dir[0], dir[2]) || 1, cos = (dx * dir[0] + dz * dir[2]) / (d * l), off = Math.acos(Math.max(-1, Math.min(1, cos))), body = Math.asin(Math.min(1, (b.r + 0.4) / d));
        if (off > wide * DEG + body) return false;
      }
      const [ex, ey, ez] = a.eye(), ty = Math.min(Math.max(ey, p.y + 0.3), p.y + b.h - 0.1);
      return a.bout.room.space.cast(ex, ey, ez, SIGHT, p.x - ex, ty - ey, p.z - ez) > 1 - (b.r + 0.5) / Math.max(d, b.r + 0.5);
    },
  };

  // ── rooms ───────────────────────────────────────────────────────────────
  k.bus.on('room:open', ({ room }) => {
    let next = 0;
    room.onTick((dt, now) => {
      const set = fight.bouts.get(room);
      if (!set?.size) return;
      const slow = now >= next;
      if (slow) next = now + LOOK_MS;
      for (const bout of [...set]) bout.tick(dt, now, slow);
    });
  });
  k.bus.on('room:close', ({ room }) => { for (const bout of [...fight.bouts.get(room) ?? []]) bout.close(); fight.bouts.delete(room); });

  // ── a broken line is nobody's fault, and neither is a page that is loaded anew ──
  k.bus.on('room:leave', ({ room, player, reason }) => {
    const f = fight.of(player);
    if (!f) return;
    if (reason !== 'left' || !f.bout.def.hold || room.closed) { f.bout.leave(player, reason === 'lost' ? 'line' : 'gone'); return; }
    f.absent = f.now; f.away ||= f.now;
    fight.absent.set(f.id, f);
  });
  k.bus.on('room:join', ({ room, player }) => {
    const f = fight.absent.get(player.id), old = f?.player;
    if (!f) return;
    if (f.bout.room !== room) { f.bout.leave(old, 'gone'); return; }
    fight.absent.delete(player.id);
    f.player = player; f.absent = 0;
    player.data.arena = f;
    player.extra(Object.fromEntries(Object.entries(old._extra).filter(([key]) => key === EXTRA.hp || key.startsWith('arena.'))));
    fight.ground(player, true);
    player.teleport(old.x, old.y, old.z, old.yaw);
    resume(player);
  });
  k.bus.on('room:lost', ({ player }) => { const f = fight.of(player); if (f) f.away = f.now; });
  k.bus.on('room:back', ({ player }) => resume(player));
  function resume(player) {
    const f = fight.of(player);
    if (!f) return;
    const gone = f.away ? f.now - f.away : 0;
    if (f.state === 'down' && !f.lift) { f.until += Math.min(gone, f.spared); player.extra({ [EXTRA.until]: f.until }); }
    f.spared = Math.max(0, f.spared - gone);
    f.away = 0;
    if (f.spared) f.safeUntil = Math.max(f.safeUntil, f.now + TIME.safe);
    player.send(TELL.bout, { id: f.bout.id, kind: f.bout.kind, side: f.side });          // the page may have forgotten which kind of fight this is
  }

  // ── helping somebody up ─────────────────────────────────────────────────
  k.net.on(MSG.lift, { schema: SCHEMA.lift, rate: [20, 5], room: true }, ({ player }, { id, on }) => {
    const me = fight.of(player), other = me?.bout.members.get(id);
    if (!on) { if (other?.lift && other.lift.by === me.id) fight.letGo(other); return {}; }
    if (me?.state !== 'up') k.fail('Get up first.');
    if (!other || other.side !== me.side || other.state !== 'down') k.fail('Nobody here needs help.');
    if (Math.hypot(me.x - other.x, me.y - other.y, me.z - other.z) > LIFT_REACH + SLACK) k.fail('Go closer.');
    if (other.lift && other.lift.by !== me.id) k.fail(`Somebody is lifting ${other.name} already. Keep the others busy.`);
    if (other.lift) return {};
    const { now } = me;
    other.lift = { by: me.id, from: now, to: now + TIME.lift };
    other.until = Math.max(other.until, now + TIME.lift + 400);
    other.player.extra({ [EXTRA.lift]: other.lift });
    return {};
  });
  k.net.on(MSG.drop, { schema: SCHEMA.drop, rate: [4, 4], room: true }, ({ player }) => { const f = fight.of(player); if (f?.state === 'down') { f.lift = null; fight.out(f); } return {}; });

  // ── the service of docs/SQUADS.md, for logic, folk and everybody else ───
  const AT_STAKE = new Set(['pit', 'press', 'ring', 'lot']);                    // the yard is for trying things out, and a whole world that fights is no reason to stay in it for ever
  const whole = new WeakMap(), whom = (room, who) => fight.target(room, typeof who === 'string' ? who : who?.id);
  k.provide('combat', {
    /** Makes a whole room a fight in which everybody is on one side (rules.teams(player) -> side for others). null ends it. */
    enable(room, rules) {
      whole.get(room)?.close();
      if (!rules) { whole.delete(room); return null; }
      const [w, h, d] = room.voxels.size, bout = fight.open(room, { kind: rules.kind ?? 'room', area: { x: w / 2, y: 0, z: d / 2, w, h, d }, auto: true, side: rules.teams, mend: rules.mend, on: rules.on });
      whole.set(room, bout);
      return bout;
    },
    hp: player => fight.of(player)?.hp ?? null,
    hurt: (room, target, amount, { by = null, kind, push, name } = {}) => fight.hurt(whom(room, target), amount, { by: by ? whom(room, by) : null, kind, push, name }),
    heal: (room, target, amount) => fight.heal(whom(room, target), amount),
    down: player => fight.of(player)?.state === 'down',
    /** In a fight of The Breakers that costs something to leave? */
    busy(userId) { const p = k.rooms.playerOf(userId); return Boolean(p) && AT_STAKE.has(fight.of(p)?.bout.kind); },
  });
  return { api: fight };
}
