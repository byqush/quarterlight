// One sun shadow map around the camera. three.js draws it (so castShadow and customDepthMaterial work as everywhere),
// this file decides where it looks, how big it is and how often it is worth drawing again.
import * as THREE from 'three';

const DEPTH = 380;                    // metres between the nearest and the farthest caster
const BEHIND = 150;                   // how far towards the sun casters are collected

export function createShadow({ renderer, scene, uniforms }) {
  // Ordinary three.js materials are lit by these two; everything of Quarterlight reads the uniforms instead.
  const sun = new THREE.DirectionalLight(0xffffff, 1), sky = new THREE.HemisphereLight(0xffffff, 0x000000, 1);
  sun.name = 'sun';
  sky.name = 'sky-light';
  scene.add(sun, sun.target, sky);

  renderer.shadowMap.type = THREE.PCFShadowMap;         // a depth texture that compares in hardware, as engine-glsl.js expects
  renderer.shadowMap.enabled = true;
  const shadow = sun.shadow, cam = shadow.camera;
  shadow.autoUpdate = false;

  let size = 0, range = 0, every = 1, since = 0, wanted = true;
  const right = new THREE.Vector3(), up = new THREE.Vector3(), dir = new THREE.Vector3(), centre = new THREE.Vector3(), ahead = new THREE.Vector3();
  const drawn = new THREE.Vector3(1e9, 0, 0);

  function setup(newSize, newRange, newEvery) {
    every = newEvery;
    if (newSize === size && newRange === range) return;
    size = newSize;
    range = newRange;
    if (shadow.map) { shadow.map.depthTexture?.dispose(); shadow.map.dispose(); shadow.map = null; }      // three.js makes a new one
    uniforms.uShadowMap.value = null;
    sun.castShadow = size > 0;
    if (!size) return;
    shadow.mapSize.set(size, size);
    cam.left = cam.bottom = -range;
    cam.right = cam.top = range;
    cam.near = 0.5;
    cam.far = DEPTH;
    cam.updateProjectionMatrix();
    uniforms.uShadowMatrix.value = shadow.matrix;
    wanted = true;
  }

  return {
    setup,
    /** Draw it again with the next frame, for example after the ground has changed. */
    touch() { wanted = true; },

    update(camera, light) {
      sun.color.copy(uniforms.uSunColor.value);
      sky.color.copy(uniforms.uSkyLight.value);
      sky.groundColor.copy(uniforms.uGroundLight.value);
      sun.intensity = sky.intensity = Math.PI;            // three.js divides by pi, our own light does not
      dir.copy(uniforms.uSunDir.value);
      uniforms.uShadowMap.value = shadow.map?.depthTexture ?? null;
      uniforms.uShadowParams.value.x = uniforms.uShadowMap.value ? 1 : 0;      // the very first picture has none yet
      if (!size || light < 0.02) {
        uniforms.uShadowParams.value.x = 0;
        sun.position.copy(dir);
        sun.target.position.set(0, 0, 0);
        shadow.needsUpdate = false;
        return;
      }
      camera.getWorldDirection(ahead);
      ahead.y = 0;
      centre.copy(camera.position).addScaledVector(ahead.normalize(), range * 0.45);

      const jumped = drawn.distanceToSquared(centre) > (range * 0.12) ** 2;
      if (++since < every && !wanted && !jumped) return;
      since = 0;
      wanted = false;
      drawn.copy(centre);

      // Move in whole texels of the map, seen from the sun, or the edges of every shadow would crawl while walking.
      right.set(0, 1, 0).cross(dir).normalize();
      up.copy(dir).cross(right);
      const texel = range * 2 / size;
      const x = Math.round(centre.dot(right) / texel) * texel, y = Math.round(centre.dot(up) / texel) * texel, z = Math.round(centre.dot(dir));
      sun.target.position.set(0, 0, 0).addScaledVector(right, x).addScaledVector(up, y).addScaledVector(dir, z - 1);
      sun.position.copy(sun.target.position).addScaledVector(dir, BEHIND + 1);
      uniforms.uShadowParams.value.set(uniforms.uShadowParams.value.x, 1 / size, (0.035 + texel * 0.9) / DEPTH, range * 1.2);
      shadow.needsUpdate = true;
    },
  };
}
