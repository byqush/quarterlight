// Behaviour of the movers (shared/defs/movers.js). The server only decides: open, up, now. How that looks at any moment is worked out by
// shared/movers.js on both sides. Every decision starts LEAD_MS later, so that all browsers have heard of it when it begins.
//
// What they show (room state of the gadget):
//   door, shutter      { open, track }              lift      { up, track }
//   platform, sweeper  { run }, only once a wire has told them; sweeper also { hit: { at, id } } for the last person it caught
//   fading tile        { from, back } or { solid, at }
//   launch pad         { n, id } throws so far and the last person      teleporter { sent, came } times of the last use
import { BODY } from '../../../shared/constants.js';
import { LEAD_MS } from '../shared/ports.js';
import { arrival, headFor, progress, switched } from '../shared/motion.js';
import { beside } from './spots.js';
import { ARM, DECK, LEAF, TILE, createRig, doorMs, liftMs, shutterMs, tileAt } from '../shared/movers.js';

const CLEAR_MS = 600;                    // a door that somebody stopped waits this long after the way is free
const SOON = 0.25;                       // seconds a person's way is thought ahead: they are already further than they last told us
const BOARD_MS = 450;                    // a lift leaves when somebody has stood on it for this long
const CALL_MS = 600;                     // and comes when somebody has waited beside its other end for this long
const LATE_MS = 500, LATE = 1.3;         // so long after a lift arrived, and so far below its deck, somebody may be reported who stands on it. Under it nobody has room that high
const HIT_MS = 900;                      // a sweeper catches the same person only once in this time
const THROW_MS = 700;
const SEND_MS = 280;                     // standing on a teleporter, long enough to have meant it
const HEAD = BODY.height, SIDE = BODY.width / 2;

export function movers(k, { engine, who }) {
  /** What a gadget has to remember only while the room is open. g.state is saved with the world, people are not. */
  const minds = new WeakMap(), mind = g => { let m = minds.get(g); if (!m) minds.set(g, m = { since: new Map(), rest: new Map(), stay: new Set() }); return m; };
  const rigOf = room => room.data.logicRig ??= createRig(room.colliders);
  const sync = g => rigOf(g.room).put(g.prop, g.pub, g.now);
  function show(g, patch) { g.show(patch); sync(g); }

  /** Everything that moves is registered in the colliders of the room, where the movement check and townsfolk find it. */
  function mover(type, b) {
    engine.gadget(type, {
      ...b,
      setup(g) { b.setup?.(g); sync(g); },
      tick(g, dt, now) { if (rigOf(g.room).differs(g.prop)) sync(g); b.tick?.(g, now); },
      remove(g) { rigOf(g.room).remove(g.id); },
    });
  }
  const steps = new WeakSet();
  /** Tiles come and go on time, once per tick for the whole room. */
  function beat(room) {
    if (steps.has(room)) return;
    steps.add(room);
    const rig = rigOf(room);
    room.onTick((dt, now) => rig.step(now));
  }

  /** The place of a player as seen from a prop, in its own metres. */
  const seen = { x: 0, y: 0, z: 0, k: 1 };
  function from(prop, p, ahead = 0) {
    const s = Math.sin(prop.yaw), c = Math.cos(prop.yaw), size = prop.scale || 1, dx = p.x + p.vx * ahead - prop.x, dz = p.z + p.vz * ahead - prop.z;
    seen.x = (dx * c - dz * s) / size; seen.y = (p.y - prop.y) / size; seen.z = (dx * s + dz * c) / size; seen.k = size;
    return seen;
  }

  // ── doors and shutters ──────────────────────────────────────────────────
  const fullMs = g => (g.def.id === 'logic:door' ? doorMs : shutterMs)(g.data);

  function start(g, open, player) {
    const { state } = g, began = g.now + LEAD_MS;
    state.open = open;
    state.track = headFor(state.track, open ? 1 : 0, began, fullMs(g), open ? 0 : 1);
    show(g, { open, track: state.track });
    const { track } = state;
    g.after(arrival(track) - g.now, () => {
      if (state.track !== track || state.said === open) return;
      state.said = open;
      g.out(open ? 'opened' : 'closed', 1, player);
    });
  }
  /** Is somebody in the way, or about to be? */
  function blocked(g) {
    for (const p of g.room.players.values()) {
      for (let ahead = 0; ahead <= SOON; ahead += SOON) {
        const q = from(g.prop, p, ahead), side = SIDE / q.k;
        if (Math.abs(q.x) < g.data.w / 2 + side && Math.abs(q.z) < LEAF + side + 0.12 && q.y < g.data.h && q.y + HEAD / q.k > 0) return true;
      }
    }
    return false;
  }
  function go(g, open, player) {
    const m = mind(g);
    g.state.want = open;
    m.by = player;
    if (g.state.open === open) return;
    if (!open && blocked(g)) { m.free = g.now; return; }          // tick() closes it once they are through
    start(g, open, player);
  }
  const door = {
    setup(g) {
      const { state } = g;
      state.open ??= g.data.start;
      state.want ??= state.open;
      state.said ??= state.open;
      g.show({ open: state.open, track: state.track ?? null });
    },
    input(g, port, value, player) { go(g, port === 'toggle' ? !g.state.want : value, player); },
    use(g, player) {
      if (!g.data.hand) k.fail('It does not open by hand. Something else in this world opens it.');
      go(g, !g.state.want, player);
      if (!g.state.want && g.state.open) k.fail('Somebody is standing in it. It closes when the way is free.');
      return { open: g.state.want };
    },
    changed(g, before) { if (before.start !== g.data.start) go(g, g.data.start, null); },
    tick(g, now) {
      const { state } = g, m = mind(g);
      if (state.want || (!state.open && now >= arrival(state.track))) return;
      if (blocked(g)) { m.free = now; if (!state.open) start(g, true, null); return; }
      if (state.open && now - (m.free ?? 0) >= CLEAR_MS) start(g, false, m.by ?? null);
    },
  };
  mover('logic:door', door);
  mover('logic:shutter', { ...door });

  // ── lifts ───────────────────────────────────────────────────────────────
  const topOf = (g, now) => DECK.h + g.data.rise * progress(g.state.track, now, g.state.up ? 1 : 0);

  function ride(g, up, player) {
    const { state } = g;
    if (state.up === up) return;
    state.up = up;
    state.track = headFor(state.track, up ? 1 : 0, g.now + LEAD_MS, liftMs(g.data), up ? 0 : 1);
    mind(g).since.clear();
    show(g, { up, track: state.track });
    const { track } = state;
    g.after(arrival(track) - g.now, () => {
      if (state.track !== track) return;
      const { stay } = mind(g);
      stay.clear();                                                // who has just arrived is not sent back at once
      for (const p of g.room.players.values()) if (onDeck(g, p, topOf(g, g.now))) stay.add(p.id);
      g.out(up ? 'top' : 'bottom', 1, player);
    });
  }
  function onDeck(g, p, top) { const q = from(g.prop, p), r = DECK.w / 2 + 0.1; return Math.abs(q.x) < r && Math.abs(q.z) < r && q.y > top - 0.35 && q.y < top + 0.5; }
  /** Somebody under a deck that comes down, or between a deck that goes up and a ceiling. */
  function squeezed(g, now, up) {
    const top = topOf(g, now), soon = topOf(g, now + 450), r = DECK.w / 2 + SIDE;
    // Sent back the moment it arrived: whoever came up with it is still reported a little below it, and is not under it.
    const last = g.state.track?.at(-2), riders = !up && last?.[3] === 1 && now - last[0] - last[1] < LATE_MS ? top - LATE : Infinity;
    for (const p of g.room.players.values()) {
      const q = from(g.prop, p);
      if (Math.abs(q.x) > r || Math.abs(q.z) > r) continue;
      if (!up && q.y < Math.min(riders, top - DECK.h - 0.2) && q.y + HEAD / q.k > Math.min(soon, top) - DECK.h - 0.15) return true;
      // Their word is a little old: they stand on the deck, however far below it they last said they were.
      if (up && onDeck(g, p, top) && !g.room.space.fits(p.x, p.y + Math.max(0, top - q.y) * q.k + 0.15 + Math.max(0, soon - top) * q.k, p.z, BODY.width - 0.1, HEAD - 0.1)) return true;
    }
    return false;
  }
  /** Leaves with whoever steps on, and comes to whoever waits beside its other end. */
  function attend(g, now) {
    const { since, stay } = mind(g), top = topOf(g, now), other = DECK.h + (g.state.up ? 0 : g.data.rise);
    let riders = 0, boards = null, calls = null;
    for (const p of g.room.players.values()) {
      const q = from(g.prop, p), near = Math.max(Math.abs(q.x), Math.abs(q.z)), rides = onDeck(g, p, top), waits = !rides && near < DECK.w / 2 + 1.2 && Math.abs(q.y - other) < 1;
      if (rides) riders++; else stay.delete(p.id);
      const what = rides ? 'ride' : waits ? 'wait' : null, was = since.get(p.id);
      if (!what) { since.delete(p.id); continue; }
      if (was?.what !== what) { since.set(p.id, { what, at: now }); continue; }
      if (rides && !stay.has(p.id) && now - was.at >= BOARD_MS) boards ??= p;
      if (waits && now - was.at >= CALL_MS) calls ??= p;
    }
    for (const id of since.keys()) if (!g.room.players.has(id)) since.delete(id);
    if (boards) ride(g, !g.state.up, boards); else if (calls && !riders) ride(g, !g.state.up, calls);
  }
  mover('logic:lift', {
    setup(g) { g.state.up ??= g.on('up', false); g.show({ up: g.state.up, track: g.state.track ?? null }); },
    input(g, port, value, player) {
      mind(g).again = null;
      if (port === 'go') ride(g, !g.state.up, player);
      else if (g.wires('up').of || g.inputs.up?.flip !== undefined) ride(g, value, player);
    },
    changed(g, before) {
      if (before.rise !== g.data.rise || before.speed !== g.data.speed) { g.state.track = null; show(g, { track: null }); }        // it stands at the end it was going to
    },
    tick(g, now) {
      const m = mind(g), { state } = g;
      if (now < arrival(state.track)) {
        if (!squeezed(g, now, state.up)) return;
        if (!state.up) m.again = now + 1500;                       // down again when they are out from under it
        ride(g, !state.up, null);
      } else if (m.again) {
        if (now < m.again || !state.up) return;
        if (underneath(g)) { m.again = now + 700; return; }
        m.again = null;
        ride(g, false, null);
      } else if (g.data.auto && !g.wires('up').of) attend(g, now);
    },
  });
  /** Is there anybody in the shaft of a lift that waits at the top? */
  function underneath(g) {
    const r = DECK.w / 2 + SIDE;
    for (const p of g.room.players.values()) { const q = from(g.prop, p); if (Math.abs(q.x) < r && Math.abs(q.z) < r && q.y > -0.5 && q.y < g.data.rise - 0.5) return true; }
    return false;
  }

  // ── what runs by itself ─────────────────────────────────────────────────
  /** A wire says when; without one it always runs. */
  function runs(g) {
    const on = g.on('run', true), was = g.state.run?.on ?? true;
    if (on === was) return;
    g.state.run = switched(g.state.run ?? null, on, g.now + LEAD_MS);
    show(g, { run: g.state.run });
  }
  const running = { setup(g) { if (g.state.run) g.show({ run: g.state.run }); }, input: runs };
  mover('logic:platform', running);

  /** The arm catches people a moment before it reaches them on our side, because they are already a little further than we know. */
  function sweep(g, now) {
    if (g.data.kind !== 'arm') return;
    const { rest } = mind(g), slot = rigOf(g.room).get(g.id)?.slots[0], size = g.prop.scale || 1;
    if (!slot || !g.room.players.size) return;
    const before = slot.pose(now - 50).yaw, { x, y, z, yaw } = slot.pose(now), spin = (yaw - before) / 0.05;
    if (Math.abs(spin) < 0.02) return;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const p of g.room.players.values()) {
      if (p.y > y + slot.h[1] - 0.05 || p.y + HEAD < y - slot.h[1] || now - (rest.get(p.id) ?? 0) < HIT_MS) continue;
      const dx = p.x - x, dz = p.z - z, along = dx * c - dz * s, across = dx * s + dz * c, r = Math.abs(along);
      if (r > slot.h[0] + SIDE || r < 0.3 * size) continue;
      const way = -Math.sign(along) * Math.sign(spin), speed = Math.abs(spin) * r, reach = slot.h[2] + SIDE + 0.08;      // which way that half of the arm goes
      if (across * way < -reach || across * way > reach + speed * 0.07) continue;
      const push = Math.min(14, 4 + speed);
      rest.set(p.id, now);
      p.allowSpeed(push + BODY.sprint, 700);
      p.impulse(s * way * push, 6.5, c * way * push);
      show(g, { hit: { at: now, id: p.id } });
    }
    if (rest.size > 60) for (const [id, at] of rest) if (now - at > HIT_MS) rest.delete(id);
  }
  mover('logic:spinner', { ...running, tick: sweep });

  // ── fading tiles ────────────────────────────────────────────────────────
  const look = { solid: true, left: 0 };
  mover('logic:phase', {
    setup(g) { beat(g.room); if (g.data.kind === 'wire') g.show({ solid: g.on('solid', true), at: 0 }); },
    input(g, port, value, player) {
      if (g.data.kind !== 'wire') return;
      const solid = g.on('solid', true);
      mind(g).by = player;
      if (solid !== (g.pub.solid ?? true)) show(g, { solid, at: g.now + LEAD_MS });
    },
    changed(g, before) {
      if (before.kind !== g.data.kind) show(g, { from: null, back: null, solid: g.data.kind === 'wire' ? g.on('solid', true) : null, at: g.data.kind === 'wire' ? 0 : null });
    },
    tick(g, now) {
      const m = mind(g), { solid, left } = tileAt(g.data, g.pub, now, look);
      if (m.solid && !solid) g.out('gone', 1, m.by ?? null);
      m.solid = solid;
      if (g.data.kind !== 'step' || !solid || left !== Infinity) return;
      for (const p of g.room.players.values()) {
        if (!who.standsOn(p, g.prop, TILE.w, TILE.w, TILE.h)) continue;
        const at = Math.round(now + Math.max(LEAD_MS, g.data.on * 1000));
        m.by = p;
        show(g, { from: at, back: Math.round(at + g.data.off * 1000) });
        break;
      }
    },
  });

  // ── launch pad ──────────────────────────────────────────────────────────
  /** Throws somebody along the arrow. Their own speed is taken away first, so that everybody flies the same way. */
  function launch(g, p, now) {
    const { yaw } = g.prop, { up, ahead } = g.data, x = -Math.sin(yaw) * ahead, z = -Math.cos(yaw) * ahead;
    mind(g).rest.set(p.id, now);
    p.allowSpeed(Math.hypot(ahead, up), 900);
    p.impulse(x - p.vx, up - Math.min(0, p.vy), z - p.vz);
    g.show({ n: (g.pub.n ?? 0) + 1, id: p.id });
    g.out('launched', 1, p);
  }
  const onPad = (g, p) => p.mode !== 'fly' && p.mode !== 'seat' && who.standsOn(p, g.prop, 1.8, 1.8, 0.16);
  engine.gadget('logic:launch', {
    input(g) { for (const p of [...g.room.players.values()]) if (onPad(g, p) && who.passes(g.room, p, g.data.who)) launch(g, p, g.now); },
    tick(g, dt, now) {
      if (!g.data.auto) return;
      const { rest } = mind(g);
      for (const p of g.room.players.values()) {
        if (onPad(g, p) && now - (rest.get(p.id) ?? 0) > THROW_MS && who.passes(g.room, p, g.data.who)) launch(g, p, now);
      }
      for (const [id, at] of rest) if (now - at > THROW_MS) rest.delete(id);
    },
  });

  // ── teleporter ──────────────────────────────────────────────────────────
  engine.gadget('logic:telepad', {
    /** Brings a person here. They must step off before this pad sends them anywhere. */
    input(g, port, value, player) {
      if (!player || player.data.logicBeam === g.now) return;      // two wires from one pad: the first one wins
      const { x, y, z, yaw, scale } = g.prop, at = g.room.roomAt(x, y + 0.12 * (scale || 1) + 0.01, z);
      if (!at || at[1] - y > 3) { player.send('notice', { text: 'The other end is walled in. Nobody can arrive there.', kind: 'warn' }); return; }
      player.data.logicBeam = g.now;
      mind(g).stay.add(player.id);
      const spot = beside(g.room, { x: at[0], y: at[1], z: at[2], yaw }, player);          // two who arrive together stand side by side
      player.teleport(spot.x, spot.y, spot.z, yaw, 'teleporter');
      g.show({ came: g.now });
    },
    tick(g, dt, now) {
      const { since, stay } = mind(g);
      for (const p of g.room.players.values()) {
        if (!who.standsOn(p, g.prop, 1.6, 1.6, 0.12)) { since.delete(p.id); stay.delete(p.id); continue; }
        if (stay.has(p.id) || p.mode === 'seat' || !g.outs.get('sent')?.length) continue;      // without a wire it leads nowhere
        const at = since.get(p.id);
        if (at === undefined) { since.set(p.id, now); continue; }
        if (now - at < SEND_MS || !who.passes(g.room, p, g.data.who)) continue;
        since.delete(p.id);
        stay.add(p.id);
        g.show({ sent: now });
        g.out('sent', 1, p);
      }
      for (const id of since.keys()) if (!g.room.players.has(id)) since.delete(id);
      for (const id of stay) if (!g.room.players.has(id)) stay.delete(id);
    },
  });
}
