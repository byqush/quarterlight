// What the hands do: strikes, shots, shields, which arms somebody carries, and the dummies one can try them on. Owner: W15.2.
// The browser says whom it hit; the server knows who carries what, how often one can strike, how far one reaches and what stands between.
//
//   arms.kit(userId) -> { melee, shot, shield }     arms.handOf(fighter) -> { arm, guard, ... }     arms.show(fighter) tells everybody what is in the hand
// A blow that meets a shield raised in the last moment (RES.parry) is thrown back. A machine whose blow it was hears of it: bout.foe(ent, { on: { parried(fighter) } }).
import { EXTRA, FULL, MSG, NEAR, PROP, RES, SCHEMA, SIDE, TELL, TIME } from '../shared/ids.js';
import { ARMS, DUMMY, FIRST, FRESH, HOLD, KIT, REEL, SWAP, WIND, fan, muzzle } from '../shared/arms.js';
import { PLACE, G, airOf } from '../shared/plan.js';
import { towards } from '../shared/shapes.js';
import { FLAGS } from '../../../shared/constants.js';

const EARLY = 120;                        // ms a press may come before the last one is quite over: lines tremble. What came early is added to the next wait
const CLOSE = 5;                          // metres within which a blow that was turned back throws the one who dealt it
const AT_RACK = 9;                        // metres to the rack at which arms can be changed in the middle of a fight
const HELD = 0.35;                        // part of a shove that gets through a shield
const LOOK_MS = 500;                      // how often dummies are looked after
const GROUP = 16, AROUND = 7;             // metres: dummies nearer to each other than this share one practice ground, which reaches so far around them
const MOST = 24;                          // dummies that work in one room
const STRIKE = { ms: 1100, wait: 3400, near: 3, reach: 2.7, wide: 50, amount: 12, push: 5 };      // the blow of a dummy: slow, with a sign
const AGAIN = 1100;                       // ms until one is whole again on the practice ground

const over = (map, id) => map[id] ?? 0;

export function create(arena) {
  const { k, fight, shots } = arena;

  // ── what somebody carries ───────────────────────────────────────────────
  const kit = userId => ({ ...FIRST, ...k.store.get(`user:${userId}`, 'arms', {}) });
  const handOf = f => (f.hand ??= { arm: kit(f.id).melee, kit: kit(f.id), next: {}, guard: false, guardAt: 0, lowAt: 0, fresh: false, wind: 0, combo: 0, comboAt: 0, reel: 0 });
  function show(f) {
    const { arm, kit: own } = handOf(f);
    f.player.extra({ [EXTRA.arm]: arm, [KIT]: [own.melee, own.shot, own.shield] });
  }
  const nearRack = (room, p) => room.props.all(PROP.rack).some(r => Math.hypot(r.x - p.x, r.y - p.y, r.z - p.z) < AT_RACK);

  k.props.handle(PROP.rack, { use: (room, prop, player) => ({ arms: kit(player.id) }) });
  k.net.on(MSG.arms, { schema: SCHEMA.arms, rate: [10, 5] }, ({ user, player, room }, arms) => {
    const f = fight.of(player);
    if (f && f.bout.kind !== 'court' && !nearRack(room, player)) k.fail('Not in the middle of a fight. The arms hang in the rack, go there to change them.');
    k.store.set(`user:${user.id}`, 'arms', arms);
    if (f) {
      const hand = handOf(f), shot = ARMS[hand.arm].kind === 'shot';
      hand.kit = { ...arms };
      hand.arm = shot && arms.shot !== hand.arm ? arms.shot : shot ? hand.arm : arms.melee;
      lower(f);
      show(f);
    }
    return { arms };
  });
  k.net.on(MSG.arm, { schema: SCHEMA.arm, rate: [20, 5], room: true }, ({ player }, { arm }) => {
    const f = fight.of(player) ?? k.fail('There is no fight here.'), hand = handOf(f), now = f.now;
    if (ARMS[arm].kind === 'shield' || ![hand.kit.melee, hand.kit.shot].includes(arm)) k.fail('That one still hangs in the rack.');
    if (hand.arm === arm) return {};
    hand.arm = arm; hand.combo = 0; hand.wind = 0;
    hand.next[arm] = Math.max(over(hand.next, arm), now + SWAP);
    show(f);
    return {};
  });

  // ── striking and throwing ───────────────────────────────────────────────
  k.net.on(WIND.ask, { schema: WIND.schema, rate: [30, 5], room: true }, ({ player, room }, { on }) => {
    const f = fight.of(player);
    if (f?.state !== 'up') return {};
    const hand = handOf(f);
    if (on) lower(f);
    hand.wind = on ? room.now : 0;
    room.send(WIND.tell, { by: f.id, arm: hand.arm, on }, { except: f.id, near: [f.x, f.y, f.z, NEAR] });
    return {};
  });

  /** Which blow in a row this one is, 1 to `of`. */
  function count(hand, combo, now) {
    hand.combo = now - hand.comboAt <= combo.within && hand.combo < combo.of ? hand.combo + 1 : 1;
    hand.comboAt = now;
    return hand.combo;
  }

  k.net.on(MSG.act, { schema: SCHEMA.act, rate: [30, 5], room: true }, ({ player, room }, { arm, how, dir, seen, hits }) => {
    const f = fight.of(player) ?? k.fail('There is no fight here.');
    if (f.state !== 'up') k.fail('Get up first.');
    f.reads = 0;                                                                // whoever strikes is not reading
    const hand = handOf(f), def = ARMS[arm], { now } = room;
    if (hand.arm !== arm || !def[how]) k.fail('That is not in your hand.');
    const free = over(hand.next, arm), wound = hand.wind && now - hand.wind >= HOLD - EARLY;
    if (now < free - EARLY || now < hand.reel) return { hits: [] };
    const blow = def[how], l = Math.hypot(...dir), d = l > 0.01 ? dir.map(v => v / l) : [-Math.sin(player.yaw), 0, -Math.cos(player.yaw)];
    // Whoever did not say that he is drawing back pays for it afterwards: a heavy blow never comes cheaper
    hand.next[arm] = Math.max(free, now) + blow.wait + (how === 'heavy' && !wound ? HOLD : 0);
    hand.wind = 0;
    lower(f);
    const n = blow.combo ? count(hand, blow.combo, now) : 0, amount = blow.combo && n === blow.combo.of ? blow.amount * blow.combo.times : blow.amount;
    room.send(TELL.acted, { by: f.id, arm, how, dir: d, n }, { except: f.id, near: [f.x, f.y, f.z, NEAR] });
    if (def.kind === 'shot') {
      const from = hold(f, muzzle(f.x, f.y, f.z, player.yaw));
      for (const way of fan(d, blow)) shots.fire(f.bout, { kind: blow.shot, from, dir: way, amount, push: blow.push, blow: arm, seen, power: blow.power }, f);
      return { hits: [] };
    }
    const out = [], flat = Math.hypot(d[0], d[2]) || 1;
    for (const id of new Set(hits)) {
      const t = fight.target(room, id);
      if (out.length >= blow.most || !t || t.state !== 'up' || !fight.hostile(f, t) || !fight.reaches(f, t, { reach: blow.reach, wide: blow.wide, dir: d, seen })) continue;
      const dx = t.x - f.x, dz = t.z - f.z, far = Math.hypot(dx, dz), round = blow.wide >= 180 && far > 0.1, px = round ? dx / far : d[0] / flat, pz = round ? dz / far : d[2] / flat;
      const r = fight.hurt(t, amount, { by: f, kind: arm, push: [px * blow.push, 2.5, pz * blow.push] });
      out.push([id, r.dealt, r.res]);
    }
    return { hits: out };
  });
  /** The hand itself must not reach through a wall: with one in between the shot starts at the eyes. */
  function hold(f, from) {
    const [x, , z] = f.eye(), y = from[1];
    return f.bout.room.space.cast(x, y, z, 0.1, from[0] - x, 0, from[2] - z) < 0.99 ? f.eye() : from;
  }

  // ── shields ─────────────────────────────────────────────────────────────
  function lower(f) {
    const { hand } = f;
    if (!hand?.guard) return;
    hand.guard = false; hand.lowAt = f.now;
    f.player.extra({ [EXTRA.guard]: null });
  }
  k.net.on(MSG.guard, { schema: SCHEMA.guard, rate: [40, 5], room: true }, ({ player }, { on }) => {
    const f = fight.of(player);
    if (f?.state !== 'up') return {};
    const hand = handOf(f), { now } = f;
    if (!on) { lower(f); return {}; }
    if (hand.guard) return {};
    hand.guard = true; hand.wind = 0; hand.guardAt = now; hand.fresh = now - hand.lowAt >= FRESH;
    player.extra({ [EXTRA.guard]: hand.kit.shield });
    return {};
  });

  /** Is that where the shield is held up to? What comes from right under one's nose counts as well. */
  function faces(t, from, wide) {
    const dx = from[0] - t.x, dz = from[2] - t.z, l = Math.hypot(dx, dz), { yaw } = t.player;
    return l < 0.5 || (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / l >= Math.cos(wide * Math.PI / 180);
  }
  /** The blow goes back: the one who dealt it is thrown and cannot strike for a moment; the one with the shield can at once. */
  function parry(t, blow, def) {
    const { by } = blow;
    blow.amount = 0; blow.push = null; blow.res = RES.parry;
    t.hand.next = {};
    if (shots.landing() || !by || by.state !== 'up') return;
    const dx = by.x - t.x, dz = by.z - t.z, l = Math.hypot(dx, dz) || 1;
    if (l > CLOSE + by.r) return;
    const push = [dx / l * def.throws, 3.5, dz / l * def.throws];
    if (by.player) { by.player.impulse(...push); handOf(by).reel = by.now + REEL; } else if (!by.flat) for (let i = 0; i < 3; i++) by.shove[i] += push[i];
    by.on?.parried?.(t);
  }
  fight.before((t, blow) => {
    if (t.foe) { if (t.dummy) t.dummy.take(blow); return; }
    const { hand } = t;
    if (hand?.guard && blow.from) {
      const def = ARMS[hand.kit.shield];
      if (faces(t, blow.from, def.wide)) {
        // The server looks at a sign of a machine a little after it was full on the screen; that moment belongs to whoever raised the shield in time
        const since = t.now - hand.guardAt - (blow.by?.player || shots.landing() ? 0 : TIME.grace);
        if (hand.fresh && since <= def.parry) parry(t, blow, def);
        else { blow.amount *= 1 - def.keeps; blow.res = RES.block; if (blow.push) blow.push = blow.push.map(v => v * HELD); }
      }
    }
    if (t.bout.practice) spare(t, blow);
  });

  // ── the practice ground ─────────────────────────────────────────────────
  // Nobody's light goes out there: a blow that would do it leaves one last bit, says so, and a moment later one is whole again.
  function spare(f, blow) {
    const n = Math.round(blow.amount);
    if (n < f.hp + f.sh) return;
    f.hp = Math.max(1, n - f.sh + 1);
    f.player.send('notice', { text: 'That one would have put your light out. Here it does not count.', kind: 'info' });
    f.bout.room.after(AGAIN, () => fight.heal(f, FULL));
  }

  class Dummy {
    constructor(yard, prop) {
      this.yard = yard; this.prop = prop; this.falls = false; this.next = 0;
      this.ent = yard.room.ents.spawn({ type: DUMMY.ent, x: prop.x, y: prop.y, z: prop.z, yaw: prop.yaw, state: { kind: 'dummy', prop: prop.id, hp: DUMMY.hp, max: DUMMY.hp } });
      this.t = null;
    }
    /** Puts it on the list of things that can be hit in a bout. */
    enter(bout) {
      if (this.t && this.t.state !== 'gone') this.t.bout.drop(this.t);
      const t = this.t = bout.foe(this.ent, { r: DUMMY.r, h: DUMMY.h, hp: DUMMY.hp, side: SIDE.foe, kind: 'dummy', name: DUMMY.title, flat: true, on: { hurt: () => this.hurt(), parried: () => this.reel() } });
      t.dummy = this;
      this.ent.set({ b: bout.id, hp: DUMMY.hp, act: null });
    }
    get now() { return this.yard.room.now; }
    act(n, ms, more) { this.ent.set({ act: { n, at: this.now, until: this.now + ms, ...more } }); }
    /** It never breaks, so nobody earns anything with it: the blow that would do it knocks it over instead. */
    take(blow) { const n = Math.round(blow.amount); if (n >= this.t.hp) { this.t.hp = n + 1; this.falls = true; } }
    hurt() {
      const { t } = this;
      if (!this.falls) { this.ent.set({ hp: Math.ceil(t.hp) }); return; }
      this.falls = false;
      t.state = 'fallen';
      this.blow?.cancel(); this.blow = null;
      this.ent.set({ hp: 0 });
      this.act('fall', DUMMY.up);
      this.yard.room.after(DUMMY.up, () => {
        if (this.ent.gone || this.t !== t || t.state !== 'fallen') return;
        t.hp = t.max; t.state = 'up'; this.next = this.now + 900;
        this.ent.set({ hp: t.max, act: null });
      });
    }
    reel() { this.act('reel', 1500); this.next = this.now + STRIKE.wait; }
    /** Strikes at whoever stands near, slowly and with a sign, so that one can learn when to raise the shield. */
    strike() {
      const { t, prop } = this;
      if (prop.data?.hits !== 'strikes' || t?.state !== 'up' || this.now < this.next) return;
      let best = null, far = STRIKE.near;
      for (const f of t.bout.people()) { const d = Math.hypot(f.x - t.x, f.z - t.z); if (d < far && Math.abs(f.y - t.y) < 1.5) { far = d; best = f; } }
      if (!best) return;
      const yaw = towards(t, best);
      this.next = this.now + STRIKE.wait;
      this.act('strike', STRIKE.ms, { yaw });
      this.blow = t.bout.blow({ shape: 'cone', x: t.x, y: t.y, z: t.z, yaw, r: STRIKE.reach, w: STRIKE.wide, ms: STRIKE.ms, amount: STRIKE.amount, push: STRIKE.push, kind: 'dummy', by: t });
    }
    remove() { if (this.t && this.t.state !== 'gone') this.t.bout.drop(this.t); this.blow?.cancel(); this.ent.remove(); }
  }

  /** The dummies of one room and the grounds around them. Whoever walks in there without building can strike them. */
  class Practice {
    constructor(room) { this.room = room; this.dummies = new Map(); this.grounds = []; this.key = ''; }

    /** Areas around dummies that stand close together; in the yard the court is one, whatever stands where. */
    group() {
      const list = [...this.dummies.values()], out = [];
      if (arena.inYard(this.room)) {
        const [x0, z0, x1, z1] = PLACE.court, court = { list: [], area: airOf(PLACE.court, G, 8) };
        for (let i = list.length - 1; i >= 0; i--) { const { prop: p } = list[i]; if (p.x >= x0 && p.x <= x1 + 1 && p.z >= z0 && p.z <= z1 + 1) court.list.push(...list.splice(i, 1)); }
        if (court.list.length) out.push(court);
      }
      while (list.length) {
        const own = [list.pop()];
        for (let i = 0; i < own.length; i++) for (let j = list.length - 1; j >= 0; j--) if (Math.hypot(own[i].prop.x - list[j].prop.x, own[i].prop.z - list[j].prop.z) < GROUP && Math.abs(own[i].prop.y - list[j].prop.y) < 4) own.push(...list.splice(j, 1));
        const xs = own.map(d => d.prop.x), zs = own.map(d => d.prop.z), x0 = Math.min(...xs) - AROUND, x1 = Math.max(...xs) + AROUND, z0 = Math.min(...zs) - AROUND, z1 = Math.max(...zs) + AROUND;
        out.push({ list: own, area: { x: (x0 + x1) / 2, y: Math.min(...own.map(d => d.prop.y)), z: (z0 + z1) / 2, w: x1 - x0, h: 6, d: z1 - z0 } });
      }
      return out;
    }

    /** Things come, go and are moved while somebody builds. */
    look() {
      const props = this.room.props.all(PROP.dummy).slice(0, MOST), seen = new Set();
      if (!props.length && !this.dummies.size) return;
      for (const p of props) {
        seen.add(p.id);
        const d = this.dummies.get(p.id);
        if (d && !d.ent.gone && d.ent.x === p.x && d.ent.y === p.y && d.ent.z === p.z) { d.prop = p; continue; }
        if (d && !d.ent.gone) d.remove();
        this.dummies.set(p.id, new Dummy(this, p));
      }
      for (const [id, d] of this.dummies) if (!seen.has(id)) { d.remove(); this.dummies.delete(id); }
      const groups = this.group(), key = groups.map(g => `${g.list.map(d => d.ent.id).sort()}`).join(';');
      if (key !== this.key || this.grounds.some(b => b.closed)) this.lay(groups, key);
      this.lend();
    }
    lay(groups, key) {
      this.key = key;
      for (const d of this.dummies.values()) if (d.t && d.t.state !== 'gone' && d.t.bout.practice) d.t.bout.drop(d.t);      // closing a bout would take the things in it away
      for (const b of this.grounds) b.close();
      this.grounds = groups.map(({ list, area }) => {
        const bout = fight.open(this.room, { kind: 'court', area, on: {} });
        bout.practice = true;
        for (const d of list) { d.home = bout; d.enter(bout); }
        return bout;
      });
    }
    /** A dummy that stands in somebody else's fight (an arena post of a builder) belongs to that one while it lasts. */
    lend() {
      const others = [...fight.bouts.get(this.room) ?? []].filter(b => !b.practice && b.def.area);
      for (const d of this.dummies.values()) {
        const host = others.find(b => b.has(d.ent.x, d.ent.y, d.ent.z)) ?? d.home;
        if (host && !host.closed && (d.t?.bout !== host || d.t.state === 'gone')) d.enter(host);
      }
    }
    welcome() {
      for (const bout of this.grounds) for (const p of this.room.players.values()) {
        const f = fight.of(p), builds = !!(p.flags & FLAGS.BUILDING) || p.mode === 'fly' || p.mode === 'seat';
        if (f?.bout === bout) { if (builds) bout.leave(p, 'busy'); continue; }
        if (!f && !builds && bout.has(p.x, p.y, p.z)) bout.join(p);
      }
    }
  }

  // ── rooms ───────────────────────────────────────────────────────────────
  k.ents.define(DUMMY.ent, { maxSpeed: 0 });
  k.bus.on('room:open', ({ room }) => {
    const practice = room.data.arenaPractice = new Practice(room), shown = new Map();
    let next = 0;
    room.every(LOOK_MS, () => practice.look());
    room.onTick((dt, now) => {
      // Whoever has come into a fight gets his arms into the hand, whoever has left it puts them away
      for (const bout of fight.bouts.get(room) ?? []) for (const f of bout.members.values()) {
        if (!f.hand) { show(f); shown.set(f.id, f); } else if (f.state !== 'up') lower(f);
      }
      for (const [id, f] of shown) if (f.state === 'gone') { shown.delete(id); if (!fight.of(f.player)) f.player.extra({ [KIT]: null }); }
      if (now < next) return;
      next = now + 200;
      practice.welcome();
      for (const d of practice.dummies.values()) d.strike();
    });
  });

  return { api: { kit, show, handOf } };
}
