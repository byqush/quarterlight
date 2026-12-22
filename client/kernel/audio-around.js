// The sounds other people make: their steps, landings and strokes, and the blocks they place and break.
// One's own body and one's own tools speak for themselves (player-feel.js, the build module), without waiting for the network.
import { ORDER } from '../../shared/constants.js';
import { cellNum } from '../../shared/cells.js';

const EVERY_MS = 60;
const EARSHOT = 24;                 // metres at which a step can still be told from the wind
const EDITS_HEARD = 3;              // a wall of a thousand blocks is not a thousand sounds
const SIDES = [[0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]];

export function createAround(app, voices) {
  const walkers = new WeakMap(), at = [0, 0, 0], opts = { at, volume: 1, rate: 1 };
  let table = null, last = 0;

  function surfaceOf(num) {
    if (!table) { table = []; app.reg.blocks.each(d => { table[d.num] = d.liquid ? 'water' : d.sound ?? 'stone'; }); }
    return num ? table[num] ?? 'stone' : null;
  }
  const surfaceAt = (x, y, z) => surfaceOf(cellNum(app.voxels.get(Math.floor(x), Math.floor(y), Math.floor(z))));

  function say(id, x, y, z, volume, rate = 1) {
    at[0] = x; at[1] = y; at[2] = z;
    opts.volume = volume; opts.rate = rate;
    voices.play(id, opts);
  }

  function walk(p, dt) {
    let w = walkers.get(p);
    if (!w) walkers.set(p, w = { way: 0, mode: p.mode });
    const speed = Math.hypot(p.vx, p.vz), swims = p.mode === 'swim', was = w.mode;
    w.mode = p.mode;
    if (p.mode !== 'walk' && !swims) { w.way = 0; return; }
    const ground = () => surfaceAt(p.x, p.y + 0.1, p.z) ?? surfaceAt(p.x, p.y - 0.2, p.z) ?? 'stone';
    if (!swims && (was === 'air' || was === 'glide')) { say(`land:${ground()}`, p.x, p.y, p.z, 0.5); w.way = 0; return; }
    if (speed < 0.6) return;
    w.way += speed * dt;
    const stride = swims ? 3.6 : 1.35 + speed * 0.13;
    if (w.way < stride) return;
    w.way %= stride;
    if (swims) say('move:swim', p.x, p.y, p.z, 0.7); else say(`step:${ground()}`, p.x, p.y, p.z, 0.5 + speed * 0.05);
  }

  app.engine.onUpdate(() => {
    const now = performance.now(), dt = Math.min(0.25, (now - last) / 1000);
    if (now - last < EVERY_MS) return;
    last = now;
    if (!app.audio?.ready || !app.voxels?.world || !app.players) return;
    for (const p of app.players.all()) if (!p.me && p.distance < EARSHOT) walk(p, dt);
  }, ORDER.LATE);

  /** The event says what a cell is now, not what it was: a broken block is taken for the same stuff as its neighbour. */
  function broken(x, y, z) {
    for (const [dx, dy, dz] of SIDES) { const s = surfaceAt(x + dx, y + dy, z + dz); if (s && s !== 'water') return s; }
    return 'stone';
  }
  app.bus.on('edit', ({ cells, by, mine }) => {
    if (mine || !by || !app.audio?.ready) return;
    const step = Math.max(4, Math.floor(cells.length / 4 / EDITS_HEARD) * 4);
    for (let i = 0, n = 0; i + 3 < cells.length && n < EDITS_HEARD; i += step, n++) {
      const x = cells[i], y = cells[i + 1], z = cells[i + 2], num = cellNum(cells[i + 3]);
      say(num ? `place:${surfaceOf(num) ?? 'stone'}` : `break:${broken(x, y, z)}`, x + 0.5, y + 0.5, z + 0.5, 0.8);
    }
  });

  return { surfaceAt };
}
