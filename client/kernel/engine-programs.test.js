// No picture waits for a shader: what is ordered early, what is never asked, and what must not be built twice.
//   node tools/test.mjs client/kernel/engine-programs.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { askByFence, createGuard, createPrograms, deletePatiently } from './engine-programs.js';
import { openBrowser } from '../../tools/lib-browser.mjs';
import { server } from '../../tools/testkit.mjs';

const tick = ms => new Promise(done => setTimeout(done, ms));

// ── without a graphics card ───────────────────────────────────────────────
test('a program that is still being built is deleted later, none is deleted twice, and the card is never asked whether one exists', async () => {
  const gone = [], ready = new Set(['done']);
  const gl = {
    getExtension: () => ({ COMPLETION_STATUS_KHR: 1 }), isContextLost: () => false, getProgramParameter: p => ready.has(p.name),
    isProgram() { throw new Error('this question stops the page'); }, deleteProgram(p) { gone.push(p.name); },
  };
  deletePatiently(gl);
  const done = { name: 'done' }, slow = { name: 'slow' };
  gl.deleteProgram(null);
  gl.deleteProgram(done); gl.deleteProgram(done);
  gl.deleteProgram(slow); gl.deleteProgram(slow);
  assert.deepEqual(gone, ['done']);
  ready.add('slow');
  await tick(250);
  gl.deleteProgram(slow);
  assert.deepEqual(gone, ['done', 'slow']);
});

test('a card that cannot say whether a program is built is asked by a fence behind the order', () => {
  const BUILT = 0x91B1, said = [], gone = [];
  let lost = false, nr = 0;
  const gl = {
    SYNC_GPU_COMMANDS_COMPLETE: 1, SYNC_STATUS: 2, SIGNALED: 3, LINK_STATUS: 4, getExtension: name => (name === 'WEBGL_multi_draw' ? 'something else' : null), isContextLost: () => lost,
    linkProgram: p => said.push(`link ${p.name}`), fenceSync: () => { said.push('fence'); return { nr: ++nr, done: false }; }, flush: () => said.push('flush'), deleteSync: f => gone.push(f.nr),
    getSyncParameter: (f, what) => { assert.equal(what, 2); f.asked = true; fences.add(f); return f.done ? 3 : 5; }, getProgramParameter: (p, what) => { assert.notEqual(what, BUILT, 'this card does not know the question'); return `${p.name} ${what}`; },
  }, fences = new Set();
  assert.equal(askByFence(gl), true);
  assert.equal(gl.getExtension('WEBGL_multi_draw'), 'something else');
  const { COMPLETION_STATUS_KHR: question } = gl.getExtension('KHR_parallel_shader_compile'), lamp = { name: 'lamp' }, door = { name: 'door' };
  assert.equal(question, BUILT, 'the number three.js asks with');
  gl.linkProgram(lamp);
  assert.deepEqual(said, ['link lamp', 'fence', 'flush'], 'the fence stands behind the order, and both are on their way');
  assert.equal(gl.getProgramParameter(lamp, BUILT), false);
  assert.equal(gl.getProgramParameter(lamp, 4), 'lamp 4', 'every other question goes to the card');
  for (const f of fences) f.done = true;
  assert.equal(gl.getProgramParameter(lamp, BUILT), true);
  fences.clear();
  assert.equal(gl.getProgramParameter(lamp, BUILT), true);
  assert.deepEqual([gone, fences.size], [[1], 0], 'once built, always built: the fence is given back and never asked again');
  gl.linkProgram(door);
  lost = true;
  assert.equal(gl.getProgramParameter(door, BUILT), true, 'a lost card builds nothing any more, and nobody shall wait for it');
  // A card that can be asked is left alone.
  const link = () => {}, able = { getExtension: () => ({ COMPLETION_STATUS_KHR: BUILT }), linkProgram: link };
  assert.equal(askByFence(able), false);
  assert.equal(able.linkProgram, link);
});

/** A renderer whose card finishes a program when it is told to. */
function fakeRenderer() {
  const programs = [], of = new Map();
  return {
    info: { programs }, getContext: () => ({ isContextLost: () => false }), properties: { get: m => ({ currentProgram: of.get(m) }) },
    compile(thing) {
      const materials = new Set();
      thing.traverse(o => {
        materials.add(o.material);
        if (of.has(o.material)) return;
        const p = { ready: false, met: 0, isReady: () => p.ready, getUniforms() { p.met++; } };
        of.set(o.material, p);
        programs.push(p);
      });
      return materials;
    },
  };
}
const thing = (corners = true) => { const o = { geometry: { attributes: corners ? { position: {} } : {} }, material: {} }; o.traverse = fn => fn(o); return o; };

test('later() keeps the number of programs being built small, and only a few that are ready are met per frame', () => {
  const renderer = fakeRenderer(), all = renderer.info.programs, made = [];
  const programs = createPrograms({ renderer, scene: null, camera: null, report: (_, err) => { throw err; } });
  programs.later(Array.from({ length: 20 }, (_, i) => () => { made.push(i); return thing(); }));
  for (let i = 0; i < 30; i++) programs.frame();
  assert.ok(all.length > 1 && all.length <= 6, `${all.length} at once`);
  assert.equal(all.filter(p => p.met).length, 0, 'whoever meets a program that is not ready waits for it');
  for (const p of all) p.ready = true;
  programs.frame();
  assert.equal(all.filter(p => p.met).length, 4);
  for (let i = 0; i < 60; i++) { for (const p of all) p.ready = true; programs.frame(); }
  assert.equal(made.length, 20);
  assert.ok(all.every(p => p.met === 1));
});

test('a card that builds one program at a time gets one at a time, and is asked about each before the next is ordered', () => {
  const renderer = fakeRenderer(), all = renderer.info.programs, programs = createPrograms({ renderer, scene: null, camera: null, single: true, report: assert.fail });
  programs.later(Array.from({ length: 5 }, () => thing()));
  for (let i = 1; i <= 5; i++) {
    for (let n = 0; n < 3; n++) programs.frame();
    assert.equal(all.length, i);
    assert.deepEqual(all.map(p => p.met), [...Array(i - 1).fill(1), 0], 'whoever asks about one waits for all that were ordered after it');
    all[i - 1].ready = true;
  }
});

test('order() says when a thing can be drawn, built() waits for the thing and what joined it but for nothing else, and a body without corners gets no program', async () => {
  const renderer = fakeRenderer(), programs = createPrograms({ renderer, scene: null, camera: null, report: assert.fail });
  programs.order(thing(false));
  assert.equal(renderer.info.programs.length, 0);
  const world = [thing()], scene = { traverse: fn => { for (const t of world) t.traverse(fn); } }, ready = programs.order(scene);
  let built = false;
  const all = programs.built(scene).then(() => { built = true; });
  await tick(30);
  assert.equal(ready(), false);
  assert.equal(built, false);
  programs.order(thing());                   // the mirror, being prepared beside it
  world.push(thing());                       // a module puts something into the world
  const [first, mirror] = renderer.info.programs;
  first.ready = true;
  await tick(40);
  assert.equal(ready(), true);
  assert.equal(built, false, 'what joined the world counts too');
  renderer.info.programs[2].ready = true;
  await all;
  assert.equal(mirror.ready, false, 'what is not of this world does not');
});

test('one thing that cannot be made does not stop the others', () => {
  const renderer = fakeRenderer(), told = [], programs = createPrograms({ renderer, scene: null, camera: null, report: (_, err) => told.push(err.message) });
  programs.later([() => { throw new Error('no such thing'); }, thing()]);
  programs.frame(); programs.frame();
  assert.deepEqual(told, ['no such thing']);
  assert.equal(renderer.info.programs.length, 1);
});

test('a thing whose program is still being built is left out of the picture, and drawn as soon as it is there', () => {
  let now = 0, anew = 0, lost = false;
  const drawn = [], renderer = { info: { programs: [] }, renderBufferDirect(eye, around, geometry, material) { material.program.getUniforms(); drawn.push(material.name); } };
  const guard = createGuard(renderer, { lost: () => lost, shadows: () => { anew++; }, clock: () => now });
  const born = name => { const p = { ready: false, program: {}, isReady: () => p.ready, getUniforms: () => 'its variables' }; renderer.info.programs.push(p); return { name, program: p }; };
  const picture = (...list) => { drawn.length = 0; guard(() => { for (const [m, around] of list) renderer.renderBufferDirect(null, around, null, m, null, null); }); return [...drawn]; };
  const pet = born('pet'), wheel = born('wheel'), scene = {};
  wheel.program.ready = true;
  assert.deepEqual(picture([pet, scene], [wheel, scene]), ['wheel'], 'whatever comes after it is drawn all the same');
  // A portrait is asked for once: it waits in the old way.
  drawn.length = 0;
  renderer.renderBufferDirect(null, scene, null, pet, null, null);
  assert.deepEqual(drawn, ['pet']);

  // The map of shadows is kept from picture to picture, so it is drawn anew when what was missing there can be drawn.
  const cat = born('cat');
  picture([cat, null]); picture([cat, scene]);
  assert.equal(anew, 0);
  cat.program.ready = true;
  assert.deepEqual(picture([cat, scene]), ['cat']);
  picture([cat, scene]);
  assert.equal(anew, 1, 'once');
  // A thing that goes away before its program was ready takes the program with it. Nobody waits for that one.
  const bird = born('bird'), hen = born('hen');
  picture([bird, null], [hen, null]);
  bird.program.program = undefined; bird.program.isReady = () => null;
  picture();
  assert.equal(anew, 1);
  hen.program.ready = true;
  picture();
  assert.equal(anew, 2, 'the shadow of the hen is not forgotten over the bird');

  // A program that is never done would keep its thing out of sight for good, and a card that was lost answers nothing.
  const late = born('late'), blind = born('blind');
  now = 9000; assert.deepEqual(picture([late, scene]), []);
  now = 11000; assert.deepEqual(picture([late, scene]), ['late']);
  lost = true; assert.deepEqual(picture([blind, scene]), ['blind']);
  lost = false;

  // After it was lost three.js begins a new list.
  renderer.info.programs = [];
  picture();
  assert.deepEqual(picture([born('again'), scene]), []);

  // Every other mistake is still told.
  const broken = { name: 'broken', program: { getUniforms() { throw new Error('a real mistake'); } } };
  assert.throws(() => picture([broken, scene]), /a real mistake/);
});

// ── in a browser, from the title ──────────────────────────────────────────
/** Counts every program that is built, and names it: its material, its switches, and whether the same text was built before. */
function watchPrograms() {
  const G = WebGL2RenderingContext.prototype, text = new WeakMap(), whole = new WeakMap(), built = new Set(), { shaderSource, attachShader, linkProgram, getProgramInfoLog, getProgramParameter, getParameter } = G;
  const READY = 0x91b1;                 // COMPLETION_STATUS_KHR
  window.__built = []; window.__waited = []; window.__slow = true;
  G.getProgramParameter = function (p, what) { return what === READY && window.__slow ? false : getProgramParameter.call(this, p, what); };
  G.shaderSource = function (s, t) { text.set(s, t); return shaderSource.call(this, s, t); };
  G.attachShader = function (p, s) { whole.set(p, (whole.get(p) ?? '') + text.get(s)); return attachShader.call(this, p, s); };
  G.linkProgram = function (p) {
    const t = whole.get(p), on = [...new Set(t.match(/#define (USE_\w+|DOUBLE_SIDED|FLIP_SIDED|OPAQUE)/g))].map(s => s.slice(8)).join(' ');
    window.__built.push({ name: /#define SHADER_NAME (.*)/.exec(t)?.[1] ?? '', type: /#define SHADER_TYPE (.*)/.exec(t)?.[1] ?? '', on, shaft: t.includes('uTravel'), block: t.includes('uLook'), day: t.includes('#define DAY '), twice: built.has(t) });
    built.add(t);
    return linkProgram.call(this, p);
  };
  // The first question three.js asks a program. Asked before it is ready, the page stands still until it is.
  G.getProgramInfoLog = function (p) {
    if (!getProgramParameter.call(this, p, READY)) window.__waited.push(/#define SHADER_NAME (.+)/.exec(whole.get(p))?.[1] ?? whole.get(p).slice(-200));
    return getProgramInfoLog.call(this, p);
  };
  G.getParameter = function (what) {
    if (what === this.UNPACK_SKIP_IMAGES) window.__waited.push('asked for UNPACK_SKIP_IMAGES');
    return getParameter.call(this, what);
  };
}

test('from the title into the city: the kernel has its shaders before PLAY, and neither a preview nor another quality nor a world with a day builds one', { timeout: 170000 }, async () => {
  const s = await server({ only: ['core'] });
  let browser = null;
  try {
    browser = await openBrowser();
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(), errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript(watchPrograms);
    await page.goto(s.url);
    await page.locator('.title-start').waitFor({ timeout: 40000 });
    // On a card that takes its time the words are there at once, and the room follows when all of it can be drawn.
    await page.waitForTimeout(300);
    const things = await page.evaluate(() => { const n = app.engine.scene.children.length; window.__slow = false; return n; });
    await page.waitForFunction(n => app.engine.scene.children.length > n, things, { timeout: 10000 });
    const settled = () => page.waitForFunction(() => { const n = window.__built.length, was = window.__was; window.__was = n; return n === was && app.engine.renderer.info.programs.every(p => p.isReady()); }, null, { polling: 700, timeout: 40000 });
    await settled();
    await page.evaluate(() => {
      const ready = () => app.engine._order(app.engine.scene)();
      window.__way = [];
      app.bus.on('world:enter', () => {
        window.__way.push('enter');
        const { renderer, scene } = app.engine, { render } = renderer;
        window.__behind = 0;                                       // pictures of the world before the curtain opens
        renderer.render = (what, eye) => { if (what === scene) window.__behind++; return render.call(renderer, what, eye); };
        app.bus.once('world:shown', () => { renderer.render = render; });
      });
      app.bus.on('world:shown', () => window.__way.push(ready() ? 'shown' : 'shown too early'));
      // PLAY, and then a picture that takes 700 ms, as they do while a world is being built: how bright is the shaft in the next one?
      const { pass } = app.engine;
      app.engine.pass = def => {
        if (def.id === 'title.warp') {
          const until = performance.now() + 700;
          while (performance.now() < until);
          requestAnimationFrame(() => requestAnimationFrame(() => def.render({ width: 1, height: 1, blend: m => { window.__shaft = m.uniforms.uIn.value; } })));
        }
        return pass(def);
      };
    });
    await page.locator('.title-start').click();
    await page.locator('.crt:not([inert]) input').first().fill('Ann');
    const early = await page.evaluate(() => window.__built.splice(0)), before = early.length;
    assert.ok(before > 40, `only ${before} programs were built while the title stood there`);
    assert.equal(early.filter(p => p.shaft).length, 1, 'the shaft has its shader before PLAY');
    assert.equal(early.filter(p => p.day).length, 4, 'blocks, panes, plants and the far view have the shader of a world with a day before PLAY');
    await page.getByRole('button', { name: 'PLAY', exact: true }).click();
    await page.waitForFunction(() => window.QL_READY === true, null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    // Modules bring shaders of their own, under names of their own, and may order them late. The looks of engine.material() and the shadows of three.js belong to the kernel.
    const late = (await page.evaluate(() => window.__built.splice(0))).filter(p => p.name === 'ql' || p.type === 'MeshDepthMaterial' || p.name === 'avatar' || p.name === 'avatar-shadow');
    assert.deepEqual(late, [], 'missing in engine-samples.js');

    assert.equal(await page.evaluate(() => window.__shaft), 1, 'the shaft shines by the clock, however long the pictures take');
    assert.deepEqual(await page.evaluate(() => window.__way), ['enter', 'shown'], 'the curtain opens when the shaders of what came with the arrival are built');
    assert.ok(await page.evaluate(() => window.__behind) >= 3, 'the first pictures of a world, the expensive ones, are drawn behind the curtain');

    const after = await page.evaluate(async () => {
      const { engine } = app, { THREE } = engine, frames = n => new Promise(done => { const step = () => (n-- ? requestAnimationFrame(step) : done()); step(); }), out = {};
      const view = engine.preview({ width: 64, height: 64, build(scene) { scene.add(new THREE.Mesh(new THREE.BoxGeometry(), engine.material({ color: '#ff7a3d' }))); } });
      await frames(20);
      view.stop();
      out.preview = window.__built.splice(0);
      for (const level of [0, 3, 2]) { engine.quality.set(level); await frames(10); }
      out.quality = window.__built.splice(0);
      return out;
    });
    assert.deepEqual(after, { preview: [], quality: [] });

    // Blocks have two shaders: one for the city, where it is always dusk, and one for worlds with a day. Neither is built on the way.
    const { slug } = await s.kernel.worlds.create({ name: 'Noon', template: 'core:meadow', ownerId: null, visibility: 'public' });
    const trip = await page.evaluate(async slug => {
      const { engine, travel } = app, kinds = () => engine.scene.children.filter(o => /^voxels/.test(o.name)).flatMap(o => { const out = []; o.traverse(m => { if (m.isMesh) out.push(!!m.material.defines.DAY); }); return out; });
      window.__built.splice(0);
      await travel.to(slug);
      const there = kinds();
      await travel.to('overglass');
      return { there: [...new Set(there)], back: [...new Set(kinds())], built: window.__built.splice(0).filter(p => p.block) };
    }, slug);
    assert.deepEqual(trip, { there: [true], back: [false], built: [] });

    // a full-screen pass is left out until its shader is there
    const drawn = await page.evaluate(async () => {
      const { engine } = app, frames = n => new Promise(done => { const step = () => (n-- ? requestAnimationFrame(step) : done()); step(); });
      let material = null;
      const pass = engine.pass({ id: 'test.pass', order: 45, render(ctx) { ctx.apply(material ??= ctx.material({ tInput: { value: null } }, `uniform sampler2D tInput; varying vec2 vUv; void main() { vec3 c = texture2D(tInput, vUv).rgb; ${'c = sin(c * 1.0001) + cos(c) * 0.0001; '.repeat(200)} gl_FragColor = vec4(c, 1.0); }`)); } });
      while (!engine.renderer.info.programs.every(p => p.isReady())) await frames(1);
      await frames(20);
      pass();
      return !!engine.renderer.properties.get(material).currentProgram;
    });
    assert.ok(drawn);

    // Somebody joins the world with a shader nobody has ordered: the pictures go on without them, and they are there when the card is done.
    const joined = await page.evaluate(async () => {
      const { engine } = app, { THREE, scene, camera } = engine, frames = n => new Promise(done => { const step = () => (n-- ? requestAnimationFrame(step) : done()); step(); }), out = [];
      const pet = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.ShaderMaterial({ name: 'stranger', fragmentShader: 'void main() { gl_FragColor = vec4(1.0, 0.4, 0.2, 1.0); }' }));
      let seen = 0;
      pet.frustumCulled = false;
      pet.position.copy(camera.position);
      const { drawElements } = WebGL2RenderingContext.prototype;
      WebGL2RenderingContext.prototype.drawElements = function (...how) { if (how[1] === 36 && this.getParameter(this.CURRENT_PROGRAM) === engine.renderer.info.programs.find(p => p.name === 'stranger')?.program) seen++; return drawElements.apply(this, how); };
      window.__slow = true;
      scene.add(pet);
      await frames(12);
      out.push(seen);
      window.__slow = false;
      while (!engine.renderer.info.programs.every(p => p.isReady())) await frames(1);
      await frames(4);
      out.push(seen > 0);
      WebGL2RenderingContext.prototype.drawElements = drawElements;
      engine.dispose(pet);
      return out;
    });
    assert.deepEqual(joined, [0, true]);
    assert.deepEqual(await page.evaluate(() => window.__waited), [], 'drawn with before it was built');
    assert.deepEqual(errors, []);

    // a broken shader is still named, in words that say where
    await page.evaluate(() => {
      const { THREE, _order } = app.engine;
      _order(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.ShaderMaterial({ name: 'crooked', fragmentShader: 'void main() { gl_FragColor = nonsense; }' })));
    });
    await page.waitForFunction(() => app.engine.renderer.info.programs.every(p => p.isReady()));
    await page.waitForTimeout(500);
    assert.ok(errors.some(e => e.includes('crooked') && e.includes('nonsense')), errors.join('\n') || 'nobody said a word');
  } finally {
    await browser?.close().catch(() => {});
    await s.stop();
  }
});
