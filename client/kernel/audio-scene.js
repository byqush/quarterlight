// What a place sounds like when nobody says anything: its music, and an ambience mixed from what is really around the listener.
import { ORDER } from '../../shared/constants.js';
import { createAround } from './audio-around.js';

const LOOK_MS = 500;                // how often the surroundings are listened to
const LATE_MS = 3000;
const REACH = 9, PROBES = 28;       // metres and samples per look
const HOME = 'overglass';
const clamp = v => Math.min(1, Math.max(0, v));

/** `muffle(indoors 0..1)` closes the ambience bus when there is a roof overhead. `space.room.under`: the ear is under water. */
export function createScene(app, { voices, music, muffle, space = null }) {
  const beds = new Map();           // sound id -> { handle, now, goal, due: [time per detail] }
  const near = { water: 0, green: 0 }, { surfaceAt } = createAround(app, voices);
  let world = null, title = false, roof = 0, last = 0, walls = 0;   // walls: how much of the roof counts for the mix

  // ── music ───────────────────────────────────────────────────────────────
  /** Depends on the world alone, never on who is listening, so friends hear the same track. */
  function trackOf(w) {
    const id = w.env?.music;
    if (id && app.reg.tracks.has(id)) return id;
    if (w.slug === HOME) return 'music:dusk';
    const hour = w.env?.cycle > 0 ? 12 : w.env?.time ?? 18.6;               // where the day runs, time says nothing about the hour, and one track for all of it does not change every few minutes
    if (hour >= 21 || hour < 5) return 'music:memory';
    return w.system ? 'music:wander' : 'music:build';                       // somewhere made to be walked through, or a place that is still being made
  }

  // ── ambience ────────────────────────────────────────────────────────────
  const goal = (id, v) => {
    let b = beds.get(id);
    if (!b) { if (v < 0.02) return; beds.set(id, b = { handle: null, now: 0, goal: 0, due: [] }); }
    b.goal = v;
  };
  /** Tastes a few random cells around the listener, a little at a time, and remembers. */
  function sense() {
    const cam = app.engine.camera?.position, v = app.voxels;
    if (!cam || !v?.world) { near.water = near.green = roof = 0; return; }
    let water = 0, green = 0;
    for (let i = 0; i < PROBES; i++) {
      const x = cam.x + (Math.random() * 2 - 1) * REACH, y = cam.y - Math.random() * 5, z = cam.z + (Math.random() * 2 - 1) * REACH;
      const s = surfaceAt(x, y, z);
      if (s === 'water') water++; else if (s === 'grass') green++;
    }
    near.water += (clamp(water / PROBES * 5) - near.water) * 0.2;
    near.green += (clamp(green / PROBES * 7) - near.green) * 0.2;
    const sky = v.light?.(Math.floor(cam.x), Math.floor(cam.y), Math.floor(cam.z))?.[3] ?? 1;
    roof += (1 - clamp(sky * 1.6) - roof) * 0.35;
  }
  function choose() {
    for (const b of beds.values()) b.goal = 0;
    walls = 0;
    if (title) { goal('bed:arcade', 0.8); return; }
    if (!world) return;
    if (space?.room.under) { goal('bed:under', 1); return; }
    const env = app.engine.env?.get?.() ?? world.env ?? {}, open = 1 - roof, wanted = env.ambience, weather = env.weather;
    const id = wanted && (app.reg.sounds.has(wanted) ? wanted : `bed:${wanted}`);
    const wet = weather === 'rain' ? 0.8 : weather === 'storm' ? 1 : 0;
    if (wet) goal('bed:rain', wet * (0.35 + 0.65 * open));
    if (id && app.reg.sounds.has(id)) { goal(id, 1); walls = wet ? roof * 0.5 : 0; return; }          // a chosen bed is the sound of the room itself
    walls = roof;
    const w = env.wind, blow = Math.hypot(w?.[0] ?? 0, w?.[1] ?? 0), rough = weather === 'storm' || weather === 'sand' ? 0.6 : weather === 'snow' ? 0.3 : 0;
    const height = clamp(((app.engine.camera?.position.y ?? 0) - 40) / 80), hour = app.engine.env?.hour?.() ?? env.time, dark = hour >= 19.5 || hour < 5 ? 1 : 0;
    goal('bed:wind', open * clamp(0.18 + 0.25 * blow + 0.5 * height + rough));
    goal('bed:night', open * dark * near.green * (wet ? 0.2 : 1));
    goal('bed:water', near.water);
    if (world.slug === HOME) goal('bed:city', 0.35 + 0.55 * open);
  }
  function mix(now) {
    for (const [id, b] of beds) {
      b.now += (b.goal - b.now) * (world || title ? (id === 'bed:under' ? 0.7 : 0.2) : 0.5);
      if (b.goal === 0 && b.now < 0.015) { b.handle?.stop(400); beds.delete(id); continue; }
      if (b.handle) b.handle.set({ volume: b.now }); else b.handle = voices.loop(id, { volume: b.now });
      details(id, b, now);
    }
  }
  function details(id, b, now) {
    const list = app.reg.sounds.get(id)?.details ?? [];
    for (let i = 0; i < list.length; i++) {
      const [least, most] = list[i].every, wait = (least + Math.random() * (most - least)) * 1000;
      if (b.due[i] === undefined || now - b.due[i] > LATE_MS) b.due[i] = now + wait;       // after a while in another tab they would all come at once
      if (now < b.due[i]) continue;
      b.due[i] = now + wait;
      if (b.now > 0.1) voices.play(list[i].id, { volume: (list[i].volume ?? 1) * b.now * (0.6 + 0.4 * Math.random()), lane: 'ambience' });
    }
  }
  app.engine.onUpdate(() => {
    const now = performance.now();
    if (now - last < LOOK_MS) return;
    last = now;
    sense(); choose(); mix(now);
    muffle(walls);
  }, ORDER.LATE);

  // ── where we are ────────────────────────────────────────────────────────
  app.bus.on('world:enter', e => { world = e.world; near.water = near.green = roof = 0; music.setBase(trackOf(world)); });
  app.bus.on('world:update', () => { const w = app.store.get('world') ?? world; if (w && world) { world = w; music.setBase(trackOf(w)); } });
  app.bus.on('world:leave', () => { world = null; music.release(); });
  app.store.on('mode', mode => {
    const was = title;
    title = mode === 'title';
    if (title && !was) music.setBase('music:memory');
  }, true);
}
