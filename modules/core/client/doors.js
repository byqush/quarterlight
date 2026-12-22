// Doorways in the browser: what the server says about the worlds behind them, their light, and walking through.
import { DARK, OPENING, portal } from './models/portal.js';
import { lightOf, showSides } from './parts.js';

const NEAR = 45;                 // metres: closer than this a door hums and its bulbs run
const HUM = 9;

export function createDoors(app) {
  const known = new Map();       // where a door leads -> { name, by, glow, people, sky } or null when nothing is there
  const asked = new Set();
  let armed = true, hum = null, humOf = null;

  const infoOf = data => known.get(data.world) ?? DARK;
  /** Everything that changes the look, so that a door is rebuilt only when it must be. */
  const lookOf = data => {
    const i = infoOf(data);
    return JSON.stringify([data.accent, i.name, i.by, i.people, Math.round(i.glow * 6), i.sky]);
  };

  function ask(ref) {
    if (!ref || known.has(ref) || asked.has(ref) || !app.net.online) return;
    asked.add(ref);
    app.net.request('core.door', { world: ref }).then(({ door }) => learn({ [ref]: door }), () => {}).finally(() => asked.delete(ref));
  }

  function learn(doors) {
    for (const [ref, info] of Object.entries(doors)) known.set(ref, info);
    for (const prop of app.props.all('core:portal')) if (prop.data.world in doors) dress(prop);
  }

  function lamp(prop) {
    const info = infoOf(prop.data), id = `core.door:${prop.id}`, power = info.sky ? 7 + Math.min(1, info.glow) * 8 : 3;
    app.voxels.emitter(id, [prop.x + Math.sin(prop.yaw) * 1.3, prop.y + 2.8 * prop.scale, prop.z + Math.cos(prop.yaw) * 1.3], lightOf(info.sky ? '#ffc98a' : prop.data.accent, power));
  }

  /** The view is a plain holder; the door inside it is exchanged when the server knows more. */
  function dress(prop) {
    const holder = app.props.view(prop.id);
    if (!holder?.userData.kit) return;
    const look = lookOf(prop.data);
    if (holder.userData.look !== look) {
      const before = holder.userData.body, lit = !!before?.userData.door.lit;
      const body = portal(app, holder.userData.kit, prop.data, infoOf(prop.data));
      if (before) app.engine.dispose(before);
      holder.add(body);
      app.engine.lit(body);
      holder.userData.look = look;
      holder.userData.body = body;
      if (before && !lit && body.userData.door.lit && near(prop, NEAR)) app.audio.play('marquee:ignite', { at: [prop.x, prop.y + 4, prop.z] });
    }
    lamp(prop);
  }

  const near = (prop, r) => Math.abs(app.player.x - prop.x) < r && Math.abs(app.player.z - prop.z) < r;

  async function pass(prop) {
    if (!prop.data.world) { app.ui.toast('Nobody has put a world behind this door yet.', { icon: 'door-closed' }); return; }
    if (app.travel.busy) return;
    const slow = setTimeout(() => app.ui.busy(true, 'Turning on the lights'), 400);      // a show world may have to be built first
    let answer;
    try { answer = await app.props.use(prop.id); } finally { clearTimeout(slow); app.ui.busy(false); }
    if (!answer?.world) return;
    app.audio.play('portal:warp');
    await app.travel.to(answer.world).catch(() => {});                                   // travel has already said what went wrong
  }

  /** Walking through the surface travels too. After arriving or a refusal you have to step away before a door takes you again. */
  function walkThrough(prop, z, x, y) {
    const inside = Math.abs(z) < 0.32 && Math.abs(x) < OPENING.w / 2 && y > -0.3 && y < 2.4;
    if (!inside || !armed || app.travel.busy || !prop.data.world) return;
    armed = false;
    pass(prop).catch(err => app.ui.toast(err.message, { kind: 'warn' }));
  }

  function sound(prop, d) {
    if (humOf && humOf !== prop.id) return;
    if (d < HUM && !hum && infoOf(prop.data).sky) { humOf = prop.id; hum = app.audio.loop('portal:hum', { at: [prop.x, prop.y + 1.6, prop.z], volume: 0.5 }); } else if (d > HUM + 2 && hum) hush();
  }
  function hush() { hum?.stop(400); hum = humOf = null; }

  app.net.on('core.doors', ({ doors }) => learn(doors));
  app.bus.on('world:enter', () => { armed = false; });
  app.bus.on('world:leave', hush);
  app.bus.on('prop:update', ({ prop, patch }) => { if (prop.type === 'core:portal' && !patch.data) lamp(prop); });

  let checked = 0;
  app.engine.onUpdate(() => {                                                            // arm again once no door is close
    if (armed || ++checked % 10) return;
    for (const prop of app.props.all('core:portal')) if (Math.hypot(app.player.x - prop.x, app.player.z - prop.z) < 2.2) return;
    armed = true;
  }, 350);

  return {
    build(kit, data, prop) {
      if (!prop) return portal(app, kit, data, DARK);
      const holder = kit.group(portal(app, kit, data, infoOf(data)));
      holder.userData = { kit, look: lookOf(data), body: holder.children[0] };
      lamp(prop);
      ask(data.world);
      return holder;
    },
    data(view, prop) { ask(prop.data.world); dress(prop); },
    update(view, prop, dt, t) {
      const { door } = view.userData.body.userData, dx = app.player.x - prop.x, dz = app.player.z - prop.z, d = Math.hypot(dx, dz);
      if (door.speed) door.bulbs.turn(Math.floor(t * door.speed));
      showSides(view, door.sides, prop, app.engine.camera);
      sound(prop, d);
      if (d > 3) return;
      const c = Math.cos(prop.yaw), s = Math.sin(prop.yaw), k = prop.scale || 1;
      walkThrough(prop, (dx * s + dz * c) / k, (dx * c - dz * s) / k, (app.player.y - prop.y) / k);
    },
    use: pass,
    dispose(view, prop) {
      app.voxels.emitter(`core.door:${prop.id}`, null);
      if (humOf === prop.id) hush();
    },
  };
}
