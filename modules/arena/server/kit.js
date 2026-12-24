// The arena kit: what builders put into their own worlds to make a place where one may fight. Owner: W15.5.
//
// A post opens a bout in its circle of light. A crate and a bell belong to the nearest post whose light ends within KIT_LIMIT.reach metres of them.
// It works without a single wire: a crate that nobody has wired opens when somebody steps into the light, and a bell can be rung by hand. Wires (service "logic") take over
// where they are laid. Nothing here pays coins or writes on a board: a world of one's own would be a mint.
//
//   kit.ring(room, prop, player) -> { in: true }, or a sentence that says what is missing
//
// Room state 'arena.k.<prop id>' { s, n }, for the line over each part:
//   post   off | many (too many posts) | bare (nothing here to fight) | ready | fight, n: people standing
//   crate  nopost | full (too many machines) | ready (opens by itself) | wired | out, n: machines that still work
//   bell   nopost | small (the light is too narrow for it) | ready | out
import { FLAGS } from '../../../shared/constants.js';
import { ENT, PROP, SIDE } from '../shared/ids.js';
import { BOSSES, KIT_LIMIT, KIT_STATE } from '../shared/bosses.js';
import { towards } from '../shared/shapes.js';

const LOOK_MS = 400;
const HIGH = 9, LOW = 8;                  // metres of air that belong to the light; how much higher or lower a part of the kit may stand
const FIRST = 1400, EACH = 420;           // ms until a crate opens by itself, and between two machines that climb out
const ROOMY = 10;                         // metres of light a boss needs around the post
const BACK = 2.4;                         // metres outside the light to which one is brought whose light went out

const NEEDS = {
  nopost: `There is no arena post near enough. Put one within ${KIT_LIMIT.reach} metres: its light is the ground one fights on.`,
  small: `It needs more room. Set the radius of the arena post to ${ROOMY} metres or more.`,
  off: 'The arena post is switched off. Use the switch it is wired to, or cut the wire.',
  many: `Only ${KIT_LIMIT.posts} arena posts can work in one world. Take one away.`,
  busy: 'It is here already. Look up.',
  full: `${KIT_LIMIT.machines} machines are at work already, and more do not fit.`,
};

export function create(arena) {
  const { k, fight } = arena;

  class Kit {
    constructor(room) { this.room = room; this.posts = new Map(); this.parts = new Map(); this.stale = false; room.every(LOOK_MS, () => this.look()); }

    // ── parts come, change and go ─────────────────────────────────────────
    add(prop) {
      if (prop.type === PROP.post) this.posts.set(prop.id, { prop, bout: null, at: '', people: 0, empty: 0, alive: false, s: '' });
      else this.parts.set(prop.id, { prop, left: 0, due: 0, run: 0, boss: null, s: '' });
      this.stale = true;
    }
    drop(prop) {
      const post = this.posts.get(prop.id), part = this.parts.get(prop.id);
      this.posts.delete(prop.id); this.parts.delete(prop.id);
      if (post) this.shut(post);
      if (part) this.recall(t => t.part === part);
      this.room.state.del(KIT_STATE + prop.id);
      this.stale = true;
    }
    say(e, s, n = 0) {
      if (e.s === `${s}|${n}`) return;
      e.s = `${s}|${n}`;
      this.room.state.set(KIT_STATE + e.prop.id, { s, n });
    }
    /** Is a level input on, or does no wire reach it? */
    switched(prop) { const g = nodesOf(this.room).get(prop.id); return g ? g.on('run', true) : true; }
    wired(prop, port) {
      const g = nodesOf(this.room).get(prop.id);
      return g ? g.wires(port).of > 0 : false;
    }
    fire(prop, port, value, player) { try { k.tryUse('logic')?.fire(this.room, prop.id, port, value, player ?? null); } catch (err) { k.log.error(`kit, ${port}:`, err); } }

    // ── the light ─────────────────────────────────────────────────────────
    open(post) {
      const { prop } = post, { r, sides } = this.dataOf(prop), { x, y, z } = prop;
      let turnOf = 0;
      const bout = post.bout = fight.open(this.room, {
        kind: 'post', area: { x, y, z, w: r * 2, h: HIGH, d: r * 2, round: true }, auto: true, most: 24,
        // Whoever sets blocks here is at work, and machines wait until the tools are away. Only for those who may build: for others the word of their browser would be a way out of any blow.
        idle: p => (p.flags & FLAGS.BUILDING) !== 0 && k.worlds.can(p.user, this.room.world, 'build', { room: this.room }),
        side: sides === 'each' ? p => p.id : sides === 'teams' ? () => {
          const n = [0, 0];
          for (const f of bout.members.values()) n[f.side === SIDE.ember ? 0 : 1]++;
          return n[0] === n[1] ? [SIDE.ember, SIDE.teal][turnOf++ % 2] : n[0] < n[1] ? SIDE.ember : SIDE.teal;
        } : SIDE.crew,
        on: {
          join: f => { f.door = this.doorOf(post, f); this.fire(prop, 'entered', 1, f.player); },
          down: f => this.fire(prop, 'down', 1, f.player),
          out: f => { const { door } = f; bout.leave(f.player, 'out'); if (door) f.player.teleport(...door); else f.player.respawn('fight'); },
          broken: (t, blow) => this.broken(post, t, blow.by?.player ?? null),
        },
      });
    }
    dataOf(prop) { return { ...k.reg.props.get(prop.type)?.data, ...prop.data }; }
    /** A place outside the light on the side from which somebody came in, or null when nobody can stand there. */
    doorOf({ prop }, f) {
      const r = this.dataOf(prop).r + BACK, a = Math.atan2(f.x - prop.x, f.z - prop.z), x = prop.x + Math.sin(a) * r, z = prop.z + Math.cos(a) * r, y = this.floor(x, f.y, z);
      return y !== null && this.room.space.fits(x, y + 0.02, z) ? [x, y + 0.02, z, towards({ x, z }, prop)] : null;
    }
    floor(x, y, z) { const hit = this.room.voxels.raycast([x, y + 2, z], [0, -1, 0], 12); return hit ? y + 2 - hit.t : null; }
    shut(post) {
      const { bout } = post;
      post.bout = null; post.people = 0; post.empty = 0; post.alive = false;
      if (!bout) return;
      for (const e of this.parts.values()) if (e.ground === post) this.reset(e);
      for (const t of bout.foes) t.boss?.quiet();
      bout.close();
    }
    reset(e) { e.left = 0; e.boss = null; e.run++; e.due = 0; }
    /** Takes machines away without breaking them. */
    recall(which) {
      for (const { bout } of this.posts.values()) if (bout) for (const t of [...bout.foes]) {
        if (!which(t)) continue;
        t.boss?.quiet();
        for (const h of t.boss?.helpers ?? []) if (bout.foes.has(h)) { bout.drop(h); if (!h.ent.gone) h.ent.remove(); }
        bout.drop(t);
        if (!t.ent.gone) t.ent.remove();
      }
    }
    postOf(prop) {
      let best = null, far = KIT_LIMIT.reach;
      for (const post of this.posts.values()) {
        const { r } = this.dataOf(post.prop), d = Math.hypot(prop.x - post.prop.x, prop.z - post.prop.z) - r;
        if (d < far && Math.abs(prop.y - post.prop.y) <= LOW) { far = d; best = post; }
      }
      return best;
    }

    // ── what comes out ────────────────────────────────────────────────────
    get machines() { return this.room.ents.all(ENT.foe).length; }
    /** Opens a crate. The answer is a word of NEEDS, or null when it opens. */
    unpack(e) {
      const post = e.ground = this.postOf(e.prop), { foe, count } = this.dataOf(e.prop);
      if (!post) return 'nopost';
      if (!post.bout) return this.switched(post.prop) ? 'many' : 'off';
      if (e.left > 0) return 'busy';
      const waiting = [...this.parts.values()].reduce((n, o) => n + (o.soon ?? 0), 0), n = Math.min(count, KIT_LIMIT.machines - this.machines - waiting);
      if (n <= 0) { this.say(e, 'full'); e.fullUntil = this.room.now + 4000; return 'full'; }
      const { bout } = post, run = ++e.run;
      e.left = e.soon = n;
      e.due = 0;
      post.empty = 0;
      for (let i = 0; i < n; i++) this.room.after(200 + i * EACH, () => {
        e.soon = Math.max(0, e.soon - 1);
        if (e.run !== run || bout.closed || this.parts.get(e.prop.id) !== e) return;
        const t = this.climb(bout, e.prop, foe, i);
        if (t) t.part = e; else if (--e.left <= 0) e.left = 0;
      });
      return null;
    }
    climb(bout, prop, foe, i) {
      const s = prop.scale || 1, a = prop.yaw + ((i % 3) - 1) * 0.5, x = prop.x + Math.sin(a) * 1.7 * s, z = prop.z + Math.cos(a) * 1.7 * s, y = this.floor(x, prop.y, z);
      const free = y !== null && !this.room.voxels.solid(Math.floor(x), Math.floor(y + 0.5), Math.floor(z));
      return arena.foes?.spawn?.(bout, foe, free ? [x, y, z] : [prop.x, prop.y + 1.65 * s, prop.z], { yaw: prop.yaw + Math.PI }) ?? null;
    }
    /** Calls the boss of a bell. */
    call(e, player) {
      const post = e.ground = this.postOf(e.prop);
      if (!post) return 'nopost';
      if (!post.bout) return this.switched(post.prop) ? 'many' : 'off';
      const { r } = this.dataOf(post.prop);
      if (r < ROOMY) return 'small';
      if ([...this.parts.values()].filter(o => o.boss).length >= KIT_LIMIT.bosses) return 'busy';
      const { prop } = post, a = player ? Math.atan2(prop.x - player.x, prop.z - player.z) : prop.yaw, d = Math.min(9, r * 0.45), x = prop.x + Math.sin(a) * d, z = prop.z + Math.cos(a) * d;
      const t = arena.bosses?.spawn?.(post.bout, this.dataOf(e.prop).boss, [x, this.floor(x, prop.y, z) ?? prop.y, z], { people: Math.max(1, post.bout.members.size) });
      if (!t) return 'busy';
      t.part = e; e.boss = t;
      post.empty = 0;
      this.fire(e.prop, 'came', 1, player);
      this.stale = true;
      return null;
    }
    broken(post, t, player) {
      const e = t.part;
      if (!e) return;
      t.part = null;
      if (e.boss === t) {
        e.boss = null;
        this.fire(e.prop, 'won', 1, player);
        this.tell(post, `${BOSSES[t.kind].name} is broken. Ring the bell, and it comes again.`);
      } else if (e.left > 0) {
        this.fire(e.prop, 'broken', 1, player);
        if (--e.left > 0) return;
        this.fire(e.prop, 'empty', 1, player);
        if (![...this.parts.values()].some(o => o.ground === post && (o.left || o.boss || this.wired(o.prop, 'open')))) this.tell(post, 'All of them are broken. Step out of the light and in again, and more will come.');
      }
      this.stale = true;
    }
    tell(post, text) { for (const f of post.bout?.members.values() ?? []) f.player.send('notice', { text, kind: 'good' }); }

    // ── a look around, a few times a second ───────────────────────────────
    look() {
      const { now } = this.room;
      if (this.stale) { this.stale = false; for (const e of this.parts.values()) if (!e.left && !e.boss) e.ground = this.postOf(e.prop); }
      let open = 0;
      for (const post of this.posts.values()) {
        const { prop } = post, d = this.dataOf(prop), at = `${prop.x},${prop.y},${prop.z},${d.r},${d.sides}`, on = this.switched(prop), may = open < KIT_LIMIT.posts;
        if (post.bout && (!on || !may || post.at !== at)) this.shut(post);
        if (!post.bout && on && may) { post.at = at; this.open(post); this.stale = true; }
        if (!post.bout) { this.say(post, on ? 'many' : 'off'); continue; }
        open++;
        this.watch(post, now);
      }
      for (const e of this.parts.values()) this.state(e, now);
    }
    watch(post, now) {
      const { bout, prop } = post, n = bout.people().length, inside = bout.members.size;
      if (n !== post.people) { post.people = n; this.fire(prop, 'people', n); }
      if (inside && !post.alive) {                              // the first one steps in: what nobody has wired opens by itself
        post.alive = true;
        for (const e of this.parts.values()) if (e.ground === post && e.prop.type === PROP.spawner && !e.left && !this.wired(e.prop, 'open')) e.due = now + FIRST;
      }
      if (inside) post.empty = 0;
      else {
        if (!bout.foes.size) post.alive = false;
        else if (!post.empty) post.empty = now;
        else if (now - post.empty > KIT_LIMIT.empty) {          // nobody came back: they pack up
          for (const e of this.parts.values()) if (e.ground === post) this.reset(e);
          this.recall(t => t.bout === bout);
          post.alive = false; post.empty = 0;
        }
      }
      const armed = this.dataOf(prop).sides !== 'crew' || [...this.parts.values()].some(e => e.ground === post);
      this.say(post, inside ? 'fight' : armed ? 'ready' : 'bare', n);
    }
    state(e, now) {
      const { prop, ground } = e;
      if (e.due && now >= e.due) { e.due = 0; if (ground?.bout?.members.size) this.unpack(e); }
      if (e.left) this.say(e, 'out', e.left);
      else if (e.boss) this.say(e, 'out', 1);
      else if (!ground) this.say(e, 'nopost');
      else if (prop.type === PROP.bell) this.say(e, this.dataOf(ground.prop).r < ROOMY ? 'small' : 'ready');
      else if (e.fullUntil > now) this.say(e, 'full');
      else this.say(e, this.wired(prop, 'open') ? 'wired' : 'ready');
    }
  }

  const nodes = new WeakMap();             // room -> Map prop id -> what the logic module gives a behaviour. Two copies of a world have the same ids
  const nodesOf = room => nodes.get(room) ?? nodes.set(room, new Map()).get(room);
  const kitOf = room => (arena.inYard(room) ? null : room.data.arenaKit ??= new Kit(room));
  for (const type of [PROP.post, PROP.spawner]) k.props.handle(type, { open: (room, prop) => kitOf(room)?.add(prop), remove: (room, prop) => kitOf(room)?.drop(prop) });
  k.props.handle(PROP.bell, {
    open: (room, prop) => kitOf(room)?.add(prop), remove: (room, prop) => kitOf(room)?.drop(prop),
    use: (room, prop, player) => arena.bosses?.ring?.(room, prop, player) ?? k.fail('This bell does not work right now. Try again in a moment.'),
  });
  k.bus.on('prop:update', ({ room, prop }) => { if (room.data.arenaKit && [PROP.post, PROP.spawner, PROP.bell].includes(prop.type)) room.data.arenaKit.stale = true; });

  return {
    api: {
      ring(room, prop, player) {
        const kit = kitOf(room), e = kit?.parts.get(prop.id) ?? k.fail('This bell does not work right now. Try again in a moment.'), why = kit.call(e, player);
        if (why) k.fail(NEEDS[why]);
        return { in: true };
      },
    },
    start() {
      const logic = k.tryUse('logic');
      if (!logic) return;                  // the kit still works by itself
      const known = { setup(g) { nodesOf(g.room).set(g.id, g); }, remove(g) { nodesOf(g.room).delete(g.id); } };
      logic.gadget(PROP.post, known);      // the switch is read a few times a second, so flicking it quickly does not end a fight
      logic.gadget(PROP.spawner, { ...known, input(g, port) { const kit = kitOf(g.room), e = kit?.parts.get(g.id); if (e) kit.unpack(e); } });
      logic.gadget(PROP.bell, { ...known, input(g, port, value, player) { const kit = kitOf(g.room), e = kit?.parts.get(g.id); if (e) kit.call(e, player); } });
    },
  };
}
