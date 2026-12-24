// Doorways in the browser: what the server says about the worlds behind them, their light, and walking through.
// Bodies and words are drawn by the batch (parts.js), windows by one mesh for all doors. Modules with a door of their own kind get the same
// front, light, hum and threshold from the service "core.doors".
import { ORDER } from '../../../shared/constants.js';
import { DARK, OPENING, bodyOf, createGlass, doorway, portal } from './models/portal.js';
import { batchOf, lightOf } from './parts.js';

const NEAR = 45;                 // metres: closer than this one hears a door light up
const HUM = 9;
const CLEAR = 2.2;               // metres to every door before one takes you again

export function createDoors(app) {
  const batch = batchOf(app), glass = createGlass(app);
  const fronts = new Map();      // id of the prop -> { prop, look, lit, go }
  const known = new Map();       // where a door leads -> { name, by, glow, people, sky } or null when nothing is there
  const asked = new Set();
  let armed = true, hum = null, humOf = null;

  const infoOf = data => known.get(data.world) ?? DARK;

  function ask(ref) {
    if (!ref || known.has(ref) || asked.has(ref) || !app.net.online) return;
    asked.add(ref);
    app.net.request('core.door', { world: ref }).then(({ door }) => learn({ [ref]: door }), () => {}).finally(() => asked.delete(ref));
  }

  function learn(doors) {
    for (const [ref, info] of Object.entries(doors)) known.set(ref, info);
    for (const { prop } of [...fronts.values()]) if (prop.type === 'core:portal' && prop.data.world in doors) dress(prop);
  }

  // ── the front of a door ───────────────────────────────────────────────
  function lamp(prop, accent, info) {
    const power = info.sky ? 7 + Math.min(1, info.glow) * 4 : info.asks ? 6 : 3;
    app.voxels.emitter(`core.door:${prop.id}`, [prop.x + Math.sin(prop.yaw) * 1.3, prop.y + 2.8 * prop.scale, prop.z + Math.cos(prop.yaw) * 1.3], lightOf(info.sky ? '#ffc98a' : accent, power));
  }
  /**
   * Shows a doorway where a prop stands. info: { name, by, people, glow, sky }, plus line (replaces the small print), glass (words in the
   * window) and asks (nothing behind it yet, but it wants you to come). go(prop) is called when somebody walks through.
   */
  function show(prop, { accent = '#ff7a3d', info = DARK, go }) {
    const front = fronts.get(prop.id) ?? { prop, look: '', lit: null, go }, look = JSON.stringify([accent, info.name, info.by, info.people, Math.round(info.glow * 6), info.sky, info.line, info.glass, info.asks]);
    Object.assign(front, { prop, go, accent, info });
    if (front.look !== look) {
      front.look = look;
      front.view?.clear();
      const view = batch.put(prop, () => doorway(app.props.kit, accent, info), bodyOf(accent, info));
      if (front.view) for (const child of [...view.children]) front.view.add(child); else front.view = view;
      glass.show(prop, accent, info);
      if (front.lit === false && info.sky && near(prop, NEAR)) app.audio.play('marquee:ignite', { at: [prop.x, prop.y + 4, prop.z] });
      front.lit = !!info.sky;
    }
    fronts.set(prop.id, front);
    lamp(prop, accent, info);
    return front.view;
  }
  function hide(prop) {
    fronts.delete(prop.id);
    batch.drop(prop.id);
    glass.hide(prop.id);
    app.voxels.emitter(`core.door:${prop.id}`, null);
    if (humOf === prop.id) hush();
  }
  const near = (prop, r) => Math.abs(app.player.x - prop.x) < r && Math.abs(app.player.z - prop.z) < r;
  const dress = prop => show(prop, { accent: prop.data.accent, info: infoOf(prop.data), go: pass });

  // ── through it ────────────────────────────────────────────────────────
  /** Asks the server what is behind a door and goes there. Gives its answer. */
  async function enter(prop) {
    if (app.travel.busy) return null;
    const slow = setTimeout(() => app.ui.busy(true, 'Turning on the lights'), 400);      // a show world may have to be built first
    let answer;
    try { answer = await app.props.use(prop.id); } finally { clearTimeout(slow); app.ui.busy(false); }
    if (!answer?.world) return answer;
    app.audio.play('portal:warp');
    await app.travel.to(answer.world).catch(() => {});                                   // travel has already said what went wrong
    return answer;
  }
  async function pass(prop) {
    if (!prop.data.world) { app.ui.toast('Nobody has put a world behind this door yet.', { icon: 'door-closed' }); return; }
    await enter(prop);
  }

  /** Walking through the window travels too. After arriving or a refusal you have to step away before a door takes you again. */
  function walkThrough(front, z, x, y) {
    const { prop, go } = front, inside = Math.abs(z) < 0.32 && Math.abs(x) < OPENING.w / 2 && y > -0.3 && y < 2.4;
    if (!inside || !armed || app.travel.busy || !go || (prop.type === 'core:portal' && !prop.data.world)) return;
    armed = false;
    Promise.resolve(go(prop)).catch(err => app.ui.toast(err.message, { kind: 'warn' }));
  }

  function sound(prop, d, lit) {
    if (humOf && humOf !== prop.id) return;
    if (d < HUM && !hum && lit) { humOf = prop.id; hum = app.audio.loop('portal:hum', { at: [prop.x, prop.y + 1.6, prop.z], volume: 0.5 }); } else if (d > HUM + 2 && hum) hush();
  }
  function hush() { hum?.stop(400); hum = humOf = null; }

  /** Belongs into the update of a prop with a front. */
  function step(prop) {
    const front = fronts.get(prop.id), dx = app.player.x - prop.x, dz = app.player.z - prop.z, d = Math.hypot(dx, dz);
    if (!front) return;
    sound(prop, d, front.lit);
    if (d > 3) return;
    const c = Math.cos(prop.yaw), s = Math.sin(prop.yaw), k = prop.scale || 1;
    walkThrough(front, (dx * s + dz * c) / k, (dx * c - dz * s) / k, (app.player.y - prop.y) / k);
  }

  app.net.on('core.doors', ({ doors }) => learn(doors));
  app.bus.on('world:enter', () => { armed = false; });
  app.bus.on('world:leave', hush);
  app.bus.on('prop:update', ({ prop }) => { const front = fronts.get(prop.id); if (front) { glass.touch(prop.id); lamp(prop, front.accent, front.info); } });

  let checked = 0;
  app.engine.onUpdate(() => {                                                            // arm again once no door is close
    if (armed || ++checked % 10) return;
    for (const { prop } of fronts.values()) if (Math.hypot(app.player.x - prop.x, app.player.z - prop.z) < CLEAR) return;
    armed = true;
  }, 350);
  app.engine.onUpdate(() => glass.work(), ORDER.FX + 1);

  return {
    model: {
      build(kit, data, prop) {
        if (!prop) return portal(app, kit, data, DARK);
        ask(data.world);
        return show(prop, { accent: data.accent, info: infoOf(data), go: pass });
      },
      data(view, prop) { ask(prop.data.world); dress(prop); },
      update: (view, prop) => step(prop),
      use: pass,
      dispose: (view, prop) => hide(prop),
    },
    service: { show, hide, step, enter, dark: DARK, alone: (kit, accent, info) => portal(app, kit, { accent }, info) },
  };
}
