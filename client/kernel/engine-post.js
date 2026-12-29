// From the scene to the canvas: ordered passes over a half-float picture, bloom, one tone curve, one edge filter.
import * as THREE from 'three';

/** Orders of the built-in passes. A pass of a module with a lower order runs before them. */
export const PASS = { BLOOM: 100, TONE: 200, EDGE: 300 };

const FULL_VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// Straight up to 0.35, then a soft shoulder: chosen colours look as chosen, and lamps roll off instead of clipping.
// A part of the curve works per channel (natural), the larger part keeps the hue (neon stays neon), and only very bright cores turn white.
export const QL_TONE = /* glsl */`
vec3 qlCurve(vec3 x) { const float a = 0.35; return mix(x, a + (1.0 - a) * (1.0 - exp(-(x - a) / (1.0 - a))), step(a, x)); }
vec3 qlTone(vec3 c) {
  c = max(c, 0.0);
  float peak = max(max(c.r, c.g), max(c.b, 1e-4));
  vec3 kept = c / peak * qlCurve(vec3(peak)).r;
  kept = mix(kept, vec3(qlCurve(vec3(peak)).r), smoothstep(2.5, 16.0, peak) * 0.6);
  return mix(qlCurve(c), kept, 0.72);
}
vec3 qlEncode(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.0031308), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
`;

const BRIGHT = /* glsl */`
varying vec2 vUv;
uniform sampler2D tInput;
uniform vec2 uTexel;
vec3 take(vec2 o, inout float sum) {
  vec3 c = min(texture2D(tInput, vUv + o * uTexel).rgb, 24.0);
  float w = 1.0 / (1.0 + max(max(c.r, c.g), c.b));            // calms single glittering pixels
  sum += w;
  return c * w;
}
void main() {
  float sum = 0.0;
  vec3 c = take(vec2(-1.0, -1.0), sum) + take(vec2(1.0, -1.0), sum) + take(vec2(-1.0, 1.0), sum) + take(vec2(1.0, 1.0), sum);
  c /= sum;
  float peak = max(max(c.r, c.g), c.b), soft = clamp(peak - 0.6, 0.0, 0.9);
  gl_FragColor = vec4(c * max(soft * soft / 1.8, peak - 1.05) / max(peak, 1e-4), 1.0);
}`;

const DOWN = /* glsl */`
varying vec2 vUv;
uniform sampler2D tInput;
uniform vec2 uTexel;
void main() {
  vec3 c = texture2D(tInput, vUv).rgb * 4.0;
  c += texture2D(tInput, vUv - uTexel).rgb + texture2D(tInput, vUv + uTexel).rgb;
  c += texture2D(tInput, vUv + vec2(uTexel.x, -uTexel.y)).rgb + texture2D(tInput, vUv + vec2(-uTexel.x, uTexel.y)).rgb;
  gl_FragColor = vec4(c * 0.125, 1.0);
}`;

const UP = /* glsl */`
varying vec2 vUv;
uniform sampler2D tInput;
uniform vec2 uTexel;
uniform float uGain;
void main() {
  vec2 h = uTexel;
  vec3 c = texture2D(tInput, vUv + vec2(-2.0 * h.x, 0.0)).rgb + texture2D(tInput, vUv + vec2(2.0 * h.x, 0.0)).rgb;
  c += texture2D(tInput, vUv + vec2(0.0, 2.0 * h.y)).rgb + texture2D(tInput, vUv + vec2(0.0, -2.0 * h.y)).rgb;
  c += 2.0 * (texture2D(tInput, vUv + vec2(-h.x, h.y)).rgb + texture2D(tInput, vUv + h).rgb + texture2D(tInput, vUv + vec2(h.x, -h.y)).rgb + texture2D(tInput, vUv - h).rgb);
  gl_FragColor = vec4(c / 12.0 * uGain, 1.0);
}`;

const TONE = /* glsl */`
varying vec2 vUv;
uniform sampler2D tInput, tBloom, uNoise;
uniform float uBloom, uExposure, uDusk, uFrame, uAspect;
${QL_TONE}
void main() {
  vec3 c = texture2D(tInput, vUv).rgb;
  c += texture2D(tBloom, vUv).rgb * uBloom / (1.0 + 0.9 * max(max(max(c.r, c.g), c.b) - 1.0, 0.0));     // the halo lies around a lamp: on the lamp itself it would wipe out its shape
  c = qlEncode(qlTone(c * uExposure));
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, 1.07);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.16);
  c += (vec3(0.012, -0.002, 0.022) * (1.0 - l) * (1.0 - l) + vec3(0.022, 0.006, -0.024) * l) * uDusk;     // violet shadows, warm lights
  vec2 p = (vUv - 0.5) * vec2(mix(1.0, uAspect, 0.35), 1.0);
  c *= 1.0 - 0.27 * smoothstep(0.32, 0.92, length(p));
  vec2 n = vec2(texture2D(uNoise, gl_FragCoord.xy / 256.0 + uFrame * vec2(0.371, 0.713)).a, texture2D(uNoise, gl_FragCoord.yx / 256.0 + uFrame * vec2(0.547, 0.239) + 0.41).a);
  gl_FragColor = vec4(c + (n.x - n.y) / 255.0, 1.0);          // without this grain a dark sky shows steps
}`;

// Finds edges by brightness and blurs along them: FXAA for consoles by Timothy Lottes, NVIDIA, and its short form for the web by Armin Ronacher, with a tighter clamp (see docs/CREDITS.md).
// Also scales up when the picture is rendered smaller.
const EDGE = /* glsl */`
varying vec2 vUv;
uniform sampler2D tInput;
uniform vec2 uTexel;
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
void main() {
  vec3 m = texture2D(tInput, vUv).rgb;
  float nw = luma(texture2D(tInput, vUv + vec2(-0.5, 0.5) * uTexel).rgb), ne = luma(texture2D(tInput, vUv + vec2(0.5, 0.5) * uTexel).rgb);
  float sw = luma(texture2D(tInput, vUv + vec2(-0.5, -0.5) * uTexel).rgb), se = luma(texture2D(tInput, vUv + vec2(0.5, -0.5) * uTexel).rgb);
  float mid = luma(m), lo = min(mid, min(min(nw, ne), min(sw, se))), hi = max(mid, max(max(nw, ne), max(sw, se)));
  if (hi - lo < max(0.028, hi * 0.09)) { gl_FragColor = vec4(m, 1.0); return; }
  ne += 1.0 / 384.0;
  vec2 dir = vec2((sw + se) - (nw + ne), (ne + se) - (nw + sw));             // along the edge, not across it
  float shrink = max((nw + ne + sw + se) * 0.03125, 0.0078), rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + shrink);
  dir = clamp(dir * rcp, -6.0, 6.0) * uTexel;
  vec3 a = 0.5 * (texture2D(tInput, vUv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tInput, vUv + dir * (2.0 / 3.0 - 0.5)).rgb);
  vec3 b = a * 0.5 + 0.25 * (texture2D(tInput, vUv - dir * 0.5).rgb + texture2D(tInput, vUv + dir * 0.5).rgb);
  float lb = luma(b);
  gl_FragColor = vec4(lb < lo || lb > hi ? a : b, 1.0);
}`;

/** One triangle that covers the picture, drawn with any ShaderMaterial. draw.order(material) has its shader built, draw.ready(material) says whether it is, and orders it if nobody has. */
export function createScreen(renderer, programs) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(geometry), scene = new THREE.Scene(), camera = new THREE.Camera();
  mesh.frustumCulled = false;
  scene.add(mesh);
  scene.matrixWorldAutoUpdate = false;
  const asked = new WeakMap();                    // material -> says whether its shader is ready
  function draw(material, target) {
    const auto = renderer.autoClear;
    mesh.material = material;
    renderer.autoClear = false;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.autoClear = auto;
  }
  draw.order = material => { mesh.material = material; asked.set(material, programs.order(mesh, scene, camera)); };
  draw.ready = material => { if (!asked.has(material)) draw.order(material); return asked.get(material)(); };
  return draw;
}

/** A material for a full-screen pass: give it uniforms and a fragment shader with vUv. */
export function screenMaterial(uniforms, fragmentShader, extra) {
  return new THREE.ShaderMaterial({ uniforms, vertexShader: FULL_VERT, fragmentShader, depthTest: false, depthWrite: false, ...extra });
}

const HDR = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, stencilBuffer: false };
const SMALL = { ...HDR, type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, depthBuffer: false };   // half the memory traffic, enough for a blur
const LDR = { ...HDR, type: THREE.UnsignedByteType, depthBuffer: false };

export function createPost({ renderer, draw, world, scene, camera, noise, uniforms, report, owner }) {
  const everything = () => renderer.render(scene, camera);
  const main = new THREE.WebGLRenderTarget(4, 4, HDR);
  let curtain = true;                             // until the title or the first world has something to show
  main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const spares = { hdr: [], ldr: [] }, mips = [];
  let width = 4, height = 4, steps = 5, passes = [], current = main, stage = 'hdr';

  const texel = () => ({ value: new THREE.Vector2() });
  const bright = screenMaterial({ tInput: { value: null }, uTexel: texel() }, BRIGHT);
  const down = screenMaterial({ tInput: { value: null }, uTexel: texel() }, DOWN);
  const up = screenMaterial({ tInput: { value: null }, uTexel: texel(), uGain: { value: 1 } }, UP, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  const edge = screenMaterial({ tInput: { value: null }, uTexel: texel() }, EDGE);
  const tone = screenMaterial({ tInput: { value: null }, tBloom: { value: null }, uNoise: { value: noise }, uBloom: { value: 1 }, uExposure: { value: 1 }, uDusk: { value: 1 }, uFrame: { value: 0 }, uAspect: { value: 1.7 } }, TONE);
  for (const material of [bright, down, up, tone, edge]) draw.order(material);

  function spare() {
    const list = spares[stage];
    let t = list.find(x => x !== current);
    if (!t) list.push(t = new THREE.WebGLRenderTarget(width, height, stage === 'hdr' ? { ...HDR, depthBuffer: false } : LDR));
    return t;
  }

  // A pass whose shader is still being built is left out of the picture: it comes a moment later, but nothing has to stop for it.
  // What a pass of a module receives. Before PASS.TONE the picture is linear light, after it display colours 0..1,
  // and after PASS.EDGE it is on the canvas (the one moment to copy the canvas).
  const ctx = {
    renderer, scene, camera, uniforms, width: 4, height: 4, time: 0, dt: 0,
    get input() { return current.texture; },
    get depth() { return main.depthTexture; },
    /** Runs a full-screen material that reads tInput (and tDepth, uTexel when it has them) and makes its output the new picture. */
    apply(material) {
      if (!draw.ready(material)) return;
      const u = material.uniforms, target = spare();
      if (u.tInput) u.tInput.value = current.texture;
      if (u.tDepth) u.tDepth.value = main.depthTexture;
      if (u.uTexel) u.uTexel.value.set(1 / width, 1 / height);
      draw(material, target);
      current = target;
    },
    /** Draws a full-screen material on top of the picture with the material's own blending. It must not read depth or input. */
    blend(material) { if (draw.ready(material)) draw(material, stage === 'canvas' ? null : current); },
    /** Draws a full-screen material into a target of your own. */
    draw,
    material: screenMaterial,
  };

  function bloom() {
    bright.uniforms.tInput.value = current.texture;
    bright.uniforms.uTexel.value.set(1 / width, 1 / height);
    draw(bright, mips[0]);
    for (let i = 1; i < steps; i++) {
      down.uniforms.tInput.value = mips[i - 1].texture;
      down.uniforms.uTexel.value.set(1 / mips[i - 1].width, 1 / mips[i - 1].height);
      draw(down, mips[i]);
    }
    up.uniforms.uGain.value = 0.92;
    for (let i = steps - 1; i > 0; i--) {
      up.uniforms.tInput.value = mips[i].texture;
      up.uniforms.uTexel.value.set(0.5 / mips[i].width, 0.5 / mips[i].height);
      draw(up, mips[i - 1]);
    }
  }

  function toneMap() {
    const u = tone.uniforms;
    u.tInput.value = current.texture;
    u.tBloom.value = mips[0].texture;
    stage = 'ldr';
    current = main;                              // so that spare() may hand out any of the display targets
    const target = spare();
    draw(tone, target);
    current = target;
  }

  function filterEdges() {
    edge.uniforms.tInput.value = current.texture;
    edge.uniforms.uTexel.value.set(1 / width, 1 / height);
    draw(edge, null);
    stage = 'canvas';
  }

  const builtin = (order, run) => ({ id: `ql-${order}`, order, run, enabled: null, owner: 'engine' });
  passes = [builtin(PASS.BLOOM, bloom), builtin(PASS.TONE, toneMap), builtin(PASS.EDGE, filterEdges)];

  return {
    settings: tone.uniforms,
    get width() { return width; },
    get height() { return height; },

    add(def) {
      if (!def?.id || typeof def.render !== 'function') throw new Error('engine.pass needs an id and a render function');
      const pass = { id: def.id, order: def.order ?? 0, enabled: def.enabled ?? null, run: def.render, owner: owner(), fails: 0 };
      passes = [...passes.filter(p => p.id !== def.id), pass].sort((a, b) => a.order - b.order);
      return () => { passes = passes.filter(p => p !== pass); };
    },

    resize(w, h, bloomSteps) {
      if (w === width && h === height && bloomSteps === steps && mips.length) return;
      width = ctx.width = w;
      height = ctx.height = h;
      steps = bloomSteps;
      main.setSize(w, h);
      for (const t of [...spares.hdr, ...spares.ldr]) t.setSize(w, h);
      for (let i = 0; i < Math.max(steps, mips.length); i++) {
        const mw = Math.max(1, w >> (i + 1)), mh = Math.max(1, h >> (i + 1));
        if (i >= steps) mips[i].dispose(); else if (mips[i]) mips[i].setSize(mw, mh); else mips[i] = new THREE.WebGLRenderTarget(mw, mh, SMALL);
      }
      mips.length = steps;
      tone.uniforms.uAspect.value = w / h;
    },

    /** While a curtain hangs in front of everything the world behind it is not drawn, only what the curtain itself paints. */
    set curtain(on) { curtain = on; },

    render(dt, time) {
      ctx.dt = dt;
      ctx.time = time;
      current = main;
      stage = 'hdr';
      tone.uniforms.uFrame.value = (tone.uniforms.uFrame.value + 1) % 64;
      renderer.setRenderTarget(main);
      if (curtain) renderer.clear(); else world(everything);
      for (const p of passes) {
        try {
          if (p.enabled && !p.enabled()) continue;
          p.run(ctx);
          p.fails = 0;
        } catch (err) {
          if (p.owner === 'engine') throw err;
          if (++p.fails === 1) report(p.owner, err, `pass ${p.id}`);
          if (p.fails >= 30) passes = passes.filter(x => x !== p);          // it had its chance
        }
      }
      renderer.setRenderTarget(null);
    },
  };
}
