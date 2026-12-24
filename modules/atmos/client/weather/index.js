// Weather: what falls, what flashes, what it sounds like. Owner: W02.2.
//
// One kind at a time is in the air. When the sky asks for another one, the old one thins out for two seconds and the new one thickens for two;
// rain and storm are the same rain and flow into each other. Everything on the graphics card, every sound and the handler of the frame exist
// only while there is weather: `Air` below is made when it begins and taken apart when it is over. What stays is one look at the sky, four times a second.
import { ORDER } from '../../../../shared/constants.js';
import { createBanks, createFall, createLamps, createSplashes } from './fall.js';
import { createLightning } from './lightning.js';
import { createLoop, defineSounds } from './sounds.js';

const HALF_BLEND = 2, ARRIVING = 0.6, ROUGHEN = 4;      // seconds: thinning out or thickening, the same just after arriving in a world, rain to storm
const LOOK_S = 0.25, PROBE_S = 0.12;
const KINDS = new Set(['rain', 'storm', 'snow', 'fog', 'sand', 'embers']);
const family = kind => (kind === 'storm' ? 'rain' : kind);
const PROBES = [[0, 0, 4], [1.3, 0, 1], [-1.3, 0, 1], [0, 1.3, 1], [0, -1.3, 1]], WEIGHT = 8;       // where it is asked whether there is a roof, and how much that counts

export function setupWeather(app, a) {
  const { engine } = app, { camera } = engine, seen = { kind: 'clear', amount: 0, roof: 0 };
  const state = { amount: 0, rough: 0, pixel: 0.001, floor: 0 };      // what the parts in fall.js read
  let air = null, wanted = 'clear', looked = -1, arrived = -100;
  defineSounds(app.audio);

  /** 0 in the open, 1 well below a roof. */
  function covered(x, y, z) {
    let sum = 0;
    for (const [dx, dz, w] of PROBES) if (a.columns.roof(x + dx, z + dz) > y) sum += w;
    return sum / WEIGHT;
  }
  /** Metres that one pixel of the picture covers at a distance of one metre. */
  function pixelSize() {
    const { canvas, quality } = engine, whole = Math.max(canvas.width * canvas.height, 1);
    const high = canvas.height * Math.min(1, Math.sqrt(quality.get('pixels') / whole)) * quality.get('scale');
    return 2 / camera.projectionMatrix.elements[5] / Math.max(high, 1);
  }
  /** The usual height of the ground around the eye: the middle one of nine columns, never far above the eye. */
  const heights = new Float32Array(9);
  function ground() {
    const { x, y, z } = camera.position;
    for (let i = 0; i < 9; i++) { const h = a.columns.roof(x + (i % 3 - 1) * 9, z + (Math.floor(i / 3) - 1) * 9); heights[i] = h <= 0 || h > y + 2 ? y - 1.7 : h; }
    return Math.max(heights.sort()[4], y - 12);
  }

  function begin(kind) {
    const parts = [], off = [], lamps = createLamps(app), base = family(kind);
    if (base !== 'fog') parts.push(createFall(app, a, base, lamps));
    if (base === 'rain') parts.push(createSplashes(app, a));
    if (base === 'fog' || base === 'sand') parts.push(createBanks(app, a, base, lamps));
    const bolt = base === 'rain' ? createLightning(app, a) : null, sound = base === 'rain' ? createLoop(app.audio, 'atmos:roof') : base === 'sand' ? createLoop(app.audio, 'atmos:sand') : null;
    let probed = 1, roof = 0, ear = 0, over = false;
    state.rough = kind === 'storm' ? 1 : 0;
    state.floor = ground();
    lamps.look(camera.position, lamps.texels);

    // The shaders are made ready first: weather that begins must not make the picture stand still.
    for (const part of [...parts, ...(bolt ? [bolt] : [])]) {
      engine.renderer.compileAsync(part.mesh, camera, engine.scene).catch(() => {}).then(() => { if (!over) off.push(a.add(part.mesh)); });
    }

    off.push(engine.onUpdate((dt, t) => {
      state.pixel = pixelSize();
      if ((probed += dt) >= PROBE_S) {
        const { player } = app, eye = camera.position, k = Math.min(1, probed * 5);
        probed = 0;
        roof += (covered(player.x, player.y + 1.7, player.z) - roof) * k;
        ear += (covered(eye.x, eye.y, eye.z) - ear) * k;
        state.floor += (ground() - state.floor) * k * 0.4;
        seen.roof = roof < 0.01 ? 0 : roof > 0.99 ? 1 : roof;
        sound?.level(state.amount * (base === 'rain' ? ear * (0.6 + 0.4 * state.rough) : 1 - 0.75 * ear));
      }
      lamps.look(camera.position);
      const drowned = a.parts.water?.drowned() ?? false;                         // under water nothing falls, and the sheet above must not show it
      for (const part of parts) { part.frame(dt, t, state); part.mesh.visible = !drowned; }
      bolt?.frame(dt, app.store.get('world')?.id ?? '', seen.kind === 'storm' && state.amount > 0.3);
    }, ORDER.FX));

    return {
      base,
      end() {
        over = true;
        for (const fn of off) fn();
        for (const part of [...parts, ...(bolt ? [bolt] : [])]) engine.dispose(part.mesh);          // those that were still being made ready
        lamps.dispose();
        sound?.stop();
      },
    };
  }
  function end() {
    air?.end();
    air = null;
    state.amount = state.rough = 0;
    seen.kind = 'clear'; seen.amount = seen.roof = 0;
  }

  app.bus.on('world:enter', () => { arrived = engine.time; looked = -1; });
  app.bus.on('world:leave', () => { wanted = 'clear'; end(); });
  engine.onUpdate((dt, t) => {
    if (!a.inWorld()) return;
    if (t - looked > LOOK_S || looked < 0) { looked = t; const { weather } = engine.env.get(); wanted = KINDS.has(weather) ? weather : 'clear'; }
    if (!air) {
      if (wanted === 'clear') return;
      seen.kind = wanted;
      air = begin(wanted);
    }
    const right = family(wanted) === air.base, half = t - arrived < 3 ? ARRIVING : HALF_BLEND;
    state.amount = Math.min(1, Math.max(0, state.amount + (right ? dt : -dt) / half));
    if (right) {
      seen.kind = wanted;
      const to = wanted === 'storm' ? 1 : 0;
      state.rough += Math.min(Math.max(to - state.rough, -dt / ROUGHEN), dt / ROUGHEN);
    }
    seen.amount = state.amount;
    if (!right && state.amount === 0) end();                                      // the next look begins the new one
  }, ORDER.FX - 1);

  return {
    /** What falls where the player stands: { kind, amount 0..1, roof 0..1 }. Always the same object, read it at once. */
    here: () => seen,
  };
}
