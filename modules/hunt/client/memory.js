// The Repair Shop, in the browser: bodies for its things, and what one sees and hears when something happens. It decides nothing and knows no answer. Owner: W13.3.
import { CORNER, FLOOR, MEMORY, ROOMS, X0, inBox } from '../shared/defs/memory.js';
import { SLUG } from '../shared/ids.js';
import * as doors from './memory/doors.js';
import * as hall from './memory/hall.js';
import * as shop from './memory/shop.js';
import * as things from './memory/things.js';
import { createMood } from './memory/mood.js';
import { defineSounds } from './memory/sounds.js';
import { pointOf } from './lib.js';

const FLICKER_MS = 1150;
const SETTLED_MS = 550;                   // after that a body on a seat keeps its place, and only the head follows the view
const TASK = 'hunt.memory';              // id of the line in the objective

export function create(hunt) {
  const { app } = hunt, seen = new Set(), mood = createMood(hunt);
  let flicker = 0, evening = null;       // evening: null outside of the round, else { warm }
  defineSounds(app.audio);

  // ── bodies ──────────────────────────────────────────────────────────────
  const model = (id, build, more = {}) => app.props.model(`hunt:${id}`, { build, ...more });
  for (const [id, make] of Object.entries({
    workbench: shop.workbench, drawers: shop.drawers, tools: shop.tools, odds: shop.odds, shade: shop.shade, 'small-door': shop.smallDoor, 'roof-sign': shop.roofSign, kettle: things.kettle,
    cabinet: things.cabinet, stool: things.stool, 'folding-table': things.table, 'bulb-string': things.bulbString, footprints: things.footprints,
    clock: things.clock, cups: things.cups, seat: things.seat, lamp: things.lamp, 'evening-clock': things.clock, 'evening-cups': things.cups, 'evening-seat': things.seat, 'evening-lamp': things.lamp, 'evening-coin': things.looseCoin,
    'corner-bits': things.bits, tag: things.tag, order: things.order,
    set: hall.radio, sorting: hall.sorting, 'next-sign': hall.nextSign, patient: hall.patient, trolley: hall.trolley, sheet: hall.sheet, ladder: hall.ladder, pegs: hall.pegs, mat: hall.mat,
  })) model(id, (kit, data) => make(kit, data));
  model('beam', kit => hall.beam(kit, app), { update: view => view.userData.rest(hunt.calm()) });
  model('window-seat', kit => hall.windowSeat(kit), { use: sitDown });

  model('screen-door', (kit, data) => doors.screenDoor(kit, app, data), { update: (view, prop) => doors.dressDoor(app.props.kit, view, seen.has(prop.data.room), hunt.calm()) });
  const shutter = up => ({ update(view) { const now = seen.size; if (view.userData.shown === now) return; view.userData.shown = now; doors.dressShutter(app.props.kit, view, seen); }, up });
  model('shutter', kit => doors.shutter(kit, false), { ...shutter(false), use: lift });
  model('shutter-up', kit => doors.shutter(kit, true), shutter(true));
  model('washer', kit => doors.washer(kit), { update: (view, prop, dt, t) => doors.turnWasher(view, prop, t, hunt.calm()) });
  model('rain-window', kit => doors.rainWindow(kit, app));
  model('van-cab', kit => doors.vanCab(kit, app));
  model('tube', kit => doors.tube(kit), { update: view => { view.userData.lamp.material.glowPower = 1.7 * buzz(); } });
  model('left-quarter', kit => doors.leftQuarter(kit), { update(view, prop, dt, t) { if (hunt.calm()) return; view.userData.turning.rotation.y = t * 0.8; view.userData.turning.position.y = 0.12 + Math.sin(t * 1.6) * 0.02; } });
  model('tape', things.tape, { use: listen });
  model('switch', things.lightSwitch, { use: async prop => { app.audio.play('hunt:memory-lever', { at: pointOf(prop, [0, 0.2, 0]) }); await app.props.use(prop.id); } });

  /**
   * Whoever sits by the window looks out of it, over their own shoulder: the body faces the room, as on every bench, and there is no place for a lens between its
   * back and the glass. The eye goes into the room and keeps the whole window in the picture; the view turns behind that, once the body has settled, and whoever looks around has it back.
   */
  async function sitDown(prop) {
    const { player } = app, nx = Math.sin(prop.yaw), nz = Math.cos(prop.yaw);
    if (player.mode === 'seat') return;
    await app.use('core.seats').sit(prop);
    if (player.mode !== 'seat' || !player.seat || app.camera.mode !== 'third') return;
    const { at: seat, x, y, z } = player.seat;                             // the place, and where one stood before
    const across = (seat[0] - prop.x) * nz - (seat[2] - prop.z) * nx;      // from a place at one end one looks towards the other
    const to = prop.yaw + across * 0.2;
    let at = 0, yaw = null;
    const off = app.camera.push('hunt.window', {
      update(cam, dt) {
        const k = cam.aspect > 1.2 ? 0 : 1, mx = prop.x + (seat[0] - prop.x) * k, mz = prop.z + (seat[2] - prop.z) * k;      // an upright picture is too narrow for all of it
        cam.position.set(mx + nx * 4, seat[1] + 1.55, mz + nz * 4);
        cam.lookAt(mx, seat[1] + 1.7, mz);
        at += dt * 1000;
        if (player.mode !== 'seat') off();
        else if (yaw !== null) { if (Math.abs(player.yaw - yaw) + Math.abs(player.pitch + 0.04) > 0.03) off(); } else if (at > SETTLED_MS) {
          player.pitch = -0.04;
          player.teleport(...seat);                                        // sent there anew, so that the arm of the camera begins anew, too
          player.setMode('seat', { at: seat, yaw: Math.atan2(Math.sin(to), Math.cos(to)) });
          Object.assign(player.seat, { x, y, z });                         // whoever gets up stands where they stood before
          yaw = player.yaw;
        }
      },
    }, { blend: hunt.calm() ? 0 : 600 });
  }

  /** How bright the grey light is: it stumbles after a wrong try, or only sinks and rises for whoever wants steady light. */
  function buzz() {
    const left = flicker - performance.now();
    if (left <= 0) return 1;
    if (!hunt.flashes() || hunt.calm()) return 1 - 0.6 * Math.sin(left / FLICKER_MS * Math.PI);
    return Math.sin(left * 0.021) + Math.sin(left * 0.0087) > 0.1 ? 1.1 : 0.12;
  }

  // ── things one uses ─────────────────────────────────────────────────────
  async function lift(prop) {
    try { await app.props.use(prop.id); app.audio.play('hunt:memory-shutter'); } catch (err) {
      app.audio.play('hunt:memory-relay', { at: pointOf(prop, [0, 1, 0]) });
      mood.say(err.message, { head: 'Visits by appointment', color: 'var(--ash)' });
    }
  }
  let silence = null;
  function speak(line) {
    silence?.();
    silence = hunt.say(line);
  }
  async function listen(prop) {
    const { line } = await app.props.use(prop.id);
    app.audio.play('hunt:memory-tape', { at: [prop.x, prop.y, prop.z] });
    if (line) speak(line);
  }

  model('evening-kettle', things.kettle, {
    update(view, prop, dt, t) {
      const u = view.userData;
      if (t < (u.next ??= t + 0.6) || hunt.calm()) return;
      u.next = t + 1.5;
      app.fx.burst('steam', pointOf(prop, [0, 0.36, 0]), { dir: [0, 1, 0], count: 2, scale: 0.3, color: '#dfe3ea' });
    },
    async use(prop) {
      const { line } = await app.props.use(prop.id);
      app.audio.play('hunt:memory-relay', { at: pointOf(prop, [0, 0.2, 0]) });
      if (line) speak(line);
    },
  });

  // ── what the server tells ───────────────────────────────────────────────
  app.net.on(MEMORY.seen, ({ rooms, fresh, line }) => {
    seen.clear();
    for (const id of rooms) seen.add(id);
    const room = ROOMS.find(r => r.id === fresh);
    if (line) { app.audio.play('hunt:memory-tape'); speak(line); }
    if (!room) return;
    const left = ROOMS.length - seen.size;
    mood.say(left ? `${['', 'One doorway is', 'Two doorways are', 'Three doorways are'][left]} still waiting.` : 'You have been through all four doorways. The grey shutter opens for you now.', { head: room.name[0].toUpperCase() + room.name.slice(1), color: room.color, ms: 6000 });
  });
  app.net.on(MEMORY.told, ({ text }) => mood.say(text, { color: 'var(--teal)', ms: Math.max(9000, 2600 + text.length * 50) }));

  const task = text => app.tryUse('shell')?.objective(text, { id: TASK, priority: 5 });
  function tasks() { mood.cold(!!evening && !evening.warm); task(evening && !evening.warm ? 'They tidied her room. Put five things back as she had them, then pull the switch beside the door.' : null); }
  app.net.on(MEMORY.evening, ({ warm }) => { evening = { warm }; tasks(); });
  app.bus.on('world:leave', () => { evening = null; tasks(); seen.clear(); });

  app.net.on(MEMORY.wrong, ({ line, more }) => {
    flicker = performance.now() + FLICKER_MS;
    app.audio.play('hunt:memory-cold');
    mood.say(more ? `${line} ${more}` : line, { head: 'Ida', color: 'var(--ash)' });
  });
  app.net.on(MEMORY.right, ({ line }) => {
    if (evening) evening.warm = true;
    tasks();
    mood.say('');
    app.audio.play('hunt:memory-warm');
    lookBack();
    setTimeout(() => { if (evening) speak(line); }, 3400);
  });
  /** Whoever pulls the switch looks at the wall it hangs on. The colour comes back behind them, so the eye turns round once, over the whole room to her cabinet. */
  function lookBack() {
    const { x, y, z } = app.player, look = [X0 + 64.6, FLOOR + 1.2, 50.8];
    if (!inBox(CORNER.box, x, z)) return;
    const from = [X0 + 66.4, FLOOR + 2.7, 59], to = [X0 + 65.7, FLOOR + 2.3, 57.2];
    app.camera.path(hunt.calm() ? [{ at: from, look, t: 0 }, { at: from, look, t: 5200 }] : [{ at: [x, y + 1.8, z], look: [X0 + 62, FLOOR + 1.4, 56], t: 0 }, { at: from, look, t: 1300 }, { at: to, look, t: 5200 }]).catch(() => {});
  }

  app.bus.on('prop:remove', ({ prop }) => {
    if (prop?.type !== 'hunt:tag' || !evening || app.travel.busy) return;
    app.audio.play('hunt:memory-tag', { at: [prop.x, prop.y, prop.z] });
    app.fx.burst('dust', [prop.x, prop.y + 0.05, prop.z], { count: 4, scale: 0.35, color: '#b9b5c2' });
  });
  let coin = null;                       // where it was: it may jump across the room, and nobody should have to look for it
  app.bus.on('prop:update', ({ prop }) => {
    if (prop.type === 'hunt:evening-coin') coin = follow(prop, coin);
    if (!evening || !prop.type.startsWith('hunt:evening-')) return;
    if (prop.type !== 'hunt:evening-lamp') app.audio.play('hunt:memory-move', { at: [prop.x, prop.y, prop.z] });
    else if (prop.data.on) app.audio.play('hunt:memory-relay', { at: [prop.x, prop.y + 0.4, prop.z] });
  });
  function follow(prop, from) {
    const to = [prop.x, prop.y + 0.05, prop.z];
    if (from && evening && Math.hypot(to[0] - from[0], to[2] - from[2]) > 0.05) { app.fx.beam(from, to, { color: '#ffd27a', ms: 900, width: 0.03 }); app.fx.burst('coin', to, { count: 5, scale: 0.4 }); }
    return to;
  }
  app.bus.on('prop:add', ({ prop }) => {
    if (prop.type === 'hunt:evening-coin') coin = follow(prop, null);
    if (prop.type !== 'hunt:left-quarter' || !evening || app.travel.busy) return;
    app.audio.play('hunt:memory-clink', { at: [prop.x, prop.y, prop.z] });
    app.fx.burst('sparkle', [prop.x, prop.y + 0.15, prop.z], { color: '#ffd27a' });
    app.audio.play('hunt:laugh', { at: [prop.x, prop.y + 1, prop.z] });
  });
  return { start() { if (!hunt.inWorld(SLUG.shop)) mood.say(''); } };
}
