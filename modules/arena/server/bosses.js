// The Magnet and the Press, and the hall in which the Press can be called. Owner: W15.5. The signature of spawn is frozen, the Pit calls it for waves 5 and 10:
//
//   bosses.spawn(bout, 'magnet' | 'press', [x, y, z], { people }) -> Target or null      a Target like any machine: when it breaks, bout.on.broken(target) is called
//     people: how many it is made for, those standing in the bout when left out. It grows by itself when more come. at: any open ground, it comes down from above
//   target.boss is the Boss below. Nobody is paid here: whoever calls it decides that.
//   bosses.count(room) -> how many are at work
//
// A boss plays the list of its phase, over and over: a few blows, each with its sign or a shot one can see, then a big one, and after that it lies open for some seconds.
// Closed, only a part of a blow gets through (ARMOUR). What it does stands in server/bosses/magnet.js and press.js.
//
// The hall of the yard: room state 'arena.boss' { phase: 'idle' | 'fight' | 'won' | 'lost', since, people, last: { ms, names, at, record } | null, top: [{ initials, name, ms, people }] }.
// Message arena.boss { do: 'ring', boss, prop } -> { in: true }. since: server time at which the clock started.
import { BOARD, ENT, MARK, MSG, NEAR, PROP, RES, SCHEMA, SIDE, STATE, TELL } from '../shared/ids.js';
import { ARMOUR, BOSSES, ENTER, FALL, TURN, TURNS, isOpen } from '../shared/bosses.js';
import { G, airOf } from '../shared/plan.js';
import { ahead, towards, turn } from '../shared/shapes.js';
import { HALL } from './world/press.js';
import { magnet } from './bosses/magnet.js';
import { press } from './bosses/press.js';
import { freeSpot } from './spot.js';

const MINDS = { magnet, press };
const THINK_MS = 300;                     // while nobody stands, how often it looks up
const REEL_MS = 1900, REEL_AGAIN = 9000;  // a blow that was turned back opens it for so long, and not again before
const STEP = 1.2;                         // metres it climbs or goes down
const GIFT = { ms: 4200, heal: 40, r: 2 };
const DOWN = [0, -1, 0];

export class Boss {
  constructor(arena, bout, kind, [x, y, z], people) {
    this.arena = arena; this.bout = bout; this.room = bout.room; this.kind = kind; this.def = BOSSES[kind]; this.mind = MINDS[kind];
    this.people = Math.max(1, people); this.phase = 1; this.i = 0; this.timers = []; this.signs = []; this.helpers = new Set();
    this.act = null; this.over = 0; this.floor = y; this.target = null; this.goal = null; this.slide = null; this.reeled = -REEL_AGAIN; this.told = 0; this.dirty = false;
    this.x = x; this.z = z; this.floor = this.ground(x, z, y) ?? y;
    const near = this.nearest(), hp = this.def.hp + this.def.each * (this.people - 1);
    this.yaw = near ? towards(this, near) : 0;
    const until = this.now + ENTER;
    this.act = { n: 'enter', at: this.now, until }; this.over = until;
    this.ent = this.room.ents.spawn({ type: ENT.boss, x, y: this.floor + this.mind.hover, z, yaw: this.yaw, state: { b: bout.id, kind, hp, max: hp, phase: 1, act: this.act } });
    const t = this.t = bout.foe(this.ent, { r: this.def.r, h: this.def.h, hp, side: SIDE.foe, kind, name: this.def.name, flat: true, on: {
      hurt: () => { this.dirty = true; }, broken: () => this.fall(), parried: () => this.reel(),
    } });
    t.boss = this;
    t.safeUntil = until;
    this.blow({ shape: 'circle', r: this.def.r + 2.2, ms: ENTER, amount: 20, push: 9, word: 'It comes down where the floor lights up. Give it room.' });
  }
  get now() { return this.room.now; }
  get y() { return this.floor; }

  // ── what the lists of blows are made of ─────────────────────────────────
  later(ms, fn) { this.timers.push({ at: this.now + ms, fn }); }
  /** Shows something for ms; the next thing begins after it. */
  play(n, ms, more) { this.act = { n, at: this.now, until: this.now + ms, ...more }; this.over = this.act.until; this.ent.set({ act: this.act }); }
  /** A blow of the boss: like bout.blow, from where it stands. */
  blow(o) {
    const e = this.bout.blow({ x: this.x, y: this.floor, z: this.z, yaw: this.yaw, kind: this.kind, tone: 'boss', by: this.t, ...o });
    this.signs.push(e);
    if (this.signs.length > 40) this.signs.splice(0, 20);
    return e;
  }
  shoot(o) { return this.arena.shots?.fire?.(this.bout, { name: this.def.name, ...o }, this.t); }
  standing() { return this.bout.people().filter(f => f.side !== SIDE.foe && !f.lost); }
  nearest() {
    let best = null, far = Infinity;
    for (const f of this.standing()) { const d = Math.hypot(f.x - this.x, f.z - this.z); if (d < far) { far = d; best = f; } }
    return best;
  }
  /** n different people, those who stand nearest first in half of the cases, so that nobody is forgotten. */
  some(n) {
    const all = this.standing();
    for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
    return all.slice(0, n);
  }
  /** The floor under a place, a little above or below the one it is on, or null. */
  ground(x, z, from = this.floor) { const hit = this.room.voxels.raycast([x, from + 2.5, z], DOWN, 8); return hit ? from + 2.5 - hit.t : null; }
  solid(x, z, y) { return this.room.voxels.solid(Math.floor(x), Math.floor(y), Math.floor(z)); }
  /** It lets itself fall in ms. */
  drop(ms) { this.later(ms, () => { this.act.low = true; }); }
  /** Could it stand there? Its feet need a floor, its sides need air, and it stays on the ground of the fight. */
  room4(x, z) {
    const r = this.mind.wide, floor = this.ground(x, z);
    if (floor === null || Math.abs(floor - this.floor) > STEP || !this.bout.has(x, floor + 0.5, z, -r * 0.6)) return null;
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (this.solid(px, pz, floor + 1.6) || this.solid(px, pz, floor + 3.2)) return null; }
    return floor;
  }
  /** Metres that are free in a direction, at most max. */
  free(yaw, max) {
    const [dx, dz] = ahead(yaw);
    let d = 1;
    while (d < max && this.room4(this.x + dx * d, this.z + dz * d) !== null) d += 1;
    return d - 1;
  }
  /** Goes to a place within ms, through the air: for falls and charges. The place has to be one from room4 or free. */
  glide(x, z, ms) { this.slide = { x0: this.x, z0: this.z, x, z, at: this.now, until: this.now + ms }; }

  // ── one step ────────────────────────────────────────────────────────────
  tick(dt, now) {
    const { t } = this;
    if (t.state !== 'up') return false;   // broken, or its fight was closed
    this.grow();
    for (let i = 0; i < this.timers.length; i++) if (now >= this.timers[i].at) { const { fn } = this.timers.splice(i--, 1)[0]; fn(); }
    if (now >= this.over) this.next();
    this.move(dt, now);
    if (this.dirty && now - this.told >= 100) { this.dirty = false; this.told = now; this.ent.set({ hp: Math.ceil(t.hp) }); }
    return true;
  }
  /** More people than it was made for: it becomes heavier, by what they would have cost at the beginning. */
  grow() {
    const n = this.bout.members.size, { t, def } = this;
    if (n <= this.people) return;
    const more = def.each * (n - this.people), part = t.hp / t.max;
    this.people = n;
    t.max += more; t.hp = Math.min(t.max, t.hp + more * part);
    this.ent.set({ max: t.max, hp: Math.ceil(t.hp) });
  }
  next() {
    const due = TURNS.reduce((n, part) => n + (this.t.hp <= this.t.max * part ? 1 : 0), 1);
    if (due > this.phase) { this.change(due); return; }
    if (!this.standing().length) { if (this.act?.n !== 'idle') this.play('idle', THINK_MS); else this.over = this.now + THINK_MS; return; }
    this.target = this.nearest();
    const list = this.mind.lists[this.phase - 1], name = list[this.i++ % list.length];
    if (name === 'open') this.play('open', this.mind.open[this.phase - 1]);
    else if (name === 'rest') this.play('idle', this.mind.rest[this.phase - 1]);
    else this.mind.blows[name](this);
  }
  change(phase) {
    this.phase = phase; this.i = 0;
    this.t.safeUntil = Math.max(this.t.safeUntil, this.now + TURN);
    this.play('turn', TURN);
    this.ent.set({ phase });
    this.blow({ shape: 'circle', r: this.def.r + 2.4, ms: 1000, amount: 10, push: 13, up: 4, word: 'When the horn sounds it throws everybody off. Step back for a moment.' });
    this.gifts();
  }
  /** Bulbs roll out of it when it changes: whoever stands in the teal light when it is full gets some health back. */
  gifts() {
    const n = Math.ceil(this.standing().length / 2) || 1, turned = Math.random() * 6.28;
    for (let i = 0, tries = 0; i < n && tries < 24; tries++) {
      const a = turned + tries * 2.4, d = 7 + Math.random() * 4, x = this.x + Math.sin(a) * d, z = this.z + Math.cos(a) * d, y = this.ground(x, z);
      if (y === null || Math.abs(y - this.floor) > STEP || this.solid(x, z, y + 0.6) || !this.bout.has(x, y + 0.5, z, -2)) continue;
      i++;
      this.signs.push(this.bout.blow({ shape: 'circle', x, y, z, r: GIFT.r, ms: GIFT.ms, amount: 0, side: SIDE.foe, tone: 'gift', kind: 'gift', on: hit => { for (const f of hit) { this.arena.fight.heal(f, GIFT.heal); this.room.send(TELL.boss, { gift: f.id, at: [x, y, z] }, { near: [x, y, z, NEAR] }); } } }));
    }
  }

  move(dt, now) {
    const { mind } = this;
    const y = this.floor + (isOpen(this.act) || this.act.low ? 0 : mind.hover);
    let { yaw } = this;
    if (this.slide) {
      const s = this.slide, k = Math.min(1, (now - s.at) / (s.until - s.at)), e = k * k * (3 - 2 * k), floor = this.ground(this.x = s.x0 + (s.x - s.x0) * e, this.z = s.z0 + (s.z - s.z0) * e);
      if (floor !== null && Math.abs(floor - this.floor) <= STEP) this.floor = floor;
      if (k >= 1) this.slide = null;
    } else if (!isOpen(this.act) && this.act.n !== 'enter' && this.act.n !== 'turn') {
      const f = this.target?.state === 'up' ? this.target : (this.target = this.nearest());
      if (f) {
        const far = Math.hypot(f.x - this.x, f.z - this.z), d = turn(yaw, towards(this, f)), most = mind.turn * dt;
        if (!this.act.still) yaw += Math.max(-most, Math.min(most, d));
        if (far > mind.near && (this.act.n === 'idle' || mind.walks.includes(this.act.n))) this.walk((f.x - this.x) / far * mind.speed * dt, (f.z - this.z) / far * mind.speed * dt);
      }
    }
    this.yaw = yaw;
    const from = this.ent;
    if (Math.abs(from.x - this.x) + Math.abs(from.y - y) + Math.abs(from.z - this.z) + Math.abs(turn(this.shown ?? 9, yaw)) < 0.001) return;
    this.shown = yaw;
    this.ent.move({ x: this.x, y: y > from.y ? Math.min(y, from.y + 3 * dt) : Math.max(y, from.y - 22 * dt), z: this.z, yaw });
  }
  /** One step, along the wall when there is one. */
  walk(dx, dz) {
    for (const [x, z] of [[this.x + dx, this.z + dz], [this.x + dx, this.z], [this.x, this.z + dz]]) {
      const floor = this.room4(x, z);
      if (floor === null) continue;
      this.x = x; this.z = z; this.floor = floor;
      return;
    }
  }

  // ── being hit ───────────────────────────────────────────────────────────
  /** Asked before a blow lands: closed, it takes only a part. */
  armour(blow) { if (!isOpen(this.act)) { blow.amount *= ARMOUR; blow.res = RES.block; } }
  /** Its blow was turned back by a shield in the last moment: it stands open for a breath, and what it was about to do does not happen. */
  reel() {
    if (this.now - this.reeled < REEL_AGAIN || isOpen(this.act) || this.act.n === 'turn' || this.t.state !== 'up') return;
    this.reeled = this.now;
    this.quiet();
    this.play('reel', REEL_MS);
  }
  /** Takes back everything that has not happened yet. */
  quiet() { for (const e of this.signs) e.cancel(); this.signs.length = this.timers.length = 0; this.slide = null; }
  fall() {
    this.quiet();
    this.act = { n: 'fall', at: this.now, until: this.now + FALL };
    this.ent.set({ hp: 0, act: this.act });
    for (const h of this.helpers) if (h.state === 'up') this.arena.fight.hurt(h, h.hp + h.sh, { kind: this.kind, name: this.def.name });      // what it called stops with it
    const { ent } = this;
    this.room.after(FALL, () => { if (!ent.gone) ent.remove(); });
  }
  /** Machines that it calls to its side. */
  call(kind, n) {
    for (const h of this.helpers) if (h.state !== 'up') this.helpers.delete(h);
    for (let i = 0; i < n; i++) {
      const a = this.yaw + Math.PI * 0.5 + (i % 2 ? Math.PI : 0) + (i >> 1) * 0.5, x = this.x + Math.sin(a) * (this.def.r + 1.4), z = this.z + Math.cos(a) * (this.def.r + 1.4), y = this.ground(x, z);
      if (y === null || Math.abs(y - this.floor) > STEP || this.solid(x, z, y + 0.6)) continue;
      const h = this.arena.foes?.spawn?.(this.bout, kind, [x, y, z], { yaw: this.yaw });
      if (h) this.helpers.add(h);
    }
  }
  get called() { let n = 0; for (const h of this.helpers) if (h.state === 'up') n++; return n; }
}

// ── the hall in the yard ──────────────────────────────────────────────────
const MOST = 8, STAY = 6000, LATE = 2;    // people; ms the end is shown; whoever comes when it has reached this phase is paid, but not timed

class Hall {
  constructor(arena, room) {
    this.arena = arena; this.k = arena.k; this.room = room; this.run = null; this.last = null;
    this.tell('idle');
  }
  tell(phase) {
    const top = this.k.scores.top(BOARD.press, 3).map(s => ({ initials: s.initials, name: s.name, ms: s.score, people: s.meta?.people ?? 1 }));
    this.room.state.set(STATE.boss, { phase, since: this.run?.since ?? 0, people: this.run?.bout.members.size ?? 0, last: this.last, top });
  }
  ring(player) {
    const { k, arena } = this, { run } = this;
    if (run?.over) k.fail('It is still coming apart. Give it a moment, then ring again.');
    if (!run) { this.start(); arena.fight.call(this.room, player, `${player.name} has rung for the Press. The bell of the hall takes you in as well.`); }
    const now = this.run, n = now.bout.members.size, x = HALL.x + ((n % 4) - 1.5) * 3, z = HALL.in + (n >> 2) * 2;
    if (arena.fight.of(player)?.bout === now.bout) return { in: true };
    const at = freeSpot(this.room, { x, y: G, z }, new Set([player.id]));
    now.bout.join(player, { at: [at.x, G, at.z, 0] });
    arena.news.begins(player.id, { kind: 'press' });
    if (!now.names.has(player.id)) now.names.set(player.id, { name: player.name, timed: now.boss.boss.phase < LATE, dealt: 0 });       // whoever comes back keeps what they did
    this.tell('fight');
    return { in: true };
  }
  start() {
    const { room, arena } = this, run = this.run = { since: room.now + ENTER, names: new Map(), over: false, bout: null, boss: null };
    run.bout = arena.fight.open(room, {
      kind: 'press', area: airOf([HALL.x0, HALL.z0, HALL.x1, HALL.z1], G, 12), most: MOST, hold: true,
      on: {
        hurt: (t, blow, { dealt }) => { const who = t === run.boss && blow.by?.player && run.names.get(blow.by.id); if (who) who.dealt += dealt; },
        broken: t => { if (t === run.boss) this.won(run); },
        out: f => { run.bout.leave(f.player, 'out'); this.outside(f.player); },
        outside: f => { run.bout.leave(f.player, 'outside'); if (!run.over) f.player.send('notice', { text: 'You left the hall, and the fight with it. The bell takes you back in.', kind: 'info' }); },
        leave: (f, why) => { arena.news.ends(f.id); if (room.closed && !run.over) arena.news.later(f.id, arena.news.stopped({ kind: 'press' })); else if (why === 'line' && !run.over) arena.news.tell(f.id, 'You were offline for too long and are out of the fight against the Press. Ring the bell, and it comes again.'); if (!run.over) { if (run.bout.members.size) this.tell('fight'); else this.lost(run); } },
      },
    });
    run.boss = arena.bosses.spawn(run.bout, 'press', [HALL.x, G, HALL.back], { people: 1 });
  }
  outside(player) {
    const m = this.room.world.marks[MARK.bell]?.[0];
    if (!m) { player.respawn('fight'); return; }
    const at = freeSpot(this.room, { x: m.x + 2, y: G, z: m.z + 2.5 }, new Set([player.id]));
    player.teleport(at.x, G, at.z, 0);
  }
  lost(run) { run.over = true; this.end(run, 'lost'); }
  /** It counts for everybody who stands there and for everybody who hit it, also when their light went out a second before the end. */
  won(run) {
    const { k, room } = this, ms = Math.max(1000, Math.round(room.now - run.since)), economy = k.tryUse('economy');
    const all = [...run.names].filter(([id, who]) => (who.dealt > 0 || run.bout.members.has(id)) && k.users.get(id)), people = all.length;
    const record = all.some(([, who]) => who.timed) && !k.scores.top(BOARD.press, 1).some(s => s.score <= ms);
    for (const [id, who] of all) {
      if (who.timed) k.scores.submit(BOARD.press, id, ms, { people });
      if (who.dealt) try { economy?.reward(id, { coins: BOSSES.press.worth }, 'You broke the Press', `arena:${run.bout.id}:${id}`); } catch (err) { k.log.error('the prize of the Press:', err); }
    }
    run.over = true;
    for (const id of run.bout.members.keys()) this.arena.news.ends(id);
    this.last = { ms, names: all.map(([, who]) => who.name), at: room.now, record };
    this.tell('won');
    for (const f of run.bout.members.values()) if (f.state === 'down') this.arena.fight.up(f);              // it is over, nobody has to lie there
    room.after(STAY, () => this.end(run, 'idle'));
  }
  end(run, phase) {
    if (this.run !== run) return;
    this.run = null;
    run.bout.close();
    this.tell(phase);
  }
}

export function create(arena) {
  const { k, fight } = arena, rooms = new Map();
  k.ents.define(ENT.boss, { maxSpeed: 0 });
  fight.before((t, blow) => t.boss?.armour(blow));

  function spawn(bout, kind, at, { people = bout.people().length } = {}) {
    const set = rooms.get(bout.room);
    if (!BOSSES[kind] || !set || bout.closed) return null;
    const boss = new Boss(arena, bout, kind, at, people);
    set.add(boss);
    return boss.t;
  }

  k.bus.on('room:open', ({ room }) => {
    const set = new Set();
    rooms.set(room, set);
    room.onTick((dt, now) => { for (const boss of set) if (!boss.tick(dt, now)) set.delete(boss); });
    if (arena.inYard(room)) room.data.arenaHall = new Hall(arena, room);
  });
  k.bus.on('room:close', ({ room }) => rooms.delete(room));

  /** The bell was rung, by the message or by the prompt of a browser that knows nothing better. */
  function ring(room, prop, player) {
    if (Math.hypot(player.x - prop.x, player.y - prop.y, player.z - prop.z) > 5) k.fail('Go closer to the bell.');
    if (room.data.arenaHall) return room.data.arenaHall.ring(player);
    return arena.kit?.ring?.(room, prop, player) ?? k.fail('This bell does not work right now. Try again in a moment.');
  }
  k.net.on(MSG.boss, { schema: SCHEMA.boss, rate: [4, 5], room: true }, ({ player, room }, { boss, prop: id }) => {
    const prop = room.props.get(id);
    if (prop?.type !== PROP.bell) k.fail('That bell is no longer there.');
    if ((prop.data.boss ?? 'magnet') !== boss) k.fail('This bell calls another machine now. Try again.');
    return ring(room, prop, player);
  });
  return { api: { spawn, ring, count: room => rooms.get(room)?.size ?? 0 } };
}
