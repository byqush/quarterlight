// What moves in the rooms behind the doors: the three cars on Mo Calloway's table, and the light and the beat that come through the door of The Float.
// Both are worked out from the clock of the server, so everybody sees and hears the same, and both sleep until somebody is near: from the street they cost nothing.
import * as THREE from 'three';
import { ORDER } from '../../../../shared/constants.js';
import { CARS, RAIL_Y, pose } from '../../shared/tram.js';
import { FRAME, TABLE } from './fittings.js';

const SEE_TABLE = 16, SEE_FRAMES = 40, HEAR_DOOR = 30;     // metres
export const BPM = 112;
const BEAT = 60000 / BPM, FADE = 2.6;                      // ms from one beat to the next; how fast the light falls after it
const LOW = 0.5, HIGH = 1.7, STEADY = 1.05;                // brightness of the frames between two beats, on the beat, and for whoever wants no flicker
const CAR = 1.5;                                           // the cars on the table are a little too large, or nobody would see their colour
const UP = new THREE.Vector3(0, 1, 0);

/** How bright the frame number i shines: the beat starts at the door and runs towards the visitor. */
export function beatLight(ms, i) {
  const since = (((ms - i * BEAT / 4) % BEAT) + BEAT) % BEAT / BEAT;
  return LOW + (HIGH - LOW) * Math.exp(-since * FADE);
}

/** The number of the beat that sounds at a time. */
export const beatNumber = ms => Math.floor(ms / BEAT);

function sound(app) {
  app.audio.define('hub:beat', { bus: 'sfx', volume: 0.55, seconds: 0.4, near: 3, far: HEAR_DOOR, make(ctx, out, at) {      // a drum behind two walls and a curtain
    const osc = ctx.createOscillator(), g = ctx.createGain(), low = ctx.createBiquadFilter();
    osc.type = 'sine'; low.type = 'lowpass'; low.frequency.value = 150;
    osc.frequency.setValueAtTime(88, at); osc.frequency.exponentialRampToValueAtTime(43, at + 0.12);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.7, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
    osc.connect(low).connect(g).connect(out); osc.start(at); osc.stop(at + 0.34);
  } });
}

const placed = p => new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromAxisAngle(UP, p.yaw), new THREE.Vector3(p.scale || 1, p.scale || 1, p.scale || 1));
const far = (p, eye) => Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z);

/** Three small cars that are always where the big ones are. */
function table(hub, prop, parent) {
  const { kit } = hub.app.props, S = TABLE.scale, model = kit.join(kit.group(
    at(kit.box(0.036, 0.022, 0.1, kit.mat({ color: '#f0dfbe' }), undefined, { bevel: 0 }), 0.024), at(kit.box(0.03, 0.012, 0.094, kit.mat({ color: '#ffcf8a', glow: true, glowPower: 1.4 }), undefined, { bevel: 0 }), 0.039),
    at(kit.box(0.038, 0.007, 0.104, kit.mat({ color: '#b8383a' }), undefined, { bevel: 0 }), 0.0485), at(kit.box(0.038, 0.012, 0.102, kit.mat({ color: '#b8383a' }), undefined, { bevel: 0 }), 0.011)));
  const cars = Array.from({ length: CARS }, () => { const c = model.clone(); c.scale.setScalar(CAR); parent.add(c); return c; }), q = { x: 0, y: 0, z: 0, yaw: 0 };
  for (const c of cars) c.visible = false;
  return {
    step(now, eye) {
      const near = far(prop, eye) < SEE_TABLE;
      for (let i = 0; i < CARS; i++) {
        const c = cars[i];
        c.visible = near;
        if (!near) continue;
        pose(i, now, q);
        c.position.set(prop.x + (q.x - 192) * S, prop.y + TABLE.street + 0.012 + (q.y - RAIL_Y) * S, prop.z + (q.z - 192) * S); c.rotation.y = q.yaw;
      }
    },
    free() { model.traverse(o => o.geometry?.dispose()); },                                    // the three cars share the shapes of the model
  };
}
const at = (mesh, y) => { mesh.position.y = y; return mesh; };

/** Tubes of light in the steel frames, one mesh for all of them; the colour of each carries how bright it is. */
function frames(hub, props, parent) {
  const { app } = hub, { kit } = app.props, { half, high } = FRAME, mat = kit.mat({ color: '#ffffff', glow: true, glowPower: 1.5, own: true }), tube = (w, h, x, y) => { const b = kit.box(w, h, 0.1, mat, undefined, { bevel: 0 }); b.position.set(x, y, 0.16); return b; };
  const shape = kit.join(kit.group(tube(0.1, high, -half - 0.08, high / 2), tube(0.1, high, half + 0.08, high / 2), tube(half * 2 + 0.26, 0.1, 0, high + 0.08)));
  let geometry = null; shape.traverse(o => { geometry ??= o.geometry ?? null; });
  const mesh = new THREE.InstancedMesh(geometry, mat, props.length), base = ['#ff4f7b', '#b06aff', '#38d6c4'].map(c => new THREE.Color(c)), color = new THREE.Color(), door = props[0];
  props.forEach((p, i) => { mesh.setMatrixAt(i, placed(p)); mesh.setColorAt(i, base[i % base.length]); });
  mesh.visible = false; mesh.computeBoundingSphere();
  parent.add(mesh);
  let last = null;
  const spot = [door.x, door.y + 2, door.z];
  return {
    step(now, eye) {
      const d = far(door, eye), quiet = hub.calm() || !hub.flashes();
      mesh.visible = d < SEE_FRAMES;
      if (mesh.visible) { for (let i = 0; i < props.length; i++) mesh.setColorAt(i, color.copy(base[i % base.length]).multiplyScalar(quiet ? STEADY : beatLight(now, i))); mesh.instanceColor.needsUpdate = true; }
      const n = beatNumber(now);
      if (n !== last && last !== null && d < HEAR_DOOR) app.audio.play('hub:beat', { at: spot });
      last = n;
    },
    free() { geometry?.dispose(); mesh.dispose(); mat.dispose(); },
  };
}

export function createRooms(hub) {
  const { app } = hub;
  sound(app);
  hub.whileInCity(() => {
    const parent = new THREE.Group(), eye = app.engine.camera.position, goods = kind => app.props.all('hub:goods').filter(p => p.data.kind === kind);
    parent.name = 'hub:rooms';
    app.engine.scene.add(parent);
    let model = null, light = null, ready = false;
    const off = app.engine.onUpdate(() => {
      if (!ready) {                                        // the props of a world are there one step after its name
        const [stand] = goods('city-table'), steel = goods('beat-frame');
        if (!stand && !steel.length) return;
        ready = true;
        if (stand) model = table(hub, stand, parent);
        if (steel.length) light = frames(hub, steel, parent);
      }
      const now = hub.now();
      model?.step(now, eye); light?.step(now, eye);
    }, ORDER.FX);
    return () => { off?.(); model?.free(); light?.free(); parent.removeFromParent(); };
  });
}
