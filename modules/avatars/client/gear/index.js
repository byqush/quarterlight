// Things in the hand: their shapes, what moves on them, and what the quick key does with them. The server says who used what;
// every browser within reach then plays the same effect and ends it when the thing leaves the hand or its owner leaves.
import { GEAR, REACH } from '../../shared/gear.js';
import { SHAPES, TIP } from './shapes.js';
import { EFFECTS, LIVE, defineFx, defineMoves, defineSounds, turn } from './effects.js';

const FX_ORDER = 590;                                // after everybody has moved, before the particles are drawn
const LIVE_NEAR = 34, LAMPS = 3;                     // metres within which parts turn; how many things may light up the street at once
const NONE = [0, 0, 0];

export function createGear(app) {
  const { engine, store } = app, { THREE } = engine, defs = new Map(GEAR.map(d => [d.id, d]));
  for (const [id, def] of Object.entries(SHAPES)) app.avatars.piece(`avatars:${id}`, def);
  defineFx(app); defineMoves(app); defineSounds(app);

  const running = new Map(), alive = new Map(), v = new THREE.Vector3();      // user id -> what he is doing; mesh -> its moving parts
  let around = [], lookAgain = 0, lamps = 0, small = null, asked = 0;
  const calm = () => app.ui.root.classList.contains('calm');
  const own = () => app.players.get(store.get('me')?.id);
  /** The thing of ours somebody holds right now: its item, or null. Something else in the hand hides it. */
  const heldBy = p => { const mesh = p?.avatar?.carried; return mesh ? defs.get(mesh.name) ?? null : null; };

  // ── where a thing is ────────────────────────────────────────────────────
  function tipOf(p, id, out) {
    if (p.avatar.object.visible) v.fromArray(TIP[id] ?? NONE).applyMatrix4(p.avatar.anchor('handR').matrixWorld);
    else v.set(p.x + Math.cos(p.yaw) * 0.32 - Math.sin(p.yaw) * 0.75, p.y + 1.3, p.z - Math.sin(p.yaw) * 0.32 - Math.cos(p.yaw) * 0.75);      // seen through his own eyes: a little to the right
    out[0] = v.x; out[1] = v.y; out[2] = v.z;
    return out;
  }

  // ── one use ─────────────────────────────────────────────────────────────
  /** The small balloon of the bulb balloon: one mesh, made when it is needed and thrown away with it. */
  function makeBalloon(color) {
    small ??= new THREE.SphereGeometry(0.1, 12, 9).scale(1, 1.15, 1);
    const mesh = new THREE.Mesh(small, engine.material({ color, rough: 0.18, glow: color, glowPower: 0.5 }));
    mesh.scale.setScalar(0.001);
    engine.lit(mesh);
    engine.scene.add(mesh);
    return mesh;
  }

  function begin(p, def, colors) {
    stop(p.id);
    const id = def.id.slice(8), effect = EFFECTS[id], spot = [0, 0, 0], loops = [], lamp = `avatars:gear:${p.id}`;
    let lit = null, cell = '', next = 0, ball = null;
    const u = {
      p, id, def, effect, c: colors.length > 2 ? colors : [colors[0], colors[1] ?? colors[0], colors[2] ?? colors[1] ?? colors[0]], t: 0, beat: 0, mem: {}, calm: calm(), ahead: [0, 0, -1],
      at: () => tipOf(p, id, spot),
      fx: (name, opts, at = u.at()) => app.fx.burst(`avatars:gear-${name}`, at, u.calm ? { ...opts, scale: 0.8 } : opts),
      sound: (name, at = u.at()) => app.audio.play(`avatars:gear-${name}`, { at: [...at] }),
      loop: name => { loops.push(app.audio.loop(`avatars:gear-${name}`, { at: [...u.at()] })); },
      lamp(rgb) { if (lamps < LAMPS) { lamps++; lit = rgb; } },
      beam: (a, b, color, width) => app.fx.beam([...a], b, { color, ms: 620, width }),
      label: (text, at, color) => app.fx.label(text, at, { color, ms: 1500, rise: 0.8, size: 0.3 }),
      every(seconds) { if (u.t < next) return false; next = Math.max(next + seconds, u.t); u.beat++; return true; },
      balloon(color) { ball = makeBalloon(color); },
      float(x, y, z, size) { if (!ball) return; ball.visible = size > 0; ball.position.set(x, y, z); ball.scale.setScalar(Math.max(size, 0.001)); },
      follow() {
        u.ahead[0] = -Math.sin(p.yaw); u.ahead[2] = -Math.cos(p.yaw);
        const at = u.at();
        for (const l of loops) l.set({ at });
        if (!lit) return;
        const key = `${Math.floor(at[0])},${Math.floor(at[1])},${Math.floor(at[2])}`;
        if (key !== cell) { cell = key; app.voxels.emitter(lamp, at, lit); }
      },
      end() {
        for (const l of loops) l.stop(180);
        if (lit) { lamps--; app.voxels.emitter(lamp, null); }
        if (ball) { ball.removeFromParent(); ball.material.dispose(); }
        ball = lit = null;
      },
    };
    running.set(p.id, u);
    u.follow();
    if (!p.extra?.['avatars.emote'] && p.avatar.object.visible) p.avatar.play(`avatars:~gear-${effect.move}`);       // whoever dances goes on dancing
    effect.start(u);
  }
  function stop(userId) {
    const u = running.get(userId);
    if (!u) return;
    running.delete(userId);
    u.end();
  }

  // ── parts that move all the time ────────────────────────────────────────
  const REST = new Float32Array(20 * 12);
  for (let b = 0; b < 20; b++) REST[b * 12] = REST[b * 12 + 5] = REST[b * 12 + 10] = 1;
  /** Gives the thing bones of its own the first time it is seen; until then all things rest on the same ones. */
  function partsOf(p) {
    const mesh = p.avatar?.carried, id = mesh?.name.slice(8), live = LIVE[id];
    if (!live || !defs.has(mesh.name)) return;
    let h = alive.get(mesh);
    if (!h) {
      const uBones = mesh.material.uniforms?.uBones;
      if (!uBones) return;
      uBones.value = REST.slice();
      alive.set(mesh, h = { live, palette: uBones.value, mesh, p, t: 0, dt: 0, boost: 0, mem: {} });
    }
    h.p = p;
    h.seen = lookAgain;
  }
  function gather() {
    around = app.players.all();
    for (const p of around) if (p.distance < LIVE_NEAR) partsOf(p);
    for (const [mesh, h] of alive) if (h.seen !== lookAgain) alive.delete(mesh);
  }

  engine.onUpdate(dt => {
    if (engine.time > lookAgain) { lookAgain = engine.time + 0.4; gather(); }
    for (const h of alive.values()) {
      if (!h.mesh.visible || !h.mesh.parent) continue;
      const u = running.get(h.p.id);
      h.dt = dt; h.t += dt;
      h.boost = u && u.t * 1000 < u.def.data.ms - 500 ? 1 : 0;
      h.live(h);
    }
    for (const [userId, u] of running) {
      u.t += dt;
      const here = app.players.get(userId);
      if (here !== u.p || heldBy(here) !== u.def || u.t * 1000 >= u.def.data.ms) { stop(userId); continue; }
      u.follow();
      u.effect.step(u, dt);
    }
  }, FX_ORDER);

  // ── the button ──────────────────────────────────────────────────────────
  /** The thing in the own hand that can be used right now. */
  const ready = () => { if (store.get('mode') !== 'play' || app.ui.anyOpen() || app.player.mode === 'seat' || app.player.mode === 'down') return null; return heldBy(own()); };
  async function use() {
    const def = ready(), now = performance.now();
    if (!def || running.has(store.get('me').id) || now < asked) return;                    // still busy with the last one
    asked = now + 400;
    try { await app.net.request('avatars.use', {}); } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); }
  }
  app.input.action('avatars.use', { label: 'Use what is in your hand', group: 'Playing', keys: ['KeyQ', 'Mouse0'], pad: 'RT', when: () => !!ready() }, { down: use });

  app.net.on('avatars.use', ({ user, id, c }) => {
    const p = app.players.get(user), def = defs.get(id);
    if (!p || !def || p.distance > REACH + 10 || heldBy(p) !== def) return;                // hidden by something else in that hand, or not dressed yet
    begin(p, def, c);
  });
  app.bus.on('player:leave', ({ player }) => stop(player.id));
  app.bus.on('world:leave', () => { for (const id of [...running.keys()]) stop(id); alive.clear(); around = []; });

  /** Says once what the key is for, the first time something is in the own hand. */
  function hint() {
    const def = heldBy(own());
    if (def) app.tryUse('shell')?.hint?.('avatars.use', `${def.title}: ${def.data.use.toLowerCase()}`, { keys: ['avatars.use'], once: true });
  }
  app.bus.on('player:update', ({ player, patch }) => { if (player.me && patch.avatar) setTimeout(hint, 600); });

  return { ready, use, running: userId => running.has(userId), turn };
}
