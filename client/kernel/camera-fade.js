// Figures in front of the lens fade instead of filling the picture: a fixed pattern of dots leaves more and more of them out, so the edge never
// flickers and nothing has to be sorted. Their shadow stays, it belongs to the ground. Things of other materials in their hands and on their
// backs cannot be thinned out, so they step out of the picture halfway.

const NEAR = [0.42, 1.0];        // metres from the lens to the middle of a body: gone, whole
const GHOST = 0.2;               // what is left of somebody who stands in the way and fills the picture
const STEPS = [1.1, 2.0], BESIDE = 0.62;     // metres from the lens: within the first that much is left. A friend who stands a few steps away covers little and stays a person
const LOOK = 14;                 // frames between two looks at who is here and what they carry
const FAR = 7;                   // nobody farther away than this can be in the way of the lens

const DOTS = 'fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))))';
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const soft = (v, lo, hi) => { const t = clamp((v - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t); };

const thin = new Map();                    // shader text -> the same with the dots in it, so that all figures keep sharing one program
/** Teaches the surface of a figure to thin out. One that can do it already is left alone. */
export function teach(material) {
  if (material.uniforms.uFade) return;
  const from = material.fragmentShader;
  let to = thin.get(from);
  if (!to) thin.set(from, to = from.replace(/void\s+main\s*\(\s*\)\s*\{/, m => `uniform float uFade;\n${m}\n  if (uFade < 1.0 && ${DOTS} >= uFade) discard;`));
  material.uniforms.uFade = { value: 1 };
  material.fragmentShader = to;
  material.needsUpdate = true;
}

/** How much of a body may be seen when its axis is this far from the lens. */
export const nearness = d => soft(d, NEAR[0], NEAR[1]);

export function createFade(app) {
  const known = new Map();                 // figure -> what we changed on it
  const more = new Set();                  // figures nobody plays: people of the house, dancers
  const eye = { x: 0, y: 0, z: 0 }, ahead = { x: 0, y: 0, z: 0 };
  let list = [], frame = 0;

  function look(rec) {
    const { avatar } = rec;
    rec.skins.length = rec.things.length = 0;
    avatar.object.traverse(o => {
      if (!o.isMesh && !o.isSprite && !o.isPoints && !o.isLine) return;
      const m = o.material;
      if (m?.name === 'avatar' && m.uniforms) { teach(m); rec.skins.push(m); if (m.uniforms.uFade.value !== rec.shown) set(m, rec.shown); }
      else { rec.things.push(o); if (rec.shown < 0.5) hide(rec, o); }
    });
  }
  function set(m, k) { m.uniforms.uFade.value = k; m.uniformsNeedUpdate = true; }
  /** By its layers and not by visible: that flag belongs to whoever made the thing. */
  function hide(rec, o) { if (!rec.away.has(o)) { rec.away.set(o, o.layers.mask); o.layers.mask = 0; } }
  function back(rec) { for (const [o, mask] of rec.away) o.layers.mask = mask; rec.away.clear(); }

  function show(rec, k) {
    if (k === rec.shown) return;
    rec.shown = k;
    for (let i = 0; i < rec.skins.length; i++) set(rec.skins[i], k);
    if (k < 0.5) for (let i = 0; i < rec.things.length; i++) hide(rec, rec.things[i]); else if (rec.away.size) back(rec);
  }

  /** Distance from the middle line of an upright body to a point. */
  function toAxis(p, tall, x, y, z) {
    const h = clamp(y, p.y + 0.25, p.y + Math.max(0.3, tall - 0.12));
    return Math.hypot(p.x - x, h - y, p.z - z);
  }
  /** The same to a stretch from the lens along a unit direction, far metres long. */
  function toRay(p, tall, d, far) {
    let least = Infinity;
    const flat = d.x * d.x + d.z * d.z, dx = p.x - eye.x, dz = p.z - eye.z;
    const t = flat > 1e-4 ? clamp((dx * d.x + dz * d.z) / flat, 0, far) : 0;            // where it passes the upright line
    least = toAxis(p, tall, eye.x + d.x * t, eye.y + d.y * t, eye.z + d.z * t);
    return flat > 0.2 ? least : Math.min(least, toAxis(p, tall, eye.x + d.x * far, eye.y + d.y * far, eye.z + d.z * far));
  }

  const toMe = { x: 0, y: 0, z: 0 };
  /** What should be left of this one. free: how much another camera has taken over, it wants everybody whole. */
  function wish(p, free, arm) {
    if (free >= 1) return 1;
    const tall = p.avatar.height;
    let k = nearness(toAxis(p, tall, eye.x, eye.y, eye.z));
    if (arm > 0.5 && k > GHOST) {
      if (p.me) {
        // The crosshair must stay free of the own back, for example in a narrow passage or while the shoulder changes.
        k = Math.min(k, GHOST + 0.15 + (0.85 - GHOST) * soft(toRay(p, tall, ahead, arm + 0.3), 0.2, 0.32));
      } else {
        const depth = (p.x - eye.x) * ahead.x + (p.z - eye.z) * ahead.z;
        if (depth > -0.2 && depth < arm - 0.25) {
          const d = Math.min(toRay(p, tall, toMe, arm - 0.3), toRay(p, tall, ahead, arm - 0.3)), left = GHOST + (BESIDE - GHOST) * soft(depth, STEPS[0], STEPS[1]);
          k = Math.min(k, left + (1 - left) * soft(d, 0.42, 0.66));
        }
      }
    }
    return k > 0.999 ? 1 : k + (1 - k) * free;
  }

  function forget(rec) { show(rec, 1); back(rec); known.delete(rec.avatar); }

  app.bus.on('world:leave', () => { for (const rec of [...known.values()]) forget(rec); list = []; more.clear(); frame = 0; });

  return {
    /** A figure nobody plays thins out as well from now on. Returns the way to take it out again; leaving the world does it too. */
    also(avatar) {
      const at = avatar.object.matrixWorld.elements, p = { avatar, get x() { return at[12]; }, get y() { return at[13]; }, get z() { return at[14]; } };
      more.add(p);
      return () => { more.delete(p); if (known.has(avatar)) forget(known.get(avatar)); list = list.filter(q => q !== p); };
    },
    /**
     * After the camera has been placed. camera: position, dir: its unit direction, arm: metres from the lens back to the own head,
     * free: 0..1, how much a camera of somebody else covers ours.
     */
    update(position, dir, arm, free, dt) {
      if (frame++ % LOOK === 0) {
        list = [...app.players?.all() ?? [], ...more];
        for (const rec of known.values()) if (!list.some(p => p.avatar === rec.avatar)) forget(rec);
      }
      eye.x = position.x; eye.y = position.y; eye.z = position.z;
      ahead.x = dir.x; ahead.y = dir.y; ahead.z = dir.z;
      const { player } = app;
      if (arm > 0.5) {
        const x = player.x - eye.x, y = player.y + player._eyeHeight * 0.85 - eye.y, z = player.z - eye.z, d = Math.hypot(x, y, z) || 1;
        toMe.x = x / d; toMe.y = y / d; toMe.z = z / d;
      }
      const quick = 1 - Math.exp(-13 * dt);
      for (let i = 0; i < list.length; i++) {
        const p = list[i], { avatar } = p;
        if (!avatar?.object) continue;
        let rec = known.get(avatar);
        if (!rec) { known.set(avatar, rec = { avatar, shown: 1, skins: [], things: [], away: new Map() }); look(rec); }
        const close = Math.abs(p.x - eye.x) < FAR && Math.abs(p.z - eye.z) < FAR && Math.abs(p.y - eye.y) < FAR;
        if (!close && rec.shown === 1) { if ((frame + i) % (LOOK * 5) === 0) look(rec); continue; }
        if ((frame + i) % LOOK === 0) look(rec);
        const goal = close ? wish(p, free, arm) : 1;
        let k = rec.shown + (goal - rec.shown) * quick;
        if (Math.abs(goal - k) < 0.01) k = goal;
        show(rec, k);
      }
    },
    /** How much of a figure is drawn at the moment, 0..1. */
    of: avatar => known.get(avatar)?.shown ?? 1,
  };
}
