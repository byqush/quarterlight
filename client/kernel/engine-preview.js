// Small extra 3D views inside panels: a hat on a stand, an avatar in the mirror. They share the renderer, the materials and the tone
// curve of the world, but stand in their own studio light. The picture is copied into an ordinary 2D canvas, transparent around the object.
import * as THREE from 'three';
import { screenMaterial, QL_TONE } from './engine-post.js';

const SMOOTH = 4;                           // samples per pixel: small pictures need clean edges
const EVERY = 1 / 32;                       // seconds between two pictures of one view

const COPY = /* glsl */`
varying vec2 vUv;
uniform sampler2D tInput;
${QL_TONE}
void main() {
  vec4 t = texture2D(tInput, vUv);
  vec3 c = qlEncode(qlTone(t.rgb / max(t.a, 1e-3)));
  gl_FragColor = vec4(c * t.a, t.a);
}`;

export function createPreviews({ renderer, draw, programs, uniforms, report, owner, limit }) {
  const views = [], sized = new WeakMap(), targets = new Map(), copy = screenMaterial({ tInput: { value: null } }, COPY);
  const color = (r, g, b) => new THREE.Color().setRGB(r, g, b);
  const studio = {
    uSunDir: new THREE.Vector3(0.5, 0.62, 0.6).normalize(), uSunColor: color(2.3, 1.95, 1.6), uSkyLight: color(0.62, 0.66, 0.95), uGroundLight: color(0.34, 0.22, 0.28),
    uFogColor: color(0.2, 0.17, 0.3), uFogSun: color(0.5, 0.3, 0.25), uFogDensity: 0, uWet: 0, uNight: 0.4, uShadowParams: new THREE.Vector4(0, 1, 0, 1),
  };
  const world = {};
  draw.order(copy);
  let next = 0, density = globalThis.devicePixelRatio;

  function inStudio(fn) {
    for (const k of Object.keys(studio)) { world[k] = uniforms[k].value; uniforms[k].value = studio[k]; }
    try { fn(); } finally { for (const k of Object.keys(studio)) uniforms[k].value = world[k]; }
  }

  function target(w, h) {
    const key = `${w}x${h}`;
    let t = targets.get(key);
    if (!t) {
      if (targets.size >= 6) { const [old, rt] = targets.entries().next().value; rt.dispose(); targets.delete(old); }
      targets.set(key, t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: SMOOTH, stencilBuffer: false }));
    }
    return t;
  }

  function picture(view, dt) {
    view.update?.(dt);
    const { width: w, height: h } = view, canvas = renderer.domElement, t = target(w, h);
    const color_ = renderer.getClearColor(view.clear), alpha = renderer.getClearAlpha();
    inStudio(() => {
      renderer.setClearColor(0x000000, 0);
      renderer.setRenderTarget(t);
      renderer.clear();
      renderer.render(view.scene, view.camera);
    });
    copy.uniforms.tInput.value = t.texture;
    renderer.setRenderTarget(null);
    renderer.setScissorTest(true);
    renderer.setScissor(0, 0, w, h);
    renderer.setViewport(0, 0, w, h);
    renderer.clear();
    draw(copy, null);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, canvas.width, canvas.height);
    renderer.setClearColor(color_, alpha);
    view.pen.clearRect(0, 0, w, h);
    view.pen.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h);
  }

  /** The pixels of a view: as many as the screen shows, but it is drawn on the main canvas first and has to find room there. */
  function fit(view) {
    const screen = renderer.domElement, k = Math.min(globalThis.devicePixelRatio || 1, 2, screen.width / view.wide, screen.height / view.high);
    view.canvas.width = view.width = Math.max(1, Math.floor(view.wide * k));
    view.canvas.height = view.height = Math.max(1, Math.floor(view.high * k));
    view.wait = EVERY;
    view.drawn = false;                                                    // it is empty now
  }

  return {
    /** Draws what is due, before the world is drawn over it. The first picture is always made, as soon as its shaders are ready, further ones only while the canvas can be seen. */
    render(dt) {
      if (globalThis.devicePixelRatio !== density) { density = globalThis.devicePixelRatio; for (const v of views) fit(v); }        // the window was dragged to another screen
      let n = Math.min(views.length, limit());
      for (const v of views) v.wait += dt;
      for (let i = 0; i < views.length && n > 0; i++) {
        const view = views[(next + i) % views.length];
        if (view.wait < EVERY || (view.drawn ? !view.canvas.checkVisibility() : !view.built())) continue;
        n--;
        next = (views.indexOf(view) + 1) % views.length;
        const step = Math.min(view.wait, 0.1);
        view.wait = 0;
        try { picture(view, step); view.drawn = true; } catch (err) {
          report(view.owner, err, 'preview');
          view.stop();
        }
      }
    },

    add({ width, height, build, canvas = document.createElement('canvas') }) {
      // The size on the page is ours to set as long as nobody else has: a panel that shows a new view on its old canvas gets the new size.
      const { style } = canvas, before = sized.get(canvas);
      if (!style.width || style.width === before?.w) style.width = `${width}px`;
      if (!style.height || style.height === before?.h) style.height = `${height}px`;
      sized.set(canvas, { w: style.width === `${width}px` ? style.width : null, h: style.height === `${height}px` ? style.height : null });
      const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, width / height, 0.05, 100);
      camera.position.set(1.7, 1.7, 4.2);
      camera.lookAt(0, 0.9, 0);
      const key = new THREE.DirectionalLight(0xffe2c4, 3);
      key.position.copy(studio.uSunDir);
      // The lights are a part of every shader. With a sun that could throw shadows, but never does, the studio has the same as the world, and nothing is built twice.
      key.castShadow = true;
      key.shadow.autoUpdate = false;
      scene.add(key, new THREE.HemisphereLight(0xc4ccff, 0x6a4a58, 2.2));
      const view = { wide: width, high: height, width: 1, height: 1, scene, camera, canvas, pen: canvas.getContext('2d'), wait: EVERY, drawn: false, owner: owner(), update: null, built: null, clear: new THREE.Color(), stop: null };
      fit(view);
      view.stop = () => { const i = views.indexOf(view); if (i >= 0) views.splice(i, 1); };
      view.update = build(scene, camera) ?? null;
      camera.updateProjectionMatrix();
      view.built = programs.order(scene, scene, camera);
      views.push(view);
      return { canvas, stop: view.stop };
    },
  };
}
