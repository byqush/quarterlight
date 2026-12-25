// The chutes hang low over the Glass, and the camera only stays out of blocks. So their brass gives way: right in front of the lens, and wherever it would stand between
// the lens and the own figure. With the same fixed pattern of dots as people who stand in the way (client/kernel/camera-fade.js), but piece by piece: the rest of a chute stays whole.
const FAR = 9;                                     // metres from the figure beyond which a lens belongs to somebody else: a telescope, a photographer, a flight

// uFigure: the feet of the own figure and its height, 0 when nobody has to be seen.
// Around the lens the brass is gone, not only thin: a veil of dots over an upright phone hides as much as the brass did. What lies well below the lens stays, or a rider would lose the chute.
// The second part follows the line from the lens through this point of the brass and asks how close it passes the figure farther on. What lies at the feet stays: whoever rides sits in it.
const CLEAR = /* glsl */`
uniform vec4 uFigure;
float hubClear() {
  vec3 way = vWorld - cameraPosition;
  float far = length(way), keep = smoothstep(1.5, 3.4, length(vec3(way.xz, way.y < 0.0 ? way.y * 1.7 : way.y)));
  if (uFigure.w > 0.0) {
    vec3 d = way / max(far, 1e-3), to = uFigure.xyz - cameraPosition;
    float t = dot(to.xz, d.xz) / max(dot(d.xz, d.xz), 1e-3), high = d.y * t - to.y;
    float miss = length(vec2(length(d.xz * t - to.xz), high - clamp(high, 0.3, uFigure.w - 0.2)));
    if (far < t) keep = min(keep, max(smoothstep(0.55, 1.0, miss), 1.0 - smoothstep(0.6, 1.0, vWorld.y - uFigure.y)));
  }
  return keep;
}
`;
const DOTS = 'fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))))';

/** Makes surfaces give way. look() once per frame, after the camera has been placed. */
export function createClear(app) {
  const figure = { value: new app.engine.THREE.Vector4() };
  return {
    teach(material) {
      const from = material.fragmentShader, main = /void\s+main\s*\(\s*\)\s*\{/;
      if (!main.test(from) || !from.includes('vWorld')) throw new Error('the shader of the engine has changed: the chutes cannot give way to the lens');
      material.fragmentShader = from.replace(main, m => `${CLEAR}${m}\n  float keep = hubClear();\n  if (keep < 1.0 && ${DOTS} >= keep) discard;`);
      material.uniforms.uFigure = figure;
      return material;
    },
    look() {
      const { player: p, camera } = app, eye = app.engine.camera.position, mine = camera.mode === 'third' && Math.hypot(eye.x - p.x, eye.y - p.y, eye.z - p.z) < FAR;
      figure.value.set(p.x, p.y, p.z, mine ? p.avatar?.height ?? 1.8 : 0);
    },
  };
}
