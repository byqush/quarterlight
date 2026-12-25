// The movers in the browser (shared/defs/movers.js). Where something is comes from shared/movers.js, for the feet of the player (colliders)
// and for the picture alike. Everything that moves is placed in one pass per frame, right after the player, so both show the same moment.
import { ORDER } from '../../../shared/constants.js';
import { arrival } from '../shared/motion.js';
import { DECK, createRig, isMover, restsFrom, tileAt } from '../shared/movers.js';
import { lightOf } from './gadgets.js';
import * as build from './movers/models.js';
import { riders } from './movers/riders.js';
import { sounds } from './movers/sounds.js';

const WARN = 650;                        // ms before a tile goes in which it flickers
const LOOK = 40;                         // frames between two looks whether a teleporter leads somewhere
const HUM = 45;                          // metres from which motors can be heard
const EMPTY = Object.freeze({});

export function movers(app, { gadgets }) {
  const rig = createRig(app.physics.colliders), views = new Set(), me = () => app.store.get('me')?.id;
  let list = [], frame = 0;
  sounds(app);
  const people = riders(app, rig);

  // ── the solid part, for every mover of the world whether it is drawn or not ──
  const full = p => ({ ...p, data: { ...app.reg.props.get(p.type)?.data, ...p.data } });
  function hang(p) { if (p && isMover(p.type)) { rig.put(full(p), gadgets.stateOf(p.id), app.net.now()); wake(p.id); } }
  app.bus.on('world:enter', () => { for (const p of app.props.all()) hang(p); }, { order: -50 });
  app.bus.on('prop:add', ({ prop }) => hang(prop));
  app.bus.on('prop:update', ({ prop }) => hang(prop));
  app.bus.on('prop:remove', ({ prop }) => rig.remove(prop.id));
  app.bus.on('state', ({ key }) => { if (key.startsWith('logic.s.')) hang(app.props.get(key.slice(8))); });
  app.bus.on('world:leave', () => rig.clear());
  app.engine.onFixed(() => rig.step(app.net.now()), ORDER.PLAYER - 1);

  // ── the visible part ────────────────────────────────────────────────────
  /** What the loop needs to know about a body, worked out once. */
  function view(body, prop) {
    drop(body);
    const u = body.userData, yaw = prop.yaw || 0;
    const v = u.view = { u, body, id: prop.id, type: prop.type, data: prop.data, x: prop.x, y: prop.y, z: prop.z, yaw, c: Math.cos(yaw), s: Math.sin(yaw), k: prop.scale || 1, resting: false, lit: false, hum: null };
    views.add(v);
    list = [...views];
    return v;
  }
  function drop(body) {
    const v = body.userData.view;
    if (!v) return;
    v.hum?.stop(150);
    v.hum = null;
    views.delete(v);
    list = [...views];
    body.userData.view = null;
  }
  function wake(id) { for (let i = 0; i < list.length; i++) if (list[i].id === id) list[i].resting = false; }

  const at = { x: 0, y: 0, z: 0, yaw: 0 };
  /** A place in the world as seen from the prop. */
  function local(v, q) {
    const dx = q.x - v.x, dz = q.z - v.z;
    at.x = (dx * v.c - dz * v.s) / v.k; at.y = (q.y - v.y) / v.k; at.z = (dx * v.s + dz * v.c) / v.k; at.yaw = q.yaw - v.yaw;
    return at;
  }
  function carry(v, now) {
    const r = rig.get(v.id), { u } = v;
    if (!r) return;
    if (!v.lit) { v.lit = true; if (u.carry) for (const o of u.carry) app.engine.lit(o); }      // lit where they are, not where the prop stands
    if (u.many) {
      const { many } = u;
      for (let i = 0; i < r.slots.length; i++) { const p = local(v, r.slots[i].pose(now)); many.set(i, p.x, p.y, p.z, p.yaw + (many.turn?.[i] ?? 0)); }
      many.done();
    } else for (let i = 0; i < u.carry.length; i++) { const p = local(v, r.slots[i].pose(now)), o = u.carry[i]; o.position.set(p.x, p.y, p.z); o.rotation.y = p.yaw; }
    // Drawn once more after the last movement, then left alone.
    v.resting = now > restsFrom(r.prop, r.state) && now > r.slots[0].until;
  }

  app.engine.onUpdate((dt, t) => {
    const now = app.net.now();
    frame++;
    for (let i = 0; i < list.length; i++) {
      const v = list[i], { u } = v;
      if (!v.body.parent?.visible) continue;
      if (!v.resting && (u.carry || u.many)) carry(v, now);
      if (u.step) u.step(v, dt, t, now);
    }
  }, ORDER.PLAYER + 10);

  // ── sound ───────────────────────────────────────────────────────────────
  const place = (prop, y = 1) => [prop.x, prop.y + y * (prop.scale || 1), prop.z];
  const say = (id, where, volume = 0.6, rate = 1) => app.audio.play(id, { at: where, volume, rate });
  /** A motor that runs until a moment of the server clock, and a thud when it stops. */
  function motor(v, where, until, rate) {
    v.hum?.stop(80);
    v.hum = null;
    const ms = until - app.net.now(), far = Math.hypot(app.player.x - where[0], app.player.y - where[1], app.player.z - where[2]);
    if (ms < 100 || ms > 60000 || far > HUM) return;
    const hum = v.hum = app.audio.loop('machine:loop', { at: where, volume: 0.35 });
    hum?.set({ rate });
    setTimeout(() => {
      if (v.hum !== hum) return;
      v.hum = null;
      hum?.stop(160);
      say('land:metal', where, 0.45, 0.8);
    }, ms);
  }
  const shine = (u, power) => { if (u.lamp && u.lamp.glowPower !== power) u.lamp.glowPower = power; };

  /** The light a gadget throws on its surroundings. */
  const lamp = (prop, y, power) => app.voxels.emitter(`logic:${prop.id}`, place(prop, y), lightOf(prop.data.color, power));
  const dark = prop => app.voxels.emitter(`logic:${prop.id}`, null);

  // ── models ──────────────────────────────────────────────────────────────
  const model = (name, m) => gadgets.model(`logic:${name}`, { build: build[name], place: view, dispose: drop, ...m });

  /** Only a door that opens by hand offers it. */
  function letGo(b) { drop(b); b.userData.hand?.(); b.userData.hand = null; }
  const opens = (sound, thud) => ({
    place(b, prop) {
      letGo(b);
      view(b, prop);
      if (prop.data.hand === false) return;
      b.userData.hand = app.interact.add({
        id: `logic.door.${prop.id}`, at: place(prop, 1.4), box: { c: place(prop, prop.data.h / 2), h: [prop.data.w / 2, prop.data.h / 2, 0.2].map(v => v * (prop.scale || 1)), yaw: prop.yaw }, range: 3.8, label: () => (gadgets.stateOf(prop.id).open ? 'Close' : 'Open'), enabled: () => app.player.mode !== 'seat',
        async run() { try { await app.props.use(prop.id); } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); } },
      });
    },
    dispose: letGo,
    show(b, prop, { open = false, track }, first) {
      const u = b.userData, changed = u.open !== open;
      u.open = open;
      shine(u, open ? 1.7 : 0);
      if (first || !changed || !prop) return;
      sound(u.view, prop, open, arrival(track));
      setTimeout(() => { if (u.open === open && u.view) say(thud, place(prop), 0.35, open ? 1.15 : 0.95); }, Math.max(0, arrival(track) - app.net.now()));
    },
  });
  model('door', opens((v, prop, open) => say(open ? 'door:open' : 'door:close', place(prop, 1.4), 0.6), 'relay:click'));
  model('shutter', opens((v, prop, open) => say('logic:slats', place(prop, prop.data.h), 0.7, open ? 1.05 : 0.95), 'land:metal'));

  model('lift', {
    show(b, prop, { up = false, track }, first) {
      const u = b.userData, changed = u.up !== up;
      u.up = up;
      if (first || !changed || !prop) return;
      say('relay:click', place(prop, DECK.h), 0.7);
      motor(u.view, place(prop, up ? prop.data.rise * 0.6 : prop.data.rise * 0.4), arrival(track), 1.25);
    },
  });

  /** The lamp of something that runs by itself goes out when a wire has stopped it. */
  const runs = power => (b, prop, { run }, first) => {
    const u = b.userData, on = run?.on ?? true;
    if (!first && prop && u.on !== on) say('relay:click', place(prop, 0.5), 0.6, on ? 1.1 : 0.85);
    u.on = on;
    shine(u, on ? power : 0.12);
  };
  model('platform', { show: runs(1.5) });
  const spins = runs(1.5);
  model('spinner', {
    show(b, prop, state, first) {
      const u = b.userData, hit = state.hit?.at ?? 0;
      spins(b, prop, state, first);
      if (!first && prop && hit > (u.hit ?? 0)) {
        const who = app.players.get(state.hit.id), where = who ? [who.x, who.y + 0.9, who.z] : place(prop);
        say('logic:bump', where, 0.8);
        app.fx.burst('hit', where, { color: prop.data.color });
        if (state.hit.id === me()) { app.camera.shake(0.35, 260); app.camera.fov(5, 300); }
      }
      u.hit = hit;
    },
  });

  // ── fading tile ─────────────────────────────────────────────────────────
  const look = { solid: true, left: 0 };
  function flicker(v, dt, t, now) {
    const { u } = v, { tile } = u, { solid, left } = tileAt(v.data, gadgets.stateOf(v.id), now, look), goal = solid ? 1 : 0;
    if (u.solid !== undefined && u.solid !== solid) {
      const where = [v.x, v.y + 0.3 * v.k, v.z];
      say(solid ? 'logic:back' : 'logic:fade', where, 0.6);
      if (!solid) app.fx.burst('sparks', where, { color: v.data.color, count: 10 });
    }
    u.solid = solid;
    if (u.size !== goal) {
      const step = dt * 9;
      u.size = u.size === undefined ? goal : Math.abs(goal - u.size) <= step ? goal : u.size + Math.sign(goal - u.size) * step;
      const size = Math.max(0.001, u.size);
      tile.visible = u.size > 0;
      tile.scale.set(size, size, size);
    }
    const warns = solid && left < WARN, k = warns ? 1 - left / WARN : 0;
    if (!warns && !u.warned) return;
    u.warned = warns;
    // It trembles, blinks faster and faster and sinks a little: a warning for eyes that do not see its colour, too.
    tile.position.x = warns ? Math.sin(t * 70) * 0.018 * k : 0;
    tile.position.y = 0.2 - (warns ? 0.03 * k : 0);
    shine(u, warns ? (Math.sin(t * (18 + 26 * k)) > 0 ? 2.4 : 0.25) : 1);
  }
  model('phase', { place(b, prop) { view(b, prop); b.userData.step = flicker; b.userData.solid = undefined; } });

  // ── launch pad ──────────────────────────────────────────────────────────
  function spring(v, dt, t) {
    const { u } = v;
    if (u.kick > 0) {
      u.kick = Math.max(0, u.kick - dt * 2.2);
      const k = u.kick;
      u.hinge.rotation.x = -0.55 * k * k * (0.6 + 0.4 * Math.cos((1 - k) * 22));
    }
    shine(u, v.data.auto ? 1 + 0.5 * Math.sin(t * 4) + u.kick * 2 : 0.3 + u.kick * 3);
  }
  model('launch', {
    place(b, prop) { view(b, prop); b.userData.kick ??= 0; b.userData.step = spring; lamp(prop, 0.7, prop.data.auto ? 9 : 4); },
    show(b, prop, { n = 0, id }, first) {
      const u = b.userData;
      if (!first && prop && n > (u.n ?? 0)) {
        u.kick = 1;
        say('logic:spring', place(prop, 0.4), 0.8);
        app.fx.burst('dust', place(prop, 0.25), { count: 12, scale: 1.4 });
        app.fx.burst('sparks', place(prop, 0.3), { color: prop.data.color, count: 14 });
        if (id === me()) { app.camera.fov(9, 520); app.camera.shake(0.15, 160); }
      }
      u.n = n;
    },
    dispose(b, prop) { drop(b); dark(prop); },
  });

  // ── teleporter ──────────────────────────────────────────────────────────
  /** 2: it sends people somewhere. 1: somebody can only arrive here. 0: nothing is wired to it. */
  function linkOf(id) {
    const prop = app.props.get(id);
    if (prop?.data.wires?.some(w => w.o === 'sent' && app.props.get(w.to))) return 2;
    for (const p of app.props.all('logic:telepad')) if (p.data.wires?.some(w => w.to === id && w.i === 'arrive')) return 1;
    return 0;
  }
  const RISE = [0, 0.32, 1], POWER = [0.06, 0.7, 1.5];
  function hover(v, dt, t) {
    const { u } = v;
    if (u.link === undefined || (frame + u.turn) % LOOK === 0) {
      const link = linkOf(v.id);
      if (link !== u.link) { u.link = link; app.voxels.emitter(`logic:${v.id}`, link ? [v.x, v.y + 1, v.z] : null, lightOf(v.data.color, link === 2 ? 11 : 6)); }
    }
    u.rise += (RISE[u.link] - u.rise) * Math.min(1, dt * 4);
    u.kick = Math.max(0, u.kick - dt * 1.6);
    for (let i = 0; i < 3; i++) {
      const wave = u.link ? Math.sin(t * 1.7 + i * 1.9) * 0.09 * u.rise : 0, fast = u.kick * Math.sin((1 - u.kick) * Math.PI) * 0.8;
      u.hoops[i].position.y = 0.17 + i * 0.035 + (0.35 + i * 0.72 + wave + fast) * u.rise;
      u.hoops[i].rotation.y = u.link ? Math.sin(t * 0.9 + i) * 0.1 * u.rise : 0;
    }
    shine(u, POWER[u.link] + u.kick * 2.5);
  }
  model('telepad', {
    place(b, prop) { view(b, prop); const u = b.userData; u.step = hover; u.link = undefined; u.turn = Math.floor(Math.random() * LOOK); },
    show(b, prop, { sent = 0, came = 0 }, first) {
      const u = b.userData, last = Math.max(sent, came);
      if (!first && prop && last > (u.last ?? 0)) {
        u.kick = 1;
        say('portal:warp', place(prop), 0.45, came >= sent ? 1.15 : 0.95);
        app.fx.burst('warp', place(prop, 0.4), { color: prop.data.color });
      }
      u.last = last;
    },
    dispose(b, prop) { drop(b); dark(prop); },
  });

  return { rig, people, state: id => rig.get(id)?.state ?? EMPTY };
}
