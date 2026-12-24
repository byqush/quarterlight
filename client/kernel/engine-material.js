// The one material for props, characters and vehicles, and the block light they stand in.
import * as THREE from 'three';
import { QL_UNIFORMS, QL_FUNCS } from './engine-glsl.js';

const VERT = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
varying vec3 vWorld;
varying vec3 vNormal3;
varying vec4 vLight;
uniform vec4 uLight;
#ifdef USE_MAP
  varying vec2 vMapUv;
  uniform mat3 uMapMatrix;
#endif
#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR )
  varying vec4 vTint;
#endif
#ifdef USE_INSTANCING
  attribute vec4 instanceLight;
#endif
void main() {
  vec3 transformed = position, objectNormal = normal;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  mat4 world = modelMatrix;
  vLight = uLight;
  #ifdef USE_INSTANCING
    world = modelMatrix * instanceMatrix;
    vLight = instanceLight;
  #endif
  vec4 at = world * vec4(transformed, 1.0);
  mat3 turn = mat3(world);
  objectNormal /= vec3(dot(turn[0], turn[0]), dot(turn[1], turn[1]), dot(turn[2], turn[2]));   // right for stretched objects too
  vNormal3 = turn * objectNormal;
  vWorld = at.xyz;
  #ifdef USE_MAP
    vMapUv = (uMapMatrix * vec3(uv, 1.0)).xy;
  #endif
  #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR )
    vTint = vec4(1.0);
    #if defined( USE_COLOR_ALPHA )
      vTint *= color;
    #elif defined( USE_COLOR )
      vTint.rgb *= color;
    #endif
    #ifdef USE_INSTANCING_COLOR
      vTint.rgb *= instanceColor;
    #endif
  #endif
  gl_Position = projectionMatrix * viewMatrix * at;
}`;

const FRAG = /* glsl */`
${QL_UNIFORMS}
${QL_FUNCS}
varying vec3 vWorld;
varying vec3 vNormal3;
varying vec4 vLight;
uniform vec3 uColor, uGlow;
uniform float uRough, uMetal, uOpacity, uRim, uCut, uReach;
#ifdef USE_MAP
  varying vec2 vMapUv;
  uniform sampler2D map;
#endif
#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR )
  varying vec4 vTint;
#endif
void main() {
  vec4 base = vec4(uColor, uOpacity);
  vec3 glow = uGlow;
  #ifdef USE_MAP
    vec4 texel = texture2D(map, vMapUv);
    base *= texel;
    glow *= texel.rgb;
  #endif
  #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR )
    base *= vTint;
    glow *= vTint.rgb;
  #endif
  if (base.a < uCut) discard;
  // Things end where the fine world ends. Over the last metres ever more of their dots are left out, so that nothing vanishes at once.
  float beyond = distance(cameraPosition, vWorld) - uReach + 14.0;
  if (beyond > 0.0 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) * 14.0 < beyond) discard;
  #ifdef FLAT_SHADED
    vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  #else
    vec3 n = normalize(vNormal3);
    #ifdef DOUBLE_SIDED
      if (!gl_FrontFacing) n = -n;
    #endif
  #endif
  vec3 v = normalize(cameraPosition - vWorld);
  vec3 c = qlLight(base.rgb, n, v, vWorld, cameraPosition, vLight.rgb, vLight.a, 1.0, uRough, uMetal);
  float edge = 1.0 - max(dot(n, v), 0.0);
  c += uRim * edge * edge * edge * (uSkyLight * vLight.a * 0.9 + vLight.rgb * vLight.rgb * 1.6 + uSunColor * 0.12) * (base.rgb * 0.6 + 0.4);
  c += glow;
  gl_FragColor = vec4(qlFog(c, vWorld, cameraPosition), base.a);
}`;

const WHITE = 0xffffff;
const DARK = [0, 0, 0, 1];                                 // no lamp near, open sky
const NO_LAMP = new THREE.Vector4(...DARK);
let drawn = null;                                          // the last material of this kind that was drawn

/**
 * Lit like the voxels. Every option can be changed later as a property: color, glow (colours), glowPower, rough, metal, opacity, rim, map.
 * glow is light the surface sends out itself: a colour, or true for its own colour; with a map only the bright parts of the map shine.
 */
export class QLMaterial extends THREE.ShaderMaterial {
  constructor(shared, opts = {}) {
    const { color = WHITE, map = null, rough = 0.75, metal = 0, glow = null, glowPower = 1, opacity = 1, vertexColors = false, side = THREE.FrontSide, rim = 0.25, flatShading = false, alphaTest = 0, transparent, name } = opts;
    super({ vertexShader: VERT, fragmentShader: FRAG, vertexColors, side, name: name ?? 'ql', transparent: transparent ?? opacity < 1 });
    this.flatShading = flatShading;
    this.isQL = true;
    this.relit = false;
    this.shared = shared;
    this.uniforms = {
      ...shared,
      uLight: { value: new THREE.Vector4(...DARK) }, uColor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() },
      uRough: { value: rough }, uMetal: { value: metal }, uOpacity: { value: 1 }, uRim: { value: rim }, uCut: { value: alphaTest }, uReach: { value: 1e9 },
      map: { value: null }, uMapMatrix: { value: new THREE.Matrix3() },
    };
    this.defaultAttributeValues.instanceLight = DARK;
    this.color = watched(new THREE.Color(color), () => this.mixGlow());
    this.uniforms.uColor.value = this.color;
    this.ownGlow = glow === true;
    this.glow = watched(new THREE.Color(glow === true || !glow ? 0 : glow), () => this.mixGlow());
    this._glowPower = glowPower;
    this.map = map;
    this.opacity = opacity;
    this.mixGlow();
  }
  mixGlow() {
    const from = this.ownGlow ? this.color : this.glow, g = this.uniforms.uGlow.value, k = this._glowPower * 1.9;
    if (from) g.setRGB(from.r * k, from.g * k, from.b * k);
  }
  get glowPower() { return this._glowPower; }
  set glowPower(v) { this._glowPower = v; this.mixGlow(); }
  get rough() { return this.uniforms.uRough.value; }
  set rough(v) { this.uniforms.uRough.value = v; }
  get metal() { return this.uniforms.uMetal.value; }
  set metal(v) { this.uniforms.uMetal.value = v; }
  get rim() { return this.uniforms.uRim.value; }
  set rim(v) { this.uniforms.uRim.value = v; }
  get map() { return this.uniforms?.map.value ?? null; }
  set map(t) {
    if (!this.uniforms) return;
    if (!!t !== !!this.uniforms.map.value) this.needsUpdate = true;
    this.uniforms.map.value = t;
    if (t) this.uniforms.uMapMatrix.value = t.matrix;
  }
  /**
   * Called by three.js before every draw, after the object has said which light it stands in. Changing from one material to another sends all
   * values to the graphics card anyway, so only the second object in a row with the same material has to ask for it.
   */
  onBeforeRender() {
    const t = this.map;
    if (t?.matrixAutoUpdate) t.updateMatrix();
    if (this.relit && drawn === this) this.uniformsNeedUpdate = true;
    this.relit = false;
    drawn = this;
  }
  /** Puts an object into its light. */
  light(v) {
    const now = this.uniforms.uLight.value;
    if (now.x === v.x && now.y === v.y && now.z === v.z && now.w === v.w) return;
    now.copy(v);
    this.relit = true;
  }
  clone() {
    const m = new QLMaterial(this.shared, {
      color: this.color, map: this.map, rough: this.rough, metal: this.metal, glow: this.ownGlow ? true : this.glow, glowPower: this.glowPower, opacity: this.opacity,
      vertexColors: this.vertexColors, side: this.side, rim: this.rim, flatShading: this.flatShading, alphaTest: this.uniforms.uCut.value, transparent: this.transparent, name: this.name,
    });
    m.depthWrite = this.depthWrite;
    m.blending = this.blending;
    return m;
  }
}

// Material's own constructor assigns opacity before the uniforms exist, so the accessor lives on the prototype and tolerates that.
Object.defineProperty(QLMaterial.prototype, 'opacity', {
  configurable: true,
  get() { return this.uniforms?.uOpacity?.value ?? 1; },
  set(v) {
    const u = this.uniforms?.uOpacity;
    if (!u) return;
    u.value = v;
    if (v < 1 && !this.transparent) { this.transparent = true; this.needsUpdate = true; }
  },
});

/** Colours tell their material when somebody sets them, so mat.glow.set('#f00') simply works. */
function watched(color, changed) {
  for (const name of ['set', 'setHex', 'setRGB', 'setHSL', 'setStyle', 'copy', 'lerp', 'lerpColors', 'multiplyScalar', 'fromArray']) {
    const base = color[name];
    color[name] = function (...args) { base.apply(this, args); changed(); return this; };
  }
  return color;
}

/** Tints objects by the coloured block light where they stand. Work happens only for what is drawn, so nothing has to be unregistered. */
export function createLit({ scene, sample, clock }) {
  const at = new THREE.Vector3(), matrix = new THREE.Matrix4();

  function read(out, x, y, z) {
    const l = sample(x, y, z);
    if (l) { out[0] = l[0]; out[1] = l[1]; out[2] = l[2]; out[3] = l[3]; } else { out[0] = out[1] = out[2] = 0; out[3] = 1; }
  }

  /** The light an object has now, moving softly towards what was measured last. */
  function follow(entry) {
    const now = clock();
    if (entry.seen === now) return entry.value;
    const dt = Math.min(now - entry.seen, 1);
    entry.seen = now;
    if (now >= entry.next) {
      entry.next = now + entry.every * (0.85 + Math.random() * 0.3);        // spread over the frames
      at.setFromMatrixPosition(entry.object.matrixWorld);
      read(entry.goal, at.x, at.y + 0.7, at.z);
    }
    const v = entry.value, g = entry.goal, k = entry.fresh ? 1 : 1 - Math.exp(-dt * 9);
    entry.fresh = false;
    v.set(v.x + (g[0] - v.x) * k, v.y + (g[1] - v.y) * k, v.z + (g[2] - v.z) * k, v.w + (g[3] - v.w) * k);
    return v;
  }

  function hook(mesh, entry) {
    if (mesh.userData.qlLit) { mesh.userData.qlLit.entry = entry; return; }
    const link = mesh.userData.qlLit = { entry }, before = mesh.onBeforeRender;
    Object.defineProperty(mesh.userData, 'qlLit', { enumerable: false });    // toJSON and clone leave it out
    mesh.onBeforeRender = function (renderer, inScene, camera, geometry, material, group) {
      before.call(this, renderer, inScene, camera, geometry, material, group);
      const light = inScene === scene ? follow(link.entry) : NO_LAMP;
      if (material.isQL) { material.light(light); return; }
      const u = material.uniforms?.uLight;
      if (!u) return;
      u.value.copy(light);
      material.uniformsNeedUpdate = true;
    };
  }

  /** Instanced meshes get one light per instance, measured a few at a time. */
  function hookInstances(mesh, every) {
    if (mesh.userData.qlLit) { mesh.userData.qlLit.every = every; mesh.userData.qlLit.left = mesh.count; return; }
    const total = mesh.instanceMatrix.count, light = new THREE.InstancedBufferAttribute(new Float32Array(total * 4), 4), out = [0, 0, 0, 1];
    for (let i = 0; i < total; i++) light.array[i * 4 + 3] = 1;
    light.setUsage(THREE.DynamicDrawUsage);
    if (mesh.geometry.attributes.instanceLight) mesh.geometry = shallow(mesh.geometry);   // the geometry already serves another instanced mesh
    mesh.geometry.setAttribute('instanceLight', light);
    const state = mesh.userData.qlLit = { every, left: mesh.count, next: 0, cursor: 0, seen: -1 }, before = mesh.onBeforeRender;
    Object.defineProperty(mesh.userData, 'qlLit', { enumerable: false });
    const measure = max => {
      const n = Math.min(max, state.left, mesh.count);
      if (n <= 0) return;
      for (let k = 0; k < n; k++) {
        const i = state.cursor = (state.cursor + 1) % mesh.count;
        mesh.getMatrixAt(i, matrix);
        matrix.premultiply(mesh.matrixWorld);
        at.setFromMatrixPosition(matrix);
        read(out, at.x, at.y + 0.7, at.z);
        light.array.set(out, i * 4);
      }
      state.left -= n;
      light.needsUpdate = true;
    };
    mesh.onBeforeRender = function (renderer, inScene, camera, geometry, material, group) {
      before.call(this, renderer, inScene, camera, geometry, material, group);
      const now = clock();
      if (inScene !== scene || state.seen === now) return;
      state.seen = now;
      if (now >= state.next) { state.next = now + state.every; state.left = mesh.count; }
      measure(48);                                       // the buffer travels to the graphics chip with the next frame
    };
    measure(512);
  }

  return function lit(object, { every = 200 } = {}) {
    const entry = { object, every: every / 1000, value: NO_LAMP.clone(), goal: [0, 0, 0, 1], next: 0, seen: -1, fresh: true };
    object.traverse(o => {
      if (!o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      if (mats.some(m => !m.transparent)) o.castShadow = true;
      if (o.isInstancedMesh) hookInstances(o, every / 1000); else hook(o, entry);
    });
  };
}

function shallow(geometry) {
  const g = new THREE.BufferGeometry();
  g.index = geometry.index;
  Object.assign(g.attributes, geometry.attributes);
  g.groups = geometry.groups;
  g.boundingBox = geometry.boundingBox;
  g.boundingSphere = geometry.boundingSphere;
  return g;
}

/** Frees geometry, materials and their textures. Things marked userData.shared = true belong to somebody else and stay. */
export function disposeTree(object) {
  if (!object) return;
  object.removeFromParent?.();
  const seen = new Set();
  const free = thing => {
    if (!thing || seen.has(thing) || thing.userData?.shared) return;
    seen.add(thing);
    thing.dispose?.();
  };
  const visit = o => {
    free(o.geometry);
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m || m.userData?.shared) continue;
      if (m.map) free(m.map);
      free(m);
    }
    if (o.customDepthMaterial) free(o.customDepthMaterial);
    if (o.isInstancedMesh || o.isSkinnedMesh) { o.skeleton?.dispose?.(); if (o.isInstancedMesh) o.dispose(); }
  };
  if (object.isObject3D) object.traverse(visit); else free(object);
}
