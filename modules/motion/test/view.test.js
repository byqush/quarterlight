// The camera arm between walls, figures that thin out, and what gamepad and thumbs become. Owner: W03.4.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Bus } from '../../../shared/bus.js';
import { bench } from './bench.js';

// ── a page that is just enough for the kernel's input ─────────────────────
const target = () => {
  const on = new Map();
  return {
    style: {}, addEventListener(type, fn) { on.set(type, [...(on.get(type) ?? []), fn]); }, dispatchEvent(e) { for (const fn of on.get(e.type) ?? []) fn(e); return true; },
    setPointerCapture() {}, append() {}, prepend() {}, remove() {}, requestPointerLock: async () => {},
  };
};
globalThis.window = target();
globalThis.document = Object.assign(target(), { hidden: false, activeElement: null, hasFocus: () => true });
globalThis.innerWidth = 844;
globalThis.KeyboardEvent = class { constructor(type, init) { Object.assign(this, init, { type }); } };
let pads = [];
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => pads, userActivation: { hasBeenActive: true }, vibrate: ms => buzzes.push(ms) } });
const buzzes = [];

const { createBoom } = await import('../../../client/kernel/camera-boom.js');
const { VIEWS, lookUp } = await import('../../../client/kernel/camera.js');
const { createFade, nearness, teach } = await import('../../../client/kernel/camera-fade.js');
const { createInput } = await import('../../../client/kernel/input.js');
const { bend } = await import('../../../client/kernel/input-pad.js');
const { landing } = await import('../client/view.js');
const { advice } = await import('../client/view/sticks.js');

// ── the arm ───────────────────────────────────────────────────────────────
const STONE = 'core:stone', wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

function town(t) {
  t.box(0, 0, 0, 127, 3, 127, STONE);
  for (const [x0, z0, x1, z1] of [[20, 20, 29, 29], [32, 20, 41, 29], [20, 32, 29, 41], [32, 32, 41, 41], [17, 20, 17, 41], [44, 20, 44, 41]]) t.box(x0, 4, z0, x1, 9, z1, STONE);     // streets two wide
  t.box(30, 6, 24, 31, 9, 27, STONE);                                                                          // a low roof over one of them
  for (let i = 0; i < 8; i++) t.box(60, 4, 50 - i, 62, 4 + i, 50 - i, STONE);                                  // a stair between walls
  t.box(59, 4, 40, 59, 16, 52, STONE); t.box(63, 4, 40, 63, 16, 52, STONE); t.box(60, 4, 30, 62, 11, 42, STONE);
  for (let i = 0; i < 8; i++) t.box(80, 4, 20 + i * 3, 80, 8, 20 + i * 3, STONE);                              // posts
  t.box(90, 4, 20, 99, 8, 29, STONE); t.box(91, 4, 21, 98, 7, 28, null); t.box(94, 4, 29, 94, 5, 29, null);    // a room with a door
  t.box(90, 4, 50, 99, 8, 60, STONE); t.box(94, 4, 50, 94, 5, 60, null);                                       // a tunnel
}
const ROUTES = {
  alley: [[31, 4, 48], [31, 31], [24, 31], [19, 31], [19, 20.5], [19, 18], [31, 18], [31, 31], [31, 45]],
  lanes: [[43, 4, 48], [43, 31], [31, 31], [31, 18], [43, 18], [43, 31], [19, 31], [19, 45]],
  hug: [[30.35, 4, 48], [30.35, 22], [30.35, 18]],
  stairs: [[61.5, 4, 56], [61.5, 36], [61.5, 56]],
  posts: [[81.6, 4, 18], [81.6, 44], [79, 44], [79, 18]],
  room: [[94.5, 4, 36], [94.5, 25], [97.5, 22.5], [92, 22.5], [92, 27], [94.5, 26], [94.5, 36]],
  tunnel: [[94.5, 4, 46], [94.5, 64], [94.5, 46]],
};

function follow(b, boom, { side = 1, back = 2.6, up = 0.12 } = {}) {
  const seen = { inside: 0, jump: 0, at: '', cut: true };
  let last = null;
  b.app.engine.onUpdate(dt => {
    const { p } = b, space = b.app.physics._space;
    boom.step(space, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, stand: p._eyeHeight, height: p.body.height }, { up, side, back }, 0.2, 0, dt, seen.cut);
    const now = [boom.x - p.x, boom.y - p.y, boom.z - p.z];
    if (last && !seen.cut) { const d = Math.hypot(now[0] - last[0], now[1] - last[1], now[2] - last[2]); if (d > seen.jump) { seen.jump = d; seen.at = `${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.z.toFixed(1)}`; } }
    if (!space.fits(boom.x, boom.y - 0.17, boom.z, 0.34, 0.34)) seen.inside++;
    last = now; seen.cut = false;
  }, 500);
  return seen;
}

test('the camera walks through streets, corners, stairs, doors and tunnels without a jerk and never stands in a wall', () => {
  for (const [name, [from, ...to]] of Object.entries(ROUTES)) for (const o of [{}, { side: -1 }, { sprint: true }, { nod: 1 }, { nod: 90 }, { nod: 160, side: -1 }]) {
    const b = bench({ build: town }), what = `${name} ${JSON.stringify(o)}`, seen = follow(b, createBoom(), o);
    b.at(...from, Math.atan2(from[0] - to[0][0], from[2] - to[0][1]));
    if (o.nod) b.p.pitch = Math.sin(o.nod / 40) * 0.9;
    seen.cut = true;
    let w = 0, n = o.nod ?? 0;
    for (const [x, z] of to) {
      let left = 900;
      for (; left > 0 && Math.hypot(x - b.p.x, z - b.p.z) >= 0.35; left--) {
        const off = wrap(Math.atan2(b.p.x - x, b.p.z - z) - b.p.yaw), goal = Math.max(-3, Math.min(3, off * 12));
        b.run(1 / 60, { forward: Math.abs(off) < 0.9 ? 1 : 0.0001, sprint: !!o.sprint });
        w += Math.max(-0.5, Math.min(0.5, goal - w));
        b.p.yaw = wrap(b.p.yaw + w / 60);
        if (o.nod) b.p.pitch = Math.sin(++n / 40) * 0.9;
      }
      assert.ok(left > 0, `${what}: never came to ${x} ${z}`);
    }
    assert.equal(seen.inside, 0, `${what}: the lens was in a block`);
    assert.ok(seen.jump <= 0.25, `${what}: ${seen.jump.toFixed(3)} m between two frames at ${seen.at}`);
  }
});

test('what nobody can foresee does not cut the picture: jumps and turns in a field of blocks and low beams', () => {
  let seed = 7, over = 0, frames = 0;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const field = t => {
    t.box(0, 0, 0, 127, 3, 127, STONE);
    for (let i = 0; i < 900; i++) {
      const x = 10 + rnd() * 100 | 0, z = 10 + rnd() * 100 | 0, h = 1 + rnd() * 5 | 0;
      if (rnd() < 0.3) t.box(x, 6, z, x + (rnd() * 4 | 0), 6, z + (rnd() * 4 | 0), STONE); else t.box(x, 4, z, x + (rnd() * 2 | 0), 3 + h, z, STONE);
    }
  };
  const b = bench({ build: field }), seen = follow(b, createBoom());
  let turn = 0, nod = 0;
  for (let i = 0; i < 12000; i++) {
    if (i % 3000 === 0) { b.at(20 + rnd() * 80, 14, 20 + rnd() * 80, 0); seen.cut = true; }
    if (i % 40 === 0) { turn = (rnd() - 0.5) * 5; nod = (rnd() - 0.5) * 1.5; }
    b.p.yaw += turn / 60; b.p.pitch = Math.max(-0.9, Math.min(0.7, b.p.pitch + nod / 60));
    seen.jump = 0;
    b.run(1 / 60, { forward: rnd() < 0.95 ? 1 : 0, sprint: i % 600 > 300, jump: i % 200 < 8 });
    frames++;
    if (seen.jump > 0.35) over++;
  }
  assert.equal(seen.inside, 0, 'the lens was in a block');
  assert.ok(over <= 3, `${over} jumps in ${frames} frames`);                  // a floor that comes between head and lens is the one case left
});

test('looking up from the ground the lens comes beside the head, and does not lie on the floor behind the legs', () => {
  for (const id of ['walk', 'air', 'slide', 'climb', 'swim', 'seat']) for (const shoulder of [-1, 0, 1]) {
    const arm = pitch => { const want = { up: 0, side: shoulder * 0.8, back: VIEWS[id].back }; lookUp(want, VIEWS[id], pitch, shoulder); return want; };
    assert.equal(arm(0.5).back, VIEWS[id].back, `${id}: nothing changes below`);
    const up = arm(1.2);
    assert.ok(up.back < 0.7, `${id}: ${up.back} m behind the head`);
    assert.ok(shoulder === 0 ? up.side === 0 : up.side * shoulder >= 0.9, `${id}: ${up.side} m beside it`);
  }
  const far = { up: 0, side: 1, back: VIEWS.fly.back };
  lookUp(far, VIEWS.fly, 1.2, 1);
  assert.equal(far.back, VIEWS.fly.back, 'in the open sky there is room below');
});

test('open ground gives the whole arm, a narrow street the middle, a wall behind a short one', () => {
  const b = bench({ build: town }), boom = createBoom(), seen = follow(b, boom);
  const stand = (x, z, yaw) => { b.at(x, 4, z, yaw); seen.cut = true; b.run(1.5); };
  stand(64, 80, 0);
  assert.ok(Math.abs(boom.side - 1) < 0.02 && Math.abs(boom.back - 2.6) < 0.03, `${boom.side} ${boom.back}`);
  stand(94.5, 55, 0);
  assert.ok(Math.abs(boom.side) < 0.35, `one wide: ${boom.side}`);
  stand(64, 53.6, Math.PI);                                       // the end of the stair's wall is right behind
  assert.ok(boom.back < 2.6 && seen.inside === 0);
});

test('a teleport arrives at once', () => {
  const b = bench({ build: town }), boom = createBoom(), seen = follow(b, boom);
  b.at(94.5, 4, 55, 0); b.run(1);
  b.at(64, 4, 80, 0); seen.cut = true; b.run(1 / 60);
  assert.ok(Math.abs(boom.back - 2.6) < 1e-6 && Math.abs(boom.side - 1) < 1e-6);
});

// ── thinning out ──────────────────────────────────────────────────────────
function stage() {
  const bus = new Bus(), list = [], player = { x: 0, y: 0, z: 0, _eyeHeight: 1.6 };
  const figure = (p, mask = 1) => {
    const skin = { isMesh: true, layers: { mask }, material: { name: 'avatar', uniforms: {}, fragmentShader: 'void main() {\n  x();\n}' } }, wings = { isMesh: true, layers: { mask: 3 }, material: { name: 'cloth' } };
    p.avatar = { height: 1.8, object: { traverse(fn) { fn(skin); fn(wings); } } };
    list.push(p);
    return { skin, wings, k: () => skin.material.uniforms.uFade?.value ?? 1 };
  };
  return { fade: createFade({ bus, player, players: { all: () => list } }), bus, list, player, figure };
}
const eye = (x, y, z) => ({ x, y, z }), AHEAD = eye(0, 0, -1);

test('the shader learns the dots once, and one that knows them is left alone', () => {
  const m = { uniforms: {}, fragmentShader: 'varying vec2 u;\nvoid main() {\n  x();\n}' };
  teach(m);
  const text = m.fragmentShader;
  assert.match(text, /uniform float uFade;\nvoid main\(\) \{\n {2}if \(uFade < 1\.0 && .*discard;/);
  teach(m);
  assert.equal(m.fragmentShader, text);
  assert.equal(m.uniforms.uFade.value, 1);
  assert.ok(nearness(0.3) === 0 && nearness(1.2) === 1 && nearness(0.7) > 0 && nearness(0.7) < 1);
});

test('whoever stands between lens and head thins out, with everything they carry, and comes back whole', () => {
  const s = stage(), bob = { id: 'b', x: 1, y: 0, z: 1.4 }, b = s.figure(bob), me = s.figure(Object.assign(s.player, { me: true }));
  const run = (n, free = 0, at = eye(1, 1.75, 2.7)) => { for (let i = 0; i < n; i++) s.fade.update(at, AHEAD, 2.7, free, 1 / 60); };
  run(60);
  assert.ok(b.k() < 0.3, `Bob is still at ${b.k()}`);
  assert.equal(b.wings.layers.mask, 0);
  assert.equal(me.k(), 1, 'I stand beside the crosshair');
  run(60, 1);
  assert.ok(b.k() === 1 && b.wings.layers.mask === 3, 'another camera wants everybody whole');
  run(60);
  bob.x = 8;
  run(60);
  assert.ok(b.k() === 1 && b.wings.layers.mask === 3, 'he went away');
  bob.x = 1; run(60);
  s.list.shift(); run(30);
  assert.ok(b.k() === 1 && b.wings.layers.mask === 3, 'he left the world');
  run(60, 0, eye(0, 1.75, 0.3));
  assert.ok(me.k() < 0.2, 'my own back is at the lens');
  s.bus.emit('world:leave', {});
  assert.ok(me.k() === 1 && me.wings.layers.mask === 3);
});

test('a friend who stands beside me stays a person, and people of the house thin out like players', () => {
  const s = stage(), bob = { id: 'b', x: 1, y: 0, z: 0.4 }, b = s.figure(bob), lens = eye(1, 1.75, 2.9);
  s.figure(Object.assign(s.player, { me: true }));
  const run = n => { for (let i = 0; i < n; i++) s.fade.update(lens, AHEAD, 2.9, 0, 1 / 60); };
  run(60);
  assert.ok(b.k() > 0.55 && b.k() < 0.75 && b.wings.layers.mask === 3, `Bob is at ${b.k()}: he is on the way of the crosshair, 2.5 m from the lens`);
  bob.z = 1.9; run(60);
  assert.ok(b.k() < 0.3, 'one metre from the lens he fills the picture');
  const mo = { x: 0, y: 0, z: 0 }, m = s.figure(mo);
  s.list.pop();                                                    // nobody plays Mo
  mo.avatar.object.matrixWorld = { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 2.2, 1] };
  run(60);
  assert.equal(m.k(), 1);
  const off = s.fade.also(mo.avatar);
  run(60);
  assert.ok(m.k() < 0.3, `Mo is still at ${m.k()}`);
  off();
  assert.equal(m.k(), 1);
});

// ── the controls ──────────────────────────────────────────────────────────
function hands() {
  const updates = [], values = new Map(), state = new Map([['mode', 'play']]), toasts = [], made = [], watchers = [], hears = new Map();
  const canvas = target(), camera = { position: { x: 0, y: 1.6, z: 0 }, matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } };
  const ui = { open: false, anyOpen: () => ui.open, toast: text => toasts.push(text), root: target(), h: (name, attrs, text) => { const el = Object.assign(target(), { name, text }); made.push(el); return el; } };
  const app = {
    bus: new Bus(), ui, owner: 'test', log: { warn() {} }, _report(owner, err) { throw err; },
    engine: { canvas, camera, onUpdate: fn => updates.push(fn) }, store: { get: k => state.get(k), on: (k, fn) => watchers.push(fn) }, interact: { at: null, current: () => app.interact.at && { at: app.interact.at } }, player: { mode: 'walk' }, players: { all: () => [] },
    settings: { get: k => values.get(k), set(k, v) { values.set(k, v); hears.get(k)?.(v); }, define: (k, d) => values.set(k, d.default), on: (k, fn) => hears.set(k, fn) },
  };
  const input = createInput(app);
  const mode = m => { state.set('mode', m); for (const fn of watchers) fn(m); };
  return { app, ui, input, canvas, toasts, made, values, state, mode, frame(n = 1) { for (let i = 0; i < n; i++) for (const fn of updates) fn(1 / 60); } };
}
const gamepad = index => ({ index, connected: true, buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), axes: [0, 0, 0, 0], shakes: [], vibrationActuator: { type: 'dual-rumble', playEffect(type, o) { gamepad.last.push(o); return Promise.resolve(); } } });
gamepad.last = [];
const push = (pad, i, on) => { pad.buttons[i] = { pressed: on, value: on ? 1 : 0 }; };

test('the stick aims gently in the middle, turns fast at the rim and slows down beside a thing to use', () => {
  assert.ok(bend(0) === 0 && bend(1) === 1 && bend(0.3) < 0.15);
  const pad = gamepad(0), s = hands();
  pads = [pad];
  pad.axes[2] = 0.1; s.frame();
  assert.equal(s.input.look.x, 0, 'inside of the dead zone');
  pad.axes[2] = 0.5; s.frame();
  const half = s.input.look.x;
  pad.axes[2] = 1; s.frame();
  const full = s.input.look.x;
  s.frame(40);
  assert.ok(half > 0 && full > half * 3 && s.input.look.x > full * 1.4, `${half} ${full} ${s.input.look.x}`);
  pad.axes[2] = 0; s.frame(); pad.axes[2] = 0.5;
  s.app.interact.at = [0, 1.6, -3]; s.frame(40);
  assert.ok(s.input.look.x < half * 0.5, 'a thing in the crosshair brakes');
  s.values.set('pad.slow', false); s.frame(40);
  assert.ok(Math.abs(s.input.look.x - half) < 1e-6);
  pads = [];
});

test('unplugging, a panel and a lost window let go of every button of the gamepad', () => {
  const pad = gamepad(0), s = hands(), seen = [];
  pads = [pad];
  s.input.action('t.a', { label: 'A', keys: [], pad: 'X' }, { down: () => seen.push('down'), up: e => seen.push(e.type) });
  push(pad, 2, true); pad.axes[1] = -1; s.frame();
  assert.ok(s.input.held('t.a') && s.input.move.z < -0.9);
  s.ui.open = true; s.frame();
  assert.ok(!s.input.held('t.a') && s.input.move.z === 0, 'a panel');
  s.ui.open = false; s.frame(3);
  assert.ok(!s.input.held('t.a'), 'still held from before the panel: it does not act');
  push(pad, 2, false); s.frame(); push(pad, 2, true); s.frame();
  window.dispatchEvent({ type: 'blur' }); s.frame();
  assert.ok(!s.input.held('t.a') && s.input.move.z === 0, 'another window');
  pad.axes[1] = 0; s.frame(); push(pad, 2, false); s.frame(); push(pad, 2, true); pad.axes[1] = -1; s.frame();
  assert.ok(s.input.held('t.a') && s.input.move.z < -0.9, 'and it plays on');
  pads = []; s.frame();
  assert.ok(!s.input.held('t.a') && s.input.move.z === 0 && s.toasts.length === 1, 'unplugged');
  assert.deepEqual(seen, ['down', 'released', 'down', 'released', 'down', 'pad']);
});

test('rumble follows the setting and a weak one never cuts a strong one short', () => {
  const pad = gamepad(0), s = hands();
  pads = [pad]; gamepad.last.length = 0;
  assert.equal(s.input.rumble(1, 1, 100), false, 'the hands are on the keyboard');
  push(pad, 0, true); s.frame();
  s.values.set('pad.rumble', 0.5);
  assert.equal(s.input.rumble(1, 0.4, 500), true);
  assert.equal(s.input.rumble(0.2, 0.2, 100), false);
  s.values.set('pad.rumble', 0);
  assert.equal(s.input.rumble(1, 1, 100), false);
  assert.deepEqual(gamepad.last, [{ startDelay: 0, duration: 500, strongMagnitude: 0.5, weakMagnitude: 0.2 }]);
  pads = [];
  assert.equal(landing(3), null);
  assert.ok(landing(20)[0] > landing(8)[0] && landing(90)[0] <= 1);
});

test('thumbs: a held button turns the view too, and modules get a button while it applies', () => {
  const s = hands(), e = (type, x, y, id = 1) => ({ type, clientX: x, clientY: y, pointerId: id, pointerType: 'touch', preventDefault() {} });
  let may = false;
  s.input.action('t.line', { label: 'Coin line', keys: ['KeyT'], touch: { label: 'Line', order: 1 }, when: () => may });
  s.canvas.dispatchEvent(e('pointerdown', 700, 100)); s.canvas.dispatchEvent(e('pointerup', 700, 100)); s.frame();
  const button = text => s.made.find(el => el.text === text);
  assert.ok(button('Jump') && !button('Line'));
  assert.equal(button('Jump').style.display, 'flex');
  button('Jump').dispatchEvent(e('pointerdown', 780, 330, 2)); s.frame();
  button('Jump').dispatchEvent(e('pointermove', 783, 330, 2)); s.frame();
  assert.ok(s.input.held('jump') && s.input.look.x === 0, 'a trembling thumb turns nothing');
  button('Jump').dispatchEvent(e('pointermove', 760, 330, 2)); button('Jump').dispatchEvent(e('pointermove', 730, 330, 2)); s.frame();
  assert.ok(s.input.held('jump') && s.input.look.x < -0.1);
  button('Jump').dispatchEvent(e('lostpointercapture', 730, 330, 2)); s.frame();
  assert.ok(!s.input.held('jump'));
  may = true; s.frame();
  assert.equal(button('Line').style.display, 'flex');
  assert.equal(s.input.glyph('t.line'), 'Line');
  button('Line').dispatchEvent(e('pointerdown', 700, 300, 3)); s.frame();
  assert.ok(s.input.held('t.line'));
  window.dispatchEvent({ type: 'blur' });
  assert.ok(!s.input.held('t.line'));
  may = false; s.frame();
  assert.equal(button('Line').style.display, 'none');
});

test('an action that yields gets its key only while nobody else wants it', () => {
  const s = hands(), key = type => window.dispatchEvent({ type, code: 'KeyH', key: 'h', preventDefault() {} });
  let other = true;
  s.input.action('t.rival', { label: 'Rival', keys: ['KeyH'], when: () => other });
  s.input.action('t.line', { label: 'Coin line', keys: ['KeyH'], yields: true, when: () => true });
  key('keydown');
  assert.ok(s.input.held('t.rival') && !s.input.held('t.line') && !s.input.wins('t.line'), 'though it came last');
  key('keyup');
  other = false;
  assert.ok(s.input.wins('t.line'));
  key('keydown');
  assert.ok(s.input.held('t.line'));
  key('keyup');
  assert.ok(!s.input.wins('t.nothing'));
});

// ── keys that come together ───────────────────────────────────────────────
function keyboard(s) {
  const down = new Set();
  const send = (type, code) => window.dispatchEvent({ type, code, key: code, ctrlKey: down.has('ControlLeft'), shiftKey: down.has('ShiftLeft'), altKey: down.has('AltLeft'), preventDefault() {} });
  return {
    hold(...codes) { for (const c of codes) { down.add(c); send('keydown', c); } s.frame(); },
    free(...codes) { for (const c of codes) { down.delete(c); send('keyup', c); } s.frame(); },
  };
}

test('while somebody builds Ctrl moves nobody, and a letter with it is a shortcut or nothing', () => {
  const s = hands(), k = keyboard(s), seen = [];
  let selected = false;
  s.input.action('t.undo', { label: 'Undo', keys: ['Ctrl+KeyZ'], when: () => s.state.get('mode') === 'build' }, { down: () => seen.push('undo') });
  s.input.action('t.tool', { label: 'Tool', keys: ['KeyZ'], when: () => s.state.get('mode') === 'build' }, { down: () => seen.push('tool') });
  s.input.action('t.copy', { label: 'Copy', keys: ['Ctrl+KeyC'], when: () => selected }, { down: () => seen.push('copy') });
  s.input.action('t.view', { label: 'View', keys: ['KeyV'] }, { down: () => seen.push('view') });
  const still = () => !s.input.held('crouch') && !s.input.pressed('crouch') && s.input.move.x === 0 && s.input.move.z === 0;

  k.hold('ControlLeft');
  assert.ok(s.input.held('crouch') && s.input.glyph('crouch') === 'Ctrl', 'in play it crouches as ever');
  s.mode('build');
  s.input._stepped();
  assert.ok(still(), 'held when building begins');
  k.free('ControlLeft');
  k.hold('ControlLeft');
  for (const code of ['KeyZ', 'KeyC', 'KeyV', 'KeyD', 'KeyS']) { k.hold(code); assert.ok(still(), code); k.free(code); }
  selected = true; k.hold('KeyC'); k.free('KeyC');
  assert.deepEqual(seen, ['undo', 'copy']);
  k.free('ControlLeft');

  k.hold('KeyC');
  assert.ok(s.input.held('crouch') && s.input.glyph('crouch') === 'C', 'the other key sinks, and is the one that prompts name');
  k.free('KeyC');
  k.hold('ControlLeft', 'AltLeft', 'KeyV'); k.free('KeyV', 'AltLeft', 'ControlLeft');
  assert.equal(seen.at(-1), 'view', 'AltGr is no shortcut');
  s.mode('play');
  k.hold('ControlLeft');
  assert.ok(s.input.held('crouch'));
  k.free('ControlLeft');
});

test('whoever gave crouch no key but Ctrl can still sink while building', () => {
  const s = hands(), k = keyboard(s);
  s.mode('build');
  s.input.rebind('crouch', ['ControlLeft']);
  k.hold('ControlLeft');
  assert.ok(s.input.held('crouch') && s.input.glyph('crouch') === 'Ctrl');
  k.free('ControlLeft');
  s.input.rebind('crouch', null);
  k.hold('ControlLeft');
  assert.ok(!s.input.held('crouch') && s.input.glyph('crouch') === 'C');
  k.free('ControlLeft');
});

test('whoever walks goes on walking through an undo', () => {
  const s = hands(), k = keyboard(s);
  s.mode('build');
  k.hold('KeyW'); k.hold('ControlLeft'); k.hold('KeyZ');
  assert.equal(s.input.move.z, -1);
  k.free('KeyZ', 'ControlLeft');
  assert.equal(s.input.move.z, -1);
  k.free('KeyW');
  k.hold('ControlLeft'); k.hold('KeyD');
  assert.equal(s.input.move.x, 0);
  k.free('ControlLeft');
  assert.equal(s.input.move.x, 1, 'held on after Ctrl it is a step again');
  k.free('KeyD');
  assert.equal(s.input.move.x, 0);
  s.ui.open = true; s.frame(); s.ui.open = false; s.frame();
});

test('the view turns with keys alone: a tap aims, holding on is quicker, and up is up', () => {
  const s = hands(), k = keyboard(s);
  const ids = s.input.actions().filter(a => a.id.startsWith('look.'));
  assert.deepEqual(ids.map(a => [a.id, a.group, a.hidden]), ['left', 'right', 'up', 'down'].map(d => [`look.${d}`, 'Moving', false]));
  assert.deepEqual(s.input.conflicts(), []);
  k.hold('Period');
  const first = s.input.look.x;
  s.frame(40);
  assert.ok(first > 0 && first < 0.03 && s.input.look.x > first * 2, `${first} ${s.input.look.x}`);
  k.free('Period');
  assert.equal(s.input.look.x, 0);
  k.hold('Comma'); assert.ok(s.input.look.x < 0); k.free('Comma');
  for (const flip of [false, true]) {
    s.values.set('camera.invert', flip);
    k.hold('Semicolon'); assert.ok(s.input.look.y < 0, 'up'); k.free('Semicolon');
    k.hold('Numpad2'); assert.ok(s.input.look.y > 0, 'down'); k.free('Numpad2');
  }
  s.values.set('camera.invert', false);
  s.ui.open = true;
  k.hold('Period');
  assert.equal(s.input.look.x, 0, 'a panel is open');
  k.free('Period');
});

test('advice comes to the hands it is for', () => {
  const s = { device: 'keys', mode: 'walk', walked: 9, air: 0 };
  assert.equal(advice(s), null);
  assert.equal(advice({ ...s, device: 'pad' }).id, 'stick');
  assert.equal(advice({ ...s, device: 'touch' }), null);
  assert.equal(advice({ ...s, device: 'touch', mode: 'glide', air: 9 }).id, 'thumb');
});
