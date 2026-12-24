// Lightning: the bolt, the light it throws and the thunder that follows. When and where is decided in shared/storm.js, the same for everybody. Owner: W02.2.
import { rng } from '../../../../shared/rng.js';
import { DRAW } from '../../shared/messages.js';
import { nextStrike } from '../../shared/storm.js';

const SOUND = 340;                          // metres per second
const STAGE = 620;                          // the bolt is drawn this far away, in the size it has at its real distance
const CLOUDS = 1500;                        // metres: where it leaves the clouds
const PARTS = 220;                          // most pieces of one bolt
const SHOWN = 0.75;                         // seconds
const LATE = 400;                           // ms: a strike that is older than this was missed, for example in a hidden tab
const LIGHT = '#bccdff';

const VERT = /* glsl */`
attribute vec3 aFrom, aTo;
attribute vec2 aLook;                       // half the width, brightness; a negative width is the glow in the clouds
varying vec2 vAt;
varying float vPower;
varying float vCloud;
void main() {
  vec3 at = (aFrom + aTo) * 0.5, eye = normalize(cameraPosition - at), along = aTo - aFrom, side = normalize(cross(along, eye));
  float wide = abs(aLook.x);
  vCloud = step(aLook.x, 0.0);
  vec3 p = mix(mix(aFrom, aTo, position.y * 0.5 + 0.5) + normalize(along) * position.y * wide * 0.22, at + along * 0.5 * position.y, vCloud) + side * position.x * wide;
  vAt = position.xy; vPower = aLook.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const FRAG = /* glsl */`
uniform float uPower;
varying vec2 vAt;
varying float vPower;
varying float vCloud;
void main() {
  float x = abs(vAt.x), r = min(dot(vAt, vAt), 1.0);
  vec3 bolt = vec3(5.0, 6.4, 10.0) * smoothstep(0.2, 0.06, x) + vec3(0.42, 0.5, 1.15) * pow(1.0 - x, 3.0);
  vec3 c = mix(bolt, vec3(0.3, 0.34, 0.6) * (1.0 - r) * (1.0 - r) * (1.0 - r), vCloud);
  gl_FragColor = vec4(c * uPower * vPower, 0.0);
}`;

/** Brightness of the bolt over its age in seconds: the strike, and one weaker stroke in the same channel. Two rises in all. */
export const strokes = age => (age < 0 || age > SHOWN ? 0 : Math.exp(-age / 0.075) + (age > 0.17 ? 0.6 * Math.exp(-(age - 0.17) / 0.14) : 0) * (1 - age / SHOWN));

/** Lays the pieces of a bolt into the array: [from xyz, to xyz, half width, brightness] each. eye: where it is seen from. Returns how many. */
export function forge(out, strike, x, y, z) {
  const r = rng(strike.seed), scale = STAGE / strike.distance, cx = x + Math.cos(strike.angle) * STAGE, cz = z + Math.sin(strike.angle) * STAGE;
  const ax = -Math.sin(strike.angle), az = Math.cos(strike.angle);              // sideways, as the viewer sees it
  const high = Math.min(CLOUDS * scale, STAGE * 1.25), foot = -40, steps = 26, wide = 2.6 + 3 * strike.power + Math.min(scale, 2);
  let n = 0;
  const put = (s0, h0, d0, s1, h1, d1, half, light) => {
    if (n >= PARTS) return;
    const o = n++ * 8;
    out[o] = cx + ax * s0 + Math.cos(strike.angle) * d0; out[o + 1] = y + h0; out[o + 2] = cz + az * s0 + Math.sin(strike.angle) * d0;
    out[o + 3] = cx + ax * s1 + Math.cos(strike.angle) * d1; out[o + 4] = y + h1; out[o + 5] = cz + az * s1 + Math.sin(strike.angle) * d1;
    out[o + 6] = half; out[o + 7] = light;
  };
  /** One arm: it wanders, corrects itself a little and lets smaller arms go. */
  function arm(s, h, d, lean, end, count, half, light, depth) {
    const fall = (h - end) / count, rough = fall * 0.75;
    for (let i = 0; i < count; i++) {
      const s1 = s + lean * fall + (r() - 0.5) * 2 * rough, h1 = h - fall * (0.75 + 0.5 * r()), d1 = d + (r() - 0.5) * rough, fade = depth ? 1 - i / count : 1;
      put(s, h, d, s1, h1, d1, half * (0.45 + 0.55 * fade), light * fade);
      if (depth < 2 && i > 1 && r() < (depth ? 0.12 : 0.3)) arm(s1, h1, d1, (r() < 0.5 ? -1 : 1) * (0.5 + 0.9 * r()), h1 - (h1 - end) * (0.2 + 0.35 * r()), 5 + Math.floor(r() * 6), half * 0.5, light * 0.42, depth + 1);
      s = s1; h = h1; d = d1;
      lean += (r() - 0.5) * 0.35 - lean * 0.12;
    }
  }
  const s0 = (r() - 0.5) * high * 0.4;
  for (let i = 0; i < 5; i++) {                                                  // the clouds around it are lit from inside: large soft patches, one over the other
    const glow = 260 + 220 * r(), s = s0 + (i ? (r() - 0.5) * 420 : 0), h = high + (r() - 0.35) * 110;
    put(s, h - glow * 0.42, 0, s, h + glow * 0.42, 0, -glow, (0.25 + 0.3 * r()) * (0.6 + 0.4 * strike.power));
  }
  arm(s0, high, 0, -s0 / high, foot, steps, wide, 0.55 + 0.45 * strike.power, 0);
  return n;
}

export function createLightning(app, a) {
  const { engine } = app, { THREE, camera } = engine;
  const geometry = new THREE.InstancedBufferGeometry(), data = new Float32Array(PARTS * 8), buffer = new THREE.InstancedInterleavedBuffer(data, 8);
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('aFrom', new THREE.InterleavedBufferAttribute(buffer, 3, 0));
  geometry.setAttribute('aTo', new THREE.InterleavedBufferAttribute(buffer, 3, 3));
  geometry.setAttribute('aLook', new THREE.InterleavedBufferAttribute(buffer, 2, 6));
  geometry.instanceCount = 0;
  const power = { value: 0 };
  const material = new THREE.ShaderMaterial({
    name: 'atmos-bolt', vertexShader: VERT, fragmentShader: FRAG, uniforms: { uPower: power }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'atmos-bolt';
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = DRAW.bolt;
  mesh.visible = false;
  const rolling = [];                       // thunder on its way: { at, strike }
  let next = null, age = Infinity;

  function strike(s) {
    engine.flash(LIGHT, 0.22 + 0.75 * s.power, 420);                    // whoever asked for less motion gets a slow, faint glow from it, and no bolt
    rolling.push({ at: s.at + s.distance / SOUND * 1000, strike: s });
    if (a.calm()) return;
    geometry.instanceCount = forge(data, s, camera.position.x, camera.position.y, camera.position.z);
    buffer.needsUpdate = true;
    age = 0;
  }
  function thunder({ angle, distance, power: loud }) {
    const { x, y, z } = camera.position, near = distance < 1000;
    app.audio.play(near ? 'atmos:thunder' : 'atmos:rumble', {
      at: [x + Math.cos(angle) * 1.6, y + 1, z + Math.sin(angle) * 1.6], volume: (near ? 1 - 0.35 * distance / 1000 : 1 - 0.5 * (distance - 1000) / 1600) * (0.8 + 0.2 * loud), rate: near ? 1 : 1.05 - 0.12 * distance / 2600, lane: 'ambience',
    });
  }

  return {
    mesh,
    /** worldId: whose storm it is. awake: false while the storm is only beginning or already over; thunder that is on its way still arrives. */
    frame(dt, worldId, awake) {
      const now = app.net.now();
      if (!next || next.world !== worldId || next.strike.at - now > 21000) next = { world: worldId, strike: nextStrike(worldId, now) };
      if (now >= next.strike.at) {
        const s = next.strike;
        next.strike = nextStrike(worldId, Math.max(now, s.at + 1));
        if (awake && now - s.at < LATE) strike(s);
      }
      for (let i = rolling.length - 1; i >= 0; i--) if (now >= rolling[i].at) { if (now - rolling[i].at < LATE) thunder(rolling[i].strike); rolling.splice(i, 1); }
      age += dt;
      power.value = strokes(age);
      mesh.visible = power.value > 0.004;
    },
  };
}
