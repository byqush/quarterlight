// app.fx: short effects anyone can call from anywhere. Everything here is pooled, so calling it often is fine.
import * as THREE from 'three';
import { ORDER } from '../../shared/constants.js';
import { createParticles, SHAPES } from './fx-particles.js';
import { createBeams, createLabels } from './fx-overlays.js';
import { EFFECTS } from './fx-effects.js';

const UP = [0, 1, 0], ZERO = [0, 0], OPEN = [0, 0, 0, 1], NONE = {}, FAR_BELOW = -1e4;

const pair = (v, fallback) => (Array.isArray(v) ? v : typeof v === 'number' ? [v, v] : fallback);

/** Checks a layer once, when it is defined, so that spawning can trust every field. */
function prepare(name, spec) {
  const layers = (Array.isArray(spec) ? spec : [spec]).map(l => {
    const shape = SHAPES.indexOf(l?.shape ?? 'soft');
    if (shape < 0) throw new Error(`fx "${name}": unknown shape "${l.shape}". There are ${SHAPES.join(', ')}`);
    const colors = (Array.isArray(l.color) ? l.color : [l.color ?? 'tint']).map(c => (c === 'tint' ? null : new THREE.Color(c)));
    return {
      shape, colors, base: new THREE.Color(l.base ?? '#ffffff'), count: l.count ?? 10, glow: l.glow ?? 0, life: pair(l.life, [0.5, 1]), size: pair(l.size, [0.05, 0.1]), grow: l.grow ?? 1,
      speed: pair(l.speed, ZERO), cone: l.cone ?? 1, along: !!l.along, lift: l.lift ?? 0, radius: l.radius ?? 0, gravity: l.gravity ?? 0, drag: l.drag ?? 0, floor: !!l.floor, extra: l.extra ?? 0,
    };
  });
  if (!layers.length) throw new Error(`fx "${name}" has no layers`);
  return layers;
}

export function createFx(app) {
  const { engine } = app, { scene, uniforms, renderer, camera } = engine;
  const particles = createParticles({ scene, uniforms, noise: engine._noise }), beams = createBeams({ scene, uniforms }), labels = createLabels({ scene, renderer });
  const effects = new Map(Object.entries(EFFECTS).map(([name, spec]) => [name, prepare(name, spec)]));
  const tint = new THREE.Color(), shine = new THREE.Color(), dir = new THREE.Vector3(), side = new THREE.Vector3(), over = new THREE.Vector3();
  const between = r => r[0] + Math.random() * (r[1] - r[0]);

  engine.onUpdate((dt, t) => { particles.update(t); beams.update(t); labels.update(t); }, ORDER.FX);

  /** How much light falls on matter at a point: particles that do not glow must not glow. */
  function surroundings(at) {
    const l = app.voxels?.world ? app.voxels.light(at[0], at[1] + 0.3, at[2]) : OPEN, open = l[3], sky = uniforms.uSkyLight.value, ground = uniforms.uGroundLight.value, sun = uniforms.uSunColor.value;
    const mix = (s, g, d, b) => Math.min((s * 0.6 + g * 0.4) * (open * open * 0.92 + 0.08) + d * 0.22 * open + b * b * 1.8 + b * 0.25, 1.4);
    shine.setRGB(mix(sky.r, ground.r, sun.r, l[0]), mix(sky.g, ground.g, sun.g, l[1]), mix(sky.b, ground.b, sun.b, l[2]));
  }

  function floorBelow(at) {
    const hit = app.voxels?.world?.raycast([at[0], at[1] + 0.05, at[2]], [0, -1, 0], 12);
    return hit ? at[1] + 0.05 - hit.t : FAR_BELOW;
  }

  /** A direction inside the cone around dir, or on the circle around it, left in `over`. */
  function aim(l) {
    const a = Math.random() * Math.PI * 2, c = l.along ? 0 : 1 - Math.random() * l.cone * 2, s = Math.sqrt(Math.max(0, 1 - c * c));
    side.set(Math.abs(dir.y) > 0.9 ? 1 : 0, Math.abs(dir.y) > 0.9 ? 0 : 1, 0).cross(dir).normalize();
    over.copy(dir).cross(side).multiplyScalar(Math.sin(a) * s).addScaledVector(side, Math.cos(a) * s).addScaledVector(dir, c);
  }

  function spawn(l, at, count, scale, tinted, floor) {
    const t = engine.time, { radius, shape, glow, grow } = l;
    for (let i = 0; i < count; i++) {
      aim(l);
      const speed = between(l.speed) * scale, far = Math.cbrt(Math.random()) * radius * scale, size = between(l.size) * scale;
      const c = l.colors[Math.floor(Math.random() * l.colors.length)] ?? (tinted ? tint : l.base), v = glow > 0 ? 1 : 0.85 + Math.random() * 0.3;
      const own = Math.min(glow, 1), r = v * (own + (1 - own) * shine.r), g = v * (own + (1 - own) * shine.g), b = v * (own + (1 - own) * shine.b);
      let ox = over.x, oy = over.y, oz = over.z;                        // starting points use a direction of their own, except on a ring
      if (!l.along) { const z = Math.random() * 2 - 1, a = Math.random() * 6.2832, s = Math.sqrt(1 - z * z); ox = Math.cos(a) * s; oy = z; oz = Math.sin(a) * s; }
      particles.add(t, at[0] + ox * far, at[1] + oy * far, at[2] + oz * far, over.x * speed, over.y * speed + l.lift * scale, over.z * speed, between(l.life),
        c.r * r, c.g * g, c.b * b, glow, size, size * grow, l.gravity, l.drag, shape, floor, l.extra);
    }
  }

  return {
    /** Names of all effects, for tools. */
    names: () => [...effects.keys()],

    /** Shows an effect once. dir is the way it flies (default up), scale enlarges sizes and speeds, color replaces the main colour. */
    burst(name, at, opts = NONE) {
      const layers = effects.get(name);
      if (!layers) throw new Error(`There is no effect called "${name}"`);
      const view = engine.quality.get('view') * 0.5, p = camera.position;
      if ((p.x - at[0]) ** 2 + (p.y - at[1]) ** 2 + (p.z - at[2]) ** 2 > view * view) return;       // nobody can see it from here
      const { color = null, count = layers[0].count, dir: d = UP, scale = 1 } = opts, share = count / layers[0].count * engine.quality.get('particles');
      if (color !== null) tint.set(color);
      dir.set(d[0], d[1], d[2]);
      if (dir.lengthSq() < 1e-6) dir.set(0, 1, 0); else dir.normalize();
      surroundings(at);
      const floor = layers.some(l => l.floor) ? floorBelow(at) : FAR_BELOW;
      for (const l of layers) {
        const n = l.count < 3 ? l.count : Math.max(1, Math.round(l.count * share));
        spawn(l, at, Math.min(n, 1500), scale, color !== null, l.floor ? floor : FAR_BELOW);
      }
    },

    /** Adds an effect. The fields of a layer are listed at the top of fx-effects.js. */
    define(name, spec) {
      if (effects.has(name)) throw new Error(`The effect "${name}" is already defined`);
      effects.set(name, prepare(name, spec));
    },

    /** A line of light from a to b that fades within ms. width in metres. */
    beam(a, b, { color = '#ffd27a', ms = 220, width = 0.05 } = NONE) { beams.add(engine.time, a, b, tint.set(color), ms / 1000, width); },

    /** A short text that floats up from a point. rise and size in metres. */
    label(text, at, { color = '#f5ecdd', ms = 1100, rise = 0.9, size = 0.42 } = NONE) {
      labels.add(engine.time, String(text).slice(0, 40), at, tint.set(color), ms / 1000, rise, size);
    },
  };
}
