// Things that show writing made of light or ink: one mesh and one small texture per kind, however many of them hang in the city.
// The texture holds one dot per lamp. Near by the shader draws every lamp round, far away it takes the average, so it is sharp at arm's length and calm in the distance.

/** What a face is made of. */
export const KIND = { SOLID: 0, LAMPS: 1, SHINE: 2, PAPER: 3, BULBS: 4 };

const VERT = /* glsl */`
attribute vec3 aPix, aTint;
varying vec3 vWorld, vTurned, vPix, vTint;
void main() {
  vWorld = position; vTurned = normal; vPix = aPix; vTint = aTint;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;

const FRAG = /* glsl */`
varying vec3 vWorld, vTurned, vPix, vTint;
uniform sampler2D map;
uniform vec2 uGrid;                  // size of the texture in lamps
uniform float uTime, uChase, uShift, uTotal, uRow;
uniform vec3 uSunDir, uSunColor, uSkyLight, uGroundLight, uFogColor, uFogSun;
uniform float uFogDensity, uFogHeight;

vec3 daylight(vec3 n) { return mix(uGroundLight, uSkyLight, n.y * 0.5 + 0.5) * 0.85 + uSunColor * max(dot(n, uSunDir), 0.0) * 0.45; }

/** The haze of the kernel, see qlFog in client/kernel/engine-glsl.js. */
vec3 haze(vec3 c) {
  vec3 ray = vWorld - cameraPosition;
  float dist = length(ray), y = max((max(vWorld.y, 0.0) + max(cameraPosition.y, 0.0)) * 0.5 - uFogHeight, 0.0);
  float amount = 1.0 - exp(-pow(dist * uFogDensity * exp(-y * 0.028), 1.35)), toSun = pow(max(dot(ray / max(dist, 0.001), uSunDir), 0.0), 3.5);
  return mix(c, mix(uFogColor, uFogSun, toSun), clamp(amount, 0.0, 1.0));
}

vec3 lamps(vec2 p) {
  vec2 w = fwidth(p), id = floor(p), f = p - id - 0.5;
  float px = max(w.x, w.y);
  vec3 near = texelFetch(map, ivec2(id), 0).rgb, far = texture2D(map, p / uGrid).rgb;
  float lamp = 1.0 - smoothstep(0.36 - px * 0.5, 0.46 + px * 0.5, length(f));
  vec3 c = mix(near * lamp * 1.7, far * 1.12, smoothstep(0.4, 1.0, px));
  return c + vec3(0.0045, 0.0045, 0.008) * (1.0 + lamp);
}

/** A row of large bulbs; every third one rests, and the resting ones wander. */
vec3 bulbs(vec2 p) {
  float px = max(fwidth(p.x), fwidth(p.y)), id = floor(p.x), rests = step(mod(id + floor(uTime * uChase), 3.0), 0.5);
  float lamp = 1.0 - smoothstep(0.3 - px * 0.5, 0.42 + px * 0.5, length(fract(p) - 0.5));
  return vTint * mix(lamp * mix(1.9, 0.35, rests), 0.55, smoothstep(0.5, 1.4, px));
}

/** Printed paper that runs from one reel to the other. x: dots along the strip, y: 0 at the upper edge, 1 at the lower one. */
vec3 paper(vec2 p, vec3 light) {
  float s = mod(p.x + uShift, uTotal), row = floor(s / uGrid.x);
  vec2 way = vec2(1.0 / uGrid.x, uRow / uGrid.y), uv = vec2(s - row * uGrid.x, (row + p.y) * uRow) / uGrid;
  float ink = textureGrad(map, uv, dFdx(p) * way, dFdy(p) * way).r;
  float w = fwidth(p.x), side = min(p.y, 1.0 - p.y) * uRow;
  float hole = 1.0 - smoothstep(1.0, 1.9, length(vec2((fract((p.x + uShift) / 8.0) - 0.5) * 8.0, side - 3.0)));
  vec3 c = vec3(0.80, 0.70, 0.53) * (light * 0.85 + vec3(0.46, 0.37, 0.24));
  c = mix(c, vec3(0.035, 0.03, 0.05), ink);
  return mix(c, vec3(0.05, 0.04, 0.06), hole * (1.0 - smoothstep(1.0, 3.0, w)) * 0.85);
}

void main() {
  vec3 n = normalize(vTurned), c;
  if (vPix.z < 0.5) c = vTint * daylight(n);
  else if (vPix.z < 1.5) c = lamps(vPix.xy);
  else if (vPix.z < 2.5) c = vTint;
  else if (vPix.z < 3.5) c = paper(vPix.xy, daylight(n));
  else c = bulbs(vPix.xy);
  gl_FragColor = vec4(haze(c), 1.0);
}`;

/** Collects faces of many things in world coordinates. */
export class Shapes {
  constructor(THREE) { this.THREE = THREE; this.position = []; this.normal = []; this.pix = []; this.tint = []; this.index = []; this.colors = new Map(); }

  /** From now on everything is measured in the space of this prop. */
  at(prop) {
    this.cos = Math.cos(prop.yaw); this.sin = Math.sin(prop.yaw); this.k = prop.scale || 1; this.o = prop;
    return this;
  }
  color(hex) { let c = this.colors.get(hex); if (!c) this.colors.set(hex, c = new this.THREE.Color(hex)); return c; }

  /** Four corners against the clock, seen from the front, from the lower left one. pix: what each of them shows. */
  quad(corners, kind, { color = '#ffffff', power = 1, pix = null } = {}) {
    const first = this.position.length / 3, { cos, sin, k, o } = this, c = this.color(color), out = corners.map(([x, y, z]) => [o.x + (x * cos + z * sin) * k, o.y + y * k, o.z + (z * cos - x * sin) * k]);
    const [a, b, , d] = out, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    out.forEach((p, i) => {
      this.position.push(...p);
      this.normal.push(n[0] / l, n[1] / l, n[2] / l);
      this.pix.push(pix ? pix[i][0] : 0, pix ? pix[i][1] : 0, kind);
      this.tint.push(c.r * power, c.g * power, c.b * power);
    });
    this.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  /** A face that looks towards +Z: its lower left corner, its size, and the part of the texture it shows as [left, top, width, height]. */
  face(x, y, z, w, h, kind, [px, py, pw, ph], look) {
    this.quad([[x, y, z], [x + w, y, z], [x + w, y + h, z], [x, y + h, z]], kind, { ...look, pix: [[px, py + ph], [px + pw, py + ph], [px + pw, py], [px, py]] });
  }
  box([x0, y0, z0], [x1, y1, z1], color, { kind = KIND.SOLID, power = 1 } = {}) {
    const look = { color, power }, q = (...corners) => this.quad(corners, kind, look);
    q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]); q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]); q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
  }
  /** A frame around a face: four bars, no back. */
  frame(x0, y0, x1, y1, z0, z1, t, color, more) {
    this.box([x0 - t, y0 - t, z0], [x1 + t, y0, z1], color, more); this.box([x0 - t, y1, z0], [x1 + t, y1 + t, z1], color, more);
    this.box([x0 - t, y0, z0], [x0, y1, z1], color, more); this.box([x1, y0, z0], [x1 + t, y1, z1], color, more);
  }
  /** A drum that lies along z: a reel, seen from both sides. */
  drum(x, y, z0, z1, r, color, seg = 14) {
    const at = i => { const a = i / seg * Math.PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; };
    for (let i = 0; i < seg; i++) {
      const [ax, ay] = at(i), [bx, by] = at(i + 1);
      this.quad([[ax, ay, z1], [bx, by, z1], [bx, by, z0], [ax, ay, z0]].reverse(), KIND.SOLID, { color });
      this.quad([[x, y, z1], [ax, ay, z1], [bx, by, z1], [bx, by, z1]], KIND.SOLID, { color, power: 0.9 });
      this.quad([[x, y, z0], [bx, by, z0], [ax, ay, z0], [ax, ay, z0]], KIND.SOLID, { color, power: 0.9 });
    }
  }
  geometry() {
    const { THREE } = this, g = new THREE.BufferGeometry(), set = (name, list) => g.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
    set('position', this.position); set('normal', this.normal); set('aPix', this.pix); set('aTint', this.tint);
    g.setIndex(this.index);
    g.computeBoundingSphere();
    return g;
  }
}

/** A canvas with one dot per lamp, and the mesh that shows it. The texture goes to the graphics card when paint() says that something changed, and never otherwise. */
export function createBoard(app, { name, width, height }) {
  const { engine } = app, { THREE } = engine, canvas = document.createElement('canvas'), pen = canvas.getContext('2d', { willReadFrequently: true });
  canvas.width = width; canvas.height = height;
  pen.fillStyle = '#000'; pen.fillRect(0, 0, width, height);
  const map = new THREE.CanvasTexture(canvas), shared = Object.fromEntries(['uTime', 'uSunDir', 'uSunColor', 'uSkyLight', 'uGroundLight', 'uFogColor', 'uFogSun', 'uFogDensity', 'uFogHeight'].map(key => [key, engine.uniforms[key]]));
  Object.assign(map, { flipY: false, colorSpace: THREE.SRGBColorSpace, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4 });
  const u = { ...shared, map: { value: map }, uGrid: { value: new THREE.Vector2(width, height) }, uChase: { value: 1.5 }, uShift: { value: 0 }, uTotal: { value: width }, uRow: { value: 32 } };
  const material = new THREE.ShaderMaterial({ name: `hub-${name}`, uniforms: u, vertexShader: VERT, fragmentShader: FRAG });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.name = `hub.${name}`; mesh.castShadow = mesh.receiveShadow = false; mesh.matrixAutoUpdate = false; mesh.visible = false;
  engine.scene.add(mesh);
  return {
    canvas, pen, uniforms: u, mesh, uploads: 0,
    shape(shapes) {
      mesh.geometry.dispose();
      mesh.geometry = shapes.geometry();
      mesh.visible = shapes.index.length > 0;
    },
    painted() { map.needsUpdate = true; this.uploads++; },
    dispose() { mesh.removeFromParent(); mesh.geometry.dispose(); material.dispose(); map.dispose(); },
  };
}
