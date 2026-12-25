// The engine: one renderer, one loop, one sky, one quality level. The parts live in engine-*.js; this file wires them together
// and offers app.engine as described in types/kernel.d.ts.
import * as THREE from 'three';
import { createLoop } from './engine-loop.js';
import { askByFence, createPrograms, deletePatiently } from './engine-programs.js';
import { createEnv } from './engine-env.js';
import { createSky, makeNoiseTexture } from './engine-sky.js';
import { createShadow } from './engine-shadow.js';
import { createPost, createScreen, screenMaterial } from './engine-post.js';
import { createPreviews } from './engine-preview.js';
import { QLMaterial, createLit, disposeTree } from './engine-material.js';
import { createGovernor, LEVELS, RUNGS, START_RUNG } from './engine-quality.js';
import { createGpuTimer, createStats } from './engine-stats.js';

const FOG_HEIGHT = 56;                   // metres above the bottom of the world where the air starts to clear
const FLASH_GAP = 0.34;                  // seconds: the sky never lights up more than three times a second
const GLOW = { rise: 0.2, fall: 0.025 };  // how much a faint glow may change in a second
const RUNG_KEY = 'ql.rung';              // the rung this computer settled on last time

function makeUniforms() {
  const color = () => ({ value: new THREE.Color() });
  return {
    uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: color(), uSkyLight: color(), uGroundLight: color(),
    uFogColor: color(), uFogSun: color(), uFogDensity: { value: 0 }, uFogHeight: { value: FOG_HEIGHT }, uWind: { value: new THREE.Vector2() },
    uWet: { value: 0 }, uPale: { value: 0 }, uDay: { value: 0 }, uNight: { value: 0 }, uShadowMap: { value: null }, uShadowMatrix: { value: new THREE.Matrix4() }, uShadowParams: { value: new THREE.Vector4(0, 1, 0, 1) },
  };
}

function findCanvas() {
  const canvas = document.getElementById('view') ?? document.createElement('canvas');
  if (!canvas.isConnected) { canvas.id = 'view'; document.body.prepend(canvas); }
  Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', display: 'block' });
  return canvas;
}

export function createEngine(app) {
  const params = app.params ?? {}, canvas = findCanvas();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, depth: false, stencil: false, powerPreference: 'high-performance' });
  const single = askByFence(renderer.getContext());                // before three.js orders its first program, because then it looks how one asks
  deletePatiently(renderer.getContext());
  // Copying a texture (the shadow map, every picture), three.js asks the card for these five as long as nobody has set them, and the first picture of a world would wait for the answers.
  for (const name of ['ROW_LENGTH', 'IMAGE_HEIGHT', 'SKIP_PIXELS', 'SKIP_ROWS', 'SKIP_IMAGES']) renderer.state.pixelStorei(renderer.getContext()[`UNPACK_${name}`], 0);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;           // our last pass writes finished sRGB, nothing may convert it again
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 1);
  renderer.info.autoReset = false;

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.1, 1400), uniforms = makeUniforms();
  camera.position.set(0, 2, 0);
  camera.rotation.order = 'YXZ';

  const ownerNow = () => app.owner ?? 'kernel', report = (owner, err, where) => app._report(owner, err, where);
  const loop = createLoop({ owner: ownerNow, report });
  const env = createEnv({ now: () => app.net?.now() ?? Date.now(), still: params.still === true });
  const programs = createPrograms({ renderer, scene, camera, report, single, shadows: () => shadow.touch() });
  const noise = makeNoiseTexture(), sky = createSky({ scene, noise, uniforms }), shadow = createShadow({ renderer, scene, uniforms, clock: () => time });
  const screen = createScreen(renderer, programs), post = createPost({ renderer, draw: screen, world: programs.world, scene, camera, noise, uniforms, report, owner: ownerNow });
  const stats = createStats(), timer = createGpuTimer(renderer.getContext()), look = {};
  let time = 0, last = 0, running = false, lost = false, resized = true, density = devicePixelRatio;

  // ── quality ───────────────────────────────────────────────────────────
  const fixedByAddress = params.quality ?? (params.still ? 2 : null), listeners = new Set();
  let governor = null, kept = null, level = 2, scale = 1;                     // kept: the rung that is written down for the next visit

  function remembered() {
    try { const v = localStorage.getItem(RUNG_KEY); return v === null ? START_RUNG : Number(v) || 0; } catch { return START_RUNG; }
  }

  function applyLevel(next, nextScale) {
    const changed = next !== level;
    level = next;
    scale = nextScale;
    resized = true;
    if (!changed) return;
    for (const fn of [...listeners]) { try { fn(level); } catch (err) { report('kernel', err, 'quality listener'); } }
    app.bus.emit('quality', { level });
  }

  function setQuality(v) {
    if (v === 'auto') {
      governor = createGovernor(remembered());
      kept = governor.rung;
      applyLevel(governor.level, governor.scale);
      return;
    }
    const n = Number(v);
    if (!(n >= 0 && n <= 3)) throw new Error('engine.quality.set takes 0 to 3 or "auto"');
    governor = null;
    applyLevel(Math.round(n), 1);
  }

  app.settings?.define('quality', {
    label: 'Picture quality', group: 'Graphics', type: 'choice', default: 'auto',
    options: [{ value: 'auto', label: 'Automatic' }, { value: 0, label: 'Low' }, { value: 1, label: 'Medium' }, { value: 2, label: 'High' }, { value: 3, label: 'Highest' }],
    help: 'Automatic finds the best picture that still runs smoothly on this computer.',
  });

  const quality = {
    get level() { return level; },
    /** Values of the current level, see LEVELS in engine-quality.js: 'view', 'shadow', 'clouds', 'particles' ... */
    get: key => (key === 'scale' ? LEVELS[level].scale * scale : LEVELS[level][key]),
    /** Changes the level and remembers it as this player's setting. An address with ?q= or ?still= changes it for this visit only. */
    set(v) {
      if (fixedByAddress !== null || !app.settings || app.settings.get('quality') === v) setQuality(v); else app.settings.set('quality', v);
    },
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };

  function judge(interval, gpu, cpu) {
    if (!governor) return;
    const mode = app.store?.get('mode');
    if (mode === 'title' || mode === 'travel' || document.hidden) { governor.pause(); return; }        // loading a world says nothing about playing in it, and a hidden page is slowed down by the browser
    const changed = governor.feed(interval, gpu, cpu);
    if (governor.keep !== kept) {
      kept = governor.keep;
      try { localStorage.setItem(RUNG_KEY, String(kept)); } catch { /* a private window forgets it, that is fine */ }
    }
    if (changed) applyLevel(governor.level, governor.scale);
  }

  // ── size ──────────────────────────────────────────────────────────────
  function resize() {
    resized = false;
    const q = LEVELS[level], ratio = Math.min(devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(canvas.clientWidth * ratio)), h = Math.max(1, Math.round(canvas.clientHeight * ratio));
    if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false);
    const s = Math.min(1, Math.sqrt(q.pixels / (w * h))) * q.scale * scale;
    post.resize(Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)), q.bloom);
    shadow.setup(q.shadow, q.shadowRange, q.shadowEvery);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    light();
  }

  // ── light ─────────────────────────────────────────────────────────────
  function light() {
    if (!look.sunDir) return;
    const u = uniforms, set = (uniform, c, k = 1) => uniform.value.setRGB(c[0] * k, c[1] * k, c[2] * k);
    u.uSunDir.value.fromArray(look.sunDir);
    set(u.uSunColor, look.sun, look.light);
    set(u.uSkyLight, look.up);
    set(u.uGroundLight, look.down);
    set(u.uFogColor, look.fog);
    const f = look.fog, h = look.horizon, k = 0.12 + 0.7 * look.twilight * (1 - look.night * 0.35);
    u.uFogSun.value.setRGB(f[0] + (h[0] - f[0]) * k, f[1] + (h[1] - f[1]) * k, f[2] + (h[2] - f[2]) * k);
    u.uFogDensity.value = Math.max(look.fogDensity, look.fogDensity > 0 ? 1.7 / LEVELS[level].far : 0);      // hides where the drawn world ends
    u.uWind.value.set(look.windX, look.windZ);
    u.uWet.value = look.wet;
    u.uNight.value = look.night;
    u.uPale.value = look.pale;
    u.uDay.value = look.day;
    sky.apply(look);
    post.settings.uBloom.value = look.bloom * (0.085 + 0.055 * look.night);
    post.settings.uDusk.value = 0.35 + 0.65 * Math.max(look.twilight, look.night);
    if (glare.now > 0) shineOn(glare.now);
  }

  // ── a flash: lightning, a rocket bursting ─────────────────────────────
  const glare = { color: new THREE.Color(), power: 0, at: -1e9, seconds: 1, now: 0, faint: false };
  /** Light must not jump: "Flashing light" is switched off, or less motion is asked for. */
  const steady = () => app.ui?.root?.classList.contains('calm') === true || app.settings?.get('shell.flashes') === false;
  const add = (c, k) => { const g = glare.color; c.r += g.r * k; c.g += g.g * k; c.b += g.b * k; };
  /** Lies on top of the light of the hour, so everything that is lit by the sky answers: ground, walls, people, clouds and haze. */
  function shineOn(k) {
    add(uniforms.uSkyLight.value, k);
    add(uniforms.uGroundLight.value, k * 0.35);
    add(uniforms.uFogColor.value, k * 0.1); add(uniforms.uFogSun.value, k * 0.1);
    add(sky.uniforms.uZenith.value, k * 0.07); add(sky.uniforms.uMid.value, k * 0.12);
  }
  /** Lights the whole sky for a moment. power 1 is as bright as an overcast noon. Whoever asked for less motion or switched off "Flashing light" gets a slow, faint glow. */
  function flash(color, power = 1, ms = 350) {
    if (time - glare.at < FLASH_GAP) return;
    const faint = steady(), want = Math.min(Math.max(power, 0), 2) * (faint ? 0.15 : 1);
    if (want <= glare.now) return;
    glare.color.set(color);
    glare.power = want; glare.at = time; glare.seconds = Math.max(ms, faint ? 1400 : 80) / 1000; glare.faint = faint;
  }
  function fadeFlash(dt) {
    const k = (time - glare.at) / glare.seconds, was = glare.now, goal = k >= 1 ? 0 : glare.power * (1 - k) * (1 - k);
    // A faint glow never jumps: under a whole battery of rockets it stays about as bright as it is, instead of starting anew with every burst. And a flash ends when the light is told to be steady.
    if (glare.faint) glare.now = was + Math.min(Math.max(goal - was, -GLOW.fall * dt), GLOW.rise * dt); else glare.now = goal === 0 || steady() ? 0 : goal * Math.min(k * 12, 1);
    return was > 0 || glare.now > 0;
  }

  // ── the frame ─────────────────────────────────────────────────────────
  const previews = createPreviews({ renderer, draw: screen, programs, uniforms, report, owner: ownerNow, limit: () => LEVELS[level].previews });

  function draw(dt) {
    if (devicePixelRatio !== density) { density = devicePixelRatio; resized = true; }      // the window was dragged to another screen: its size in the page stays the same
    if (resized) resize();
    const flashes = fadeFlash(dt);
    if (env.update(dt, look) || flashes) light();
    sky.view(camera, post.height, LEVELS[level].clouds);
    sky.uniforms.uSkyTime.value = params.still ? 40 : time;
    shadow.update(camera, look.light);
    renderer.info.reset();
    timer.begin();
    try {
      previews.render(dt);
      post.render(dt, time);
    } catch (err) { report('kernel', err, 'drawing'); } finally { timer.end(); }
    stats.drawn(renderer.info);
  }

  // ── before the curtain opens ──────────────────────────────────────────
  // The first pictures of a world cost the most: all of it goes to the graphics card, and every shader is drawn with for the first time. They are drawn
  // behind the curtain, which waits until the card has caught up.
  let rehearsal = null;                                            // { left: pictures still to draw, fence, done }
  function rehearse() {
    const r = rehearsal, gl = renderer.getContext();
    if (r.left > 0) {
      if (--r.left === 0) { r.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); }
    } else if (!r.fence || gl.getSyncParameter(r.fence, gl.SYNC_STATUS) === gl.SIGNALED) endRehearsal();
  }
  function endRehearsal() {
    const r = rehearsal;
    rehearsal = null;
    if (r?.fence) renderer.getContext().deleteSync(r.fence);
    r?.done();
  }

  function frame(stamp) {
    if (!running) return;
    requestAnimationFrame(frame);
    const interval = last ? stamp - last : 16.7;
    last = stamp;
    if (interval <= 0) return;                                   // two callbacks for one picture
    const t0 = performance.now(), dt = Math.min(interval / 1000, 0.1);
    time += dt;
    uniforms.uTime.value = time;
    loop.frame(dt, time);
    const t1 = performance.now();
    if (!lost) { draw(dt); programs.frame(); if (rehearsal) rehearse(); }
    const t2 = performance.now(), gpu = timer.take();
    loop.charge('engine', t2 - t1);
    stats.push(interval, t2 - t0, gpu);
    judge(interval, gpu, t2 - t0);
  }

  canvas.addEventListener('webglcontextlost', ev => { ev.preventDefault(); lost = true; });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; resized = true; timer.reset(); shadow.touch(true); });
  new ResizeObserver(() => { resized = true; }).observe(canvas);
  setQuality(fixedByAddress ?? app.settings?.get('quality') ?? 'auto');
  programs.order(scene);                                           // so far that is the sky: it is built while the other scripts arrive
  app.settings?.on('quality', v => { if (fixedByAddress === null) setQuality(v); });

  return {
    THREE, scene, camera, renderer, canvas, uniforms, quality,
    env: env.api,
    get time() { return time; },
    /** How far the frame has moved into the next fixed step, 0..1: blend the last two states of an onFixed simulation with it. */
    get alpha() { return loop.alpha; },
    onUpdate: loop.onUpdate,
    onFixed: loop.onFixed,
    material: opts => new QLMaterial(uniforms, opts),
    lit: createLit({ scene, clock: () => time, sample: (x, y, z) => (app.voxels?.world ? app.voxels.light(x, y, z) : null) }),
    /** Adds a full-screen pass. render(ctx) gets the helpers described at ctx in engine-post.js; the orders of the built-in passes are in PASS there. */
    pass: post.add,
    flash,
    preview: previews.add,
    dispose: disposeTree,
    /** Numbers of the last two seconds. owners: milliseconds per frame by module, slowest first. */
    stats: () => ({ ...stats.read(renderer.info), level, width: post.width, height: post.height, owners: loop.costs() }),

    /** Tileable noise texture, see makeNoiseTexture. */
    _noise: noise,
    /** True while light must not jump or flicker. */
    _steady: steady,
    _curtain(on) { post.curtain = on; },
    /** Draws the world while whatever hangs in front of the picture still hides it. Resolves when the graphics card has done so many of them; in a hidden tab that takes until somebody looks. */
    _rehearse(pictures = 3) {
      post.curtain = false;
      endRehearsal();
      return new Promise(done => { rehearsal = { left: pictures, fence: null, done }; });
    },
    /** Orders the shaders of everything that is in the scene, at once. Resolves when they are ready to draw, those of what came meanwhile included. */
    _warm: () => programs.built(scene),
    /** Orders the shaders of a thing for the light of the world. Answers with a function that says whether they are ready. */
    _order: thing => programs.order(thing),
    /** The same for many things, or functions that make one, so slowly that nobody feels it. */
    _later: things => programs.later(things),
    /** Functions that make one thing each whose shader only other worlds need. engine-samples.js puts them at the end of its list. */
    _samples: [],
    /** A material for a full-screen pass whose shader is ordered now, for a pass that must not come late. */
    _screen(...args) { const material = screenMaterial(...args); screen.order(material); return material; },
    /** The sky of the world we are in. instant is for arriving, otherwise it fades. */
    _env: (next, instant) => env.world(next, instant),
    _start() {
      if (running) return;
      running = true;
      last = 0;
      requestAnimationFrame(frame);
    },
  };
}
