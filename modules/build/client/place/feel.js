// What building sounds and looks like. Everything hangs on bus 'build:edit', so every tool, also those of other squads, feels the same.
// A slice of a large action is one event and makes one sound. Friends are seen here; their sound comes from the kernel (audio-around.js).
import { ORDER } from '../../../../shared/constants.js';
import { SOUNDS } from '../../../../shared/voxel.js';
import { createFlash } from './flash.js';

const FLASH_MS = 260, FRIEND_MS = 340, SLICE_MS = 420;
const LAMP_MS = 120;                    // how long the flash also lights up its surroundings
const LAMP_CELLS = 64;                  // more blocks than this do not need it
const PUFFS = 5;                        // particles of a large action come from this many places
const FRIENDS = 40;                     // metres at which the building of others is still shown
const STREAK_MS = 1500;                 // clicks closer together than this climb the scale
const SCALE = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2];
const DUST = '#a89a88';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function defineSounds(audio) {
  const tone = (ctx, out, at, f, to, gain, long, type = 'sine') => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    o.frequency.exponentialRampToValueAtTime(to, at + long);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0005, at + long);
    o.connect(g).connect(out);
    o.start(at); o.stop(at + long + 0.02);
  };
  // A small lamp going on: a short knock with a tone of the city's key in it.
  audio.define('build:pop', { bus: 'sfx', volume: 0.2, seconds: 0.22, make(ctx, out, at) { tone(ctx, out, at, 392, 587, 0.5, 0.07); tone(ctx, out, at + 0.012, 1174, 1174, 0.14, 0.16, 'triangle'); } });
  // A finger on a pane: no, not here. Soft, because it happens often and nobody did anything wrong.
  audio.define('build:no', { bus: 'sfx', volume: 0.3, seconds: 0.2, make(ctx, out, at) { tone(ctx, out, at, 185, 120, 0.6, 0.09, 'triangle'); tone(ctx, out, at + 0.06, 146, 104, 0.4, 0.11, 'triangle'); } });
}

export function createFeel(app, core) {
  const { bus, audio, fx, camera, engine } = app, flash = createFlash(app);
  const at = [0, 0, 0], min = [0, 0, 0], max = [0, 0, 0], sound = { at, volume: 1, rate: 1 };
  let lampUntil = 0, streak = 0, lastClick = 0, lastEntry = null, slices = 0;
  defineSounds(audio);

  const calm = () => app.ui.root.classList.contains('calm');
  const defOf = cell => app.voxels.info.defs[cell & 1023] ?? null;
  const say = (id, volume, rate) => { sound.volume = volume; sound.rate = rate; audio.play(id, sound); };

  /** The box around a list of cells into min and max, and the place in it that is nearest to the player into `at`. */
  function measure(cells) {
    for (let k = 0; k < 3; k++) { min[k] = Infinity; max[k] = -Infinity; }
    for (let i = 0; i < cells.length; i += 4) for (let k = 0; k < 3; k++) { const v = cells[i + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
    const p = app.player;
    at[0] = clamp(p.x, min[0] + 0.5, max[0] + 0.5); at[1] = clamp(p.y + 1, min[1] + 0.5, max[1] + 0.5); at[2] = clamp(p.z, min[2] + 0.5, max[2] + 0.5);
  }

  /** The flash falls on the surroundings from the side of the block that looks at the player: the block itself lets no light through. */
  function lamp(def, fallback) {
    const c = new engine.THREE.Color(def?.color ?? fallback), top = Math.max(0.05, c.r, c.g, c.b), own = def?.light, eye = app.player.eye();
    const spot = [min[0] + 0.5, min[1] + 0.5, min[2] + 0.5], way = spot.map((v, k) => eye[k] - v);
    let k = 0;
    for (let i = 1; i < 3; i++) if (Math.abs(way[i]) > Math.abs(way[k])) k = i;
    spot[k] += Math.sign(way[k]) || 1;
    app.voxels.emitter('build:flash', spot, own ? own.map(v => Math.min(15, v + 2)) : [c.r / top * 9, c.g / top * 9, c.b / top * 9]);
    lampUntil = performance.now() + LAMP_MS;
  }

  /** How high the pop sings: a row of quick clicks climbs, a pause begins again. */
  function note(now) {
    streak = now - lastClick < STREAK_MS ? streak + 1 : 0;
    lastClick = now;
    return SCALE[streak % SCALE.length];
  }

  bus.on('build:edit', ({ entry, cells, quiet }) => {
    if (quiet || !cells?.length) return;
    const n = cells.length / 4, adds = cells[3] !== 0, now = performance.now(), still = calm();
    // The entry was filled together with this list, so its last n rows tell what stood in these cells before.
    const rows = entry?.cells ?? [], base = rows.length - n * 5, before = i => (base >= 0 ? rows[base + i * 5 + 3] : 0);
    const def = defOf(adds ? cells[3] : before(0)), kind = def?.liquid ? 'water' : def?.sound ?? SOUNDS[0], color = def?.color ?? DUST;
    measure(cells);
    slices = entry && entry === lastEntry ? slices + 1 : 0;
    lastEntry = entry;

    const large = n > 8, rate = large ? 0.8 + Math.min(0.5, slices * 0.03) : 0.94 + Math.random() * 0.12;
    say(`${adds ? 'place' : 'break'}:${kind}`, large ? 1.1 : 1, rate);
    if (!large) say('build:pop', 1, note(now) * (adds ? 1 : 0.6));

    flash.add(min, max, color, large ? SLICE_MS : FLASH_MS, large ? 0.22 : adds ? 0.85 : 0.5, !still);
    if (n <= LAMP_CELLS && !still) lamp(def, DUST);
    const step = Math.max(1, Math.floor(n / PUFFS));
    for (let i = 0, k = 0; i < n && k < PUFFS; i += step, k++) {
      const d = defOf(cells[i * 4 + 3] || before(i));
      fx.burst(adds ? 'place' : 'break', [cells[i * 4] + 0.5, cells[i * 4 + 1] + (adds ? 0.12 : 0.5), cells[i * 4 + 2] + 0.5], { color: d?.color ?? DUST, count: adds ? 8 : large ? 10 : 18 });
    }
    if (!still && slices === 0) camera.shake(large ? 0.26 : adds ? 0.1 : 0.15, large ? 220 : 110);
  });

  // The building of others. by 0 is the world itself, or a guess of mine that the server took back.
  bus.on('edit', ({ cells, by, mine }) => {
    if (mine || !by || !cells.length) return;
    measure(cells);
    const p = app.player, n = cells.length / 4;
    if ((at[0] - p.x) ** 2 + (at[1] - p.y) ** 2 + (at[2] - p.z) ** 2 > FRIENDS * FRIENDS) return;
    const adds = cells[3] !== 0, def = defOf(cells[3]), color = def?.color ?? DUST;
    flash.add(min, max, color, FRIEND_MS, n > 8 ? 0.22 : adds ? 0.5 : 0.25, !calm());
    for (let i = 0, k = 0, step = Math.max(1, Math.floor(n / 3)); i < n && k < 3; i += step, k++) {
      fx.burst(adds ? 'place' : 'break', [cells[i * 4] + 0.5, cells[i * 4 + 1] + (adds ? 0.12 : 0.5), cells[i * 4 + 2] + 0.5], { color, count: adds ? 5 : 9 });
    }
  });

  bus.on('build:mode', ({ active }) => { if (active) flash.warm(app.player.eye().map((v, k) => Math.floor(v + app.player.look()[k] * 3))); });

  engine.onUpdate(() => {
    flash.frame();
    if (lampUntil && performance.now() > lampUntil) { lampUntil = 0; app.voxels.emitter('build:flash', null); }
  }, ORDER.FX - 10);
  bus.on('world:leave', () => { flash.clear(); lampUntil = 0; lastEntry = null; });

  return {
    /** Something cannot be done here. The words are up to whoever calls. */
    refuse() { audio.play('build:no', { volume: 1, rate: 0.97 + Math.random() * 0.06 }); },
  };
}
