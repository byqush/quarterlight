// The programs of the graphics card: ordered early, built side by side, and never waited for in the middle of a picture.
//
// Drawing with a program that is still being built stops the page until it is done, and the next one is only started after that. Ordered in good
// time the card builds many at once while the page goes on:
//   order(thing)    everything a thing needs, at once. Answers with a function that says whether it is ready
//   later(things)   one thing after the other, a few programs at a time: while somebody reads the title
//   built(thing)    orders it and resolves when it can be drawn, with everything that has joined it meanwhile
// What the world will need although nothing of it is there yet stands in engine-samples.js.
import { BackSide, DoubleSide, FrontSide } from 'three';

const AT_ONCE = 6;                      // programs being built while later() still has a list: more would be felt in the picture
const MEET = 4;                         // programs met per picture. The first one waits until the card has caught up, the others then cost next to nothing
const LOOK_AGAIN = 10;                  // ms between two questions whether everything is built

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

/** scene and camera: those of the world. */
export function createPrograms({ renderer, scene, camera, report }) {
  const met = new WeakSet();            // programs whose first use is behind us
  let waiting = [];
  const lost = () => renderer.getContext().isContextLost();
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
      if (!waiting.length || missing() >= AT_ONCE) return;
      const next = waiting.shift();
      try { order(typeof next === 'function' ? next() : next); } catch (err) { report('kernel', err, 'ordering shaders'); }
    },
  };
}
