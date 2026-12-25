// What nearly every world needs a shader for, although nothing of it is there while the title stands: one tiny thing of each kind. They are never
// drawn. Ordering their programs in the time somebody reads the title and types a name is all they are for, and because they are kept,
// their programs are kept too when the last real thing that used one is gone.
//
// A line is missing here when the last test in engine-programs.test.js names it.
import * as THREE from 'three';
import { makeMaterials } from './avatars-shader.js';
import { teach } from './camera-fade.js';

// Which options of engine.material() come together in props, signs, crowds and goods. many: drawn as instances, dyed: instances with a colour each.
const KINDS = [
  { vertexColors: true }, { map: true }, {}, { map: true, transparent: true }, { transparent: true }, { map: true, vertexColors: true },
  { vertexColors: true, side: THREE.DoubleSide }, { transparent: true, side: THREE.DoubleSide },
  { many: true, vertexColors: true }, { many: true, map: true }, { many: true }, { many: true, map: true, transparent: true }, { many: true, transparent: true },
  { dyed: true }, { dyed: true, vertexColors: true },
];
// What throws a shadow, as three.js draws it into the map: from behind, or both sides of a thing that has two.
const SHADOWS = [{}, { side: THREE.DoubleSide }, { many: true }, { many: true, map: true }, { dyed: true }, { many: true, side: THREE.DoubleSide }];

function corners() {
  const g = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(3 * size), size));
  return g;
}

/** Functions that make one sample each, for engine._later(). engine: app.engine. */
export function samples(engine) {
  const geometry = corners(), map = new THREE.Texture();
  function body(material, { many, dyed }) {
    if (!many && !dyed) return new THREE.Mesh(geometry, material);
    const mesh = new THREE.InstancedMesh(geometry, material, 1);
    if (dyed) mesh.setColorAt(0, new THREE.Color());
    return mesh;
  }
  const skin = () => makeMaterials(THREE, engine.uniforms, new Float32Array(0));
  /** A figure that can thin out in front of the lens: everybody in a world. Its shader takes the longest of all, about a second. */
  function near() { const { surface } = skin(); teach(surface); return body(surface, {}); }
  return [
    () => body(skin().surface, {}), near, () => body(skin().depth, {}),
    () => body(new THREE.MeshBasicMaterial({ map, transparent: true }), {}),                  // pictures on boards and in the studio
    ...KINDS.map(({ many, dyed, map: painted, ...opts }) => () => body(engine.material({ ...opts, map: painted ? map : null }), { many, dyed })),
    ...SHADOWS.map(({ map: painted, side = THREE.BackSide, ...how }) => () => body(new THREE.MeshDepthMaterial({ side, map: painted ? map : null }), how)),
    ...engine._samples,                                                                          // blocks as they are drawn outside of the city
  ];
}
