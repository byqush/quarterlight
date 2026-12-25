// The programs of the graphics card: ordered early, built side by side, and never waited for in the middle of a picture.
//
// Drawing with a program that is still being built stops the page until it is done, and the next one is only started after that. Ordered in good
// time the card builds many at once while the page goes on:
//   order(thing)    everything a thing needs, at once. Answers with a function that says whether it is ready
//   later(things)   one thing after the other, a few programs at a time: while somebody reads the title
//   built(thing)    orders it and resolves when it can be drawn, with everything that has joined it meanwhile
//   world(paint)    draws the world. What joined it later and is still being built is left out of this picture
// What the world will need although nothing of it is there yet stands in engine-samples.js.
import { BackSide, DoubleSide, FrontSide } from 'three';

const AT_ONCE = 6;                      // programs being built while later() still has a list: more would be felt in the picture
const MEET = 4;                         // programs met per picture. The first one waits until the card has caught up, the others then cost next to nothing
const LOOK_AGAIN = 10;                  // ms between two questions whether everything is built
const PATIENCE = 10000;                 // ms: after that a program is waited for in the old way, or a thing might stay out of sight for good
const BUILT = 0x91B1;                   // COMPLETION_STATUS_KHR

/**
 * Firefox cannot be asked whether a program is built (it has no KHR_parallel_shader_compile). three.js then takes every program for ready at once, and the
 * page stands still until everything that was ordered is done. But there the card does one thing after the other, so a fence behind the order answers the
 * same question, and asking it costs nothing. From here on nobody has to know the difference, but for one thing: such a card builds one program at a
 * time, and whoever asks for the mistakes in one waits for all that were ordered after it. True when this was needed.
 */
export function askByFence(gl) {
  if (gl.getExtension('KHR_parallel_shader_compile')) return false;
  const { getExtension, linkProgram, getProgramParameter } = gl, fences = new WeakMap();
  gl.getExtension = name => (name === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: BUILT } : getExtension.call(gl, name));
  gl.linkProgram = p => {
    linkProgram.call(gl, p);
    fences.set(p, gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0));
    gl.flush();
  };
  gl.getProgramParameter = (p, what) => {
    if (what !== BUILT) return getProgramParameter.call(gl, p, what);
    const fence = fences.get(p);
    if (!fence || gl.isContextLost()) return true;
    if (gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED) return false;
    fences.delete(p);
    gl.deleteSync(fence);
    return true;
  };
  return true;
}

/**
 * Deleting a program that is still being built makes the browser write "glGetProgramiv: Program object expected" into the console, because it asks
 * once more whether it is ready. Such a program is kept until it is done. Whether one was deleted before is remembered here: asking the graphics
 * card (gl.isProgram) would stop the page until the card has caught up with everything else.
 */
export function deletePatiently(gl) {
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  if (!parallel) return;
  const drop = gl.deleteProgram, deleted = new WeakSet(), late = new Set();
  let timer = 0;
  const done = p => gl.isContextLost() || gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR);       // the browser knows this without asking the card
  function sweep() {
    timer = 0;
    for (const p of late) if (done(p)) { late.delete(p); drop.call(gl, p); }
    if (late.size) timer = setTimeout(sweep, 100);
  }
  gl.deleteProgram = p => {
    if (!p || deleted.has(p)) return;
    deleted.add(p);
    if (done(p)) { drop.call(gl, p); return; }
    late.add(p);
    timer ||= setTimeout(sweep, 100);
  };
}

/**
 * Most of what comes alive in a world joins it after the curtain has opened: people, animals, machines, the first rocket. When one of them needs a program
 * nobody has ordered, three.js orders it in the middle of the picture and waits for it, 30 to 120 ms each. Here the thing is left out instead, for the
 * few pictures until its program is there. At this place three.js has not touched the graphics card yet, so nothing is half done.
 * shadows() is called when things that were left out of the shadow map can be drawn into it: the map is kept, and would go on without them.
 */
export function createGuard(renderer, { lost, shadows, clock = () => performance.now() }) {
  const NOT_YET = new Error('left out of this picture'), direct = renderer.renderBufferDirect, dark = new Set();
  let on = false, seen = null;
  function watch(p) {
    const ask = p.getUniforms, until = clock() + PATIENCE;
    p.getUniforms = () => {
      if (on && !p.isReady() && clock() < until && !lost()) { NOT_YET.program = p; throw NOT_YET; }
      p.getUniforms = ask;
      return ask.call(p);
    };
  }
  /** three.js begins a new list when the graphics card comes back after it was lost. */
  function listen() {
    seen = renderer.info.programs;
    const { push } = seen;
    seen.push = p => { watch(p); return push.call(seen, p); };
  }
  listen();
  // around is null while a shadow map is drawn
  renderer.renderBufferDirect = function (eye, around, geometry, material, object, group) {
    try { direct.call(renderer, eye, around, geometry, material, object, group); } catch (err) {
      if (err !== NOT_YET) throw err;
      if (around === null) dark.add(err.program);
    }
  };
  return paint => {
    if (seen !== renderer.info.programs) { dark.clear(); listen(); }
    if (dark.size) {
      for (const p of dark) if (!p.program || p.isReady()) dark.delete(p);        // without one: its thing has gone, and nobody will ever hear that it is ready
      if (!dark.size) shadows();
    }
    on = true;
    try { paint(); } finally { on = false; }
  };
}

const SHADOW_SIDE = { [FrontSide]: BackSide, [BackSide]: FrontSide, [DoubleSide]: DoubleSide };       // which side of a thing three.js draws into the shadow map

/** A thing with a shader of its own for the shadow map, as it looks there. three.js sets the side when it draws, and the side is a part of the program. */
function shadowOf(o) {
  o.customDepthMaterial.side = o.material.shadowSide ?? SHADOW_SIDE[o.material.side];
  return Object.create(o, { material: { value: o.customDepthMaterial } });
}

/** What three.js walks through when it orders. A body that is not made yet has no corners, and would get a program that nobody ever draws with. */
const bodiesOf = thing => ({
  traverse: fn => thing.traverse(o => {
    if (!o.geometry?.attributes.position) return;
    fn(o);
    if (o.castShadow && o.customDepthMaterial) fn(shadowOf(o));
  }),
  traverseVisible() {},                 // here three.js would look for lamps that the thing brings along: all light comes from the scene around it
});

/** scene and camera: those of the world. single: this card builds one program at a time, see askByFence. shadows: draws the map of shadows anew. */
export function createPrograms({ renderer, scene, camera, report, single = false, shadows = () => {} }) {
  const met = new WeakSet(), atOnce = single ? 1 : AT_ONCE;      // met: programs whose first use is behind us
  let waiting = [];
  const lost = () => renderer.getContext().isContextLost(), world = createGuard(renderer, { lost, shadows });
  const missing = () => renderer.info.programs.filter(p => !p.isReady()).length;

  /** The lights around a thing are a part of its programs, so it is ordered for the scene it will stand in. */
  function order(thing, around = scene, eye = camera) {
    const materials = renderer.compile(bodiesOf(thing), eye, around);
    return () => {
      for (const m of materials) if (renderer.properties.get(m).currentProgram?.isReady() === false) return false;
      return true;
    };
  }

  /** At its first use three.js asks for the mistakes in a program and for its variables. Doing that here, for a few per frame, no picture has to do it for many. */
  function meet() {
    let left = MEET;
    for (const p of renderer.info.programs) {
      if (met.has(p) || !p.isReady()) continue;
      met.add(p);
      p.getUniforms();
      if (!--left) return;
    }
  }

  return {
    order,
    world,
    /** things: objects, or functions that make one. */
    later(things) { waiting.push(...things); },
    /** Only the thing itself counts: other pictures that are being prepared at the same time, such as the mirror, must not hold up the world. */
    async built(thing) {
      for (let ready = order(thing); !ready() && !lost(); ready = order(thing)) {
        while (!ready() && !lost()) await new Promise(done => setTimeout(done, LOOK_AGAIN));
      }
    },
    frame() {
      if (lost()) return;
      meet();
      if (!waiting.length || missing() >= atOnce) return;
      const next = waiting.shift();
      try { order(typeof next === 'function' ? next() : next); } catch (err) { report('kernel', err, 'ordering shaders'); }
    },
  };
}
